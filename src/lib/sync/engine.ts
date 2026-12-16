/**
 * One sync: pull what changed on the server, fold it in, push what changed here.
 *
 * How a change is found: sync keeps, for every record, the hash of what the server last had (db.synced). A
 * record here whose hash differs from that was changed here; one the server sends with a newer version was
 * changed elsewhere; both means it's merged (merge.ts). A record that's gone here but known to the server was
 * deleted here. The very first sync has no history, so everything is merged and nothing is overwritten.
 *
 * Safety: media is uploaded before the record that points at it; a pushed record only lands if the server still
 * has the version this device last saw (otherwise it comes back to merge); a sync that would delete a lot at once
 * stops and asks; a record that can't be applied (say a song that didn't download) is retried next time.
 */
import { db, type Synced } from '../db';
import { collect, apply, ensureUids, hashOf, ORDER, type Rec, type BlobRef, type Kind, type Local } from './records';
import { merge } from './merge';
import { idOf, seal, open, b64, unb64, sha256, type Keys } from './crypto';

const CHUNK = 1 << 20, BATCH = 200;
const te = new TextEncoder(), td = new TextDecoder();

export type SyncCode = 'auth' | 'network' | 'server' | 'deletes';
export class SyncError extends Error {
  constructor(public code: SyncCode, message: string, public n = 0) { super(message); }
}
export interface Result { pulled: number; applied: number; pushed: number; merged: number; total: number; kinds: Kind[] }
export interface Opts { allowDeletes?: boolean; progress?: (s: string) => void }

/** Sync's own writes shouldn't schedule another sync. */
export let quiet = false;

type Pulled = { k: string; s: number; d: string | null };
class Api {
  constructor(private server: string, private k: Keys) {}
  private async req(path: string, init: RequestInit = {}) {
    const url = this.server.replace(/\/+$/, '') + '/v1/' + this.k.vault + path;
    const headers: Record<string, string> = { authorization: 'Bearer ' + this.k.token };
    if (typeof init.body === 'string') headers['content-type'] = 'application/json';
    let r: Response;
    try { r = await fetch(url, { ...init, headers }); } catch { throw new SyncError('network', 'No connection to the sync server.'); }
    if (r.status === 401) throw new SyncError('auth', 'The sync server turned this passphrase away.');
    if (!r.ok && r.status !== 404) throw new SyncError('server', `The sync server had a problem (${r.status}).`);
    return r;
  }
  async pull(since: number) { return (await (await this.req('/pull', { method: 'POST', body: JSON.stringify({ since }) })).json()) as { items: Pulled[]; more: boolean; seq: number }; }
  async push(items: { k: string; b: number; d: string | null }[]) {
    return (await (await this.req('/push', { method: 'POST', body: JSON.stringify({ items }) })).json()) as { ok: { k: string; s: number }[]; conflicts: Pulled[]; seq: number };
  }
  async has(id: string) { return (await (await this.req('/blob/' + id)).json()) as { have: number; n: number }; }
  async put(id: string, i: number, n: number, data: Uint8Array) { await this.req(`/blob/${id}/${i}?n=${n}`, { method: 'PUT', body: data as Uint8Array<ArrayBuffer> }); }
  async get(id: string, i: number) {
    const r = await this.req(`/blob/${id}/${i}`);
    if (r.status === 404) throw new SyncError('server', 'A synced file is missing on the server.');
    return new Uint8Array(await r.arrayBuffer());
  }
}

/** Is anything stored under these keys yet? (Turning sync on asks before starting a new, empty vault.) */
export async function probe(k: Keys, server: string) { return (await new Api(server, k).pull(0)).seq; }

const kindOf = (pk: string) => pk.slice(0, pk.indexOf(':')) as Kind;
const sealRec = async (k: Keys, x: string, pk: string, rec: Rec) => b64(await seal(k, 'r:' + x, te.encode(JSON.stringify({ k: pk, r: rec }))));
async function unseal(k: Keys, x: string, d: string): Promise<{ k: string; r: Rec } | null> {
  try { return JSON.parse(td.decode(await open(k, 'r:' + x, unb64(d)))); } catch { return null; }
}

