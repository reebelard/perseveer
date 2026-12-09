/**
 * Perseveer sync server.
 *
 * It stores what the devices send and hands it back; it can't read any of it. Everything is encrypted on the
 * device with a key made from the user's passphrase before it leaves. The server sees:
 *  - a vault id (derived from the passphrase, so it says nothing about the person),
 *  - record keys (HMACs, so not even "this is a task" or a date),
 *  - encrypted record bodies and encrypted media chunks, and when they changed.
 *
 * One Vault object per vault holds the records with a sequence number each, so a device asks "what changed
 * since n" and pushes with "I last saw version b" (a push against a newer version comes back as a conflict for
 * the device to merge, never a silent overwrite). Media lives in Blobs objects, sixteen shards per vault.
 */
import { DurableObject } from 'cloudflare:workers';

export interface Env { VAULT: DurableObjectNamespace<Vault>; BLOBS: DurableObjectNamespace<Blobs> }

const CORS: Record<string, string> = {
  'access-control-allow-origin': '*', // bearer tokens, no cookies: any origin may call, only the passphrase holder gets in
  'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-max-age': '86400'
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });
const VAULT_ID = /^[0-9a-f]{32}$/, KEY = /^[0-9a-f]{64}$/;
/** limits, so one bad client can't fill the account */
const MAX_ITEMS = 500, MAX_RECORD = 1_500_000, MAX_CHUNK = 1_100_000, MAX_CHUNKS = 400, PULL_BYTES = 3_000_000;

export type PushItem = { k: string; b: number; d: string | null };
export type Pulled = { k: string; s: number; d: string | null };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const p = new URL(req.url).pathname.split('/').filter(Boolean);
    if (p[0] === 'health') return json({ ok: true, v: 1 });
    if (p[0] !== 'v1' || !p[1] || !VAULT_ID.test(p[1])) return json({ error: 'not found' }, 404);
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (token.length < 32 || token.length > 128) return json({ error: 'auth' }, 401);
    const vault = p[1];
    try {
      if (p[2] === 'blob') {
        const id = p[3] ?? '', i = Number(p[4]);
        if (!KEY.test(id)) return json({ error: 'bad blob id' }, 400);
        const blobs = env.BLOBS.get(env.BLOBS.idFromName(vault + ':' + id[0]));
        if (req.method === 'GET' && p[4] == null) { const r = await blobs.has(token, id); return 'error' in r ? json(r, 401) : json(r); }
        if (!Number.isInteger(i) || i < 0 || i >= MAX_CHUNKS) return json({ error: 'bad chunk' }, 400);
        if (req.method === 'PUT') {
          const n = Number(new URL(req.url).searchParams.get('n'));
          if (!Number.isInteger(n) || n < 1 || n > MAX_CHUNKS || i >= n) return json({ error: 'bad count' }, 400);
          const body = await req.arrayBuffer();
          if (body.byteLength > MAX_CHUNK) return json({ error: 'chunk too large' }, 413);
          const r = await blobs.put(token, id, i, n, body);
          return r === 'auth' ? json({ error: 'auth' }, 401) : json({ ok: true });
        }
        if (req.method === 'GET') {
          const r = await blobs.get(token, id, i);
          if (r === 'auth') return json({ error: 'auth' }, 401);
          if (!r) return json({ error: 'missing' }, 404);
          return new Response(r, { headers: { 'content-type': 'application/octet-stream', ...CORS } });
        }
        return json({ error: 'method' }, 405);
      }
      const v = env.VAULT.get(env.VAULT.idFromName(vault));
      if (req.method !== 'POST') return json({ error: 'method' }, 405);
      const body = (await req.json()) as Record<string, unknown>;
      if (p[2] === 'pull') {
        const since = Number(body.since ?? 0);
        if (!Number.isInteger(since) || since < 0) return json({ error: 'bad since' }, 400);
        const r = await v.pull(token, since);
        return r === 'auth' ? json({ error: 'auth' }, 401) : json(r);
      }
      if (p[2] === 'push') {
        const items = body.items as PushItem[];
        if (!Array.isArray(items) || items.length > MAX_ITEMS) return json({ error: 'bad items' }, 400);
        for (const it of items) {
          if (!it || typeof it.k !== 'string' || !KEY.test(it.k) || !Number.isInteger(it.b) || it.b < 0) return json({ error: 'bad item' }, 400);
          if (it.d !== null && (typeof it.d !== 'string' || it.d.length > MAX_RECORD)) return json({ error: 'bad record' }, 400);
        }
        const r = await v.push(token, items);
        return r === 'auth' ? json({ error: 'auth' }, 401) : json(r);
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      return json({ error: 'server', detail: String((e as Error)?.message ?? e).slice(0, 200) }, 500);
    }
  }
} satisfies ExportedHandler<Env>;

