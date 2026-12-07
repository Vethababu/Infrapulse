import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { WorkItemService } from '../../services/work-item';
import { QUALITY_GATE } from '../../models/work-item';

@Component({
  selector: 'app-inspector-review',
  imports: [RouterLink, DatePipe, DecimalPipe],
  templateUrl: './inspector-review.html',
  styleUrl: './inspector-review.scss',
})
export class InspectorReview {
  protected svc = inject(WorkItemService);
  protected gate = QUALITY_GATE;

  selectedId = signal<string | null>(null);
  remarks = signal('');
  busy = signal(false);
  remarksError = signal(false);

  selected = computed(() => {
    const q = this.svc.reviewQueue();
    return q.find(w => w.id === this.selectedId()) ?? q[0] ?? null;
  });
  ev = computed(() => this.selected()?.evidence.at(-1) ?? null);
  previous = computed(() => {
    const e = this.selected()?.evidence ?? [];
    return e.length > 1 ? e[e.length - 2] : null;
  });

  recent = computed(() =>
    this.svc
      .items()
      .flatMap(w => w.evidence.filter(e => e.decision).map(e => ({ item: w, ev: e })))
      .sort((a, b) => b.ev.decision!.decidedAt.localeCompare(a.ev.decision!.decidedAt))
      .slice(0, 5),
  );

  select(id: string): void {
    this.selectedId.set(id);
    this.remarks.set('');
    this.remarksError.set(false);
  }

  decide(outcome: 'Approved' | 'Returned'): void {
    const item = this.selected();
    if (!item) return;
    const text = this.remarks().trim();
    if (outcome === 'Returned' && !text) {
      this.remarksError.set(true);
      return;
    }
    this.busy.set(true);
    this.svc.decide(item.id, outcome, text || 'Checks passed. Verified on site evidence.').subscribe({
      next: () => {
        this.busy.set(false);
        this.remarks.set('');
        this.remarksError.set(false);
        this.selectedId.set(null);
      },
      error: () => this.busy.set(false),
    });
  }
}
