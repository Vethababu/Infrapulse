import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { download, pad2, pillClass, toCsv, val } from '../core/format';
import { Job } from '../core/models';
import { blockReason, log, need, zoneName } from '../core/rules';
import { UiService } from '../core/ui.service';
import { WorkflowService } from '../core/workflow.service';
import { AuditList, ZoneMap } from '../shared/shared';

@Component({
  selector: 'ip-manager',
  imports: [RouterLink, NgTemplateOutlet, ZoneMap, AuditList],
  template: `
    <div class="ey">Project manager <i>/</i> {{ p().name }}</div>

    <ng-template #jobTable let-jobs>
      @if (jobs.length) {
        <div class="tablewrap">
          <table>
            <thead>
              <tr><th>Work order</th><th>Activity</th><th>Vendor</th><th>Zone</th><th>Work state</th><th>Dependency</th></tr>
            </thead>
            <tbody>
              @for (j of jobs; track j.id) {
                <tr>
                  <td>{{ j.id }}</td>
                  <td>{{ j.name }}</td>
                  <td>{{ j.vendor }}</td>
                  <td>{{ zname(j.zone) }}</td>
                  <td><span class="pill" [class]="pill(j.status)">{{ j.status }}</span></td>
                  <td>{{ j.pre || 'None' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <div class="empty">Create a work order to begin.</div>
      }
    </ng-template>

    @switch (view()) {
      @case ('zones') {
        <div class="title">
          <div><h1>Zones &amp; map</h1><p>Manage the areas where work can be reserved.</p></div>
          <button type="button" class="btn primary" (click)="newZone()">Add zone</button>
        </div>
        @if (zone(); as z) {
          <div class="pair">
            <section class="card">
              <div class="head">
                <h2>{{ z.name }}</h2>
                <label class="inline">Zone
                  <select aria-label="Zone" (change)="zoneId.set(val($event))">
                    @for (o of p().zones; track o.id) {
                      <option [value]="o.id" [selected]="o.id === z.id">{{ o.name }}</option>
                    }
                  </select>
                </label>
              </div>
              <ip-zone-map [zone]="z" />
            </section>
            <section class="card pad">
              <h2>Zone definition</h2>
              <div class="kv"><span>Pincode</span><b>{{ z.pin }}</b></div>
              <div class="kv"><span>Centre</span><b>{{ z.lat }}, {{ z.lon }}</b></div>
              <div class="kv"><span>Geofence radius</span><b>{{ z.radius }} m</b></div>
              <div class="kv"><span>Assigned work orders</span><b>{{ countJobs(z.id) }}</b></div>
            </section>
          </div>
        } @else {
          <div class="empty">Add a zone with its location and radius.</div>
        }
      }
      @case ('vendors') {
        <div class="title">
          <div><h1>Vendor directory</h1><p>Project vendors and their current assignments.</p></div>
          <button type="button" class="btn primary" (click)="newVendor()">Register vendor</button>
        </div>
        <section class="card">
          <div class="tablewrap">
            <table>
              <thead><tr><th>Vendor</th><th>Work orders</th><th>Verified</th></tr></thead>
              <tbody>
                @for (v of p().vendors; track v) {
                  <tr><td>{{ v }}</td><td>{{ vendorJobs(v) }}</td><td>{{ vendorVerified(v) }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
      @case ('work-plan') {
        <div class="title">
          <div><h1>Work plan</h1><p>Allocate work in sequence and inspect its dependencies.</p></div>
          <button type="button" class="btn primary" (click)="newJob()">Allocate work</button>
        </div>
        <section class="card">
          <ng-container *ngTemplateOutlet="jobTable; context: { $implicit: p().jobs }" />
        </section>
      }
      @case ('reports') {
        <div class="title">
          <div><h1>Project report</h1><p>Work states and recent decisions in this project.</p></div>
          <button type="button" class="btn" (click)="exportCsv()">Download CSV</button>
        </div>
        <div class="three">
          <section class="card stat"><div><span class="small">Work orders</span><strong>{{ n(p().jobs.length) }}</strong></div><span class="pill">In scope</span></section>
          <section class="card stat"><div><span class="small">Under inspection</span><strong>{{ n(review().length) }}</strong></div><span class="pill warn">Review queue</span></section>
          <section class="card stat"><div><span class="small">Verified</span><strong>{{ n(verified()) }}</strong></div><span class="pill ok">Milestones</span></section>
        </div>
        <section class="card">
          <div class="head"><h2>Activity timeline</h2></div>
          <ip-audit-list [entries]="p().audit" />
        </section>
      }
      @default {
        <div class="title">
          <div><h1>Project overview</h1><p>Coordinate vendors, site evidence and work-zone handovers.</p></div>
          <button type="button" class="btn primary" (click)="newJob()">Allocate work</button>
        </div>
        <div class="three">
          <section class="card stat"><div><span class="small">Work orders</span><strong>{{ n(p().jobs.length) }}</strong></div><span class="pill">Scheduled</span></section>
          <section class="card stat"><div><span class="small">Reserved zones</span><strong>{{ n(active().length) }}</strong></div><span class="pill ok">In use</span></section>
          <section class="card stat"><div><span class="small">Blocked starts</span><strong>{{ n(blocked().length) }}</strong></div><span class="pill warn">Dependency</span></section>
        </div>
        <div class="pair">
          <section class="card">
            <div class="head">
              <h2>{{ zone()?.name ?? 'Work area' }}</h2>
              <a class="btn link" routerLink="/zones">View zones</a>
            </div>
            @if (zone(); as z) {
              <ip-zone-map [zone]="z" />
            } @else {
              <div class="empty">Add a zone to map your project.</div>
            }
          </section>
          <section class="card pad">
            <span class="micro">Coordination</span>
            <h2>Work sequence</h2>
            @for (j of p().jobs.slice(0, 3); track j.id; let i = $index) {
              <div class="item">
                <b class="num">{{ i + 1 }}</b>
                <div>
                  <h3>{{ j.id }} · {{ j.name }}</h3>
                  <p class="small">{{ reason(j) || j.vendor + ' · ' + j.status }}</p>
                </div>
              </div>
            } @empty {
              <div class="empty">No scheduled work.</div>
            }
            <div class="actions"><a class="btn" routerLink="/work-plan">Open work plan</a></div>
          </section>
        </div>
        <div class="gap">
          <section class="card">
            <div class="head"><h2>Work orders</h2><span class="pill">{{ p().jobs.length }} total</span></div>
            <ng-container *ngTemplateOutlet="jobTable; context: { $implicit: p().jobs }" />
          </section>
        </div>
      }
    }
  `,
})
export class ManagerPage {
  readonly view = input('overview');
  private readonly svc = inject(WorkflowService);
  private readonly ui = inject(UiService);
  protected readonly val = val;
  protected readonly pill = pillClass;
  protected readonly p = this.svc.project;
  protected readonly zoneId = signal('');
  protected readonly zone = computed(() => this.p().zones.find((z) => z.id === this.zoneId()) ?? this.p().zones[0]);
  protected readonly active = computed(() =>
    this.p().jobs.filter((j) => !['Verified', 'Planned'].includes(j.status)),
  );
  protected readonly blocked = computed(() => this.p().jobs.filter((j) => blockReason(this.p(), j)));
  protected readonly review = computed(() => this.p().jobs.filter((j) => j.status === 'Awaiting inspection'));
  protected readonly verified = computed(() => this.p().jobs.filter((j) => j.status === 'Verified').length);

