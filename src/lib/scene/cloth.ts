/**
 * Cloth: single chains (headband tails, scarves) and hanging sheets (coats, capes, cloaks), in his body units. The frame
 * moves with him, so his speed is a headwind and his acceleration a push. Cheap enough for the phone: a coat is under 60
 * points.
 */
import { type V, clamp, lerp } from './paint';
import { G } from './physics';

export interface Pt { x: number; y: number; px: number; py: number }
export const mkChain = (n: number, seg: number) => ({ seg, t: 0, p: Array.from({ length: n }, (_, i): Pt => ({ x: -i * seg, y: i * 0.5, px: -i * seg, py: i * 0.5 })) });
export type Chain = ReturnType<typeof mkChain>;
/**
 * The headband tails: each point feels gravity, quadratic drag against the air moving past (breeze minus his speed), his
 * acceleration (the cloth's frame is his body), and a flutter across the flow that quickens with air speed. They rest
 * on his head and back, never pass through them.
 */
export function stepChain(ch: Chain, pin: V, h: number, air: V, accel: number, cols: [V, number][], caps: [V, V, number][]) {
  const p = ch.p, CD = 0.047; ch.t += h; p[0].x = p[0].px = pin[0]; p[0].y = p[0].py = pin[1];
  for (let i = 1; i < p.length; i++) { const q = p[i], vx = (q.x - q.px) / h, vy = (q.y - q.py) / h, rx = air[0] - vx, ry = air[1] - vy, m = Math.hypot(rx, ry);
    const fl = 0.3 * CD * m * m * Math.sin(ch.t * 2 * Math.PI * (1.5 + m / 45) - i * 0.9) * (i / p.length);
    const ax = CD * rx * m - accel - (ry / (m || 1)) * fl, ay = G + CD * ry * m + (rx / (m || 1)) * fl;
    q.px = q.x; q.py = q.y; q.x += vx * h * 0.996 + ax * h * h; q.y += vy * h * 0.996 + ay * h * h; }
  for (let k = 0; k < 6; k++) {
    for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4, f = (d - ch.seg) / d; if (i === 1) { b.x -= dx * f; b.y -= dy * f; } else { a.x += dx * f * 0.5; a.y += dy * f * 0.5; b.x -= dx * f * 0.5; b.y -= dy * f * 0.5; } }
    for (let i = 2; i < p.length; i++) { const q = p[i];
      for (const [c, r] of cols) { const dx = q.x - c[0], dy = q.y - c[1], d = Math.hypot(dx, dy); if (d < r && d > 1e-4) { q.x = c[0] + dx / d * r; q.y = c[1] + dy / d * r; } }
      for (const [a, b, r] of caps) { const ex = b[0] - a[0], ey = b[1] - a[1], u = clamp(((q.x - a[0]) * ex + (q.y - a[1]) * ey) / (ex * ex + ey * ey), 0, 1), cx = a[0] + ex * u, cy = a[1] + ey * u, dx = q.x - cx, dy = q.y - cy, d = Math.hypot(dx, dy); if (d < r && d > 1e-4) { q.x = cx + dx / d * r; q.y = cy + dy / d * r; } } }
  }
}
export function strip(x: CanvasRenderingContext2D, p: Pt[], w0: number, w1: number) {
  const L: V[] = [], R: V[] = [], n = p.length;
  for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, w = lerp(w0, w1, i / (n - 1)) / 2, tw = 0.55 + 0.45 * Math.abs(Math.cos(i * 0.7 + 0.4));
    L.push([p[i].x - (dy / d) * w * tw, p[i].y + (dx / d) * w * tw]); R.push([p[i].x + (dy / d) * w * tw, p[i].y - (dx / d) * w * tw]); }
  const pts = [...L, ...R.reverse()]; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length; i++) { const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
    x.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]); }
  x.closePath(); x.fill();
}

/** how a sheet behaves: cd air drag, fl flutter, g share of gravity, floor the ground's height (0) or null */
export interface ClothFeel { cd: number; fl: number; g: number; floor: number | null; /** how hard it keeps its breadth across the wind (0 none) */ spread?: number }
/**
 * A sheet hung from a row of pins: nc columns, nr rows, each column with its own length. Columns keep a loose distance
 * from each other, so it folds and spreads but never collapses to a line.
 */
