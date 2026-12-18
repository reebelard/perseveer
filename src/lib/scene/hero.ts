/**
 * The hero: one smooth silhouette drawn on his skeleton, and the physics that move it.
 * Angles in degrees; 0 points straight down, positive swings toward his front (he faces +x); 180 is straight up.
 * Lengths in body units (84 to a metre).
 */
import { type C2, type V, lerp, clamp, smooth01, smooth, setSeed, rr } from './paint';
import { Spring, noise, G } from './physics';

/** `bd`: the chest's bend from the lower back (degrees, + toward his front); absent = a straight spine */
/** pt: pointing at the camera (0..1, the won-day talk). optional finer bones: bd chest bend; s1/s2 shoulder lift and c1/c2 shoulder reach (the clavicles); h1/h2 wrist bend; g1/g2 finger curl (0 open, 1 fist) */
export interface Pose { pt?: number; bd?: number; s1?: number; s2?: number; c1?: number; c2?: number; h1?: number; h2?: number; g1?: number; g2?: number; px: number; py: number; sp: number; nk: number; look: number; ua1: number; fa1: number; ua2: number; fa2: number; th1: number; sh1: number; ft1: number; th2: number; sh2: number; ft2: number; rot: number }
/** what the body's soft parts and face are doing this frame: eye light, open jaw and set brow, each 0 to 1 */
export interface Soft { curl: V; cloth: number; eye?: number; jaw?: number; brow?: number }
/** What he wears from the shop, as colours: drawn as cloth over the silhouette, in the body's own depth order. */
export interface Outfit { band?: string; hood?: string; scarf?: string; coat?: string; wraps?: string; shoes?: string; sway?: number }
/** cloth on a figure in shadow: the item's colour pulled toward the ink, so it reads as worn, not pasted on */
export function shade(hex: string, k = 0.34) { const n = parseInt(hex.slice(1), 16), f = (c: number, i: number) => Math.round(c * (1 - k) + [14, 8, 12][i] * k);
  return `rgb(${f(n >> 16, 0)},${f((n >> 8) & 255, 1)},${f(n & 255, 2)})`; }
const HOOD: V[] = [[-10.6, 7.5], [-12.2, 0], [-10.4, -7.6], [-4.6, -12.6], [2.2, -13], [7.4, -10.2], [9.6, -6.4], [7.0, -6.6], [3.6, -9.2], [-1.6, -9.6], [-6, -7], [-7.6, -1.4], [-6.6, 5.8]];
type Fine = 'bd' | 's1' | 's2' | 'c1' | 'c2' | 'h1' | 'h2' | 'g1' | 'g2';
const FINE: Fine[] = ['bd', 's1', 's2', 'c1', 'c2', 'h1', 'h2', 'g1', 'g2'];
type AngKey = Exclude<keyof Pose, Fine | 'pt' | 'px' | 'py' | 'rot'>;
const ANG: AngKey[] = ['sp', 'nk', 'look', 'ua1', 'fa1', 'ua2', 'fa2', 'th1', 'sh1', 'ft1', 'th2', 'sh2', 'ft2'];
export const B = { spine: 37, neck: 6.5, ua: 27, fa: 25, th: 39.5, sl: 38, sole: 6.2 };
export const FIG = '#0e080c', FIG2 = '#1b1018';

const D = Math.PI / 180;
const at = (o: V, a: number, l: number): V => [o[0] + Math.sin(a * D) * l, o[1] + Math.cos(a * D) * l];
const vadd = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k];
const ang = (dx: number, dy: number) => Math.atan2(dx, dy) / D;
const wrap = (a: number) => ((a % 360) + 540) % 360 - 180;

const DEF: Record<Fine, number> = { bd: 0, s1: 0, s2: 0, c1: 0, c2: 0, h1: 0, h2: 0, g1: 1, g2: 1 };
/** blend two poses: angles take the short way round, so nothing ever spins the long way */
export function mix(a: Pose, b: Pose, u: number): Pose {
  const o = { ...a };
  for (const k of ANG) { const d = ((b[k] - a[k] + 540) % 360) - 180; o[k] = a[k] + d * u; }
  o.px = lerp(a.px, b.px, u); o.py = lerp(a.py, b.py, u); o.rot = lerp(a.rot, b.rot, u); for (const k of FINE) if (a[k] !== undefined || b[k] !== undefined) o[k] = lerp(a[k] ?? DEF[k], b[k] ?? DEF[k], u); return o;
}
/** two bones reaching a target; bend 1 puts the middle joint forward (knees), -1 backward (elbows) */
export function ik2(root: V, T: V, l1: number, l2: number, bend: number): [number, number] {
  const dx = T[0] - root[0], dy = T[1] - root[1], L = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 0.5, (l1 + l2) * 0.999), a0 = ang(dx, dy);
  const al = Math.acos(clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1)) / D, a1 = a0 + bend * al, M = at(root, a1, l1);
  return [a1, ang(T[0] - M[0], T[1] - M[1])];
}
export const ik = (Hp: V, A: V) => ik2(Hp, A, B.th, B.sl, 1);
export function joints(p: Pose) {
  // two-part spine: the lower back follows sp, the chest bends from its middle by bd
  const P: V = [p.px, p.py], u = at([0, 0], p.sp, 1), n: V = [-u[1], u[0]], u2 = at([0, 0], p.sp + (p.bd ?? 0), 1), n2: V = [-u2[1], u2[0]];
  const M = vadd(P, u, B.spine * 0.45), C = vadd(M, u2, B.spine * 0.55), S0 = vadd(C, u2, -3.5), N = vadd(C, at([0, 0], p.nk, 1), B.neck);
  const SF = vadd(vadd(S0, n2, 6.8 + (p.c1 ?? 0)), u2, p.s1 ?? 0), SB = vadd(vadd(S0, n2, -7.4 + (p.c2 ?? 0)), u2, p.s2 ?? 0), HF: V = [P[0] + 2.8, P[1]], HB: V = [P[0] - 3.2, P[1]];
  const E1 = at(SF, p.ua1, B.ua), W1 = at(E1, p.fa1, B.fa), E2 = at(SB, p.ua2, B.ua), W2 = at(E2, p.fa2, B.fa);
  const K1 = at(HF, p.th1, B.th), A1 = at(K1, p.sh1, B.sl), K2 = at(HB, p.th2, B.th), A2 = at(K2, p.sh2, B.sl);
  return { P, u, n, u2, n2, M, C, S0, N, SF, SB, HF, HB, E1, W1, E2, W2, K1, A1, K2, A2 };
}
export function grounded(p: Pose): Pose { const j = joints({ ...p, px: 0, py: 0 }); return { ...p, py: -(Math.max(j.A1[1], j.A2[1]) + B.sole) }; }
export const headCenter = (p: Pose, j = joints(p)) => at(j.N, p.nk - p.look, 9.2);

