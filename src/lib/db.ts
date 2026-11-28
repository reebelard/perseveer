import Dexie, { type Table } from 'dexie';

/** Everything lives on this device first. Sync comes later (milestone 3) and is opt-in. */
export type Kind = 'must' | 'extra';
export interface Task { id?: number; date: string; title: string; kind: Kind; done: boolean; doneAt?: number; order: number; goalId?: number; }
export interface Day {
  date: string;
  sealedAt?: number;      // plan for this day was sealed the night before
  revealedAt?: number;    // morning reveal has been shown
  wonAt?: number;         // all musts done
  missDecision?: 'kept' | 'reset'; // user's call on a missed day (streak reset is theirs to make)
}
export interface Goal { id?: number; month: string; title: string; done: boolean; }
export interface Song { id?: number; name: string; blob: Blob; addedAt: number; }
export interface Setting { key: string; value: unknown; }

class PerseveerDB extends Dexie {
  tasks!: Table<Task, number>;
  days!: Table<Day, string>;
  goals!: Table<Goal, number>;
  songs!: Table<Song, number>;
  settings!: Table<Setting, string>;
  constructor() {
    super('perseveer');
    this.version(1).stores({
      tasks: '++id, date, [date+kind], goalId',
      days: 'date',
      goals: '++id, month',
      songs: '++id, addedAt',
      settings: 'key'
    });
  }
}
export const db = new PerseveerDB();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await db.settings.get(key);
  return (s?.value as T) ?? fallback;
}
export const setSetting = (key: string, value: unknown) => db.settings.put({ key, value });
