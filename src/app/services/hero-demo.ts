import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { WorkItemService } from './work-item';
import { demoPhoto } from '../shared/ui';

interface DemoStep {
  text: string;
  route: string;
  run?: () => Promise<unknown>;
}

/** One-click walkthrough of the Zone A handover for the mentor/judges. */
@Injectable({ providedIn: 'root' })
export class HeroDemo {
  private svc = inject(WorkItemService);
  private router = inject(Router);

  readonly running = signal(false);
  readonly step = signal(0);
  readonly text = signal('');
  readonly total = signal(0);
  private cancelled = false;

  private wait(ms: number) {
    return new Promise(r => setTimeout(r, ms));
  }

  private gps = { lat: 18.9388, lng: 72.8354, accuracyM: 6 };

  private tryStart = async (id: string) => {
    try {
      await firstValueFrom(this.svc.start(id));
      this.svc.startMessages.update(m => ({ ...m, [id]: { text: 'Started. Server accepted the request.', tone: 'success' } }));
    } catch (e: any) {
      const c = e?.error;
      this.svc.startMessages.update(m => ({ ...m, [id]: { text: `Blocked by task ${c?.blockingTaskId}: ${c?.message}`, tone: 'danger' } }));
    }
  };

  private steps: DemoStep[] = [
    { text: 'Zone A, pincode 400001. Vendor A trenches first; Vendor B resurfaces after.', route: '/tasks', run: async () => this.svc.reset() },
    { text: 'Vendor B tries to start early. The server refuses: Trenching is not verified.', route: '/tasks', run: () => this.tryStart('RSF-002') },
    { text: 'Vendor A starts trenching.', route: '/tasks', run: () => this.tryStart('TRN-001') },
    {
      text: 'Site engineer captures photo, GPS and device time. Evidence v1 uploaded.', route: '/evidence/TRN-001',
      run: () => firstValueFrom(this.svc.submitEvidence('TRN-001', {
        photoDataUrl: demoPhoto(false), ...this.gps, capturedAt: new Date(Date.now() - 90_000).toISOString(),
        notes: 'Trench dug to 1.2 m along the east kerb.',
      })),
    },
    {
      text: 'AI flags a missing safety barrier (72%). Inspector returns it with remarks.', route: '/review',
      run: () => firstValueFrom(this.svc.decide('TRN-001', 'Returned', 'Safety barrier missing at trench edge. Re-capture with barrier visible.')),
    },
    { text: 'Vendor B is still blocked while rework is pending.', route: '/tasks', run: () => this.tryStart('RSF-002') },
    {
      text: 'Vendor A fixes the site and uploads evidence v2.', route: '/evidence/TRN-001',
      run: () => firstValueFrom(this.svc.submitEvidence('TRN-001', {
        photoDataUrl: demoPhoto(true), ...this.gps, capturedAt: new Date(Date.now() - 60_000).toISOString(),
        notes: 'Barrier tape and posts installed on both sides.',
      })),
    },
    {
      text: 'AI score 91% passes the 85% gate. Inspector verifies the milestone.', route: '/review',
      run: () => firstValueFrom(this.svc.decide('TRN-001', 'Approved', 'Barrier in place, depth marker visible. Verified.')),
    },
    { text: 'Zone A released. Vendor B can now start resurfacing.', route: '/tasks', run: () => this.tryStart('RSF-002') },
    { text: 'Full decision history: v1 returned, v2 verified, settlement recorded.', route: '/history/TRN-001' },
  ];

  async run(): Promise<void> {
    if (this.running()) return;
    this.cancelled = false;
    this.running.set(true);
    this.total.set(this.steps.length);
    for (let i = 0; i < this.steps.length; i++) {
      if (this.cancelled) break;
      const s = this.steps[i];
      this.step.set(i + 1);
      this.text.set(s.text);
      await this.router.navigateByUrl(s.route);
      await this.wait(900);
      if (this.cancelled) break;
      await s.run?.();
      await this.wait(2600);
    }
    this.running.set(false);
  }

  stop(): void {
    this.cancelled = true;
    this.running.set(false);
  }
}