/* ---------- drawing ---------- */
function limb(x: C2, a: V, b: V, w0: number, w1: number, w2: number, front = 0, back = 0, t = 0.42) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: V = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: V = [d[1], -d[0]];
  const m = vadd(a, d, L * t), q = vadd(a, d, L * 0.82);
  x.beginPath(); smooth(x, [vadd(a, n, w0 / 2), vadd(m, n, w1 / 2 + front), vadd(q, n, (w1 + w2) / 4), vadd(b, n, w2 / 2), vadd(b, d, w2 * 0.35), vadd(b, n, -w2 / 2), vadd(q, n, -(w1 + w2) / 4), vadd(m, n, -w1 / 2 - back), vadd(a, n, -w0 / 2), vadd(a, d, -w0 * 0.3)]); x.fill();
}
const SHOE: V[] = [[-4.6, -2.5], [-1, -4.2], [5, -2.6], [10.5, 1.2], [12.6, 4.4], [11, 6.2], [-4.8, 6.2], [-5.8, 2.5]];
/** draw him with the context in his space (units, root on the ground at 0,0); returns key points in device px for the cloth */
export function drawHero(x: C2, p: Pose, soft: Soft, o: Outfit = {}) {
  const k = joints(p), { P, u, n, u2, n2, C, S0, N } = k, cl = soft.cloth;
  x.save();
  if (p.rot) { const piv = vadd(P, u, 15); x.translate(piv[0], piv[1]); x.rotate(p.rot * D); x.translate(-piv[0], -piv[1]); }
  const shoe = (A: V, ft: number) => { x.save(); x.translate(A[0], A[1]); x.rotate(-ft * D); x.beginPath(); smooth(x, SHOE); x.fill();
    if (o.shoes) { const f = x.fillStyle; x.fillStyle = shade(o.shoes, 0.22); x.beginPath(); smooth(x, SHOE.map(([a, b]): V => [a * 0.94 + 0.4, b * 0.9 - 0.4])); x.fill(); x.fillStyle = f; } x.restore(); };
  const leg = (Hp: V, K: V, A: V, ft: number, col: string) => { x.fillStyle = col;
    limb(x, Hp, K, 12.4, 13.6, 11, 1.2, 1.4 + cl * 1.3, 0.4); limb(x, K, vadd(A, [0, -2.5]), 12.2, 11.6, 8.4, 0.3, 1.4 + cl * 1.8, 0.3);
    const sd = ang(A[0] - K[0], A[1] - K[1]); x.save(); x.translate(A[0], A[1]); x.rotate(-sd * D); x.beginPath(); x.ellipse(0.4 - cl * 1.1, -3.4, 6.4 + cl * 0.6, 3.6, 0, 0, 7); x.fill();
    x.beginPath(); x.arc(-4.6 - cl * 1.4, -8.5, 1.8 + cl * 0.5, 0, 7); x.fill(); x.restore();
    const kd = (ang(K[0] - Hp[0], K[1] - Hp[1]) + sd) / 2; x.save(); x.translate(K[0], K[1]); x.rotate(-kd * D); x.beginPath(); x.arc(-5.4 - cl, 3.5, 2.1 + cl * 0.4, 0, 7); x.fill(); x.restore();
    shoe(A, ft); };
  /**
   * The hand as one smooth outline that morphs between a relaxed open hand (fingers gently curled, thumb along the
   * front, small notches where the fingertips separate) and a closed fist (knuckles, thumb folded over). One shape
   * reads cleanly at every size, from the phone's small hero to a close-up. g: 0 open, 0.6 a runner's loose fist, 1 fist.
   */
  const hand = (W: V, a: number, g: number, col: string) => {
    x.save(); x.translate(W[0], W[1]); x.rotate(Math.atan2(Math.cos(a * D), Math.sin(a * D))); x.fillStyle = col;
    const u = smooth01(g), pts = HAND_OPEN.map((q, i): V => [lerp(q[0], HAND_FIST[i][0], u), lerp(q[1], HAND_FIST[i][1], u)]);
    x.beginPath(); smooth(x, pts); x.fill(); x.restore(); };
  const arm = (Sh: V, E: V, W: V, col: string, ha: number, g: number) => { x.fillStyle = col;
    limb(x, Sh, E, 10.6, 9.6, 7.4, 1.6, 1.0, 0.4); limb(x, E, W, 7.8, 7.6, 4.8, 0.8, 0.3, 0.3); hand(W, ha, g, col);
    if (o.wraps) { const a0: V = [W[0] + (E[0] - W[0]) * 0.05, W[1] + (E[1] - W[1]) * 0.05], a1: V = [W[0] + (E[0] - W[0]) * 0.34, W[1] + (E[1] - W[1]) * 0.34];
      x.strokeStyle = shade(o.wraps, col === FIG2 ? 0.5 : 0.3); x.lineWidth = 4.4; x.lineCap = 'round'; x.beginPath(); x.moveTo(a0[0], a0[1]); x.lineTo(a1[0], a1[1]); x.stroke(); } };
  leg(k.HB, k.K2, k.A2, p.ft2, FIG2); arm(k.SB, k.E2, k.W2, FIG2, p.fa2 + (p.h2 ?? 0), p.g2 ?? 1);
  x.fillStyle = FIG; const pt = (o: V, up: number, fw: number): V => (o === P ? vadd(vadd(o, u, up), n, fw) : vadd(vadd(o, u2, up), n2, fw));
  x.beginPath(); smooth(x, [pt(C, 4, -4.2), pt(S0, 1.6, -10.5), pt(S0, -1.8, -15.6), pt(S0, -8, -15.4), pt(S0, -15, -12.6), pt(P, 13, -8.4), pt(P, 6, -8.6), pt(P, -1, -9.4), pt(P, -7, -7.4), pt(P, -7, 7.4), pt(P, -1, 9), pt(P, 6, 8.2), pt(P, 13, 8.6), pt(S0, -10, 12.6), pt(S0, -3, 14), pt(S0, 1.8, 9.5), pt(C, 4, 4.6)]); x.fill();
  if (o.coat) {   // a long coat: over the torso, its skirt swinging behind with his speed; the front arm and leg go over it
    const sw = o.sway ?? 0, skirt = (up: number, fw: number, k: number): V => { const q = pt(P, up, fw); return [q[0] - sw * k, q[1]]; };
    x.fillStyle = shade(o.coat); x.beginPath(); smooth(x, [pt(S0, 1.2, -11), pt(S0, -1.6, -16.2), pt(S0, -8, -16.2), pt(S0, -15, -13.4), pt(P, 13, -9.2), pt(P, -1, -10.2), skirt(-14, -11.6, 0.5), skirt(-27, -13.4, 1), skirt(-25, 9.6, 0.7), skirt(-10, 9, 0.3), pt(P, 6, 9), pt(P, 13, 9.4), pt(S0, -10, 13.4), pt(S0, -3, 14.8), pt(S0, 1.8, 10)]); x.fill();
    x.strokeStyle = 'rgba(14,8,12,0.55)'; x.lineWidth = 0.7; x.beginPath(); const l0 = pt(S0, -1, 8), l1 = pt(P, -12, 8.6); x.moveTo(l0[0], l0[1]); x.lineTo(l1[0], l1[1]); x.stroke(); x.fillStyle = FIG; }
  leg(k.HF, k.K1, k.A1, p.ft1, FIG); arm(k.SF, k.E1, k.W1, FIG, p.fa1 + (p.h1 ?? 0), p.g1 ?? 1);
  limb(x, vadd(C, u2, -1), N, 9.6, 8.4, 8, 0.4, 0.4, 0.5);
  if (o.scarf) { x.strokeStyle = shade(o.scarf); x.lineWidth = 5.6; x.lineCap = 'round'; const a0 = pt(C, 2.6, -6.4), a1 = pt(C, 3.6, 6.2); x.beginPath(); x.moveTo(a0[0], a0[1]); x.quadraticCurveTo(...pt(C, 0.6, 0), a1[0], a1[1]); x.stroke(); }
  const Cd = x.getTransform().transformPoint(new DOMPoint(C[0], C[1])), Pd = x.getTransform().transformPoint(new DOMPoint(P[0], P[1])), scarfPin = x.getTransform().transformPoint(new DOMPoint(...pt(C, 2.4, -6.6)));
  x.translate(N[0], N[1]); x.rotate((180 - p.nk + p.look) * D); x.translate(0.8, -9.2); x.fillStyle = FIG;
  const jw = soft.jaw ?? 0, jr = jw * 20 * D, hinge: V = [-2.6, 2.6], jaw = (q: V): V => { const dx = q[0] - hinge[0], dy = q[1] - hinge[1]; return [hinge[0] + dx * Math.cos(jr) - dy * Math.sin(jr), hinge[1] + dx * Math.sin(jr) + dy * Math.cos(jr)]; };
  // a real profile, so a close-up reads as a face: brow, the dip of the eye, the nose, lips, chin and jaw
  const face: V[] = [[-8.2, -1.5], [-6.2, -7.8], [0, -9.8], [5.6, -8.2], [8.0, -5.2], [8.9, -2.6], [8.2, -1.2], [8.9, -0.2], [10.9, 2.1], [10.1, 2.8], [9.0, 3.0], [9.5, 3.8]];
  if (jw > 0.04) face.push([lerp(9.1, 5.0, jw), 4.3]);
  face.push(...([[9.1, 4.6], [9.4, 5.3], [8.6, 6.1], [9.1, 7.1], [7.8, 8.5], [4.6, 9.3], [0.4, 8.5], [-1.6, 8.6]] as V[]).map(jaw), [-6.2, 5.4]);
  x.beginPath(); smooth(x, face); x.fill();
  // curls: the outer ones carry more of the hair's lag
  const [cx, cy] = soft.curl;
  setSeed(12); for (let i = 0; i < 34; i++) { const a = rr(-3.35, -0.35), r = rr(7.6, 10.4), s = rr(2.1, 3.3), lag = (r - 7) / 4; x.beginPath(); x.arc(Math.cos(a) * r * 0.98 - 1.2 + cx * lag, Math.sin(a) * r - 0.6 + cy * lag, s, 0, 7); x.fill(); }
  for (let i = 0; i < 7; i++) { const a = rr(-3.1, -0.9), r = rr(10.2, 11.6); x.beginPath(); x.arc(Math.cos(a) * r - 1.2 + cx * 1.3, Math.sin(a) * r - 0.6 + cy * 1.3, rr(1.1, 1.7), 0, 7); x.fill(); }
  x.beginPath(); x.ellipse(-8.4, -2.8, 2.6, 2.1, 0.4, 0, 7); x.fill();
  if (o.hood) { x.fillStyle = shade(o.hood); x.beginPath(); smooth(x, HOOD); x.fill(); }
  else if (o.band) { x.strokeStyle = shade(o.band, 0.2); x.lineWidth = 2.6; x.lineCap = 'round'; x.beginPath(); x.moveTo(-8.6, -3.6); x.bezierCurveTo(-6.6, -7.4, 0, -9.6, 7.6, -5.4); x.stroke(); x.fillStyle = shade(o.band, 0.2); x.beginPath(); x.ellipse(-8.4, -2.8, 2.6, 2.1, 0.4, 0, 7); x.fill(); }
  const T = x.getTransform(), knot = T.transformPoint(new DOMPoint(-8.4, -2.8)), head = T.transformPoint(new DOMPoint(0, 0)), eye = T.transformPoint(new DOMPoint(6.5, -1.5)), eyeTip = T.transformPoint(new DOMPoint(8.7, -1.1)), cheek = T.transformPoint(new DOMPoint(5.2, 2.4));
  x.restore(); return { knot, head, C: Cd, P: Pd, eye, eyeTip, cheek, scarfPin };
}

/**
 * Him seen from the front, for the won-day turn. Not a second character: the same skeleton (same walk, same springs)
 * is lifted into 3D (each side of the body pushed out to its own side) and seen by a camera in front of him, so legs
 * and arms swinging toward us foreshorten as they should. Returns the same key points as drawHero, plus the second eye.
 */
