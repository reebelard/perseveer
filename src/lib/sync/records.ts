/**
 * What sync sends, and how it lands. Every synced row becomes a plain record under a key that means the same
 * thing on every device (a task's uid, a day's date, a song's content hash), without the device's own row ids.
 * Applying a record writes it back so that collecting it again gives the same record: that round trip is what
 * lets sync tell a local change from a record it just received.
 */
import { db, getSetting, setSetting, type Task, type Day, type Entry, type OwnFood, type Song, type Picture, type Frame } from '../db';
import type { Star, Expedition } from '../goals';
import { mirrorSong, unmirrorSong, mirrorPicture, unmirrorPicture } from '../backup';
import { sha256, stable } from './crypto';

export type Kind = 'task' | 'day' | 'entry' | 'food' | 'set' | 'song' | 'pic' | 'frame' | 'star' | 'exp';
/** A blob a record carries: its content hash, size and type. Its bytes travel separately, encrypted, in chunks. */
export interface BlobRef { h: string; size: number; type: string }
export interface Rec { t: Kind; v: Record<string, unknown>; b?: Record<string, BlobRef> }
export interface Local { rec: Rec; h: string; blobs?: Record<string, Blob>; row?: number }

/**
 * Settings that belong to the person, not the device. Look, sound, quality, reminders that fired, the Claude key
 * and anything else not listed here stays on each device.
 */
const SHARED = new Set(['name', 'identity', 'identityChosen', 'onboarded', 'feeling', 'targets', 'foodMust', 'dietTargetsSet', 'startedOn',
  'streakResetOn', 'dayOneName', 'savedMeals', 'foodLearn', 'perfectWeek', 'reminders', 'speed', 'playMode', 'wallMomentOn', 'wallBeat', 'routines', 'exercises', 'liftTemplates', 'waterTarget', 'weightGoal', 'cookieJar', 'mirror', 'econ:log', 'econ:equip']);
const SHARED_PREFIX = ['cine:', 'song:', 'reviewSeen:', 'dietLog:', 'story:'];
export const sharedSetting = (k: string) => SHARED.has(k) || SHARED_PREFIX.some((p) => k.startsWith(p));

export const hashOf = (r: Rec) => sha256(stable(r));

/**
 * North Stars and Expeditions sync only once another device runs a build that knows them. An older build would take
 * a record kind it doesn't know as something deleted here and remove it from the server. Every build from version 7
 * leaves a marker in a shared setting under "story:", which older builds already carry back unchanged; seeing
 * another device's marker (or receiving a North Star) opens the gate. Until then the new records stay on this device.
 */
export async function v7Gate(): Promise<boolean> {
  let me = await getSetting<string | null>('deviceId', null);
  if (!me) { me = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); await setSetting('deviceId', me); }
  const mine = 'story:v7:' + me;
  if (!(await db.settings.get(mine))) await setSetting(mine, Date.now());
  if (await getSetting('syncV7', false)) return true;
  const others = await db.settings.where('key').startsWith('story:v7:').filter((s) => s.key !== mine).count();
  if (others) { await setSetting('syncV7', true); return true; }
  return false;
}
const strip = <T extends object>(o: T, ...drop: string[]) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && !drop.includes(k)));

/**
 * Rows from before uids existed get one, made from what they say (not at random): the same old task on two
 * devices (say, both restored from one backup) gets the same uid on both, and syncs as one task, not two.
 */
export async function ensureUids() {
  const [tasks, entries, foods] = await Promise.all([db.tasks.filter((t) => !t.uid).toArray(), db.entries.filter((e) => !e.uid).toArray(), db.foods.filter((f) => !f.uid).toArray()]);
  if (!tasks.length && !entries.length && !foods.length) return;
  const used = new Set<string>();
  const pick = async (prefix: string, what: string) => { const base = prefix + (await sha256(what)).slice(0, 16); let k = base, n = 2; while (used.has(k)) k = base + '-' + n++; used.add(k); return k; };
  const byId = <T extends { id?: number }>(a: T, b: T) => (a.id ?? 0) - (b.id ?? 0);
  for (const t of tasks.sort(byId)) t.uid = await pick('lg-' + t.date + '-', `${t.title}|${t.kind}`);
  for (const e of entries.sort(byId)) e.uid = await pick('lg-' + e.date + '-', `${e.foodId}|${e.name}|${e.grams}|${e.at}`);
  for (const f of foods.sort(byId)) f.uid = await pick('lg-', `${f.n}|${f.u}|${f.g}|${f.k}|${f.p}|${f.c}|${f.f}`);
  await db.transaction('rw', db.tasks, db.entries, db.foods, async () => {
    if (tasks.length) await db.tasks.bulkPut(tasks);
    if (entries.length) await db.entries.bulkPut(entries);
    if (foods.length) await db.foods.bulkPut(foods);
  });
}

