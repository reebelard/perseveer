/**
 * Body tracking (tracker essentials, batch 2): water, weight with a smoothed trend and an honest projection,
 * a strength log with personal records and progression ladders, and plain CSV export. Pure functions, tested.
 */

/* ---------- weight ---------- */
export interface Weigh { date: string; kg: number }
/**
 * The trend under the daily noise (water, salt, a late dinner): each day moves the trend a tenth of the way to the
 * scale. Missing days carry the trend forward.
 */
export function trend(points: Weigh[], alpha = 0.1): Weigh[] {
  const out: Weigh[] = []; let t: number | null = null;
  for (const p of [...points].sort((a, b) => (a.date < b.date ? -1 : 1))) { t = t == null ? p.kg : t + alpha * (p.kg - t); out.push({ date: p.date, kg: t }); }
  return out;
}
const dayNo = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd) / 864e5; };
/** kg per week from the trend over the last `days` days (least squares), with its standard error. */
export function rate(tr: Weigh[], days = 28): { perWeek: number; se: number; n: number } | null {
  if (tr.length < 2) return null;
  const end = dayNo(tr[tr.length - 1].date), pts = tr.filter((p) => end - dayNo(p.date) <= days);
  if (pts.length < 4) return null;
  const xs = pts.map((p) => dayNo(p.date)), ys = pts.map((p) => p.kg), n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0; for (let i = 0; i < n; i++) { sxx += (xs[i] - mx) ** 2; sxy += (xs[i] - mx) * (ys[i] - my); }
  if (sxx === 0) return null;
  const b = sxy / sxx; let sse = 0; for (let i = 0; i < n; i++) sse += (ys[i] - (my + b * (xs[i] - mx))) ** 2;
  const se = n > 2 ? Math.sqrt(sse / (n - 2) / sxx) : 0;
  return { perWeek: b * 7, se: se * 7, n };
}
/**
 * When the goal is reached at this pace, as a range (weeks), using the pace's uncertainty. Null when the trend is
 * moving away from the goal, or too flat to say.
 */
export function projection(now: number, goal: number, r: { perWeek: number; se: number }): { lo: number; hi: number } | null {
  const need = goal - now; if (Math.abs(need) < 0.05) return { lo: 0, hi: 0 };
  const fast = r.perWeek + Math.sign(need) * r.se, slow = r.perWeek - Math.sign(need) * r.se;
  if (Math.sign(r.perWeek) !== Math.sign(need) || Math.abs(r.perWeek) < 0.02) return null;
  const lo = need / fast, hi = Math.sign(slow) === Math.sign(need) && Math.abs(slow) >= 0.02 ? need / slow : Infinity;
  return { lo: Math.max(0, lo), hi };
}

/* ---------- strength ---------- */
export type ExKind = 'weight' | 'body' | 'hold';
export interface Exercise { name: string; kind: ExKind; ladder?: string }
export interface LiftSet { reps?: number; kg?: number; secs?: number; at: number }
export interface Lift { ex: string; sets: LiftSet[] }
/** A day's sets, as stored on the day. */
export interface LiftDay { date: string; lifts: Lift[] }

