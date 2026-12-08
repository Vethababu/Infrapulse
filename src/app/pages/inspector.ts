import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { fmtDateTime, val } from '../core/format';
import { Job } from '../core/models';
import { reviewEvidence } from '../core/rules';
import { UiService } from '../core/ui.service';
import { WorkflowService } from '../core/workflow.service';
import { EvidenceHistory, JobBanner } from '../shared/shared';

/** K18: the inspector returns evidence with remarks, or approves it against the checklist score. */
@Component({
  selector: 'ip-inspector',
  imports: [RouterLink, EvidenceHistory, JobBanner],
  template: `
    <div class="ey">Quality inspector <i>/</i> {{ svc.project().name }}</div>

    @if (view() === 'review-history') {
      <div class="title"><div><h1>Review history</h1><p>Compare submitted versions and prior decisions.</p></div></div>
      @for (j of withEvidence(); track j.id) {
        <section class="card gap">
          <ip-job-banner [job]="j" label="Reviewed work" />
          <ip-evidence-history [job]="j" />
        </section>
      } @empty {
        <div class="empty">No evidence is available yet.</div>
      }
    } @else if (job(); as j) {
      @let e = latest(j);
      <div class="title">
        <div>
          <h1>Inspect {{ j.name.toLowerCase() }} evidence</h1>
          <p>{{ j.id }} <i>/</i> {{ j.vendor }} <i>/</i> {{ e.version > 1 ? 'Replacement evidence submitted' : 'Evidence submitted' }}</p>
        </div>
        @if (pending().length > 1) {
          <label class="inline">Work order
            <select aria-label="Work order" (change)="changeJob(val($event))">
              @for (o of pending(); track o.id) {
                <option [value]="o.id" [selected]="o.id === j.id">{{ o.id }} · {{ o.name }}</option>
              }
            </select>
          </label>
        }
      </div>

      <div class="pair">
        <section class="card">
          <div class="head"><h2>Latest site photo</h2></div>
          @if (svc.photoSrc(e.photo); as src) {
            <img class="photo" [src]="src" [alt]="'Evidence version ' + e.version" />
          }
          <div class="caption">{{ e.id }} <i>/</i> Version {{ e.version }} <i>/</i> {{ e.source === 'Illustrative sample' ? 'Sample evidence' : e.source }}</div>
          <div class="pad">
            <h3>Evidence history</h3>
            @for (v of versions(j); track v.id) {
              <div class="kv">
                <span>Version {{ v.version }} · {{ v.id === e.id ? 'Latest' : (v.decision?.result ?? 'Awaiting review') }}</span>
                <b class="clip">{{ v.id === e.id ? 'Ready for review' : (v.decision?.remarks || 'Approved') }}</b>
              </div>
            }
            <div class="actions">
              <button type="button" class="btn" [disabled]="j.evidence.length < 2"
                      [attr.title]="j.evidence.length < 2 ? 'Only one version has been submitted so far.' : null"
                      (click)="compare.set(!compare())">
                {{ compare() ? 'Hide comparison' : 'Compare versions' }}
              </button>
            </div>
            @if (compare() && j.evidence.length > 1) {
              <div class="compare gap">
                @for (v of [previous(j), e]; track v.id) {
                  <figure>
                    @if (svc.photoSrc(v.photo); as src) {
                      <img class="photo" [src]="src" [alt]="'Version ' + v.version" />
                    }
                    <figcaption>
                      <b>Version {{ v.version }} · {{ v.id }}</b>
                      <span>{{ v.decision?.remarks || 'Ready for review' }}</span>
                    </figcaption>
                  </figure>
                }
              </div>
            }
          </div>
        </section>

        <section class="card pad">
          <h2>Inspection checks</h2>
          <p class="small">Review the evidence before recording your decision.</p>
          <div class="kv"><span>Location check</span><b>{{ e.loc.inside ? 'Inside zone' : 'Outside zone' }} · ±{{ round(e.loc.accuracy) }} m</b></div>
          <div class="kv"><span>Visible condition</span><b>{{ sample(e) ? 'Excavation visible' : 'Awaiting AI integration' }}</b></div>
          <div class="kv"><span>Model confidence</span><b>{{ sample(e) ? '0.78 · example' : '—' }}</b></div>
          <div class="kv">
            <span>Field checks</span>
            <label class="check inlinecheck">
              <input type="checkbox" [checked]="field()" (change)="field.set(!field())" />
              {{ field() ? 'Recorded by inspector' : 'Not yet recorded' }}
            </label>
          </div>
          <div class="kv">
            <span>Checklist quality score</span>
            <span class="scorebox">
              <input type="number" min="0" max="100" step="0.1" aria-label="Checklist quality score"
                     [value]="score()" (input)="score.set(val($event))" /> / 100
            </span>
          </div>
          <div class="kv"><span>Required score</span><b>85 / 100</b></div>
          <div class="call good gap">
            <b>Decision required</b>
            <p>{{ consequence(j) }}</p>
          </div>
          <label class="field">Decision remarks
            <textarea [value]="remarks()" (input)="remarks.set(val($event))"
                      placeholder="Describe the correction, or the basis for approval"></textarea>
          </label>
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          <div class="actions">
            <button type="button" class="btn" [disabled]="busy()" (click)="decide(j, 'Returned')">Return for rework</button>
            <button type="button" class="btn primary" [disabled]="busy()" (click)="decide(j, 'Approved')">
              {{ busy() === 'Approved' ? 'Approving…' : 'Approve milestone' }}
            </button>
          </div>
          <p class="small gap">Submitted {{ when(e.at) }} by {{ e.by }}. Approval needs field checks and a score of at least 85.</p>
        </section>
      </div>
    } @else {
      <div class="title"><div><h1>Review queue</h1><p>Review the latest evidence and record a human decision.</p></div></div>
      <section class="card pad">
        <div class="call good">
          <b>Queue is clear</b>
          <p>When a site engineer submits evidence, its work order appears here.</p>
        </div>
        <div class="actions"><a class="btn" routerLink="/review-history">View review history</a></div>
      </section>
    }
  `,
})
export class InspectorPage {
  readonly view = input('review-queue');
  protected readonly svc = inject(WorkflowService);
  private readonly ui = inject(UiService);
  protected readonly val = val;
  protected readonly when = fmtDateTime;
  protected readonly round = Math.round;

