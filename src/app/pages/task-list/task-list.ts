import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { WorkItemService } from '../../services/work-item';
import { StartConflict, WorkItem } from '../../models/work-item';
import { StepTracker } from '../../shared/step-tracker';
import { STATE_LABEL, STATE_TONE } from '../../shared/ui';

@Component({
  selector: 'app-task-list',
  imports: [RouterLink, StepTracker, DatePipe],
  templateUrl: './task-list.html',
  styleUrl: './task-list.scss',
})
export class TaskList implements OnInit {
  protected svc = inject(WorkItemService);
  protected label = STATE_LABEL;
  protected tone = STATE_TONE;

  loading = signal(true);
  error = signal<string | null>(null);
  startingId = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.svc.getWorkItems().subscribe({
      next: () => this.loading.set(false),
      error: () => {
        this.error.set('Could not load tasks. Check your connection and try again.');
        this.loading.set(false);
      },
    });
  }

  start(item: WorkItem): void {
    this.startingId.set(item.id);
    this.svc.startMessages.update(m => ({ ...m, [item.id]: undefined as any }));
    this.svc.start(item.id).subscribe({
      next: () => {
        this.svc.startMessages.update(m => ({ ...m, [item.id]: { text: 'Started. Server accepted the request.', tone: 'success' } }));
        this.startingId.set(null);
      },
      error: err => {
        let text = 'Could not start. Please try again.';
        if (err?.status === 409) {
          const c = err.error as StartConflict;
          text = `Blocked by task ${c.blockingTaskId}: ${c.message}`;
        } else if (err?.status === 0) {
          text = 'Network error. Check your connection and try again.';
        }
        this.svc.startMessages.update(m => ({ ...m, [item.id]: { text, tone: 'danger' } }));
        this.startingId.set(null);
      },
    });
  }

  lastRemarks(item: WorkItem): string | null {
    const last = item.evidence.at(-1);
    return last?.decision?.outcome === 'Returned' ? last.decision.remarks : null;
  }
}
