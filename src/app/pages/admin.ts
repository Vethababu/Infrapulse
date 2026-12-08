import { Component, computed, inject, input, signal } from '@angular/core';
import { scopeOf } from '../core/format';
import { Person, Role, ROLES } from '../core/models';
import { log, need, newProject, zoneName } from '../core/rules';
import { UiService } from '../core/ui.service';
import { WorkflowService } from '../core/workflow.service';
import { AuditList } from '../shared/shared';

const PREFIX: Record<Role, string> = {
  'Project manager': 'PM',
  'Vendor / contractor': 'VN',
  'Site engineer': 'SE',
  'Quality inspector': 'QI',
  'Finance officer': 'FN',
  Administrator: 'AD',
};

@Component({
  selector: 'ip-admin',
  imports: [AuditList],
  template: `
    <div class="ey">Administrator <i>/</i> {{ p().name }}</div>

    @switch (view()) {
      @case ('projects') {
        <div class="title">
          <div><h1>Projects</h1><p>Create a workspace and assign its project members.</p></div>
          <button type="button" class="btn primary" (click)="addProject()">Create project</button>
        </div>
        <section class="card">
          <div class="tablewrap">
            <table>
              <thead><tr><th>Project</th><th>Zones</th><th>Vendors</th><th>Work orders</th></tr></thead>
              <tbody>
                @for (x of svc.state().projects; track x.id) {
                  <tr><td>{{ x.name }}</td><td>{{ x.zones.length }}</td><td>{{ x.vendors.length }}</td><td>{{ x.jobs.length }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
      @case ('membership-history') {
        <div class="title"><div><h1>Membership history</h1><p>Every change to a project, role or access, with who made it.</p></div></div>
        <section class="card"><ip-audit-list [entries]="membershipLog()" /></section>
      }
      @default {
        <div class="title">
          <div><h1>People &amp; roles</h1><p>Set project memberships and manage access for each vendor.</p></div>
          <button type="button" class="btn primary" (click)="editMember()">Add member</button>
        </div>
        <section class="card">
          <div class="head"><h2>Project memberships</h2></div>
          <div class="tablewrap">
            <table>
              <thead><tr><th>Demo account</th><th>Project role</th><th>Scope</th><th>Access</th></tr></thead>
              <tbody>
                @for (u of members(); track u.id) {
                  <tr [class.selrow]="u.id === current()?.id">
                    <td><button type="button" class="rowbtn" [attr.aria-pressed]="u.id === current()?.id"
                                (click)="selectedId.set(u.id)">{{ u.id }}</button></td>
                    <td>{{ u.role }}</td>
                    <td>{{ scope(u) }}</td>
                    <td><span class="pill" [class.ok]="u.active">{{ u.active ? 'Active' : 'Inactive' }}</span></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        @if (current(); as u) {
          <section class="card pad gap">
            <h2>Selected membership · {{ u.id }}</h2>
            <p class="muted">{{ describe(u) }}</p>
            <div class="actions">
              <button type="button" class="btn" (click)="editMember(u)">Edit role</button>
              <button type="button" class="btn" (click)="toggle(u)">
                {{ u.active ? 'Deactivate membership' : 'Reactivate membership' }}
              </button>
            </div>
          </section>
        }
      }
    }
  `,
})
export class AdminPage {
  readonly view = input('people-roles');
  protected readonly svc = inject(WorkflowService);
  private readonly ui = inject(UiService);
  protected readonly p = this.svc.project;
  protected readonly selectedId = signal('');

  protected readonly members = computed(() =>
    this.svc.state().people.filter((u) => u.project === this.p().id && u.role !== 'Administrator'),
  );
  protected readonly current = computed(
    () => this.members().find((u) => u.id === this.selectedId()) ?? this.members()[0],
  );
  protected readonly membershipLog = computed(() => this.p().audit.filter((l) => l.kind === 'membership'));

  protected scope(u: Person): string {
    return scopeOf(u, this.p());
  }

  protected describe(u: Person): string {
    const where = u.zone ? ` in ${zoneName(this.p(), u.zone)}` : '';
    switch (u.role) {
      case 'Project manager':
        return `The project manager allocates work and monitors zones, vendors and dependencies in ${this.p().name}.`;
      case 'Vendor / contractor':
        return `The vendor can start and track work for ${u.vendor} only. A start is accepted only when its predecessor is verified and the zone is free.`;
      case 'Site engineer':
        return `The site engineer can submit evidence for ${u.vendor}${where}. Milestone approval requires a quality inspector.`;
      case 'Quality inspector':
        return 'The quality inspector reviews evidence and approves or returns each milestone. Only an inspector can verify work.';
      default:
        return 'The finance officer views simulated authorizations and traces each one to its review. Finance cannot change a decision.';
    }
  }

