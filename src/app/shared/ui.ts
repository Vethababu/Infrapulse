import { WorkItemState } from '../models/work-item';

export const STATE_LABEL: Record<WorkItemState, string> = {
  NotStarted: 'Not started',
  Blocked: 'Blocked',
  InProgress: 'In progress',
  EvidenceSubmitted: 'Awaiting review',
  ReworkRequired: 'Rework required',
  Verified: 'Verified',
};

export const STATE_TONE: Record<WorkItemState, string> = {
  NotStarted: 'neutral',
  Blocked: 'danger',
  InProgress: 'info',
  EvidenceSubmitted: 'warn',
  ReworkRequired: 'warn',
  Verified: 'success',
};

/** Demo photo used by the hero demo when no camera is available. */
export function demoPhoto(withBarrier: boolean): string {
  const barrier = withBarrier
    ? `<g>${[60, 150, 240, 330, 420, 510].map(x => `<rect x="${x}" y="150" width="70" height="16" fill="#f59e0b"/><rect x="${x + 35}" y="150" width="35" height="16" fill="#111827"/>`).join('')}
       ${[60, 590].map(x => `<rect x="${x}" y="150" width="8" height="90" fill="#6b7280"/>`).join('')}</g>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
    <rect width="640" height="400" fill="#93c5fd"/>
    <rect y="170" width="640" height="230" fill="#9ca3af"/>
    <polygon points="140,400 260,210 380,210 500,400" fill="#78350f"/>
    <polygon points="200,400 285,240 355,240 440,400" fill="#451a03"/>
    <rect x="520" y="230" width="90" height="50" fill="#a16207"/>
    ${barrier}
    <rect x="0" y="360" width="640" height="40" fill="rgba(0,0,0,.55)"/>
    <text x="16" y="386" font-family="monospace" font-size="16" fill="#fff">Demo photo, Zone A 400001, TRN-001</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
