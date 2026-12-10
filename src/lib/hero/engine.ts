/*
 * The stickman hero's 2D engine: body, skeleton, IK, palettes, the rooftop world, the figure, aura and cloth.
 * Everything draws into the current target (setTarget). Angles are degrees from straight down, positive toward
 * screen right (facing direction), so 90 is forward and 180 is up. Ported from the stickman lab (10 Dec 2026).
 */
export type V = [number, number];
export type Pose = Record<string, number>;
export const D = Math.PI / 180;
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const EZ = {
  lin: (u: number) => u,
  io: (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  out: (u: number) => 1 - Math.pow(1 - u, 3),
  snap: (u: number) => 1 - Math.pow(1 - u, 5),
  heavy: (u: number) => (u < 0.5 ? 8 * u ** 4 : 1 - Math.pow(-2 * u + 2, 4) / 2),
  sine: (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u)
};
export const ez = (f: (u: number) => number, a: number, b: number, t: number) => f(clamp((t - a) / (b - a), 0, 1));
export const dir = (a: number): V => [Math.sin(a * D), Math.cos(a * D)];
export const add = (p: V, v: V, l: number): V => [p[0] + v[0] * l, p[1] + v[1] * l];
export const ang = (dx: number, dy: number) => Math.atan2(dx, dy) / D;
const hx = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mixc = (a: string, b: string, u: number) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], clamp(u, 0, 1))).toString(16).padStart(2, '0')).join(''); };
export const rgba = (h: string, a: number) => { const c = hx(h); return `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`; };
export const hash = (k: number) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const n1 = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), u) * 2 - 1; };
/** critically damped spring toward a target */
export interface Spr { x: number; v?: number }
export const spring = (s: Spr, k: number, tgt: number, dt: number) => { const w = Math.sqrt(k), v = s.v ?? 0; s.v = v + (-k * (s.x - tgt) - 2 * w * v) * dt; s.x += s.v * dt; };

let ctx!: CanvasRenderingContext2D;
export let VP = { x: 0, y: 0, w: 1, h: 1 };
export const setTarget = (c: CanvasRenderingContext2D, w: number, h: number) => { ctx = c; VP = { x: 0, y: 0, w, h }; };
export const view = (x: number, y: number, w: number, h: number) => { VP = { x, y, w, h }; };
export const g = () => ctx;

/* ---------- the Striker body ---------- */
export interface Body { hs: number; neck: number; hc: number; spine: number; sh: number; cw: number; pw: number; ua: number; fa: number; th: number; sl: number; ft: number; aw: number[]; fw: number[]; tw: number[]; sw: number[]; nw: number[]; fist: number; delt: number; quad: number; calf: number }
export const STRIKER: Body = { hs: 0.9, neck: 6, hc: 8.4, spine: 37, sh: 3.5, cw: 20, pw: 11.5, ua: 28.5, fa: 26.5, th: 39.5, sl: 38, ft: 12.5, aw: [7.6, 9, 5.6], fw: [5.8, 7.2, 4.2], tw: [12.4, 13.4, 7.2], sw: [7.2, 8.8, 4.5], nw: [7, 6.2], fist: 5.2, delt: 4.9, quad: 0.25, calf: 0.4 };
export const legLen = (B: Body) => B.th + B.sl;

/* ---------- poses and expressions ---------- */
export const KEYS = ['sp', 'nk', 'hd', 'ua1', 'fa1', 'ua2', 'fa2', 'th1', 'sh1', 'ft1', 'th2', 'sh2', 'ft2'];
export const mk = (a: number[]): Pose => Object.fromEntries(KEYS.map((k, i) => [k, a[i]]));
export const lp = (a: Pose, b: Pose, u: number): Pose => { const o: Pose = {}; for (const k of KEYS) o[k] = lerp(a[k], b[k], u); return o; };
export const PO = {
  presence: mk([181, 183, -3, 9, 18, -11, -3, 8, -1, 92, -10, 2, 88]),
  gather: mk([138, 146, 10, 30, 25, -70, -40, 112, -18, 92, 66, -80, 80]),
  land: mk([124, 134, 0, 10, 0, -100, -130, 88, -2, 92, 0, -95, -100]),
  hero: mk([181, 184, -4, 13, 24, -15, -6, 14, -2, 92, -14, 4, 86]),
  kneel: mk([150, 156, 14, 20, 50, -8, 30, 92, -2, 92, -4, -92, -100])
};
/* open, tilt, brow, browAngle, pupil, mouth, smirk, mouthOpen, head, spine */
export const EX: Record<string, number[]> = {
  calm: [0.46, -3, 0, -4, 0.45, 0.2, 0, 0, -2, 1], focused: [0.52, 9, 0.4, 13, 0.75, 0, 0, 0, 3, 0], determined: [0.56, 12, 0.45, 16, 0.7, -0.2, 0, 0, 5, -2],
  cold: [0.34, 5, 0.55, 6, 0.4, -0.05, 0, 0, 8, 0], smirk: [0.42, 2, 0.2, -6, 0.6, 0.15, 0.9, 0, -3, 1], exhausted: [0.28, -10, 0.25, 10, 0.5, -0.1, 0, 0.35, 14, -8],
  fierce: [0.66, 20, 0.62, 26, 0.28, -0.3, 0, 0.5, 4, -4], satisfied: [0.14, -6, 0, -4, 0, 0.35, 0.2, 0, -8, 3], closed: [0.04, -4, 0, -2, 0, 0.1, 0, 0, -4, 0]
};
export const exMix = (a: string, b: string, u: number) => EX[a].map((v, i) => lerp(v, EX[b][i], u));