/** Progression ladders: when the goal is met on a step, the next one is ready. */
export const LADDERS: Record<string, { steps: string[]; goal: { sets: number; reps?: number; secs?: number } }> = {
  push: { steps: ['Incline push-up', 'Push-up', 'Diamond push-up', 'Archer push-up', 'One-arm push-up'], goal: { sets: 3, reps: 12 } },
  pull: { steps: ['Australian row', 'Negative pull-up', 'Pull-up', 'L-sit pull-up', 'Archer pull-up', 'One-arm pull-up'], goal: { sets: 3, reps: 8 } },
  dip: { steps: ['Bench dip', 'Dip', 'Ring dip', 'Korean dip'], goal: { sets: 3, reps: 10 } },
  squat: { steps: ['Squat', 'Bulgarian split squat', 'Shrimp squat', 'Pistol squat'], goal: { sets: 3, reps: 10 } },
  lsit: { steps: ['Tuck L-sit', 'One-leg L-sit', 'L-sit', 'V-sit'], goal: { sets: 3, secs: 20 } },
  hand: { steps: ['Wall handstand', 'Chest-to-wall handstand', 'Freestanding handstand'], goal: { sets: 3, secs: 30 } },
  core: { steps: ['Knee raise', 'Hanging leg raise', 'Toes to bar', 'Dragon flag'], goal: { sets: 3, reps: 10 } }
};
export const DEFAULT_EXERCISES: Exercise[] = [
  ...Object.entries(LADDERS).flatMap(([id, l]) => l.steps.map((name) => ({ name, kind: (l.goal.secs ? 'hold' : 'body') as ExKind, ladder: id }))),
  { name: 'Plank', kind: 'hold' }, { name: 'Muscle-up', kind: 'body' }, { name: 'Bench press', kind: 'weight' }, { name: 'Squat (barbell)', kind: 'weight' },
  { name: 'Deadlift', kind: 'weight' }, { name: 'Overhead press', kind: 'weight' }, { name: 'Barbell row', kind: 'weight' }, { name: 'Weighted pull-up', kind: 'weight' }, { name: 'Weighted dip', kind: 'weight' }
];
/** Estimated one-rep max (Epley); good enough to compare a 5×80 with a 3×85. */
export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30));
/** A set's score for records: e1RM with weight, reps for body weight, seconds for holds. */
export function score(kind: ExKind, s: LiftSet): number {
  if (kind === 'hold') return s.secs ?? 0;
  if (kind === 'weight' || (s.kg ?? 0) > 0) return e1rm(s.kg ?? 0, s.reps ?? 0);
  return s.reps ?? 0;
}
/** The best score for an exercise before a day (its record to beat). */
export function best(history: LiftDay[], ex: string, kind: ExKind, before: string): number {
  let b = 0; for (const d of history) if (d.date < before) for (const l of d.lifts) if (l.ex === ex) for (const s of l.sets) b = Math.max(b, score(kind, s)); return b;
}
/** Did this day's sets meet the ladder goal for this exercise? Then the next step is ready. */
export function ladderReady(ex: Exercise, sets: LiftSet[]): string | null {
  const l = ex.ladder ? LADDERS[ex.ladder] : null; if (!l) return null;
  const i = l.steps.indexOf(ex.name); if (i < 0 || i === l.steps.length - 1) return null;
  const ok = sets.filter((s) => (l.goal.secs ? (s.secs ?? 0) >= l.goal.secs : (s.reps ?? 0) >= (l.goal.reps ?? 0))).length >= l.goal.sets;
  return ok ? l.steps[i + 1] : null;
}
/** The last session's sets for an exercise, to fill the next set in one tap. */
export function lastOf(history: LiftDay[], ex: string, before: string): LiftSet | null {
  const days = history.filter((d) => d.date < before && d.lifts.some((l) => l.ex === ex)).sort((a, b) => (a.date < b.date ? 1 : -1));
  const l = days[0]?.lifts.find((x) => x.ex === ex); return l?.sets[l.sets.length - 1] ?? null;
}
export function fmtSet(kind: ExKind, s: LiftSet): string {
  if (kind === 'hold') return `${s.secs ?? 0} s${s.kg ? ` +${s.kg} kg` : ''}`;
  return `${s.reps ?? 0}${s.kg ? ` × ${s.kg} kg` : ''}`;
}

/* ---------- export: CSV files in a zip ---------- */
export function csv(rows: (string | number | boolean | null | undefined)[][]): string {
  const cell = (v: string | number | boolean | null | undefined) => { if (v == null) return ''; const s = String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(b: Uint8Array) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** A plain (stored, uncompressed) zip: opens everywhere, no library needed. */
export function zip(files: { name: string; text: string }[], when = new Date()): Uint8Array {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], central: Uint8Array[] = [];
  const dt = ((when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1)) & 0xffff, dd = (((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()) & 0xffff;
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode('﻿' + f.text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
    c.setUint32(42, off, true); central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const csize = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out;
}