async function upload(api: Api, k: Keys, r: BlobRef, blob: Blob | undefined) {
  const id = await idOf(k, 'b:' + r.h), st = await api.has(id);
  if (st.n > 0 && st.have >= st.n) return; // already there (from this device or another)
  if (!blob) return;
  const n = Math.max(1, Math.ceil(blob.size / CHUNK));
  for (let i = 0; i < n; i++) {
    const part = new Uint8Array(await blob.slice(i * CHUNK, (i + 1) * CHUNK).arrayBuffer());
    await api.put(id, i, n, await seal(k, `${id}:${i}:${n}`, part));
  }
}
async function download(api: Api, k: Keys, r: BlobRef): Promise<Blob> {
  const id = await idOf(k, 'b:' + r.h), st = await api.has(id);
  if (!st.n || st.have < st.n) throw new SyncError('server', 'A synced file has not finished uploading yet.');
  const parts: Uint8Array[] = [];
  for (let i = 0; i < st.n; i++) parts.push(await open(k, `${id}:${i}:${st.n}`, await api.get(id, i)));
  const blob = new Blob(parts as BlobPart[], { type: r.type });
  if ((await sha256(await blob.arrayBuffer())) !== r.h) throw new SyncError('server', 'A synced file arrived damaged.');
  return blob;
}

