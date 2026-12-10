/**
 * The Wall's lock: a PIN of 4 to 8 digits, kept on this device only as a salted, slow hash (PBKDF2, never the
 * digits themselves). Unlocked, it stays open until Aura goes to the background or 5 quiet minutes pass.
 * A forgotten PIN can't be recovered; the lock can be taken off after a 30-second wait, which stops a glance,
 * not a determined person with the device: it's a privacy curtain, not encryption.
 */
import { getSetting, setSetting, db } from './db';

interface Stored { salt: string; hash: string; it: number }
const ITERATIONS = 120_000;
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function derive(pin: string, salt: Uint8Array, it = ITERATIONS): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: it }, key, 256);
  return b64(new Uint8Array(bits));
}
export const validPin = (pin: string) => /^\d{4,8}$/.test(pin);

class Lock {
  /** a PIN is set on this device */
  on = $state(false);
  /** open right now (until it locks again) */
  open = $state(false);
  private until = 0;
  private stored: Stored | null = null;
  async load() { this.stored = await getSetting<Stored | null>('lock', null); this.on = !!this.stored; this.open = false; }
  async set(pin: string) {
    if (!validPin(pin)) throw new Error('Use 4 to 8 digits.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    this.stored = { salt: b64(salt), hash: await derive(pin, salt), it: ITERATIONS };
    await setSetting('lock', this.stored); this.on = true; this.unlockFor();
  }
  async check(pin: string): Promise<boolean> {
    if (!this.stored) return true;
    const ok = (await derive(pin, unb64(this.stored.salt), this.stored.it)) === this.stored.hash;
    if (ok) this.unlockFor(); return ok;
  }
  /** Take the lock off (from Settings, unlocked; or after the forgotten-PIN wait). */
  async clear() { this.stored = null; this.on = false; this.open = false; await db.settings.delete('lock'); }
  /** Is it open now? Re-locks after 5 quiet minutes. */
  isOpen() { if (!this.on) return true; if (this.open && Date.now() > this.until) this.open = false; return this.open; }
  unlockFor(ms = 5 * 60_000) { this.open = true; this.until = Date.now() + ms; }
  /** Using the Wall keeps it open. */
  touch() { if (this.open) this.until = Date.now() + 5 * 60_000; }
  relock() { this.open = false; }
}
export const lock = new Lock();