export function drawHeroFront(x: C2, p: Pose, soft: Soft, o: Outfit = {}) {
  const k = joints(p), F = 300, Yc = -105, Xc = k.P[0] + F;
  type V3 = [number, number, number];
  const pr = (q: V3): [V, number] => { const s = F / Math.max(40, Xc - q[0]); return [[q[2] * s, Yc + (q[1] - Yc) * s], s]; };
  const add = (a: V3, b: V, z = 0): V3 => [a[0] + b[0], a[1] + b[1], a[2] + z], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]];
  const P3: V3 = [k.P[0], k.P[1], 0], S3: V3 = [k.S0[0], k.S0[1], 0];
  const side = (i: 0 | 1) => { const z = i ? 1 : -1, H3: V3 = [k.P[0], k.P[1], 6.5 * z], K = add(H3, sub(i ? k.K2 : k.K1, i ? k.HB : k.HF), 0.6 * z), A = add(K, sub(i ? k.A2 : k.A1, i ? k.K2 : k.K1), -0.4 * z);
    const pt = i ? 0 : (p.pt ?? 0);   // pointing: the near hand reaches toward us and a little out, so it reads beside his head, not over his body
    const Sh: V3 = [k.S0[0], (i ? k.SB : k.SF)[1] + 1, 12 * z], E = add(Sh, sub(i ? k.E2 : k.E1, i ? k.SB : k.SF), (2.6 + 1.2 * pt) * z), W = add(E, sub(i ? k.W2 : k.W1, i ? k.E2 : k.E1), (1.2 + 1.4 * pt) * z);
    return { H3, K, A, Sh, E, W, g: (i ? p.g2 : p.g1) ?? 0.4, pt }; };
  const L = [side(0), side(1)];
  const seg = (a: V3, b: V3, w0: number, w1: number, w2: number) => { const [pa, sa] = pr(a), [pb, sb] = pr(b); limb(x, pa, pb, w0 * sa, w1 * (sa + sb) / 2, w2 * sb, 0.3, 0.3, 0.4); };
  x.save(); x.fillStyle = FIG2;
  // legs, the farther one first; a shoe seen from the front is a rounded block under the ankle
  for (const l of [...L].sort((a, b) => a.A[0] - b.A[0])) { x.fillStyle = l.A[0] < k.P[0] ? FIG2 : FIG; seg(l.H3, l.K, 13, 13, 11); seg(l.K, add(l.A, [0, -2]), 11.5, 10, 8);
    const [pa, sa] = pr(add(l.A, [3, 3.2])); x.beginPath(); x.ellipse(pa[0], pa[1], 5.4 * sa, 3.6 * sa, 0, 0, 7); x.fill();
    if (o.shoes) { const f = x.fillStyle; x.fillStyle = shade(o.shoes, 0.28); x.beginPath(); x.ellipse(pa[0], pa[1] + 0.4 * sa, 4.6 * sa, 2.8 * sa, 0, 0, 7); x.fill(); x.fillStyle = f; } }
  const arm = (l: (typeof L)[0], col: string) => { x.fillStyle = col; seg(l.Sh, l.E, 10, 9, 7.2); seg(l.E, l.W, 7.6, 7, 5); const [pw, sw] = pr(l.W); x.beginPath(); x.ellipse(pw[0], pw[1] + 2.4 * sw, (3.4 + 0.6 * l.g) * sw, (4.6 - 0.8 * l.g) * sw, 0, 0, 7); x.fill();
    // pointing at us: the fist, the knuckles' ridge, and the index finger coming straight at the lens (short, foreshortened, its pad lit)
    if (l.pt > 0.05) { const [pf, sf] = pr(add(l.W, [3 * l.pt, -2.4 * l.pt], 0)), dir = Math.sign(pf[0] - pr(l.Sh)[0][0]) || -1; x.save(); x.globalAlpha = Math.min(1, l.pt * 1.4);
      // the index finger: a short taper from the fist, angled up and in toward the lens, so the point reads even as a silhouette
      const fx = pf[0] - dir * 2.2 * sf, fy = pf[1] - 3.6 * sf; x.beginPath(); x.moveTo(pf[0] - 1.5 * sf, pf[1] + 0.6 * sf); x.quadraticCurveTo(fx - 1.4 * sf * dir, fy + 1.2 * sf, fx, fy); x.quadraticCurveTo(fx + 1.6 * sf * dir, fy + 0.6 * sf, pf[0] + 1.6 * sf, pf[1] + 0.2 * sf); x.closePath(); x.fill();
      x.beginPath(); x.ellipse(pf[0], pf[1] + 1.4 * sf, 3.2 * sf, 3.4 * sf, 0, 0, 7); x.fill();
      // a thin rim of the city's light round the hand and forearm, so they read in front of his body
      x.globalAlpha = 0.5 * l.pt; x.strokeStyle = 'rgba(255,212,168,0.55)'; x.lineWidth = 0.7 * sf; x.beginPath(); x.ellipse(pf[0], pf[1] + 1.4 * sf, 3.2 * sf, 3.4 * sf, 0, Math.PI * 1.05, Math.PI * 1.95); x.stroke();   // lit along its top only, like the rest of him
      const [pe] = pr(l.E); x.beginPath(); x.moveTo(pe[0], pe[1] - 3 * sf); x.lineTo(pf[0], pf[1] - 2 * sf); x.stroke(); x.restore(); x.fillStyle = col; }
    if (o.wraps) { x.fillStyle = shade(o.wraps, 0.32); const w0 = add(l.W, [0, 0]), w1 = add(l.W, [(l.E[0] - l.W[0]) * 0.32, (l.E[1] - l.W[1]) * 0.32], (l.E[2] - l.W[2]) * 0.32); seg(w0, w1, 5.4, 6.2, 6.6); } };
  for (const l of L) if (l.W[0] < k.C[0] - 2) arm(l, FIG2);
  // the torso: shoulders, a slight taper to the waist, the hips
  x.fillStyle = FIG; const T = (y: number, z: number, at: V3 = S3): V => pr([at[0], at[1] + y, z])[0];
  x.beginPath(); smooth(x, [T(-3.5, -6.5), T(-2.2, -12), T(1.2, -15.6), T(6, -15.4), T(13, -12), T(23, -9, S3), T(-6, -8.8, P3), T(2, -10, P3), T(7, -6, P3), T(7, 6, P3), T(2, 10, P3), T(-6, 8.8, P3), T(23, 9, S3), T(13, 12), T(6, 15.4), T(1.2, 15.6), T(-2.2, 12), T(-3.5, 6.5)]); x.fill();
  const N3: V3 = [k.N[0], k.N[1], 0], [pn, sn] = pr(N3), [pc, sc] = pr([k.C[0], k.C[1], 0]); x.beginPath(); x.moveTo(pc[0] - 7.5 * sc, pc[1] + 2 * sc); x.quadraticCurveTo(pn[0] - 5.6 * sn, pn[1], pn[0] - 5 * sn, pn[1] - 5 * sn); x.lineTo(pn[0] + 5 * sn, pn[1] - 5 * sn); x.quadraticCurveTo(pn[0] + 5.6 * sn, pn[1], pc[0] + 7.5 * sc, pc[1] + 2 * sc); x.fill();
  for (const l of L) if (l.W[0] >= k.C[0] - 2) arm(l, FIG);
  // the head: an oval face narrowing to the jaw, tilted with his look; the hair above
  const hc = headCenter(p, k), [ph, s] = pr([hc[0], hc[1], 0]), tilt = clamp(-p.look * 0.07, -3, 3);
  x.translate(ph[0], ph[1]); x.scale(s, s); x.fillStyle = FIG;
  x.beginPath(); smooth(x, [[0, -10.2], [6.4, -8.4], [8.3, -3], [7.8, 2.4], [5.6, 7.2], [2.6, 9.6 - tilt * 0.3], [0, 10.2 - tilt * 0.3], [-2.6, 9.6 - tilt * 0.3], [-5.6, 7.2], [-7.8, 2.4], [-8.3, -3], [-6.4, -8.4]]); x.fill();
  x.beginPath(); x.ellipse(-8.4, 0.6, 1.6, 2.8, 0, 0, 7); x.ellipse(8.4, 0.6, 1.6, 2.8, 0, 0, 7); x.fill();   // ears
  const [cx, cy] = soft.curl; setSeed(21);
  for (let i = 0; i < 40; i++) { const a = rr(-3.4, 0.25), r = rr(7.4, 10.6); x.beginPath(); x.arc(Math.cos(a) * r * 1.02 + cx * (r - 7) / 5, Math.sin(a) * r * 0.9 - 2.2 + cy * (r - 7) / 5, rr(2.1, 3.2), 0, 7); x.fill(); }
  if (o.hood) { x.fillStyle = shade(o.hood); x.beginPath(); smooth(x, [[-10.4, 9], [-11.4, -2], [-8.6, -10.4], [0, -13.4], [8.6, -10.4], [11.4, -2], [10.4, 9], [7.6, 8], [8.4, -2], [6, -8.6], [0, -10.6], [-6, -8.6], [-8.4, -2], [-7.6, 8]]); x.fill(); }
  else if (o.band) { x.strokeStyle = shade(o.band, 0.2); x.lineWidth = 2.6; x.beginPath(); x.moveTo(-8.4, -3.4 + tilt * 0.3); x.quadraticCurveTo(0, -6.4 + tilt * 0.3, 8.4, -3.4 + tilt * 0.3); x.stroke(); }
  const ey = -1.2 + tilt, Tm = x.getTransform(), D2 = (q: V) => Tm.transformPoint(new DOMPoint(q[0], q[1]));
  const out = { knot: D2([-8.6, -3]), head: D2([0, 0]), eye: D2([-3.3, ey]), eyeTip: D2([-1.3, ey]), eye2: D2([3.3, ey]), eyeTip2: D2([5.3, ey]), cheek: D2([3.6, 3]) };
  x.restore(); const tr = x.getTransform();
  return { ...out, C: tr.transformPoint(new DOMPoint(pc[0], pc[1])), P: tr.transformPoint(new DOMPoint(...pr(P3)[0])) };
}

