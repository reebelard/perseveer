/** Envelope easings from the design system, as functions for Svelte transitions and JS animation. */
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) { const e = sx(t) - x; const d = dx(t); if (Math.abs(e) < 1e-5 || !d) break; t -= e / d; }
    return sy(Math.max(0, Math.min(1, t)));
  };
}
export const attack = bezier(0.2, 0.9, 0.1, 1);
export const release = bezier(0.3, 0, 0.1, 1);
export const camera = bezier(0.45, 0, 0.15, 1);
/** Reduced motion: the app setting when set ("reduce" / "full"), else the system's. */
export const reduced = () => {
  const o = typeof document !== 'undefined' ? document.documentElement.dataset.motion : undefined;
  return o === 'reduce' ? true : o === 'full' ? false : matchMedia('(prefers-reduced-motion: reduce)').matches;
};
/** Duration helper: collapses to 1 ms when the user asks for reduced motion. */
export const dur = (ms: number) => (reduced() ? 1 : ms);
