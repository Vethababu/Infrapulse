import {
  AppState,
  AuditEntry,
  Decision,
  Draft,
  Evidence,
  Job,
  LocationFix,
  Person,
  Project,
  Role,
  ROLES,
  Zone,
} from './models';

/**
 * Workflow rules. Every command works on a candidate copy of the state and throws an Error with a
 * plain-language reason when a rule is broken. The reason is shown to the user as-is, so these
 * functions are the single place to replace with calls to the real API (K11).
 */

export interface Ctx {
  s: AppState;
  p: Project;
  a: Person;
}

export function need(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export const nowIso = (): string => new Date().toISOString();

const pad3 = (n: number): string => String(n).padStart(3, '0');

export function nextRef(s: AppState, kind: 'E' | 'R'): string {
  if (kind === 'E') return 'E-' + pad3(++s.counters.evidence);
  return 'R-' + pad3(++s.counters.decision);
}

export function findJob(p: Project, id: string): Job {
  const j = p.jobs.find((x) => x.id === id);
  need(j, 'Work order not found.');
  return j;
}

export const zoneOf = (p: Project, id: string): Zone | undefined => p.zones.find((z) => z.id === id);
export const zoneName = (p: Project, id: string): string => zoneOf(p, id)?.name ?? 'Zone';

export function log(
  p: Project,
  a: Person,
  action: string,
  target: string,
  detail = '',
  kind: AuditEntry['kind'] = 'workflow',
): void {
  p.audit.unshift({ at: nowIso(), actor: a.name, action, target, detail, kind });
}

export function allowed(a: Person | undefined, p: Project, roles: Role[]): void {
  need(
    a && a.active && roles.includes(a.role) && (a.project === p.id || a.role === 'Administrator'),
    'This account does not have access to this action.',
  );
}

/** Returns a plain-language reason when a planned job cannot start yet, otherwise an empty string. */
export function blockReason(p: Project, j: Job): string {
  if (j.status !== 'Planned') return '';
  const prior = p.jobs.find((x) => x.id === j.pre);
  if (prior && prior.status !== 'Verified') {
    return `${prior.vendor}’s ${prior.name.toLowerCase()} requires inspector verification (${prior.id}).`;
  }
  const active = p.jobs.find(
    (o) => o.id !== j.id && o.zone === j.zone && !['Planned', 'Verified'].includes(o.status),
  );
  return active ? `Zone is reserved by ${active.vendor} for ${active.name} (${active.id}).` : '';
}

export function locate(z: Zone, lat: number, lon: number, accuracy: number): LocationFix {
  const rad = (n: number) => (n * Math.PI) / 180;
  const h =
    Math.sin(rad(lat - z.lat) / 2) ** 2 +
    Math.cos(rad(z.lat)) * Math.cos(rad(lat)) * Math.sin(rad(lon - z.lon) / 2) ** 2;
  const distance = 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  const valid =
    [lat, lon, accuracy].every(Number.isFinite) &&
    accuracy > 0 &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180;
  return { lat, lon, accuracy, distance, inside: valid && distance + accuracy <= z.radius };
}

export function startWork(c: Ctx, jobId: string): void {
  const { p, a } = c;
  const j = findJob(p, jobId);
  allowed(a, p, ['Vendor / contractor']);
  need(a.vendor === j.vendor, 'This assignment belongs to another vendor.');
  need(j.status === 'Planned', 'This work has already started.');
  const reason = blockReason(p, j);
  need(!reason, reason);
  j.status = 'In progress';
  log(p, a, 'Started', j.id, `${zoneName(p, j.zone)} reserved for ${j.vendor}.`);
}

export function submitEvidence(c: Ctx, jobId: string, d: Draft): Evidence {
  const { s, p, a } = c;
  const j = findJob(p, jobId);
  allowed(a, p, ['Vendor / contractor', 'Site engineer']);
  need(a.vendor === j.vendor, 'This assignment belongs to another vendor.');
  need(!a.zone || a.zone === j.zone, 'This account is not assigned to this zone.');
  need(['In progress', 'Returned'].includes(j.status), 'This job is not accepting evidence.');
  need(d.photo && d.loc, 'Add a photo and a location.');
  const z = zoneOf(p, j.zone);
  need(z, 'The zone for this job is missing.');
  const loc = locate(z, d.loc.lat, d.loc.lon, d.loc.accuracy);
  need(loc.inside, 'The location and accuracy circle must fit inside the assigned zone.');
  const evidence: Evidence = {
    id: nextRef(s, 'E'),
    version: j.evidence.length + 1,
    photo: d.photo,
    capturedAt: d.capturedAt || nowIso(),
    at: nowIso(),
    by: a.name,
    loc,
    source: d.source ?? 'Device photo',
    gps: d.gps ?? 'Device GPS',
    decision: null,
  };
  j.evidence.push(evidence);
  j.status = 'Awaiting inspection';
  log(
    p,
    a,
    evidence.version > 1 ? 'Resubmitted' : 'Submitted',
    j.id,
    `Site engineer uploaded evidence version ${evidence.version} (${evidence.id}).`,
  );
  return evidence;
}

export interface ReviewInput {
  eid: string;
  result: 'Approved' | 'Returned';
  remarks: string;
  score: string;
  field: boolean;
}

export function reviewEvidence(c: Ctx, jobId: string, d: ReviewInput): Decision | null {
  const { s, p, a } = c;
  const j = findJob(p, jobId);
  allowed(a, p, ['Quality inspector']);
  const e = j.evidence.at(-1);
  need(e && e.id === d.eid, 'Evidence changed. Open the latest version.');
  // A repeated approval is idempotent: it never creates a second decision or authorization.
  if (j.status === 'Verified' && d.result === 'Approved') return e.decision;
  need(j.status === 'Awaiting inspection', 'This version already has a decision.');
  const remarks = d.remarks.trim();
  if (d.result === 'Approved') {
    const score = Number(d.score);
    need(
      d.field && d.score !== '' && Number.isFinite(score) && score >= 85 && score <= 100,
      'Record the field checks and a score from 85 to 100.',
    );
  } else {
    need(d.result === 'Returned' && remarks, 'Enter the correction the field engineer needs to make.');
  }
  const decision: Decision = {
    ref: nextRef(s, 'R'),
    result: d.result,
    remarks,
    score: d.score === '' ? null : Number(d.score),
    field: d.field,
    at: nowIso(),
    by: a.name,
  };
  e.decision = decision;
  j.status = d.result === 'Approved' ? 'Verified' : 'Returned';
  if (d.result === 'Approved') {
    log(p, a, 'Verified', j.id, `Inspector approved review ${decision.ref}.`);
  } else {
    log(p, a, 'Returned', j.id, remarks);
  }
  if (j.status === 'Verified' && !p.settlements.some((x) => x.job === j.id)) {
    const id = 'SIM-' + pad3(p.settlements.length + 1);
    p.settlements.unshift({ id, job: j.id, eid: e.id, ref: decision.ref, at: nowIso(), amount: j.amount });
    log(p, a, 'Authorized', j.id, `${id} recorded for ${j.id}. Any retry references the same authorization.`);
  }
  return decision;
}

export function newProject(name: string, id: string): Project {
  return { id, name, zones: [], vendors: [], jobs: [], settlements: [], audit: [] };
}

export function seed(): AppState {
  const p = newProject('Mumbai road renewal', 'MUM');
  p.zones.push({ id: 'ZA', name: 'Zone A', pin: '400001', lat: 18.934, lon: 72.835, radius: 200 });
  p.vendors = ['Vendor A', 'Vendor B'];
  const person = (
    id: string,
    name: string,
    role: Role,
    vendor = '',
    zone = '',
  ): Person => ({ id, name, role, project: p.id, vendor, zone, active: true });
  const people: Person[] = [
    person('PM-01', 'Project manager', ROLES[0]),
    person('VA-01', 'Vendor A lead', ROLES[1], 'Vendor A'),
    person('VB-01', 'Vendor B lead', ROLES[1], 'Vendor B'),
    person('SE-01', 'Site engineer A', ROLES[2], 'Vendor A', 'ZA'),
    person('QI-01', 'Quality inspector', ROLES[3]),
    person('FN-01', 'Finance officer', ROLES[4]),
    person('AD-01', 'Workspace admin', ROLES[5]),
  ];
  p.jobs.push(
    {
      id: 'A-101',
      name: 'Trenching',
      summary: 'Trench Zone A',
      description: 'Excavate the pipeline trench inside the assigned zone boundary.',
      vendor: 'Vendor A',
      zone: 'ZA',
      pre: '',
      amount: 24000,
      status: 'In progress',
      evidence: [],
    },
    {
      id: 'B-102',
      name: 'Road resurfacing',
      summary: 'Resurface Zone A',
      description: 'Restore the road surface after the trenching milestone is verified.',
      vendor: 'Vendor B',
      zone: 'ZA',
      pre: 'A-101',
      amount: 36000,
      status: 'Planned',
      evidence: [],
    },
  );
  const admin = people[6];
  log(p, people[1], 'Started', 'A-101', 'Zone A reserved for Vendor A.');
  for (const u of people.slice(0, 6)) {
    log(p, admin, 'Membership active', u.id, `${u.role} added to ${p.name}.`, 'membership');
  }
  return { version: 2, projects: [p], people, counters: { evidence: 20, decision: 10 } };
}
