import { Component, computed, inject, input } from '@angular/core';
import { AuditEntry, Job, Zone } from '../core/models';
import { fmtDateTime } from '../core/format';
import { WorkflowService } from '../core/workflow.service';

/** Schematic zone map. It is illustrative, not a survey. */
@Component({
  selector: 'ip-zone-map',
  template: `
    <svg class="map" viewBox="0 0 680 252" preserveAspectRatio="xMidYMid slice" role="img"
         [attr.aria-label]="'Illustrative map of ' + zone().name">
      <rect width="680" height="252" fill="#e9ecdf" />
      <g transform="rotate(-9 340 126)">
        @for (b of blocks; track b.k) {
          <rect [attr.x]="b.x" [attr.y]="b.y" width="85" height="57" rx="5" [attr.fill]="b.fill" />
        }
        <path d="M-20 119H720 M282 -40V300 M-20 213H720" stroke="#fff" stroke-width="16" />
        <circle cx="338" cy="121" r="82" fill="#a5ca91" fill-opacity=".6" stroke="#4e7756" stroke-width="2"
                stroke-dasharray="6 4" />
        <path d="M277 120H402" stroke="#467745" stroke-width="5" />
      </g>
      <circle cx="339" cy="120" r="7" fill="white" stroke="#366241" stroke-width="3" />
      <rect x="351" y="96" width="132" height="33" rx="6" fill="#264b39" />
      <text x="361" y="118" font-family="Arial" font-size="15" fill="white">{{ zone().name.slice(0, 15) }}</text>
    </svg>
    <div class="legend">
      <i></i> Schematic boundary · {{ zone().radius }} m radius · Pincode {{ zone().pin }}
    </div>
  `,
})
export class ZoneMap {
  readonly zone = input.required<Zone>();
  readonly blocks = (() => {
    const fills = ['#cbd8bd', '#d9e1ca', '#bfceb5'];
    const out: { k: string; x: number; y: number; fill: string }[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        out.push({ k: `${r}-${c}`, x: c * 105 + r * 8 - 20, y: r * 76 - 22, fill: fills[(c + r * 2) % 3] });
      }
    }
    return out;
  })();
}

/** Flat activity log: newest first as stored. */
@Component({
  selector: 'ip-audit-list',
  template: `
    @if (entries().length) {
      <div class="pad audit">
        @for (l of entries(); track l.at + l.action + l.target) {
          <div class="item">
            <div>
              <b>{{ l.action }}</b>
              <p class="small">{{ l.target }} · {{ l.actor }} · {{ when(l.at) }}</p>
              @if (l.detail) {
                <p class="small">{{ l.detail }}</p>
              }
            </div>
          </div>
        }
      </div>
    } @else {
      <div class="empty">Recorded actions will appear here.</div>
    }
  `,
})
export class AuditList {
  readonly entries = input.required<AuditEntry[]>();
  protected when = fmtDateTime;
}

/** Every evidence version with its photo, location source and the inspector's decision. */
@Component({
  selector: 'ip-evidence-history',
  template: `
    @if (job().evidence.length) {
      @for (e of reversed(); track e.id) {
        <details [open]="$first && open()">
          <summary>Version {{ e.version }} · {{ e.decision?.result ?? 'Awaiting review' }} · {{ e.id }}</summary>
          <div class="pad">
            @if (svc.photoSrc(e.photo); as src) {
              <img class="photo" [src]="src" [alt]="'Evidence version ' + e.version" />
            }
            <div class="kv"><span>Submitted by</span><b>{{ e.by }}</b></div>
            <div class="kv"><span>Submitted at</span><b>{{ when(e.at) }}</b></div>
            <div class="kv"><span>Photo source</span><b>{{ e.source }}</b></div>
            <div class="kv"><span>Location source</span><b>{{ e.gps }}</b></div>
            @if (e.decision; as d) {
              <div class="kv"><span>Decision reference</span><b>{{ d.ref }}</b></div>
              <div class="kv"><span>Reviewer</span><b>{{ d.by }}</b></div>
              <div class="kv"><span>Remarks</span><b>{{ d.remarks || 'Approved' }}</b></div>
            }
          </div>
        </details>
      }
    } @else {
      <div class="empty">No evidence has been submitted yet.</div>
    }
  `,
})
export class EvidenceHistory {
  protected readonly svc = inject(WorkflowService);
  readonly job = input.required<Job>();
  readonly open = input(false);
  protected readonly reversed = computed(() => this.job().evidence.slice().reverse());
  protected when = fmtDateTime;
}

/** The green banner at the top of a work-order card. */
@Component({
  selector: 'ip-job-banner',
  template: `
    <div class="jobbanner">
      <span class="micro">{{ job().vendor }} / {{ label() }}</span>
      <h2>{{ job().summary }}</h2>
      @if (job().description) {
        <p class="muted">{{ job().description }}</p>
      }
    </div>
  `,
})
export class JobBanner {
  readonly job = input.required<Job>();
  readonly label = input('Assigned work');
}
