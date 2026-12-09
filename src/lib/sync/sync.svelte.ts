/**
 * Sync as the app sees it: on or off, when it last ran, and what went wrong. It runs a few seconds after a change,
 * when the app comes back to the front, as it goes to the back (so a tick on the phone is up before the laptop
 * opens), when the connection returns, and every two minutes while the app is open. One run at a time.
 */
import { db, onWrite } from '../db';
import { master, keysFrom, b64, unb64, strongEnough, type Keys } from './crypto';
import { runSync, probe, quiet, SyncError, type SyncCode, type Result } from './engine';

/** The deployed server (sync/, deployed by .github/workflows/sync.yml). A build can point elsewhere with VITE_SYNC_URL. */
export const DEFAULT_SERVER = ((import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_SYNC_URL ?? '').trim() || 'https://perseveer-sync.rhythmsync-worker.workers.dev';

export const sync = $state({
  on: false, busy: false, lastAt: 0, total: 0, error: '', code: '' as SyncCode | '', progress: '', deletes: 0, server: DEFAULT_SERVER
});

let keys: Keys | null = null, timer = 0, running: Promise<Result | null> | null = null, again = false, started = false;
const meta = async <T>(k: string, d: T) => ((await db.syncmeta.get(k))?.v as T) ?? d;

export async function initSync() {
  if (started) return; started = true;
  sync.server = (await meta('server', '')) || DEFAULT_SERVER;
  sync.lastAt = await meta('lastAt', 0); sync.total = await meta('total', 0);
  const m = await meta<string | null>('master', null);
  if (m) { keys = await keysFrom(unb64(m)); sync.on = true; schedule(2500); }
  onWrite(() => { if (sync.on && !quiet) schedule(4000); });
  document.addEventListener('visibilitychange', () => { if (!sync.on) return; if (document.visibilityState === 'visible') schedule(400); else void syncNow(); });
  addEventListener('online', () => { if (sync.on) schedule(1000); });
  setInterval(() => { if (sync.on && document.visibilityState === 'visible') schedule(0); }, 120_000);
}

export function schedule(ms: number) { clearTimeout(timer); timer = window.setTimeout(() => void syncNow(), ms); }

/** Run now (or right after the run in progress). */
export async function syncNow(o: { allowDeletes?: boolean } = {}): Promise<Result | null> {
  if (!keys || !sync.server) return null;
  if (running) { again = true; return running; }
  sync.busy = true; sync.error = ''; sync.code = '';
  running = (async () => {
    try {
      const r = await runSync(keys!, sync.server, { allowDeletes: o.allowDeletes, progress: (s) => (sync.progress = s) });
      sync.lastAt = Date.now(); sync.total = r.total; sync.deletes = 0;
      await db.syncmeta.bulkPut([{ k: 'lastAt', v: sync.lastAt }, { k: 'total', v: r.total }]);
      if (r.applied) dispatchEvent(new CustomEvent('perseveer:synced', { detail: r }));
      return r;
    } catch (e) {
      const se = e instanceof SyncError ? e : new SyncError('server', String((e as Error)?.message ?? e));
      sync.error = se.message; sync.code = se.code; if (se.code === 'deletes') sync.deletes = se.n;
      return null;
    } finally {
      sync.busy = false; sync.progress = ''; running = null;
      if (again) { again = false; schedule(1500); }
    }
  })();
  return running;
}

/**
 * Step one of turning sync on: make the keys from the passphrase and ask the server whether anything is stored
 * under them. Nothing is kept yet. `fresh` means nothing is: either the first device, or a mistyped passphrase.
 */
export async function prepare(pass: string, server = sync.server): Promise<{ m: Uint8Array; k: Keys; fresh: boolean }> {
  if (!strongEnough(pass)) throw new SyncError('auth', 'Use at least 16 characters, or let Perseveer make one.');
  if (!server) throw new SyncError('server', 'No sync server is set up in this build yet.');
  const m = await master(pass), k = await keysFrom(m);
  return { m, k, fresh: (await probe(k, server)) === 0 };
}

/** Step two: keep the key on this device and run the first sync, which merges both sides. */
export async function turnOn(p: { m: Uint8Array; k: Keys }, server = sync.server) {
  await db.transaction('rw', db.synced, db.syncmeta, async () => {
    await db.synced.clear();
    await db.syncmeta.bulkPut([{ k: 'master', v: b64(p.m) }, { k: 'since', v: 0 }, { k: 'server', v: server === DEFAULT_SERVER ? '' : server }]);
  });
  keys = p.k; sync.server = server; sync.on = true;
  return syncNow();
}

/** Forget the key on this device. Everything stays here, and on the server for the other devices. */
export async function turnOff() {
  clearTimeout(timer); keys = null; sync.on = false; sync.error = ''; sync.code = ''; sync.deletes = 0;
  await db.transaction('rw', db.synced, db.syncmeta, async () => { await db.synced.clear(); await db.syncmeta.clear(); });
}

export async function setServer(url: string) {
  sync.server = url.trim() || DEFAULT_SERVER;
  await db.syncmeta.put({ k: 'server', v: sync.server === DEFAULT_SERVER ? '' : sync.server });
}
