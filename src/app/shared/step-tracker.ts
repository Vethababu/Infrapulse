import { Component, computed, input } from '@angular/core';
import { WorkItemState } from '../models/work-item';

type StepStatus = 'done' | 'current' | 'todo' | 'blocked' | 'rework';

/** Five survey markers along the chainage of a work item. */
@Component({
  selector: 'app-step-tracker',
  template: `
    <ol class="tracker" [class.compact]="compact()" aria-label="Progress">
      @for (s of steps(); track s.label; let last = $last) {
        <li [class]="s.status">
          <span class="dot">
            @switch (s.status) {
              @case ('done') { ✓ }
              @case ('blocked') { ✕ }
              @case ('rework') { ↺ }
              @default { {{ $index + 1 }} }
            }
          </span>
          <span class="label">{{ s.label }}</span>
          @if (!last) { <span class="line"></span> }
        </li>
      }
    </ol>
  `,
  styles: `
    .tracker { display: flex; list-style: none; margin: 0; padding: 0; }
    li { flex: 1; position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
    .dot {
      width: 30px; height: 30px; border-radius: 5px; display: grid; place-items: center;
      font-size: 14px; font-weight: 700; z-index: 1;
      border: 2px solid var(--line); background: var(--surface); color: var(--muted);
      transition: background .25s, border-color .25s, color .25s;
    }
    .label { font-size: 13px; font-weight: 600; color: var(--muted); text-align: center; }
    .line { position: absolute; top: 14px; left: calc(50% + 20px); right: calc(-50% + 20px); height: 2px; background: var(--line); }
    .done .dot { background: var(--success); border-color: var(--success); color: #fff; }
    .done .label { color: var(--text); }
    .done .line { background: var(--success); }
    .current .dot { background: var(--accent); border-color: var(--accent); color: #15191d; }
    .current .label { color: var(--text); }
    .blocked .dot { background: var(--danger); border-color: var(--danger); color: #fff; }
    .blocked .label { color: var(--danger); }
    .rework .dot { background: var(--warn); border-color: var(--warn); color: #fff; }
    .rework .label { color: var(--warn); }
    .compact .dot { width: 24px; height: 24px; font-size: 12px; }
    .compact .line { top: 11px; left: calc(50% + 15px); right: calc(-50% + 15px); }
    .compact .label { font-size: 12px; }
  `,
})
export class StepTracker {
  state = input.required<WorkItemState>();
  compact = input(false);

  steps = computed(() => {
    const labels = ['Assigned', 'Started', 'Evidence', 'Reviewed', 'Verified'];
    const st = this.state();
    const doneUpTo: Record<WorkItemState, number> = {
      NotStarted: 1, Blocked: 1, InProgress: 2, EvidenceSubmitted: 3, ReworkRequired: 3, Verified: 5,
    };
    const n = doneUpTo[st];
    return labels.map((label, i) => {
      let status: StepStatus = i < n ? 'done' : i === n ? 'current' : 'todo';
      if (st === 'Blocked' && i === 1) status = 'blocked';
      if (st === 'ReworkRequired' && i === 3) status = 'rework';
      if (st === 'ReworkRequired' && i === 2) status = 'current';
      return { label, status };
    });
  });
}
