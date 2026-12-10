/*
 * The stickman hero's stage: a 2D canvas behind the tracker with the same API as the 3D world, so the app can use
 * either. He stands on his rooftop with presence, reacts to each task, breathes with the music, and the day-won
 * cinematic is a run, a low dash and a leap onto the next rooftop, landing on the beat.
 * Movement: key poses per step with locked feet (Move v2 in the lab).
 */
import { CALM, PALMS, ALT, drift, rain, hsl, type Drop, type Env, D, lerp, clamp, EZ, ez, dir, add, hash, n1, spring, rgba, mixc, setTarget, view, g, STRIKER as B, legLen, PO, EX, exMix, lp, skel, ik, pal, world, finish, figure, lit, aura, motes, chain, stepChain, scarf, collar, WORLD, ground, L, type V, type Pose, type Spr, type Realm, type Pal, type Cam, type Sk } from './engine';
import type { AudioFrame } from '../audio/band';
import { gear, stepGear, drawBehind, drawOver, drawSparks, scarfStyle, sigil, rays, cracks, prop as drawProp, step as trailStep, topTier, type Look } from './gear';
import { IDLES, pool, fall, ledgeSit, type IdleDef, type IdleFx, type Atmo, type CamMove } from './idles';
import type { Script } from '../world/cinema';
import type { DayLight, Mark, Phase } from '../world/world';

export interface HeroOptions { colour: string; music?: () => AudioFrame; manual?: boolean; realm?: Realm; reduce?: boolean }

/* ---------- the rooftops: home on the left, the next rooftop up across a gap ---------- */
const GAP0 = 330, GAP1 = 450, UP = -30, AH = 2.6, JUMP_X = GAP0 - 40, VAULT_X = 170, WALL = -140;

/* ---------- the director (Phase E): each won day's scene is built from parts ---------- */
export interface Plan { name: string; speed: number; route: 'leap' | 'vault' | 'climb'; landing: 'touch' | 'kneel' | 'roll' | 'slide'; cam: 'track' | 'low' | 'wide'; finish: 'hold' | 'look' | 'flare' }
const P_ = (name: string, speed: number, route: Plan['route'], landing: Plan['landing'], cam: Plan['cam'], finish: Plan['finish']): Plan => ({ name, speed, route, landing, cam, finish });
/** Twelve scenes in a set order, so ten won days in a row are ten different scenes; milestones get the climb. */
export const SCENES: Plan[] = [
  P_('The leap', 305, 'leap', 'touch', 'track', 'hold'),
  P_('Over the tank', 300, 'vault', 'roll', 'low', 'look'),
  P_('The wall', 310, 'climb', 'touch', 'wide', 'hold'),
  P_('The kneel', 320, 'leap', 'kneel', 'low', 'flare'),
  P_('The slide', 335, 'leap', 'slide', 'track', 'look'),
  P_('Vault and kneel', 305, 'vault', 'kneel', 'wide', 'flare'),
  P_('The roll', 315, 'leap', 'roll', 'wide', 'hold'),
  P_('Up the wall, at speed', 345, 'climb', 'touch', 'low', 'flare'),
  P_('Vault and slide', 320, 'vault', 'slide', 'low', 'hold'),
  P_('The long leap', 345, 'leap', 'touch', 'wide', 'look'),
  P_('Vault and roll', 310, 'vault', 'roll', 'track', 'flare'),
  P_('The quiet one', 290, 'leap', 'kneel', 'track', 'look')
];
export const sceneFor = (n: number, big = false): Plan => (big ? { ...SCENES[7], name: 'The climb' } : SCENES[((n % SCENES.length) + SCENES.length) % SCENES.length]);
function layout(plan: Plan = SCENES[0]) {
  const upY = plan.route === 'climb' ? WALL : UP;
  WORLD.roofs = [{ x0: -4000, x1: GAP0, y: 0 }, { x0: GAP1, x1: 4000, y: upY }];
  WORLD.props = [{ t: 'tank', x: plan.route === 'vault' ? VAULT_X : -150, y: 0 }, { t: 'ant', x: -235, y: 0 }, { t: 'tank', x: 760, y: upY }, { t: 'ant', x: 840, y: upY }];
}

/* ---------- movement: key poses (walk and run), blended along curves ---------- */
const KF = ['th1', 'sh1', 'ft1', 'th2', 'sh2', 'ft2', 'ua1', 'fa1', 'ua2', 'fa2', 'dy', 'lean'];
type Key = Record<string, number>;
const mirK = (k: Key): Key => ({ ...k, th1: k.th2, sh1: k.sh2, ft1: k.ft2, th2: k.th1, sh2: k.sh1, ft2: k.ft1, ua1: k.ua2, fa1: k.fa2, ua2: k.ua1, fa2: k.fa1 });
const mkK = (h: [number, Key][]): [number, Key][] => h.concat(h.map(([p, k]) => [p + 0.5, mirK(k)] as [number, Key]));
const WK = mkK([[0, { th1: 22, sh1: 16, ft1: 112, th2: -18, sh2: -34, ft2: 55, ua1: -18, fa1: -8, ua2: 16, fa2: 36, dy: 0, lean: 3 }],
  [0.1, { th1: 16, sh1: 2, ft1: 92, th2: -14, sh2: -50, ft2: 32, ua1: -20, fa1: -10, ua2: 19, fa2: 42, dy: 3, lean: 3.5 }],
  [0.25, { th1: 2, sh1: -4, ft1: 92, th2: 18, sh2: -36, ft2: 75, ua1: -2, fa1: 6, ua2: 4, fa2: 18, dy: -1, lean: 3 }],
  [0.37, { th1: -10, sh1: -16, ft1: 72, th2: 30, sh2: 10, ft2: 104, ua1: 12, fa1: 24, ua2: -12, fa2: -2, dy: -2.5, lean: 2.5 }]]);
const RK = mkK([[0, { th1: 28, sh1: 6, ft1: 100, th2: -12, sh2: -95, ft2: -30, ua1: -42, fa1: 42, ua2: 38, fa2: 128, dy: 0, lean: 13 }],
  [0.09, { th1: 10, sh1: -18, ft1: 92, th2: 12, sh2: -112, ft2: -45, ua1: -46, fa1: 38, ua2: 42, fa2: 132, dy: 5, lean: 14 }],
  [0.28, { th1: -26, sh1: -30, ft1: 40, th2: 78, sh2: 2, ft2: 95, ua1: -8, fa1: 72, ua2: 8, fa2: 100, dy: -1.5, lean: 13 }],
  [0.4, { th1: -22, sh1: -72, ft1: 5, th2: 46, sh2: 14, ft2: 100, ua1: 30, fa1: 118, ua2: -36, fa2: 48, dy: -5, lean: 12 }]]);
