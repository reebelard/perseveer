/**
 * The hero alive while you're not tapping (Phase B). Idles start after 8 s without a touch and stop on the first one.
 * Each idle is a pose layered on his standing presence; the stage adds a camera move and an atmosphere separately,
 * so the combinations rarely repeat. The pool grows with the streak (capped at 30 days, so it never gets loud).
 * Also here: the fall after a broken streak (he catches the ledge, pulls up: "Back.") and push-up geometry.
 */
import { PO, lp, lerp, clamp, EZ, ez, ik, dir, add, ang, D, STRIKER as B, type Pose, type V, type Realm } from './engine';

export type Atmo = 'clear' | 'wind' | 'rain' | 'embers' | 'ink' | 'haze';
export type CamMove = 'push' | 'low' | 'pan' | 'eyes' | 'hand' | 'still';
/** What an idle does this frame beyond the pose: eye glow, an aura swell, the face, a quieter world, wind. */
export interface IdleFx { eyes?: number; aura?: number; ex?: string; quiet?: number; wind?: number }
export interface IdleDef {
  id: string; unlock: number; dur: number; realms?: Realm[];
  /** walks somewhere first: to the ledge (only on the lower roof, which has an edge) or a few steps and back */
  walk?: 'ledge' | 'pace';
  cams?: CamMove[]; atmos?: Atmo[];
  /** u: 0..1 through the idle; t: seconds into it; the pose and hip are changed in place */
  apply?: (u: number, t: number, p: Pose, P: V, gy: number, x: number) => IdleFx | void;
}

/** Two-bone IK for any limb: lengths l1, l2; sign picks which way the middle joint bends. */
export function ik2(P: V, A: V, l1: number, l2: number, sign: number): [number, number] {
  const dx = A[0] - P[0], dy = A[1] - P[1], L = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995), a0 = ang(dx, dy);
  const al = Math.acos(clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1)) / D, a1 = a0 + sign * al, E = add(P, dir(a1), l1);
  return [a1, ang(A[0] - E[0], A[1] - E[1])];
}
const S0of = (H: V, sp: number): V => add(H, dir(sp), B.spine - B.sh);
const env = (u: number, a: number, b: number) => ez(EZ.io, 0, a, u) * (1 - ez(EZ.io, b, 1, u));
const AH = 2.6;

/** A plank at depth d (0 up, 1 down), hands planted ahead of x: the body is one straight line from toes to shoulders. */
export function plank(x: number, gy: number, d: number): { pose: Pose; P: V } {
  const S: V = [x + 34, gy - lerp(47, 19, d)], F: V = [0, gy - 11.5], len = B.spine - B.sh + B.th + B.sl - 1;
  const rise = F[1] - S[1], run = Math.sqrt(Math.max(1, len * len - rise * rise)); F[0] = S[0] - run;
  const u: V = [(S[0] - F[0]) / len, (S[1] - F[1]) / len], H: V = [S[0] - u[0] * (B.spine - B.sh), S[1] - u[1] * (B.spine - B.sh)];
  const sp = ang(u[0], u[1]), leg = ang(F[0] - H[0], F[1] - H[1]), [ua, fa] = ik2(S0of(H, sp), [S[0] + 3, gy - 2.5], B.ua, B.fa, -1);
  return { P: H, pose: { sp, nk: sp - 4, hd: 6, ua1: ua, fa1: fa, ua2: ua - 4, fa2: fa + 3, th1: leg, sh1: leg, ft1: leg + 40, th2: leg + 2, sh2: leg + 1, ft2: leg + 42 } };
}
/** Sitting on the roof, legs crossed; eyes close. */
function seated(x: number, gy: number): { pose: Pose; P: V } {
  return { P: [x - 4, gy - AH - 9], pose: { sp: 182, nk: 184, hd: 4, ua1: 26, fa1: 72, ua2: 20, fa2: 66, th1: 96, sh1: -82, ft1: -100, th2: 86, sh2: -94, ft2: -110 } };
}
/** Sitting on the ledge, legs over the edge, swinging a little. */
export function ledgeSit(edge: number, gy: number, t: number): { pose: Pose; P: V } {
  const sw = Math.sin(t * 1.7) * 9;
  return { P: [edge - 5, gy - 6], pose: { sp: 175, nk: 178, hd: 3, ua1: 38, fa1: 84, ua2: -18, fa2: -12, th1: 94, sh1: 6 + sw, ft1: 70, th2: 88, sh2: -2 - sw * 0.8, ft2: 64 } };
}
/** blend a pose and hip toward a target pose and hip */
const mixTo = (p: Pose, P: V, q: { pose: Pose; P: V }, k: number) => { if (k <= 0) return; Object.assign(p, lp(p, q.pose, k)); P[0] = lerp(P[0], q.P[0], k); P[1] = lerp(P[1], q.P[1], k); };

