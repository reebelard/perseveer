/**
 * Smoothness meter. Off unless the app is opened with ?perf (it then uses its own empty database,
 * so a test run never touches real data). Records the time between frames and long main-thread tasks,
 * and can run a scripted tour of every screen so devices can be compared with the same steps.
 */
export interface Result { label: string; frames: number; fps: number; p50: number; p95: number; p99: number; worst: number; dropped: number; longTasks: number; refresh: number }

export const perfMode = typeof location !== 'undefined' && (/[?&]perf\b/.test(location.search) || location.hash === '#perf');

let deltas: number[] = [], last = 0, raf = 0, label = '', longTasks = 0, refresh = 1000 / 60;
const results: Result[] = [];
let obs: PerformanceObserver | null = null;

function tick(now: number) { if (last) deltas.push(now - last); last = now; raf = requestAnimationFrame(tick); }
const q = (a: number[], p: number) => a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0;

/** The display's refresh interval, from the fastest steady frames. */
export async function calibrate(ms = 1200) {
  const d: number[] = []; let l = 0;
  await new Promise<void>((res) => { const t0 = performance.now(); const f = (n: number) => { if (l) d.push(n - l); l = n; if (n - t0 < ms) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  d.sort((a, b) => a - b); refresh = q(d, 0.1) || refresh; return refresh;
}
export function start(l: string) {
  label = l; deltas = []; last = 0; longTasks = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  try { obs?.disconnect(); obs = new PerformanceObserver((list) => (longTasks += list.getEntries().length)); obs.observe({ type: 'longtask', buffered: false }); } catch { obs = null; }
}
export function stop(): Result {
  cancelAnimationFrame(raf); obs?.disconnect();
  const s = [...deltas].sort((a, b) => a - b), sum = deltas.reduce((a, b) => a + b, 0);
  const r: Result = { label, frames: deltas.length, fps: deltas.length ? 1000 / (sum / deltas.length) : 0, p50: q(s, 0.5), p95: q(s, 0.95), p99: q(s, 0.99), worst: s[s.length - 1] ?? 0,
    dropped: deltas.filter((d) => d > refresh * 1.5).length, longTasks, refresh };
  results.push(r); return r;
}
export async function measure(l: string, ms: number, during?: () => Promise<void> | void) {
  start(l); const t0 = performance.now(); await during?.(); const rest = ms - (performance.now() - t0); if (rest > 0) await wait(rest); return stop();
}
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const allResults = () => results.slice();
export const table = () => results.map((r) => `${r.label.padEnd(26)} ${r.fps.toFixed(1).padStart(6)} fps  p50 ${r.p50.toFixed(1)}  p95 ${r.p95.toFixed(1)}  p99 ${r.p99.toFixed(1)}  worst ${r.worst.toFixed(0)} ms  dropped ${r.dropped}/${r.frames}  long ${r.longTasks}`).join('\n');