function cyc(keys: [number, Key][], ph: number): Key {
  ph = ((ph % 1) + 1) % 1; const n = keys.length; let i = n - 1; for (let j = 0; j < n; j++) if (keys[j][0] <= ph) i = j;
  const i1 = (i + 1) % n, p0 = keys[i][0], p1 = i1 ? keys[i1][0] : 1, u = (ph - p0) / (p1 - p0 || 1), a = keys[(i - 1 + n) % n][1], b = keys[i][1], c = keys[i1][1], d = keys[(i + 2) % n][1], o: Key = {};
  for (const f of KF) { const P0 = a[f], P1 = b[f], P2 = c[f], P3 = d[f]; o[f] = 0.5 * (2 * P1 + (-P0 + P2) * u + (2 * P0 - 5 * P1 + 4 * P2 - P3) * u * u + (-P0 + 3 * P1 - 3 * P2 + P3) * u * u * u); }
  return o;
}
const keyAt = (ph: number, gg: number): Key => { const w = cyc(WK, ph), r = cyc(RK, ph), o: Key = {}; for (const f of KF) o[f] = lerp(w[f], r[f], gg); return o; };
const fkAnk = (P: V, th: number, sh: number): V => add(add(P, dir(th), B.th), dir(sh), B.sl);
const AIR = [lp(PO.presence, PO.presence, 0), lp(PO.presence, PO.presence, 0), lp(PO.presence, PO.presence, 0)];
Object.assign(AIR[0], { sp: 166, nk: 166, hd: -6, ua1: -60, fa1: -20, ua2: 120, fa2: 150, th1: 85, sh1: 0, ft1: 100, th2: -35, sh2: -60, ft2: 30 });
Object.assign(AIR[1], { sp: 172, nk: 172, hd: -4, ua1: -110, fa1: -140, ua2: 110, fa2: 140, th1: 105, sh1: 20, ft1: 110, th2: 60, sh2: -30, ft2: 70 });
Object.assign(AIR[2], { sp: 160, nk: 162, hd: 6, ua1: 50, fa1: 75, ua2: -70, fa2: -50, th1: 75, sh1: 20, ft1: 100, th2: 55, sh2: 10, ft2: 95 });
const airPose = (u: number) => (u < 0.45 ? lp(AIR[0], AIR[1], EZ.sine(u / 0.45)) : lp(AIR[1], AIR[2], EZ.sine(clamp((u - 0.45) / 0.4, 0, 1))));
interface Foot { pl: boolean; px: number; py: number; ax: number; ay: number; fa: number; th: number; sh: number; sx: number; sy: number; th0: number; sh0: number; lt: number }
export interface Mover { plan?: Plan; rot: number; vt0: number; x: number; y: number; vx: number; vy: number; acc: number; ph: number; gg: number; mode: 'gait' | 'pre' | 'air' | 'land' | 'vault' | 'roll' | 'slide'; feet: Foot[]; hy: Spr; sp: Spr; nk: Spr; dash: Spr; pose: Pose; jt: number; lgy: number; air: { t: number; p0: Pose }; land: { t: number; x0: number; vx: number; h0: number; p0: Pose; gy: number; fA: V[]; f: V[] } | null; dust: { x: number; y: number; t: number }[]; vt: (t: number) => number }
const foot = (x: number, gy: number): Foot => ({ pl: true, px: x, py: gy - AH, ax: x, ay: gy - AH, fa: 92, th: 0, sh: 0, sx: 0, sy: 0, th0: 0, sh0: 0, lt: 0 });
export function mover(x: number, vt: (t: number) => number): Mover {
  const gy = ground(x), y0 = gy - AH - legLen(B) * 0.982;
  return { rot: 0, vt0: 0, x, y: y0, vx: 0, vy: 0, acc: 0, ph: 0, gg: 0, mode: 'gait', feet: [foot(x + 9, gy), foot(x - 10, gy)], hy: { x: y0 }, sp: { x: 181 }, nk: { x: 183 }, dash: { x: 0 }, pose: { ...PO.presence }, jt: 0, lgy: gy, air: { t: 0, p0: PO.presence }, land: null, dust: [], vt };
}
export function stepMover(S: Mover, t: number, dt: number) {
  const Lg = legLen(B);
  if (S.mode === 'gait' || S.mode === 'pre') {
    const acc = clamp((S.vt(t) - S.vx) * 3.2, -520, 420); S.acc = acc; S.vx = Math.max(0, S.vx + acc * dt); S.x += S.vx * dt;
    const gg = (S.gg = clamp((S.vx - 120) / 170, 0, 1)), beta = lerp(0.62, 0.34, gg), mv = S.vx > 3; if (mv) S.ph = (S.ph + (S.vx * dt) / lerp(117, 207, gg)) % 1;
    spring(S.dash, 90, S.mode === 'pre' ? 0 : clamp((S.x - (JUMP_X - 170)) / 110, 0, 1) * (S.vx > 200 ? 1 : 0), dt);
    const kp = keyAt(S.ph, gg), k = clamp(S.vx / 40, 0, 1); let gy = ground(S.x); if (gy > 1e3) gy = S.lgy; else S.lgy = gy;
    let yt = gy - AH - lerp(Lg * 0.982, lerp(73.1, 72.7, gg) - kp.dy, k) + S.dash.x * 4; if (S.mode === 'pre') yt += 12 * EZ.out(clamp((t - S.jt) / 0.12, 0, 1));
    spring(S.hy, 700, yt, dt); S.y = S.hy.x; const P: V = [S.x, S.y];
    S.feet.forEach((f, i) => {
      const fp = (((S.ph - i * 0.5) % 1) + 1) % 1, st = !mv || fp < beta, th = i ? kp.th2 : kp.th1, sh = i ? kp.sh2 : kp.sh1, fa = i ? kp.ft2 : kp.ft1;
      if (st) {
        if (!f.pl) { const a = fkAnk(P, th, sh); f.pl = true; f.px = a[0]; f.py = ground(f.px) - AH; if (gg > 0.4) S.dust.push({ x: f.px, y: f.py + AH, t }); }
        f.fa = mv ? fa : i ? 86 : 92;
        if (f.fa >= 92) { f.ax = f.px; f.ay = f.py; } else { const tx = f.px + Math.sin(92 * D) * B.ft, ty = f.py + Math.cos(92 * D) * B.ft; f.ax = tx - Math.sin(f.fa * D) * B.ft; f.ay = ty - Math.cos(f.fa * D) * B.ft; }
        if (!mv) { f.ax = f.px = S.x + (i ? -10 : 9); f.ay = f.py = gy - AH; }
        [f.th, f.sh] = ik(P, [f.ax, f.ay], B); f.lt = t;
      } else {
        if (f.pl) { f.pl = false; f.lt = t; f.th0 = f.th; f.sh0 = f.sh; }
        const w = EZ.out(clamp((t - f.lt) / 0.07, 0, 1)); f.th = lerp(f.th0, th, w); f.sh = lerp(f.sh0, sh, w); f.fa = fa; [f.ax, f.ay] = fkAnk(P, f.th, f.sh);
      }
    });
    const lean = kp.lean * k + clamp(acc * 0.022, -7, 12) + S.dash.x * 11; spring(S.sp, 160, 180 - lean + (mv ? 0 : Math.sin(t * 1.75) * 0.7), dt); spring(S.nk, 90, S.sp.x + lerp(2, 6, gg), dt);
    const kl = keyAt(S.ph - 0.05, gg), pr = PO.presence, dsh = S.dash.x;
    let ua1 = lerp(pr.ua1, kp.ua1, k), ua2 = lerp(pr.ua2, kp.ua2, k), fa1 = lerp(pr.fa1, kl.fa1, k), fa2 = lerp(pr.fa2, kl.fa2, k);
    ua1 = lerp(ua1, -68, dsh); ua2 = lerp(ua2, -60, dsh); fa1 = lerp(fa1, -42, dsh); fa2 = lerp(fa2, -34, dsh);
    if (S.mode === 'pre') { const u = EZ.out(clamp((t - S.jt) / 0.12, 0, 1)); ua1 = lerp(ua1, -58, u); ua2 = lerp(ua2, -48, u); fa1 = lerp(fa1, -30, u); fa2 = lerp(fa2, -20, u); }
    const nk = S.nk.x; S.pose = { sp: S.sp.x, nk, hd: nk - 180 + lerp(3, 1, gg) - dsh * 5, ua1, fa1, ua2, fa2, th1: S.feet[0].th, sh1: S.feet[0].sh, ft1: S.feet[0].fa, th2: S.feet[1].th, sh2: S.feet[1].sh, ft2: S.feet[1].fa };
    if (S.mode === 'gait' && S.plan?.route === 'vault' && S.x >= VAULT_X - 34 && S.x < VAULT_X && S.vx > 150) { S.mode = 'vault'; S.jt = t; S.vt0 = S.y; S.air = { t: 0, p0: { ...S.pose } }; return; }
    if (S.mode === 'gait' && S.vx > 200 && S.x >= JUMP_X && S.feet.some((f) => f.pl)) { S.mode = 'pre'; S.jt = t; }
    else if (S.mode === 'pre' && t - S.jt >= 0.14) { S.mode = 'air'; S.vy = -265; S.air = { t: 0, p0: { ...S.pose } }; }
    return;
  }
  if (S.mode === 'vault') {
    // a speed vault: hands on the tank, legs swing over to the side, back to running
    const u = clamp((t - S.jt) / 0.46, 0, 1); S.x += S.vx * 0.92 * dt; S.y = S.vt0 - Math.sin(Math.PI * u) * 30;
    const k = Math.sin(Math.PI * u), vp: Pose = { sp: 150, nk: 150, hd: 10, ua1: 6, fa1: 2, ua2: 14, fa2: 6, th1: 100, sh1: 30, ft1: 120, th2: 72, sh2: -8, ft2: 90 };
    S.pose = lp(S.air.p0, vp, EZ.sine(clamp(k * 1.6, 0, 1)));
    if (u >= 1) { S.mode = 'gait'; S.feet.forEach((f) => (f.pl = false)); S.dust.push({ x: S.x + 10, y: ground(S.x), t }); }
    return;
  }
  if (S.mode === 'roll') {
    // a forward roll out of the landing: tuck, turn once, come up running slow
    const u = clamp((t - S.jt) / 0.62, 0, 1); S.x += lerp(S.vx * 0.5, 40, u) * dt; S.rot = EZ.io(u) * 360;
    const gy = ground(S.x) - AH, tuck: Pose = { sp: 130, nk: 118, hd: 20, ua1: 70, fa1: 140, ua2: 60, fa2: 130, th1: 150, sh1: -30, ft1: 40, th2: 140, sh2: -40, ft2: 30 };
    S.pose = lp(S.air.p0, tuck, EZ.out(clamp(u * 4, 0, 1)) * (1 - EZ.io(clamp((u - 0.8) / 0.2, 0, 1))));
    S.y = gy - lerp(26, 22, Math.sin(Math.PI * u)) + (u > 0.8 ? -(u - 0.8) * 120 : 0);
    if (u >= 1) { S.rot = 0; S.mode = 'land'; S.land = { t: 0.3, x0: S.x, vx: 40, h0: gy - S.y, p0: { ...PO.land }, gy, fA: [[S.x + 20, gy], [S.x, gy]], f: [[S.x + 30, gy], [S.x + 4, gy]] }; S.plan = { ...S.plan!, landing: 'touch' }; }
    return;
  }
  if (S.mode === 'slide') {
    // a slide-stop: hips low, the lead leg out, the back hand trailing, dust until it stops
    const u = clamp((t - S.jt) / 0.7, 0, 1), v = S.vt0 * (1 - u) ** 1.6; S.x += v * dt; const gy = ground(S.x) - AH;
    const sl: Pose = { sp: 194, nk: 186, hd: -6, ua1: 40, fa1: 60, ua2: -40, fa2: -30, th1: 70, sh1: 80, ft1: 150, th2: 30, sh2: -112, ft2: -80 };
    S.pose = lp(S.air.p0, sl, EZ.out(clamp(u * 5, 0, 1))); S.y = gy - 26;
    if (hash(t * 33) < 0.35) S.dust.push({ x: S.x + 30, y: gy + AH, t });
    if (u >= 1) { S.mode = 'land'; S.land = { t: 0.3, x0: S.x, vx: 0, h0: gy - S.y, p0: { ...sl }, gy, fA: [[S.x + 34, gy], [S.x - 4, gy]], f: [[S.x + 30, gy], [S.x + 2, gy]] }; S.plan = { ...S.plan!, landing: 'touch' }; }
    return;
  }
  if (S.mode === 'air') {
    const rate = 1 - 0.45 * Math.exp(-((S.vy / 95) ** 2)); S.air.t += dt * rate; S.x += S.vx * dt * rate; S.vy += 760 * dt * rate; S.y += S.vy * dt * rate;
    S.pose = lp(S.air.p0, airPose(clamp(S.air.t / 0.78, 0, 1)), EZ.sine(clamp(S.air.t / 0.1, 0, 1)));
    const sk = skel(S.pose, [S.x, S.y], B);
    if (S.vy > 0) for (const pt of [sk.A1, sk.T1, sk.A2, sk.T2]) if (pt[1] >= ground(pt[0]) - 1) {
      const gy = ground(pt[0]) - AH; S.mode = 'land'; S.land = { t: 0, x0: S.x, vx: S.vx, h0: gy - S.y, p0: { ...S.pose }, gy, fA: [[sk.A1[0], sk.A1[1]], [sk.A2[0], sk.A2[1]]], f: [[S.x + 52, gy], [S.x + 6, gy]] }; S.dust.push({ x: S.x + 30, y: gy + AH, t }); break;
    }
    return;
  }
  const Ld = S.land!; Ld.t += dt; const lt = Ld.t;
  if (lt > 0.1 && lt - dt <= 0.1 && (S.plan?.landing === 'roll' || S.plan?.landing === 'slide')) { S.mode = S.plan.landing; S.jt = t; S.vt0 = Math.max(160, Ld.vx * 0.8); S.air = { t: 0, p0: { ...S.pose } }; S.vx = Ld.vx; return; }
  if (S.plan?.landing === 'kneel') {
    // the superhero kneel: down on one knee, a fist on the roof, a long hold, then up
    S.x = Ld.x0 + Ld.vx * 0.06 * (1 - Math.exp(-lt / 0.06)); const gy = Ld.gy, k = EZ.snap(clamp(lt / 0.12, 0, 1)), up = EZ.heavy(clamp((lt - 1.05) / 0.9, 0, 1));
    const kn: Pose = { ...PO.kneel, ua1: 4, fa1: -2, hd: 18 }, P: V = [S.x, lerp(lerp(Ld.gy - Ld.h0, gy - 41, k), gy - legLen(B) * 0.982, up)];
    const [a1, b1] = ik(P, [S.x + 9, gy], B), [a2, b2] = ik(P, [S.x - 10, gy], B), stand = { ...PO.presence, th1: a1, sh1: b1, ft1: 92, th2: a2, sh2: b2, ft2: 86 };
    S.pose = lp(lp(Ld.p0, kn, k), stand, up); S.y = P[1]; if (lt > 2.1) S.plan = { ...S.plan, landing: 'touch' }; return;
  }
  S.x = Ld.x0 + Ld.vx * 0.075 * (1 - Math.exp(-lt / 0.075));
  let h = lt < 0.11 ? lerp(Ld.h0, 0.5 * Lg, EZ.snap(lt / 0.11)) : lt < 0.46 ? lerp(0.5 * Lg, 0.475 * Lg, (lt - 0.11) / 0.35) : lerp(0.475 * Lg, 0.982 * Lg, EZ.heavy(clamp((lt - 0.46) / 0.95, 0, 1)));
  if (lt > 1.41) h += Math.sin(t * 1.75) * 0.35; S.y = Ld.gy - h; const P: V = [S.x, S.y];
  const up = lt < 0.11 ? lp(Ld.p0, PO.land, EZ.snap(lt / 0.11)) : lt < 0.46 ? PO.land : lp(PO.land, PO.presence, EZ.heavy(clamp((lt - 0.46) / 0.95, 0, 1)));
  /* lands wide, then two small settle steps into the standing stance */
  const fk = EZ.out(clamp(lt / 0.07, 0, 1)), s0 = EZ.io(clamp((lt - 1.55) / 0.3, 0, 1)), s1 = EZ.io(clamp((lt - 1.85) / 0.3, 0, 1));
  const f0: V = [lerp(lerp(Ld.fA[0][0], Ld.f[0][0], fk), S.x + 9, s0), lerp(Math.min(Ld.fA[0][1], Ld.gy), Ld.gy, fk) - Math.sin(Math.PI * s0) * 5];
  const f1: V = [lerp(lerp(Ld.fA[1][0], Ld.f[1][0], fk), S.x - 10, s1), lerp(Math.min(Ld.fA[1][1], Ld.gy), Ld.gy, fk) - Math.sin(Math.PI * s1) * 5];
  const [th1, sh1] = ik(P, f0, B), [th2, sh2] = ik(P, f1, B); S.pose = { ...up, th1, sh1, ft1: 92, th2, sh2, ft2: 86 };
}