export const IDLES: IdleDef[] = [
  { id: 'breath', unlock: 1, dur: 7, cams: ['push', 'low', 'still', 'eyes'], atmos: ['clear', 'haze', 'wind'],
    apply: (u, t, p, P) => { const b = Math.max(0, Math.sin(t * Math.PI / 2.6)) ** 2 * env(u, 0.05, 0.9); p.sp -= 2.4 * b; p.nk -= 1.6 * b; p.ua1 -= 3 * b; p.ua2 -= 3 * b; P[1] -= 0.9 * b; return { aura: Math.max(0, -Math.sin(t * Math.PI / 2.6)) * 0.5 * env(u, 0.05, 0.9) }; } },
  { id: 'eyes', unlock: 1, dur: 4.5, cams: ['eyes', 'push', 'still'], atmos: ['clear', 'haze'],
    apply: (u) => ({ eyes: ez(EZ.out, 0.15, 0.35, u) * (1 - ez(EZ.io, 0.7, 0.95, u)), ex: 'cold' }) },
  { id: 'horizon', unlock: 1, dur: 8, realms: ['dusk', 'spire', 'ink'], cams: ['pan', 'low', 'still'], atmos: ['wind', 'clear'],
    apply: (u, _t, p) => { const e = env(u, 0.18, 0.78); p.hd -= 10 * e; p.nk -= 3 * e; p.sp -= 1 * e; return { ex: u > 0.8 ? 'smirk' : 'calm', wind: 1.6 * e }; } },
  { id: 'shift', unlock: 1, dur: 5.5, cams: ['still', 'hand', 'pan'], atmos: ['clear', 'wind', 'haze'],
    apply: (u, t, p, P) => { const e = env(u, 0.15, 0.85); P[0] += Math.sin(u * Math.PI * 2) * 3 * e; p.ua1 += Math.sin(t * 3.1) * 7 * e; p.ua2 -= Math.sin(t * 3.1 + 1) * 6 * e; p.sp += Math.sin(u * Math.PI * 2) * 1.5 * e; } },
  { id: 'knuckles', unlock: 3, dur: 4.6, cams: ['push', 'still', 'eyes'], atmos: ['clear', 'haze'],
    apply: (u, t, p) => { const e = env(u, 0.15, 0.85), c = Math.max(0, Math.sin(t * 9)) ** 8 * 6; p.ua1 = lerp(p.ua1, 48, e); p.fa1 = lerp(p.fa1, 128 + c, e); p.ua2 = lerp(p.ua2, 40, e); p.fa2 = lerp(p.fa2, 132 - c, e); p.hd += 6 * e; return { ex: 'focused' }; } },
  { id: 'ledge', unlock: 3, dur: 15, realms: ['ink', 'dusk'], walk: 'ledge', cams: ['still', 'pan', 'low'], atmos: ['clear', 'wind', 'ink'] },
  { id: 'ink', unlock: 5, dur: 8, realms: ['ink'], cams: ['still', 'push'], atmos: ['ink'],
    apply: (u, _t, p) => { const e = env(u, 0.2, 0.8); p.hd += 4 * e; return { ex: 'calm' }; } },
  { id: 'shadowbox', unlock: 7, dur: 4.6, cams: ['hand', 'still', 'low'], atmos: ['clear', 'wind'],
    apply: (u, t, p) => {
      const g = env(u, 0.08, 0.88); p.ua1 = lerp(p.ua1, 34, g); p.fa1 = lerp(p.fa1, 152, g); p.ua2 = lerp(p.ua2, 26, g); p.fa2 = lerp(p.fa2, 148, g); p.sp -= 4 * g; p.hd += 5 * g;
      const hit = (at: number) => { const d = t - at; return d < 0 ? 0 : d < 0.07 ? EZ.out(d / 0.07) : d < 0.24 ? 1 - EZ.io((d - 0.07) / 0.17) : 0; };
      const j = hit(0.6) + hit(1.0) + hit(2.6), cr = hit(1.3) + hit(2.9), hk = hit(1.75);
      p.ua1 = lerp(p.ua1, 86, j); p.fa1 = lerp(p.fa1, 92, j); p.ua2 = lerp(p.ua2, 84, cr); p.fa2 = lerp(p.fa2, 90, cr); p.sp -= 4 * cr;
      p.ua1 = lerp(p.ua1, 78, hk); p.fa1 = lerp(p.fa1, 162, hk); return { ex: 'fierce' };
    } },
  { id: 'pushups', unlock: 7, dur: 9.5, cams: ['low', 'still'], atmos: ['clear', 'wind'],
    apply: (u, t, p, P, gy, x) => {
      const down = ez(EZ.io, 0.4, 1.4, t), up = ez(EZ.io, 8.0, 9.2, t), k = down * (1 - up);
      const kneel = ez(EZ.io, 0, 0.6, t) * (1 - ez(EZ.io, 8.6, 9.4, t)) * (1 - k);
      if (kneel > 0) mixTo(p, P, { pose: PO.kneel, P: [x, gy - AH - 39] }, kneel);
      const rep = clamp((t - 1.6) / 2.1, 0, 3), d = t > 1.6 && t < 7.9 ? 0.5 - 0.5 * Math.cos(rep * Math.PI * 2) : 0;
      if (k > 0) mixTo(p, P, plank(x, gy, d), k);
      return { ex: d > 0.6 ? 'determined' : 'focused' };
    } },
  { id: 'stretch', unlock: 10, dur: 7, cams: ['still', 'low', 'pan'], atmos: ['clear', 'haze'],
    apply: (u, _t, p, P) => { const e = env(u, 0.2, 0.75); p.sp = lerp(p.sp, 104, e); p.nk = lerp(p.nk, 96, e); p.hd = lerp(p.hd, -6, e); p.ua1 = lerp(p.ua1, 2, e); p.fa1 = lerp(p.fa1, 0, e); p.ua2 = lerp(p.ua2, -2, e); p.fa2 = lerp(p.fa2, -4, e); P[0] -= 9 * e; P[1] += 4 * e; return { ex: 'calm' }; } },
  { id: 'meditate', unlock: 14, dur: 12, realms: ['ink', 'void', 'aura', 'spire'], cams: ['push', 'still'], atmos: ['clear', 'haze'],
    apply: (u, _t, p, P, gy, x) => { const k = ez(EZ.io, 0, 0.12, u) * (1 - ez(EZ.io, 0.88, 1, u)); mixTo(p, P, seated(x, gy), k); return { ex: k > 0.6 ? 'closed' : 'calm', quiet: k }; } },
  { id: 'rain', unlock: 14, dur: 10, realms: ['dusk', 'spire', 'void', 'aura'], cams: ['still', 'push', 'low'], atmos: ['rain'],
    apply: (u) => ({ ex: 'cold', aura: 0.1 * env(u, 0.2, 0.8) }) },
  { id: 'embers', unlock: 21, dur: 8, realms: ['dusk', 'spire'], cams: ['low', 'pan'], atmos: ['embers'],
    apply: () => ({ ex: 'calm' }) },
  { id: 'flare', unlock: 30, dur: 4, cams: ['eyes', 'push', 'low'], atmos: ['embers', 'clear'],
    apply: (u) => ({ aura: 0.9 * ez(EZ.snap, 0.25, 0.32, u) * (1 - ez(EZ.io, 0.4, 1, u)), eyes: 0.6 * ez(EZ.out, 0.25, 0.3, u) * (1 - ez(EZ.io, 0.5, 1, u)), ex: 'fierce' }) },
  { id: 'pace', unlock: 30, dur: 12, realms: ['dusk', 'spire', 'ink'], walk: 'pace', cams: ['still', 'pan'], atmos: ['clear', 'wind'] },
  { id: 'storm', unlock: 30, dur: 6, cams: ['hand', 'low'], atmos: ['wind'],
    apply: (u, _t, p) => { const e = env(u, 0.2, 0.8); p.sp -= 5 * e; p.nk -= 4 * e; p.hd += 6 * e; return { wind: 4 * e, ex: 'determined' }; } },
  { id: 'still', unlock: 30, dur: 9, cams: ['pan'], atmos: ['clear', 'haze'], apply: () => ({ ex: 'calm' }) }
];

