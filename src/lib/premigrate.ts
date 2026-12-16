/**
 * Before the database is upgraded to a new version, a copy of every table is kept (Phase 5 rule: backup first).
 * It runs before anything opens the real database: it peeks at the stored version without declaring a schema, and
 * if an upgrade is coming, writes a snapshot of every row to a separate database on this device (and, in the
 * Windows app, a file in the backups folder). Songs, pictures and frames are left out: the upgrade never touches them.
 * The snapshot restores through the normal restore path (backup.restoreSnapshot).
 */
import Dexie from 'dexie';
import { isTauri, writeData } from './platform';

export const TARGET_VERSION = 7;
const NAME = 'perseveer', SNAPS = 'perseveer-before-upgrade';
const MEDIA = new Set(['songs', 'pictures', 'frames', 'soundpacks', 'synced', 'syncmeta', 'blobhash']);

export interface Snapshot { at: number; from: number; to: number; tables: Record<string, unknown[]> }
const snapsDb = () => { const d = new Dexie(SNAPS); d.version(1).stores({ snaps: '&at' }); return d; };

/** Returns the snapshot it took, or null when no upgrade was due. Never throws: a failed copy mustn't block the app. */
export async function beforeUpgrade(): Promise<Snapshot | null> {
  try {
    if (!(await Dexie.exists(NAME))) return null;
    const probe = new Dexie(NAME); await probe.open();
    const from = probe.verno;
    if (from >= TARGET_VERSION) { probe.close(); return null; }
    const tables: Record<string, unknown[]> = {};
    for (const t of probe.tables) if (!MEDIA.has(t.name)) tables[t.name] = await t.toArray();
    probe.close();
    const snap: Snapshot = { at: Date.now(), from, to: TARGET_VERSION, tables };
    const d = snapsDb(); await d.table('snaps').put(snap); d.close();
    if (isTauri()) await writeData(`backups/before-v${TARGET_VERSION}-${snap.at}.json`, JSON.stringify(snap)).catch(() => false);
    try { localStorage.setItem('aura:askBackup', String(snap.at)); } catch { /* storage can be off */ }
    return snap;
  } catch (e) { console.warn('Pre-upgrade copy failed', e); return null; }
}

/** The copies taken before upgrades, newest first. */
export async function snapshots(): Promise<Snapshot[]> {
  if (!(await Dexie.exists(SNAPS))) return [];
  const d = snapsDb(); const all = await d.table('snaps').toArray() as Snapshot[]; d.close();
  return all.sort((a, b) => b.at - a.at);
}