/* ---------- physics helpers ---------- */
interface Osc { x: number; v: number }
interface Grain { x: number; y: number; vx: number; vy: number; gy: number; b: number }
/** a damped oscillator around a rest point: rings after an impulse, like a string, a branch or a lamp swinging */
const ring = (o: Osc, hz: number, zeta: number, dt: number, rest = 0) => { const w = 2 * Math.PI * hz; o.v += (-w * w * (o.x - rest) - 2 * zeta * w * o.v) * dt; o.x += o.v * dt; };
/** an envelope follower: fast to rise, slower to fall (seconds) */
const follow = (cur: number, x: number, att: number, rel: number, dt: number) => cur + (x - cur) * (1 - Math.exp(-dt / (x > cur ? att : rel)));

/* ---------- reactions to a finished task: small, never a celebration ---------- */
type React = (u: number, s: number, p: Pose) => void;
const REACTS: React[] = [
  (u, s, p) => { const e = Math.sin(Math.PI * u); p.hd += 9 * e * s; p.nk -= 2 * e * s; }, // a nod
  (u, s, p) => { const e = Math.sin(Math.PI * clamp(u * 1.3, 0, 1)); p.ua1 += 22 * e * s; p.fa1 += 95 * e * s; }, // a fist, checked
  (u, s, p) => { const e = Math.sin(Math.PI * u); p.sp -= 3 * e * s; p.nk -= 4 * e * s; p.hd -= 5 * e * s; }, // chest open, chin up
  (u, s, p) => { const e = Math.sin(2 * Math.PI * u) * (1 - u); p.ua1 -= 10 * e * s; p.ua2 += 10 * e * s; p.sp += 1.5 * e * s; }, // shoulder roll
  (u, s, p) => { const e = Math.sin(Math.PI * u); p.hd -= 8 * e * s; p.sp -= 1.5 * e * s; } // eyes to the horizon
];

/* ---------- the day-won leap, simulated once and played back on the beat ---------- */
interface Fr { x: number; y: number; pose: Pose; vx: number; mode: Mover['mode'] | 'climb'; dash: number; rot: number }
const DT = 1 / 120;
/**
 * Simulate a scene once: run (or sprint), maybe vault the tank, then leap the gap, or jump for the tall wall, catch
 * its ledge and climb; land in the plan's style. Returns frames, the moment of impact, where he ends up, and how long.
 */
