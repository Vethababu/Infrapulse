import { Component, computed, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { WorkItemService } from '../../services/work-item';
import { StepTracker } from '../../shared/step-tracker';
import { STATE_LABEL, STATE_TONE } from '../../shared/ui';

@Component({
  selector: 'app-evidence-history',
  imports: [RouterLink, StepTracker, DatePipe, DecimalPipe],
  templateUrl: './evidence-history.html',
  styleUrl: './evidence-history.scss',
})
export class EvidenceHistory {
  protected svc = inject(WorkItemService);
  protected label = STATE_LABEL;
  protected tone = STATE_TONE;

  id = input.required<string>();
  item = computed(() => this.svc.items().find(w => w.id === this.id()));
  versions = computed(() => [...(this.item()?.evidence ?? [])].reverse());
  trail = computed(() => this.svc.audit());
}