/* ---------- the stance ---------- */
/** frame B's stance: weight on the back leg, one knee soft; feet stay planted, everything above them moves */
const POSE_B: Pose = grounded({ px: 0, py: 0, sp: 182, nk: 175, look: -26, ua1: 13, fa1: 24, ua2: -16, fa2: -6, th1: 14, sh1: 3, ft1: 0, th2: -9, sh2: -6, ft2: 0, rot: 0 });
const JB = joints(POSE_B), FEET: [V, V] = [JB.A1, JB.A2], P0 = JB.P;
interface Stance { px: number; drop: number; sp: number; nk: number; look: number; ua1: number; fa1: number; ua2: number; fa2: number; hips: number }
function plant(p: Pose) {   // legs reach for the planted feet; a raised pelvis lets them hang, toes dropping
  const j = joints(p); [p.th1, p.sh1] = ik(j.HF, FEET[0]); [p.th2, p.sh2] = ik(j.HB, FEET[1]);
  const reach = (H: V, A: V) => Math.hypot(A[0] - H[0], A[1] - H[1]) - (B.th + B.sl);
  p.ft1 = -clamp(reach(j.HF, FEET[0]) * 1.5, 0, 26); p.ft2 = -clamp(reach(j.HB, FEET[1]) * 1.5, 0, 26); return p;
}
function stance(o: Stance): Pose {
  // blown after a hard effort: bent forward, hands braced on the knees (reads clearly from the side, unlike hands on hips)
  const h = smooth01(o.hips);
  const p = plant({ ...POSE_B, px: P0[0] + o.px + 3 * h, py: P0[1] + o.drop + 9 * h, sp: o.sp - 34 * h, nk: o.nk - 30 * h, look: o.look + 4 * h, ua1: o.ua1, fa1: o.fa1, ua2: o.ua2, fa2: o.fa2 });
  if (h > 0.001) {
    const j = joints(p), w1: V = [j.K1[0] + 2.5, j.K1[1] - 4.5], w2: V = [j.K2[0] + 3, j.K2[1] - 5];
    const [a1, b1] = ik2(j.SF, w1, B.ua, B.fa, -1), [a2, b2] = ik2(j.SB, w2, B.ua, B.fa, -1);
    const m = (a: number, b: number) => a + wrap(b - a) * h;
    p.ua1 = m(p.ua1, a1); p.fa1 = m(p.fa1, b1); p.ua2 = m(p.ua2, a2); p.fa2 = m(p.fa2, b2);
  }
  return p;
}

/* ---------- the jog ---------- */
/**
 * Timed from the Goggins reference: 0.70 s a stride (about 171 steps a minute), each foot down 36% of it.
 * The pelvis follows a spring-mass model: in the air it flies a true ballistic arc under gravity; on the ground the leg
 * compresses like a spring and gives back exactly the upward speed it took, so the bounce is physically consistent.
 * The stance foot moves backward at the ground's speed, so it never slides.
 */
export const STRIDE_T = 0.7, STANCE = 0.36, XS = 15, XT = -36;
export const STRIDE_LEN = (XS - XT) / STANCE, JOG_V = STRIDE_LEN / STRIDE_T;
const TSTEP = STRIDE_T / 2, TS = STANCE * STRIDE_T, TF = TSTEP - TS, V0 = G * TF / 2, DROP = 5.2, H_LOW = 76.7;
const TH = (() => { let lo = 0.01, hi = Math.PI - 0.01; const want = V0 * TS / (2 * DROP); for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2, f = m / Math.tan(m / 2); if (f > want) lo = m; else hi = m; } return (lo + hi) / 2; })();
const OM = 2 * TH / TS, BAMP = DROP / (1 - Math.cos(TH)), HC = H_LOW + BAMP;
export function pelvisHeight(phi: number) {
  const t = ((phi * 2) % 1) * TSTEP;
  if (t < TS) return HC - BAMP * Math.cos(OM * (t - TS / 2));
  const tf = t - TS; return HC - BAMP * Math.cos(TH) + V0 * tf - G * tf * tf / 2;
}
const SWING: V[] = [[XT, -17.2], [-44, -30], [-26, -52], [2, -40], [20, -20], [XS, -B.sole]];
const SWFT: V[] = [-34, -30, -12, 4, 12, 8].map((v, i) => [v, i]);
function cr(p: V[], u: number): V { const n = p.length - 1, s = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(s)), t = s - i, P = (k: number) => p[clamp(k, 0, n)];
  const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2), t2 = t * t, t3 = t2 * t;
  const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]; }
function foot(psi: number): { A: V; ft: number } {
  if (psi < STANCE) { const u = psi / STANCE, hl = smooth01((u - 0.55) / 0.45); return { A: [lerp(XS, XT, u), -B.sole - 11 * hl], ft: lerp(8, 0, smooth01(u / 0.15)) - 34 * hl }; }
  const u = (psi - STANCE) / (1 - STANCE), e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u), w = lerp(u, e, 0.35);
  return { A: cr(SWING, w), ft: cr(SWFT, w)[0] };
}
export function jogPose(phi: number, swing = 1, flow = true): Pose {
  const step = (phi * 2) % 1, py = -pelvisHeight(phi), px = 0.8 * Math.sin(2 * Math.PI * step);
  const base: Pose = { px, py, sp: 176 + 1.2 * Math.sin(4 * Math.PI * phi + 1), nk: 174, look: -2 + 1.5 * Math.sin(4 * Math.PI * phi), ua1: 0, fa1: 0, ua2: 0, fa2: 0, th1: 0, sh1: 0, ft1: 0, th2: 0, sh2: 0, ft2: 0, rot: 0 };
  const j = joints(base), f1 = foot(phi % 1), f2 = foot((phi + 0.5) % 1);
  [base.th1, base.sh1] = ik(j.HF, f1.A); [base.th2, base.sh2] = ik(j.HB, f2.A); base.ft1 = f1.ft; base.ft2 = f2.ft;
  const sw = Math.cos(2 * Math.PI * phi), amp = 36 * swing;
  if (!flow) { base.ua1 = 4 - amp * sw; base.fa1 = base.ua1 + 76 + 8 * Math.sin(2 * Math.PI * phi); base.ua2 = 4 + amp * sw; base.fa2 = base.ua2 + 76 - 8 * Math.sin(2 * Math.PI * phi); return base; }
  // a runner's arms: the swing goes further behind than in front, the elbow closes as the hand comes forward and
  // opens behind, and the hand travels a small loop rather than a line
  const loop = (5 + 3 * FLOW.k) * swing, arm = (f: number, ph: number): [number, number] => { const ua = 2 + amp * f * (f > 0 ? 0.78 : 1.08); return [ua, ua + 88 + 18 * f + loop * Math.sin(2 * Math.PI * phi + ph)]; };
  [base.ua1, base.fa1] = arm(-sw, 0.5); [base.ua2, base.fa2] = arm(sw, 0.5 + Math.PI);
  return base;
}

/* ---------- the roll ---------- */
/**
 * The walk: a long stance with a moment of double support, the body vaulting over each nearly straight leg (so the
 * pelvis is highest mid-stance and lowest as the feet change), heel strike to toe-off, arms swinging against the legs.
 * conf 0..1: walking taller after a won day (chest up, chin up).
 */
export const WALK_T = 1.1, W_STANCE = 0.62, WXF = 21, WXB = -29, W_STRIDE = (WXF - WXB) / W_STANCE, WALK_V = W_STRIDE / WALK_T;
function walkFoot(psi: number): { A: V; ft: number } {
  if (psi < W_STANCE) { const u = psi / W_STANCE, hl = smooth01((u - 0.6) / 0.4); return { A: [lerp(WXF, WXB, u), -B.sole - 7 * hl], ft: lerp(10, 0, smooth01(u / 0.18)) - 30 * hl }; }
  const u = (psi - W_STANCE) / (1 - W_STANCE), e = smooth01(u);
  return { A: [lerp(WXB, WXF, e), -B.sole - lerp(7, 0, e) - 9 * Math.sin(Math.PI * u)], ft: lerp(-30, 10, smooth01(u * 1.25)) };
}
export function walkPose(phi: number, conf = 0): Pose {
  const f1 = walkFoot(phi % 1), f2 = walkFoot((phi + 0.5) % 1), L = (B.th + B.sl) * 0.985;
  const reach = (hx: number, A: V) => -A[1] + Math.sqrt(Math.max(0, L * L - (A[0] - hx) ** 2)), h1 = reach(2.8, f1.A), h2 = reach(-3.2, f2.A);
  const h = -2 * Math.log(Math.exp(-h1 / 2) + Math.exp(-h2 / 2));   // a soft minimum: the stance leg holds him up
  const ph = 4 * Math.PI * phi, base: Pose = { px: 0, py: -h, sp: 179 + 4 * conf + 0.8 * Math.sin(ph + 1), bd: -2.5 * conf, nk: 175 + 5 * conf, look: -6 - 12 * conf + 1.2 * Math.sin(ph), ua1: 0, fa1: 0, ua2: 0, fa2: 0, th1: 0, sh1: 0, ft1: f1.ft, th2: 0, sh2: 0, ft2: f2.ft, rot: 0, s1: -0.4 * conf, s2: -0.4 * conf };
  const j = joints(base); [base.th1, base.sh1] = ik(j.HF, f1.A); [base.th2, base.sh2] = ik(j.HB, f2.A);
  const sw = Math.cos(2 * Math.PI * phi), arm = (f: number): [number, number] => { const ua = 3 + 17 * f * (f > 0 ? 0.8 : 1.05); return [ua, ua + 12 + 16 * Math.max(0, f)]; };
  [base.ua1, base.fa1] = arm(-sw); [base.ua2, base.fa2] = arm(sw); base.g1 = base.g2 = 0.3;
  return base;
}
const DIVE: Pose = { px: 6, py: -56, sp: 148, nk: 150, look: 12, ua1: 118, fa1: 122, ua2: 100, fa2: 104, th1: 78, sh1: -14, ft1: 0, th2: -22, sh2: -52, ft2: -30, rot: 0 };
const TUCK: Pose = { px: 0, py: -17, sp: 180, nk: 158, look: 24, ua1: 42, fa1: 128, ua2: 30, fa2: 118, th1: 124, sh1: 8, ft1: -24, th2: 114, sh2: -2, ft2: -24, rot: 0 };
const SQUAT: Pose = grounded({ px: -4, py: 0, sp: 166, nk: 168, look: 2, ua1: 46, fa1: 92, ua2: 28, fa2: 80, th1: 98, sh1: -24, ft1: 0, th2: 84, sh2: -38, ft2: -8, rot: 0 });
/** the body's moment of inertia about the roll pivot, from segment masses (shares of body mass) */
function inertia(p: Pose) {
  const j = joints(p), piv = vadd(j.P, j.u, 15), h = headCenter(p, j), mid = (a: V, b: V): V => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const seg: [V, number][] = [[h, 0.081], [mid(j.C, j.P), 0.497], [mid(j.SF, j.E1), 0.028], [mid(j.SB, j.E2), 0.028], [mid(j.E1, j.W1), 0.022], [mid(j.E2, j.W2), 0.022], [mid(j.HF, j.K1), 0.1], [mid(j.HB, j.K2), 0.1], [mid(j.K1, j.A1), 0.061], [mid(j.K2, j.A2), 0.061]];
  let I = 0.497 * B.spine * B.spine / 12; for (const [q, m] of seg) I += m * ((q[0] - piv[0]) ** 2 + (q[1] - piv[1]) ** 2); return I;
}
/** keep his lowest point on the ground while he turns; also returns how far that point is from the pivot */
function rollGround(p: Pose): [Pose, number] {
  const j = joints(p), piv = vadd(j.P, j.u, 15), r = p.rot * D, c = Math.cos(r), s = Math.sin(r), head = headCenter(p, j);
  const pts: [V, number][] = [[j.A1, B.sole], [j.A2, B.sole], [j.K1, 6.5], [j.K2, 6.5], [j.W1, 4], [j.W2, 4], [j.E1, 5], [j.E2, 5], [head, 11], [j.S0, 9], [j.P, 9], [j.C, 9]];
  let low = -1e9; for (const [q, pad] of pts) { const dx = q[0] - piv[0], dy = q[1] - piv[1], y = piv[1] + dx * s + dy * c; low = Math.max(low, y + pad); }
  return [{ ...p, py: p.py - low }, Math.max(14, low - piv[1])];
}
/** the same picture, described in a body frame turned by th degrees */
function toBody(p: Pose, th: number): Pose {
  const o = { ...p, rot: th }; for (const k of ANG) if (k !== 'look') o[k] = p[k] + th;
  const r = th * D; o.px = p.px + 15 * Math.sin(r); o.py = p.py + 15 - 15 * Math.cos(r); return o;
}

