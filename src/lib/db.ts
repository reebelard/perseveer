import Dexie, { type Table } from 'dexie';
import { perfMode } from './perf';
import type { Lift } from './body';
import { fromGoals, type Star, type Expedition } from './goals';
import { dayKey } from './time';

/** Everything lives on this device first. Sync (lib/sync) is opt-in and end-to-end encrypted. */
export type Kind = 'must' | 'extra';
export interface Task { id?: number; date: string; title: string; kind: Kind; done: boolean; doneAt?: number; order: number; goalId?: number; uid?: string;
  /** made by a repeat rule or habit (lib/routines) */
  routine?: string;
  /** an amount to reach ("5 km"): partial credit until got reaches target */
  target?: number; got?: number; unit?: string;
  /** changed after its day was over (past-day edits are allowed and shown as edited) */
  edited?: number;
  /** a note, and a time to be reminded ("07:00") while it's still open */
  note?: string; at?: string;
  /** the Expedition this one-off action serves (repeat rules carry their own) */
  exp?: string; }
export interface Day {
  date: string;
  sealedAt?: number;      // plan for this day was sealed the night before
  revealedAt?: number;    // morning reveal has been shown
  wonAt?: number;         // all musts done
  missDecision?: 'kept' | 'reset'; // user's call on a missed day (streak reset is theirs to make)
  dayOne?: number;        // the user pressed Day One: a new run starts here (logs untouched)
  editedAt?: number;      // a past day changed after it was over (shown as edited)
  skip?: string[];        // routines removed for this day: they aren't made again
  water?: number;         // ml drunk
  weight?: number;        // kg, the day's weigh-in
  lifts?: Lift[];         // the strength log: sets per exercise
  line?: string;          // the night ritual's line: what won today
  energy?: number;        // 1..5, an optional check-in
  measure?: Record<string, number>; // tape measurements, cm
}
export interface Goal { id?: number; month: string; title: string; done: boolean; }
export type Mood = 'aggressive' | 'calm' | 'warm' | 'dark' | 'euphoric';
/** What Aura works out from a song once, when it's added (see audio/analysis.ts). */
export interface Analysis { v: number; bpm: number; beats: number[]; energy: number[]; sections: { start: number; end: number; kind: 'intro' | 'build' | 'drop' | 'main' | 'break' | 'outro'; energy: number }[];
  brightness: number; mood: Mood; confidence: number; moods: Mood[] /* per 4 s */; }
export interface Song { id?: number; name: string; blob: Blob; addedAt: number; order?: number; duration?: number; analysis?: Analysis; mood?: Mood /* the user's own pick */; }
/** A sound theme, imported or downloaded, kept whole on the device. */
export interface SoundPack { id: string; name: string; version: number; blob: Blob; credit: string; addedAt: number }
/** A motivation-wall picture: a small and a screen-size copy, made on import. The original file is not kept. */
export interface Picture { id?: number; name: string; thumb: Blob; full: Blob; w: number; h: number; addedAt: number; order: number; pinned: boolean; shownOn?: string;
  /** a Lens progress photo (kept off the Wall, behind the same lock); the day it was taken */
  lens?: string;
  /** a line under the picture on the Wall, in your words */
  caption?: string; }
export interface Setting { key: string; value: unknown; }
/** A won day's final frame: a small copy for the reel in Days and the full-size one for saving. */
export interface Frame { date: string; thumb: Blob; full: Blob; grade?: 'gold' | 'dawn'; at: number }
/** A food the user added themselves; values per 100 g, plus one serving's unit and weight. */
export interface OwnFood { id?: number; uid?: string; n: string; u: string; g: number; k: number; p: number; c: number; f: number; }
/** One logged portion. Macros are stored as eaten so history never changes if a food is edited later. */
export type Meal = 'breakfast' | 'pre' | 'post' | 'lunch' | 'snacks' | 'dinner';
export interface Entry { id?: number; uid?: string; date: string; foodId: string; name: string; grams: number; kcal: number; p: number; c: number; f: number; at: number; meal?: Meal }
export interface SavedMeal { id: string; name: string; items: Pick<Entry, 'foodId' | 'name' | 'grams' | 'kcal' | 'p' | 'c' | 'f'>[] }
export interface Targets { kcal: number; p: number; c?: number; f?: number; }
/** Sync's own bookkeeping, on this device only (never in a backup, never synced): what the server last had for
 * each record (k = the record's plain key, h = hash of its content, s = server version, x = server key). */
