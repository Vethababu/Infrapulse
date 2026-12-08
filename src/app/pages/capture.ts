import { Component, computed, inject, signal } from '@angular/core';
import { fmtClock, val } from '../core/format';
import { Draft, Evidence } from '../core/models';
import { locate, need, submitEvidence, zoneOf } from '../core/rules';
import { UiService } from '../core/ui.service';
import { WorkflowService } from '../core/workflow.service';
import { EvidenceHistory, JobBanner } from '../shared/shared';

interface Feedback {
  good: boolean;
  title: string;
  text: string;
}

/** K15 / K18: field capture with GPS feedback, and the resubmit step after an inspector returns evidence. */
@Component({
  selector: 'ip-capture',
  imports: [EvidenceHistory, JobBanner],
  template: `
    @if (job(); as j) {
      <div class="ey">{{ svc.actor().role }} <i>/</i> {{ j.id }}</div>
      <div class="title">
        <div>
          <h1>Capture evidence</h1>
          <p>{{ zone()?.name }} · {{ j.name }} · {{ j.vendor }}</p>
        </div>
        @if (jobs().length > 1) {
          <label class="inline">Work order
            <select aria-label="Work order" (change)="changeJob(val($event))">
              @for (o of jobs(); track o.id) {
                <option [value]="o.id" [selected]="o.id === j.id">{{ o.id }} · {{ o.name }}</option>
              }
            </select>
          </label>
        }
      </div>

      @if (submitted(); as e) {
        <div class="call good gap" role="status">
          <b>Evidence {{ e.id }} recorded</b>
          <p>Version {{ e.version }} was sent to the inspection queue. The earlier versions stay in the history.</p>
        </div>
        <div class="gap"></div>
      }

      @if (j.status === 'In progress' || j.status === 'Returned') {
        <div class="pair">
          <section class="card pad">
            @if (returned(); as r) {
              <div class="call"><b>Correction requested</b><p>“{{ r }}”</p></div>
              <div class="gap"></div>
            }
            <h2>Site photograph</h2>
            <div class="preview">
              @if (svc.photoSrc(cur().photo); as src) {
                <img class="photo" [src]="src" alt="Selected site evidence" />
                <div class="caption">{{ cur().source }} · Preview before upload</div>
              } @else {
                <div class="fieldbox">Take a site photo or select one from this device.</div>
              }
            </div>
            <input #file type="file" hidden accept="image/jpeg,image/png,image/webp" capture="environment"
                   (change)="onFile($event)" />
            <div class="actions">
              <button type="button" class="btn" (click)="file.click()">
                {{ cur().photo ? 'Retake' : 'Take or choose photo' }}
              </button>
              <button type="button" class="btn" (click)="samplePhoto()">Use sample photo</button>
            </div>
            @if (photoError()) {
              <p class="error">{{ photoError() }}</p>
            }
          </section>

          <section class="card pad">
            <h2>Capture details</h2>
            <div class="kv"><span>Work order</span><b>{{ j.id }}</b></div>
            <div class="kv"><span>Next version</span><b>{{ j.evidence.length + 1 }}</b></div>
            <div class="kv"><span>Location</span><b>{{ locationText() }}</b></div>
            <div class="kv"><span>Reported GPS accuracy</span><b>{{ cur().loc ? '±' + round(cur().loc!.accuracy) + ' m' : '—' }}</b></div>
            <div class="kv"><span>Location source</span><b>{{ cur().gps ?? '—' }}</b></div>
            <div class="kv"><span>Capture time</span><b>{{ cur().capturedAt ? clock(cur().capturedAt!) + ' IST' : '—' }}</b></div>
            <div class="kv"><span>Device attestation</span><b>Unavailable</b></div>
            <div class="actions">
              <button type="button" class="btn" [disabled]="gpsBusy()" (click)="gps(false)">
                {{ gpsBusy() ? 'Locating…' : 'Get device GPS' }}
              </button>
              <button type="button" class="btn" [disabled]="gpsBusy()" (click)="gps(true)">Use demo location</button>
            </div>
            <p class="small gap">Demo location uses the zone centre. Live GPS needs browser permission.</p>
            @if (feedback(); as f) {
              <div class="call gap" [class.good]="f.good" role="status"><b>{{ f.title }}</b><p>{{ f.text }}</p></div>
            }
            <div class="actions">
              <button type="button" class="btn primary" [disabled]="!ready() || submitting()" (click)="submit()">
                {{ submitting() ? 'Submitting…' : 'Submit version ' + (j.evidence.length + 1) }}
              </button>
            </div>
          </section>
        </div>
      } @else {
        <section class="card">
          <ip-job-banner [job]="j" />
          <div class="pad">
            <div class="call good">
              <b>Current work state: {{ j.status }}</b>
              <p>Evidence can be submitted while work is in progress or after an inspector requests a correction.</p>
            </div>
          </div>
          <ip-evidence-history [job]="j" [open]="true" />
        </section>
      }
    } @else {
      <div class="title"><div><h1>Capture evidence</h1><p>Capture evidence for an assigned work order.</p></div></div>
      <div class="empty">No work is assigned to this account.</div>
    }
  `,
})
export class CapturePage {
  protected readonly svc = inject(WorkflowService);
  private readonly ui = inject(UiService);
  protected readonly val = val;
  protected readonly clock = fmtClock;
  protected readonly jobs = this.svc.myJobs;
  protected readonly jobId = signal('');
  protected readonly job = computed(() => this.jobs().find((j) => j.id === this.jobId()) ?? this.jobs()[0]);
  protected readonly zone = computed(() => {
    const j = this.job();
    return j ? zoneOf(this.svc.project(), j.zone) : undefined;
  });

