import { describe, it, expect } from 'vitest';
import { normalise, strongEnough, makePassphrase, master, keysFrom, idOf, seal, open, stable, ROUNDS } from './crypto';
import { merge } from './merge';
import { sharedSetting } from './records';

describe('sync keys', () => {
  it('the same passphrase gives the same keys, however it is typed', async () => {
    expect(normalise('  K7QP-2M9X  ab_cd ')).toBe('k7qp 2m9x ab cd');
    const a = await keysFrom(await master('Correct Horse Battery Staple')), b = await keysFrom(await master('correct-horse  battery_staple'));
    expect(a.vault).toBe(b.vault); expect(a.token).toBe(b.token);
    expect(await idOf(a, 'task:x')).toBe(await idOf(b, 'task:x'));
    const c = await keysFrom(await master('correct horse battery stapler'));
    expect(c.vault).not.toBe(a.vault); expect(c.token).not.toBe(a.token);
    expect(a.vault).toMatch(/^[0-9a-f]{32}$/); expect(a.token.length).toBe(43);
    expect(ROUNDS).toBeGreaterThanOrEqual(600_000);
  }, 30_000);
  it('made passphrases are 100 bits in five groups and pass the length rule', () => {
    const p = makePassphrase();
    expect(p).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){4}$/);
    expect(strongEnough(p)).toBe(true); expect(strongEnough('short pass')).toBe(false);
    expect(makePassphrase()).not.toBe(p);
  });
  it('a sealed record opens only with the same key and the same binding', async () => {
    const k = await keysFrom(new Uint8Array(32).fill(7)), other = await keysFrom(new Uint8Array(32).fill(8));
    const box = await seal(k, 'r:abc', new TextEncoder().encode('hello'));
    expect(new TextDecoder().decode(await open(k, 'r:abc', box))).toBe('hello');
    await expect(open(k, 'r:abd', box)).rejects.toBeTruthy(); // moved to another record: refused
    await expect(open(other, 'r:abc', box)).rejects.toBeTruthy();
    box[20] ^= 1; await expect(open(k, 'r:abc', box)).rejects.toBeTruthy(); // tampered: refused
  });
  it('stable JSON ignores key order and undefined', () => {
    expect(stable({ b: 1, a: [1, { y: 2, x: undefined, w: null }] })).toBe(stable({ a: [1, { w: null, y: 2 }], b: 1 }));
  });
});

describe('sync merge', () => {
  it('a tick on either device stands, with the first tick time', () => {
    const m = merge('task:1', { t: 'task', v: { title: 'Run', done: false, order: 1 } }, { t: 'task', v: { title: 'Run', done: true, doneAt: 50, order: 1 } });
    expect(m.v.done).toBe(true); expect(m.v.doneAt).toBe(50);
    const n = merge('task:1', { t: 'task', v: { done: true, doneAt: 80 } }, { t: 'task', v: { done: true, doneAt: 50 } });
    expect(n.v.doneAt).toBe(50);
  });
  it('days keep the first seal, reveal and win from either side', () => {
    const m = merge('day:2026-12-09', { t: 'day', v: { sealedAt: 10, wonAt: 300 } }, { t: 'day', v: { sealedAt: 20, revealedAt: 30, wonAt: 200 } });
    expect(m.v).toEqual({ sealedAt: 10, revealedAt: 30, wonAt: 200 });
  });
  it('settings: the earlier start, flags that stay set, joined lists, else this device', () => {
    const s = (k: string, a: unknown, b: unknown) => merge('set:' + k, { t: 'set', v: { v: a } }, { t: 'set', v: { v: b } }).v.v;
    expect(s('startedOn', '2026-12-01', '2026-11-20')).toBe('2026-11-20');
    expect(s('onboarded', false, true)).toBe(true);
    expect(s('savedMeals', [{ id: 'a' }], [{ id: 'b' }, { id: 'a', x: 1 }])).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(s('foodLearn', { rice: 1 }, { dal: 2, rice: 9 })).toEqual({ dal: 2, rice: 1 });
    expect(s('name', 'Vedanth', 'V')).toBe('Vedanth');
  });
  it('the newer still of a day is kept', () => {
    const a = { t: 'frame' as const, v: { at: 5 } }, b = { t: 'frame' as const, v: { at: 9 } };
    expect(merge('frame:d', a, b)).toBe(b); expect(merge('frame:d', b, a)).toBe(b);
  });
  it('device settings never sync', () => {
    for (const k of ['claudeKey', 'quality', 'pixels', 'motionBlur', 'uiVolume', 'muted', 'soundTheme', 'focus', 'remind:evening:2026-12-09', 'backupOn']) expect(sharedSetting(k), k).toBe(false);
    for (const k of ['name', 'targets', 'identity', 'cine:2026-12-09', 'song:2026-12-09', 'savedMeals', 'startedOn']) expect(sharedSetting(k), k).toBe(true);
  });
});
