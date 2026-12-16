/**
 * Backups and data safety.
 *
 * - Export / restore: one .aura file with everything (every table, every song, every picture).
 * - Windows app, automatic: songs and pictures are mirrored once as real files in Aura's data folder,
 *   and a snapshot of every table is written each day (the last 14 are kept). If the app's database is
 *   ever lost, Aura offers to rebuild it from these on the next open.
 * - Before any restore, the current state is saved first, so a restore can itself be undone.
 */
import { db, SYNC_TABLES, getSetting, setSetting } from './db';
import { isTauri, writeData, readData, readDataText, listData, removeData, saveAs } from './platform';
import { dayKey } from './time';

const MAGIC = 'AURA-BACKUP-1\n';
type Row = Record<string, unknown>;
interface BlobRef { $blob: number; type: string }
interface Header { magic: string; version: 1; createdAt: number; schema: number; tables: Record<string, Row[]>; blobs: { offset: number; size: number; type: string }[] }

const isBlob = (v: unknown): v is Blob => typeof Blob !== 'undefined' && v instanceof Blob;

/** Every table and row, with blobs pulled out so they can be stored side by side. */
async function collect(withBlobs: boolean) {
  const tables: Record<string, Row[]> = {}; const blobs: Blob[] = [];
  for (const t of db.tables) {
    if (SYNC_TABLES.has(t.name)) continue; // sync's keys and bookkeeping stay on this device
    const rows = (await t.toArray()) as Row[];
    tables[t.name] = rows.map((r) => {
      const out: Row = {};
      for (const [k, v] of Object.entries(r)) {
        if (isBlob(v)) { if (withBlobs) { blobs.push(v); out[k] = { $blob: blobs.length - 1, type: v.type } as BlobRef; } else out[k] = { $media: true }; }
        else out[k] = v;
      }
      return out;
    });
  }
  return { tables, blobs };
}

/** What this device holds, so two devices can be compared after a restore. */
export async function counts() {
  const [days, tasks, entries, songs, pictures] = await Promise.all([db.days.count(), db.tasks.count(), db.entries.count(), db.songs.count(), db.pictures.count()]);
  return { days, tasks, entries, songs, pictures };
}

export async function exportBlob(): Promise<Blob> {
  const { tables, blobs } = await collect(true);
  let offset = 0;
  const header: Header = { magic: MAGIC, version: 1, createdAt: Date.now(), schema: db.verno, tables, blobs: blobs.map((b) => { const e = { offset, size: b.size, type: b.type }; offset += b.size; return e; }) };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, json.length, true);
  return new Blob([MAGIC, len, json, ...blobs], { type: 'application/octet-stream' });
}

export async function exportToFile() {
  const name = `Aura backup ${dayKey()}.aura`;
  return saveAs(name, await exportBlob());
}

async function parse(file: Blob): Promise<{ header: Header; blob: (i: number) => Blob }> {
  const head = new TextDecoder().decode(await file.slice(0, MAGIC.length).arrayBuffer());
  if (head !== MAGIC) throw new Error('This is not an Aura backup file.');
  const len = new DataView(await file.slice(MAGIC.length, MAGIC.length + 4).arrayBuffer()).getUint32(0, true);
  const start = MAGIC.length + 4;
  const header = JSON.parse(new TextDecoder().decode(await file.slice(start, start + len).arrayBuffer())) as Header;
  const base = start + len;
  return { header, blob: (i) => { const b = header.blobs[i]; return file.slice(base + b.offset, base + b.offset + b.size, b.type); } };
}

/** Replace everything with what's in the file. The current state is saved first. */
export async function restoreFromFile(file: Blob) {
  const { header, blob } = await parse(file);
  await safetyCopy();
  await writeAll(header.tables, (ref) => blob(ref.$blob));
}

async function writeAll(tables: Record<string, Row[]>, media: (ref: BlobRef, table: string, row: Row, field: string) => Blob | Promise<Blob | null> | null) {
  // resolve blobs before the transaction (IndexedDB transactions can't wait on other async work)
  const ready: Record<string, Row[]> = {};
  for (const [name, rows] of Object.entries(tables)) {
    if (!db.tables.some((t) => t.name === name)) continue;
    ready[name] = [];
    for (const r of rows) {
      const out: Row = {};
      for (const [k, v] of Object.entries(r)) {
        if (v && typeof v === 'object' && ('$blob' in (v as object) || '$media' in (v as object))) { const b = await media(v as BlobRef, name, r, k); if (b) out[k] = b; }
        else out[k] = v;
      }
      ready[name].push(out);
    }
  }
  await db.transaction('rw', db.tables, async () => {
    for (const [name, rows] of Object.entries(ready)) { if (SYNC_TABLES.has(name)) continue; const t = db.table(name); await t.clear(); await t.bulkPut(rows); }
    // a restore replaces everything here, so sync forgets what it last sent: the next sync merges, and nothing the
    // restore left out is taken as a deletion to send to the other devices
    await db.synced.clear(); await db.syncmeta.put({ k: 'since', v: 0 });
  });
}

