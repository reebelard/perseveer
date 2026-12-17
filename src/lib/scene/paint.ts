/** Painting helpers shared by every layer: seeded randomness, noise, rooftop furniture, and the glow target windows write into. */
export type C2 = CanvasRenderingContext2D;
export type V = [number, number];

export const H = 873;                       // the frame's height in units; the screen's height always maps to it
export const SUN: V = [176, 560];           // in frame units (the 393-wide composition); shifted by the view's side margin
export const LEDGE = 719, FLOOR = 734;

let seed = 1;
export const setSeed = (s: number) => { seed = s; };
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const rr = (a: number, b: number) => a + rnd() * (b - a);
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth01 = (u: number) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export function hx(h: string) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
export function rgba(h: string, a: number) { const [r, g, b] = hx(h); return `rgba(${r},${g},${b},${a})`; }
/** a canvas to paint on; inside the painting worker (no page) it is an OffscreenCanvas, used the same way */
export function canvas(w: number, h: number): [HTMLCanvasElement, C2] {
  const W = Math.max(1, Math.ceil(w)), Hh = Math.max(1, Math.ceil(h));
  if (typeof document === 'undefined') { const o = new OffscreenCanvas(W, Hh); return [o as unknown as HTMLCanvasElement, o.getContext('2d') as unknown as C2]; }
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; return [c, c.getContext('2d')!];
}

/** value noise, periodic over its own size, for painterly mottling */
function noiseTile(n: number, s0: number): HTMLCanvasElement {
  const [c, x] = canvas(n, n); const d = x.createImageData(n, n);
  const g = 16, grid: number[] = []; let s = s0; for (let i = 0; i < (g + 1) * (g + 1); i++) { s = (s * 16807) % 2147483647; grid.push(s / 2147483647); }
  const at = (i: number, j: number) => grid[(j % g) * (g + 1) + (i % g)];
  for (let y = 0; y < n; y++) for (let xx = 0; xx < n; xx++) {
    let v = 0, amp = 0.55, f = 1;
    for (let o = 0; o < 4; o++) { const u = (xx / n) * g * f, w = (y / n) * g * f, i = Math.floor(u), j = Math.floor(w), fu = u - i, fw = w - j, su = fu * fu * (3 - 2 * fu), sw = fw * fw * (3 - 2 * fw);
      v += amp * lerp(lerp(at(i, j), at(i + 1, j), su), lerp(at(i, j + 1), at(i + 1, j + 1), su), sw); amp *= 0.5; f *= 2; }
    const k = (y * n + xx) * 4, c8 = clamp(v * 255, 0, 255); d.data[k] = d.data[k + 1] = d.data[k + 2] = c8; d.data[k + 3] = 255;
  }
  x.putImageData(d, 0, 0); return c;
}
export const NOISE = typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined' ? noiseTile(256, 9) : (null as unknown as HTMLCanvasElement);   // tests run without a page

/** windows write their glow here, so it can bloom */
let LX: C2 | null = null;
export const setGlow = (c: C2 | null) => { LX = c; };
export const glowCtx = () => LX;
export function win(x: C2, wx: number, wy: number, w: number, h: number, warm: number, depth: number) {
  const col = warm > 0.9 ? '#ffe2b0' : warm > 0.15 ? '#ffb866' : '#ff9a52';
  const keep = x.fillStyle; x.fillStyle = col; x.fillRect(wx, wy, w, h); x.fillStyle = keep;
  if (LX) { LX.fillStyle = rgba(col, 0.35 + 0.35 * depth); LX.fillRect(wx - w * 0.3, wy - h * 0.2, w * 1.6, h * 1.4); }
}