/** Content hashes of blobs, worked out once per blob and kept (songs are large; hashing them every time would be slow). */
async function blobHash(cacheKey: string, b: Blob) {
  const c = await db.blobhash.get(cacheKey); if (c) return c.h;
  const h = await sha256(await b.arrayBuffer()); await db.blobhash.put({ k: cacheKey, h }); return h;
}
const ref = (h: string, b: Blob): BlobRef => ({ h, size: b.size, type: b.type || 'application/octet-stream' });

/** Everything this device would sync, by plain key. */
export async function collect(): Promise<Map<string, Local>> {
  const out = new Map<string, Local>();
  const put = async (key: string, rec: Rec, blobs?: Record<string, Blob>, row?: number) => out.set(key, { rec, h: await hashOf(rec), blobs, row });
  const foods = await db.foods.toArray(), foodUid = new Map(foods.map((f) => [f.id!, f.uid!]));
  for (const f of foods) if (f.uid) await put('food:' + f.uid, { t: 'food', v: strip(f, 'id', 'uid') }, undefined, f.id);
  for (const t of await db.tasks.toArray()) if (t.uid) await put('task:' + t.uid, { t: 'task', v: strip(t, 'id', 'uid', 'goalId') }, undefined, t.id);
  for (const e of await db.entries.toArray()) {
    if (!e.uid) continue;
    const v = strip(e, 'id', 'uid');
    // an own food is known by its uid across devices, not by this device's row id
    const own = /^own:(\d+)$/.exec(e.foodId); if (own && foodUid.has(+own[1])) v.foodId = 'own~' + foodUid.get(+own[1]);
    await put('entry:' + e.uid, { t: 'entry', v }, undefined, e.id);
  }
  for (const d of await db.days.toArray()) await put('day:' + d.date, { t: 'day', v: strip(d, 'date') });
  if (await v7Gate()) {
    for (const st of await db.stars.toArray()) await put('star:' + st.id, { t: 'star', v: strip(st, 'id') });
    for (const e of await db.expeditions.toArray()) await put('exp:' + e.id, { t: 'exp', v: strip(e, 'id') });
  }
  // records of kinds this build doesn't know yet go back exactly as they came
  for (const p of await db.parked.toArray()) await put(p.k, p.rec as Rec);
  for (const s of await db.settings.toArray()) if (sharedSetting(s.key) && s.value !== undefined) await put('set:' + s.key, { t: 'set', v: { v: s.value } });
  // the same file added twice is two songs: the second copy is keyed "#2", and so on (row order is stable)
  const once = (key: string) => { if (!out.has(key)) return key; let n = 2; while (out.has(key + '#' + n)) n++; return key + '#' + n; };
  for (const s of await db.songs.toArray()) {
    const h = await blobHash(`song:${s.id}:${s.blob.size}:${s.addedAt}`, s.blob);
    await put(once('song:' + h), { t: 'song', v: strip(s, 'id', 'blob'), b: { blob: ref(h, s.blob) } }, { blob: s.blob }, s.id);
  }
  for (const p of await db.pictures.toArray()) {
    const hf = await blobHash(`pic:${p.id}:full:${p.full.size}:${p.addedAt}`, p.full), ht = await blobHash(`pic:${p.id}:thumb:${p.thumb.size}:${p.addedAt}`, p.thumb);
    await put(once('pic:' + hf), { t: 'pic', v: strip(p, 'id', 'thumb', 'full'), b: { full: ref(hf, p.full), thumb: ref(ht, p.thumb) } }, { full: p.full, thumb: p.thumb }, p.id);
  }
  for (const f of await db.frames.toArray()) {
    const hf = await blobHash(`frame:${f.date}:full:${f.at}`, f.full), ht = await blobHash(`frame:${f.date}:thumb:${f.at}`, f.thumb);
    await put('frame:' + f.date, { t: 'frame', v: strip(f, 'date', 'thumb', 'full'), b: { full: ref(hf, f.full), thumb: ref(ht, f.thumb) } }, { full: f.full, thumb: f.thumb });
  }
  return out;
}

