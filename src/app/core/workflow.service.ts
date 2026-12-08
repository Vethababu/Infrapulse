import { Injectable, computed, signal } from '@angular/core';
import { AppState, Job, Person, Project } from './models';
import { Ctx, need, seed } from './rules';

const KEY = 'infrapulse.frontend.v2';
const SESSION = 'infrapulse.session.v2';
/** Simulated network latency so loading states are visible. Remove when the real API is connected. */
const LATENCY_MS = 250;

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Single source of truth for the demo. State lives in the browser (localStorage) and every command
 * is async and returns a plain-language error, exactly like a call to the workflow API would.
 * To connect the real API (K11), replace `run()` with HTTP calls and keep the method signatures.
 */
@Injectable({ providedIn: 'root' })
export class WorkflowService {
  readonly ephemeral: boolean;
  readonly state = signal<AppState>(seed());
  readonly personId = signal('PM-01');
  readonly projectId = signal('MUM');
  /** Lazy-loaded sample photograph (kept out of the main bundle). */
  readonly samplePhoto = signal('');

  readonly actor = computed<Person>(() => {
    const people = this.state().people;
    return (
      people.find((u) => u.id === this.personId() && u.active) ??
      people.find((u) => u.active) ??
      people[0]
    );
  });

  readonly project = computed<Project>(() => {
    const a = this.actor();
    const projects = this.state().projects;
    const wanted = a.role === 'Administrator' ? this.projectId() : a.project;
    return projects.find((p) => p.id === wanted) ?? projects[0];
  });

  /** Jobs the signed-in account may see in the vendor and field screens. */
  readonly myJobs = computed<Job[]>(() => {
    const a = this.actor();
    const p = this.project();
    if (a.role === 'Vendor / contractor' || a.role === 'Site engineer') {
      return p.jobs.filter((j) => j.vendor === a.vendor && (!a.zone || a.zone === j.zone));
    }
    return p.jobs;
  });

  constructor() {
    let ephemeral = false;
    try {
      const stored = this.read();
      if (stored) this.state.set(stored);
      else localStorage.setItem(KEY, JSON.stringify(this.state()));
      const person = sessionStorage.getItem(SESSION);
      if (person && this.state().people.some((u) => u.id === person && u.active)) this.personId.set(person);
    } catch {
      ephemeral = true;
    }
    this.ephemeral = ephemeral;
    this.projectId.set(this.actor().project);
    window.addEventListener('storage', (e) => {
      if (e.key === KEY && !this.ephemeral) {
        const next = this.read();
        if (next) this.state.set(next);
      }
    });
    import('./sample-photo').then((m) => this.samplePhoto.set(m.SAMPLE_PHOTO));
  }

  private read(): AppState | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AppState;
      return parsed.version === 2 ? parsed : null;
    } catch {
      return null;
    }
  }

  private write(next: AppState): void {
    if (this.ephemeral) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      throw new Error('Unable to save changes. Browser storage may be full. Try a smaller image or free storage.');
    }
  }

  setPerson(id: string): void {
    this.personId.set(id);
    try {
      sessionStorage.setItem(SESSION, id);
    } catch {
      /* session storage can be blocked; the choice then lasts until reload */
    }
    this.projectId.set(this.actor().project);
  }

  /** Runs one command against a fresh copy of the latest state, then saves and publishes it. */
  async run<T>(fn: (c: Ctx) => T): Promise<T> {
    await delay(LATENCY_MS);
    const latest = this.ephemeral ? this.state() : (this.read() ?? this.state());
    const next = structuredClone(latest);
    const a = next.people.find((u) => u.id === this.personId() && u.active);
    const p = next.projects.find((x) => x.id === this.project().id);
    need(a && p, 'Account or project changed. Refresh your session.');
    const result = fn({ s: next, p, a });
    this.write(next);
    this.state.set(next);
    return result;
  }

  /** Re-reads the saved state, like reloading a work item from the server (K11). */
  async refresh(): Promise<void> {
    await delay(LATENCY_MS);
    if (!this.ephemeral) {
      const latest = this.read();
      if (latest) this.state.set(latest);
    }
  }

  async reset(): Promise<void> {
    const fresh = seed();
    if (!this.ephemeral) localStorage.setItem(KEY, JSON.stringify(fresh));
    this.state.set(fresh);
    this.setPerson('PM-01');
  }

  photoSrc(photo: string | undefined): string {
    if (!photo) return '';
    if (photo === 'sample') return this.samplePhoto();
    return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) ? photo : '';
  }
}
