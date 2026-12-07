import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { WorkItemService } from '../../services/work-item';
import { StepTracker } from '../../shared/step-tracker';
import { STATE_LABEL, STATE_TONE } from '../../shared/ui';

interface NextAction {
  who: string;
  text: string;
  link: string[] | null;
  cta: string;
}

@Component({
  selector: 'app-overview',
  imports: [RouterLink, DatePipe, StepTracker],
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class Overview {
  protected svc = inject(WorkItemService);
  protected label = STATE_LABEL;
  protected tone = STATE_TONE;

  /** The one question this screen answers: who can work on the road right now? */
  answer = computed(() => {
    const [a, b] = this.svc.items();
    if (!a || !b) return { head: 'No work assigned yet.', sub: 'Work items appear here once the project manager assigns them.' };
    const act = a.activity.toLowerCase();
    if (b.state === 'Verified') return { head: 'Zone A is complete.', sub: `The ${act} and the ${b.activity.toLowerCase()} are both verified.` };
    if (a.state === 'Verified') return { head: `${b.vendorName} can work now.`, sub: `${a.vendorName}'s ${act} is verified, so the zone is released.` };
    if (a.state === 'EvidenceSubmitted') return { head: `${a.vendorName} is waiting on the inspector.`, sub: `${b.vendorName} stays locked out until the ${act} is verified.` };
    if (a.state === 'ReworkRequired') return { head: `${a.vendorName} has rework to do.`, sub: `The inspector returned the evidence. ${b.vendorName} stays locked out.` };
    return { head: `${a.vendorName} works first.`, sub: `${b.vendorName} stays locked out until an inspector verifies the ${act}.` };
  });

  actions = computed<NextAction[]>(() =>
    this.svc.items().map((w): NextAction => {
      const act = w.activity.toLowerCase();
      switch (w.state) {
        case 'NotStarted': return { who: w.vendorName, text: `Start the ${act}`, link: ['/tasks'], cta: 'Open tasks' };
        case 'InProgress': return { who: w.vendorName, text: `Capture evidence for the ${act}`, link: ['/evidence', w.id], cta: 'Capture' };
        case 'ReworkRequired': return { who: w.vendorName, text: `Upload evidence v${w.evidence.length + 1} for the ${act}`, link: ['/evidence', w.id], cta: 'Upload' };
        case 'EvidenceSubmitted': return { who: 'Inspector', text: `Review the ${act}, v${w.evidence.length}`, link: ['/review'], cta: 'Review' };
        case 'Blocked': return { who: w.vendorName, text: `Waiting for ${w.blockingTaskId} to be verified`, link: null, cta: '' };
        default: return { who: w.vendorName, text: `${w.activity} verified`, link: ['/history', w.id], cta: 'History' };
      }
    }),
  );
}