export interface Synced { k: string; h: string | null; s: number; x: string }
/** A synced record of a kind this build doesn't know yet: kept as it came and sent back unchanged, never taken as a deletion. */
export interface Parked { k: string; rec: unknown }
export interface SyncMeta { k: string; v: unknown }
export interface BlobHash { k: string; h: string }
/** Tables that are sync's own state: left out of backups and never synced. */
export const SYNC_TABLES = new Set(['synced', 'syncmeta', 'blobhash', 'parked']);
/** Tables whose writes sync watches. */
export const SYNCED_TABLES = new Set(['tasks', 'days', 'entries', 'foods', 'settings', 'songs', 'pictures', 'frames', 'stars', 'expeditions']);
type WriteListener = (table: string) => void;
const writeListeners = new Set<WriteListener>();
/** Hear about every write to a synced table (sync uses it to send changes soon after they happen). */
export const onWrite = (f: WriteListener) => { writeListeners.add(f); return () => writeListeners.delete(f); };

class PerseveerDB extends Dexie {
  tasks!: Table<Task, number>;
  days!: Table<Day, string>;
  goals!: Table<Goal, number>;
  songs!: Table<Song, number>;
  settings!: Table<Setting, string>;
  foods!: Table<OwnFood, number>;
  entries!: Table<Entry, number>;
  pictures!: Table<Picture, number>;
  soundpacks!: Table<SoundPack, string>;
  frames!: Table<Frame, string>;
  synced!: Table<Synced, string>;
  syncmeta!: Table<SyncMeta, string>;
  blobhash!: Table<BlobHash, string>;
  stars!: Table<Star, string>;
  expeditions!: Table<Expedition, string>;
  parked!: Table<Parked, string>;
  constructor() {
    super(perfMode ? 'perseveer-perf' : 'perseveer'); // ?perf runs never touch real data
    this.version(1).stores({
      tasks: '++id, date, [date+kind], goalId',
      days: 'date',
      goals: '++id, month',
      songs: '++id, addedAt',
      settings: 'key'
    });
    this.version(2).stores({ foods: '++id, n', entries: '++id, date, foodId, at' });
    // v3: the music library keeps every song with an order; the motivation wall
    this.version(3).stores({ songs: '++id, addedAt, order', pictures: '++id, order, addedAt' }).upgrade(async (tx) => {
      let i = 0; await tx.table('songs').orderBy('addedAt').modify((s: Song) => { s.order = i++; });
    });
    // v4: sound themes (analysis and mood live on the song rows, no index needed)
    this.version(4).stores({ soundpacks: '&id' });
    // v5: final frames of won days
    this.version(5).stores({ frames: '&date' });
    // v6: sync's bookkeeping (device-only)
    this.version(6).stores({ synced: '&k', syncmeta: '&k', blobhash: '&k' });
    // v7 (Phase 5): North Stars and Expeditions. Only adds: the old goals table stays readable for a release.
    // Each monthly goal becomes an Expedition under "Unsorted"; tasks that pointed at a goal now name its Expedition.
    this.version(7).stores({ tasks: '++id, date, [date+kind], goalId, exp', stars: '&id, order', expeditions: '&id, star, status', parked: '&k' }).upgrade(async (tx) => {
      const goals = await tx.table('goals').toArray() as Goal[];
      const { star, exps, byGoal } = fromGoals(goals, dayKey());
      if (star) await tx.table('stars').put(star);
      if (exps.length) await tx.table('expeditions').bulkPut(exps);
      if (byGoal.size) await tx.table('tasks').filter((t: Task) => t.goalId != null && byGoal.has(t.goalId) && !t.exp).modify((t: Task) => { t.exp = byGoal.get(t.goalId!); });
      // the first launch offers to sort them into North Stars; skipping leaves them under Unsorted
      if (exps.length) await tx.table('settings').put({ key: 'sortGoalsOffer', value: exps.length });
    });
    // every successful write to a synced table is announced, after it lands
    this.use({ stack: 'dbcore', name: 'sync-notify', create: (down) => ({ ...down, table: (name) => {
      const t = down.table(name);
      if (!SYNCED_TABLES.has(name)) return t;
      return { ...t, mutate: (req) => t.mutate(req).then((r) => { for (const f of writeListeners) f(name); return r; }) };
    } }) });
  }
}
export const db = new PerseveerDB();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await db.settings.get(key);
  return (s?.value as T) ?? fallback;
}
export const setSetting = (key: string, value: unknown) => db.settings.put({ key, value });
