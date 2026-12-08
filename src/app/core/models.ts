export type Role =
  | 'Project manager'
  | 'Vendor / contractor'
  | 'Site engineer'
  | 'Quality inspector'
  | 'Finance officer'
  | 'Administrator';

export const ROLES: Role[] = [
  'Project manager',
  'Vendor / contractor',
  'Site engineer',
  'Quality inspector',
  'Finance officer',
  'Administrator',
];

export type JobStatus = 'Planned' | 'In progress' | 'Awaiting inspection' | 'Returned' | 'Verified';

export interface Zone {
  id: string;
  name: string;
  pin: string;
  lat: number;
  lon: number;
  radius: number;
}

export interface LocationFix {
  lat: number;
  lon: number;
  accuracy: number;
  distance: number;
  inside: boolean;
}

export interface Decision {
  ref: string;
  result: 'Approved' | 'Returned';
  remarks: string;
  score: number | null;
  field: boolean;
  at: string;
  by: string;
}

export interface Evidence {
  id: string;
  version: number;
  /** 'sample' or a validated data URL */
  photo: string;
  capturedAt: string;
  at: string;
  by: string;
  loc: LocationFix;
  source: string;
  gps: string;
  decision: Decision | null;
}

export interface Job {
  id: string;
  name: string;
  summary: string;
  description: string;
  vendor: string;
  zone: string;
  pre: string;
  amount: number;
  status: JobStatus;
  evidence: Evidence[];
}

export interface Settlement {
  id: string;
  job: string;
  eid: string;
  ref: string;
  at: string;
  amount: number;
}

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  kind: 'workflow' | 'membership';
}

export interface Project {
  id: string;
  name: string;
  zones: Zone[];
  vendors: string[];
  jobs: Job[];
  settlements: Settlement[];
  audit: AuditEntry[];
}

export interface Person {
  id: string;
  name: string;
  role: Role;
  project: string;
  vendor: string;
  zone: string;
  active: boolean;
}

export interface AppState {
  version: number;
  projects: Project[];
  people: Person[];
  counters: { evidence: number; decision: number };
}

export interface Draft {
  jobId: string;
  photo?: string;
  source?: string;
  capturedAt?: string;
  loc?: LocationFix;
  gps?: string;
}

export interface NavItem {
  label: string;
  path: string;
}

export const NAV: Record<Role, NavItem[]> = {
  'Project manager': [
    { label: 'Overview', path: 'overview' },
    { label: 'Zones', path: 'zones' },
    { label: 'Vendors', path: 'vendors' },
    { label: 'Work plan', path: 'work-plan' },
    { label: 'Reports', path: 'reports' },
  ],
  'Vendor / contractor': [
    { label: 'My jobs', path: 'my-jobs' },
    { label: 'Capture evidence', path: 'capture' },
    { label: 'Evidence history', path: 'evidence-history' },
  ],
  'Site engineer': [
    { label: 'Field dashboard', path: 'field-dashboard' },
    { label: 'Capture evidence', path: 'capture' },
    { label: 'Evidence history', path: 'evidence-history' },
  ],
  'Quality inspector': [
    { label: 'Review queue', path: 'review-queue' },
    { label: 'Review history', path: 'review-history' },
  ],
  'Finance officer': [
    { label: 'Settlement register', path: 'settlement-register' },
    { label: 'Audit history', path: 'audit-history' },
  ],
  Administrator: [
    { label: 'Projects', path: 'projects' },
    { label: 'People & roles', path: 'people-roles' },
    { label: 'Membership history', path: 'membership-history' },
  ],
};
