import { Project, Person } from './models';
import { zoneName } from './rules';

const IST = 'Asia/Kolkata';

export const fmtDateTime = (t: string): string =>
  new Date(t).toLocaleString('en-IN', {
    timeZone: IST,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }) + ' IST';

export const fmtClock = (t: string): string =>
  new Date(t).toLocaleTimeString('en-IN', {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

export const money = (v: number): string =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(v) +
  ' INR';

export const pad2 = (n: number): string => String(n).padStart(2, '0');

export const val = (e: Event): string =>
  (e.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;

export function scopeOf(u: Person, p: Project): string {
  if (u.role === 'Vendor / contractor') return `${u.vendor} only`;
  if (u.role === 'Site engineer') return `${u.vendor} · ${u.zone ? zoneName(p, u.zone) : 'All zones'}`;
  if (u.role === 'Administrator') return 'Workspace';
  return p.name;
}

export function toCsv(rows: (string | number)[][]): string {
  return rows
    .map((row) =>
      row
        .map((v) => {
          let t = String(v);
          if (/^[=+@\-]/.test(t)) t = "'" + t; // stop spreadsheet formula injection
          return '"' + t.replace(/"/g, '""') + '"';
        })
        .join(','),
    )
    .join('\r\n');
}

export function download(name: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const pillClass = (status: string): string =>
  status === 'Verified' ? 'ok' : ['Returned', 'Awaiting inspection'].includes(status) ? 'warn' : '';