  protected readonly pending = computed(() =>
    this.svc.project().jobs.filter((j) => j.status === 'Awaiting inspection'),
  );
  protected readonly withEvidence = computed(() => this.svc.project().jobs.filter((j) => j.evidence.length));
  protected readonly jobId = signal('');
  protected readonly job = computed(() => this.pending().find((j) => j.id === this.jobId()) ?? this.pending()[0]);

  protected readonly score = signal('');
  protected readonly field = signal(false);
  protected readonly remarks = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal<'' | 'Approved' | 'Returned'>('');
  protected readonly compare = signal(false);

  protected latest(j: Job) {
    return j.evidence[j.evidence.length - 1];
  }
  protected previous(j: Job) {
    return j.evidence[j.evidence.length - 2];
  }
  protected versions(j: Job) {
    return j.evidence;
  }
  protected sample(e: { source: string }): boolean {
    return e.source === 'Illustrative sample';
  }

  protected consequence(j: Job): string {
    const waiting = this.svc
      .project()
      .jobs.filter((x) => x.pre === j.id && x.status === 'Planned')
      .map((x) => x.vendor);
    return waiting.length
      ? `Approval releases the zone. Returning evidence keeps ${[...new Set(waiting)].join(' and ')} blocked.`
      : `Approval verifies the milestone and records a simulated authorization. Returning evidence keeps the zone with ${j.vendor}.`;
  }

  protected changeJob(id: string): void {
    this.jobId.set(id);
    this.resetForm();
  }

  private resetForm(): void {
    this.score.set('');
    this.field.set(false);
    this.remarks.set('');
    this.error.set('');
    this.compare.set(false);
  }

  protected async decide(j: Job, result: 'Approved' | 'Returned'): Promise<void> {
    const e = this.latest(j);
    this.error.set('');
    this.busy.set(result);
    try {
      await this.svc.run((c) =>
        reviewEvidence(c, j.id, {
          eid: e.id,
          result,
          remarks: this.remarks(),
          score: this.score(),
          field: this.field(),
        }),
      );
      this.resetForm();
      this.ui.say(
        result === 'Approved'
          ? 'Verified. Zone released and simulated authorization recorded.'
          : 'Returned for rework. The vendor keeps the zone and sees your remarks.',
      );
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'The decision could not be recorded.');
    } finally {
      this.busy.set('');
    }
  }
}