/* ---------- the flip (a kept week) and the fall (back after a break) ---------- */
const STRETCH: Pose = { px: 0, py: -84, sp: 186, nk: 184, look: -12, ua1: 160, fa1: 168, ua2: 150, fa2: 160, th1: 4, sh1: 0, ft1: -30, th2: -2, sh2: -4, ft2: -34, rot: 0 };
const LANDP: Pose = { px: 0, py: -62, sp: 172, nk: 170, look: 0, ua1: 70, fa1: 92, ua2: 58, fa2: 80, th1: 34, sh1: -10, ft1: 10, th2: 24, sh2: -16, ft2: 6, rot: 0 };
const STUMBLE: Pose = { px: 8, py: 0, sp: 162, nk: 158, look: 12, ua1: 50, fa1: 74, ua2: -30, fa2: -10, th1: 42, sh1: 8, ft1: 0, th2: -22, sh2: -42, ft2: -20, rot: 0 };
const KNEEL: Pose = { px: 4, py: 0, sp: 158, nk: 150, look: 24, ua1: 30, fa1: 64, ua2: 8, fa2: 14, th1: 84, sh1: -4, ft1: 0, th2: 6, sh2: -84, ft2: -80, rot: 0 };
const PUSH: Pose = { px: 2, py: 0, sp: 168, nk: 166, look: 4, ua1: 40, fa1: 60, ua2: 10, fa2: 20, th1: 70, sh1: -8, ft1: 0, th2: 24, sh2: -40, ft2: -30, rot: 0 };
/** set the pelvis so whatever is lowest (a sole, a knee, a hand) rests on the ground */
function groundAny(p: Pose): Pose {
  const j = joints(p); const low = Math.max(j.A1[1] + B.sole, j.A2[1] + B.sole * 0.5, j.K1[1] + 6, j.K2[1] + 6, j.W1[1] + 3, j.W2[1] + 3);
  return { ...p, py: p.py - low };
}
/** the flip in the air: arms swing up, he tucks, and opens for the landing once he's three-quarters round */
function airPose(t: number, rot: number): Pose { return rot < 270 ? mix(STRETCH, TUCK, smooth01(t / 0.14)) : mix(TUCK, LANDP, smooth01((rot - 270) / 90)); }
/**
 * Angular momentum for the flip: the turn he can make depends on how tight he tucks, so the momentum is found by trying
 * the flight (fixed by gravity and the jump's height) until he comes round to upright just before his feet touch.
 */
function flipMomentum(T: number) {
  const run = (L: number) => { let rot = 0; for (let t = 0; t < T * 0.94; t += 1 / 240) { rot += (L / inertia({ ...airPose(t, rot), rot })) / 240 / D; if (rot >= 360) return 360; } return rot; };
  let lo = 0, hi = 4e5; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (run(m) >= 360) hi = m; else lo = m; } return hi;
}

/** Focus: cross-legged, hands on his knees, head bowed */
export function floatPose(t: number): Pose {
  return { px: 0, py: -58 + 3 * noise(t * 0.35, 4) + 1.4 * Math.sin(t * 1.1), sp: 181 + Math.sin(t * 0.9), nk: 178, look: 14 + noise(t * 0.2, 5) * 3, ua1: 22, fa1: 70, ua2: 14, fa2: 66, th1: 84, sh1: -72, ft1: -25, th2: 78, sh2: -98, ft2: -30, rot: 0 };
}

export type Mode = 'idle' | 'jog' | 'roll' | 'float';
export interface Ev { kind: 'step' | 'land' | 'dust' | 'thud' | 'burst'; x: number; power: number }
const LOOKS = [-26, -10, -30, 8, -18, -4];
/** everything that moves him: speed and acceleration, stride phase, springs for the loose parts, the roll and the float */
/** how strongly the chest answers the pelvis's bounce (ky) and his forward acceleration (ka); tuned by eye */
export const FLOW = { ky: 0.3, ka: 4, k: 1 };   // k scales the whole pass (the flow test page has a control for it)
/**
 * The won-day moment's timeline, in real seconds. It slows M_SLOW before the snap (taking M_IN to reach M_MIN speed); the
 * camera whips round to face him M_TURN into that, and whips back M_BACK after the snap, which lands on `snap` (the song's
 * downbeat when there is one). Then he strolls on for M_AFTER (short) or M_AFTER_FULL (something unlocked) and stops.
 */
export const M_SLOW = 1.8, M_IN = 0.5, M_MIN = 0.3, M_SNAP = 3.0, M_AFTER = 1.8, M_AFTER_FULL = 2.6, M_TURN = 0.15, M_BACK = 2.4;
/**
 * After the snap he talks (18 Dec): a hard cut to him close, from the front; he plants, points at the lens and says his
 * line (the view puts it in the film's bottom bar), then the camera whips back and he walks on. Three cameras, one a day:
 * 0 the turn (side, whip round to the front wide, then the cut), 1 the push-in (side all the way in, then the cut),
 * 2 the long front (the whip comes early and he walks at us longer). M_TALK is the default length of the talk.
 */