export function simulateScene(plan: Plan = SCENES[0]) {
  layout(plan); const S = mover(0, (t) => (t < 0.3 ? 0 : plan.speed)); S.plan = { ...plan };
  const fr: Fr[] = []; let land = -1, t = 0, climb = -1, cx = 0, cy = 0; const E: V = [GAP1, WALL];
  while (t < 12) {
    if (climb < 0) {
      stepMover(S, t, DT);
      if (plan.route === 'climb' && S.mode === 'air' && S.x + 14 >= GAP1) { climb = t; land = t; cx = S.x; cy = S.y; S.dust.push({ x: GAP1, y: WALL + 40, t }); }
      fr.push({ x: S.x, y: S.y, pose: { ...S.pose }, vx: S.vx, mode: S.mode, dash: S.dash.x, rot: S.rot });
      if (land < 0 && S.mode === 'land') land = t;
      if (land > 0 && climb < 0 && t > land + (plan.landing === 'touch' ? 3.3 : 4)) break;
    } else {
      // caught the ledge: the hang, the pull-up and the mantle (the same climb as coming Back)
      const f = fall(0.45 + (t - climb), E), k = EZ.out(clamp((t - climb) / 0.14, 0, 1));
      fr.push({ x: lerp(cx, f.P[0], k), y: lerp(cy, f.P[1], k), pose: lp(fr[fr.length - 1].pose, f.pose, k), vx: 0, mode: 'climb', dash: 0, rot: 0 });
      if (f.done && t > climb + 6) break;
    }
    t += DT;
  }
  const last = fr[fr.length - 1];
  return { fr, land, dust: S.dust, top: { x: last.x, y: plan.route === 'climb' ? WALL : UP }, end: (fr.length * DT) - land + 0.3, plan };
}
export const simulateLeap = () => simulateScene(SCENES[0]);
/** Slow motion around the landing: down to `lo` a quarter second before it, held for `hold` seconds, then back. */
export const speedAt = (tau: number, C: number, lo = 0.3, hold = 1.2) => (tau < C - 0.25 ? 1 : tau < C ? lerp(1, lo, (tau - C + 0.25) / 0.25) : tau < C + hold ? lo : tau < C + hold + 0.4 ? lerp(lo, 1, EZ.io((tau - C - hold) / 0.4)) : 1);
/** how far the sim clock falls behind real time by the climax, for a given slow motion */
export const slowLag = (lo = 0.3) => 0.125 * (1 - lo);
/** the wall climb keeps moving: less slow motion, so the hang doesn't drag */
const slowOf = (plan: Plan) => (plan.route === 'climb' ? { lo: 0.62, hold: 0.45 } : { lo: 0.3, hold: 1.2 });