/* ---------- skeleton and IK ---------- */
export interface Sk { P: V; C: V; N: V; Hc: V; rot: number; S0: V; E1: V; H1: V; E2: V; H2: V; K1: V; A1: V; T1: V; K2: V; A2: V; T2: V; p: Pose }
export function skel(p: Pose, P: V, B: Body): Sk {
  const C = add(P, dir(p.sp), B.spine), N = add(C, dir(p.nk), B.neck), Hc = add(N, dir(p.nk), B.hc * B.hs), S0 = add(C, dir(p.sp), -B.sh), j = (o: V, a: number, l: number) => add(o, dir(a), l);
  const E1 = j(S0, p.ua1, B.ua), H1 = j(E1, p.fa1, B.fa), E2 = j(S0, p.ua2, B.ua), H2 = j(E2, p.fa2, B.fa);
  const K1 = j(P, p.th1, B.th), A1 = j(K1, p.sh1, B.sl), T1 = j(A1, p.ft1, B.ft), K2 = j(P, p.th2, B.th), A2 = j(K2, p.sh2, B.sl), T2 = j(A2, p.ft2, B.ft);
  return { P, C, N, Hc, rot: 180 - p.nk + p.hd, S0, E1, H1, E2, H2, K1, A1, T1, K2, A2, T2, p };
}
/** two-bone leg IK: thigh and shin angles reaching the ankle, knee forward */
export function ik(P: V, A: V, B: Body): [number, number] {
  const dx = A[0] - P[0], dy = A[1] - P[1], L = clamp(Math.hypot(dx, dy), 1, (B.th + B.sl) * 0.9995), a0 = ang(dx, dy);
  const al = Math.acos(clamp((B.th * B.th + L * L - B.sl * B.sl) / (2 * B.th * L), -1, 1)) / D, th = a0 + al, K = add(P, dir(th), B.th);
  return [th, ang(A[0] - K[0], A[1] - K[1])];
}

