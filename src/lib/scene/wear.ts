/**
 * What he wears, with a shape of its own. Every coat, scarf, hood and wrap gets real cloth and light; ten special items
 * get their own cut and effect. Drawn in three places: on his own canvas in his depth order (side and front, through the
 * Dresser hooks in hero.ts), as light on him (`cast`), and as light around him (`fxBack` behind him, `fxFront` over him).
 * All in his body units (84 to a metre), feet at 0,0. Reduced motion: shapes and light stay, movement stops.
 */
import { type C2, type V, canvas, clamp, lerp, smooth, smooth01 } from './paint';
import { noise } from './physics';
import { limb, headCenter, type Dresser, type FrontRig, type Layer, type Rig } from './hero';
import { Cloth, mkChain, stepChain, type Chain, type ClothFeel } from './cloth';

type RGB = [number, number, number];
const rgb = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mixc = (a: RGB, b: RGB, u: number): RGB => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const INK: RGB = [14, 8, 12], TAU = Math.PI * 2, D = Math.PI / 180;
const mid = (a: V, b: V, u = 0.5): V => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
/** the same small irregular numbers every frame, for tears, tufts and brush marks */
const IR = Array.from({ length: 64 }, (_, i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5; return s - Math.floor(s); });
const ir = (i: number) => IR[((i % 64) + 64) % 64];

export interface WearEnv { t: number; dt: number; side: number; v: number; a: number; still: number; beat: number; punch: number; bass: number; mid: number; level: number; reduced: boolean; light: string; air: V }
export type Worn = Partial<Record<'band' | 'hood' | 'scarf' | 'coat' | 'wraps', { id: string; color: string } | undefined>>;

type Hem = 'clean' | 'torn' | 'swallow' | 'light' | 'ink';
interface CoatStyle { grad: [string, string, string]; lining: string; len: number; hem: Hem; collar: 'low' | 'high' | 'stand' | 'drape'; feel: ClothFeel; trim?: string; cape?: string; cloak?: boolean; glow?: string }
const FEEL: ClothFeel = { cd: 0.008, fl: 0.5, g: 1, floor: -1, spread: 0.12 };
const COATS: Record<string, CoatStyle> = {
  'coat-plain': { grad: ['#4a433c', '#3d3731', '#312c28'], lining: '#221d1b', len: 46, hem: 'clean', collar: 'low', feel: FEEL },
  'coat-night': { grad: ['#2f4474', '#273a66', '#1c2a4e'], lining: '#131b33', len: 60, hem: 'clean', collar: 'high', feel: { ...FEEL, cd: 0.0115, fl: 0.7 } },
  'coat-storm': { grad: ['#453274', '#38285f', '#241a40'], lining: '#140e24', len: 68, hem: 'torn', collar: 'high', cape: '#523c88', feel: { ...FEEL, cd: 0.0125, fl: 1 }, glow: '#c8b4ff' },
  'coat-gold': { grad: ['#4a1c26', '#3d1620', '#2c1018'], lining: '#8a5f22', len: 64, hem: 'swallow', collar: 'stand', trim: '#ffcf6e', feel: { ...FEEL, cd: 0.0085, fl: 0.6, spread: 0 }, glow: '#ffcf6e' },
  'coat-lastlight': { grad: ['#4a2f5c', '#d9743f', '#fff0c4'], lining: '#ffb35c', len: 78, hem: 'light', collar: 'drape', feel: { cd: 0.0125, fl: 0.9, g: 0.82, floor: -1, spread: 0.1 }, glow: '#ffd58a' },
  'aura-inkborn': { grad: ['#0b0709', '#0b0709', '#0b0709'], lining: '#0b0709', len: 122, hem: 'ink', collar: 'high', cloak: true, feel: { cd: 0.013, fl: 1, g: 0.8, floor: -0.5 }, glow: '#f6efdf' },
  'aura-duskbearer': { grad: ['#3a1a2c', '#c04a2c', '#ffc062'], lining: '#ff9a4a', len: 78, hem: 'light', collar: 'drape', feel: { cd: 0.0125, fl: 0.9, g: 0.82, floor: -1, spread: 0.1 }, glow: '#ff9a4a' },
  'aura-voidwalker': { grad: ['#d9d2c4', '#8f7fb8', '#2a1c48'], lining: '#1a1230', len: 122, hem: 'ink', collar: 'high', cloak: true, feel: { cd: 0.013, fl: 1, g: 0.8, floor: -0.5 }, glow: '#b9a2ff' }
};
/** six marks of our own, as strokes in a -1..1 box */
const GLYPH: V[][][] = [
  [[[0, -1], [0, 1]], [[0, -0.35], [0.75, -1]], [[0, 0.2], [-0.75, -0.45]]], [[[-0.6, -1], [0.6, 0], [-0.6, 1]], [[-0.6, 0], [0, 0]]],
  [[[-0.7, 0.9], [0, -1], [0.7, 0.9]], [[0, -0.1], [0, 1]]], [[[0, -1], [0.7, -0.3], [0, 0.4], [-0.7, -0.3], [0, -1]], [[0, 0.4], [0, 1]]],
  [[[-0.6, -1], [-0.6, 1]], [[0.6, -1], [0.6, 1]], [[-0.6, 0.35], [0.6, -0.35]]], [[[-0.7, -0.6], [0.7, -0.6]], [[0, -1], [0, 0.4]], [[-0.7, 1], [0, 0.4], [0.7, 1]]]
];
function glyph(x: C2, i: number, cx: number, cy: number, s: number, sx = 1) { x.beginPath(); for (const st of GLYPH[((i % 6) + 6) % 6]) st.forEach((q, k) => (k ? x.lineTo(cx + q[0] * s * sx, cy + q[1] * s) : x.moveTo(cx + q[0] * s * sx, cy + q[1] * s))); x.stroke(); }
/** a smooth line through points, going on from where the path is */
function curve(x: C2, p: V[], move = false) {
  if (move) x.moveTo(p[0][0], p[0][1]); else x.lineTo(p[0][0], p[0][1]);
  for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; x.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); }
}
/** a tapering ribbon along points */
function ribbon(x: C2, p: V[], w: (u: number) => number) {
  const L: V[] = [], R: V[] = [], n = p.length;
  for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, k = w(i / (n - 1)) / 2; L.push([p[i][0] - (dy / d) * k, p[i][1] + (dx / d) * k]); R.unshift([p[i][0] + (dy / d) * k, p[i][1] - (dx / d) * k]); }
  x.beginPath(); curve(x, L, true); curve(x, R); x.closePath(); x.fill();
}
/** a soft round puff of colour, painted once */
function soft(c: RGB): HTMLCanvasElement { const [o, x] = canvas(48, 48), g = x.createRadialGradient(24, 24, 0, 24, 24, 24); g.addColorStop(0, css(c, 1)); g.addColorStop(0.5, css(c, 0.55)); g.addColorStop(1, css(c, 0)); x.fillStyle = g; x.fillRect(0, 0, 48, 48); return o; }
interface Bit { x: number; y: number; vx: number; vy: number; age: number; life: number; r: number; c: RGB; up: number; ink?: boolean }

export class Wear implements Dresser {
  worn: Worn = {}; env: WearEnv = { t: 0, dt: 0, side: 1, v: 0, a: 0, still: 1, beat: 0, punch: 0, bass: 0, mid: 0, level: 0, reduced: false, light: '#ffd3a0', air: [-100, -10] };
  private near: Cloth | null = null; private far: Cloth | null = null; private cape: Cloth | null = null; private tail: Chain[] = []; private wrapTail: Chain | null = null;
  private key = ''; private st: CoatStyle | null = null; private light: RGB = [255, 211, 160];
  private puffInk?: HTMLCanvasElement; private puffVoid?: HTMLCanvasElement;
  private bits: Bit[] = []; private since = 0; private stillW = 0; private bolt = 0; private boltAge = 9; private boltSeed = 1; private flare = 0; private moonX = 0;
  /** where things are this frame, for the light drawn around him */
  private pts: { head: V; C: V; S: V; P: V; arms: [V, V][]; tail: V[][]; hem: V[]; front: boolean; s: number } = { head: [0, -150], C: [0, -120], S: [0, -125], P: [0, -85], arms: [], tail: [], hem: [], front: false, s: 1 };

  has(slot: keyof Worn) { return !!this.worn[slot]; }
  is(slot: keyof Worn, id: string) { return this.worn[slot]?.id === id; }
  get any() { return !!(this.worn.band || this.worn.hood || this.worn.scarf || this.worn.coat || this.worn.wraps); }
  /** he has light in his eyes all the time (the AURA cloak) */
  get eyes(): string | null { return this.is('coat', 'aura-inkborn') ? '246,239,223' : this.is('coat', 'aura-voidwalker') ? '200,180,255' : null; }
  /** the rim of light on his edges, when an item changes it */
  get rim(): string | null { return this.is('coat', 'aura-inkborn') ? '#fff8ea' : this.is('coat', 'aura-voidwalker') ? '#d8c8ff' : null; }
  get tailColour(): string | null { return this.is('band', 'band-halo') ? '#ffe9b8' : null; }
  /** does his hair or headband tail need to be hidden (a hood is up)? */
  get hooded() { return !!this.worn.hood; }

  set(w: Worn) {
    const key = Object.entries(w).map(([k, v]) => k + (v?.id ?? '')).join('|'); this.worn = w; if (key === this.key) return; this.key = key; this.since = 0; this.bits = [];
    const c = w.coat; this.st = c ? COATS[c.id] ?? { ...COATS['coat-plain'], grad: [c.color, c.color, c.color] } : null; this.near = this.far = this.cape = null;
    const st = this.st;
    if (st?.cloak) this.near = new Cloth(7, 11, [1, 1.07, 1.1, 1.08, 1.02, 0.95, 0.88].map((v) => v * st.len), 4.2, 11.5);
    else if (st) { const sw = st.hem === 'swallow', l = st.len; this.near = new Cloth(5, 8, sw ? [l, l * 0.97, l * 0.7, l * 0.36, l * 0.2] : [l * 1.04, l * 1.02, l, l * 0.98, l * 0.95], 5.4, sw ? 4.6 : 8.4); this.far = new Cloth(3, 8, sw ? [l * 0.96, l * 0.74, l * 0.34] : [l, l * 0.98, l * 0.95], 8.6, sw ? 6 : 13); }
    if (st?.cape) this.cape = new Cloth(5, 5, [25, 27, 27, 24, 20], 6, 8.6);
    const s = w.scarf?.id; this.tail = !s ? [] : s === 'scarf-bloodmoon' ? [mkChain(15, 4.5), mkChain(13, 4.4)] : s === 'scarf-ember' ? [mkChain(13, 4.1)] : s === 'scarf-dawn' ? [mkChain(13, 4)] : [mkChain(9, 3.6)];
    this.wrapTail = w.wraps && (w.wraps.id === 'wraps-rune' || w.wraps.id === 'wraps-sigil') ? mkChain(7, 2.7) : null;
  }