export function createHero(host: HTMLElement, opts: HeroOptions) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  host.appendChild(canvas);
  const cx = canvas.getContext('2d', { alpha: false })!;
  const music = opts.music ?? (() => ({ bass: 0, mid: 0, high: 0, beat: 0, level: 0 }) as AudioFrame);
  const reduce = !!opts.reduce;
  layout();
  let realm: Realm = opts.realm ?? 'dusk', phase: Phase = 'dark', frameX = 1, paused = false, disposed = false, raf = 0, ready: (() => void) | null = null, readyDone = false;
  let light: Spr = { x: 0 }, lightT = 0, auraT = 0.1, react = 0.06, won = false, onTop = false, gradeK: 'gold' | 'dawn' | null = null, focusOn = false, fuel = 1;
  let reacting: { at: number; f: React; s: number } | null = null, pulse = 0, burst = -9, fallAt = -9;
  /* the story: streak (sets the Drift), days won, a hard day, battery saver */
  let story = { streak: 0, wonTotal: 0, hard: false }, lowPower = false, homeX: number | null = null, facing = 1;
  /* idles: after 8 s without a touch; the first touch ends them at once */
  let lastTouch = 0, idleEnd = -9, idle: { def: IdleDef; t0: number; cam: CamMove; atmo: Atmo } | null = null, fx: IdleFx = {};
  const recent: string[] = [];
  let walker: { m: Mover; ox: number; oy: number; dir: 1 | -1; dist: number; stage: 'go' | 'stay' | 'back' | 'done'; ts: number; kind: 'ledge' | 'pace' } | null = null;
  /* what he wears (Phase D) */
  const G = gear(); let look: Look = {};
  const drops: Drop[] = [], inks: { x: number; y: number; vx: number; vy: number; a: number }[] = [];
  const altS: Spr = { x: ALT[opts.realm ?? 'dusk'] };
  const lights = new Map<string, { born: number; a: number }>();
  const sc = chain(7, 3.9), bodyAura: Spr = { x: 0.1 };
  /* today's scene (the director picks it from the days won); simulated once per scene and kept */
  const sims = new Map<string, ReturnType<typeof simulateScene>>();
  const simOf = (plan: Plan) => { let r = sims.get(plan.name); if (!r) { r = simulateScene(plan); sims.set(plan.name, r); } layout(plan); return r; };
  let scene = simOf(SCENES[0]), topX = scene.top.x, topY = scene.top.y;
  let sceneLocked = false, forceScene: Plan | null = null;
  const useScene = (plan: Plan) => { scene = simOf(plan); topX = scene.top.x; topY = scene.top.y; };
  let cine: { tau: number; s: number; C: number; sim: ReturnType<typeof simulateScene>; onEnd?: () => void; big: boolean; end: number; lo: number; hold: number } | null = null, settledAt = -9, camInit = false;
  let W = 1, H = 1, dpr = 1, last = 0, clock = 0;
  const resize = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = Math.max(1, Math.round(host.clientWidth * dpr)); H = Math.max(1, Math.round(host.clientHeight * dpr)); canvas.width = W; canvas.height = H; };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  function homePos(): V { return onTop ? [topX, topY] : [homeX ?? 0, 0]; }
  const touched = () => { lastTouch = clock; if (idle) stopIdle(); };
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const) addEventListener(ev, touched, { passive: true, capture: true });
  function startIdle(t: number) {
    const [hx] = homePos(), list = pool(story.streak, realm, !onTop && GAP0 - hx > 60, recent);
    const def = list[Math.floor(hash(t * 7.13) * list.length)]; if (!def) return;
    recent.push(def.id); if (recent.length > 3) recent.shift();
    const cams = def.cams ?? ['still'], atmos = def.atmos ?? ['clear'];
    idle = { def, t0: t, cam: cams[Math.floor(hash(t * 3.3) * cams.length)], atmo: atmos[Math.floor(hash(t * 5.9) * atmos.length)] };
    if (def.walk) { const [x, gy] = homePos(); walker = { m: mover(0, () => 0), ox: x, oy: gy, dir: 1, dist: def.walk === 'ledge' ? GAP0 - 20 - x : 64, stage: 'go', ts: t, kind: def.walk }; }
  }
  // dev only: force an idle or the fall, for testing
  if ((import.meta as unknown as { env: { DEV: boolean } }).env.DEV) (window as unknown as { __hero: unknown }).__hero = {
    idle: (id: string) => { stopIdle(); lastTouch = clock - 20; const def = IDLES.find((d) => d.id === id)!; idle = { def, t0: clock, cam: def.cams?.[0] ?? 'still', atmo: def.atmos?.[0] ?? 'clear' };
      if (def.walk) { const [x, gy] = homePos(); walker = { m: mover(0, () => 0), ox: x, oy: gy, dir: 1, dist: def.walk === 'ledge' ? GAP0 - 20 - x : 64, stage: 'go', ts: clock, kind: def.walk }; } },
    fall: () => { stopIdle(); onTop = false; fallAt = clock; camInit = false; },
    scene: (i: number) => { forceScene = SCENES[i]; }
  };
  function stopIdle() { idle = null; walker = null; fx = {}; facing = 1; idleEnd = clock; }
  /** walking idles: a separate mover on flat ground, placed and mirrored into the world */
  const FLAT = [{ x0: -1e5, x1: 1e5, y: 0 }];
  function stepWalker(t: number, dt: number): { pose: Pose; P: V } | null {
    const w = walker; if (!w) return null;
    const m = w.m, target = w.dist - 7;
    m.vt = () => (w.stage === 'go' || w.stage === 'back' ? (m.x < target - 30 ? 88 : Math.max(0, (target - m.x) * 2.6)) : 0);
    const saved = WORLD.roofs; WORLD.roofs = FLAT; try { stepMover(m, t - w.ts, dt); } finally { WORLD.roofs = saved; }
    const arrived = m.x >= target - 1.5 && m.vx < 6;
    if ((w.stage === 'go' || w.stage === 'back') && arrived) {
      if (w.stage === 'back') { w.stage = 'done'; stopIdle(); return null; }
      w.stage = 'stay'; w.ts = t;
    }
    const P: V = [w.ox + w.dir * m.x, w.oy + m.y]; let pose = m.pose;
    if (w.stage === 'stay') {
      const st = t - w.ts, hold = w.kind === 'ledge' ? 8 : 2.6;
      if (w.kind === 'ledge') { const q = ledgeSit(w.ox + w.dir * (target + 7) + 2, w.oy, t), k = ez(EZ.io, 0, 1, st) * (1 - ez(EZ.io, hold - 1, hold, st)); pose = lp(pose, q.pose, k); P[0] = lerp(P[0], q.P[0], k); P[1] = lerp(P[1], q.P[1], k); fx = { ex: k > 0.7 && Math.sin(st * 0.4) > 0.6 ? 'closed' : 'calm' }; }
      else { pose = { ...pose, hd: pose.hd + 16 * ez(EZ.io, 0.2, 0.8, st) * (1 - ez(EZ.io, 1.8, 2.4, st)) }; fx = { ex: 'calm' }; }
      if (st > hold) { // turn around and walk back
        const x = w.ox + w.dir * m.x; w.ox = x; w.dir = w.dir === 1 ? -1 : 1; w.dist = Math.abs(x - homePos()[0]); w.m = mover(0, () => 0); w.stage = 'back'; w.ts = t; facing = w.dir;
      }
    }
    facing = w.dir; return { pose, P };
  }
  /** standing with presence: breath, a slow weight shift, the reaction to a task, and Day One's kneel */
  function presence(t: number, x: number, gy: number): { pose: Pose; P: V } {
    const Lg = legLen(B), br = Math.sin(t * 1.75), sway = n1(t * 0.16 + 3) * 2.2 * ez(EZ.io, settledAt, settledAt + 2, t), P: V = [x + sway, gy - AH - Lg * 0.982 + br * 0.35];
    const p = { ...PO.presence }; p.sp += br * 0.7; p.nk = p.sp + 2; p.ua1 += br * 0.8; p.ua2 -= br * 0.5;
    if (reacting) { const u = (t - reacting.at) / 1.25; if (u >= 1) reacting = null; else reacting.f(clamp(u, 0, 1), reacting.s, p); }
    /* with the music: the head nods, the neck and knees take it, the arms follow a moment later */
    const nod = M.nod.x; p.hd += nod; p.nk += nod * 0.25; p.ua1 += nod * 0.3; p.ua2 -= nod * 0.2; P[1] += Math.max(0, nod) * 0.06;
    [p.th1, p.sh1] = ik(P, [x + 9, gy - AH], B); [p.th2, p.sh2] = ik(P, [x - 10, gy - AH], B); p.ft1 = 92; p.ft2 = 86;
    /* an idle, layered on top */
    if (idle?.def.apply) { const d = idle.def, it = t - idle.t0; fx = d.apply!(clamp(it / d.dur, 0, 1), it, p, P, gy, x) || {}; }
    return { pose: p, P };
  }
  /** the cinematic's own clock: sim time runs slower around the landing (integrated frame by frame) */
  function cineState(dt: number): { fr: Fr; tau: number; s: number } | null {
    if (!cine) return null; const tau = (cine.tau += dt); cine.s += speedAt(tau - dt / 2, cine.C, cine.lo, cine.hold) * dt;
    const sim = cine.sim, f = clamp(cine.s / DT, 0, sim.fr.length - 1), i = Math.floor(f), a = sim.fr[i], b = sim.fr[Math.min(i + 1, sim.fr.length - 1)], w = f - i;
    return { fr: { x: lerp(a.x, b.x, w), y: lerp(a.y, b.y, w), pose: lp(a.pose, b.pose, w), vx: a.vx, mode: a.mode, dash: a.dash, rot: lerp(a.rot, b.rot, w) }, tau, s: cine.s };
  }
  const cam: { x: Spr; y: Spr; h: Spr; r: Spr } = { x: { x: 40 }, y: { x: -90 }, h: { x: 240 }, r: { x: 0 } };

  /* ---------- the music, as physics: every element answers the song through springs, never by jumping ---------- */
  const GN = 240, gust = new Float32Array(GN); let gi = 0, gAcc = 0, gNow = 0;
  const osc = (): Osc => ({ x: 0, v: 0 });
  const M = { bass: 0, high: 0, level: 0, glow: 0, fog: 0, flick: 0, blink: 0, flash: 0, push: 0, kicks: 0, lastBlink: -9, w0: -200, lk: -9, lkv: 0, kick: 0,
    palms: PALMS.map(osc), wires: [osc(), osc()], ant: osc(), sun: osc(), nod: osc(), hair: osc(), bump: osc(), grains: [] as Grain[] };
  const env: Env = { ...CALM, palm: PALMS.map(() => 0), wire: [0, 0] };
  /** a calm sea breeze from the right that never quite settles */
  const breeze = (t: number) => -(150 + 90 * n1(t * 0.23) + 45 * n1(t * 0.9 + 5));
  /** the air that reaches a point `delay` seconds after a gust passed the right edge: gusts cross the city, they don't teleport */
  const windAt = (t: number, delay: number) => breeze(t - delay) + gust[(gi - 1 - Math.min(GN - 1, Math.round(delay * 60)) + GN * 2) % GN];
  function listen(f: AudioFrame, t: number, dt: number, hx: number, onStage: boolean) {
    // the body of the world (air, wires, trees) always answers; light answers more as the day is earned
    const phys = (0.55 + 0.45 * react) * (focusOn ? 0.4 : 1), light = (0.15 + 0.85 * react) * (focusOn ? 0.35 : 1);
    const beat = f.beat ?? 0, snare = f.snare ?? 0, hat = f.hat ?? 0, drop = f.drop ?? 0, playing = f.level > 0.02;
    // one hit is heard once: the beat grid and the drum detector can both report the same kick a few frames apart
    let k = f.kick ?? beat; if (k) { if (t - M.lk < 0.12) { const more = Math.max(0, k - M.lkv); M.lkv = Math.max(M.lkv, k); k = more; } else { M.lk = t; M.lkv = k; } }
    // physical pushes go with the hit's energy (squared): a soft grid beat barely plucks, a real kick drum does
    const kick = k * k; M.kick = kick;
    M.bass = follow(M.bass, f.bass, 0.03, 0.22, dt); M.high = follow(M.high, f.high, 0.02, 0.15, dt); M.level = follow(M.level, f.level, 0.15, 0.9, dt);
    // the air: the low end pushes, each kick sends a pressure gust, a drop a wall of it
    gNow = gNow * Math.exp(-dt / 0.35) - (kick * 120 + drop * 500) * phys;
    const g = gNow - M.bass * phys * 160; gAcc += dt; while (gAcc >= 1 / 60) { gAcc -= 1 / 60; gust[gi] = g; gi = (gi + 1) % GN; }
    // palms: heavy trunks lean late and overshoot; the crowns flutter in the fast air
    PALMS.forEach(([x], i) => { const u = x - cam.x.x * 0.55; ring(M.palms[i], 0.45 + i * 0.05, 0.18, dt, windAt(t, clamp((260 - u) / 220, 0, 3.5)) * 0.0003); env.palm[i] = M.palms[i].x; });
    const w0 = (M.w0 = windAt(t, 0.25));
    env.flut = clamp(Math.abs(w0) / 1100, 0, 0.7) + M.high * 0.25 * phys;
    // power lines ring like strings: the kick plucks the lower one, the snare the upper, the wind bows both
    ring(M.wires[0], 1.9, 0.06, dt, w0 * 0.004); ring(M.wires[1], 1.45, 0.07, dt, w0 * 0.003);
    if (kick) M.wires[0].v += kick * phys * 30; if (snare) M.wires[1].v += snare * phys * 20; if (drop) { M.wires[0].v += 70 * phys; M.wires[1].v -= 55 * phys; }
    env.wire[0] = M.wires[0].x; env.wire[1] = M.wires[1].x;
    // the mast on his roof flexes when the gust reaches it
    ring(M.ant, 1.1, 0.12, dt, windAt(t, 0.45) * 0.00008); env.ant = M.ant.x;
    // the sun swells a little on the kick and settles; the horizon glows with the song's loudness and flashes on a drop
    ring(M.sun, 1.3, 0.4, dt); if (kick) M.sun.v += kick * light * 7; env.sun = M.sun.x;
    M.flash = Math.max(M.flash * Math.exp(-dt / 0.9), drop);
    env.glow = M.glow = follow(M.glow, M.level * light + M.flash * 0.8, 0.08, 0.6, dt);
    env.fog = M.fog = follow(M.fog, M.bass * phys, 0.25, 0.9, dt);
    env.flick = M.flick = follow(M.flick, (M.high * 0.7 + hat * 0.6) * light, 0.02, 0.18, dt);
    // warning lights: on the downbeat (every fourth kick without a beat grid); a steady slow blink without music
    if (kick) M.kicks++;
    const blinkNow = playing ? (f.downbeat ?? 0) > 0 || (kick > 0 && !f.bpm && M.kicks % 4 === 0) : t - M.lastBlink > 1.6;
    if (blinkNow) { M.blink = 1; M.lastBlink = t; } M.blink *= Math.exp(-dt / (playing ? 0.3 : 0.45)); env.blink = M.blink;
    // him: a small nod on the beat that his neck and knees absorb; hair lifting on the hits; the camera feels the kick
    ring(M.nod, 2.2, 0.5, dt); ring(M.hair, 3.2, 0.3, dt); ring(M.bump, 3.5, 0.55, dt);
    if (beat && k && onStage && !reduce) M.nod.v += beat * phys * (0.6 + 0.4 * (f.sectionEnergy ?? 0.5)) * 55;
    if (kick) { M.hair.v += kick * phys * 25; if (onStage && !reduce) M.bump.v += kick * light * 30; pulse = Math.max(pulse, 0.25 * light * Math.min(1, kick * 1.5)); }
    if (drop) { burst = clock; M.push = 1; pulse = 0.6; }
    M.push *= Math.exp(-dt / 2.2);
    // the roof: on the heaviest hits a few grains of grit hop off the concrete near his feet, and fall back
    if (!reduce && onStage && ((kick > 0.6 && react > 0.45) || drop)) for (let i = 0, n = drop ? 12 : 3; i < n; i++) {
      const x = hx + (hash(t * 91 + i) - 0.5) * 180, gy = ground(x); if (gy > 1e3) continue;
      M.grains.push({ x, y: gy - 0.5, vx: (hash(t * 37 + i) - 0.5) * 30 + w0 * 0.04, vy: -(25 + hash(t * 53 + i) * 70) * (drop ? 1.4 : kick), gy, b: 0 });
    }
    M.grains = M.grains.filter((q) => { q.vy += 760 * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.y > q.gy) { if (q.b || q.vy < 40) return false; q.y = q.gy; q.vy *= -0.3; q.vx *= 0.6; q.b = 1; } return true; });
    env.t = t;
  }
  function drawGrains(P: Pal) { const c = g(); c.fillStyle = P.ink ? P.fig2 : mixc(P.near, P.fig2, 0.6); for (const q of M.grains) c.fillRect(q.x - 0.5, q.y - 1, 1, 1); }

  function draw(now: number) {
    const dt = clamp(now - last, 0, 0.05); last = now; clock += dt; const t = clock;
    setTarget(cx, W, H); view(0, 0, W, H);
    const phone = W < H, f = music();
    pulse *= Math.exp(-dt * 3.2);
    spring(light, 6, phase === 'dark' ? 0 : lightT * (focusOn ? 0.82 : 1), dt);
    listen(f, t, dt, onTop ? topX : 0, !cine);
    const lvl = phase === 'dark' ? 0 : (auraT + pulse) * (focusOn ? 0.35 : 1) * (fuel < 1 ? 0.8 + 0.2 * Math.sin(t * 9) * (1 - fuel) + 0.2 * fuel : 1);
    spring(bodyAura, 10, lvl, dt);
    const P = pal(realm, light.x, gradeK, t), cn = cine, cs = cineState(dt);
    let pose: Pose, hp: V, ex = EX.calm, eyeGlow = 0, shake = 0, impact = 0, sk: Sk, dashW = 0;
    if (cs) {
      const C = cn!.C, tau = cs.tau; pose = cs.fr.pose; hp = [cs.fr.x, cs.fr.y]; dashW = cs.fr.dash;
      ex = tau < C - 1.2 ? exMix('calm', 'determined', ez(EZ.io, 0, 0.8, tau)) : tau < C + 0.2 ? exMix('determined', 'fierce', ez(EZ.io, C - 1.2, C - 0.6, tau)) : tau < C + 2 ? exMix('fierce', 'cold', ez(EZ.io, C + 0.2, C + 1.1, tau)) : exMix('cold', cn!.big ? 'satisfied' : 'smirk', ez(EZ.io, C + 2, C + 2.6, tau));
      eyeGlow = cn!.big ? ez(EZ.out, C, C + 0.4, tau) * (1 - ez(EZ.io, C + 2, C + 3, tau)) : 0;
      // the finish: a look back over the shoulder, or the aura flaring once
      const fin = cn!.sim.plan.finish, fe = ez(EZ.io, C + 2.2, C + 2.8, tau) * (1 - ez(EZ.io, C + 3.6, C + 4.2, tau));
      if (fin === 'look' && fe > 0) { pose = { ...pose, hd: pose.hd - 16 * fe, nk: pose.nk - 4 * fe }; ex = exMix('cold', 'smirk', fe); }
      if (fin === 'flare' && tau > C + 2) { pulse = Math.max(pulse, 0.7 * ez(EZ.snap, C + 2.3, C + 2.4, tau) * (1 - ez(EZ.io, C + 2.4, C + 3.4, tau))); eyeGlow = Math.max(eyeGlow, 0.7 * fe); }
      if (!reduce && tau > C && tau < C + 0.9) shake = 6 * Math.exp(-(tau - C) / 0.2);
      if (!reduce && tau >= C && tau < C + 0.14) impact = tau < C + 0.07 ? 1 : 2;
      if (tau > cn!.end) endCine();
    } else if (t - fallAt < 5.3) {
      // a broken streak: he drops past the edge, catches the ledge, pulls himself up
      const f = fall(t - fallAt, [GAP0, 0]); pose = f.pose; hp = [2 * GAP0 - f.P[0], f.P[1]]; ex = EX[f.ex]; facing = -1;
      if (f.done) { fallAt = -9; homeX = GAP0 - 22; facing = 1; }
    } else {
      // idles: after 8 quiet seconds, never during focus, never on battery saver or with reduced motion
      const canIdle = phase === 'day' && !reduce && !lowPower && !reacting && !focusOn;
      if (!idle && canIdle && t - lastTouch > 8 && t - idleEnd > 2.5) startIdle(t);
      if (idle && !canIdle) stopIdle();
      if (idle && !idle.def.walk && t - idle.t0 > idle.def.dur) stopIdle();
      const wr = idle?.def.walk ? stepWalker(t, dt) : null;
      const [x, gy] = homePos(); const r = wr ?? presence(t, x, gy); pose = r.pose; hp = r.P;
      if (!wr) facing = 1;
      ex = won ? EX.smirk : focusOn ? EX.focused : light.x > 0.5 ? EX.calm : EX.focused;
      if (reacting) ex = exMix(won ? 'smirk' : 'calm', 'determined', Math.sin(Math.PI * clamp((t - reacting.at) / 1.25, 0, 1)) * 0.6);
      if (idle && fx.ex && EX[fx.ex]) ex = EX[fx.ex];
      eyeGlow = idle ? fx.eyes ?? 0 : 0;
    }
    sk = skel(pose, hp, B);
    /* camera */
    const viewW = (h: number) => (h * W) / H;
    if (cs) {
      const pl = cn!.sim.plan, C = cn!.C, tau = cs.tau, lead = cs.fr.mode === 'land' || cs.fr.mode === 'climb' ? 0 : cs.fr.vx * (phone ? 0.08 : 0.18), zoom = (phone ? 1.45 : 1) * (pl.cam === 'wide' ? 1.25 : pl.cam === 'low' ? 1.08 : 1) * (pl.route === 'climb' ? 1.15 : 1);
      const h = zoom * (tau < C - 1.1 ? 230 : tau < C ? lerp(230, 290, ez(EZ.io, C - 1.1, C - 0.2, tau)) : tau < C + 1.6 ? lerp(205, 175, ez(EZ.out, C, C + 1.6, tau)) : lerp(175, 250, ez(EZ.io, C + 1.6, C + 3, tau)));
      const yo = tau < C ? 0 : tau < C + 1.6 ? lerp(0, -10, ez(EZ.io, C, C + 1.6, tau)) : -14, r = tau < C - 0.4 ? 0 : tau < C ? lerp(0, -3, ez(EZ.io, C - 0.4, C, tau)) : tau < C + 1.6 ? lerp(-3, 2.5, ez(EZ.io, C, C + 1.6, tau)) : lerp(2.5, 0, ez(EZ.io, C + 1.6, C + 3, tau));
      const tx = hp[0] + lead + (phone ? 0 : viewW(h) * 0.08), ty = hp[1] + yo + (pl.cam === 'low' ? -18 : 0);
      if (!camInit) { camInit = true; cam.x.x = tx; cam.y.x = ty; cam.h.x = h; cam.x.v = cam.y.v = cam.h.v = 0; }
      spring(cam.x, 40, tx, dt); spring(cam.y, 40, ty, dt); spring(cam.h, 30, h, dt); spring(cam.r, 30, r, dt);
    } else {
      // phone: he stands on the roof's edge just above the day sheet (its top sits near the middle of the screen)
      let h = (phone ? 400 : 260) * (1 - 0.05 * M.push), off = phone ? 0 : viewW(h) * (0.5 - 0.36) * frameX, yo = phone ? 90 : -62;
      // an idle's camera move (it stops after 45 quiet seconds, to save the battery)
      if (idle && t - lastTouch < 45) {
        const u = clamp((t - idle.t0) / idle.def.dur, 0, 1), e = ez(EZ.io, 0, 0.35, u) * (1 - ez(EZ.io, 0.8, 1, u));
        if (idle.cam === 'push') h *= 1 - 0.16 * e;
        else if (idle.cam === 'low') { h *= 1 - 0.1 * e; yo -= 14 * e; }
        else if (idle.cam === 'pan') off += Math.sin(u * Math.PI) * 22 * e;
        else if (idle.cam === 'eyes') { h *= 1 - 0.4 * e; yo = lerp(yo, phone ? -10 : -95, e); off *= 1 - e * 0.6; }
      }
      if (t - fallAt < 5.3) { h = phone ? 300 : 230; off = phone ? 0 : off * 0.6; yo = phone ? 40 : -30; }
      const tx = hp[0] + off, ty = hp[1] + yo;
      if (!camInit) { camInit = true; cam.x.x = tx; cam.y.x = ty; cam.h.x = h; cam.x.v = cam.y.v = cam.h.v = 0; }
      spring(cam.x, 6, tx, dt); spring(cam.y, 6, ty, dt); spring(cam.h, 6, h, dt); spring(cam.r, 6, 0, dt);
    }
    const hand = idle?.cam === 'hand' && t - lastTouch < 45 ? 3 : 1;
    const c: Cam = { x: cam.x.x + (reduce ? 0 : n1(t * 0.5) * 0.8 * hand) + n1(t * 38) * shake * cam.h.x / 200, y: cam.y.x + (reduce ? 0 : n1(t * 0.6 + 4) * 0.8 * hand) + n1(t * 41 + 3) * shake * cam.h.x / 200, h: cam.h.x, r: cam.r.x };
    if (!cs) c.y += M.bump.x * cam.h.x / 400;
    /* the scarf follows the neck in the wind */
    const steps = Math.max(1, Math.round(dt * 120)); for (let i = 0; i < steps; i++) stepChain(sc, [sk.N[0] - 2.4, sk.N[1] + 2.6], dt / steps, [M.w0 * 0.45 * (1 + (fx.wind ?? 0)) * (1 - 0.7 * (fx.quiet ?? 0)) - (cs ? cs.fr.vx : 0) * 0.8 - dashW * 300, -40]);
    stepGear(G, sk, look, dt, M.w0 * 0.5 * (1 + (fx.wind ?? 0)) - (cs ? cs.fr.vx : 0) * 0.8, facing);
    /* lights in the windows: one per finished task */
    const wins: number[] = []; for (const v of lights.values()) wins.push(v.a * ez(EZ.out, v.born, v.born + 1.6, t) * light.x);
    if (impact) { drawImpact(c, sk, P, impact === 1); return; }
    /* the place: how high he stands, stars at night by your clock */
    spring(altS, 3, ALT[realm], dt); env.alt = altS.x;
    const hr = new Date().getHours(); env.stars = hr >= 19 || hr < 5 ? 1 - light.x * 0.6 : 0;
    const quality = t - lastTouch > 45 ? 0.25 : 1, atmo = idle?.atmo ?? 'clear';
    if (atmo === 'haze') env.fog = Math.max(env.fog, 0.8);
    world(c, P, wins, -10, env); L(c, 1); drawGrains(P);
    if (look.prop) { const px = onTop ? topX + 62 : (homeX ?? 0) - 72, py = onTop ? topY : 0; drawProp(G, look.prop, px, py, P, t, { bass: M.bass, kick: M.kick, flick: env.flick, streak: story.streak }, dt); }
    /* the Drift: kept below by the streak, risen after a broken one */
    drift(c, P, story.streak >= 21 ? 0 : clamp(1 - story.streak / 21, 0, 1) * 0.85 + (story.hard ? 0.15 : 0), t, quality); L(c, 1);
    /* rain: streaks that lean with the wind and stop at the roof */
    if (atmo === 'rain') {
      const want = Math.round(140 * quality); while (drops.length < want) drops.push({ x: c.x + (Math.random() - 0.5) * c.h * 2, y: c.y - c.h * (0.5 + Math.random()), v: 420 + Math.random() * 120 });
      drops.length = Math.min(drops.length, want);
      for (const d of drops) { d.y += d.v * dt; d.x += M.w0 * 0.25 * dt; if (d.y > ground(d.x) - 1 || d.y > c.y + c.h) { d.x = c.x + (Math.random() - 0.5) * c.h * 2; d.y = c.y - c.h * 0.6 - Math.random() * 40; } }
      rain(drops, P, M.w0, 1);
    } else drops.length = 0;
    const mirror = facing < 0, top = topTier(look), topItem = Object.values(look).reduce<(typeof look)[keyof typeof look]>((a, b) => (!a || (b && b.tier > a.tier) ? b : a), undefined);
    if (mirror) { g().save(); g().translate(2 * hp[0], 0); g().scale(-1, 1); }
    const spin = cs?.fr.rot ?? 0; if (spin) { const cxp = (sk.P[0] + sk.C[0]) / 2, cyp = (sk.P[1] + sk.C[1]) / 2; g().save(); g().translate(cxp, cyp); g().rotate(spin * D); g().translate(-cxp, -cyp); }
    /* the aura: its style comes from the equipped aura item; Legendary and up keep it burning steady */
    const auraMode = look.aura?.id, auraCol = top >= 7 ? hsl((t * 40) % 360, 0.85, 0.62) : look.aura?.color ?? P.ac;
    let auraLvl = bodyAura.x + (fx.aura ?? 0);
    if (auraMode === 'aura-bass') auraLvl += M.bass * 0.45 * react; else if (auraMode === 'aura-kick') auraLvl += pulse * 1.5; else if (auraMode === 'aura-drop') auraLvl = auraLvl * 0.35 + M.flash * 0.9;
    if (top >= 4) auraLvl = Math.max(auraLvl, 0.3);
    if (top >= 6 && phase !== 'dark') rays(sk, t, '#ffe1a6', P);
    aura(sk, P, auraLvl * (phase === 'dark' ? 0 : 1), t, auraCol);
    if (top >= 7 && !cs) cracks(hp[0], hp[1] + legLen(B) * 0.982 + AH, t, P.ac);
    if (top >= 5 && !cs && t - fallAt > 5.3) sigil(hp[0], hp[1] + legLen(B) * 0.982 + AH, t, topItem?.color ?? '#ff3d55', P);
    drawBehind(G, sk, look, P, t);
    const sst = scarfStyle(look, P);
    const o: { under: () => void; mid: () => void; eyeGlow: number; lift: number; wind: number } = { under: () => scarf(sc, sst.col, sst.burn), mid: () => collar(sk, sst.col), eyeGlow, lift: bodyAura.x * 0.4 + M.hair.x * 0.8, wind: clamp(M.w0 / 400, -2.5, 0.5) };
    // Rare and up: the rim light takes the item's colour; Mythic and up: the eyes glow
    const PL = top >= 2 && topItem ? { ...P, rim: mixc(P.rim ?? topItem.color, topItem.color, 0.5) } : P;
    if (top >= 5 && phase !== 'dark') o.eyeGlow = Math.max(o.eyeGlow, 0.45);
    if (phase === 'dark') figure(sk, B, ex, P, { ...o, flat: P.fig }); else lit(sk, B, ex, PL, o, 0.75 + light.x * 0.2);
    if (phase !== 'dark') drawOver(G, sk, look, P);
    if (sst.burn) { const tail = sc.p[sc.p.length - 1]; if (G.sparks.length < 60 && hash(t * 91) < 0.5) G.sparks.push({ x: tail.x, y: tail.y, vx: (hash(t * 3) - 0.5) * 10, vy: -10 - hash(t * 5) * 10, a: 1, c: sst.burn }); }
    if (top >= 3 && look.scarf && hash(t * 53) < 0.25 && G.sparks.length < 60) { const tail = sc.p[sc.p.length - 2]; G.sparks.push({ x: tail.x, y: tail.y, vx: M.w0 * 0.04, vy: -6, a: 0.8, c: look.scarf.color }); }
    if (spin) g().restore();
    if (mirror) g().restore();
    drawSparks(G, P);
    /* ink drifting off the scarf (Ink idles) */
    if (atmo === 'ink' || inks.length) {
      const tail = sc.p[sc.p.length - 1]; if (atmo === 'ink' && Math.random() < 0.35 * quality) inks.push({ x: mirror ? 2 * hp[0] - tail.x : tail.x, y: tail.y, vx: M.w0 * 0.05, vy: -6 - Math.random() * 8, a: 1 });
      const c2 = g(); c2.fillStyle = P.fig; for (let i = inks.length - 1; i >= 0; i--) { const k = inks[i]; k.x += k.vx * dt; k.y += k.vy * dt; k.a -= dt * 0.35; if (k.a <= 0) { inks.splice(i, 1); continue; } c2.globalAlpha = k.a * 0.6; c2.fillRect(k.x, k.y, 2.4 * k.a + 0.6, 0.8); } c2.globalAlpha = 1;
    }
    motes(sk.P[0], hp[1] + 75, t, Math.max(bodyAura.x - 0.25, 0) * 1.2 + M.high * 0.35 * react + (atmo === 'embers' ? 0.8 : 0), P.ink ? P.ac : mixc(P.ac, '#ffffff', 0.35), Math.round((atmo === 'embers' ? 40 : 18) * quality), atmo === 'embers' ? 160 : 70, 180, Math.max(0.3, c.h / 300), !P.ink, M.w0 * 0.12);
    if (cs && cn) drawDust(cn.sim.dust, cs.s, P);
    if (t - burst < 1.6) emberBurst(sk, t - burst, P);
    finish(P, t, { vig: P.ink ? 0.22 : 0.55, grain: !reduce && (fx.quiet ?? 0) < 0.5 });
  }
  function drawDust(list: { x: number; y: number; t: number }[], s: number, P: Pal) {
    if (look.trail) { for (const d of list) { const a = s - d.t; if (a >= 0 && a < 6) trailStep(look.trail, d.x, d.y, a, P); } if (look.trail.id !== 'trail-chalk') return; }
    const c = g(); c.save(); for (const d of list) { const a = s - d.t; if (a < 0 || a > 0.6) continue; const u = a / 0.6; for (let i = 0; i < 5; i++) { const r = 1.5 + u * (4 + hash(i + d.x) * 4), x = d.x - u * (8 + i * 5) + hash(i * 3.3 + d.x) * 4, y = d.y - 1 - u * (2 + hash(i * 7 + d.x) * 5); c.fillStyle = rgba(P.ink ? '#6b6256' : '#c9926a', (1 - u) * 0.35); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } } c.restore();
  }
  function emberBurst(sk: Sk, a: number, P: Pal) {
    const c = g(); c.save(); if (!P.ink) c.globalCompositeOperation = 'lighter'; const col = P.ink ? P.ac : mixc(P.ac, '#ffffff', 0.3);
    for (let i = 0; i < 16; i++) { const u = a / 1.6, x = sk.P[0] + (hash(i * 4.1) - 0.5) * 40 + Math.sin(a * 2 + i) * 4, y = sk.P[1] + 70 - u * (60 + hash(i * 2.7) * 70); c.fillStyle = rgba(col, (1 - u) * 0.9); c.fillRect(x, y, 1, 2.6); } c.restore();
  }
  function drawImpact(c: Cam, sk: Sk, P: Pal, pos: boolean) {
    const x = g(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = pos ? '#ece6da' : '#09090a'; x.fillRect(0, 0, W, H); const col = pos ? '#09090a' : '#ece6da'; L(c, 1);
    const cxp = sk.P[0] + 10, cyp = sk.P[1] - 6; x.fillStyle = col;
    for (let i = 0; i < 22; i++) { const a = (i / 22 + hash(i * 5.7) * 0.03) * 6.283, r0 = 70 + hash(i * 2.9) * 40, w = 0.5 + hash(i * 3.3) * 2.2; x.beginPath(); x.moveTo(cxp + Math.cos(a) * r0, cyp + Math.sin(a) * r0); x.lineTo(cxp + Math.cos(a) * 600 - Math.sin(a) * w * 6, cyp + Math.sin(a) * 600 + Math.cos(a) * w * 6); x.lineTo(cxp + Math.cos(a) * 600 + Math.sin(a) * w * 6, cyp + Math.sin(a) * 600 - Math.cos(a) * w * 6); x.fill(); }
    x.fillRect(GAP1, topY, 2000, 3); figure(sk, B, EX.fierce, P, { flat: col });
  }
  /** the end of the cinematic: the camera eases back to the stage (a cut when skipped) */
  function endCine(cut = false) { if (!cine) return; const cb = cine.onEnd; cine = null; onTop = true; settledAt = clock; if (cut) camInit = false; cb?.(); }
  let lastDraw = 0;
  function loop(ts: number) {
    raf = 0; if (disposed || paused) return;
    const quiet = clock - lastTouch, minGap = quiet > 180 ? 1 / 10 : quiet > 45 ? 1 / 30 : 0;
    if (minGap && ts / 1000 - lastDraw < minGap - 0.004) { raf = requestAnimationFrame(loop); return; }
    lastDraw = ts / 1000; draw(ts / 1000); if (!readyDone) { readyDone = true; ready?.(); } raf = requestAnimationFrame(loop); }
  const start = () => { if (!raf && !paused && !disposed && !opts.manual) { last = performance.now() / 1000; raf = requestAnimationFrame(loop); } };
  const vis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else start(); };
  document.addEventListener('visibilitychange', vis);
  if (opts.manual) { draw(0); readyDone = true; } else start();

  return {
    onReady(cb: () => void) { ready = cb; if (readyDone) cb(); },
    /** how far the hero sits from the centre when the day's panel takes the right side (1 = the left third) */
    frame(x: number) { frameX = x; },
    setPhase(p: Phase) { phase = p; },
    setRealm(r: Realm) { realm = r; },
    setDay(d: DayLight) {
      const all = d.mustsTotal + d.extrasTotal, f = all ? (d.musts + d.extras) / all : 0, fm = d.mustsTotal ? d.musts / d.mustsTotal : 0;
      lightT = d.won ? 1 : clamp(fm * 0.8 + f * 0.15, 0, 0.95); auraT = 0.08 + 0.45 * f + (d.won ? 0.15 : 0); react = 0.06 + 0.94 * f; fuel = d.fuel ?? 1;
      if (d.won && !won && !cine) onTop = true; if (!d.won && won && !cine) onTop = false; won = d.won;
    },
    setMarks(list: Mark[]) { const keep = new Set(list.map((m) => m.key)); for (const k of [...lights.keys()]) if (!keep.has(k)) lights.delete(k); for (const m of list) if (!lights.has(m.key)) lights.set(m.key, { born: clock, a: m.kind === 'must' ? 0.95 : m.kind === 'extra' ? 0.6 : 0.8 }); },
    react(progress = 0.5) { if (reduce || cine) { pulse = 0.2; return; } reacting = { at: clock, f: REACTS[Math.floor(hash(clock * 13.7) * REACTS.length)], s: 0.55 + 0.45 * progress }; pulse = Math.max(pulse, 0.25); burst = clock; },
    /** the day-won cinematic: returns when (in seconds from now) the landing hits, on the music's beat when one is playing */
    cinematic(script: Script, landing: number | null, period: number | null, onEnd?: () => void): number | undefined {
      if (phase !== 'day') { onEnd?.(); return undefined; }
      lightT = Math.max(lightT, 0.9); auraT = 0.75;
      // reduced motion: no run, no shake; he is simply on the higher roof, the light comes up, the verdict lands
      if (reduce) { onTop = true; settledAt = clock; pulse = 0.4; burst = clock; setTimeout(() => onEnd?.(), 2600); return 0.6; }
      stopIdle(); homeX = null; onTop = false; useScene(forceScene ?? sceneFor(story.wonTotal + (won ? 0 : 1), !!script.big)); sceneLocked = true; const sim = scene, sl = slowOf(sim.plan), lag = slowLag(sl.lo), need = sim.land - 0.3 + lag; let C = landing ?? Math.max(script.climax, need);
      if (C < need) C = period ? C + Math.ceil((need - C) / period) * period : need;
      // sim time at the climax is C - 0.0875 (the slow motion starts a quarter second before); a late landing waits standing
      cine = { tau: 0, s: sim.land - C + lag, C, sim, onEnd, big: !!script.big, end: C + Math.min(6.5, Math.max(3.4, sim.end - 0.6)), lo: sl.lo, hold: sl.hold }; camInit = false;
      return C;
    },
    get playing() { return cine != null; },
    get lingerAt() { return cine ? cine.C + 1.3 : null; },
    focus(on: boolean) { focusOn = on; },
    grade(kind: 'gold' | 'dawn' | null) { gradeK = kind; },
    /** Day One: the light drops, he goes down on one knee, and rises */
    dayOne() { if (phase !== 'day') return; stopIdle(); onTop = false; light.x = 0; pulse = 0; if (reduce) { homeX = null; return; } fallAt = clock; camInit = false; },
    /** the story's inputs: the streak keeps the Drift down; a hard day lets it rise; battery saver stops the idles */
    setStory(st: { streak: number; wonTotal: number; hard: boolean; low?: boolean }) {
      const changed = st.wonTotal !== story.wonTotal; story = { streak: st.streak, wonTotal: st.wonTotal, hard: st.hard }; lowPower = !!st.low;
      // after a won day he stands where today's scene left him
      if (changed && !cine && won && !sceneLocked) useScene(sceneFor(st.wonTotal));
    },
    get scene() { return scene.plan.name; },
    get idling() { return idle?.def.id ?? null; },
    /** what he wears: one item per slot (or an item being tried on) */
    setLook(l: Look) { look = l; },
    seal() { pulse = Math.max(pulse, 0.45); burst = clock; },
    skipCinematic() { endCine(true); },
    snapshot(): Promise<Blob | null> { return new Promise((r) => canvas.toBlob((b) => r(b), 'image/webp', 0.92)); },
    /** perf mode: draw one frame at this time (milliseconds, like performance.now) */
    step(now: number) { draw(now / 1000); },
    pause(on: boolean) { paused = on; if (on) { cancelAnimationFrame(raf); raf = 0; } else start(); },
    dispose() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const) removeEventListener(ev, touched, { capture: true }); document.removeEventListener('visibilitychange', vis); canvas.remove(); }
  };
}
export type Hero = ReturnType<typeof createHero>;
export const REALMS: { k: Realm; name: string; from: number }[] = [{ k: 'ink', name: 'The Streets', from: 0 }, { k: 'dusk', name: 'The Rooftops', from: 30 }, { k: 'spire', name: 'The Spire', from: 100 }, { k: 'void', name: 'The Void', from: 180 }, { k: 'aura', name: 'AURA', from: 365 }];
/** the highest realm reached: chapters count total days won */
export const realmFor = (wonTotal: number): Realm => (wonTotal >= 365 ? 'aura' : wonTotal >= 180 ? 'void' : wonTotal >= 100 ? 'spire' : wonTotal >= 30 ? 'dusk' : 'ink');
/** The one line the story speaks at each chapter of days won (never more). */
export const CHAPTER_LINES: [number, string, string][] = [
  [7, 'The Streets', "The noise is louder down here. That's why you're leaving."],
  [30, 'The Rooftops', 'Nobody built these roofs for you. You got here anyway.'],
  [100, 'The Spire', 'Most people stop at a hundred. Keep climbing.'],
  [180, 'The Void', "Up here, no one is watching. That's the point."],
  [365, 'AURA', "You didn't find the light. You became it."]
];
