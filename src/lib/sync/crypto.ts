/**
 * Sync's encryption. Everything here runs on the device; the server only ever gets what `seal` returns.
 *
 * passphrase → PBKDF2 (SHA-256, 600,000 rounds) → a master secret, and from it (HKDF):
 *  - the vault id: which mailbox on the server (says nothing about the person)
 *  - the token: proves to the server that this device may open that vault
 *  - an AES-GCM key: encrypts records and media
 *  - an HMAC key: turns record keys ("task:…", "day:2026-12-09") into opaque ids
 * The same passphrase gives the same keys on every device, so nothing has to be exchanged.
 */
const te = new TextEncoder();
const SALT = te.encode('perseveer-sync-v1');
export const ROUNDS = 600_000;

export interface Keys { vault: string; token: string; enc: CryptoKey; mac: CryptoKey }

/** Spaces, dashes and case don't matter, so a code can be typed however it comes out. */
export const normalise = (pass: string) => pass.normalize('NFKC').trim().replace(/[\s\-_]+/g, ' ').toLowerCase();
/** At least 16 characters once normalised: anything shorter is too easy to guess for a key that never changes. */
export const strongEnough = (pass: string) => normalise(pass).replace(/ /g, '').length >= 16;

const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford: no I, L, O, U
/** A passphrase made here: 20 characters (100 bits) in five groups, easy to type on a phone. */
export function makePassphrase() {
  const r = crypto.getRandomValues(new Uint8Array(20));
  const s = [...r].map((b) => B32[b & 31]).join('');
  return s.match(/.{4}/g)!.join('-');
}

/** WebCrypto wants buffers it owns (TypeScript's view of Uint8Array is wider) */
const own = (u: Uint8Array) => u as Uint8Array<ArrayBuffer>;
export const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export function b64(b: Uint8Array) { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }
export function unb64(s: string) { const t = atob(s), o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o; }
const b64url = (b: Uint8Array) => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** The slow step (about a second on a phone), done once when sync is turned on; the result is kept on the device. */
export async function master(pass: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', te.encode(normalise(pass)), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: SALT, iterations: ROUNDS }, k, 256));
}

export async function keysFrom(m: Uint8Array): Promise<Keys> {
  const base = await crypto.subtle.importKey('raw', own(m), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const info = (s: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode(s) });
  const vault = hex(await crypto.subtle.deriveBits(info('vault'), base, 128));
  const token = b64url(new Uint8Array(await crypto.subtle.deriveBits(info('auth'), base, 256)));
  const enc = await crypto.subtle.deriveKey(info('enc'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const mac = await crypto.subtle.deriveKey(info('mac'), base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
  return { vault, token, enc, mac };
}

/** The opaque id the server knows a record or a blob by. */
export async function idOf(k: Keys, plain: string) { return hex(await crypto.subtle.sign('HMAC', k.mac, te.encode(plain))); }

/** Encrypt; `bind` (the record's server id, or a chunk's place) is authenticated, so the server can't swap boxes around. */
export async function seal(k: Keys, bind: string, data: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(bind) }, k.enc, own(data)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
export async function open(k: Keys, bind: string, box: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: own(box.subarray(0, 12)), additionalData: te.encode(bind) }, k.enc, own(box.subarray(12))));
}

export async function sha256(data: BufferSource | string) { return hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? te.encode(data) : data)); }

/** JSON with sorted keys and no undefined values, so the same record always hashes the same. */
export function stable(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return '[' + v.map((x) => (x === undefined ? 'null' : stable(x))).join(',') + ']';
  const o = v as Record<string, unknown>;
  return '{' + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';
}