  private readonly draft = signal<Draft | null>(null);
  protected readonly cur = computed<Draft>(() => {
    const d = this.draft();
    const id = this.job()?.id ?? '';
    return d && d.jobId === id ? d : { jobId: id };
  });
  protected readonly submitted = signal<Evidence | null>(null);
  protected readonly gpsBusy = signal(false);
  protected readonly gpsError = signal('');
  protected readonly photoError = signal('');
  protected readonly submitting = signal(false);

  protected readonly ready = computed(() => !!this.cur().photo && !!this.cur().loc?.inside);
  protected readonly returned = computed(() => {
    const d = this.job()?.evidence.at(-1)?.decision;
    return d?.result === 'Returned' ? d.remarks : '';
  });

  protected readonly locationText = computed(() => {
    const l = this.cur().loc;
    if (!l) return 'Awaiting location';
    return l.inside ? `Inside ${this.zone()?.name}` : 'Outside or uncertain';
  });

  /** K15: every location outcome ends with a clear next action. */
  protected readonly feedback = computed<Feedback | null>(() => {
    const err = this.gpsError();
    if (err) return { good: false, title: 'Location not captured', text: err };
    const l = this.cur().loc;
    const z = this.zone();
    if (!l || !z) return null;
    if (l.inside) return { good: true, title: 'Location accepted', text: `The capture is inside ${z.name}. You can submit.` };
    if (l.distance > z.radius) {
      return {
        good: false,
        title: `Outside ${z.name}`,
        text: `You are about ${Math.round(l.distance)} m from the zone centre (limit ${z.radius} m). Move inside the zone and select Get device GPS again.`,
      };
    }
    return {
      good: false,
      title: 'Location too uncertain',
      text: `Accuracy of ±${Math.round(l.accuracy)} m is too wide for a ${z.radius} m zone. Move to open sky and select Get device GPS again.`,
    };
  });

  protected round = Math.round;

  private patch(p: Partial<Draft>): void {
    this.draft.set({ ...this.cur(), ...p });
  }

  protected changeJob(id: string): void {
    this.jobId.set(id);
    this.draft.set(null);
    this.submitted.set(null);
    this.gpsError.set('');
  }