/* ---------- rooftop furniture, all in one silhouette colour ---------- */
export function tank(x: C2, cx: number, base: number, r: number, stand: number) {
  if (stand > 0) { x.fillRect(cx - r * 0.95, base - stand, r * 0.16, stand); x.fillRect(cx + r * 0.8, base - stand, r * 0.16, stand); x.fillRect(cx - r, base - stand, r * 2, r * 0.18);
    x.save(); x.lineWidth = r * 0.08; x.beginPath(); x.moveTo(cx - r * 0.9, base - stand); x.lineTo(cx + r * 0.9, base); x.moveTo(cx + r * 0.9, base - stand); x.lineTo(cx - r * 0.9, base); x.stroke(); x.restore(); }
  const top = base - stand - r * 1.9; x.beginPath(); x.ellipse(cx, top, r, r * 0.22, 0, Math.PI, 0); x.lineTo(cx + r, base - stand); x.lineTo(cx - r, base - stand); x.closePath(); x.fill();
  x.fillRect(cx - r * 0.18, top - r * 0.32, r * 0.36, r * 0.3);
}
export function dish(x: C2, cx: number, cy: number, r: number, tilt: number) { x.beginPath(); x.ellipse(cx, cy, r, r * 0.42, tilt, 0, Math.PI * 2); x.fill(); x.fillRect(cx - r * 0.06, cy, r * 0.12, r * 0.9); x.save(); x.lineWidth = r * 0.07; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(tilt - 1.2) * r * 0.9, cy + Math.sin(tilt - 1.2) * r * 0.9); x.stroke(); x.restore(); }
export function palm(x: C2, px: number, py: number, h: number, lean: number) {
  const tx = px + lean * h, ty = py - h; x.save(); x.lineCap = 'round';
  for (let i = 0; i < 6; i++) { const u0 = i / 6, u1 = (i + 1) / 6, w = lerp(h * 0.05, h * 0.03, u0); x.lineWidth = w; x.beginPath();
    x.moveTo(lerp(px, tx, u0) + Math.sin(u0 * 2.4) * lean * h * 0.15, lerp(py, ty, u0)); x.lineTo(lerp(px, tx, u1) + Math.sin(u1 * 2.4) * lean * h * 0.15, lerp(py, ty, u1)); x.stroke(); }
  const n = 11; for (let i = 0; i < n; i++) {
    const a = -Math.PI * 1.05 + (i / (n - 1)) * Math.PI * 1.1 + lean * 0.4, L = h * rr(0.38, 0.55), droop = h * rr(0.12, 0.3);
    const ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.5 + droop * Math.abs(Math.cos(a));
    const cx = tx + Math.cos(a) * L * 0.5, cy = ty + Math.sin(a) * L * 0.5 - h * 0.06;
    x.lineWidth = h * 0.012; x.beginPath(); x.moveTo(tx, ty); x.quadraticCurveTo(cx, cy, ex, ey); x.stroke();
    for (let k = 2; k < 18; k++) { const u = k / 18, qx = (1 - u) * (1 - u) * tx + 2 * (1 - u) * u * cx + u * u * ex, qy = (1 - u) * (1 - u) * ty + 2 * (1 - u) * u * cy + u * u * ey, ll = h * 0.1 * Math.sin(u * Math.PI) + h * 0.02;
      x.lineWidth = h * 0.011; x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + ll * 0.3, qy + ll); x.moveTo(qx, qy); x.lineTo(qx - ll * 0.3, qy + ll * 0.9); x.stroke(); }
  }
  x.restore();
}
export function pole(x: C2, px: number, base: number, h: number) { x.fillRect(px - h * 0.012, base - h, h * 0.024, h); x.fillRect(px - h * 0.09, base - h * 0.94, h * 0.18, h * 0.014); x.fillRect(px - h * 0.07, base - h * 0.86, h * 0.14, h * 0.012); }
export function wire(x: C2, a: V, b: V, sag: number, w: number) { x.save(); x.lineWidth = w; x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag, b[0], b[1]); x.stroke(); x.restore(); }

/** a band of rooftops between x0 and x1: boxes with parapet lips, stair rooms, tanks, dishes, masts, the odd palm */
export function rooftops(x: C2, s0: number, base: number, hMin: number, hMax: number, wMin: number, wMax: number, scale: number, opts: { palms?: number; tanks?: number; wins?: number; depth: number; x0: number; x1: number }) {
  seed = s0;
  for (let bx = opts.x0; bx < opts.x1;) {
    const w = rr(wMin, wMax), h = rr(hMin, hMax) * (0.6 + 0.4 * rnd()), top = base - h;
    x.fillRect(bx, top, w, H + 40 - top); x.fillRect(bx - scale * 0.4, top - scale * 0.5, w + scale * 0.8, scale * 0.7);
    const k = rnd();
    if (k < (opts.tanks ?? 0.35)) tank(x, bx + rr(0.25, 0.75) * w, top, scale * rr(1.6, 2.4), rnd() < 0.5 ? scale * rr(2, 4) : 0);
    else if (k < 0.55) { const sw = w * rr(0.25, 0.4), sx = bx + rr(0.05, 0.6) * w; x.fillRect(sx, top - scale * 4, sw, scale * 4); x.fillRect(sx - scale * 0.3, top - scale * 4.3, sw + scale * 0.6, scale * 0.5); }
    else if (k < 0.65) dish(x, bx + w * 0.6, top - scale * 1.4, scale * 1.5, -0.5 + rnd());
    else if (k < 0.72) x.fillRect(bx + w * rr(0.2, 0.8), top - scale * 9, scale * 0.25, scale * 9);
    if (rnd() < (opts.palms ?? 0)) palm(x, bx + w * rr(0.2, 0.8), top + scale * 2, scale * rr(10, 15), rr(-0.2, 0.2));
    const wn = opts.wins ?? 0; for (let r = top + scale * 2; r < base + 30; r += scale * 2.6) for (let c = bx + scale; c < bx + w - scale * 1.5; c += scale * 2.2) if (rnd() < wn) win(x, c, r, scale * 0.9, scale * 1.2, rnd(), opts.depth);
    bx += w + (rnd() < 0.2 ? rr(0, scale * 3) : -scale * rr(0, 1.5));
  }
}

/** a closed (or open) smooth curve through points */
export function smooth(x: C2, pts: V[], close = true) {
  const n = pts.length, P = (i: number) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  x.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) { const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    x.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]); }
  if (close) x.closePath();
}

/**
 * A soft blur without the canvas blur filter (very slow, worst on phones): shrink the picture, then draw it back up with
 * smoothing. Looks the same for glows, haze and soft edges at a small fraction of the cost. r is the blur radius in px.
 */
export function softBlur(src: HTMLCanvasElement, r: number): HTMLCanvasElement {
  if (r < 1) return src;
  const k = Math.min(16, r / 1.1), w = Math.max(1, Math.round(src.width / k)), h = Math.max(1, Math.round(src.height / k));
  const [a, ax] = canvas(w, h); ax.imageSmoothingEnabled = true; ax.imageSmoothingQuality = 'high'; ax.drawImage(src, 0, 0, w, h);
  const [o, ox] = canvas(src.width, src.height); ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high'; ox.drawImage(a, 0, 0, src.width, src.height);
  return o;
}