export async function runSync(k: Keys, server: string, o: Opts = {}): Promise<Result> {
  const api = new Api(server, k), say = o.progress ?? (() => {});
  await ensureUids();
  const since0 = ((await db.syncmeta.get('since'))?.v as number) ?? 0;
  const baseRows = await db.synced.toArray();
  const base = new Map(baseRows.map((r) => [r.k, r])), byX = new Map(baseRows.map((r) => [r.x, r.k]));

  /* 1. what changed on the server */
  say('Checking for changes…');
  const remote = new Map<string, { s: number; rec: Rec | null; x: string }>();
  let since = since0, pulled = 0;
  for (;;) {
    const page = await api.pull(since);
    for (const it of page.items) {
      since = Math.max(since, it.s); pulled++;
      if (it.d == null) { const pk = byX.get(it.k); if (pk) remote.set(pk, { s: it.s, rec: null, x: it.k }); continue; }
      const env = await unseal(k, it.k, it.d);
      if (!env) continue; // not readable with these keys: leave it alone
      remote.set(env.k, { s: it.s, rec: env.r, x: it.k }); byX.set(it.k, env.k);
    }
    if (!page.more) break;
  }

  /* 2. fold it in */
  let local = await collect();
  const next = new Map<string, Synced>(base), todo: { k: string; rec: Rec | null }[] = [];
  let merged = 0;
  for (const [pk, r] of remote) {
    const l = local.get(pk), lh = l?.h ?? null, changedHere = lh !== (base.get(pk)?.h ?? null);
    const rh = r.rec ? await hashOf(r.rec) : null;
    if (!changedHere) { if (rh !== lh) todo.push({ k: pk, rec: r.rec }); }
    else if (l && r.rec) { const m = merge(pk, l.rec, r.rec); merged++; if ((await hashOf(m)) !== lh) todo.push({ k: pk, rec: m }); }
    else if (!l && r.rec) todo.push({ k: pk, rec: r.rec }); // deleted here, changed there: the change wins
    // changed here, deleted there: this device's version stays and goes back up below
    next.set(pk, { k: pk, h: rh, s: r.s, x: r.x });
  }
  todo.sort((a, b) => (ORDER[kindOf(a.k)] ?? 99) - (ORDER[kindOf(b.k)] ?? 99));
  const getBlob = (r: BlobRef) => download(api, k, r);
  let applied = 0, failed = false;
  const kinds = new Set<Kind>();
  if (todo.length) say(`Bringing in ${todo.length} change${todo.length === 1 ? '' : 's'}…`);
  quiet = true;
  try {
    for (const a of todo) {
      try { await apply(a.k, a.rec, local.get(a.k), getBlob); applied++; kinds.add(kindOf(a.k)); }
      catch (e) {
        // try again next time: the server's version isn't marked as seen, and the pull starts over from here
        failed = true; const old = base.get(a.k); if (old) next.set(a.k, old); else next.delete(a.k);
        if (e instanceof SyncError && (e.code === 'network' || e.code === 'auth')) throw e;
      }
    }
  } finally { quiet = false; }

  /* 3. what changed here */
  if (applied) local = await collect();
  const out: { pk: string; rec: Rec | null }[] = [];
  for (const pk of new Set([...local.keys(), ...next.keys()])) {
    const l = local.get(pk);
    if ((l?.h ?? null) !== (next.get(pk)?.h ?? null)) out.push({ pk, rec: l?.rec ?? null });
  }
  const dels = out.filter((x) => !x.rec).length, had = [...next.values()].filter((b) => b.h).length;
  if (dels > 20 && dels > had * 0.25 && !o.allowDeletes) {
    await save(base, next, failed ? since0 : since);
    throw new SyncError('deletes', `This would remove ${dels} items from your other devices.`, dels);
  }

  /* 4. send it */
  let pushed = 0, round = 0, send = out;
  while (send.length && round++ < 4) {
    const media = send.filter((x) => x.rec?.b);
    if (media.length) say(`Sending ${media.length} file${media.length === 1 ? '' : 's'}…`);
    for (const it of media) for (const [f, r] of Object.entries(it.rec!.b!)) await upload(api, k, r, local.get(it.pk)?.blobs?.[f]);
    if (send.length > 20) say(`Sending ${send.length} changes…`);
    const again: typeof send = [];
    for (let i = 0; i < send.length; i += BATCH) {
      const batch = await Promise.all(send.slice(i, i + BATCH).map(async (it) => {
        const b = next.get(it.pk), x = b?.x ?? (await idOf(k, 'r:' + it.pk));
        return { ...it, x, b: b?.s ?? 0, h: it.rec ? await hashOf(it.rec) : null, d: it.rec ? await sealRec(k, x, it.pk, it.rec) : null };
      }));
      const res = await api.push(batch.map((it) => ({ k: it.x, b: it.b, d: it.d })));
      const byx = new Map(batch.map((it) => [it.x, it]));
      for (const ok of res.ok) { const it = byx.get(ok.k)!; next.set(it.pk, { k: it.pk, h: it.h, s: ok.s, x: it.x }); pushed++; }
      for (const c of res.conflicts) {
        // someone else got there first: merge with what they sent, then try again on top of their version
        const it = byx.get(c.k)!, theirs = c.d ? ((await unseal(k, c.k, c.d))?.r ?? null) : null, th = theirs ? await hashOf(theirs) : null;
        const now = it.rec && theirs ? merge(it.pk, it.rec, theirs) : it.rec ?? theirs; // a deletion loses to a change
        merged++;
        next.set(it.pk, { k: it.pk, h: th, s: c.s, x: it.x });
        const nh = now ? await hashOf(now) : null;
        if (nh !== it.h) { quiet = true; try { await apply(it.pk, now, local.get(it.pk), getBlob); applied++; kinds.add(kindOf(it.pk)); } catch { failed = true; } finally { quiet = false; } }
        if (nh !== th) again.push({ pk: it.pk, rec: now });
      }
    }
    send = again;
  }
  await save(base, next, failed ? since0 : since);
  return { pulled, applied, pushed, merged, total: [...next.values()].filter((b) => b.h).length, kinds: [...kinds] };
}

/** Write only what moved, so a sync after one tick doesn't rewrite thousands of rows. */
async function save(base: Map<string, Synced>, next: Map<string, Synced>, since: number) {
  const put = [...next.values()].filter((n) => { const b = base.get(n.k); return !b || b.h !== n.h || b.s !== n.s || b.x !== n.x; });
  const gone = [...base.keys()].filter((k) => !next.has(k));
  await db.transaction('rw', db.synced, db.syncmeta, async () => {
    if (put.length) await db.synced.bulkPut(put);
    if (gone.length) await db.synced.bulkDelete(gone);
    await db.syncmeta.put({ k: 'since', v: since });
  });
}
export type { Local };