  protected n(v: number): string {
    return pad2(v);
  }
  protected zname(id: string): string {
    return zoneName(this.p(), id);
  }
  protected reason(j: Job): string {
    return blockReason(this.p(), j);
  }
  protected countJobs(zone: string): number {
    return this.p().jobs.filter((j) => j.zone === zone).length;
  }
  protected vendorJobs(v: string): number {
    return this.p().jobs.filter((j) => j.vendor === v).length;
  }
  protected vendorVerified(v: string): number {
    return this.p().jobs.filter((j) => j.vendor === v && j.status === 'Verified').length;
  }

  private clean(s: string): string {
    const t = s.trim();
    need(t, 'Enter a name.');
    return t;
  }
  private distinct(names: string[], name: string): void {
    need(!names.some((x) => x.toLowerCase() === name.toLowerCase()), 'That name is already in use.');
  }

  protected newZone(): void {
    this.ui.open({
      title: 'Add zone',
      saveLabel: 'Save',
      fields: [
        { name: 'name', label: 'Name', attrs: { maxlength: '65' } },
        { name: 'pin', label: 'Pincode', attrs: { pattern: '[0-9]{6}', maxlength: '6' } },
        { name: 'lat', label: 'Centre latitude', type: 'number', attrs: { step: 'any', min: '-90', max: '90' } },
        { name: 'lon', label: 'Centre longitude', type: 'number', attrs: { step: 'any', min: '-180', max: '180' } },
        { name: 'radius', label: 'Radius (metres)', type: 'number', attrs: { min: '1', max: '10000' } },
      ],
      submit: (d) =>
        this.svc.run(({ p, a }) => {
          need(a.role === 'Project manager', 'This account does not have access to this action.');
          const name = this.clean(d['name']);
          this.distinct(p.zones.map((z) => z.name), name);
          const id = 'Z' + (p.zones.length + 1);
          p.zones.push({ id, name, pin: d['pin'], lat: +d['lat'], lon: +d['lon'], radius: +d['radius'] });
          this.zoneId.set(id);
          log(p, a, 'Defined zone', name);
        }).then(() => this.ui.say('Zone added.')),
    });
  }