/* ---------- realms and light ---------- */
/** The Climb's places: the Streets (Ink), the Rooftops (Dusk), the Spire, the Void, and AURA above everything. */
export type Realm = 'ink' | 'dusk' | 'spire' | 'void' | 'aura';
/** How high he stands in each place: the city towers over the Streets and falls away below the Spire and the Void. */
export const ALT: Record<Realm, number> = { ink: -0.6, dusk: 0, spire: 1.5, void: 2.6, aura: 2.6 };
export const hsl = (h: number, s2: number, l: number) => { const f = (n: number) => { const k = (n + h / 30) % 12, a = s2 * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
export interface Pal { realm: Realm; st: string; sm: string; sl: string; sun: number; sunc: string; far: string; mid: string; near: string; fog: string; fogA: number; rim: string | null; ac: string; fig: string; fig2: string; face: string; win: number; grain: GlobalCompositeOperation; ink: boolean }
const DUSK = {
  night: { st: '#06060c', sm: '#141328', sl: '#3b2c50', sun: 0, far: '#15172a', mid: '#0b0c17', near: '#050508', fog: '#2f2648', rim: '#8a6fa8', ac: '#ff8a3d', win: 1 },
  dusk: { st: '#17162d', sm: '#53304a', sl: '#d0663a', sun: 0.22, far: '#40253a', mid: '#221622', near: '#0a0708', fog: '#7a3d38', rim: '#ffa860', ac: '#ff9a4a', win: 0.25 },
  dawn: { st: '#1b1a33', sm: '#5c3550', sl: '#e07a42', sun: 1, far: '#4a2a36', mid: '#261823', near: '#0b0809', fog: '#8a4a3c', rim: '#ffc27a', ac: '#ffa65a', win: 0 }
};
type G = typeof DUSK.night;
const mixG = (a: G, b: G, u: number): G => { const o = { ...a } as Record<string, string | number>; for (const k of Object.keys(a) as (keyof G)[]) { const x = a[k], y = b[k]; o[k] = typeof x === 'string' ? mixc(x, y as string, u) : lerp(x, y as number, u); } return o as G; };
/** light is earned: the sky warms from night to dawn as the day fills (0..1) */
export function pal(realm: Realm, light: number, grade: 'gold' | 'dawn' | null = null, t = 0): Pal {
  if (realm === 'ink') return { realm, st: '#ddd4c2', sm: '#e7dfcf', sl: '#efe8da', sun: 0.25 + 0.6 * light, sunc: grade === 'gold' ? '#c8902a' : '#c43d2a', far: '#cdc3b0', mid: '#aca291', near: '#2a2520', fog: '#ebe3d4', fogA: 0.55, rim: null, ac: '#c43d2a', fig: '#15120e', fig2: '#4a433a', face: '#efe8da', win: 0, grain: 'multiply', ink: true };
  // AURA: the void, with an aura that cycles through every colour
  if (realm === 'aura') { const v = pal('void', light, null); return { ...v, realm, ac: hsl((t * 40) % 360, 0.85, 0.62), sl: mixc('#0d0d10', hsl((t * 40 + 180) % 360, 0.5, 0.18), light) }; }
  if (realm === 'void') return { realm, st: '#050506', sm: '#08080a', sl: mixc('#0d0d10', '#2a0d10', light), sun: 0, sunc: '#e3323b', far: '#111114', mid: '#0d0d10', near: '#141418', fog: '#08080a', fogA: 0.5, rim: null, ac: grade === 'gold' ? '#ffc45a' : '#e3323b', fig: '#ece6da', fig2: '#8f8a82', face: '#0b0b0d', win: 0, grain: 'overlay', ink: false };
  let gr = light < 0.5 ? mixG(DUSK.night, DUSK.dusk, light * 2) : mixG(DUSK.dusk, DUSK.dawn, (light - 0.5) * 2);
  if (grade === 'dawn') gr = mixG(gr, DUSK.dawn, 0.6);
  if (grade === 'gold') gr = { ...gr, sl: mixc(gr.sl, '#f0a640', 0.5), rim: '#ffd27a', ac: '#ffc45a' };
  // the Spire: the same evening light, thinner and cooler up high, the haze thicker below
  if (realm === 'spire') gr = { ...gr, st: mixc(gr.st, '#0c1022', 0.5), sm: mixc(gr.sm, '#2a2a48', 0.35), far: mixc(gr.far, gr.fog, 0.35), mid: mixc(gr.mid, gr.fog, 0.2) };
  return { realm, ...gr, sunc: '#ffd9a2', fogA: realm === 'spire' ? 0.75 : 0.6, fig: '#050507', fig2: mixc('#050507', gr.fog, 0.3), face: '#ece6da', grain: 'overlay', ink: false };
}

/* ---------- the city ---------- */
let SEED = 11; const rnd = () => (SEED = (SEED * 16807) % 2147483647) / 2147483647;
interface Bld { x: number; w: number; h: number; wins: [number, number, boolean][]; ant: boolean }
const FAR: Bld[] = [], MID: { x: number; w: number; tp: number; tank: boolean; tx: number }[] = [];
for (let x = -2800; x < 2800;) { const w = 24 + rnd() * 62, h = 60 + rnd() * rnd() * 250, wins: [number, number, boolean][] = []; for (let k = 0; k < h / 16; k++) wins.push([rnd(), rnd(), rnd() < 0.14]); FAR.push({ x, w, h, wins, ant: rnd() < 0.2 }); x += w + rnd() * 10; }
for (let x = -2000; x < 2400;) { const w = 70 + rnd() * 90, tp = -6 - rnd() * 46; MID.push({ x, w, tp, tank: rnd() < 0.55, tx: rnd() }); x += w + 4 + rnd() * 22; }
export interface Roof { x0: number; x1: number; y: number }
export interface Prop { t: 'tank' | 'ant' | 'door'; x: number; y: number }
export const WORLD = { roofs: [{ x0: -4000, x1: 4000, y: 0 }] as Roof[], props: [] as Prop[] };
export const ground = (x: number) => { for (const r of WORLD.roofs) if (x >= r.x0 && x <= r.x1) return r.y; return 1e4; };
export interface Cam { x: number; y: number; h: number; r?: number; o?: number }
export function L(c: Cam, p: number) { const k = VP.h / c.h, k0 = VP.h / 300, s = Math.pow(k, p) * Math.pow(k0, 1 - p); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.translate(VP.x + VP.w / 2, VP.y + VP.h / 2); ctx.rotate((c.r ?? 0) * D); ctx.scale(s, s); ctx.translate(-(c.x * p + (c.o ?? 0) * (1 - p)), -(c.y * p)); }
/**
 * The live state of the world, set every frame by the stage: wind bends the palms and antennas, the wires ring,
 * the sun and horizon breathe, the fog thickens with the low end, the city's windows twinkle, the warning lights blink.
 * All of it comes from springs and damped oscillators driven by the music (and a calm breeze when there is none).
 */
export interface Env { t: number; palm: number[]; flut: number; wire: number[]; ant: number; sun: number; glow: number; fog: number; flick: number; blink: number; alt: number; stars: number }
export const CALM: Env = { t: 0, palm: [0, 0, 0, 0], flut: 0, wire: [0, 0], ant: 0, sun: 0, glow: 0, fog: 0, flick: 0, blink: 0, alt: 0, stars: 0 };
/** where the palms stand in the mid layer (x, ground y, scale), for the stage's wind springs */
export const PALMS: [number, number, number][] = [[-330, -20, 1], [430, -30, 1.15], [-60, -40, 0.8], [980, -24, 1]];
export const ANTENNA_X = (): number[] => WORLD.props.filter((p) => p.t === 'ant').map((p) => p.x);
function sky(c: Cam, P: Pal, E: Env) { L(c, 0); const gr = ctx.createLinearGradient(0, -320, 0, 140); gr.addColorStop(0, P.st); gr.addColorStop(0.55, P.sm); gr.addColorStop(1, P.sl); ctx.fillStyle = gr; ctx.fillRect(-4000, -3000, 8000, 6000);
  if (!P.ink) { const r = ctx.createRadialGradient(-10, 70, 0, -10, 70, 420 * (1 + E.glow * 0.12)); r.addColorStop(0, rgba(P.sl, clamp(0.8 + E.glow * 0.35, 0, 1))); r.addColorStop(1, rgba(P.sl, 0)); ctx.fillStyle = r; ctx.fillRect(-900, -500, 1800, 1000); } }
function sun(c: Cam, P: Pal, sx: number, E: Env) { if (P.sun < 0.02) return; L(c, 0.03); const y = lerp(80, 0, P.sun), k = 1 + E.sun * 0.05;
  if (!P.ink) { const r = ctx.createRadialGradient(sx, y, 0, sx, y, 150 * (1 + E.glow * 0.25)); r.addColorStop(0, rgba('#ffcf8f', (0.55 * P.sun + 0.2) * (1 + E.glow * 0.45))); r.addColorStop(1, rgba('#ffcf8f', 0)); ctx.fillStyle = r; ctx.fillRect(sx - 340, y - 340, 680, 680); }
  ctx.fillStyle = rgba(P.sunc, P.ink ? 0.85 : 1); ctx.beginPath(); ctx.arc(sx, y, (P.ink ? 34 : 30) * k, 0, 7); ctx.fill(); }
/** a warning light: a small red lamp; in the light realms it glows */
function lamp(x: number, y: number, a: number, P: Pal, r = 1.3) { if (a < 0.03) return; if (!P.ink) { const g2 = ctx.createRadialGradient(x, y, 0, x, y, r * 7); g2.addColorStop(0, rgba('#ff4a3a', 0.6 * a)); g2.addColorStop(1, rgba('#ff4a3a', 0)); ctx.fillStyle = g2; ctx.fillRect(x - r * 7, y - r * 7, r * 14, r * 14); } ctx.fillStyle = rgba(P.ink ? P.ac : '#ff5a48', 0.35 + 0.65 * a); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
/** Stars at night (by your clock): faint, twinkling on the hats, gone in the light realms */
function stars(c: Cam, P: Pal, E: Env) { if (E.stars < 0.02 || P.ink) return; L(c, 0.05); for (let i = 0; i < 70; i++) { const x = (hash(i * 3.7) - 0.5) * 1400, y = -60 - hash(i * 9.1) * 260, a = E.stars * (0.25 + 0.5 * hash(i)) * (0.7 + 0.3 * Math.sin(E.t * (1 + hash(i * 2) * 3) + i)) * (1 + E.flick * 0.4); ctx.fillStyle = rgba('#ece6da', a); ctx.fillRect(x, y, 1.1, 1.1); } }
function far(c: Cam, P: Pal, lit: number[], E: Env) { L(c, 0.22); ctx.translate(0, E.alt * 70); ctx.fillStyle = P.far; for (const b of FAR) { ctx.fillRect(b.x, 150 - b.h, b.w, 600); if (b.ant) ctx.fillRect(b.x + b.w * 0.5, 150 - b.h - 26, 1.2, 26); }
  /* the city's windows: steady, with some twinkling on the hats and a slow flicker of screens on the mids */
  if (P.win > 0.02) { let i = 0; for (const b of FAR) for (const w of b.wins) if (w[2]) { i++; const tw = hash(i * 1.7), a = 0.75 * P.win * (tw > 0.7 ? 0.7 + 0.5 * E.flick * (0.5 + 0.5 * Math.sin(E.t * (5 + tw * 9) + i)) : tw > 0.55 ? 0.8 + 0.25 * E.flick : 1); ctx.fillStyle = rgba(tw > 0.85 ? '#a9c8ff' : '#ffcf8a', a); ctx.fillRect(b.x + 3 + w[0] * (b.w - 8), 150 - b.h + 6 + w[1] * (b.h - 10), 2, 3); } }
  /* today's progress turns on lights in the windows near him */
  lit.forEach((a, i) => { const b = FAR[(Math.floor(hash(i * 7.3) * 30) + 40) % FAR.length], w = b.wins[i % Math.max(1, b.wins.length)] ?? [0.5, 0.5, true]; ctx.fillStyle = rgba(P.ink ? P.ac : '#ffd9a0', a * (0.9 + 0.15 * E.flick)); ctx.fillRect(b.x + 3 + w[0] * (b.w - 8), 150 - b.h + 6 + w[1] * (b.h - 10), 2.6, 3.6); });
  /* rooftop warning lights blink with the downbeat */
  for (const b of FAR) if (b.ant) lamp(b.x + b.w * 0.5 + 0.6, 150 - b.h - 26, E.blink * (P.realm === 'ink' ? 0.6 : 1), P, 1);
  const gr = ctx.createLinearGradient(0, -120, 0, 170); gr.addColorStop(0, rgba(P.fog, 0)); gr.addColorStop(1, rgba(P.fog, P.fogA * (1 + E.fog * 0.3))); ctx.fillStyle = gr; ctx.fillRect(-5000, -120, 10000, 900); }
/** a palm bent by the wind: the trunk curves, the crown leans and its fronds flutter */
function palm(x: number, y: number, s: number, bend: number, flut: number, t: number, k: number) {
  const tx = x + 18 * s + Math.sin(bend) * 150 * s, ty = y - 150 * s * Math.cos(bend * 0.6);
  ctx.lineWidth = 3.2 * s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 6 * s + Math.sin(bend) * 40 * s, y - 80 * s, tx, ty); ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const fl = Math.sin(t * (6 + i * 0.9) + i * 1.7 + k) * flut * (0.5 + 0.5 * Math.abs(Math.cos((-160 + i * 45) * D)));
    const a = (-160 + i * 45) * D + bend * 0.9 + fl * 0.35, l = (34 + (i % 2) * 10) * s, ex = tx + Math.cos(a) * l, ey = ty + Math.sin(a) * l * 0.55 + Math.abs(Math.cos(a)) * 16 * s * (1 - Math.abs(bend) * 0.8);
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + Math.cos(a) * l * 0.5, ty + Math.sin(a) * l * 0.5 - 8 * s, ex, ey); ctx.quadraticCurveTo(tx + Math.cos(a) * l * 0.5, ty + Math.sin(a) * l * 0.5 - s, tx, ty + 2 * s); ctx.fill();
  }
}
/** a power line between two poles: it sags, and rings like a string when the kick hits */
function wire(x0: number, y0: number, x1: number, y1: number, sag: number, amp: number) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag + amp; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke(); }
function mid(c: Cam, P: Pal, E: Env) { L(c, 0.55); ctx.translate(0, E.alt * 130); ctx.fillStyle = P.mid; ctx.strokeStyle = P.mid; for (const b of MID) { ctx.fillRect(b.x, b.tp, b.w, 700); if (b.tank) { const tx = b.x + 8 + b.tx * (b.w - 30); ctx.fillRect(tx, b.tp - 22, 20, 22); ctx.beginPath(); ctx.ellipse(tx + 10, b.tp - 22, 10, 2.5, 0, 0, 7); ctx.fill(); } }
  PALMS.forEach(([x, y, s], i) => palm(x, y, s, E.palm[i] ?? 0, E.flut, E.t, i * 2.3));
  ctx.lineWidth = 0.9; wire(-1400, -130, 1400, -120, 65, E.wire[0] ?? 0); ctx.lineWidth = 0.7; wire(-1400, -122, 1400, -112, 58, (E.wire[1] ?? 0) * 0.8);
  const gr = ctx.createLinearGradient(0, -80, 0, 140); gr.addColorStop(0, rgba(P.fog, 0)); gr.addColorStop(1, rgba(P.fog, P.fogA * 0.55 * (1 + E.fog * 0.3))); ctx.fillStyle = gr; ctx.fillRect(-5000, -80, 10000, 900); }