export class Cloth {
  p: Pt[] = []; private seg: number[]; private dl: number[]; private t = 0; private ready = false; private last: V = [0, 0];
  constructor(readonly nc: number, readonly nr: number, lens: number[], readonly w0: number, readonly w1: number) { this.seg = lens.map((l) => l / (nr - 1)); this.dl = lens.map((l, i) => (i ? l - lens[i - 1] : 0)); }
  at(c: number, r: number): Pt { return this.p[c * this.nr + r]; }
  col(c: number): V[] { const o: V[] = []; for (let r = 0; r < this.nr; r++) { const q = this.at(c, r); o.push([q.x, q.y]); } return o; }
  hem(): V[] { const o: V[] = []; for (let c = 0; c < this.nc; c++) { const q = this.at(c, this.nr - 1); o.push([q.x, q.y]); } return o; }
  private reset(pins: V[]) { this.p = []; for (let c = 0; c < this.nc; c++) for (let r = 0; r < this.nr; r++) { const x = pins[c][0] - r * this.seg[c] * 0.2 + (c - (this.nc - 1) / 2) * (this.w1 - this.w0) * (r / (this.nr - 1)) * 0.6, y = pins[c][1] + r * this.seg[c] * 0.96; this.p.push({ x, y, px: x, py: y }); } this.ready = true; }
  step(dt: number, pins: V[], air: V, accel: number, f: ClothFeel) {
    if (!this.ready || Math.hypot(pins[0][0] - this.last[0], pins[0][1] - this.last[1]) > 45) this.reset(pins);
    this.last = pins[0]; if (dt <= 0) return;
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, { nc, nr } = this;
    for (let k = 0; k < n; k++) { this.t += h;
      for (let c = 0; c < nc; c++) { const q0 = this.at(c, 0); q0.x = q0.px = pins[c][0]; q0.y = q0.py = pins[c][1];
        for (let r = 1; r < nr; r++) { const q = this.at(c, r), vx = (q.x - q.px) / h, vy = (q.y - q.py) / h, rx = air[0] - vx, ry = air[1] - vy, m = Math.hypot(rx, ry) || 1;
          const fl = f.fl * f.cd * m * m * Math.sin(this.t * 2 * Math.PI * (0.7 + m / 95) - r * 0.85 + c * 0.7) * (r / nr);
          const ax = f.cd * rx * m - accel * 0.7 - (ry / m) * fl, ay = G * f.g + f.cd * ry * m + (rx / m) * fl;
          q.px = q.x; q.py = q.y; q.x += clamp(vx, -900, 900) * h * 0.985 + ax * h * h; q.y += clamp(vy, -900, 900) * h * 0.985 + ay * h * h; } }
      for (let it = 0; it < 5; it++) {
        for (let c = 0; c < nc; c++) for (let r = 1; r < nr; r++) { const a = this.at(c, r - 1), b = this.at(c, r), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4, u = (d - this.seg[c]) / d;
          if (r === 1) { b.x -= dx * u; b.y -= dy * u; } else { a.x += dx * u * 0.5; a.y += dy * u * 0.5; b.x -= dx * u * 0.5; b.y -= dy * u * 0.5; } }
        for (let r = 1; r < nr; r++) { const v = r / (nr - 1), w0 = lerp(this.w0, this.w1, v); for (let c = 1; c < nc; c++) { const w = Math.hypot(w0, this.dl[c] * v), a = this.at(c - 1, r), b = this.at(c, r), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4, want = clamp(d, w * 0.84, w * 1.12), u = ((d - want) / d) * 0.5; a.x += dx * u; a.y += dy * u; b.x -= dx * u; b.y -= dy * u;
          // keep some breadth across the flow, so a coat streaming behind him still reads as a sheet, not a rope
          if (f.spread) { const q = this.at(c - 1, r - 1), fx = a.x - q.x, fy = a.y - q.y, fl = Math.hypot(fx, fy) || 1, nx = fy / fl, ny = -fx / fl, sp = (b.x - a.x) * nx + (b.y - a.y) * ny, need = w0 * 0.55 - sp; if (need > 0) { const k = need * f.spread; a.x -= nx * k; a.y -= ny * k; b.x += nx * k; b.y += ny * k; } } } }
        if (f.floor != null) for (const q of this.p) if (q.y > f.floor) { q.y = f.floor; q.px += (q.x - q.px) * 0.4; } } }
  }
}