/** Which idles are open today: by the streak (capped at 30), the realm, and whether there's a ledge to walk to. */
export function pool(streak: number, realm: Realm, hasLedge: boolean, recent: string[]): IdleDef[] {
  const s = Math.min(30, Math.max(1, streak));
  const all = IDLES.filter((d) => d.unlock <= s && (!d.realms || d.realms.includes(realm)) && (d.walk !== 'ledge' || hasLedge));
  const fresh = all.filter((d) => !recent.includes(d.id));
  return fresh.length ? fresh : all;
}

/**
 * The fall (a broken streak): he drops past the edge, catches the ledge, hangs, pulls up and stands. "Back."
 * In a frame where he faces the wall (the stage mirrors him to face back onto the roof). E is the ledge corner.
 */
export function fall(t: number, E: V): { pose: Pose; P: V; ex: string; done: boolean } {
  const hands: V = [E[0] + 2, E[1] - 1], swing = t < 0.45 ? 0 : 16 * Math.exp(-(t - 0.45) / 0.55) * Math.cos((t - 0.45) * Math.PI * 1.9);
  if (t < 0.45) { // dropping in from above
    const y = E[1] - 40 + 9.8 * 60 * t * t; const p = { ...PO.presence, sp: 172, nk: 174, ua1: 160, fa1: 175, ua2: 150, fa2: 168, th1: 20, sh1: -10, th2: -10, sh2: -20, ft1: 80, ft2: 70 };
    return { pose: p, P: [E[0] - 10, y], ex: 'fierce', done: false };
  }
  // shoulder height: hanging, then pulling up to the ledge
  const pull = ez(EZ.io, 2.1, 3.0, t), sy = lerp(E[1] + 53, E[1] + 4, pull), rot = swing * D;
  const S: V = [hands[0] - 7 + Math.sin(rot) * 50, sy];
  const sp = 180 - swing * 0.6, H: V = add(S, dir(sp + 180), B.spine - B.sh);
  const [ua, fa] = ik2(S, hands, B.ua, B.fa, 1);
  const hang: Pose = { sp, nk: sp + 2, hd: -6, ua1: ua, fa1: fa, ua2: ua - 3, fa2: fa - 2, th1: 4 - swing * 0.4, sh1: -4 - swing * 0.6, ft1: 40, th2: -6 - swing * 0.4, sh2: -12 - swing * 0.6, ft2: 30 };
  if (t < 3.0) return { pose: hang, P: H, ex: pull > 0.3 ? 'determined' : 'exhausted', done: false };
  // the mantle: hips over the ledge, a knee on the roof, then up
  const m = ez(EZ.io, 3.0, 3.8, t), st = ez(EZ.heavy, 3.8, 4.8, t);
  const crouch: { pose: Pose; P: V } = { pose: PO.land, P: [E[0] + 22, E[1] - AH - (B.th + B.sl) * 0.5] };
  const [th1, sh1] = ik(crouch.P, [E[0] + 31, E[1] - AH], B), [th2, sh2] = ik(crouch.P, [E[0] + 14, E[1] - AH], B);
  const cp = { ...crouch.pose, th1, sh1, th2, sh2, ft1: 92, ft2: 86 };
  const stand: { pose: Pose; P: V } = { pose: PO.presence, P: [E[0] + 22, E[1] - AH - (B.th + B.sl) * 0.982] };
  const [a1, b1] = ik(stand.P, [E[0] + 31, E[1] - AH], B), [a2, b2] = ik(stand.P, [E[0] + 12, E[1] - AH], B);
  const spose = { ...stand.pose, th1: a1, sh1: b1, th2: a2, sh2: b2, ft1: 92, ft2: 86 };
  const p1 = lp(hang, cp, m), P1: V = [lerp(H[0], crouch.P[0], m), lerp(H[1], crouch.P[1], m)];
  return { pose: lp(p1, spose, st), P: [lerp(P1[0], stand.P[0], st), lerp(P1[1], stand.P[1], st)], ex: st > 0.5 ? 'cold' : 'determined', done: t > 5.2 };
}