/* ---------- Windows app: media mirror and daily snapshots ---------- */
const songPath = (id: number) => `media/songs/${id}.bin`;
const picPath = (id: number, k: 'thumb' | 'full') => `media/pictures/${id}-${k}.bin`;

/** Mirror a song or picture to disk once, so it survives anything that happens to the database. */
export async function mirrorSong(id: number, blob: Blob) { if (isTauri()) await writeData(songPath(id), blob).catch(() => false); }
export async function mirrorPicture(id: number, thumb: Blob, full: Blob) {
  if (!isTauri()) return;
  await writeData(picPath(id, 'thumb'), thumb).catch(() => false); await writeData(picPath(id, 'full'), full).catch(() => false);
}
export async function unmirrorSong(id: number) { if (isTauri()) await removeData(songPath(id)); }
export async function unmirrorPicture(id: number) { if (isTauri()) { await removeData(picPath(id, 'thumb')); await removeData(picPath(id, 'full')); } }

/** A song whose stored audio went missing comes back from its mirrored file. */
export async function healSong(id: number, type = 'audio/mpeg'): Promise<Blob | null> {
  const bytes = await readData(songPath(id)); if (!bytes) return null;
  const blob = new Blob([bytes as BlobPart], { type }); await db.songs.update(id, { blob }); return blob;
}

/** Once a day: mirror anything not yet mirrored, write a snapshot, keep the last 14. */
export async function dailyBackup(force = false) {
  if (!isTauri()) return false;
  const today = dayKey();
  if (!force && (await getSetting<string | null>('backupOn', null)) === today) return false;
  const have = new Set(await listData('media/songs')), havePics = new Set(await listData('media/pictures'));
  for (const s of await db.songs.toArray()) if (!have.has(`${s.id}.bin`) && s.blob?.size) await mirrorSong(s.id!, s.blob);
  for (const p of await db.pictures.toArray()) if (!havePics.has(`${p.id}-full.bin`)) await mirrorPicture(p.id!, p.thumb, p.full);
  const { tables } = await collect(false);
  await writeData(`backups/aura-${today}.json`, JSON.stringify({ magic: MAGIC, version: 1, createdAt: Date.now(), schema: db.verno, tables }));
  const all = (await listData('backups')).filter((n) => /^aura-\d{4}-\d\d-\d\d\.json$/.test(n)).sort();
  for (const old of all.slice(0, Math.max(0, all.length - 14))) await removeData(`backups/${old}`);
  await setSetting('backupOn', today);
  return true;
}
export async function autoBackups(): Promise<string[]> {
  return (await listData('backups')).filter((n) => /^aura-\d{4}-\d\d-\d\d\.json$/.test(n)).sort().reverse().map((n) => n.slice(5, 15));
}
/** Rebuild everything from a daily snapshot plus the mirrored songs and pictures. */
export async function restoreAuto(date: string) {
  const text = await readDataText(`backups/aura-${date}.json`); if (!text) throw new Error('That backup could not be read.');
  const snap = JSON.parse(text) as { tables: Record<string, Row[]> };
  await safetyCopy();
  await writeAll(snap.tables, async (_ref, table, row, field) => {
    const id = row.id as number;
    const bytes = table === 'songs' ? await readData(songPath(id)) : table === 'pictures' ? await readData(picPath(id, field === 'thumb' ? 'thumb' : 'full')) : null;
    return bytes ? new Blob([bytes as BlobPart]) : null;
  });
}
/**
 * Go back to the copy taken just before a database upgrade (lib/premigrate). Songs, pictures and frames aren't in
 * it and stay as they are; North Stars and Expeditions made by the upgrade are cleared, so the state is as it was.
 */
export async function restoreSnapshot(snap: { tables: Record<string, unknown[]> }) {
  await safetyCopy();
  const tables = { stars: [], expeditions: [], ...snap.tables } as Record<string, Row[]>;
  await writeAll(tables, () => null);
}
/** Before a restore replaces anything: today's state goes to its own snapshot. */
async function safetyCopy() {
  if (!isTauri() || !(await db.settings.count())) return; // nothing worth keeping (a wiped database)
  const { tables } = await collect(false);
  await writeData(`backups/before-restore-${Date.now()}.json`, JSON.stringify({ magic: MAGIC, version: 1, createdAt: Date.now(), schema: db.verno, tables })).catch(() => false);
}
