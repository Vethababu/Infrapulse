import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { pillClass, val } from '../core/format';
import { Job } from '../core/models';
import { blockReason, startWork, zoneName, zoneOf } from '../core/rules';
import { UiService } from '../core/ui.service';
import { WorkflowService } from '../core/workflow.service';
import { JobBanner } from '../shared/shared';

interface Step {
  title: string;
  text: string;
}

/** K03 / K08 / K11 / K22: the vendor's assigned-work screen with Start, the server reason and eligibility. */
@Component({
  selector: 'ip-vendor',
  imports: [RouterLink, JobBanner],
  template: `
    <div class="ey">{{ p().name }} <i>/</i> Pincode {{ pin() }}</div>
    @if (job(); as j) {
      <div class="title">
        <div>
          <h1>{{ j.name }}</h1>
          <p>Your assignment in {{ zname(j) }}. Work order {{ j.id }}.</p>
        </div>
        @if (jobs().length > 1) {
          <label class="inline">Work order
            <select aria-label="Work order" (change)="jobId.set(val($event)); startError.set('')">
              @for (o of jobs(); track o.id) {
                <option [value]="o.id" [selected]="o.id === j.id">{{ o.id }} · {{ o.name }}</option>
              }
            </select>
          </label>
        }
      </div>

      <div class="pair">
        <section class="card">
          <ip-job-banner [job]="j" />
          <div class="pad flush">
            <div class="kv"><span>Work order</span><b>{{ j.id }}</b></div>
            <div class="kv"><span>Work state</span><b><span class="pill" [class]="pill(j.status)">{{ j.status }}</span></b></div>
            <div class="kv"><span>Required predecessor</span><b>{{ predecessor(j) }}</b></div>
            <div class="kv"><span>Zone</span><b>{{ zoneState(j) }}</b></div>
            <div class="actions">
              @if (j.status === 'Planned') {
                <button type="button" class="btn primary" [disabled]="busy()" (click)="start(j)">
                  {{ busy() === 'start' ? 'Requesting…' : 'Start work' }}
                </button>
              }
              <button type="button" class="btn" [disabled]="busy()" (click)="refresh()">
                {{ busy() === 'refresh' ? 'Refreshing…' : 'Refresh status' }}
              </button>
              @if (j.status === 'In progress' || j.status === 'Returned') {
                <a class="btn" routerLink="/capture">Submit evidence</a>
              }
            </div>
            @if (startError()) {
              <div class="call bad gap" role="alert">
                <b>Start request rejected</b>
                <p>{{ startError() }}</p>
              </div>
            }
          </div>
        </section>

        <section class="card pad">
          <h2>Start eligibility</h2>
          <div class="gap">
            @if (j.status === 'Planned' && reason(j); as why) {
              <div class="call"><b>Start blocked</b><p>{{ why }}</p></div>
            } @else if (j.status === 'Planned') {
              <div class="call good">
                <b>Eligible to request a start</b>
                <p>{{ eligibleText(j) }}</p>
              </div>
            } @else if (j.status === 'Returned') {
              <div class="call"><b>Correction requested</b><p>{{ lastRemarks(j) }}</p></div>
            } @else {
              <div class="call good"><b>Work status · {{ j.status }}</b><p>{{ statusText(j) }}</p></div>
            }
          </div>
          @for (s of steps(j); track s.title; let i = $index) {
            <div class="item">
              <b class="num">{{ i + 1 }}</b>
              <div><h3>{{ s.title }}</h3><p class="small">{{ s.text }}</p></div>
            </div>
          }
        </section>
      </div>
    } @else {
      <div class="title"><div><h1>My jobs</h1><p>Your vendor’s assignments.</p></div></div>
      <div class="empty">No work has been allocated to {{ svc.actor().vendor }}.</div>
    }
  `,
})
export class VendorPage {
  protected readonly svc = inject(WorkflowService);
  private readonly ui = inject(UiService);
  protected readonly val = val;
  protected readonly pill = pillClass;
  protected readonly p = this.svc.project;
  protected readonly jobs = this.svc.myJobs;
  protected readonly jobId = signal('');
  protected readonly busy = signal<'' | 'start' | 'refresh'>('');
  protected readonly startError = signal('');
  protected readonly job = computed(() => this.jobs().find((j) => j.id === this.jobId()) ?? this.jobs()[0]);
  protected readonly pin = computed(() => {
    const j = this.job();
    return (j ? zoneOf(this.p(), j.zone) : this.p().zones[0])?.pin ?? '';
  });

