/**
 * The scripted smoothness tour (only with ?perf or #perf): the character select, then a seeded test day:
 * the world arriving, idle, ticking tasks (the reactions), the day-won celebration, scrolling, food, days, the intro,
 * the world with music and the Wall. Results land in window.__aura and on screen.
 */
import { db, setSetting } from './db';
import { dayKey, addDays } from './time';
import * as perf from './perf';
import { app } from './state.svelte';

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s);
const until = async (f: () => unknown, ms = 20000) => { const t0 = performance.now(); while (!f()) { if (performance.now() - t0 > ms) return false; await perf.wait(50); } return true; };
const key = (k: string) => dispatchEvent(new KeyboardEvent('keydown', { key: k }));
async function seed() {
  await db.delete(); await db.open();
  const today = dayKey();
  await setSetting('onboarded', true); await setSetting('identity', 'phoenix'); await setSetting('identityChosen', true);
  await setSetting('startedOn', addDays(today, -20)); await setSetting('targets', { kcal: 2600, p: 140, c: 300, f: 80 }); await setSetting('foodMust', false);
  for (let i = 1; i <= 20; i++) {
    const d = addDays(today, -i), won = i % 6 !== 0;
    await db.days.put({ date: d, wonAt: won ? Date.now() : undefined, missDecision: won ? undefined : 'kept' });
    for (let k = 0; k < 4; k++) await db.tasks.add({ date: d, title: 'Past must ' + k, kind: 'must', done: won || k < 2, order: k });
    await db.entries.add({ date: d, foodId: 'indb:1', name: 'Dal', grams: 200, kcal: 260, p: 14, c: 36, f: 6, at: Date.now() - i * 864e5 });
  }
  const musts = ['Run 5 km zone 2', 'Push day: 5 sets', 'Read 20 pages', 'Sleep by 11', 'Deep work 2 h', 'Stretch 15 min', 'Cold shower', 'Plan tomorrow'];
  for (const [i, t] of musts.entries()) await db.tasks.add({ date: today, title: t, kind: 'must', done: false, order: i });
  for (const [i, t] of ['Call home', 'Edit reel', 'Walk 8k steps', 'Journal'].entries()) await db.tasks.add({ date: today, title: t, kind: 'extra', done: false, order: 10 + i });
}

