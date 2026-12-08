import { Component, computed, inject, input, signal } from '@angular/core';
import { download, fmtClock, fmtDateTime, money, pad2, toCsv, val } from '../core/format';
import { WorkflowService } from '../core/workflow.service';
import { AuditList } from '../shared/shared';

/** K22: finance traces every simulated authorization back to the review and evidence behind it. */
@Component({
  selector: 'ip-finance',
  imports: [AuditList],
  template: `
    <div class="ey">Finance officer <i>/</i> {{ p().name }}</div>

    @if (view() === 'audit-history') {
      <div class="title"><div><h1>Audit history</h1><p>Trace decisions to an actor, work order and time.</p></div></div>
      <section class="card"><ip-audit-list [entries]="workflowLog()" /></section>
    } @else {
      <div class="title">
        <div>
          <h1>Settlement register</h1>
          <p>Trace each simulated authorization to its approved milestone.</p>
        </div>
        <button type="button" class="btn" (click)="exportCsv()">Download CSV</button>
      </div>

      <div class="three">
        <section class="card stat"><div><span class="small">Authorizations</span><strong>{{ pad(p().settlements.length) }}</strong></div><span class="pill">Simulated</span></section>
        <section class="card stat"><div><span class="small">Verified milestones</span><strong>{{ pad(verified().length) }}</strong></div><span class="pill ok">{{ verified().join(', ') || 'None yet' }}</span></section>
        <section class="card stat"><div><span class="small">Duplicate records</span><strong>{{ pad(duplicates()) }}</strong></div><span class="pill ok">Checked</span></section>
      </div>

      @if (selected(); as s) {
        @let j = jobOf(s.job);
        @let e = evidenceOf(s);
        <div class="pair">
          <section class="card">
            <div class="head">
              <h2>Authorization detail</h2>
              @if (p().settlements.length > 1) {
                <label class="inline">Record
                  <select aria-label="Record" (change)="settleId.set(val($event))">
                    @for (o of p().settlements; track o.id) {
                      <option [value]="o.id" [selected]="o.id === s.id">{{ o.id }}</option>
                    }
                  </select>
                </label>
              }
            </div>
            <div class="pad">
              <span class="micro">{{ s.id }} Authorized</span>
              <div class="kv"><span>Recipient</span><b>{{ j?.vendor }}</b></div>
              <div class="kv"><span>Amount · sample</span><b>{{ money(s.amount) }}</b></div>
              <div class="kv"><span>Work order</span><b>{{ s.job }} · {{ j?.name }}</b></div>
              <div class="kv"><span>Decision reference</span><b>{{ s.ref }}</b></div>
              <div class="kv"><span>Evidence reference</span><b>{{ s.eid }} · Version {{ e?.version }}</b></div>
              <div class="kv"><span>Inspector</span><b>{{ e?.decision?.by }}</b></div>
              <div class="kv"><span>Authorized at</span><b>{{ when(s.at) }}</b></div>
              <div class="kv"><span>Settlement type</span><b>Simulated authorization</b></div>
            </div>
          </section>

          <section class="card pad">
            <h2>Audit timeline</h2>
            <div class="timeline">
              @for (l of timeline(s.job); track l.at + l.action; let i = $index) {
                <div class="item">
                  <b class="num">{{ i + 1 }}</b>
                  <div>
                    <h3>{{ clock(l.at) }} · {{ l.action }}</h3>
                    <p class="small">{{ l.detail }}</p>
                  </div>
                </div>
              }
            </div>
          </section>
        </div>
      } @else {
        <section class="card pad">
          <div class="call good">
            <b>No authorizations yet</b>
            <p>The first approval creates one simulated record linked to the signed review and evidence version.</p>
          </div>
        </section>
      }
    }
  `,
})
export class FinancePage {
  readonly view = input('settlement-register');
  private readonly svc = inject(WorkflowService);
  protected readonly val = val;
  protected readonly money = money;
  protected readonly pad = pad2;
  protected readonly clock = fmtClock;
  protected readonly when = fmtDateTime;
  protected readonly p = this.svc.project;
  protected readonly settleId = signal('');

  protected readonly selected = computed(
    () => this.p().settlements.find((s) => s.id === this.settleId()) ?? this.p().settlements[0],
  );
  protected readonly verified = computed(() =>
    this.p().jobs.filter((j) => j.status === 'Verified').map((j) => j.id),
  );
  protected readonly duplicates = computed(() => {
    const s = this.p().settlements;
    return s.length - new Set(s.map((x) => x.job)).size;
  });
  protected readonly workflowLog = computed(() => this.p().audit.filter((l) => l.kind === 'workflow'));

  protected jobOf(id: string) {
    return this.p().jobs.find((j) => j.id === id);
  }
  protected evidenceOf(s: { job: string; eid: string }) {
    return this.jobOf(s.job)?.evidence.find((e) => e.id === s.eid);
  }
  protected timeline(job: string) {
    return this.p()
      .audit.filter((l) => l.target === job && l.kind === 'workflow')
      .slice()
      .reverse();
  }

  protected exportCsv(): void {
    const p = this.p();
    download(
      'InfraPulse-Settlement-register.csv',
      toCsv([
        ['Authorization', 'Work order', 'Amount INR', 'Decision reference', 'Evidence', 'Time UTC'],
        ...p.settlements.map((s) => [s.id, s.job, s.amount, s.ref, s.eid, s.at]),
      ]),
    );
  }
}