  protected addProject(): void {
    this.ui.open({
      title: 'Create project',
      saveLabel: 'Save',
      fields: [{ name: 'name', label: 'Name', attrs: { maxlength: '65' } }],
      submit: (d) =>
        this.svc
          .run(({ s, a }) => {
            need(a.role === 'Administrator', 'This account does not have access to this action.');
            const name = d['name'].trim();
            need(name, 'Enter a name.');
            need(!s.projects.some((x) => x.name.toLowerCase() === name.toLowerCase()), 'That name is already in use.');
            const proj = newProject(name, 'P' + (s.projects.length + 1));
            s.projects.push(proj);
            log(proj, a, 'Project created', name, 'Add a project manager under People & roles.', 'membership');
            return proj.id;
          })
          .then((id) => {
            this.svc.projectId.set(id);
            this.ui.say('Project created. Add a project manager under People & roles.');
          }),
    });
  }

  protected editMember(existing?: Person): void {
    const p = this.p();
    const roles = ROLES.filter((r) => r !== 'Administrator');
    this.ui.open({
      title: existing ? 'Edit access' : 'Add member',
      saveLabel: 'Save',
      fields: [
        { name: 'name', label: 'Display name', value: existing?.name ?? '', attrs: { maxlength: '65' } },
        { name: 'role', label: 'Role', type: 'select', value: existing?.role, options: roles.map((r): [string, string] => [r, r]) },
        {
          name: 'vendor',
          label: 'Vendor scope (contractor and engineer)',
          type: 'select',
          value: existing?.vendor ?? '',
          options: [['', 'Project-wide'], ...p.vendors.map((v): [string, string] => [v, v])],
        },
        {
          name: 'zone',
          label: 'Zone scope (engineer)',
          type: 'select',
          value: existing?.zone ?? '',
          options: [['', 'All zones'], ...p.zones.map((z): [string, string] => [z.id, z.name])],
        },
        {
          name: 'active',
          label: 'Access',
          type: 'select',
          value: existing?.active === false ? 'no' : 'yes',
          options: [['yes', 'Active'], ['no', 'Inactive']],
        },
      ],
      submit: (d) =>
        this.svc
          .run(({ s, p, a }) => {
            need(a.role === 'Administrator', 'This account does not have access to this action.');
            const name = d['name'].trim();
            need(name, 'Enter a name.');
            const role = d['role'] as Role;
            const needsVendor = role === 'Vendor / contractor' || role === 'Site engineer';
            need(!needsVendor || p.vendors.includes(d['vendor']), 'Select a vendor for this role.');
            const fields = {
              name,
              role,
              project: p.id,
              vendor: needsVendor ? d['vendor'] : '',
              zone: role === 'Site engineer' ? d['zone'] : '',
              active: d['active'] === 'yes',
            };
            if (existing) {
              const u = s.people.find((x) => x.id === existing.id);
              need(u && u.role !== 'Administrator' && u.project === p.id, 'Membership is unavailable.');
              Object.assign(u, fields);
              log(p, a, 'Access updated', u.id, `${role} · ${scopeOf(u, p)}.`, 'membership');
              return u.id;
            }
            const prefix = PREFIX[role];
            const n = s.people.filter((x) => x.id.startsWith(prefix + '-')).length + 1;
            const u: Person = { id: `${prefix}-${String(n).padStart(2, '0')}`, ...fields };
            s.people.push(u);
            log(p, a, 'Membership added', u.id, `${role} · ${scopeOf(u, p)}.`, 'membership');
            return u.id;
          })
          .then((id) => {
            this.selectedId.set(id);
            this.ui.say('Membership saved.');
          }),
    });
  }

  protected async toggle(u: Person): Promise<void> {
    try {
      await this.svc.run(({ s, p, a }) => {
        need(a.role === 'Administrator', 'This account does not have access to this action.');
        const x = s.people.find((y) => y.id === u.id);
        need(x && x.role !== 'Administrator', 'Membership is unavailable.');
        x.active = !x.active;
        log(p, a, x.active ? 'Membership reactivated' : 'Membership deactivated', x.id, x.role + '.', 'membership');
      });
      this.ui.say('Membership updated.');
    } catch (err) {
      this.ui.fail(err);
    }
  }
}
