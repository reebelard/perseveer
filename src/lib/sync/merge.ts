/**
 * When the same record changed on two devices between syncs, the two versions are merged here, never one
 * thrown away wholesale. `mine` is this device's version, `theirs` the server's.
 *
 * The rule of thumb: a win is never lost (a tick, a won day, a sealed plan survive), collections are joined,
 * and for a plain value the device syncing now wins, which is almost always the one that changed it last.
 */
import type { Rec } from './records';

type V = Record<string, unknown>;
const num = (x: unknown) => (typeof x === 'number' && isFinite(x) ? x : undefined);
const earliest = (a: unknown, b: unknown) => { const x = num(a), y = num(b); return x == null ? y : y == null ? x : Math.min(x, y); };

function day(m: V, t: V): V {
  const out: V = { ...t, ...m };
  // when it was sealed, revealed or won: the first time counts, from whichever device saw it
  for (const k of ['sealedAt', 'revealedAt', 'wonAt', 'dayOne']) { const e = earliest(m[k], t[k]); if (e == null) delete out[k]; else out[k] = e; }
  if (m.missDecision == null && t.missDecision != null) out.missDecision = t.missDecision;
  // routines removed for the day, on either device, stay removed
  if (Array.isArray(m.skip) || Array.isArray(t.skip)) out.skip = [...new Set([...((t.skip as string[]) ?? []), ...((m.skip as string[]) ?? [])])];
  // sets logged on two devices are joined (each set is known by when it was logged)
  if (Array.isArray(m.lifts) || Array.isArray(t.lifts)) {
    type L = { ex: string; sets: { at: number }[] };
    const by = new Map<string, Map<number, unknown>>();
    for (const l of [...((t.lifts as L[]) ?? []), ...((m.lifts as L[]) ?? [])]) { const s = by.get(l.ex) ?? new Map(); for (const x of l.sets) s.set(x.at, x); by.set(l.ex, s); }
    out.lifts = [...by].map(([ex, s]) => ({ ex, sets: [...s.values()].sort((a, b) => (a as { at: number }).at - (b as { at: number }).at) }));
  }
  return out;
}

function task(m: V, t: V): V {
  const out: V = { ...t, ...m };
  // a tick on either device stands; its time is the first tick
  if (m.done || t.done) { out.done = true; const e = earliest(m.done ? m.doneAt : undefined, t.done ? t.doneAt : undefined); if (e != null) out.doneAt = e; }
  return out;
}

function setting(key: string, m: unknown, t: unknown): unknown {
  if (key === 'startedOn' && typeof m === 'string' && typeof t === 'string') return m < t ? m : t; // the earlier start
  if (key === 'onboarded' || key === 'identityChosen' || key === 'dietTargetsSet' || key.startsWith('reviewSeen:')) return !!m || !!t;
  if (key === 'foodLearn' && m && t && typeof m === 'object' && typeof t === 'object') return { ...(t as V), ...(m as V) };
  // the Cookie Jar and the Mirror: notes written on either device are all kept
  if ((key === 'cookieJar' || key === 'mirror' || key === 'econ:log') && Array.isArray(m) && Array.isArray(t)) {
    const ids = new Set(m.map((x: { id?: string }) => x?.id));
    return [...m, ...t.filter((x: { id?: string }) => !ids.has(x?.id))];
  }
  if (key === 'savedMeals' && Array.isArray(m) && Array.isArray(t)) {
    const ids = new Set(m.map((x: { id?: string }) => x?.id));
    return [...m, ...t.filter((x: { id?: string }) => !ids.has(x?.id))];
  }
  return m;
}

export function merge(key: string, mine: Rec, theirs: Rec): Rec {
  if (mine.t !== theirs.t) return mine;
  switch (mine.t) {
    case 'day': return { t: 'day', v: day(mine.v, theirs.v) };
    case 'task': return { t: 'task', v: task(mine.v, theirs.v) };
    case 'set': return { t: 'set', v: { v: setting(key.slice(4), mine.v.v, theirs.v.v) } };
    case 'frame': return (num(theirs.v.at) ?? 0) > (num(mine.v.at) ?? 0) ? theirs : mine; // the newer still
    // food, entries, songs and pictures: same content key, so only details differ; this device's version stands
    default: return { ...mine, b: mine.b ?? theirs.b };
  }
}