  protected zname(j: Job): string {
    return zoneName(this.p(), j.zone);
  }
  protected reason(j: Job): string {
    return blockReason(this.p(), j);
  }
  private pre(j: Job): Job | undefined {
    return this.p().jobs.find((x) => x.id === j.pre);
  }
  private zoneHolder(j: Job): Job | undefined {
    return this.p().jobs.find(
      (o) => o.id !== j.id && o.zone === j.zone && !['Planned', 'Verified'].includes(o.status),
    );
  }
  protected predecessor(j: Job): string {
    const x = this.pre(j);
    return x ? `${x.id} · ${x.name}` : 'None';
  }
  protected zoneState(j: Job): string {
    switch (j.status) {
      case 'Planned': {
        const holder = this.zoneHolder(j);
        if (holder) return `Reserved by ${holder.vendor}`;
        return this.reason(j) ? 'Held until predecessor is verified' : 'Available for request';
      }
      case 'In progress':
        return `Reserved for ${j.vendor}`;
      case 'Verified':
        return 'Released';
      default:
        return 'Held until inspection';
    }
  }
  protected eligibleText(j: Job): string {
    const x = this.pre(j);
    const ref = x?.evidence.at(-1)?.decision?.ref;
    return x && ref
      ? `Inspector review ${ref} verified ${x.id}. The zone reservation is released.`
      : 'The zone and predecessor checks pass. Select Start work to reserve this zone.';
  }
  protected lastRemarks(j: Job): string {
    return j.evidence.at(-1)?.decision?.remarks ?? '';
  }
  protected statusText(j: Job): string {
    if (j.status === 'Verified') return 'The milestone is verified and the zone has been released.';
    if (j.status === 'Awaiting inspection') return 'The inspector is reviewing your latest evidence. Your vendor holds the zone until then.';
    return 'Your vendor holds the zone until the inspector verifies the milestone.';
  }

  protected steps(j: Job): Step[] {
    const x = this.pre(j);
    const holder = this.zoneHolder(j);
    const blocked = this.reason(j);
    const next: Record<string, string> = {
      'In progress': 'Capture site evidence for inspector review.',
      Returned: 'Retake the photo and submit the next version.',
      'Awaiting inspection': 'Wait for the inspector’s decision.',
      Verified: 'Nothing further. The milestone is complete.',
    };
    return [
      {
        title: 'Predecessor',
        text: !x ? 'No predecessor required' : x.status === 'Verified' ? 'Verified by inspector' : `${x.id} is ${x.status.toLowerCase()}`,
      },
      { title: 'Zone reservation', text: this.zoneState(j) === 'Available for request' ? 'Released' : holder ? `Held by ${holder.vendor} (${holder.id})` : this.zoneState(j) },
      {
        title: 'Your next action',
        text: j.status === 'Planned' ? (blocked ? 'Wait for verification, then select Refresh status.' : 'Select Start work to request the zone.') : (next[j.status] ?? ''),
      },
    ];
  }

  /** K08: Start stays available so the supplied conflict reason can be shown when the rule rejects it. */
  protected async start(j: Job): Promise<void> {
    this.busy.set('start');
    this.startError.set('');
    try {
      await this.svc.run((c) => startWork(c, j.id));
      this.ui.say('Work started. The zone is reserved.');
    } catch (err) {
      this.startError.set(err instanceof Error ? err.message : 'The start request could not be completed.');
    } finally {
      this.busy.set('');
    }
  }

  /** K11: re-read the saved work item and show exactly what is stored. */
  protected async refresh(): Promise<void> {
    this.busy.set('refresh');
    this.startError.set('');
    try {
      await this.svc.refresh();
      this.ui.say('Work status refreshed from the saved record.');
    } finally {
      this.busy.set('');
    }
  }
}