function near(c: Cam, P: Pal, E: Env) { L(c, 1); ctx.fillStyle = P.near; for (const r of WORLD.roofs) { ctx.fillRect(r.x0, r.y, r.x1 - r.x0, 1200); ctx.fillRect(r.x0 - 3, r.y - 3, r.x1 - r.x0 + 6, 3); }
  for (const p of WORLD.props) { if (p.t === 'tank') { ctx.fillRect(p.x - 14, p.y - 26, 28, 26); ctx.beginPath(); ctx.ellipse(p.x, p.y - 26, 14, 3.5, 0, 0, 7); ctx.fill(); }
    else if (p.t === 'ant') { /* a thin mast flexes in the wind: its top moves most */ const lean = E.ant, top: V = [p.x + lean * 120, p.y - 120 + Math.abs(lean) * 8]; ctx.strokeStyle = P.near; ctx.lineWidth = 1.8; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(p.x + 0.9, p.y); ctx.quadraticCurveTo(p.x + 0.9, p.y - 70, top[0] + 0.9, top[1]); ctx.stroke();
      ([[-98, 34], [-108, 26], [-116, 18]] as const).forEach(([y, w]) => { const u = -y / 120, xo = lean * 120 * u * u; ctx.fillRect(p.x + 1 - w / 2 + xo, p.y + y, w, 1.4); }); ctx.fillStyle = P.near; lamp(top[0] + 0.9, top[1] - 1, E.blink, P, 1.6); ctx.fillStyle = P.near; } } }