  /** once a frame, before he's drawn: time, the music's envelopes, sparks */
  step(env: WearEnv) {
    const e = (this.env = env), dt = env.dt; this.light = rgb(env.light); this.since += dt;
    this.stillW += ((env.still ? 1 : 0) - this.stillW) * (1 - Math.exp(-dt / (env.still ? 0.7 : 0.18)));
    this.flare += (Math.min(1, 0.12 + 0.75 * e.beat + 0.35 * e.punch + 0.35 * Math.min(1, e.v)) - this.flare) * (1 - Math.exp(-dt / 0.09));
    this.moonX += (-e.v * 26 - this.moonX) * (1 - Math.exp(-dt / 0.9));
    if (this.is('coat', 'coat-storm') && !env.reduced) {   // lightning in the hem: on a hard beat, or now and then in the quiet; it swells and dies, never a strobe
      this.boltAge += dt; if (this.boltAge > 1.1 && (e.beat > 0.55 || (e.level < 0.05 && Math.random() < dt * 0.4))) { this.boltAge = 0; this.boltSeed = 1 + ((Math.random() * 900) | 0); }
      const want = this.boltAge < 0.16 ? 1 : 0; this.bolt += (want - this.bolt) * (1 - Math.exp(-dt / (want ? 0.05 : 0.28)));
    }
    for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i]; b.age += dt; if (b.age > b.life) { this.bits.splice(i, 1); continue; } const k = Math.exp(-dt * 1.6); b.vx = b.vx * k + noise(b.age * 1.7 + b.life * 40, 3) * 60 * dt - e.v * 40 * dt; b.vy = b.vy * k - b.up * dt; b.x += (b.vx - e.v * 130) * dt; b.y = Math.min(-0.5, b.y + b.vy * dt); }
  }
  private spark(at: V, rate: number, c: RGB, o: { r?: number; up?: number; life?: number; spread?: number; ink?: boolean } = {}) {
    if (this.env.reduced || this.bits.length > 90) return; let n = rate * this.env.dt; const sp = o.spread ?? 4;
    while (n > Math.random()) { n -= 1; this.bits.push({ x: at[0] + (Math.random() - 0.5) * sp, y: at[1] + (Math.random() - 0.5) * sp, vx: this.env.air[0] * 0.25 + (Math.random() - 0.5) * 26, vy: -8 - Math.random() * 22, age: 0, life: (o.life ?? 1) * (0.6 + Math.random() * 0.8), r: (o.r ?? 0.9) * (0.6 + Math.random() * 0.8), c, up: o.up ?? 34, ink: o.ink }); }
  }

  /* ---------- light and shade on cloth ---------- */
  /** a colour lit from the light's side: brighter toward it, sinking into the dark away from it */
  private lit(x: C2, x0: number, x1: number, c: RGB, k = 1) { const s = this.env.side > 0, g = x.createLinearGradient(s ? x1 : x0, 0, s ? x0 : x1, 0); g.addColorStop(0, css(mixc(c, this.light, 0.26 * k))); g.addColorStop(0.26, css(mixc(c, INK, 0.06 * k))); g.addColorStop(0.6, css(mixc(c, INK, 0.36 * k))); g.addColorStop(1, css(mixc(c, INK, 0.66 * k))); return g; }
  /** the same, laid over a shape that already has its colours (clips to the current path) */
  private form(x: C2, x0: number, x1: number, k = 1) { const s = this.env.side > 0; x.save(); x.clip(); const g = x.createLinearGradient(s ? x1 : x0, 0, s ? x0 : x1, 0); g.addColorStop(0, css(this.light, 0.22 * k)); g.addColorStop(0.28, css(this.light, 0)); g.addColorStop(0.4, css(INK, 0.06 * k)); g.addColorStop(1, css(INK, 0.62 * k)); x.fillStyle = g; x.fillRect(Math.min(x0, x1) - 60, -260, Math.abs(x1 - x0) + 120, 300); x.restore(); }

  /* ---------- the coat, from the side ---------- */
  private hemLine(h: V[], up: V[], kind: Hem): V[] {
    if (kind === 'clean' || kind === 'light' || kind === 'swallow') return h;
    const o: V[] = [], n = kind === 'ink' ? 5 : 4, amp = kind === 'ink' ? 20 : 9; let q = 0;
    for (let i = 0; i < h.length - 1; i++) for (let k = 0; k < n; k++) { const u = k / n, a = mid(h[i], h[i + 1], u), b = mid(up[i], up[i + 1], u), dx = a[0] - b[0], dy = a[1] - b[1], d = Math.hypot(dx, dy) || 1, l = (q % 2 ? -0.55 : 0.45) * amp * (0.35 + ir(q * 3 + 1)); q++; o.push([a[0] + (dx / d) * l, Math.min(0, a[1] + (dy / d) * l)]); }
    o.push(h[h.length - 1]); return o;
  }
  private panel(x: C2, c: Cloth, st: CoatStyle, dark: number, trim: boolean) {
    const first = c.col(0), last = c.col(c.nc - 1).reverse(), h = c.hem(), up: V[] = []; for (let i = 0; i < c.nc; i++) { const q = c.at(i, c.nr - 3); up.push([q.x, q.y]); }
    const hem = this.hemLine(h, up, st.hem), top = mid(first[0], last[last.length - 1]), end = mid(h[0], h[h.length - 1]), G3 = st.grad.map(rgb) as [RGB, RGB, RGB], k = (q: RGB) => mixc(q, INK, dark);
    x.beginPath(); curve(x, first, true); if (st.hem === 'torn' || st.hem === 'ink') for (const q of hem) x.lineTo(q[0], q[1]); else curve(x, hem); curve(x, last); x.closePath();
    const g = x.createLinearGradient(top[0], top[1], end[0], end[1]), fade = st.hem === 'light'; g.addColorStop(0, css(k(G3[0]))); g.addColorStop(0.5, css(k(G3[1]))); if (fade) { g.addColorStop(0.8, css(k(G3[2]), 0.92)); g.addColorStop(1.0, css(k(G3[2]), 0.1)); } else g.addColorStop(1, css(k(G3[2]))); x.fillStyle = g; x.fill();
    let x0 = 1e9, x1 = -1e9; for (const q of c.p) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); }
    if (!fade) this.form(x, x0, x1, 0.8);
    // folds: a dark valley and a lit ridge down each inner column
    x.lineCap = 'round'; for (let i = 1; i < c.nc - 1; i++) { const f = c.col(i).slice(1); x.beginPath(); curve(x, f, true); x.strokeStyle = fade ? 'rgba(90,30,40,0.22)' : css(INK, 0.42); x.lineWidth = fade ? 1.8 : 1.3; x.stroke(); x.beginPath(); curve(x, f.map((q): V => [q[0] + 1.3 * this.env.side, q[1]]), true); x.strokeStyle = css(this.light, fade ? 0.2 : 0.16); x.lineWidth = 0.8; x.stroke(); }
    if (st.hem === 'ink') {   // dry-brush marks: the bristles show where the stroke runs out
      const pale = rgb(st.glow!); for (let i = 0; i < c.nc - 1; i++) for (let j = 0; j < 3; j++) { const u = (j + 0.5) / 3, a = c.col(i), b = c.col(i + 1), n = a.length, s = n - 3 - Math.floor(ir(i * 5 + j) * 3), f: V[] = []; for (let r = s; r < n; r++) f.push(mid(a[r], b[r], u)); if (f.length < 2) continue; x.beginPath(); curve(x, f, true); if (ir(i * 9 + j * 4) < 0.35) continue; x.strokeStyle = css(pale, 0.07 + 0.16 * ir(i * 7 + j * 3)); x.lineWidth = 0.3 + 0.55 * ir(i + j * 11); x.stroke(); } }
    if (trim && st.trim) { const t = rgb(st.trim); x.beginPath(); curve(x, h, true); curve(x, last.slice(0, -1)); x.strokeStyle = css(t, 0.95); x.lineWidth = 1.3; x.stroke();
      // a second fine line inside the edge, and a vine of gold up the back seam
      x.beginPath(); curve(x, h.map((q, i): V => [q[0] - 0.6, q[1] - 3 - i * 0.2]), true); x.strokeStyle = css(t, 0.45); x.lineWidth = 0.5; x.stroke();
      const m = c.col(1); x.strokeStyle = css(t, 0.7); x.lineWidth = 0.65; x.beginPath(); curve(x, m.slice(2), true); x.stroke(); for (let r = 3; r < m.length - 1; r++) for (const sd of [-1, 1]) { const q = mid(m[r], m[r + 1], sd > 0 ? 0.15 : 0.6), l = 3.4 - r * 0.18; x.beginPath(); x.moveTo(q[0], q[1]); x.quadraticCurveTo(q[0] + sd * l, q[1] + 0.4, q[0] + sd * l * 0.9, q[1] - l * 0.9); x.stroke(); } }
    return h;
  }
  private sleeve(x: C2, Sh: V, E: V, W: V, st: CoatStyle, near: boolean) {
    const c = mixc(rgb(st.grad[0]), INK, near ? 0.02 : 0.45), cut = mid(E, W, 0.86), xs = [Sh[0], E[0], cut[0]], x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6;
    if (near) { x.fillStyle = css(INK, 0.55); const o = (q: V): V => [q[0] - 1.1 * this.env.side, q[1] + 0.8]; limb(x, o(Sh), o(E), 14, 12.6, 11, 1.6, 1, 0.4); limb(x, o(E), o(cut), 11, 10.6, 9.8, 0.6, 0.4, 0.3); }
    x.fillStyle = this.lit(x, x0, x1, c, near ? 1 : 0.5); limb(x, Sh, E, 13, 11.6, 9.8, 1.4, 1, 0.4); limb(x, E, cut, 9.8, 9.8, 9.2, 0.6, 0.4, 0.3);
    const dx = cut[0] - E[0], dy = cut[1] - E[1], d = Math.hypot(dx, dy) || 1, n: V = [-dy / d, dx / d], cu = mid(E, cut, 0.8); x.strokeStyle = st.trim ? css(rgb(st.trim), near ? 1 : 0.5) : css(INK, 0.5); x.lineWidth = st.trim ? 1.5 : 0.8; x.beginPath(); x.moveTo(cu[0] - n[0] * 4.7, cu[1] - n[1] * 4.7); x.lineTo(cu[0] + n[0] * 4.7, cu[1] + n[1] * 4.7); x.stroke();
    x.strokeStyle = css(INK, 0.35); x.lineWidth = 0.7; x.beginPath(); x.moveTo(E[0] - 3, E[1] - 3); x.quadraticCurveTo(E[0], E[1] - 0.6, E[0] + 3.4, E[1] - 1.8); x.stroke();
  }
  private bodice(x: C2, r: Rig, st: CoatStyle) {
    const { pt, k: { P, S0 } } = r, c = rgb(st.grad[0]), a = pt(S0, -8, -16.6), b = pt(S0, -3, 15);
    x.beginPath(); smooth(x, [pt(S0, 1.6, -11), pt(S0, -1.4, -16.6), pt(S0, -8, -16.6), pt(S0, -15, -13.8), pt(P, 13, -9.8), pt(P, 3, -10.6), pt(P, -3, -10.4), pt(P, -3, 9.8), pt(P, 5, 9.4), pt(P, 13, 9.6), pt(S0, -10, 13.6), pt(S0, -3, 15), pt(S0, 2, 10)]); x.fillStyle = this.lit(x, a[0], b[0], c); x.fill();
    // the opening down the front, a dark strip with the lapel's edge
    x.beginPath(); smooth(x, [pt(S0, 1, 9.4), pt(S0, -6, 10.2), pt(S0, -17, 8.2), pt(P, 4, 6.8), pt(P, -3, 7.4), pt(P, -3, 10), pt(P, 8, 9.6), pt(S0, -10, 13.8), pt(S0, -3, 15.2)]); x.fillStyle = css(mixc(rgb(st.lining), INK, 0.35)); x.fill();
    x.beginPath(); curve(x, [pt(S0, 1.6, 8.6), pt(S0, -6, 9.8), pt(S0, -17, 7.8), pt(P, 4, 6.4), pt(P, -3, 7)], true); x.strokeStyle = st.trim ? st.trim : css(this.light, 0.3); x.lineWidth = st.trim ? 1.3 : 0.8; x.stroke();
    if (st.trim) { x.fillStyle = st.trim; for (let i = 0; i < 4; i++) { const q = pt(S0, -8 - i * 5.4, 6.4 - i * 0.6); x.beginPath(); x.arc(q[0], q[1], 0.95, 0, 7); x.fill(); } }
    // a belt where the skirt begins
    const l0 = pt(P, 6.4, -10.8), l1 = pt(P, 5.6, 9.6); x.strokeStyle = st.trim ? css(rgb(st.trim), 0.9) : css(mixc(c, INK, 0.72)); x.lineWidth = st.trim ? 1.6 : 2.6; x.beginPath(); x.moveTo(l0[0], l0[1]); x.quadraticCurveTo(...pt(P, 4.6, 0), l1[0], l1[1]); x.stroke();
  }
  private rot(r: Rig, q: V): V { if (!r.p.rot) return q; const { P, u } = r.k, pv: V = [P[0] + u[0] * 15, P[1] + u[1] * 15], a = r.p.rot * D, dx = q[0] - pv[0], dy = q[1] - pv[1]; return [pv[0] + dx * Math.cos(a) - dy * Math.sin(a), pv[1] + dx * Math.sin(a) + dy * Math.cos(a)]; }

  side(x: C2, at: Layer, r: Rig) {
    const { k, pt, p } = r, e = this.env, st = this.st, W = this.worn;
    if (at === 'back') {   // first call of the frame: move the cloth, note where everything is
      const h = headCenter(p, k), dt = e.reduced ? 0 : e.dt, air = e.air;
      this.pts = { head: this.rot(r, h), C: k.C, S: k.S0, P: k.P, arms: [[k.E1, k.W1], [k.E2, k.W2]], tail: [], hem: [], front: false, s: 1 };
      if (st && this.near) { const R = (q: V) => this.rot(r, q);
        if (st.cloak) this.near.step(dt, [-17, -13.4, -9.6, -5.6, -1.4, 3, 7].map((fw, i) => R(pt(k.S0, 1.6 - Math.abs(i - 3) * 0.8, fw))), air, e.a, st.feel);
        else { this.near.step(dt, [-11, -6, -0.8, 4.4, 9.4].map((fw) => R(pt(k.P, 5, fw))), air, e.a, st.feel); this.far!.step(dt, [-8.6, -0.6, 8].map((fw) => R(pt(k.P, 5, fw))), [air[0] * 1.08, air[1]], e.a, st.feel); }
        this.cape?.step(dt, [[-16.4, -3], [-12, 1.6], [-4, 3], [5, 2.4], [11.4, -1]].map(([fw, up]) => R(pt(k.S0, up, fw))), [air[0] * 1.15, air[1]], e.a, { ...st.feel, cd: 0.02 }); }
      const caps: [V, V, number][] = [[k.C, k.P, st ? 15 : 12.5]], hd: [V, number][] = [[h, 11.5]], n = Math.max(1, Math.ceil(dt * 240)), hh = Math.max(1e-4, dt / n);
      this.tail.forEach((ch, i) => { const pin = this.rot(r, pt(k.C, 1.6 - i * 1.6, -7.2)); if (ch.t === 0 || Math.hypot(ch.p[0].x - pin[0], ch.p[0].y - pin[1]) > 45) ch.p.forEach((q, j) => { q.x = q.px = pin[0] - j * ch.seg * 0.75; q.y = q.py = pin[1] + j * ch.seg * 0.6; }); for (let j = 0; j < (dt > 0 ? n : 0); j++) stepChain(ch, pin, hh, [air[0] * (i ? 0.86 : 1), air[1] - i * 8], e.a, hd, caps); this.pts.tail.push(ch.p.map((q): V => [q.x, q.y])); });
      if (this.wrapTail) { const ch = this.wrapTail, pin = this.rot(r, mid(k.W1, k.E1, 0.12)); if (ch.t === 0 || Math.hypot(ch.p[0].x - pin[0], ch.p[0].y - pin[1]) > 45) ch.p.forEach((q, j) => { q.x = q.px = pin[0] - j * 1.6; q.y = q.py = pin[1] + j * 1.8; }); for (let j = 0; j < (dt > 0 ? n : 0); j++) stepChain(ch, pin, hh, air, e.a, [], []); }
      if (st?.cloak) r.flat(() => { this.pts.hem = this.panel(x, this.near!, st, 0, false); });
      this.emit();
      return;
    }
    if (st) {
      if (at === 'farArm') this.sleeve(x, k.SB, k.E2, k.W2, st, false);
      if (at === 'mid') { if (this.far) r.flat(() => this.panel(x, this.far!, { ...st, grad: st.hem === 'light' ? st.grad : [st.lining, st.lining, st.lining], trim: undefined }, st.hem === 'light' ? 0.25 : 0.12, false)); if (!st.cloak) this.bodice(x, r, st); else this.bodice(x, r, { ...st, lining: '#050304' }); }
      if (at === 'overLeg' && !st.cloak) r.flat(() => { this.pts.hem = this.panel(x, this.near!, st, 0, true); });
      if (at === 'nearArm') { this.sleeve(x, k.SF, k.E1, k.W1, st, true);
        if (this.cape && st.cape) r.flat(() => this.panel(x, this.cape!, { ...st, grad: [st.cape!, st.cape!, st.grad[1]] }, 0, false));
        if (st.trim) this.epaulette(x, pt(k.S0, 1.6, 7.5), pt(k.S0, 0, 15.4), rgb(st.trim));
        if (st.cloak) { const c = rgb(st.grad[0]); x.beginPath(); smooth(x, [pt(k.C, 5, -5), pt(k.S0, 3.4, -12), pt(k.S0, -4, -18), pt(k.S0, -11, -14), pt(k.S0, -8, -4), pt(k.S0, -11, 5), pt(k.S0, -7, 14), pt(k.S0, -1, 16), pt(k.S0, 4, 9), pt(k.C, 5, 4)]); x.fillStyle = this.lit(x, pt(k.S0, 0, -17)[0], pt(k.S0, 0, 16)[0], c, st.grad[0] === '#0b0709' ? 0.35 : 1); x.fill(); } }
      if (at === 'neck') this.collar(x, r, st);
    }
    if (W.wraps && (at === 'farArm' || at === 'nearArm')) this.wrap(x, at === 'farArm' ? k.E2 : k.E1, at === 'farArm' ? k.W2 : k.W1, W.wraps, at === 'nearArm', 1);
    if (W.wraps && at === 'nearArm' && this.wrapTail) r.flat(() => { x.fillStyle = css(mixc(this.wrapColour(W.wraps!), INK, 0.2)); ribbon(x, this.wrapTail!.p.map((q): V => [q.x, q.y]), (u) => lerp(3, 1.4, u)); });
    if (W.scarf && at === 'neck') this.neckWrap(x, (up, fw) => pt(k.C, up, fw), rgb(W.scarf.color), 1);
    if (W.scarf && at === 'over') r.flat(() => this.tails(x, W.scarf!));
    if (W.hood && at === 'head') { if (W.hood.id === 'hood-lion') this.lion(x); else this.hood(x, rgb(W.hood.color)); }
    if (W.band && !W.hood && at === 'head') this.band(x, W.band);
    if (W.hood && at === 'neck' && W.hood.id !== 'hood-lion') { const c = mixc(rgb(W.hood.color), INK, 0.12), a = pt(k.C, 0, -11), b = pt(k.C, 0, 11); x.beginPath(); smooth(x, [pt(k.C, 8, -7), pt(k.C, 3, -10.6), pt(k.S0, -2, -15.4), pt(k.S0, -7.4, -9), pt(k.S0, -8.6, 2), pt(k.S0, -6, 11.6), pt(k.C, 1.4, 9.6), pt(k.C, 6, 6.4)]); x.fillStyle = this.lit(x, a[0], b[0], c); x.fill(); x.strokeStyle = css(INK, 0.4); x.lineWidth = 0.9; x.beginPath(); curve(x, [pt(k.C, 3.4, -8), pt(k.C, -1.6, 0), pt(k.C, 1.4, 8.4)], true); x.stroke(); }
  }
  private epaulette(x: C2, a: V, b: V, c: RGB) { x.strokeStyle = css(c); x.lineCap = 'round'; x.lineWidth = 3; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); x.lineWidth = 0.9; for (let i = 0; i < 6; i++) { const q = mid(a, b, 0.42 + i * 0.12), s = this.env.reduced ? 0 : Math.sin(this.env.t * 5 + i) * 0.5 - this.env.v * 1.4; x.strokeStyle = css(mixc(c, [120, 70, 20], ir(i) * 0.5)); x.beginPath(); x.moveTo(q[0], q[1]); x.lineTo(q[0] + s, q[1] + 5 + ir(i + 4) * 1.2); x.stroke(); } }
  private collar(x: C2, r: Rig, st: CoatStyle) {
    const { pt, k: { C, S0 } } = r, c = st.collar === 'drape' ? mixc(rgb(st.grad[0]), rgb(st.grad[1]), 0.45) : rgb(st.grad[0]), a = pt(C, 4, -10), b = pt(C, 4, 11);
    const shape: V[] = st.collar === 'high' ? [pt(S0, -1, -12.5), pt(C, 7, -11.4), pt(C, 15, -11.8), pt(C, 14.4, -8), pt(C, 8, -3), pt(C, 7.4, 4), pt(C, 10.6, 9.6), pt(C, 5, 10.8), pt(S0, -2, 13.4), pt(S0, -6, 6), pt(S0, -4, -5)]
      : st.collar === 'stand' ? [pt(S0, 0, -11), pt(C, 6, -7.4), pt(C, 9.6, -6.6), pt(C, 8.8, 0), pt(C, 8.8, 6.6), pt(C, 5, 7.8), pt(S0, 0, 10.6), pt(S0, -2.4, 2)]
      : st.collar === 'drape' ? [pt(S0, -1, -14), pt(C, 4, -10.6), pt(C, 8, -7), pt(C, 4.6, -1), pt(C, 5.8, 6.4), pt(C, 2.6, 9.6), pt(S0, -3.4, 12), pt(S0, -5.6, 3), pt(S0, -4.6, -7)]
      : [pt(S0, 0, -11.4), pt(C, 5.6, -8), pt(C, 6.8, -6), pt(C, 3.6, 0), pt(C, 5.8, 6.6), pt(C, 3, 8.8), pt(S0, -1, 11), pt(S0, -4, 2)];
    x.beginPath(); smooth(x, shape); x.fillStyle = this.lit(x, a[0], b[0], c, st.cloak && st.grad[0] === '#0b0709' ? 0.4 : 1.1); x.fill();
    x.strokeStyle = st.trim ?? css(this.light, 0.28); x.lineWidth = st.trim ? 1.3 : 0.7; x.beginPath(); curve(x, shape.slice(1, st.collar === 'stand' ? 6 : 8), true); x.stroke();
  }

  /* ---------- wraps ---------- */
  private wrapColour(w: { id: string; color: string }): RGB { return w.id === 'wraps-rune' ? [206, 196, 222] : w.id === 'wraps-sigil' ? [168, 26, 44] : rgb(w.color); }
  /** bandage from the knuckles up the forearm: turns of cloth, each edge catching light */
  private wrap(x: C2, E: V, W: V, w: { id: string; color: string }, near: boolean, s: number) {
    const special = w.id === 'wraps-rune' || w.id === 'wraps-sigil', c = mixc(this.wrapColour(w), INK, near ? 0.1 : 0.45), top = mid(W, E, special ? 0.86 : 0.55), dx = E[0] - W[0], dy = E[1] - W[1], d = Math.hypot(dx, dy) || 1, u: V = [dx / d, dy / d], n: V = [-u[1], u[0]], hand: V = [W[0] - u[0] * 3.4 * s, W[1] - u[1] * 3.4 * s];
    const x0 = Math.min(hand[0], top[0]) - 5 * s, x1 = Math.max(hand[0], top[0]) + 5 * s; x.fillStyle = this.lit(x, x0, x1, c, near ? 1 : 0.6); limb(x, top, hand, 9.2 * s, 8.8 * s, 6.6 * s, 0.6, 0.3, 0.35);
    const L = Math.hypot(top[0] - hand[0], top[1] - hand[1]), k = Math.max(3, Math.round(L / (3.6 * s))); x.lineCap = 'round'; for (let i = 1; i < k; i++) { const q: V = [hand[0] + u[0] * L * (i / k), hand[1] + u[1] * L * (i / k)], hw = lerp(3.1, 4.3, i / k) * s, sl = 1.5 * s * (i % 2 ? 1 : 0.5); x.strokeStyle = css(INK, 0.5); x.lineWidth = 0.8 * s; x.beginPath(); x.moveTo(q[0] - n[0] * hw - u[0] * sl, q[1] - n[1] * hw - u[1] * sl); x.lineTo(q[0] + n[0] * hw + u[0] * sl, q[1] + n[1] * hw + u[1] * sl); x.stroke(); }
  }

  /* ---------- scarves ---------- */
  private neckWrap(x: C2, q: (up: number, fw: number) => V, c: RGB, k: number) {
    const id = this.worn.scarf!.id, base: RGB = id === 'scarf-ember' ? [122, 42, 26] : id === 'scarf-bloodmoon' ? [156, 20, 40] : c, a = q(3, -10), b = q(3, 10), dk = mixc(base, INK, 0.08);
    x.fillStyle = css(INK, 0.5); x.beginPath(); smooth(x, [q(1, -10.4), q(-4.6, -6), q(-6, 2), q(-3.4, 9.4), q(2, 10), q(2, 0)]); x.fill();
    x.fillStyle = this.lit(x, a[0], b[0], mixc(dk, INK, 0.12), k); x.beginPath(); smooth(x, [q(3.4, -9.8), q(-1.6, -9.4), q(-4.4, -3), q(-4.2, 4.4), q(-1, 9.6), q(3, 9.4), q(1.4, 2)]); x.fill();
    x.fillStyle = this.lit(x, a[0], b[0], mixc(dk, this.light, 0.06), k); x.beginPath(); smooth(x, [q(8, -8), q(3.4, -9.6), q(0.4, -4), q(0.2, 4), q(2.6, 9.2), q(6.6, 8.2), q(5, 1), q(6.4, -4)]); x.fill();
    x.strokeStyle = css(INK, 0.45); x.lineWidth = 0.8; x.beginPath(); curve(x, [q(3, -9), q(0, -3), q(-0.2, 4), q(2.4, 8.8)], true); x.stroke();
  }
  private tails(x: C2, w: { id: string; color: string }) {
    const T = this.pts.tail, id = w.id, c = rgb(w.color); if (!T.length) return;
    [...T].reverse().forEach((p, ri) => { const i = T.length - 1 - ri, a = p[0], b = p[p.length - 1], g = x.createLinearGradient(a[0], a[1], b[0], b[1]);
      if (id === 'scarf-ember') { g.addColorStop(0, '#7a2a1a'); g.addColorStop(0.45, '#b8431c'); g.addColorStop(0.8, '#f08a2c'); g.addColorStop(1, '#ffd98a'); }
      else if (id === 'scarf-bloodmoon') { g.addColorStop(0, i ? '#5c0b18' : '#8f1226'); g.addColorStop(0.6, i ? '#8a1024' : '#d42440'); g.addColorStop(1, i ? '#4a0812' : '#7a0f20'); }
      else { g.addColorStop(0, css(mixc(c, INK, 0.25))); g.addColorStop(1, css(mixc(c, INK, 0.05))); }
      x.fillStyle = g; const wd = id === 'scarf-bloodmoon' ? (u: number) => lerp(7.4, 0.6, u ** 1.6) + 1.6 * Math.sin(u * 9) * (1 - u) : id === 'scarf-ember' ? (u: number) => lerp(7, 3.4, u) : (u: number) => lerp(6, 4, u); ribbon(x, p, wd);
      x.strokeStyle = css(INK, 0.35); x.lineWidth = 0.8; x.beginPath(); curve(x, p.slice(0, -1).map((q): V => [q[0] + 0.5, q[1] + 0.8]), true); x.stroke(); x.strokeStyle = css(this.light, 0.28); x.lineWidth = 0.6; x.beginPath(); curve(x, p.slice(0, -2).map((q): V => [q[0], q[1] - 1.5]), true); x.stroke(); });
  }

  /* ---------- on the head (head space: centre 0,0, facing +x, about 10 round) ---------- */
  /** a cloth hood, up: over the crown, down the nape, the face in its shadow */
  private hood(x: C2, c0: RGB) {
    const c = mixc(c0, INK, 0.08); x.beginPath(); smooth(x, [[-8, 13], [-12.6, 8], [-14.4, 0], [-13, -8.4], [-7.4, -13.8], [0.4, -14.4], [7, -11.6], [10.8, -7], [11.4, -3], [9, -4.6], [5.8, -7], [2.2, -5.4], [1, 0], [1.6, 6], [3, 11], [-2, 13.6]]); x.fillStyle = this.lit(x, -14, 11, c); x.fill();
    x.fillStyle = css(INK, 0.6); x.beginPath(); smooth(x, [[9.6, -4.6], [5.8, -7.2], [2, -5.6], [0.8, 0], [1.6, 7], [4, 9.4], [3.6, 2], [5, -3.4]]); x.fill();
    x.strokeStyle = css(this.light, 0.3); x.lineWidth = 0.8; x.beginPath(); curve(x, [[11, -4], [6, -8], [1.4, -6], [0, 0], [0.8, 7]], true); x.stroke(); x.strokeStyle = css(INK, 0.4); x.beginPath(); curve(x, [[-3, -13.4], [-8, -4], [-8.4, 6]], true); x.stroke();
  }
  private lock(x: C2, a: V, ang: number, len: number, w: number, bend: number) { const t: V = [a[0] + Math.cos(ang) * len, a[1] + Math.sin(ang) * len], n: V = [-Math.sin(ang), Math.cos(ang)], m: V = [a[0] + Math.cos(ang) * len * 0.5 + n[0] * bend, a[1] + Math.sin(ang) * len * 0.5 + n[1] * bend]; x.beginPath(); x.moveTo(a[0] + n[0] * w, a[1] + n[1] * w); x.quadraticCurveTo(m[0] + n[0] * w * 0.8, m[1] + n[1] * w * 0.8, t[0], t[1]); x.quadraticCurveTo(m[0] - n[0] * w * 0.8, m[1] - n[1] * w * 0.8, a[0] - n[0] * w, a[1] - n[1] * w); x.fill(); }
  /** the mane: three rows of locks, dark to gold, that lift with the beat and stream back when he runs */
  private mane(x: C2, from: number, to: number, at: (a: number) => V, down: number) {
    const e = this.env, t = e.reduced ? 0 : e.t, f = this.flare, rows: [number, RGB, number, number][] = [[19, [52, 28, 14], 1.5, 0], [18, [104, 60, 22], 1.2, 0.5], [16, [160, 100, 34], 0.94, 0.25], [13, [214, 154, 58], 0.66, 0.6]];
    for (const [n, c, l, off] of rows) for (let i = 0; i < n; i++) { const u = (i + off) / n, a = lerp(from, to, u), o = at(a), s = 0.12 * Math.sin(t * 2.1 + i * 1.7) + 0.2 * noise(t * 0.8 + i * 3.1, 5), dn = down * Math.max(0, Math.cos(a)) * 0.25, len = (10.5 + 6 * ir(i * 3 + n)) * l * (1 + 0.32 * f), back = -0.32 * Math.min(1.2, e.v);
      x.fillStyle = css(mixc(mixc(c, this.light, Math.cos(a) * e.side > 0.2 ? 0.2 : 0), INK, Math.cos(a) * e.side < -0.4 ? 0.22 : 0)); const hang = down ? 0.42 * Math.cos(a - Math.PI) * (a > Math.PI ? -1 : -0.7) : 0; this.lock(x, o, a + s + dn + hang + (Math.sin(a) > 0 ? -back : back), len, 2.5 * l + 0.5, (down ? -3.4 : 0) + 2.6 * Math.sin(i * 2.3)); }
  }
  private lion(x: C2) {
    this.mane(x, 1.35, 4.65, (a) => [Math.cos(a) * 9.4 - 2.4, Math.sin(a) * 11 - 1.4], 1);
    const c: RGB = [186, 126, 44];
    x.fillStyle = css(mixc(c, INK, 0.35)); x.beginPath(); x.ellipse(-3.4, -14.6, 3.5, 4.4, -0.5, 0, 7); x.fill(); x.fillStyle = css([74, 40, 24]); x.beginPath(); x.ellipse(-3, -14.2, 1.8, 2.6, -0.5, 0, 7); x.fill();
    // the lion's head pulled over his own: brow, muzzle, nose; his face in the shadow of its jaw
    x.beginPath(); smooth(x, [[-7.6, 6], [-10, -1], [-8.8, -8.4], [-3.4, -13.4], [3, -14.8], [8.4, -13], [11.8, -11.4], [16.6, -10], [18.6, -8.2], [18.2, -5.9], [15.2, -4.6], [11, -4.4], [8.6, -4.8], [5, -6.6], [0.8, -5.8], [-1.6, -1.4], [-1.8, 5.4], [-4.4, 8]]); x.fillStyle = this.lit(x, -10, 18, c, 1.1); x.fill();
    x.fillStyle = css(INK, 0.55); x.beginPath(); smooth(x, [[9, -4.6], [5, -6.8], [0.8, -6], [-1.8, -1.4], [-1.6, 6], [1.2, 6], [2, -1], [5, -4]]); x.fill();
    x.fillStyle = '#1c0f0c'; x.beginPath(); x.ellipse(18, -8.4, 1.5, 1.3, 0.3, 0, 7); x.fill();   // nose
    x.strokeStyle = css(INK, 0.6); x.lineWidth = 0.8; x.beginPath(); curve(x, [[17.4, -7], [14.6, -6], [11, -6.2]], true); x.stroke();
    x.fillStyle = '#fff3d8'; for (const [fx, l] of [[14.8, 3.6], [12.2, 2.2]] as const) { x.beginPath(); x.moveTo(fx - 0.9, -4.7); x.lineTo(fx + 0.9, -4.8); x.lineTo(fx + 0.1, -4.7 + l); x.fill(); }   // fangs
    x.strokeStyle = '#2a160c'; x.lineWidth = 1.3; x.lineCap = 'round'; x.beginPath(); x.moveTo(7.2, -10.6); x.lineTo(10.6, -9.6); x.stroke(); x.fillStyle = css([255, 214, 110], 0.55 + 0.45 * this.flare); x.beginPath(); x.ellipse(9.2, -9.4, 1.5, 0.7, 0.3, 0, 7); x.fill();
    // the ruff under his chin, over the shoulders
    const t = this.env.reduced ? 0 : this.env.t; for (let i = 0; i < 9; i++) { x.fillStyle = css(i % 2 ? [150, 94, 32] : [98, 58, 22]); this.lock(x, [-7 + i * 1.6, 8.6 + Math.sin(i) * 0.8], 1.95 - i * 0.12 + 0.06 * Math.sin(t * 1.7 + i), 9.5 + ir(i + 20) * 4.5, 2.4, 1); }
  }
  private band(x: C2, w: { id: string; color: string }) {
    const halo = w.id === 'band-halo', c = halo ? [255, 232, 180] as RGB : mixc(rgb(w.color), INK, 0.14); x.strokeStyle = this.lit(x, -9, 8, c, halo ? 0.3 : 0.8); x.lineWidth = halo ? 1.5 : 2.8; x.lineCap = 'round'; x.beginPath(); x.moveTo(-8.6, -3.6); x.bezierCurveTo(-6.6, -7.4, 0, -9.6, 7.6, -5.4); x.stroke(); x.fillStyle = css(c); x.beginPath(); x.ellipse(-8.4, -2.8, 2.6, 2.1, 0.4, 0, 7); x.fill();
  }

  /* ---------- from the front (the won-day moment) ---------- */
  front(x: C2, at: Layer, r: FrontRig) {
    const e = this.env, st = this.st, W = this.worn, { T, B, pr } = r, t = e.reduced ? 0 : e.t, sw = (k: number) => 2.2 * Math.sin(t * 1.9 + k) + 1.4 * noise(t * 0.7 + k, 8);
    if (at === 'back') {
      const S = T(0, 0), hc = T(-24, 0); this.pts = { head: hc, C: T(-3, 0), S, P: B(0, 0), arms: r.arms.map((a): [V, V] => [pr(a.E)[0], pr(a.W)[0]]), tail: [], hem: [], front: true, s: r.s };
      if (this.tail.length) this.tail.forEach((ch, i) => { const n = ch.p.length, p: V[] = [], o = T(-3 + i * 2, -7), L = ch.seg * r.s; let q = o; for (let j = 0; j < n; j++) { const a = 2.75 + 0.5 * Math.sin(t * 2.4 - j * 0.55 + i * 1.3) * (j / n) + 0.35 * (i ? 1 : -0.4) - 0.35 * (j / n); p.push(q); q = [q[0] + Math.cos(a) * L, q[1] + Math.sin(a) * L]; } this.pts.tail.push(p); });
      if (st) { const l = st.cloak ? 88 : st.len * 0.94, w = st.cloak ? 30 : st.hem === 'swallow' ? 13 : 20, G3 = st.grad.map(rgb) as [RGB, RGB, RGB], h: V[] = []; for (let i = 0; i <= 8; i++) { const u = i / 8, z = lerp(-w, w, u); h.push(B(l + (st.hem === 'swallow' ? 5 * Math.cos(u * TAU) : 1.5 * Math.sin(i * 2)), z + sw(i * 0.6))); }
        const up = h.map((q, i) => mid(T(10, lerp(-14, 14, i / 8)), q, 0.75)), hem = this.hemLine(h, up, st.hem); this.pts.hem = h;
        x.beginPath(); curve(x, [T(0, -13), T(12, -15), B(0, -14), B(l * 0.5, -(w + 14) / 2 + sw(1) * 0.5), h[0]], true); if (st.hem === 'torn' || st.hem === 'ink') for (const q of hem) x.lineTo(q[0], q[1]); else curve(x, hem); curve(x, [h[8], B(l * 0.5, (w + 14) / 2 + sw(5) * 0.5), B(0, 14), T(12, 15), T(0, 13)]); x.closePath();
        const a = T(6, 0), b = B(l, 0), g = x.createLinearGradient(0, a[1], 0, b[1]), k = st.cloak ? 0 : 0.42, fade = st.hem === 'light', q = (c: RGB) => mixc(c, INK, k); if (fade) { g.addColorStop(0, css(q(G3[0]))); g.addColorStop(0.5, css(q(G3[1]))); g.addColorStop(0.82, css(G3[2], 0.85)); g.addColorStop(1, css(G3[2], 0.08)); } else { const l0 = rgb(st.cloak ? st.grad[0] : st.lining), l1 = st.cloak ? G3[2] : l0; g.addColorStop(0, css(l0)); g.addColorStop(1, css(l1)); } x.fillStyle = g; x.fill();
        if (st.hem === 'ink') { const pale = rgb(st.glow!); for (let i = 0; i < 22; i++) { const u = (i + 0.5) / 22, z = lerp(-w, w, u), s0 = 0.35 + 0.4 * ir(i); x.strokeStyle = css(pale, 0.08 + 0.2 * ir(i + 9)); x.lineWidth = 0.4 + 0.8 * ir(i + 30); x.beginPath(); curve(x, [B(l * s0, z * 0.8), B(l * (s0 + 1) / 2, z * 0.92 + sw(i * 0.3) * 0.6), B(l * 0.98, z + sw(i * 0.22))], true); x.stroke(); } } }
      this.emit(); return;
    }
    if (st) {
      if (at === 'mid') for (const s of [-1, 1]) { const l = st.cloak ? 6 : st.hem === 'swallow' ? 4 : st.len * 0.9, q = (c: RGB) => c, z = (v: number) => v * s, swg = st.hem === 'swallow' ? 0 : sw(s * 2), G3 = st.grad.map(rgb) as [RGB, RGB, RGB];
        const edge: V[] = [T(-3.4, z(5.4)), T(6, z(4.4)), T(17, z(2.6)), B(-2, z(2.4)), B(l * 0.5, z(4.4) + swg * 0.5 * r.s), B(l * 0.96, z(6.6) + swg * r.s)], outer: V[] = [B(l, z(15.4) + swg * r.s), B(l * 0.5, z(13) + swg * 0.5 * r.s), B(1, z(11.4)), B(-6, z(10.4)), T(14, z(13)), T(7, z(16.4)), T(1.4, z(16.8)), T(-2, z(13)), T(-3.6, z(7))];
        x.beginPath(); curve(x, edge, true); curve(x, outer); x.closePath(); const a = T(0, 0), b = B(l, 0), g = x.createLinearGradient(0, a[1], 0, b[1]); g.addColorStop(0, css(q(G3[0]))); if (st.hem === 'light') { g.addColorStop(0.5, css(G3[1])); g.addColorStop(0.85, css(G3[2], 0.9)); g.addColorStop(1, css(G3[2], 0.1)); } else g.addColorStop(1, css(st.cloak ? G3[0] : G3[1])); x.fillStyle = g; x.fill();
        if (st.hem !== 'light') { const xa = T(0, z(2))[0], xb = T(0, z(17))[0]; this.form(x, Math.min(xa, xb), Math.max(xa, xb), st.cloak && st.grad[0] === '#0b0709' ? 0.3 : 0.75); }
        x.strokeStyle = st.trim ?? css(this.light, st.cloak ? 0.4 : 0.3); x.lineWidth = (st.trim ? 1.3 : 0.8) * r.s; x.beginPath(); curve(x, st.cloak ? edge.slice(0, 4) : edge, true); x.stroke();
        if (st.trim) { x.fillStyle = st.trim; for (let i = 0; i < 4; i++) { const o = T(5 + i * 5.2, z(7 - i * 0.7)); x.beginPath(); x.arc(o[0], o[1], 1.1 * r.s, 0, 7); x.fill(); } } }
      if (at === 'nearArm') { for (const a of r.arms) { const [sh] = pr(a.Sh), [el, se] = pr(a.E), [w] = pr(a.W), cut = mid(el, w, 0.84), c = rgb(st.grad[0]), x0 = Math.min(sh[0], el[0], cut[0]) - 6 * se, x1 = Math.max(sh[0], el[0], cut[0]) + 6 * se; x.fillStyle = css(INK, 0.45); limb(x, [sh[0], sh[1] + 1], el, 13.4 * se, 12.4 * se, 10.8 * se); x.fillStyle = this.lit(x, x0, x1, c, st.cloak && st.grad[0] === '#0b0709' ? 0.4 : 1); limb(x, sh, el, 12.4 * se, 11.4 * se, 9.8 * se); limb(x, el, cut, 9.8 * se, 9.6 * se, 9.2 * se); const u = mid(el, cut, 0.8); x.strokeStyle = st.trim ?? css(INK, 0.5); x.lineWidth = 1.2 * se; x.beginPath(); x.moveTo(u[0] - 4.6 * se, u[1]); x.lineTo(u[0] + 4.6 * se, u[1]); x.stroke(); }
        if (st.cape || st.cloak) for (const s of [-1, 1]) { const l = st.cloak ? 12 : 21, z = (v: number) => v * s, c = rgb(st.cape ?? st.grad[0]), pts: V[] = [T(-5, z(4)), T(-3.4, z(12)), T(2, z(19.4)), T(l * 0.7, z(21) + sw(s) * 0.4), T(l, z(19.6) + sw(s) * 0.6)], h: V[] = [T(l, z(19.6) + sw(s) * 0.6), T(l + 2, z(14)), T(l - 1, z(9)), T(l * 0.6, z(5))], hm = st.hem === 'torn' ? this.hemLine(h, h.map((q): V => [q[0], q[1] - 6]), 'torn') : h;
          x.beginPath(); curve(x, pts, true); if (st.hem === 'torn') for (const q of hm) x.lineTo(q[0], q[1]); else curve(x, hm); x.closePath(); const xa = T(0, z(4))[0], xb = T(0, z(20))[0]; x.fillStyle = this.lit(x, Math.min(xa, xb), Math.max(xa, xb), c, st.grad[0] === '#0b0709' ? 0.4 : 1); x.fill(); }
        if (st.trim) for (const s of [-1, 1]) this.epaulette(x, T(-2, 9 * s), T(0, 18 * s), rgb(st.trim)); }
      if (at === 'neck') for (const s of [-1, 1]) { const z = (v: number) => v * s, up = st.collar === 'high' ? 15 : st.collar === 'stand' ? 10 : 7, wd = st.collar === 'high' ? 11.6 : st.collar === 'drape' ? 12 : 7.6, c = rgb(st.collar === 'drape' ? st.grad[1] : st.grad[0]), p: V[] = [T(4, z(3)), T(-4, z(5.4)), T(-up, z(wd - 2)), T(-up + 1, z(wd)), T(-5, z(wd - 0.6)), T(0, z(wd + 1)), T(6, z(7))]; x.beginPath(); smooth(x, p); const xa = T(0, z(3))[0], xb = T(0, z(12))[0]; x.fillStyle = this.lit(x, Math.min(xa, xb), Math.max(xa, xb), c, st.grad[0] === '#0b0709' ? 0.4 : 1.1); x.fill(); x.strokeStyle = st.trim ?? css(this.light, 0.3); x.lineWidth = 0.9 * r.s; x.beginPath(); curve(x, p.slice(0, 4), true); x.stroke(); }
    }
    if (W.wraps && at === 'nearArm') for (const a of r.arms) { const [el] = pr(a.E), [w, s] = pr(a.W); this.wrap(x, el, w, W.wraps, true, s); }
    if (W.scarf && at === 'neck') { this.tails(x, W.scarf); this.neckWrap(x, (up, fw) => T(-3.4 - up, fw * 1.02), rgb(W.scarf.color), 1); }
    if (W.hood && at === 'neck' && W.hood.id !== 'hood-lion') { x.beginPath(); smooth(x, [T(-10, -8), T(-3, -12.6), T(4, -14.6), T(9, -6), T(10.4, 0), T(9, 6), T(4, 14.6), T(-3, 12.6), T(-10, 8)]); x.fillStyle = this.lit(x, T(0, -14)[0], T(0, 14)[0], mixc(rgb(W.hood.color), INK, 0.12)); x.fill(); }
    if (at === 'head' && W.hood) {
      if (W.hood.id === 'hood-lion') { this.mane(x, Math.PI * 0.62, Math.PI * 2.38, (a) => [Math.cos(a) * 9.6, Math.sin(a) * 10.4 - 0.6], 0); const c: RGB = [186, 126, 44];
        for (const s of [-1, 1]) { x.fillStyle = css(mixc(c, INK, 0.3)); x.beginPath(); x.ellipse(8.4 * s, -13.6, 3.6, 4, 0.5 * s, 0, 7); x.fill(); x.fillStyle = '#4a2818'; x.beginPath(); x.ellipse(8.2 * s, -13.2, 1.9, 2.3, 0.5 * s, 0, 7); x.fill(); }
        x.beginPath(); smooth(x, [[-10.4, 6], [-11, -4], [-8.4, -12.4], [-3.4, -15.6], [0, -16.2], [3.4, -15.6], [8.4, -12.4], [11, -4], [10.4, 6], [8.2, 4], [8, -3], [5.4, -5.2], [3.4, -3.8], [0, -3.4], [-3.4, -3.8], [-5.4, -5.2], [-8, -3], [-8.2, 4]]); x.fillStyle = this.lit(x, -11, 11, c, 1); x.fill(); x.fillStyle = '#1c0f0c'; x.beginPath(); smooth(x, [[-2.1, -7.2], [2.1, -7.2], [0, -4.9]]); x.fill(); x.strokeStyle = css(INK, 0.6); x.lineWidth = 0.7; x.beginPath(); x.moveTo(0, -5); x.lineTo(0, -3.6); x.stroke();
        x.fillStyle = '#fff3d8'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(3.2 * s - 0.8, -4); x.lineTo(3.2 * s + 0.8, -4); x.lineTo(3.2 * s, -0.8); x.fill(); x.fillStyle = css([255, 214, 110], 0.6 + 0.4 * this.flare); x.beginPath(); x.ellipse(5 * s, -10, 1.5, 0.7, 0.35 * s, 0, 7); x.fill(); x.fillStyle = '#fff3d8'; } }
      else { x.beginPath(); smooth(x, [[-9, 13], [-12.4, 4], [-12, -6], [-7.4, -13.4], [0, -16], [7.4, -13.4], [12, -6], [12.4, 4], [9, 13], [7.4, 9], [8.2, 0], [6.4, -7.4], [0, -10], [-6.4, -7.4], [-8.2, 0], [-7.4, 9]]); x.fillStyle = this.lit(x, -12, 12, mixc(rgb(W.hood.color), INK, 0.08)); x.fill(); } }
    if (at === 'head' && W.band && !W.hood) { const halo = W.band.id === 'band-halo', c = halo ? [255, 232, 180] as RGB : mixc(rgb(W.band.color), INK, 0.14); x.strokeStyle = this.lit(x, -9, 9, c, halo ? 0.3 : 0.8); x.lineWidth = halo ? 1.9 : 2.8; x.beginPath(); x.moveTo(-8.4, -3.6); x.quadraticCurveTo(0, -6.8, 8.4, -3.6); x.stroke(); }
  }

  /* ---------- sparks each item gives off ---------- */
  private emit() {
    const P = this.pts, e = this.env;
    if (this.is('scarf', 'scarf-ember') && P.tail[0]) { const p = P.tail[0]; this.spark(p[p.length - 1 - ((Math.random() * 4) | 0)], 16 + 30 * e.punch + 22 * Math.min(1, e.v), Math.random() < 0.5 ? [255, 190, 90] : [255, 120, 50], { r: 0.8, up: 70, life: 0.9, spread: 5 }); }
    const c = this.worn.coat?.id;
    if ((c === 'coat-lastlight' || c === 'aura-duskbearer') && P.hem.length) this.spark(P.hem[(Math.random() * P.hem.length) | 0], 26 + 40 * e.level, c === 'coat-lastlight' ? [255, 232, 180] : [255, 160, 90], { r: 0.95, up: 26, life: 1.7, spread: 9 });
    if ((c === 'aura-inkborn' || c === 'aura-voidwalker') && P.hem.length) { this.spark(P.hem[(Math.random() * P.hem.length) | 0], 9 + 18 * e.punch, c === 'aura-inkborn' ? [10, 6, 8] : [120, 96, 190], { r: 1.5, up: 20, life: 1.6, spread: 14, ink: true }); }
    if (this.is('wraps', 'wraps-sigil')) this.spark([(Math.random() - 0.5) * 76, -2], (10 + 26 * e.bass) * this.stillW, [255, 80, 96], { r: 0.7, up: 60, life: 1.1, spread: 4 });
  }

  /* ---------- light on him ---------- */
  /** coloured light from what he wears, falling on his own body (drawn inside his silhouette) */
  cast(x: C2) {
    const P = this.pts, e = this.env, s = P.s, pool = (q: V, r: number, c: RGB, a: number) => { if (a < 0.01) return; const g = x.createRadialGradient(q[0], q[1], 0, q[0], q[1], r); g.addColorStop(0, css(c, a)); g.addColorStop(1, css(c, 0)); x.fillStyle = g; x.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r); }, br = e.reduced ? 0 : 0.06 * Math.sin(e.t * 2.3);
    if (this.is('scarf', 'scarf-ember') && P.tail[0]) { const p = P.tail[0]; pool(p[p.length - 2], 42 * s, [255, 130, 50], 0.42 + br + 0.3 * e.punch); }
    if (this.is('scarf', 'scarf-bloodmoon')) { pool([P.S[0] - 24 * s, P.S[1] - 8 * s], 52 * s, [255, 40, 64], 0.34 + 0.2 * e.punch); pool([P.S[0] + 22 * s, P.S[1] - 10 * s], 34 * s, [255, 60, 70], 0.16); }
    if (this.is('wraps', 'wraps-sigil')) pool([0, 4], 74 * s, [255, 44, 70], (0.42 + br + 0.3 * e.bass) * this.stillW);
    if (this.is('wraps', 'wraps-rune')) for (const [a, b] of P.arms) pool(mid(a, b), 20 * s, [170, 110, 255], 0.3 + br + 0.35 * e.punch);
    if (this.is('band', 'band-halo')) pool([P.head[0], P.head[1] - 6 * s], 46 * s, [255, 226, 160], 0.4 + br + 0.2 * e.punch);
    const c = this.worn.coat?.id; if (c === 'coat-lastlight') pool([P.P[0] - 6, P.P[1] + 66 * s], 58 * s, [255, 214, 140], 0.4 + br + 0.25 * e.level); if (c === 'aura-duskbearer') pool([P.P[0], P.P[1] + 60 * s], 60 * s, [255, 130, 60], 0.45 + br);
    if (c === 'coat-storm') pool([P.P[0], P.P[1] + 40 * s], 60 * s, [200, 180, 255], 0.4 * this.bolt);
  }

  /* ---------- light around him ---------- */
  fxBack(x: C2, lit = 1) {
    const P = this.pts, e = this.env, s = P.s, t = e.reduced ? 0 : e.t; void lit;
    if (this.is('scarf', 'scarf-bloodmoon')) {   // the moon he carries: low, huge, slow to follow him when he runs
      const r = 58 * s, a = smooth01(this.since / 1.1), cx = P.S[0] - 6 + this.moonX, cy = P.S[1] - 4 * s + (1 - a) * 26, k = 1 + 0.05 * e.punch;
      x.save(); x.globalAlpha = a; let g = x.createRadialGradient(cx, cy, r * 0.7, cx, cy, r * 1.75); g.addColorStop(0, `rgba(255,60,60,${0.3 + 0.25 * e.punch})`); g.addColorStop(1, 'rgba(255,40,60,0)'); x.fillStyle = g; x.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
      x.beginPath(); x.arc(cx, cy, r * k, 0, TAU); g = x.createRadialGradient(cx + e.side * r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r * k); g.addColorStop(0, '#f27a5c'); g.addColorStop(0.42, '#cc3a38'); g.addColorStop(0.82, '#8a1826'); g.addColorStop(1, '#5e0e1c'); x.fillStyle = g; x.fill(); x.save(); x.clip();
      for (let i = 0; i < 13; i++) { const a1 = ir(i * 3) * TAU, d = Math.sqrt(ir(i * 3 + 1)) * r * 0.8, q = (0.12 + 0.24 * ir(i * 3 + 2)) * r, mx = cx + Math.cos(a1) * d, my = cy + Math.sin(a1) * d; g = x.createRadialGradient(mx, my, 0, mx, my, q); g.addColorStop(0, `rgba(84,8,22,${0.3 + 0.2 * ir(i + 40)})`); g.addColorStop(0.6, `rgba(84,8,22,${0.16 + 0.1 * ir(i + 40)})`); g.addColorStop(1, 'rgba(84,8,22,0)'); x.fillStyle = g; x.save(); x.translate(mx, my); x.rotate(a1); x.scale(1.5, 0.85); x.translate(-mx, -my); x.fillRect(mx - q, my - q, 2 * q, 2 * q); x.restore(); }
      for (let i = 0; i < 4; i++) { const y = cy + r * (0.12 + i * 0.2), dx = Math.sin(t * 0.05 * (1 + i * 0.4) + i * 2.1) * r * 0.5, w = r * (0.75 + 0.4 * ir(i + 6)); g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(46,10,26,0.4)'); g.addColorStop(1, 'rgba(46,10,26,0)'); x.save(); x.translate(cx + dx, y); x.scale(w, r * 0.05); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill(); x.restore(); } x.restore(); x.restore();
    }
    if (this.is('coat', 'aura-inkborn') || this.is('coat', 'aura-voidwalker')) {   // a year in one stroke: the brush circle behind him, drawn once when he puts it on
      const ink = this.is('coat', 'aura-inkborn'), c: RGB = ink ? [246, 239, 223] : [185, 162, 255], u = e.reduced ? 1 : smooth01(this.since / 1.8), cx = P.S[0] - 4, cy = P.S[1] + 8 * s, R = 66 * s, a0 = 1.95, n = 90, span = TAU * 0.93 * u, br = 0.72 + 0.28 * Math.max(e.punch, 0.35 + 0.35 * Math.sin(t * 0.9));
      x.save(); x.lineCap = 'butt'; for (let b = 0; b < 11; b++) { const off = (b - 5) * 0.95 * s, end = span * (0.72 + 0.28 * ir(b * 5 + 2)), w = (0.5 + ir(b + 13)) * 1.05 * s; x.strokeStyle = css(c, (0.24 + 0.5 * ir(b * 3)) * br); x.lineWidth = w; x.beginPath(); let on = false; for (let i = 0; i <= n; i++) { const v = i / n, a = a0 + end * v, thick = Math.sin(Math.min(1, v * 7) * Math.PI / 2) * lerp(1, 0.42, v), dry = v > 0.55 && ir(b * 7 + ((v * 34) | 0)) < (v - 0.55) * 1.2, rr = R + off * thick + 1.1 * s * Math.sin(a * 3 + 1); const q: V = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; if (dry) { on = false; continue; } if (on) x.lineTo(q[0], q[1]); else { x.moveTo(q[0], q[1]); on = true; } } x.stroke(); }
      x.restore();
      // ink rising off his shoulders like smoke
      const puff = ink ? (this.puffInk ??= soft([10, 6, 8])) : (this.puffVoid ??= soft([58, 40, 108]));
      x.save(); for (let i = 0; i < 5; i++) for (let j = 0; j < 12; j++) { const v = (j / 12 + t * 0.055 * (1 + 0.3 * ir(i)) + ir(i + 7)) % 1, bx = P.S[0] + (i - 3.4) * 5 * s, by = P.S[1] + 6 * s, q = v ** 1.2, px = bx - q * (i * 11 - 8 + 16 * ir(i + 5) + e.v * 80) * s + Math.sin(v * 6 + i * 2 + t * 0.5) * 7 * v * s, py = by - v * (52 + 26 * ir(i + 3) + 12 * e.punch) * s * (1 - 0.4 * Math.min(1, e.v)), r = (3.6 + 7 * v) * s; x.globalAlpha = 0.34 * Math.sin(Math.PI * Math.min(1, v * 1.15 + 0.12)) * (1 - v * 0.5); x.drawImage(puff, px - r, py - r, 2 * r, 2 * r); } x.restore();
    }
    if (this.is('band', 'band-halo')) {
      const [hx, hy] = P.head, R = 20 * s, k = 1 + 0.05 * e.punch, a = smooth01(this.since / 0.8), pw = 0.75 + 0.25 * Math.sin(t * 1.4) * 0.4 + 0.3 * e.punch; x.save(); x.globalAlpha = a;
      let g = x.createRadialGradient(hx, hy, R * 0.4, hx, hy, R * 2.1); g.addColorStop(0, `rgba(255,226,160,${0.42 * pw})`); g.addColorStop(0.45, `rgba(255,206,130,${0.2 * pw})`); g.addColorStop(1, 'rgba(255,200,120,0)'); x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.fillRect(hx - R * 2.2, hy - R * 2.2, R * 4.4, R * 4.4); x.globalCompositeOperation = 'source-over';
      x.strokeStyle = 'rgba(120,70,20,0.35)'; x.lineWidth = 3.4 * s; x.beginPath(); x.arc(hx, hy, R * k, 0, TAU); x.stroke();
      x.lineCap = 'round'; for (let i = 0; i < 3; i++) { const o = t * 0.22 + i * TAU / 3; x.strokeStyle = '#fff3cf'; x.lineWidth = 2.1 * s; x.beginPath(); x.arc(hx, hy, R * k, o, o + TAU / 3 - 0.2); x.stroke(); }
      x.strokeStyle = 'rgba(255,232,180,0.85)'; for (let i = 0; i < 36; i++) { const o = -t * 0.12 + i * TAU / 36, big = i % 3 === 0, l = (big ? 6.5 : 2.6) * (0.75 + 0.7 * e.level * ir(i) + 0.3 * e.punch) * s, r0 = R * k + 3.6 * s; x.lineWidth = (big ? 0.9 : 0.55) * s; x.beginPath(); x.moveTo(hx + Math.cos(o) * r0, hy + Math.sin(o) * r0); x.lineTo(hx + Math.cos(o) * (r0 + l), hy + Math.sin(o) * (r0 + l)); x.stroke(); } x.restore();
    }
    if (this.is('wraps', 'wraps-sigil')) this.circle(x, false);
    if (this.is('wraps', 'wraps-rune')) this.orbit(x, false);
    const c = this.worn.coat?.id; if ((c === 'coat-lastlight' || c === 'aura-duskbearer')) { const q: RGB = c === 'coat-lastlight' ? [255, 220, 150] : [255, 140, 70], cx = P.P[0] - 8, g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, css(q, 0.6)); g.addColorStop(1, css(q, 0)); x.save(); x.globalCompositeOperation = 'lighter'; x.translate(cx, -1); x.scale(58 * s, 6.5 * s); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill(); x.restore(); }
  }
  fxFront(x: C2) {
    const P = this.pts, e = this.env, s = P.s, t = e.reduced ? 1 : e.t;
    if (this.is('scarf', 'scarf-ember') && P.tail[0]) {   // the tail burns: tongues of flame off its last third
      const p = P.tail[0], n = p.length, pw = 0.85 + 0.55 * e.punch + 0.25 * Math.min(1, e.v); x.save(); x.globalCompositeOperation = 'lighter';
      const q = p[n - 2], g = x.createRadialGradient(q[0], q[1], 0, q[0], q[1], 30 * s); g.addColorStop(0, `rgba(255,150,60,${0.5 * pw})`); g.addColorStop(1, 'rgba(255,90,30,0)'); x.fillStyle = g; x.fillRect(q[0] - 30 * s, q[1] - 30 * s, 60 * s, 60 * s);
      for (const [c, k, a] of [[[255, 78, 24], 1, 0.6], [[255, 150, 46], 0.7, 0.75], [[255, 236, 170], 0.36, 0.9]] as [RGB, number, number][]) { x.fillStyle = css(c, a); for (let i = Math.floor(n * 0.5); i < n; i++) for (let j = 0; j < 2; j++) { const u = (i - n * 0.5) / (n * 0.5), o = p[i], h = (5 + 15 * u) * k * pw * s * (0.65 + 0.7 * Math.abs(noise(t * 3.1 + i * 2.3 + j * 7, 2))), w = (1.7 + 1.9 * u) * k * s, lean = (-4 - 5 * e.v + 5 * noise(t * 2.2 + i + j * 5, 6)) * k * s, bx = o[0] + (j - 0.5) * 2.6 * s; x.beginPath(); x.moveTo(bx - w, o[1]); x.quadraticCurveTo(bx - w * 0.9 + lean * 0.3, o[1] - h * 0.5, bx + lean, o[1] - h); x.quadraticCurveTo(bx + w * 0.9 + lean * 0.3, o[1] - h * 0.45, bx + w, o[1]); x.quadraticCurveTo(bx, o[1] + w * 1.1, bx - w, o[1]); x.fill(); } } x.restore();
    }
    if (this.is('coat', 'coat-storm') && this.bolt > 0.03 && P.hem.length) {   // it runs through the cloth and forks, thin as wire
      x.save(); x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round'; x.lineCap = 'round'; const h = P.hem, sd = this.boltSeed, top: V = [P.P[0] - 5 * s, P.P[1] - 16 * s], o = h[sd % h.length], main: V[] = [];
      for (let i = 0; i <= 14; i++) { const u = i / 14; main.push([lerp(top[0], o[0], u) + (ir(sd + i * 5) - 0.5) * (i % 3 ? 5 : 11) * s * Math.sin(u * Math.PI), lerp(top[1], o[1], u) + (ir(sd + i * 7) - 0.5) * 4 * s]); }
      const forks: V[][] = [main]; for (let b = 0; b < 4; b++) { const at = main[3 + ((sd + b * 3) % 10)], a = 1.2 + (ir(sd + b * 11) - 0.3) * 1.9, f: V[] = [at]; let q = at; for (let i = 0; i < 4; i++) { const a1 = a + (ir(sd + b * 17 + i) - 0.5) * 1.5, l = (3 + 4 * ir(sd + b + i * 3)) * s; q = [q[0] + Math.cos(a1) * l, q[1] + Math.sin(a1) * l]; f.push(q); } forks.push(f); }
      forks.forEach((p, i) => { const line = () => { x.beginPath(); p.forEach((q, k) => (k ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.stroke(); }; x.strokeStyle = `rgba(140,100,255,${0.3 * this.bolt})`; x.lineWidth = (i ? 1.8 : 3) * s; line(); x.strokeStyle = `rgba(238,230,255,${0.95 * this.bolt})`; x.lineWidth = (i ? 0.32 : 0.55) * s; line(); }); x.restore(); }
    if (this.is('coat', 'coat-gold') && P.hem.length) { x.save(); x.globalCompositeOperation = 'lighter'; const a = 0.16 + 0.5 * e.bass + 0.06 * Math.sin(t * 1.7), cx = P.P[0], g = x.createRadialGradient(cx, P.P[1] - 14 * s, 0, cx, P.P[1] - 14 * s, 46 * s); g.addColorStop(0, `rgba(255,200,100,${a * 0.5})`); g.addColorStop(1, 'rgba(255,190,90,0)'); x.fillStyle = g; x.fillRect(cx - 46 * s, P.P[1] - 60 * s, 92 * s, 92 * s); x.restore(); }
    if (this.is('wraps', 'wraps-rune')) { this.orbit(x, true); x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; const arms = P.front ? P.arms : P.arms.slice(0, 1); arms.forEach(([E, W], k) => { for (let i = 0; i < 3; i++) { const q = mid(W, E, 0.14 + i * 0.26), a = 0.55 + 0.45 * Math.sin(t * 2.2 - i * 1.1 + k) + 0.5 * e.punch; x.strokeStyle = `rgba(150,80,255,${0.55 * Math.min(1, a)})`; x.lineWidth = 2.2 * s; glyph(x, i + k * 3, q[0], q[1], 2.5 * s, 0.75); x.strokeStyle = `rgba(228,206,255,${Math.min(1, a)})`; x.lineWidth = 0.75 * s; glyph(x, i + k * 3, q[0], q[1], 2.5 * s, 0.75); } }); x.restore(); }
    if (this.is('wraps', 'wraps-sigil')) this.circle(x, true);
    if (this.is('hood', 'hood-lion')) { const a = Math.max(0, this.flare - 0.35) * 1.4; if (a > 0.02) { const [hx, hy] = P.head; x.save(); x.globalCompositeOperation = 'lighter'; const g = x.createRadialGradient(hx, hy, 0, hx, hy, 34 * s); g.addColorStop(0, `rgba(255,190,80,${0.34 * a})`); g.addColorStop(1, 'rgba(255,170,60,0)'); x.fillStyle = g; x.fillRect(hx - 34 * s, hy - 34 * s, 68 * s, 68 * s); x.restore(); } }
    if (this.bits.length) { x.save(); for (const b of this.bits) { const u = b.age / b.life, a = Math.sin(Math.min(1, u * 5) * Math.PI / 2) * (1 - u); x.globalCompositeOperation = b.ink ? 'source-over' : 'lighter'; x.fillStyle = css(b.c, a * (b.ink ? 0.9 : 0.95)); x.beginPath(); x.arc(b.x, b.y, b.r * (b.ink ? 1 - u * 0.5 : 1) * s, 0, 7); x.fill(); } x.restore(); }
  }
  /** marks that circle his forearm; half of the round passes behind it */
  private orbit(x: C2, front: boolean) {
    const P = this.pts, e = this.env, s = P.s, t = e.reduced ? 0.6 : e.t; x.save(); x.lineCap = 'round'; const [E, W] = P.arms[0] ?? [P.C, P.P], c = mid(W, E, 0.42), dx = E[0] - W[0], dy = E[1] - W[1], d = Math.hypot(dx, dy) || 1, n: V = [-dy / d, dx / d], u: V = [dx / d, dy / d];
    for (let i = 0; i < 5; i++) { const a = t * 0.6 + i * TAU / 5, z = Math.sin(a); if ((z > 0) !== front) continue; const R = (20 + 4 * e.punch) * s, q: V = [c[0] + n[0] * Math.cos(a) * R + u[0] * (z * 6 + (i % 2 ? 5 : -5)) * s, c[1] + n[1] * Math.cos(a) * R + u[1] * (z * 6 + (i % 2 ? 5 : -5)) * s], k = 0.45 + 0.55 * (z * 0.5 + 0.5), al = k * (0.8 + 0.4 * e.punch); x.globalCompositeOperation = 'lighter'; x.strokeStyle = `rgba(140,70,255,${0.6 * al})`; x.lineWidth = 2.6 * s; glyph(x, i, q[0], q[1], (2 + 2.6 * k) * s, Math.max(0.35, Math.abs(Math.sin(a)))); x.globalCompositeOperation = 'source-over'; x.strokeStyle = `rgba(232,214,255,${Math.min(1, al)})`; x.lineWidth = 0.85 * s; glyph(x, i, q[0], q[1], (2 + 2.6 * k) * s, Math.max(0.35, Math.abs(Math.sin(a)))); }
    x.restore();
  }
  /** the circle at his feet: it opens when he stands still and closes when he moves */
  private circle(x: C2, front: boolean) {
    const w = this.stillW; if (w < 0.02) return; const e = this.env, s = this.pts.s, t = e.reduced ? 0.4 : e.t, R = 46 * s * (0.6 + 0.4 * smooth01(w)), k = this.pts.front ? 0.24 : 0.17, cy = -1.4 - (this.pts.front ? 0 : 1), from = front ? 0 : Math.PI, al = w * (0.72 + 0.28 * Math.sin(t * 1.6) * 0.5 + 0.4 * e.bass);
    const at = (a: number, r: number): V => [Math.cos(a) * r, cy + Math.sin(a) * r * k], ring = (r: number, lw: number, a: number) => { x.lineWidth = lw * s; x.strokeStyle = `rgba(255,70,88,${a * al})`; x.beginPath(); x.ellipse(0, cy, r, r * k, 0, from, from + Math.PI); x.stroke(); };
    x.save(); x.lineCap = 'round'; x.globalCompositeOperation = 'lighter';
    if (!front) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(255,50,72,${0.42 * al})`); g.addColorStop(0.55, `rgba(255,50,72,${0.13 * al})`); g.addColorStop(1, 'rgba(255,50,72,0)'); x.save(); x.beginPath(); x.rect(-R * 1.4, cy - 60 * s, R * 2.8, 60 * s); x.clip(); x.translate(0, cy); x.scale(R * 1.12, 46 * s); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill(); x.restore(); }
    ring(R, 3.4, 0.3); ring(R, 1.1, 1); ring(R * 0.88, 0.7, 0.9); ring(R * 0.5, 0.8, 0.9);
    const seg = (a: V, b: V, y: number) => { if ((y > cy) === front) { x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); } };
    x.strokeStyle = `rgba(255,150,150,${0.85 * al})`; x.lineWidth = 0.7 * s; for (let i = 0; i < 48; i++) { const a = t * 0.16 + i * TAU / 48, b = at(a, R * (i % 4 ? 0.955 : 0.9)); seg(at(a, R), b, b[1]); }
    x.lineWidth = 0.75 * s; for (let i = 0; i < 7; i++) { const a = -t * 0.24 + i * TAU / 7, b = a + 3 * TAU / 7, n = 10; for (let j = 0; j < n; j++) { const p = at(a, R * 0.86), q = at(b, R * 0.86), m0 = mid(p, q, j / n), m1 = mid(p, q, (j + 1) / n); seg(m0, m1, (m0[1] + m1[1]) / 2); } }
    x.strokeStyle = `rgba(255,214,206,${al})`; for (let i = 0; i < 8; i++) { const a = t * 0.16 + (i + 0.5) * TAU / 8, q = at(a, R * 0.69); if ((q[1] > cy) !== front) continue; x.save(); x.translate(q[0], q[1]); x.scale(1, k * 1.7); x.lineWidth = 0.9 * s; glyph(x, i, 0, 0, 4.2 * s, 1); x.restore(); }
    x.restore();
  }
}