  protected samplePhoto(): void {
    this.photoError.set('');
    this.patch({ photo: 'sample', source: 'Illustrative sample', capturedAt: new Date().toISOString() });
  }

  protected async onFile(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.photoError.set('');
    const jobId = this.job()?.id;
    try {
      need(
        ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 12 * 1024 * 1024,
        'Choose a JPEG, PNG or WebP photo under 12 MB.',
      );
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const scale = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        if (this.job()?.id !== jobId) return;
        this.patch({
          photo: canvas.toDataURL('image/jpeg', 0.77),
          source: 'Device photo · resized preview',
          capturedAt: new Date().toISOString(),
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      this.photoError.set(err instanceof Error ? err.message : 'That photo could not be read. Try another one.');
    }
  }

  protected async gps(demo: boolean): Promise<void> {
    const z = this.zone();
    if (!z) return;
    this.gpsError.set('');
    this.gpsBusy.set(true);
    try {
      let loc;
      if (demo) {
        loc = locate(z, z.lat, z.lon, Math.min(8, z.radius / 2));
      } else {
        if (!navigator.geolocation) {
          throw new Error('Browser GPS is unavailable on this device. Select Use demo location to continue the rehearsal.');
        }
        this.ui.say('Requesting device location…');
        const r = await new Promise<GeolocationPosition>((ok, no) =>
          navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }),
        );
        loc = locate(z, r.coords.latitude, r.coords.longitude, r.coords.accuracy);
      }
      this.patch({ loc, gps: demo ? 'Demo coordinates' : 'Device GPS' });
    } catch (err) {
      const code = typeof err === 'object' && err && 'code' in err ? Number((err as { code: number }).code) : 0;
      this.gpsError.set(
        code === 1
          ? 'Location permission was denied. Allow location for this site in your browser settings, then select Get device GPS again.'
          : code === 2
            ? 'The device could not find its position. Move to open sky and retry, or select Use demo location.'
            : code === 3
              ? 'The location request timed out. Select Get device GPS to retry.'
              : err instanceof Error
                ? err.message
                : 'Location could not be read. Retry GPS or use the demo location.',
      );
    } finally {
      this.gpsBusy.set(false);
    }
  }

  protected async submit(): Promise<void> {
    const j = this.job();
    if (!j) return;
    const d = this.cur();
    this.submitting.set(true);
    try {
      const e = await this.svc.run((c) => submitEvidence(c, j.id, d));
      this.submitted.set(e);
      this.draft.set(null);
      this.ui.say(`Evidence ${e.id} submitted as version ${e.version}.`);
    } catch (err) {
      this.ui.fail(err);
    } finally {
      this.submitting.set(false);
    }
  }
}

@Component({
  selector: 'ip-evidence-history-page',
  imports: [EvidenceHistory, JobBanner],
  template: `
    <div class="ey">{{ svc.actor().role }} <i>/</i> {{ svc.project().name }}</div>
    <div class="title">
      <div>
        <h1>Evidence history</h1>
        <p>View originals, earlier versions and inspector remarks.</p>
      </div>
      @if (jobs().length > 1) {
        <label class="inline">Work order
          <select aria-label="Work order" (change)="jobId.set(val($event))">
            @for (o of jobs(); track o.id) {
              <option [value]="o.id" [selected]="o.id === job()?.id">{{ o.id }} · {{ o.name }}</option>
            }
          </select>
        </label>
      }
    </div>
    @if (job(); as j) {
      <section class="card">
        <ip-job-banner [job]="j" />
        <ip-evidence-history [job]="j" [open]="true" />
      </section>
    } @else {
      <div class="empty">No work is assigned to this account.</div>
    }
  `,
})
export class EvidenceHistoryPage {
  protected readonly svc = inject(WorkflowService);
  protected readonly val = val;
  protected readonly jobs = this.svc.myJobs;
  protected readonly jobId = signal('');
  protected readonly job = computed(() => this.jobs().find((j) => j.id === this.jobId()) ?? this.jobs()[0]);
}