async function sha256hex(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** compare without leaking where the first difference is */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

/** Shared by both objects: the first device to reach a vault sets its token; after that only that token opens it. */
abstract class Locked extends DurableObject<Env> {
  protected sql: SqlStorage;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.init();
  }
  protected abstract init(): void;
  protected async open(token: string) {
    const h = await sha256hex(token);
    const row = this.sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = 'auth'").toArray()[0];
    if (!row) { this.sql.exec("INSERT INTO meta (k, v) VALUES ('auth', ?)", h); return true; }
    return same(row.v, h);
  }
}

export class Vault extends Locked {
  protected init() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS rec (k TEXT PRIMARY KEY, s INTEGER NOT NULL, d TEXT)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS rec_s ON rec (s)');
  }
  private seq() { return Number(this.sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = 'seq'").toArray()[0]?.v ?? 0); }
  /** Everything changed after `since`, oldest first, in pages of about 3 MB. Deleted records come back with d = null. */
  async pull(token: string, since: number): Promise<{ items: Pulled[]; more: boolean; seq: number } | 'auth'> {
    if (!(await this.open(token))) return 'auth';
    const items: Pulled[] = []; let bytes = 0, more = false;
    for (const r of this.sql.exec<{ k: string; s: number; d: string | null }>('SELECT k, s, d FROM rec WHERE s > ? ORDER BY s LIMIT 2000', since)) {
      if (items.length && bytes + (r.d?.length ?? 0) > PULL_BYTES) { more = true; break; }
      items.push({ k: r.k, s: r.s, d: r.d }); bytes += (r.d?.length ?? 0) + 90;
    }
    if (items.length === 2000) more = true;
    return { items, more, seq: this.seq() };
  }
  /** Writes each item whose base matches what's stored; anything newer comes back as a conflict, untouched. */
  async push(token: string, items: PushItem[]): Promise<{ ok: { k: string; s: number }[]; conflicts: Pulled[]; seq: number } | 'auth'> {
    if (!(await this.open(token))) return 'auth';
    const ok: { k: string; s: number }[] = [], conflicts: Pulled[] = [];
    let seq = this.seq();
    this.ctx.storage.transactionSync(() => {
      for (const it of items) {
        const cur = this.sql.exec<{ s: number; d: string | null }>('SELECT s, d FROM rec WHERE k = ?', it.k).toArray()[0];
        const cs = cur ? cur.s : 0;
        if (cs !== it.b) { conflicts.push({ k: it.k, s: cs, d: cur ? cur.d : null }); continue; }
        if (!cur && it.d === null) { ok.push({ k: it.k, s: 0 }); continue; } // deleting what was never here: nothing to keep
        seq += 1;
        this.sql.exec('INSERT INTO rec (k, s, d) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET s = excluded.s, d = excluded.d', it.k, seq, it.d);
        ok.push({ k: it.k, s: seq });
      }
      this.sql.exec("INSERT INTO meta (k, v) VALUES ('seq', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", String(seq));
    });
    return { ok, conflicts, seq };
  }
}

export class Blobs extends Locked {
  protected init() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS chunk (id TEXT NOT NULL, i INTEGER NOT NULL, n INTEGER NOT NULL, d BLOB NOT NULL, PRIMARY KEY (id, i))');
  }
  /** How many of a blob's chunks are here, and how many it has. */
  async has(token: string, id: string): Promise<{ have: number; n: number } | { error: 'auth' }> {
    if (!(await this.open(token))) return { error: 'auth' };
    const r = this.sql.exec<{ c: number; n: number }>('SELECT COUNT(*) AS c, MAX(n) AS n FROM chunk WHERE id = ?', id).toArray()[0];
    return { have: r?.c ?? 0, n: r?.n ?? 0 };
  }
  async put(token: string, id: string, i: number, n: number, data: ArrayBuffer): Promise<'ok' | 'auth'> {
    if (!(await this.open(token))) return 'auth';
    this.sql.exec('INSERT INTO chunk (id, i, n, d) VALUES (?, ?, ?, ?) ON CONFLICT (id, i) DO UPDATE SET n = excluded.n, d = excluded.d', id, i, n, data);
    return 'ok';
  }
  async get(token: string, id: string, i: number): Promise<ArrayBuffer | null | 'auth'> {
    if (!(await this.open(token))) return 'auth';
    const r = this.sql.exec<{ d: ArrayBuffer }>('SELECT d FROM chunk WHERE id = ? AND i = ?', id, i).toArray()[0];
    return r ? r.d : null;
  }
}
