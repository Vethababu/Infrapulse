import { Injectable, computed, effect, signal } from '@angular/core';
import { Observable, delay, of, throwError } from 'rxjs';
import {
  AiFinding,
  AuditEvent,
  Decision,
  EvidenceSubmission,
  WorkItem,
  WorkItemState,
} from '../models/work-item';

/**
 * MOCK BACKEND — every method returns an Observable shaped like the real API.
 * On 7–8 Dec, swap these bodies for HttpClient calls to Parthiban's API.
 * Errors mimic HttpErrorResponse: { status, error }.
 */
function seed(): WorkItem[] {
  return [
    {
      id: 'TRN-001',
      zoneName: 'Zone A',
      pincode: '400001',
      activity: 'Trenching',
      vendorName: 'Vendor A',
      state: 'NotStarted',
      blockingTaskId: null,
      blockingReason: null,
      plannedStart: '2026-12-08',
      plannedFinish: '2026-12-10',
      startedAt: null,
      evidence: [],
    },
    {
      id: 'RSF-002',
      zoneName: 'Zone A',
      pincode: '400001',
      activity: 'Resurfacing',
      vendorName: 'Vendor B',
      state: 'Blocked',
      blockingTaskId: 'TRN-001',
      blockingReason: 'Waiting for inspector verification of Trenching (TRN-001).',
      plannedStart: '2026-12-11',
      plannedFinish: '2026-12-12',
      startedAt: null,
      evidence: [],
    },
  ];
}

const now = () => new Date().toISOString();
const STORE_KEY = 'infrapulse-mock-v1';

function firstAudit(): AuditEvent[] {
  return [
    { at: now(), actor: 'Project Manager', action: 'Assigned Trenching to Vendor A; Resurfacing scheduled after it', workItemId: 'TRN-001', tone: 'info' },
  ];
}

