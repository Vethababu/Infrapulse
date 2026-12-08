import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { NAV } from './core/models';
import { UiService } from './core/ui.service';
import { WorkflowService } from './core/workflow.service';
import { val } from './core/format';

const ICONS: Record<string, string> = {
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  zones: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16',
  vendors: 'M4 20v-3a5 5 0 0 1 10 0v3 M9 10a3 3 0 1 0 0-6 3 3 0 1 0 0 6 M16 5a3 3 0 0 1 0 6 M17 14a5 5 0 0 1 4 5',
  'work-plan': 'M5 4h14v16H5z M8 9h8 M8 13h5',
  reports: 'M3 21h18 M5 17v-5 M11 17V4 M17 17V8',
  'my-jobs': 'M4 7h16v12H4z M9 7V5h6v2',
  'field-dashboard': 'M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z',
  capture: 'M4 8h4l2-3h4l2 3h4v11H4z M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 1 0 0 7',
  'evidence-history': 'M12 7v5l3 2 M21 12a9 9 0 1 1-3-6.7 M21 4v5h-5',
  'review-queue': 'M9 11l3 3 8-8 M20 12v7H4V5h10',
  'review-history': 'M12 7v5l3 2 M21 12a9 9 0 1 1-3-6.7 M21 4v5h-5',
  'settlement-register': 'M4 4h16v16H4z M4 10h16 M10 4v16',
  'audit-history': 'M12 7v5l3 2 M21 12a9 9 0 1 1-3-6.7 M21 4v5h-5',
  projects: 'M3 7h7l2 2h9v10H3z',
  'people-roles': 'M4 20v-3a5 5 0 0 1 10 0v3 M9 10a3 3 0 1 0 0-6 3 3 0 1 0 0 6 M16 5a3 3 0 0 1 0 6 M17 14a5 5 0 0 1 4 5',
  'membership-history': 'M12 7v5l3 2 M21 12a9 9 0 1 1-3-6.7 M21 4v5h-5',
};

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip" href="#main">Skip to workspace</a>

    <div class="mobilebar">
      <div class="brand"><span class="mark">IP</span>InfraPulse</div>
      <button type="button" (click)="menuOpen.set(!menuOpen())" [attr.aria-expanded]="menuOpen()">Menu</button>
    </div>

    <div class="shell">
      <aside [class.open]="menuOpen()">
        <div class="brand"><span class="mark">IP</span>InfraPulse</div>
        <div class="navgroup">Workspace</div>
        <nav aria-label="Workspace">
          @for (n of nav(); track n.path) {
            <a class="navbtn" [routerLink]="['/', n.path]" routerLinkActive="active" ariaCurrentWhenActive="page"
               (click)="menuOpen.set(false)">
              <svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path [attr.d]="icon(n.path)" /></svg>
              {{ n.label }}
            </a>
          }
        </nav>
        <div class="sidefoot">
          <span class="micro">Current project</span>
          <strong>{{ svc.project().name }}</strong>
        </div>
      </aside>

      <div class="content">
        <header class="topbar">
          <nav class="crumbs" aria-label="Breadcrumb">
            <span>Projects</span><i>/</i><span>{{ svc.project().name }}</span><i>/</i
            ><span aria-current="page">{{ view() }}</span>
          </nav>
          <div class="topright">
            @if (svc.actor().role === 'Administrator' && svc.state().projects.length > 1) {
              <select aria-label="Project" (change)="svc.projectId.set(val($event))">
                @for (p of svc.state().projects; track p.id) {
                  <option [value]="p.id" [selected]="p.id === svc.project().id">{{ p.name }}</option>
                }
              </select>
            }
            <select class="account" aria-label="Demo account" (change)="switchAccount(val($event))">
              @for (u of people(); track u.id) {
                <option [value]="u.id" [selected]="u.id === svc.actor().id">{{ u.role }} · {{ u.id }}</option>
              }
            </select>
          </div>
        </header>

        <main id="main" class="layout">
          <router-outlet />
          <footer>
            <span class="micro">
              Devspark <i>/</i> Frontend MVP <b>•</b>
              {{ svc.ephemeral ? 'Session-only demo · storage unavailable' : 'Simulated data' }}
            </span>
            <button type="button" class="btn link" (click)="confirmReset()">Reset demo</button>
          </footer>
        </main>
      </div>
    </div>

    <dialog #dlg (close)="ui.close()">
      @if (ui.dialog(); as cfg) {
        <form (submit)="submit($event, cfg)">
          <div class="dialoghead">
            <h2>{{ cfg.title }}</h2>
            <button type="button" aria-label="Close dialog" (click)="ui.close()">×</button>
          </div>
          @if (cfg.intro) {
            <p class="muted">{{ cfg.intro }}</p>
          }
          @for (f of cfg.fields; track f.name) {
            <label class="field">
              {{ f.label }}
              @if (f.type === 'select') {
                <select [name]="f.name">
                  @for (o of f.options; track o[0]) {
                    <option [value]="o[0]" [selected]="o[0] === f.value">{{ o[1] }}</option>
                  }
                </select>
              } @else {
                <input [name]="f.name" [type]="f.type ?? 'text'" [value]="f.value ?? ''"
                       [required]="f.required !== false" [attr.min]="f.attrs?.['min']"
                       [attr.max]="f.attrs?.['max']" [attr.step]="f.attrs?.['step']"
                       [attr.pattern]="f.attrs?.['pattern']" [attr.maxlength]="f.attrs?.['maxlength']" />
              }
            </label>
          }
          <p class="error" role="alert">{{ dialogError() }}</p>
          <div class="actions">
            <button class="btn primary" [disabled]="saving()">{{ saving() ? 'Saving…' : cfg.saveLabel }}</button>
            <button type="button" class="btn" (click)="ui.close()">Cancel</button>
          </div>
        </form>
      }
    </dialog>

    <div id="notice" role="status" aria-live="polite">{{ ui.notice() }}</div>
  `,
})
export class App {
  protected readonly svc = inject(WorkflowService);
  protected readonly ui = inject(UiService);
  private readonly router = inject(Router);
  protected readonly val = val;

  protected readonly menuOpen = signal(false);
  protected readonly dialogError = signal('');
  protected readonly saving = signal(false);
  private readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');

  protected readonly nav = computed(() => NAV[this.svc.actor().role]);
  protected readonly people = computed(() => this.svc.state().people.filter((u) => u.active));

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  protected readonly view = computed(() => {
    const path = this.url().split('/')[1]?.split('?')[0];
    return this.nav().find((n) => n.path === path)?.label ?? this.nav()[0].label;
  });

  constructor() {
    effect(() => {
      const cfg = this.ui.dialog();
      const el = this.dlg()?.nativeElement;
      if (!el) return;
      if (cfg && !el.open) {
        this.dialogError.set('');
        el.showModal();
      } else if (!cfg && el.open) {
        el.close();
      }
    });
  }

  protected icon(path: string): string {
    return ICONS[path] ?? 'M4 5h16v14H4z M7 9h10 M7 13h7';
  }

  protected switchAccount(id: string): void {
    this.svc.setPerson(id);
    this.ui.notice.set('');
    this.menuOpen.set(false);
    this.router.navigate(['/', NAV[this.svc.actor().role][0].path]);
  }

  protected async submit(e: Event, cfg: NonNullable<ReturnType<UiService['dialog']>>): Promise<void> {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.target as HTMLFormElement)) as Record<string, string>;
    this.saving.set(true);
    try {
      await cfg.submit(values);
      this.ui.close();
    } catch (err) {
      this.dialogError.set(err instanceof Error ? err.message : 'The action could not be completed.');
    } finally {
      this.saving.set(false);
    }
  }

  protected confirmReset(): void {
    this.ui.open({
      title: 'Reset this browser demo?',
      intro:
        'This replaces local work orders, photos, decisions and memberships with the original Zone A scenario.',
      fields: [],
      saveLabel: 'Reset local data',
      submit: async () => {
        await this.svc.reset();
        this.router.navigate(['/', NAV[this.svc.actor().role][0].path]);
        this.ui.say('Demo reset to the original scenario.');
      },
    });
  }
}
