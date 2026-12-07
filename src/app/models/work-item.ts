export type WorkItemState =
  | 'NotStarted'
  | 'Blocked'
  | 'InProgress'
  | 'EvidenceSubmitted'
  | 'ReworkRequired'
  | 'Verified';

export interface AiCheck {
  label: string;
  passed: boolean;
  confidence: number; // 0–100
}

export interface AiFinding {
  score: number; // 0–100
  checks: AiCheck[];
  model: string;
}

export interface Decision {
  outcome: 'Approved' | 'Returned';
  remarks: string;
  inspector: string;
  decidedAt: string;
}

export interface EvidenceVersion {
  version: number;
  photoDataUrl: string;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  capturedAt: string; // device time
  uploadedAt: string; // server time
  notes: string;
  submittedBy: string;
  ai: AiFinding;
  decision?: Decision;
}

export interface WorkItem {
  id: string;
  zoneName: string;
  pincode: string;
  activity: string;
  vendorName: string;
  state: WorkItemState;
  blockingTaskId: string | null;
  blockingReason: string | null;
  plannedStart: string;
  plannedFinish: string;
  startedAt: string | null;
  evidence: EvidenceVersion[];
}

export interface StartConflict {
  reason: 'PREDECESSOR_UNVERIFIED' | 'ZONE_RESERVED';
  blockingTaskId: string;
  message: string;
}

export interface AuditEvent {
  at: string;
  actor: string;
  action: string;
  workItemId: string;
  tone: 'info' | 'success' | 'warn' | 'danger';
}

export interface EvidenceSubmission {
  photoDataUrl: string;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  capturedAt: string;
  notes: string;
}

export const QUALITY_GATE = 85;