/** Order records are applied in: own foods before the entries that point at them. */
export const ORDER: Record<Kind, number> = { food: 0, set: 1, star: 2, exp: 3, day: 4, task: 5, entry: 6, song: 7, pic: 8, frame: 9 };
const KNOWN = new Set(Object.keys(ORDER));

/**
 * Write a received record (or a deletion, rec = null) to this device. `blob` fetches a blob's bytes; `local` is
 * what collect found under this key (its row id, when there is one).
 */
export async function apply(key: string, rec: Rec | null, local: Local | undefined, blob: (r: BlobRef) => Promise<Blob>) {
  const kind = key.slice(0, key.indexOf(':')) as Kind, id = key.slice(key.indexOf(':') + 1), row = local?.row;
  if (!KNOWN.has(kind)) { if (rec) await db.parked.put({ k: key, rec }); else await db.parked.delete(key); return; }
  if (kind === 'star' || kind === 'exp') await setSetting('syncV7', true);
  if (!rec) {
    switch (kind) {
      case 'food': if (row != null) await db.foods.delete(row); return;
      case 'task': if (row != null) await db.tasks.delete(row); return;
      case 'entry': if (row != null) await db.entries.delete(row); return;
      case 'day': await db.days.delete(id); return;
      case 'set': await db.settings.delete(id); return;
      case 'song': if (row != null) { await db.songs.delete(row); void unmirrorSong(row); } return;
      case 'pic': if (row != null) { await db.pictures.delete(row); void unmirrorPicture(row); } return;
      case 'frame': await db.frames.delete(id); return;
      case 'star': await db.stars.delete(id); return;
      case 'exp': await db.expeditions.delete(id); return;
    }
    return;
  }
  const v = rec.v;
  switch (kind) {
    case 'food': { const f = { ...(v as unknown as OwnFood), uid: id }; if (row != null) f.id = row; await db.foods.put(f); return; }
    case 'task': { const t = { ...(v as unknown as Task), uid: id }; if (row != null) t.id = row; await db.tasks.put(t); return; }
    case 'entry': {
      const e = { ...(v as unknown as Entry), uid: id };
      const own = /^own~(.+)$/.exec(e.foodId);
      // the food arrives first (see ORDER); if it never does, the uid form stays, which collect sends back unchanged
      if (own) { const f = await db.foods.filter((x) => x.uid === own[1]).first(); if (f) e.foodId = 'own:' + f.id; }
      if (row != null) e.id = row; await db.entries.put(e); return;
    }
    case 'day': await db.days.put({ ...(v as unknown as Day), date: id }); return;
    case 'star': await db.stars.put({ ...(v as unknown as Star), id }); return;
    case 'exp': await db.expeditions.put({ ...(v as unknown as Expedition), id }); return;
    case 'set': await db.settings.put({ key: id, value: v.v }); return;
    case 'song': {
      if (row != null) { const s = await db.songs.get(row); if (s) { await db.songs.put({ ...(v as unknown as Song), id: row, blob: s.blob }); return; } }
      const b = await blob(rec.b!.blob);
      const sid = await db.songs.add({ ...(v as unknown as Song), blob: b });
      // the content hash is known, so this device never has to hash the song itself
      await db.blobhash.put({ k: `song:${sid}:${b.size}:${(v as unknown as Song).addedAt}`, h: rec.b!.blob.h });
      void mirrorSong(sid as number, b); return;
    }
    case 'pic': {
      const p = v as unknown as Picture;
      if (row != null) { const x = await db.pictures.get(row); if (x) { await db.pictures.put({ ...p, id: row, thumb: x.thumb, full: x.full }); return; } }
      const full = await blob(rec.b!.full), thumb = await blob(rec.b!.thumb);
      const pid = await db.pictures.add({ ...p, full, thumb }) as number;
      await db.blobhash.bulkPut([{ k: `pic:${pid}:full:${full.size}:${p.addedAt}`, h: rec.b!.full.h }, { k: `pic:${pid}:thumb:${thumb.size}:${p.addedAt}`, h: rec.b!.thumb.h }]);
      void mirrorPicture(pid, thumb, full); return;
    }
    case 'frame': {
      const f = v as unknown as Frame;
      const full = await blob(rec.b!.full), thumb = await blob(rec.b!.thumb);
      await db.frames.put({ ...f, date: id, full, thumb });
      await db.blobhash.bulkPut([{ k: `frame:${id}:full:${f.at}`, h: rec.b!.full.h }, { k: `frame:${id}:thumb:${f.at}`, h: rec.b!.thumb.h }]);
      return;
    }
  }
}