export const M_TALK = 2.8;
export type Shot = 0 | 1 | 2;
/** the relaxed hand and the fist, point for point (14 each) so one blends into the other */
const HAND_OPEN: V[] = [[-0.6, -2.3], [2.0, -3.1], [4.2, -4.3], [5.4, -4.0], [5.6, -3.0], [8.4, -2.6], [11.2, -2.1], [12.6, -0.9], [12.2, 0.4], [11.4, 0.6], [11.6, 1.4], [10.2, 2.5], [5.4, 2.9], [-0.6, 2.3]];
const HAND_FIST: V[] = [[-0.6, -2.4], [1.8, -3.2], [3.8, -3.8], [5.8, -3.8], [6.6, -3.3], [7.8, -2.9], [8.7, -1.8], [8.9, 0.2], [8.5, 1.8], [7.9, 2.6], [7.0, 3.2], [5.8, 3.4], [3.0, 3.1], [-0.6, 2.4]];
/** a small seeded random source, so two runs with the same seed move identically */
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export class Mover {
  /** the flow pass (16 Dec): chest bend, head lag, hand lag, stride-to-stride variation. Off = the 16 Dec package 4 motion */
  flow = true; rand: () => number;
  chest = new Spring(0, 2.6, 0.32); neck = new Spring(175, 3.2, 0.5); hand = [new Spring(0, 3.6, 0.45), new Spring(0, 3.6, 0.45)];
  elbow = [new Spring(11, 3.6, 0.55), new Spring(10, 3.6, 0.55)];
  prevPy = 0; prevVy = 0; strideVar = 1; strideVarT = 1; nodT = 0;
  /** the won-day moment: he walks, time slows, his eyes light, the snap. ts is the time speed it asks for (1 = normal) */
  power: { t: number; snap: number; full: boolean; fired: boolean; ts: number; end: number; shot: Shot; talk: number; cut: number } | null = null;
  /** the talk: how far in (0..1), -1 when he isn't talking; speaking is when the line is on screen (the jaw moves with it) */
  talkK = -1; speaking = false;
  /** the push in to his face as his line comes (0 the medium shot, 1 his face) */
  closeK = 0;
  /** the turn: which way the camera faces him, how hard it's whipping (0..1, + going round, - coming back), and how far into the front shot (0..1) */
  view: 'side' | 'front' = 'side'; whip = 0; frontK = 0;
  /**
   * what the view needs from the moment: charge (the light rising in him), aura, the camera's push-in, the world's
   * dimming, tape (how far the music has slowed, 0..1) and flash (the snap, 1 then fading)
   */
  cel = { charge: 0, aura: 0, zoom: 0, dim: 0, tape: 0, flash: 0 }; face = { eye: 0, jaw: 0, brow: 0 };
  /** walking: wanted, its phase, the blend from jog to walk (1 = walking) and how tall he walks */
  wantWalk = false; phiW = 0; gw = 0; conf = 0;
  constructor(seed = 7) { this.rand = rng(seed); }
  mode: Mode = 'idle'; t = 0; v = 0; a = 0; phi = 0; ground = 0; e = 0; breath = 0; wantJog = false; pendingRoll = false; reduced = false;
  lean = new Spring(0, 2.4, 0.75); arms = [new Spring(13, 4.2, 0.5), new Spring(24, 5.4, 0.42), new Spring(-16, 4.2, 0.5), new Spring(-6, 5.4, 0.42)];
  look = new Spring(-26, 2.0, 0.78); lookT = -26; nextGlance = 5; shift = new Spring(0, 0.6, 0.9); shiftT = 0; nextShift = 7;
  drop = new Spring(0, 2.6, 0.42); hips = new Spring(0, 0.9, 1); hairX = new Spring(0, 4.5, 0.3); hairY = new Spring(-160, 5, 0.28); wob = new Spring(0, 7, 0.22);
  roll: { st: 'dive' | 'tuck' | 'open' | 'rise'; t: number; rot: number; L: number; from: Pose; base?: Pose; dust: number } | null = null;
  fl: { st: 'crouch' | 'up' | 'hover' | 'down'; t: number; from?: Pose; total: number } | null = null; floatW = 0;
  last: Pose = POSE_B; soft: Soft = { curl: [0, 0], cloth: 0 }; events: Ev[] = []; rc = 30;
  runUntil = 0; lookUntil = 0; slowT = 0;
  flip: { st: 'load' | 'air' | 'land'; t: number; rot: number; L: number; T: number; pivot0: number; from: Pose; base?: Pose } | null = null;
  down: { st: 'fall' | 'hold' | 'rise'; t: number; from: Pose; hit: boolean } | null = null;

  /* ---------- what the home asks for: each real moment, one call ---------- */
  /** an action toward a North Star: run toward its landmark for a few seconds */
  run(seconds: number) { if (this.fl || this.down || this.flip) return; this.wantJog = true; this.mode = 'jog'; this.runUntil = this.t + seconds; }
  /** a won day is the power moment (no jump); a kept week flips */
  celebrate(kind: 'day' | 'week', o: { snap?: number; full?: boolean; shot?: Shot; talk?: number } = {}) {
    if (this.down || this.fl || this.power) return; if (kind === 'week') { this.startFlip(); return; }
    this.wantJog = false; this.runUntil = 0; this.wantWalk = true; const snap = clamp(o.snap ?? M_SNAP, 1.8, 4.6), shot = o.shot ?? 0, talk = clamp(o.talk ?? M_TALK, 1.8, 4.5);
    const cut = snap + (shot === 1 ? 0.35 : 0.5);
    this.power = { t: 0, snap, full: !!o.full, fired: false, ts: 1, shot, talk, cut, end: cut + talk + 0.15 + (o.full ? M_AFTER_FULL : M_AFTER) };
  }
  /** a tap during the moment: before the snap, it snaps now; during the talk, it ends the line; after it, he stops soon */
  skip() {
    const W = this.power; if (!W) return; this.slowT = 0;
    if (W.t < W.snap) { W.t = W.snap; return; }
    if (W.t < W.cut + W.talk) { const left = Math.max(0.45, Math.min(W.cut + W.talk - W.t, 0.45)); W.talk = W.t + left - W.cut; }
    W.end = Math.min(W.end, W.cut + W.talk + 0.15 + 1.2);
  }
  /** a landmark reached a stage: he looks up at it */
  lookUp(seconds = 2.8) { this.lookUntil = this.t + seconds; this.nextGlance = this.lookUntil + 2; }
  /** a logged run or hard session: he's breathing hard for a while */
  exert(amount: number) { this.e = clamp(this.e + amount, 0, 1); }
  focus(on: boolean) { if (this.down) return; this.set(on ? 'float' : 'idle'); }
  /** away two days or more: he's down on one knee when the app opens */
  fall(instant = false) { if (this.down) return; this.wantJog = false; this.runUntil = 0; this.down = instant ? { st: 'hold', t: 0, from: this.last, hit: true } : { st: 'fall', t: 0, from: this.last, hit: false }; }
  /** the first easy action after a break: he gets up */
  rise() { if (this.down && this.down.st !== 'rise') this.down = { st: 'rise', t: 0, from: this.last, hit: false }; }
  /** after a celebration the world slows for a moment, then picks up again (1 = normal speed) */
  get timeScale() { if (this.reduced) return 1; if (this.power) return this.power.ts; if (this.slowT <= 0) return 1; return this.slowT > 0.7 ? 0.35 : lerp(1, 0.35, this.slowT / 0.7); }
  private startFlip() { if (this.flip || this.roll || this.fl) return; this.wantJog = false; this.runUntil = 0; this.flip = { st: 'load', t: 0, rot: 0, L: 0, T: 0.72, pivot0: 0, from: this.last }; }

  set(m: Mode) {
    if (m === 'roll') { if (this.roll || this.fl) return; if (this.v > 0.75 * JOG_V) this.startRoll(); else { this.pendingRoll = true; this.wantJog = true; this.mode = 'jog'; } return; }
    this.mode = m;
    if (m === 'jog') this.wantJog = true;
    if (m === 'idle' || m === 'float') { this.wantJog = false; this.pendingRoll = false; }
  }
  private startRoll() { this.roll = { st: 'dive', t: 0, rot: 0, L: 0, from: this.last, dust: 0 }; this.pendingRoll = false; this.wantJog = true; this.mode = 'jog'; }

  /** dt is his time (slowed in slow motion); real is the clock's, which the won-day moment keeps to so it lands on the beat */
  step(dt: number, real = dt): Pose {
    this.t += dt; this.events = []; const t = this.t;
    // speed: a runner accelerates at about a third of g and brakes a little harder; jerk is limited, so starts and stops are smooth
    if (this.runUntil && this.t > this.runUntil && !this.roll && !this.pendingRoll) { this.wantJog = false; this.mode = 'idle'; this.runUntil = 0; }
    this.slowT = Math.max(0, this.slowT - dt);
    const go = (this.wantJog || this.wantWalk) && !this.fl && !this.down && !this.flip, after = this.power?.fired ? 0.78 : 1, target = go ? (this.wantWalk ? WALK_V * after : JOG_V) : 0;
    this.gw += ((this.wantWalk ? 1 : this.wantJog ? 0 : this.gw) - this.gw) * (1 - Math.exp(-dt * 3));
    if (!this.roll || this.roll.st === 'dive' || this.roll.st === 'rise') {
      const aT = clamp((target - this.v) * 3.4, -0.42 * G, 0.36 * G); this.a += (aT - this.a) * (1 - Math.exp(-dt * 9));
      this.v = clamp(this.v + this.a * dt, 0, JOG_V * 1.2); if (Math.abs(target - this.v) < 1.5 && Math.abs(this.a) < 8) { this.v = target; this.a = 0; }
    }
    if (this.pendingRoll && this.v > 0.75 * JOG_V) this.startRoll();
    const phi0 = this.phi, pw0 = this.phiW; this.ground += this.v * dt; this.phi = (this.phi + this.v * dt / STRIDE_LEN) % 1; this.phiW = (this.phiW + this.v * dt / W_STRIDE) % 1;
    const moving = this.v > 20 || !!this.roll; this.e = clamp(this.e + (moving ? dt / 22 : -dt / 45), 0, 1);
    this.breath += 2 * Math.PI * (0.27 + 0.36 * this.e) * dt;

    // standing: weight shifts now and then, he glances around, breath deepens after effort, hands go to hips when he's blown
    if (t > this.nextShift) { this.shiftT = this.shiftT > 0 ? -1.6 : 2.2; this.nextShift = t + 5 + this.rand() * 5; }
    if (t < this.lookUntil) this.lookT = -36;
    else if (t > this.nextGlance) { this.lookT = LOOKS[Math.floor(this.rand() * LOOKS.length)]; this.nextGlance = t + 3.5 + this.rand() * 5; }
    this.shift.step(this.shiftT, dt); this.look.step(this.lookT, dt); this.hips.step(this.e > 0.45 && this.v < 10 && !this.fl ? 1 : 0, dt);
    const bAmp = 0.5 + 1.7 * this.e, br = Math.sin(this.breath);
    this.drop.step(0, dt);
    const idle = stance({ px: this.shift.x + 0.7 * noise(t * 0.3, 1), drop: this.drop.x - br * bAmp * 0.25, sp: 182 + 0.6 * noise(t * 0.25, 2) + br * bAmp * 0.45 - this.e * 2.5, nk: 175 + br * 0.5 - this.e * 2,
      look: this.look.x + noise(t * 0.4, 3) * 2 + this.e * 10, ua1: 13 + br * bAmp, fa1: 24 + br * bAmp * 1.2, ua2: -16 - br * bAmp * 0.7, fa2: -6 - br * bAmp * 0.7, hips: this.hips.x });

    // the jog, blended in by speed; arms swing harder while he accelerates
    const gw = this.gw, w = smooth01(this.v / lerp(JOG_V, WALK_V, gw)); this.strideVar += (this.strideVarT - this.strideVar) * (1 - Math.exp(-dt * 4));
    const swing = (1 + 0.6 * clamp(this.a / (0.36 * G), 0, 1)) * (this.flow ? this.strideVar : 1);
    this.conf += ((this.power ? this.conf : 0) - this.conf) * (1 - Math.exp(-dt * 1.5));
    const gait = () => gw < 0.001 ? jogPose(this.phi, swing, this.flow) : gw > 0.999 ? walkPose(this.phiW, this.conf) : mix(jogPose(this.phi, swing, this.flow), walkPose(this.phiW, this.conf), gw);
    let p = w <= 0.001 ? idle : w >= 0.999 ? gait() : mix(idle, gait(), w);
    if (gw < 0.5 && w > 0.6 && !this.roll && (this.phi < phi0 || (phi0 < 0.5 && this.phi >= 0.5))) this.strike(w);
    if (gw >= 0.5 && w > 0.5 && (this.phiW < pw0 || (pw0 < 0.5 && this.phiW >= 0.5))) this.strike(0.4 * w, WXF + 4);
    // lean into acceleration and back against braking, as a body must to stay over its feet
    const leanT = this.roll || this.fl || this.flip || this.down || this.power ? 0 : Math.atan2(this.a, G) / D * 0.75; this.lean.step(leanT, dt);
    if (!this.roll) p = { ...p, sp: p.sp - this.lean.x, nk: p.nk - this.lean.x * 0.6 };

    p = this.doRoll(p, dt);
    p = this.doFlip(p, idle, dt);
    p = this.doDown(p, idle, dt);
    p = this.doFloat(p, idle, dt);
    p = this.doPower(p, dt, real);

    if (this.flow) p = this.doFlow(p, dt, br, bAmp);
    // the arm as a chain of bones (shoulder, elbow, wrist), each joint a spring. When a bone speeds up or stops, the
    // bone below lags, then swings through (overlap); an open hand hangs a little under its own weight.
    const keys = ['ua1', 'fa1', 'ua2', 'fa2'] as const;
    if (this.reduced) keys.forEach((k, i) => (this.arms[i].x = p[k]));
    else if (!this.flow) keys.forEach((k, i) => { p[k] = this.arms[i].stepAngle(p[k], dt); });
    else for (const i of [0, 1]) {
      const U = this.arms[2 * i], F = this.arms[2 * i + 1], W = this.hand[i], ua = keys[2 * i], fa = keys[2 * i + 1], hk = i ? 'h2' : 'h1', gk = i ? 'g2' : 'g1';
      // the elbow holds its own angle (muscles do), so its spring works on the bend, not on where the forearm points
      const E = this.elbow[i], relT = clamp(wrap(p[fa] - p[ua]), 3, 150), uv = U.v;
      p[ua] = U.stepAngle(p[ua], dt);
      // a shoulder only reaches so far back
      const uw = wrap(p[ua]); if (uw < -62) { p[ua] += -62 - uw; U.x = p[ua]; U.v *= 0.3; }
      E.v -= 0.12 * (U.v - uv); const ev = E.v;
      // an elbow never bends backwards and never folds past about 150°
      const rel = clamp(E.step(relT, dt), 3, 150); if (rel !== E.x) { E.x = rel; E.v = 0; } p[fa] = p[ua] + rel; F.x = p[fa]; F.v = U.v + E.v;
      W.v -= 0.5 * (E.v - ev);
      const g = p[gk] ?? 0.4, hang = clamp(wrap(-(p[fa] + W.x)), -40, 40) * 0.45 * (1 - g);
      p[hk] = clamp(W.step((p[hk] ?? 0) + hang, dt), -55, 55);
    }
    // hair trails the head; the joggers swell with speed and ripple on each footstrike
    const hd = headCenter(p); this.hairX.step(hd[0], dt); this.hairY.step(hd[1], dt); this.wob.step(0, dt);
    this.soft = { curl: [clamp(this.hairX.x - hd[0], -2.2, 2.2) - 0.6 * this.v / JOG_V, clamp(this.hairY.x - hd[1], -2.2, 2.2)], cloth: 0.9 * this.v / JOG_V + this.wob.x, ...this.face };
    this.last = p; return p;
  }
  private strike(w: number, x = XS + 4) { this.events.push({ kind: 'step', x, power: w }); this.wob.v += 9; this.strideVarT = 1 + (this.rand() - 0.5) * 0.16 * FLOW.k; this.nodT = (this.rand() - 0.5) * 3 * FLOW.k; }

  /**
   * The flow pass. The chest is a mass on a spring above the lower back: the pelvis's vertical acceleration (each
   * footstrike and push-off) and his forward acceleration make it fold and open a little, and it overshoots on stops.
   * The head follows the chest a beat late. Each stride swings a little differently (set at the footstrike).
   */
  private doFlow(p: Pose, dt: number, br: number, bAmp: number): Pose {
    if (this.reduced || dt <= 0) { this.chest.x = 0; this.chest.v = 0; this.neck.x = p.nk; return p; }
    const vy = (p.py - this.prevPy) / dt, ay = (vy - this.prevVy) / dt; this.prevPy = p.py; this.prevVy = vy;
    const busy = !!(this.roll || this.flip || (this.down && this.down.st !== 'hold') || (this.power && this.power.fired && this.power.t < this.power.snap + 0.4));
    if (!busy) this.chest.v += -(clamp(ay, -6000, 6000) * FLOW.ky + this.a * FLOW.ka) * FLOW.k * dt;
    const run = smooth01(this.v / JOG_V), target = busy ? 0 : br * bAmp * 0.9 + run * 2.2 - this.e * 2;
    this.chest.step(target, dt); const bd = clamp(this.chest.x, -9, 9);
    // the head: in a roll or flip it rides with the body; otherwise it trails the chest and nods a touch per stride
    if (busy) this.neck.x = p.nk; else this.neck.stepAngle(p.nk + bd * 0.8 + this.nodT * run, dt);
    // the shoulders ride with the arms: each lifts a little as its arm swings forward and up, and with each breath
    const lift = (ua: number) => (clamp(ua / 40, -1, 1.4) * 1.7 * run + br * bAmp * 0.35) * FLOW.k, reach = (ua: number) => clamp(ua / 40, -1, 1.2) * 1.4 * run * FLOW.k;
    // hands: loose at rest, loosely curled when running, unless a move asks for more
    const g0 = lerp(0.22, 0.7, run);
    return { ...p, bd: bd + (p.bd ?? 0), nk: this.neck.x, s1: lift(p.ua1) + (p.s1 ?? 0), s2: lift(p.ua2) + (p.s2 ?? 0), c1: reach(p.ua1) + (p.c1 ?? 0), c2: reach(p.ua2) + (p.c2 ?? 0), g1: p.g1 ?? g0, g2: p.g2 ?? g0 };
  }

  /**
   * The won-day moment. He's walking. Time slows (the song slows with it, like tape), the camera comes in close, a light
   * rises in him, his eyes catch, and on the beat it all snaps back to speed: he walks on taller, the eye light fading.
   * Keeps to real time (`real`) so the snap lands where the page asked.
   */
  private doPower(p: Pose, dt: number, real: number): Pose {
    const W = this.power, c = this.cel, f = this.face, ease = (k: number) => 1 - Math.exp(-real * k);
    if (!W) { this.view = 'side'; this.whip = 0; this.frontK = 0; this.talkK = -1; this.speaking = false; for (const k of ['charge', 'zoom', 'dim', 'tape', 'flash'] as const) c[k] += (0 - c[k]) * ease(3); c.aura += (0 - c.aura) * ease(1.2); f.eye += (0 - f.eye) * ease(1.5); f.jaw += (0 - f.jaw) * ease(6); f.brow += (0 - f.brow) * ease(3); return p; }
    W.t += real; const t = W.t, S = W.snap, s0 = Math.max(0.4, S - M_SLOW), s1 = s0 + M_IN, cut = W.cut, tEnd = cut + W.talk, tOut = tEnd + 0.15;
    // the camera: when it first comes round to the front (never for the push-in), the cut to him close, the whip back
    const tIn = W.shot === 1 ? cut : W.shot === 2 ? Math.max(0.35, s0 - 0.55) : s0 + M_TURN;
    const bump = (u: number) => Math.max(0, 1 - Math.abs(u) / 0.16);
    this.view = !this.reduced && t >= tIn && t < tOut ? 'front' : 'side';
    this.whip = this.reduced ? 0 : (W.shot === 1 ? 0 : bump(t - tIn)) - bump(t - tOut);
    this.frontK = clamp((t - tIn) / Math.max(0.3, cut - tIn), 0, 1);
    this.talkK = t >= cut && t < tOut ? clamp((t - cut) / W.talk, 0, 1) : -1;
    // the line is on screen (the app shows it) from 0.35 s into the cut until just before he lowers his hand
    this.speaking = t > cut + 0.35 && t < tEnd - 0.12;
    this.closeK = this.reduced || t < cut || t >= tOut ? 0 : smooth01((t - cut - 0.26) / 0.5);
    if (t < S) {
      const u = smooth01((t - s0) / M_IN);
      W.ts = lerp(1, M_MIN, u); c.tape = u; c.dim = 0.32 * u; c.flash = 0; c.aura = 0;
      c.zoom = W.shot === 1 && !this.reduced ? 0.62 * smooth01((t - s0) / (S - s0)) : 0;
      c.charge = smooth01((t - s1) / (S - s1));
      // the eyes: a flicker of light, then they catch just before the beat
      const e0 = S - 0.62, e1 = S - 0.2; f.eye = t < e0 ? 0 : t < e1 ? 0.3 * smooth01((t - e0) / 0.2) * (0.75 + 0.25 * Math.sin(t * 37)) : 0.3 + 0.7 * smooth01((t - e1) / 0.16);
      f.brow = 0.7 * u; this.conf = 0.55 * u;
    } else {
      if (!W.fired) { W.fired = true; this.events.push({ kind: 'burst', x: 4, power: 0.5 }); this.chest.v -= 45; this.arms[0].v -= 40; this.arms[2].v -= 40; }
      const s = t - S;
      W.ts = 1; c.tape = 0; c.flash = Math.exp(-s * 5); c.charge = Math.max(0, 1 - s * 2.5); c.dim = 0;
      c.zoom = W.shot === 1 && t < cut && !this.reduced ? 0.62 : 0; c.aura = 0.38 * Math.exp(-s / 0.9);
      f.eye = 1 - smooth01((t - tOut - 0.6) / 1.0); f.brow = 0.4 * (1 - smooth01(s / 1.5)) + 0.25 * (this.talkK >= 0 ? 1 : 0); this.conf = 1;
      // the talk: he plants, the near arm comes up and points at the lens (the arm's springs give it its weight), the jaw moves with the words
      if (this.talkK >= 0) {
        this.wantWalk = false;
        const up = smooth01((t - cut - 0.18) / 0.3) * (1 - smooth01((t - tEnd + 0.3) / 0.35));
        if (!this.reduced && up > 0) { p = { ...p, ua1: lerp(p.ua1, 80, up), fa1: lerp(p.fa1, 98, up), g1: 1, pt: up, look: lerp(p.look, -4, up) }; }
        f.jaw = this.speaking ? 0.18 + 0.16 * Math.abs(Math.sin(t * 10.5)) * (0.6 + 0.4 * Math.sin(t * 3.1)) : f.jaw * Math.exp(-real * 10);
      } else { f.jaw *= Math.exp(-real * 10); if (t >= tOut && t < W.end - 1.1) this.wantWalk = true; }
      if (t > W.end - 1.1) this.wantWalk = false;
      if (t > W.end && this.v < 3) { this.power = null; this.wantWalk = false; this.talkK = -1; this.speaking = false; this.e = Math.max(this.e, 0.2); this.lookUp(2.2); }
    }
    if (this.reduced) { W.ts = 1; c.tape = 0; c.zoom = 0; c.flash = 0; this.view = 'side'; }
    return p;
  }

  private doRoll(p: Pose, dt: number): Pose {
    const R = this.roll; if (!R) return p; R.t += dt;
    if (R.st === 'dive') {   // a low dive forward, hands reaching for the ground
      const k = clamp(R.t / 0.2, 0, 1), q = mix(R.from, DIVE, smooth01(k)); q.py -= 5 * Math.sin(Math.PI * k);
      if (R.t < 0.2) return q;
      const th = 180 - DIVE.sp; R.base = toBody(DIVE, th); R.rot = th; this.arms.forEach((s) => (s.x += th));
      // the ground's impulse at contact sets him rolling: as if already tucked, turning at v / r; from then on his angular momentum is conserved
      this.rc = 30; R.L = inertia(TUCK) * (this.v / 30); R.st = 'tuck'; R.t = 0;
      this.events.push({ kind: 'thud', x: 24, power: 0.7 });
    }
    if (R.st === 'tuck' || R.st === 'open') {
      let q = R.st === 'tuck' ? mix(R.base!, TUCK, smooth01(R.t / 0.15)) : mix(R.base!, SQUAT, smooth01(R.t / 0.24));
      // angular momentum is conserved: tucked he spins faster, opening up slows him
      const omega = Math.max(R.L / inertia(q), R.st === 'open' ? 2.6 : 0); R.rot += omega * dt / D;
      q.rot = R.rot; const [g, rc] = rollGround(q); this.rc += (clamp(rc, 24, 38) - this.rc) * (1 - Math.exp(-dt * 8));   // a rounded back keeps the rolling radius steady
      q = { ...q, py: lerp(q.py, g.py, R.st === 'tuck' ? smooth01(R.t / 0.06) : 1) };
      // rolling without slipping: the ground passes at the speed of the contact point
      const vr = omega * this.rc, v0 = this.v; this.v += (vr - this.v) * (1 - Math.exp(-dt * 7)); this.a = (this.v - v0) / Math.max(dt, 1e-3);
      R.dust += dt; if (R.dust > 0.07) { R.dust = 0; this.events.push({ kind: 'dust', x: q.px + 10, power: 0.45 }); }
      if (R.st === 'tuck' && R.rot >= 292) { R.base = q; R.st = 'open'; R.t = 0; }
      else if (R.st === 'open' && R.rot >= 360) { q.rot = 360; R.base = q; R.st = 'rise'; R.t = 0; this.events.push({ kind: 'land', x: 6, power: 1 }); this.drop.v += 60; this.slowT = 1.8; }
      return q;
    }
    // rise: out of the squat into the run, back in the world frame
    const base = { ...R.base!, rot: 0 }; for (const k of ANG) if (k !== 'look') base[k] -= 360;
    const q = mix(base, p, smooth01(R.t / 0.3)); if (R.t >= 0.3) this.roll = null; return q;
  }

  private doFlip(p: Pose, idle: Pose, dt: number): Pose {
    const F = this.flip; if (!F) return p; F.t += dt;
    // the load: knees bend, arms go back, as you would before jumping
    const crouch = plant({ ...idle, py: idle.py + 16, sp: 168, look: idle.look + 6 }); crouch.ua1 = -40; crouch.fa1 = -25; crouch.ua2 = -46; crouch.fa2 = -30;
    if (F.st === 'load') {
      const q = mix(F.from, crouch, smooth01(F.t / 0.24)); if (F.t < 0.24) return q;
      F.st = 'air'; F.t = 0; F.pivot0 = crouch.py + 15 * Math.cos(crouch.sp * D); F.L = flipMomentum(F.T); F.rot = 0;
      this.events.push({ kind: 'dust', x: 4, power: 0.7 }); this.drop.x = 0; this.drop.v = 0;
    }
    if (F.st === 'air') {   // a true ballistic flight: up at g·T/2, back down under gravity
      const T = F.T, t = Math.min(F.t, T), h = (G * T / 2) * t - G * t * t / 2;
      const q = airPose(t, F.rot); F.rot = Math.min(360, F.rot + (F.L / inertia({ ...q, rot: F.rot })) * dt / D);
      q.rot = F.rot; q.py = (F.pivot0 - h) - 15 * Math.cos(q.sp * D); this.v = 70;
      if (F.t < T) return q;
      F.st = 'land'; F.t = 0; F.base = { ...q, rot: 0 }; for (const k of ANG) if (k !== 'look') F.base[k] -= F.rot;
      this.v = 0; this.drop.v += 110; this.events.push({ kind: 'land', x: 4, power: 1 }); this.slowT = 1.8;
    }
    const q = mix(F.base!, idle, smooth01(F.t / 0.45)); if (F.t >= 0.45) this.flip = null; return q;
  }

  private doDown(p: Pose, idle: Pose, dt: number): Pose {
    const Dn = this.down; if (!Dn) return p; Dn.t += dt;
    const br = Math.sin(this.breath), kneel = groundAny({ ...KNEEL, sp: KNEEL.sp + br * 2.2, ua1: KNEEL.ua1 + br * 2 });
    if (Dn.st === 'fall') {   // a stagger, then down onto one knee, a hand finding the ground
      if (Dn.t < 0.35) return groundAny(mix(Dn.from, STUMBLE, smooth01(Dn.t / 0.35)));
      const q = groundAny(mix(STUMBLE, KNEEL, smooth01((Dn.t - 0.35) / 0.4)));
      if (Dn.t >= 0.75 && !Dn.hit) { Dn.hit = true; this.events.push({ kind: 'land', x: -6, power: 0.6 }); this.e = Math.max(this.e, 0.9); }
      if (Dn.t >= 0.8) { Dn.st = 'hold'; Dn.t = 0; } return q;
    }
    if (Dn.st === 'hold') return kneel;
    // rise: push off the front knee, stand, and look up at the landmarks
    if (Dn.t < 0.5) return groundAny(mix(kneel, PUSH, smooth01(Dn.t / 0.5)));
    const q = mix(groundAny(PUSH), idle, smooth01((Dn.t - 0.5) / 0.6)); if (Dn.t >= 1.1) { this.down = null; this.lookUp(3); } return q;
  }

  private doFloat(p: Pose, idle: Pose, dt: number): Pose {
    if (this.mode === 'float' && !this.fl && this.v < 0.12 * JOG_V) this.fl = { st: 'crouch', t: 0, total: 0 };
    const F = this.fl; if (!F) { this.floatW += (0 - this.floatW) * (1 - Math.exp(-dt * 2.5)); return p; }
    F.t += dt; F.total += dt;
    if (this.mode !== 'float' && F.st !== 'down') { F.st = 'down'; F.t = 0; F.from = this.last; }
    // a small crouch first: you push off the ground before you rise
    const crouch = (): Pose => { const c = plant({ ...idle, py: idle.py + 11 }); c.sp -= 6; c.ua1 = -30; c.fa1 = -12; c.ua2 = -36; c.fa2 = -20; c.look += 8; return c; };
    let q = p;
    if (F.st === 'crouch') { q = mix(p, crouch(), smooth01(F.t / 0.3)); if (F.t >= 0.3) { F.st = 'up'; F.t = 0; } }
    else if (F.st === 'up') { const k = clamp(F.t / 1.4, 0, 1); q = mix(crouch(), floatPose(this.t), 1 - (1 - k) ** 3); if (k >= 1) { F.st = 'hover'; F.t = 0; } }
    else if (F.st === 'hover') q = floatPose(this.t);
    else {   // down: he drops the last bit under gravity, feet first, and the legs take the landing
      const k = clamp(F.t / 0.8, 0, 1), air = plant({ ...idle, py: idle.py - 22 * (1 - k * k) });
      air.ft1 = Math.min(air.ft1, -18 * (1 - k)); air.ft2 = Math.min(air.ft2, -18 * (1 - k)); q = mix(F.from!, air, smooth01(k * 1.25));
      if (k >= 1) { this.fl = null; this.drop.v += 75; this.events.push({ kind: 'land', x: 2, power: 0.8 }); }
    }
    const want = F.st === 'down' ? 0 : smooth01((F.total - 0.25) / 1.2); this.floatW += (want - this.floatW) * (1 - Math.exp(-dt * 3));
    return q;
  }
}
