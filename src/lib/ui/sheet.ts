/**
 * The day sheet's motion on a phone: direct manipulation with three stops.
 *
 * The sheet is one fixed-height layer moved with a GPU transform (never its height, which re-lays out the list on every
 * frame). A drag anywhere on it moves it 1:1 with the finger, rubber-banding past the first and last stop. On release
 * the finger's speed is carried into a spring (slightly underdamped) that settles on the stop the flick was heading
 * for. Once fully open the list scrolls; pulling down from the top of the list takes the sheet down again.
 */
export type Snap = 'peek' | 'day' | 'full';
export interface SheetParams { snap: Snap; enabled: boolean; onsnap: (s: Snap) => void; reduce?: boolean }

const PEEK = 206;   // the handle, the tabs and the big number stay in view (the icon row sits under them)

export function sheet(node: HTMLElement, params: SheetParams) {
  let p = params, x = 0, v = 0, target = 0, raf = 0, maxH = window.innerHeight;
  const stops = () => { maxH = Math.max(maxH, window.innerHeight); const full = 0, top = maxH * 0.12; return { full, day: maxH * 0.64 - top, peek: maxH - top - PEEK } as Record<Snap, number>; };
  const apply = () => { node.style.transform = p.enabled ? `translate3d(0, ${x.toFixed(1)}px, 0)` : ''; };
  const scrollable = (on: boolean) => { node.style.overflowY = on ? 'auto' : 'hidden'; if (!on) node.scrollTop = 0; };
  function settle(to: Snap, v0 = 0) {
    cancelAnimationFrame(raf); target = stops()[to]; v = v0; scrollable(to === 'full');
    if (p.reduce) { x = target; v = 0; apply(); return; }
    let last = performance.now();
    const k = 420, c = 2 * Math.sqrt(k) * 0.8;
    const tick = (now: number) => { const dt = Math.min(1 / 30, (now - last) / 1000); last = now;
      for (let i = 0; i < 4; i++) { const a = -k * (x - target) - c * v; v += a * dt / 4; x += v * dt / 4; }
      apply(); if (Math.abs(x - target) > 0.4 || Math.abs(v) > 6) raf = requestAnimationFrame(tick); else { x = target; v = 0; apply(); } };
    raf = requestAnimationFrame(tick);
  }
  // the finger
  let y0 = 0, x0 = 0, off0 = 0, mode: 'none' | 'sheet' | 'scroll' | 'x' = 'none', samples: [number, number][] = [];
  const rubber = (o: number) => { const s = stops(); if (o < s.full) return s.full - Math.sqrt(s.full - o) * 4; if (o > s.peek) return s.peek + Math.sqrt(o - s.peek) * 4; return o; };
  function start(e: TouchEvent) {
    if (!p.enabled || e.touches.length !== 1) { mode = 'none'; return; }
    const t = e.touches[0], el = e.target as HTMLElement;
    if (el.closest('input, textarea, select, [type=range]')) { mode = 'none'; return; }
    cancelAnimationFrame(raf); y0 = t.clientY; x0 = t.clientX; off0 = x; mode = 'none'; samples = [[performance.now(), t.clientY]];
  }
  function move(e: TouchEvent) {
    if (!p.enabled || e.touches.length !== 1) return; const t = e.touches[0], dy = t.clientY - y0, dx = t.clientX - x0;
    if (mode === 'none') {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      if (Math.abs(dx) > Math.abs(dy)) mode = 'x';
      else if (p.snap !== 'full' || x > 0.5) mode = 'sheet';
      else mode = dy > 0 && node.scrollTop <= 0 ? 'sheet' : 'scroll';
      if (mode === 'sheet') { y0 = t.clientY; off0 = x; scrollable(false); }
    }
    if (mode !== 'sheet') return;
    e.preventDefault(); x = rubber(off0 + (t.clientY - y0)); apply();
    samples.push([performance.now(), t.clientY]); if (samples.length > 6) samples.shift();
  }
  function end() {
    if (mode !== 'sheet') { mode = 'none'; return; } mode = 'none';
    const [a, b] = [samples[0], samples[samples.length - 1]], vel = b && a && b[0] > a[0] ? ((b[1] - a[1]) / (b[0] - a[0])) * 1000 : 0;
    const s = stops(), aim = x + vel * 0.22, order: Snap[] = ['full', 'day', 'peek'];
    const to = order.reduce((best, k) => (Math.abs(s[k] - aim) < Math.abs(s[best] - aim) ? k : best), 'day' as Snap);
    settle(to, vel); if (to !== p.snap) p.onsnap(to);
  }
  node.addEventListener('touchstart', start, { passive: true });
  node.addEventListener('touchmove', move, { passive: false });
  node.addEventListener('touchend', end); node.addEventListener('touchcancel', end);
  const onResize = () => { if (p.enabled) { x = stops()[p.snap]; apply(); } };
  addEventListener('resize', onResize);
  x = stops()[p.snap]; apply(); scrollable(!p.enabled || p.snap === 'full');
  return {
    update(n: SheetParams) { const was = p; p = n; if (!n.enabled) { cancelAnimationFrame(raf); apply(); scrollable(true); return; } if (!was.enabled) { x = stops()[n.snap]; apply(); } if (n.snap !== was.snap && mode === 'none') settle(n.snap); },
    destroy() { cancelAnimationFrame(raf); removeEventListener('resize', onResize); node.removeEventListener('touchstart', start); node.removeEventListener('touchmove', move); node.removeEventListener('touchend', end); node.removeEventListener('touchcancel', end); }
  };
}