export function world(c: Cam, P: Pal, lit: number[] = [], sunX = -10, E: Env = CALM) { sky(c, P, E); stars(c, P, E); sun(c, P, sunX, E); far(c, P, lit, E); mid(c, P, E); near(c, P, E); }

/**
 * The Drift: the pull of the easy way, a haze rising from the streets. Your streak keeps it below (level 0); a broken
 * one lets it rise to the roof's edge (level 1). Ink: wet smudges. Dusk and the Spire: a warm haze that glows like a
 * screen at 1 am. Void and AURA: static.
 */
export function drift(c: Cam, P: Pal, level: number, t: number, quality = 1) {
  if (level < 0.02) return;
  L(c, 1); const top = 8 + (1 - level) * 150, h = 260, x0 = c.x - 500, w = 1000;
  const base = P.ink ? '#1c1814' : P.realm === 'void' || P.realm === 'aura' ? '#9aa0b8' : '#c9b6ff';
  const g2 = ctx.createLinearGradient(0, top, 0, top + h * 0.6); g2.addColorStop(0, rgba(base, 0)); g2.addColorStop(1, rgba(base, (P.ink ? 0.55 : 0.28) * level)); ctx.fillStyle = g2; ctx.fillRect(x0, top, w, h);
  const n = Math.round(14 * quality);
  if (P.ink) { for (let i = 0; i < n; i++) { const x = x0 + ((hash(i * 4.1) * w + t * (6 + hash(i) * 8)) % w), y = top + 20 + hash(i * 7.7) * 90 - Math.sin(t * 0.4 + i) * 6, r = 14 + hash(i * 2.2) * 30; const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(base, 0.45 * level)); gr.addColorStop(1, rgba(base, 0)); ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2); } }
  else if (P.realm === 'void' || P.realm === 'aura') { for (let i = 0; i < n * 3; i++) { const f = Math.floor(t * 12); if (hash(i * 3.3 + f) > 0.55) continue; const y = top + hash(i * 5.1 + f) * h * 0.7, x = x0 + hash(i * 1.9 + f) * w; ctx.fillStyle = rgba(base, (0.08 + 0.25 * hash(i + f)) * level); ctx.fillRect(x, y, 20 + hash(i * 8.3 + f) * 120, 0.8); } }
  else { for (let i = 0; i < n; i++) { const y = top + 10 + i * 9 + Math.sin(t * 0.3 + i * 1.7) * 5, a = 0.06 * level * (0.6 + 0.4 * Math.sin(t * 0.5 + i)); ctx.fillStyle = rgba(base, a); ctx.beginPath(); ctx.ellipse(x0 + w / 2 + Math.sin(t * 0.07 + i) * 120, y, w * 0.6, 5 + hash(i) * 6, 0, 0, 7); ctx.fill(); } }
}
/** Rain: streaks that lean with the wind and splash on the roof */
export interface Drop { x: number; y: number; v: number }
export function rain(drops: Drop[], P: Pal, wind: number, a: number) {
  if (a < 0.02) return; ctx.strokeStyle = rgba(P.ink ? '#4a433a' : P.rim ?? '#b8c0d0', 0.35 * a); ctx.lineWidth = 0.6; ctx.beginPath();
  for (const d of drops) { const dx = wind * 0.012; ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - dx * 6, d.y - 9); } ctx.stroke();
}
let GRAIN: CanvasPattern | null = null;
function grainPat() { if (GRAIN) return GRAIN; const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d')!, d = x.createImageData(256, 256); let s = 7; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = (s / 2147483647) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); GRAIN = ctx.createPattern(cv, 'repeat'); return GRAIN; }
export function finish(P: Pal, t: number, o: { vig?: number; bars?: number; grain?: boolean } = {}) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); const gr = ctx.createRadialGradient(VP.x + VP.w / 2, VP.y + VP.h / 2, Math.min(VP.w, VP.h) * 0.3, VP.x + VP.w / 2, VP.y + VP.h / 2, Math.hypot(VP.w, VP.h) * 0.6); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${o.vig ?? (P.ink ? 0.25 : 0.6)})`); ctx.fillStyle = gr; ctx.fillRect(VP.x, VP.y, VP.w, VP.h);
  if (o.grain !== false) { const pat = grainPat(); if (pat) { ctx.save(); ctx.globalCompositeOperation = P.grain; ctx.globalAlpha = P.ink ? 0.12 : 0.085; const f = Math.floor(t * 24); ctx.translate(VP.x - Math.floor(hash(f) * 256), VP.y - Math.floor(hash(f + 7) * 256)); ctx.fillStyle = pat; ctx.fillRect(0, 0, VP.w + 256, VP.h + 256); ctx.restore(); } }
  if (o.bars) { const b = VP.h * o.bars; ctx.fillStyle = '#000'; ctx.fillRect(VP.x, VP.y, VP.w, b); ctx.fillRect(VP.x, VP.y + VP.h - b, VP.w, b); }
}

/* ---------- drawing the figure ---------- */
export function limb(a: V, b: V, w1: number, wm: number, w2: number, bias = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-3, ux = dx / l, uy = dy / l, nx = -uy, ny = ux, th = Math.atan2(ny, nx), h1 = w1 / 2, h2 = w2 / 2, hm = wm / 2;
  const cl = 2 * hm * (1 + bias) - 0.5 * (h1 + h2), cr = 2 * hm * (1 - bias) - 0.5 * (h1 + h2), mx = a[0] + ux * l * 0.45, my = a[1] + uy * l * 0.45;
  ctx.beginPath(); ctx.moveTo(a[0] + nx * h1, a[1] + ny * h1); ctx.quadraticCurveTo(mx + nx * cl, my + ny * cl, b[0] + nx * h2, b[1] + ny * h2); ctx.arc(b[0], b[1], h2, th, th + Math.PI, true);
  ctx.quadraticCurveTo(mx - nx * cr, my - ny * cr, a[0] - nx * h1, a[1] - ny * h1); ctx.arc(a[0], a[1], h1, th + Math.PI, th, true); ctx.fill();
}
function torso(a: V, b: V, w1: number, w2: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux, th = Math.atan2(ny, nx);
  ctx.beginPath(); ctx.moveTo(b[0] + nx * w2 / 2, b[1] + ny * w2 / 2); ctx.quadraticCurveTo(b[0] + ux * w2 * 0.22, b[1] + uy * w2 * 0.22, b[0] - nx * w2 / 2, b[1] - ny * w2 / 2);
  ctx.bezierCurveTo(b[0] - nx * w2 * 0.47 - ux * l * 0.36, b[1] - ny * w2 * 0.47 - uy * l * 0.36, a[0] - nx * w1 * 0.36 + ux * l * 0.42, a[1] - ny * w1 * 0.36 + uy * l * 0.42, a[0] - nx * w1 / 2, a[1] - ny * w1 / 2);
  ctx.arc(a[0], a[1], w1 / 2, th + Math.PI, th, true);
  ctx.bezierCurveTo(a[0] + nx * w1 * 0.36 + ux * l * 0.42, a[1] + ny * w1 * 0.36 + uy * l * 0.42, b[0] + nx * w2 * 0.47 - ux * l * 0.36, b[1] + ny * w2 * 0.47 - uy * l * 0.36, b[0] + nx * w2 / 2, b[1] + ny * w2 / 2); ctx.fill();
}
export const dot = (p: V, r: number) => { ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill(); };
export function rr(x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); }
function fist(h: V, e: V, s: number) { const a = Math.atan2(h[1] - e[1], h[0] - e[0]); ctx.save(); ctx.translate(h[0], h[1]); ctx.rotate(a); rr(-s * 0.3, -s * 0.52, s * 1.05, s * 1.04, s * 0.34); ctx.fill(); ctx.restore(); }
function foot(A: V, T: V) { const dx = T[0] - A[0], dy = T[1] - A[1], l = Math.hypot(dx, dy) || 1, u: V = [dx / l, dy / l]; limb(add(A, u, -2.6), T, 5.6, 5.6, 3.2, 0); }
const JAW: V[] = [[-6.6, 6.2], [-9.2, 0.5], [-8.1, -6.6], [-2.6, -10.6], [4.2, -9.6], [8.2, -4.8], [9.3, 0.2], [8.9, 4], [7.6, 7.9], [4.6, 10.1], [0.6, 9.4], [-3.2, 8]];
function headPath() { const P = JAW, n = P.length; ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); for (let i = 0; i < n; i++) { const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n]; ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]); } ctx.closePath(); }
const HL = [2.6, 5.4, 8.2, 9, 6.4, 3.4];
function hair(lift: number, wind: number) { const pt = (a: number, r: number): V => [8.9 * r * Math.cos(a * D), -0.3 + 10.3 * r * Math.sin(a * D)], o: V[] = [pt(-48, 0.96)];
  HL.forEach((l, k) => { const a = -66 - k * 25, ln = l + lift * (1.2 + k * 0.5), q = pt(a, 1), d = (a - 58 + k * 4) * D; o.push([q[0] + Math.cos(d) * ln + wind * (0.4 + k * 0.25), q[1] + Math.sin(d) * ln + Math.abs(wind) * 0.15 * k]); o.push(pt(a - 7, 0.98)); });
  o.push(pt(-214, 0.9), [0, 0]); ctx.beginPath(); o.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill(); }
function eye(cx: number, cy: number, w: number, h: number, e: number[], side: number, fl: string, P: Pal) {
  const [op, ti, br, ba, pu] = e, t = Math.tan(ti * D) * w * 0.5, yl = side > 0 ? -t * 0.45 : t, yr = side > 0 ? t : -t * 0.45, hh = h * Math.max(op, 0.05);
  ctx.fillStyle = fl; ctx.beginPath(); ctx.moveTo(cx - w / 2, cy + yl); ctx.quadraticCurveTo(cx, cy - hh * 1.5, cx + w / 2, cy + yr); ctx.quadraticCurveTo(cx, cy + hh * 0.9, cx - w / 2, cy + yl); ctx.fill();
  if (pu > 0 && op > 0.25) { ctx.fillStyle = P.fig; dot([cx + side * 0.4, cy - hh * 0.12], 0.42 + pu * 0.36); }
  const by = cy - hh * 1.25 + br * hh * 1.15, ex = w * 0.8, dy = Math.tan(ba * D * (side > 0 ? 1 : -1)) * ex; ctx.fillStyle = P.fig; ctx.beginPath(); ctx.moveTo(cx - ex, by - dy); ctx.lineTo(cx + ex, by + dy); ctx.lineTo(cx + ex, by - 20); ctx.lineTo(cx - ex, by - 20); ctx.fill();
}
function face(e: number[], P: Pal, glow: number) {
  const fl = glow > 0 ? mixc(P.face, P.ac, glow) : P.face; eye(4, -0.4, 4.6, 2.5, e, 1, fl, P); eye(8.3, -0.7, 2.5, 2, e, -1, fl, P);
  const mo = e[5], sk = e[6], mop = e[7], m0 = 4.2, m1 = 8.1, yy = 6.4, yl = yy - mo * 0.6, yr = yy - sk * 1.3 - mo * 0.6;
  if (mop > 0.05) { ctx.fillStyle = fl; ctx.beginPath(); ctx.moveTo(m0, yl); ctx.quadraticCurveTo((m0 + m1) / 2, yy - mop * 1.2 + mo, m1, yr); ctx.quadraticCurveTo((m0 + m1) / 2, yy + mop * 2.6, m0, yl); ctx.fill(); return; }
  const ma = clamp(Math.abs(mo) * 2.2 + sk * 0.9, 0, 0.8); if (ma < 0.2) return; ctx.strokeStyle = rgba(fl, ma); ctx.lineWidth = 0.42; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(m0, yl); ctx.quadraticCurveTo((m0 + m1) / 2, yy + mo * 1.4, m1, yr); ctx.stroke();
}
export interface FigOpts { flat?: string; glow?: number; lift?: number; wind?: number; eyeGlow?: number; eyeCol?: string; under?: () => void; mid?: () => void }
function head(sk: Sk, e: number[], P: Pal, col: string, o: FigOpts, B: Body) {
  ctx.save(); ctx.translate(sk.Hc[0], sk.Hc[1]); ctx.rotate(sk.rot * D); ctx.scale(B.hs, B.hs); ctx.fillStyle = col; headPath(); ctx.fill(); hair(o.lift ?? 0, o.wind ?? 0);
  if (!o.flat) { ctx.save(); headPath(); ctx.clip(); face(e, P, o.glow ?? 0); ctx.restore();
    if ((o.eyeGlow ?? 0) > 0) { ctx.globalCompositeOperation = 'lighter'; const eg = o.eyeGlow ?? 0, c = o.eyeCol ?? P.ac; ([[4, -0.4, 1], [8.3, -0.7, 0.7]] as const).forEach(([x, y, s]) => { const gr = ctx.createRadialGradient(x, y, 0, x, y, 6 * s); gr.addColorStop(0, rgba(c, 0.9 * eg)); gr.addColorStop(0.25, rgba(c, 0.35 * eg)); gr.addColorStop(1, rgba(c, 0)); ctx.fillStyle = gr; ctx.fillRect(x - 10, y - 10, 20, 20); }); ctx.globalCompositeOperation = 'source-over'; } }
  ctx.restore();
}
export function figure(sk: Sk, B: Body, e: number[], P: Pal, o: FigOpts = {}) {
  const c1 = o.flat ?? P.fig, c2 = o.flat ?? P.fig2;
  ctx.fillStyle = c2; limb(sk.P, sk.K2, B.tw[0], B.tw[1], B.tw[2], -B.quad); limb(sk.K2, sk.A2, B.sw[0], B.sw[1], B.sw[2], B.calf); foot(sk.A2, sk.T2);
  dot(add(sk.S0, dir(sk.p.ua2), 1.2), B.delt * 0.92); limb(sk.S0, sk.E2, B.aw[0], B.aw[1], B.aw[2]); limb(sk.E2, sk.H2, B.fw[0], B.fw[1], B.fw[2]); fist(sk.H2, sk.E2, B.fist * 0.95);
  ctx.fillStyle = c1; if (o.under) { o.under(); ctx.fillStyle = c1; } torso(sk.P, sk.C, B.pw, B.cw);
  { const ul = Math.hypot(sk.P[0] - sk.C[0], sk.P[1] - sk.C[1]) || 1; limb([sk.C[0] + ((sk.P[0] - sk.C[0]) / ul) * 2, sk.C[1] + ((sk.P[1] - sk.C[1]) / ul) * 2], sk.N, B.nw[0], (B.nw[0] + B.nw[1]) / 2, B.nw[1]); }
  limb(sk.P, sk.K1, B.tw[0], B.tw[1], B.tw[2], -B.quad); limb(sk.K1, sk.A1, B.sw[0], B.sw[1], B.sw[2], B.calf); foot(sk.A1, sk.T1);
  if (o.mid) { o.mid(); ctx.fillStyle = c1; } head(sk, e, P, c1, o, B); ctx.fillStyle = c1; dot(add(sk.S0, dir(sk.p.ua1), 1.4), B.delt); limb(sk.S0, sk.E1, B.aw[0], B.aw[1], B.aw[2]); limb(sk.E1, sk.H1, B.fw[0], B.fw[1], B.fw[2]); fist(sk.H1, sk.E1, B.fist);
}
/** rim light: the figure offset toward the light in the rim colour, then the figure */
export function lit(sk: Sk, B: Body, e: number[], P: Pal, o: FigOpts = {}, amt = 0.8) { if (P.rim) { ctx.save(); ctx.translate(amt, -amt * 0.55); figure(sk, B, e, P, { flat: P.rim, lift: o.lift, wind: o.wind }); ctx.restore(); } figure(sk, B, e, P, o); }
export function aura(sk: Sk, P: Pal, lvl: number, t: number, col = P.ac) {
  if (lvl < 0.03) return; const cx = (sk.P[0] + sk.Hc[0]) / 2, cy = (sk.P[1] + sk.Hc[1]) / 2 + 6, ry = Math.hypot(sk.Hc[0] - sk.P[0], sk.Hc[1] - sk.P[1]) * 0.95 + 16, rx = 22 + lvl * 7;
  ctx.save(); ctx.globalCompositeOperation = P.ink ? 'multiply' : 'lighter';
  ([[1, 0.13], [0.74, 0.18], [0.46, 0.26]] as const).forEach(([sc, al], k) => { ctx.beginPath(); for (let i = 0; i < 46; i++) { const th = (i / 46) * 2 * Math.PI, up = Math.max(0, -Math.sin(th)), sp = (i % 2 ? 1 : 0.22) * Math.pow(up, 1.7) * (9 + 24 * lvl) * (0.55 + 0.45 * Math.sin(t * 11 + i * 1.9 + k * 2.3)) * sc, x = cx + Math.cos(th) * (rx * sc + sp * 0.16), y = cy + Math.sin(th) * ry * sc - sp; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.closePath();
    const gr = ctx.createRadialGradient(cx, cy + ry * 0.2, 0, cx, cy, ry * sc * 1.25 + 24 * lvl), A = al * lvl * (P.ink ? 0.7 : 1); gr.addColorStop(0, rgba(col, A * 1.4)); gr.addColorStop(0.55, rgba(col, A)); gr.addColorStop(1, rgba(col, 0)); ctx.fillStyle = gr; ctx.fill(); });
  ctx.restore();
}
export function motes(cx: number, base: number, t: number, lvl: number, col: string, n = 30, spread = 74, rise = 200, sz = 1, additive = true, drift = 0) {
  ctx.save(); if (additive) ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < n; i++) { const sp = 20 + hash(i * 7.7) * 40, pr = ((t * sp) / rise + hash(i * 3.1)) % 1, x = cx + (hash(i * 5.3) - 0.5) * spread + Math.sin(t * 1.4 + i) * 7 + drift * pr * pr, y = base - pr * rise; ctx.fillStyle = rgba(col, lvl * (1 - pr) * 0.85); ctx.fillRect(x, y, sz, 2.8 * sz); } ctx.restore();
}

/* ---------- cloth: a verlet chain pinned at one end (the scarf) ---------- */
export interface Chain { p: { x: number; y: number; px: number; py: number }[]; seg: number; t: number }
export const chain = (n: number, seg: number): Chain => ({ p: Array.from({ length: n }, (_, i) => ({ x: -i * seg, y: i * 0.5, px: -i * seg, py: i * 0.5 })), seg, t: 0 });
export function stepChain(ch: Chain, pin: V, dt: number, wind: V, grav = 760, iters = 5) {
  const p = ch.p; ch.t += dt; const fm = Math.hypot(wind[0], wind[1]) * 0.7; p[0].x = p[0].px = pin[0]; p[0].y = p[0].py = pin[1];
  for (let i = 1; i < p.length; i++) { const q = p[i], vx = (q.x - q.px) * 0.985, vy = (q.y - q.py) * 0.985; q.px = q.x; q.py = q.y; q.x += vx + wind[0] * dt * dt * (1 + i * 0.12); q.y += vy + (grav + wind[1] + fm * Math.sin(ch.t * 11 - i * 0.85)) * dt * dt; }
  for (let k = 0; k < iters; k++) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4, f = (d - ch.seg) / d; if (i === 1) { b.x -= dx * f; b.y -= dy * f; } else { a.x += dx * f * 0.5; a.y += dy * f * 0.5; b.x -= dx * f * 0.5; b.y -= dy * f * 0.5; } }
}
export function scarf(ch: Chain, col: string, burn?: string) {
  const p = ch.p, n = p.length, Lft: V[] = [], R: V[] = [];
  for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, w = lerp(5.2, 1.1, i / (n - 1)) / 2; Lft.push([p[i].x - (dy / d) * w, p[i].y + (dx / d) * w]); R.push([p[i].x + (dy / d) * w, p[i].y - (dx / d) * w]); }
  if (burn) { const gr = ctx.createLinearGradient(p[0].x, p[0].y, p[n - 1].x, p[n - 1].y); gr.addColorStop(0, col); gr.addColorStop(0.55, col); gr.addColorStop(1, burn); ctx.fillStyle = gr; } else ctx.fillStyle = col;
  ctx.beginPath(); Lft.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]); ctx.closePath(); ctx.fill();
  const h = Math.floor(n / 2); ctx.beginPath(); for (let i = h; i < n; i++) { const k = (i - n / 2) / (n / 2); if (i === h) ctx.moveTo(p[i].x, p[i].y); else ctx.lineTo(p[i].x + k * 2.5, p[i].y + k * 4.5); } for (let i = n - 1; i >= h; i--) { const k = (i - n / 2) / (n / 2); ctx.lineTo(p[i].x + k * 2.5 + 1.6 * (1 - k), p[i].y + k * 4.5 + 1.4 * (1 - k)); } ctx.fill();
}
export function collar(sk: Sk, col: string) { ctx.fillStyle = col; const m: V = [lerp(sk.C[0], sk.N[0], 0.55), lerp(sk.C[1], sk.N[1], 0.55)]; limb([lerp(sk.C[0], sk.N[0], 0.1), lerp(sk.C[1], sk.N[1], 0.1)], m, 10.5, 10, 8.6); }
