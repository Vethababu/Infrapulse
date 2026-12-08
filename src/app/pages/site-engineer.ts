import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { pillClass } from '../core/format';
import { WorkflowService } from '../core/workflow.service';
import { zoneName } from '../core/rules';

/** Dedicated field dashboard for the site engineer role. */
@Component({
  selector: 'ip-site-engineer',
  imports: [RouterLink],
  template: `
    <div class="ey">Site engineer <i>/</i> {{ project().name }}</div>
    <div class="title">
      <div>
        <h1>Field dashboard</h1>
        <p>Track your assigned work, resolve inspector remarks and submit site evidence.</p>
      </div>
      <a class="btn primary" routerLink="/capture">Open evidence capture</a>
    </div>

    <div class="three">
      <section class="card stat">
        <div><span class="small">Assigned work orders</span><strong>{{ jobs().length.toString().padStart(2, '0') }}</strong></div>
        <span class="pill">My scope</span>
      </section>
      <section class="card stat">
        <div><span class="small">Needs my attention</span><strong>{{ attention().length.toString().padStart(2, '0') }}</strong></div>
        <span class="pill warn">Returned / active</span>
      </section>
      <section class="card stat">
        <div><span class="small">Awaiting inspection</span><strong>{{ waiting().length.toString().padStart(2, '0') }}</strong></div>
        <span class="pill ok">Submitted</span>
      </section>
    </div>

    <section class="card">
      <div class="head">
        <div><h2>My field assignments</h2><p class="small">Only work allocated to your vendor and zone is shown.</p></div>
        <a class="btn link" routerLink="/evidence-history">Evidence history</a>
      </div>
      <div class="field-list">
        @for (job of jobs(); track job.id) {
          <article class="field-job">
            <div class="field-job-main">
              <div class="field-job-title">
                <div><span class="micro">{{ job.id }} · {{ zone(job.zone) }}</span><h3>{{ job.name }}</h3></div>
                <span class="pill" [class]="pill(job.status)">{{ job.status }}</span>
              </div>
              <p class="small">{{ job.description }}</p>
              @if (job.evidence.at(-1)?.decision?.result === 'Returned') {
                <div class="call gap">
                  <b>Inspector correction requested</b>
                  <p>{{ job.evidence.at(-1)?.decision?.remarks }}</p>
                </div>
              } @else if (job.status === 'Awaiting inspection') {
                <div class="call good gap"><b>Evidence submitted</b><p>Your latest version is waiting for the quality inspector.</p></div>
              }
            </div>
            <div class="field-job-actions">
              @if (job.status === 'In progress' || job.status === 'Returned') {
                <a class="btn primary" routerLink="/capture">{{ job.status === 'Returned' ? 'Resubmit evidence' : 'Capture evidence' }}</a>
              } @else {
                <a class="btn" routerLink="/evidence-history">View history</a>
              }
              <span class="small">{{ job.evidence.length }} evidence version{{ job.evidence.length === 1 ? '' : 's' }}</span>
            </div>
          </article>
        } @empty {
          <div class="empty">No field assignments are available for this account. Contact the project manager to confirm your vendor and zone membership.</div>
        }
      </div>
    </section>

    <section class="card pad gap">
      <h2>Field workflow</h2>
      <div class="field-steps">
        <div class="item"><b class="num">1</b><div><h3>Check your assignment</h3><p class="small">Confirm the work order and assigned zone before capturing evidence.</p></div></div>
        <div class="item"><b class="num">2</b><div><h3>Capture photo and location</h3><p class="small">Use the device camera and GPS. The app checks the location against the zone boundary.</p></div></div>
        <div class="item"><b class="num">3</b><div><h3>Respond to inspector remarks</h3><p class="small">If evidence is returned, read the correction and submit a new version. Earlier versions remain in history.</p></div></div>
      </div>
    </section>
  `,
})
export class SiteEngineerPage {
  private readonly svc = inject(WorkflowService);
  protected readonly project = this.svc.project;
  protected readonly jobs = this.svc.myJobs;
  protected readonly pill = pillClass;
  protected readonly attention = computed(() => this.jobs().filter((j) => j.status === 'In progress' || j.status === 'Returned'));
  protected readonly waiting = computed(() => this.jobs().filter((j) => j.status === 'Awaiting inspection'));

  protected zone(id: string): string {
    return zoneName(this.project(), id);
  }
}