export async function run(extra: Record<string, (m: typeof perf) => Promise<void>> = {}) {
  await db.delete(); await db.open(); // a clean, empty test database
  await perf.calibrate();
  // the classic 3D characters open on the character select; the stickman has none
  if (app.look === 'classic') {
    await until(() => $('.cs canvas'));
    await perf.wait(2800); // cold open
    await perf.measure('select: idle', 3000);
    await perf.measure('select: moving', 5600, async () => { for (let i = 0; i < 4; i++) { key('ArrowRight'); await perf.wait(1300); } });
  } else await perf.wait(1500);
  await seed();
  await perf.measure('open: world arrives', 5000, () => app.load());
  await until(() => $('.band'));
  await perf.measure('day: idle world', 4000);
  await perf.measure('day: ticking tasks', 6000, async () => {
    const bands = [...document.querySelectorAll<HTMLButtonElement>('.band')].slice(0, 8);
    for (const b of bands) { b.click(); await perf.wait(650); }
  });
  // all eight musts are done: the day is won, so the celebration plays now
  await perf.measure('day won: celebration', 7500);
  await perf.measure('day: scrolling', 3000, async () => {
    const el = $('.day')!; const max = el.scrollHeight - el.clientHeight; const t0 = performance.now();
    await new Promise<void>((res) => { const f = (n: number) => { const t = (n - t0) / 2600; el.scrollTop = max * (t < 0.5 ? t * 2 : 2 - t * 2); if (t < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  });
  await perf.measure('food: open + log 3', 6000, async () => {
    [...document.querySelectorAll<HTMLButtonElement>('[role=tab]')].find((b) => b.textContent?.startsWith('Food'))?.click();
    await perf.wait(700);
    for (const q of ['2 roti', 'dal 200 g', 'paneer 100 g']) {
      const inp = $<HTMLInputElement>('input[aria-label="Log food"]'); if (!inp) break;
      inp.focus(); for (const ch of q) { inp.value += ch; inp.dispatchEvent(new Event('input', { bubbles: true })); await perf.wait(60); }
      await perf.wait(250); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await perf.wait(500);
    }
  });
  const A = (window as unknown as { __auraApp: { intro: () => void; wall: (on: boolean) => void; tab: (t: string) => void; song: (f: File) => Promise<void> } }).__auraApp;
  await perf.measure('days view: open + scroll', 4000, async () => {
    A.tab('days'); await perf.wait(1200);
    const el = $('.day')!; el.scrollTop = 0; const max = el.scrollHeight - el.clientHeight; const t0 = performance.now();
    await new Promise<void>((res) => { const f = (n: number) => { const t = (n - t0) / 2000; el.scrollTop = max * Math.min(1, t); if (t < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  });
  A.tab('day'); await perf.wait(800);
  await perf.measure('intro', 4000, () => A.intro());
  await perf.wait(800);
  // music: a generated 120 bpm loop (kick, snare, hats, bass) so every device hears the same thing
  await A.song(new File([testSong()], 'Perf loop.wav', { type: 'audio/wav' }));
  await perf.wait(1500);
  for (const b of [...document.querySelectorAll<HTMLButtonElement>('.band[aria-pressed="false"]')]) { b.click(); await perf.wait(120); }
  await perf.wait(2500);
  await perf.measure('world alive with music', 5000);
  await perf.measure('wall: import 24 + drift', 6000, async () => {
    await import('./wall/wall.svelte').then(async ({ wall }) => { await wall.add(await testPictures(24)); });
    A.wall(true);
  });
  await perf.measure('wall: idle drift', 4000);
  A.wall(false);
  for (const f of Object.values(extra)) await f(perf);
  return perf.allResults();
}

/** 20 s of 120 bpm: kick on every beat, snare on 2 and 4, eighth-note hats, a bass line. 16-bit mono WAV. */
function testSong() {
  const sr = 44100, secs = 20, n = sr * secs, d = new Float32Array(n), beat = sr / 2;
  for (let i = 0; i < n; i++) {
    const b = i % beat, t = b / sr, k = Math.floor(i / beat);
    let v = Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-t * 30)) * t) * Math.exp(-t * 9) * 0.8; // kick
    if (k % 2 === 1) v += (Math.random() * 2 - 1) * Math.exp(-t * 18) * 0.3; // snare
    const h = i % (beat / 2) / sr; v += (Math.random() * 2 - 1) * Math.exp(-h * 60) * 0.12; // hats
    v += Math.sin(2 * Math.PI * [55, 55, 65.4, 49][Math.floor(k / 4) % 4] * (i / sr)) * 0.18; // bass
    d[i] = Math.max(-1, Math.min(1, v * 0.7));
  }
  const buf = new ArrayBuffer(44 + n * 2), w = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => w.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); w.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); w.setUint32(16, 16, true); w.setUint16(20, 1, true); w.setUint16(22, 1, true);
  w.setUint32(24, sr, true); w.setUint32(28, sr * 2, true); w.setUint16(32, 2, true); w.setUint16(34, 16, true); str(36, 'data'); w.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) w.setInt16(44 + i * 2, d[i] * 32767, true);
  return buf;
}
/** Large test photos (3000 px), so import and display are tested at real-world sizes. */
async function testPictures(n: number) {
  const out: File[] = [];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('canvas'); c.width = i % 3 ? 3000 : 2000; c.height = i % 3 ? 2000 : 3000;
    const g = c.getContext('2d')!; const grd = g.createLinearGradient(0, 0, c.width, c.height);
    grd.addColorStop(0, `hsl(${(i * 37) % 360} 50% 30%)`); grd.addColorStop(1, `hsl(${(i * 37 + 80) % 360} 60% 12%)`);
    g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height); g.fillStyle = 'rgba(255,255,255,.75)'; g.font = 'bold 260px sans-serif'; g.fillText(String(i + 1), 200, 500);
    out.push(new File([await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.9))], `test-${i + 1}.jpg`, { type: 'image/jpeg' }));
  }
  return out;
}