/** Mock data survives a page refresh (browser storage). Real data will live in SQL Server. */
function loadSaved(): { items: WorkItem[]; audit: AuditEvent[] } | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class WorkItemService {
  /** Set true to test the network-error view. */
  simulateNetworkError = false;

  private readonly saved = loadSaved();
  private readonly _items = signal<WorkItem[]>(this.saved?.items ?? seed());
  private readonly _audit = signal<AuditEvent[]>(this.saved?.audit ?? firstAudit());

  constructor() {
    effect(() => {
      const data = { items: this._items(), audit: this._audit() };
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(data));
      } catch {
        // storage full or blocked: keep working in memory
      }
    });
  }

  readonly items = this._items.asReadonly();
  readonly audit = this._audit.asReadonly();

  /** Per-item message from the last Start attempt (shown on the task card). */
  readonly startMessages = signal<Record<string, { text: string; tone: 'danger' | 'success' }>>({});

  readonly reviewQueue = computed(() => this._items().filter(w => w.state === 'EvidenceSubmitted'));
  readonly stats = computed(() => {
    const list = this._items();
    const count = (s: WorkItemState) => list.filter(w => w.state === s).length;
    return {
      total: list.length,
      blocked: count('Blocked'),
      inProgress: count('InProgress') + count('ReworkRequired'),
      awaitingReview: count('EvidenceSubmitted'),
      verified: count('Verified'),
      evidence: list.reduce((n, w) => n + w.evidence.length, 0),
    };
  });

  byId(id: string): WorkItem | undefined {
    return this._items().find(w => w.id === id);
  }

  // ---------- API-shaped methods ----------

  getWorkItems(): Observable<WorkItem[]> {
    if (this.simulateNetworkError) return throwError(() => ({ status: 0 }));
    return of(structuredClone(this._items())).pipe(delay(400));
  }

  start(id: string): Observable<WorkItem> {
    const item = this.byId(id);
    if (!item) return throwError(() => ({ status: 404 }));
    const pred = item.blockingTaskId ? this.byId(item.blockingTaskId) : undefined;
    if (pred && pred.state !== 'Verified') {
      this.log('System', `Blocked early start by ${item.vendorName}: ${pred.activity} not verified`, id, 'danger');
      return throwError(() => ({
        status: 409,
        error: {
          reason: 'PREDECESSOR_UNVERIFIED',
          blockingTaskId: pred.id,
          message: `${pred.activity} by ${pred.vendorName} is not verified yet.`,
        },
      }));
    }
    this.patch(id, { state: 'InProgress', startedAt: now() });
    this.log(item.vendorName, `Started ${item.activity}`, id, 'info');
    return of(structuredClone(this.byId(id)!)).pipe(delay(300));
  }

  submitEvidence(id: string, s: EvidenceSubmission): Observable<WorkItem> {
    const item = this.byId(id);
    if (!item) return throwError(() => ({ status: 404 }));
    if (item.state !== 'InProgress' && item.state !== 'ReworkRequired') {
      return throwError(() => ({ status: 409, error: { message: 'Evidence can only be added while work is in progress.' } }));
    }
    const version = item.evidence.length + 1;
    const ev = {
      ...s,
      version,
      uploadedAt: now(),
      submittedBy: `${item.vendorName}, site engineer`,
      ai: this.mockAi(version),
    };
    this.patch(id, { state: 'EvidenceSubmitted', evidence: [...item.evidence, ev] });
    this.log(item.vendorName, `Uploaded evidence v${version} (photo + GPS + time)`, id, 'info');
    this.log('AI Screening', `Quality score ${ev.ai.score}% for v${version}`, id, ev.ai.score >= 85 ? 'success' : 'warn');
    return of(structuredClone(this.byId(id)!)).pipe(delay(500));
  }

  decide(id: string, outcome: Decision['outcome'], remarks: string): Observable<WorkItem> {
    const item = this.byId(id);
    if (!item || item.state !== 'EvidenceSubmitted') return throwError(() => ({ status: 409 }));
    const decision: Decision = { outcome, remarks, inspector: 'Quality Inspector', decidedAt: now() };
    const evidence = item.evidence.map((e, i) => (i === item.evidence.length - 1 ? { ...e, decision } : e));

    if (outcome === 'Returned') {
      this.patch(id, { state: 'ReworkRequired', evidence });
      this.log('Quality Inspector', `Returned v${evidence.length} with remarks: "${remarks}"`, id, 'warn');
    } else {
      this.patch(id, { state: 'Verified', evidence });
      this.log('Quality Inspector', `Verified ${item.activity} (v${evidence.length})`, id, 'success');
      // Release dependants
      for (const dep of this._items().filter(w => w.blockingTaskId === id && w.state === 'Blocked')) {
        this.patch(dep.id, { state: 'NotStarted', blockingReason: null });
        this.log('System', `${item.zoneName} released to ${dep.vendorName}`, dep.id, 'success');
      }
      this.log('Finance', `Simulated milestone settlement recorded for ${item.vendorName}`, id, 'success');
    }
    return of(structuredClone(this.byId(id)!)).pipe(delay(400));
  }

  reset(): void {
    this._items.set(seed());
    this.startMessages.set({});
    this._audit.set(firstAudit());
  }

  // ---------- helpers ----------

  private patch(id: string, changes: Partial<WorkItem>): void {
    this._items.update(list => list.map(w => (w.id === id ? { ...w, ...changes } : w)));
  }

  private log(actor: string, action: string, workItemId: string, tone: AuditEvent['tone']): void {
    this._audit.update(a => [{ at: now(), actor, action, workItemId, tone }, ...a]);
  }

  /** Placeholder for Prasanna's FastAPI + YOLOv8 service. v1 fails the barrier check, later versions pass. */
  private mockAi(version: number): AiFinding {
    const first = version === 1;
    const checks = [
      { label: 'Trench visible', passed: true, confidence: first ? 94 : 96 },
      { label: 'Safety barrier present', passed: !first, confidence: first ? 38 : 91 },
      { label: 'Excavation depth marker', passed: true, confidence: first ? 81 : 88 },
      { label: 'Material stacked off road', passed: true, confidence: first ? 77 : 90 },
    ];
    return { score: first ? 72 : 91, checks, model: 'YOLOv8 (mock)' };
  }
}