  protected newVendor(): void {
    this.ui.open({
      title: 'Register vendor',
      saveLabel: 'Save',
      fields: [{ name: 'name', label: 'Name', attrs: { maxlength: '65' } }],
      submit: (d) =>
        this.svc.run(({ p, a }) => {
          const name = this.clean(d['name']);
          this.distinct(p.vendors, name);
          p.vendors.push(name);
          log(p, a, 'Registered vendor', name);
        }).then(() => this.ui.say('Vendor registered.')),
    });
  }

  protected newJob(): void {
    const p = this.p();
    if (!p.zones.length || !p.vendors.length) {
      this.ui.say('Add a zone and register a vendor first.');
      return;
    }
    this.ui.open({
      title: 'Allocate work',
      saveLabel: 'Save',
      fields: [
        { name: 'name', label: 'Activity', attrs: { maxlength: '80' } },
        { name: 'vendor', label: 'Vendor', type: 'select', options: p.vendors.map((v) => [v, v]) },
        { name: 'zone', label: 'Zone', type: 'select', options: p.zones.map((z) => [z.id, z.name]) },
        {
          name: 'pre',
          label: 'Prerequisite',
          type: 'select',
          options: [['', 'None'], ...p.jobs.map((j): [string, string] => [j.id, `${j.id} · ${j.name}`])],
        },
        { name: 'amount', label: 'Simulated milestone amount (INR)', type: 'number', attrs: { min: '0', step: '1', max: '99999999' } },
      ],
      submit: (d) =>
        this.svc.run(({ p, a }) => {
          need(a.role === 'Project manager', 'This account does not have access to this action.');
          need(
            p.zones.some((z) => z.id === d['zone']) &&
              p.vendors.includes(d['vendor']) &&
              (!d['pre'] || p.jobs.some((j) => j.id === d['pre'])),
            'Allocation options changed.',
          );
          const last = Math.max(...p.jobs.map((j) => Number(/(\d+)$/.exec(j.id)?.[1] ?? 100)), 100);
          const name = this.clean(d['name']);
          const job: Job = {
            id: 'WO-' + (last + 1),
            name,
            summary: name,
            description: '',
            vendor: d['vendor'],
            zone: d['zone'],
            pre: d['pre'],
            amount: +d['amount'],
            status: 'Planned',
            evidence: [],
          };
          p.jobs.push(job);
          log(p, a, 'Allocated', job.id, `${name} assigned to ${job.vendor}.`);
        }).then(() => this.ui.say('Work allocated.')),
    });
  }

  protected exportCsv(): void {
    const p = this.p();
    download(
      'InfraPulse-' + this.view() + '.csv',
      toCsv([
        ['Work order', 'Activity', 'Vendor', 'Zone', 'Status', 'Predecessor'],
        ...p.jobs.map((j) => [j.id, j.name, j.vendor, zoneName(p, j.zone), j.status, j.pre]),
      ]),
    );
  }
}
