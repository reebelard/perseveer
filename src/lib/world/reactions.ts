/**
 * Task-complete reactions (brief B1): six per character, in that character's own body language.
 *
 * - Never the same one twice in a row, and all of them before any repeats (a shuffle bag per character).
 * - They build through the day: early tasks get the small ones at lower strength, the last tasks the big ones.
 * - Each is a few bone turns, each with a timing shape; a new one blends over one still playing.
 *
 * Axes are the body's own: x tips forward (+) or back (-), y turns left (+) or right (-), z leans to the side.
 * A bone written with `*` is done on both sides; `m: 1` mirrors the angle for the right side.
 */
import type { CharacterId } from './characters';

export type Shape = 'hit' | 'late' | 'hold' | 'twice' | 'swing' | 'keep';
/** ax 'shut' closes the eyes while the move is more than half in (a celebration that opens them on the beat) */
export interface Move { b: string; ax: 'x' | 'y' | 'z' | 'tw' | 'fist' | 'wing' | 'shut'; a: number; s: Shape; m?: 1 }
/* wing beats only in the flare, and small: more stretches the folded feathers and hides the mantle */
/**
 * A motion-captured clip (Mixamo, retargeted onto the shared skeleton by tools/characters/retarget.py) played by a
 * reaction: seconds `from`..`to` of the clip, looped or held on its last frame, faded in and out over `fade` s.
 * The reaction's own moves still add on top (fists, a look).
 */
export interface ClipRef { id: string; from?: number; to?: number; rate?: number; loop?: boolean; hold?: boolean; fade?: number; k?: number;
  /** clips that travel (a walk, a run): 'end' puts him on his mark when the clip ends instead of when it starts */
  anchor?: 'start' | 'end' }
export interface Reaction { name: string; dur: number; tier: 1 | 2 | 3; moves: Move[]; clip?: ClipRef }

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const out3 = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
/** How far into its movement a channel is, 0..1..0, at time t (0..1) of the reaction. */
export function shape(s: Shape, t: number): number {
  if (t <= 0 || t >= 1) return 0;
  const hit = (u: number, a = 0.18) => (u <= 0 || u >= 1 ? 0 : u < a ? out3(u / a) : 1 - smooth((u - a) / (1 - a)));
  switch (s) {
    case 'hit': return hit(t);
    case 'late': return hit((t - 0.22) / 0.78);
    case 'hold': return t < 0.25 ? out3(t / 0.25) : t < 0.62 ? 1 : 1 - smooth((t - 0.62) / 0.38);
    case 'twice': return Math.max(hit(t / 0.5, 0.3), 0.85 * hit((t - 0.38) / 0.62, 0.25));
    case 'swing': return Math.sin(t * Math.PI * 2) * (1 - smooth(t)) * 1.2;
    case 'keep': return out3(t / 0.12); // rises and stays (a held final pose; the celebration cuts away)
  }
}

/* tier 1: small, tier 2: clear, tier 3: the big ones for late in the day */
export const REACTIONS: Record<CharacterId, Reaction[]> = {
  // the hero: upright, generous, a little proud
  hero: [
    { name: 'chin up', dur: 1.2, tier: 1, moves: [{ b: 'head', ax: 'x', a: -0.24, s: 'hit' }, { b: 'neck01', ax: 'x', a: -0.14, s: 'hit' }, { b: 'spine02', ax: 'x', a: -0.08, s: 'hit' }] },
    { name: 'shoulders back', dur: 1.3, tier: 1, moves: [{ b: 'clavicle*', ax: 'x', a: 0.2, s: 'hit' }, { b: 'spine02', ax: 'x', a: -0.13, s: 'hit' }, { b: 'head', ax: 'x', a: -0.1, s: 'late' }, { b: '*', ax: 'fist', a: 0.7, s: 'hit' }] },
    { name: 'fists at the sides', dur: 1.3, tier: 2, moves: [{ b: '*', ax: 'fist', a: 1, s: 'hold' }, { b: 'lowerarm01*', ax: 'x', a: -0.55, s: 'hold' }, { b: 'spine02', ax: 'x', a: -0.08, s: 'hit' }, { b: 'head', ax: 'x', a: -0.1, s: 'hit' }] },
    { name: 'a look to the horizon', dur: 1.9, tier: 2, moves: [{ b: 'head', ax: 'y', a: 0.42, s: 'hold' }, { b: 'head', ax: 'x', a: -0.14, s: 'hold' }, { b: 'spine03', ax: 'y', a: 0.1, s: 'hold' }, { b: '*', ax: 'fist', a: 0.6, s: 'hold' }] },
    { name: 'fist to heart', dur: 1.9, tier: 3, moves: [{ b: 'upperarm01R', ax: 'x', a: -0.3, s: 'hold' }, { b: 'upperarm01R', ax: 'z', a: 0.32, s: 'hold' }, { b: 'lowerarm01R', ax: 'x', a: -1.75, s: 'hold' }, { b: 'lowerarm01R', ax: 'y', a: 0.95, s: 'hold' }, { b: 'R', ax: 'fist', a: 1, s: 'hold' }, { b: 'head', ax: 'x', a: 0.12, s: 'hold' }, { b: 'spine02', ax: 'x', a: -0.04, s: 'hold' }] },
    { name: 'chest open, fists', dur: 1.6, tier: 3, moves: [{ b: '*', ax: 'fist', a: 1, s: 'hold' }, { b: 'spine02', ax: 'x', a: -0.15, s: 'hold' }, { b: 'upperarm01*', ax: 'z', a: 0.24, s: 'hold', m: 1 }, { b: 'clavicle*', ax: 'x', a: 0.15, s: 'hold' }, { b: 'head', ax: 'x', a: -0.16, s: 'hold' }] }
  ],
  // the silent warrior: almost nothing, and that's the point
  warrior: [
    { name: 'a nod', dur: 1.2, tier: 1, moves: [{ b: 'head', ax: 'x', a: 0.12, s: 'hit' }, { b: 'neck01', ax: 'x', a: 0.06, s: 'hit' }] },
    { name: 'a slow breath out', dur: 2, tier: 1, moves: [{ b: 'spine02', ax: 'x', a: 0.04, s: 'hold' }, { b: 'clavicle*', ax: 'z', a: -0.05, s: 'hold', m: 1 }, { b: 'head', ax: 'x', a: 0.05, s: 'late' }] },
    { name: 'grip', dur: 1.3, tier: 2, moves: [{ b: '*', ax: 'fist', a: 0.9, s: 'hold' }, { b: 'lowerarm01*', ax: 'tw', a: 0.12, s: 'hold', m: 1 }] },
    { name: 'eyes to the horizon', dur: 2, tier: 2, moves: [{ b: 'head', ax: 'y', a: -0.2, s: 'hold' }, { b: 'neck01', ax: 'y', a: -0.08, s: 'hold' }] },
    { name: 'a small bow', dur: 1.8, tier: 3, moves: [{ b: 'spine04', ax: 'x', a: 0.08, s: 'hold' }, { b: 'spine02', ax: 'x', a: 0.06, s: 'hold' }, { b: 'head', ax: 'x', a: 0.16, s: 'hold' }] },
    { name: 'stance settles', dur: 1.6, tier: 3, moves: [{ b: 'spine01', ax: 'x', a: -0.04, s: 'hit' }, { b: 'spine02', ax: 'x', a: -0.05, s: 'hit' }, { b: 'head', ax: 'x', a: -0.07, s: 'late' }, { b: 'R', ax: 'fist', a: 0.6, s: 'hit' }] }
  ],
  // the machine: precise, mechanical, efficient
  machine: [
    { name: 'shoulder roll', dur: 1.1, tier: 1, moves: [{ b: 'clavicleL', ax: 'x', a: 0.12, s: 'hit' }, { b: 'clavicleR', ax: 'x', a: 0.07, s: 'late' }, { b: '*', ax: 'fist', a: 0.8, s: 'hit' }] },
    { name: 'head tilt, click', dur: 0.9, tier: 1, moves: [{ b: 'head', ax: 'z', a: 0.14, s: 'hit' }, { b: 'neck01', ax: 'z', a: 0.05, s: 'hit' }] },
    { name: 'fists, twice', dur: 1.2, tier: 2, moves: [{ b: '*', ax: 'fist', a: 1, s: 'twice' }, { b: 'lowerarm01*', ax: 'z', a: 0.12, s: 'twice', m: 1 }] },
    { name: 'one sharp nod', dur: 0.8, tier: 2, moves: [{ b: 'head', ax: 'x', a: 0.18, s: 'hit' }, { b: 'neck01', ax: 'x', a: 0.06, s: 'hit' }, { b: '*', ax: 'fist', a: 0.7, s: 'hit' }] },
    { name: 'checks the fist', dur: 1.8, tier: 3, moves: [{ b: 'upperarm01R', ax: 'x', a: -0.35, s: 'hold' }, { b: 'lowerarm01R', ax: 'x', a: -1.45, s: 'hold' }, { b: 'lowerarm01R', ax: 'y', a: 0.35, s: 'hold' }, { b: 'R', ax: 'fist', a: 1, s: 'hold' }, { b: 'head', ax: 'x', a: 0.2, s: 'hold' }, { b: 'head', ax: 'y', a: -0.18, s: 'hold' }] },
    { name: 'chest out', dur: 1.3, tier: 3, moves: [{ b: 'spine02', ax: 'x', a: -0.1, s: 'hit' }, { b: 'spine03', ax: 'x', a: -0.05, s: 'hit' }, { b: 'upperarm01*', ax: 'z', a: 0.16, s: 'hit', m: 1 }, { b: '*', ax: 'fist', a: 1, s: 'hit' }] }
  ],
  // the underdog: scrappy, can't stand still
  underdog: [
    { name: 'fist pump', dur: 1, tier: 1, moves: [{ b: 'upperarm01R', ax: 'x', a: -0.2, s: 'hit' }, { b: 'upperarm01R', ax: 'z', a: 0.12, s: 'hit' }, { b: 'lowerarm01R', ax: 'x', a: -1.7, s: 'hit' }, { b: 'lowerarm01R', ax: 'y', a: 0.7, s: 'hit' }, { b: 'R', ax: 'fist', a: 1, s: 'hold' }, { b: 'spine02', ax: 'x', a: 0.06, s: 'late' }, { b: 'head', ax: 'x', a: 0.08, s: 'late' }] },
    { name: 'a bounce', dur: 1, tier: 1, moves: [{ b: 'spine01', ax: 'x', a: 0.05, s: 'twice' }, { b: 'head', ax: 'x', a: 0.08, s: 'twice' }, { b: 'clavicle*', ax: 'z', a: 0.06, s: 'twice', m: 1 }, { b: '*', ax: 'fist', a: 0.8, s: 'hold' }] },
    { name: 'quick nods', dur: 0.9, tier: 2, moves: [{ b: 'head', ax: 'x', a: 0.14, s: 'twice' }, { b: '*', ax: 'fist', a: 0.9, s: 'hold' }] },
    { name: 'neck roll', dur: 1.4, tier: 2, moves: [{ b: 'head', ax: 'z', a: 0.17, s: 'swing' }, { b: 'neck01', ax: 'z', a: 0.07, s: 'swing' }, { b: 'head', ax: 'x', a: 0.06, s: 'hit' }, { b: 'clavicle*', ax: 'z', a: 0.05, s: 'hit', m: 1 }, { b: '*', ax: 'fist', a: 0.9, s: 'hold' }] },
    { name: 'double pump', dur: 1.3, tier: 3, moves: [{ b: 'upperarm01R', ax: 'x', a: -0.2, s: 'twice' }, { b: 'upperarm01R', ax: 'z', a: 0.12, s: 'twice' }, { b: 'lowerarm01R', ax: 'x', a: -1.75, s: 'twice' }, { b: 'lowerarm01R', ax: 'y', a: 0.7, s: 'twice' }, { b: 'R', ax: 'fist', a: 1, s: 'hold' }, { b: 'spine02', ax: 'x', a: 0.07, s: 'twice' }, { b: 'head', ax: 'x', a: 0.1, s: 'twice' }] },
    { name: 'chest thump', dur: 1.4, tier: 3, moves: [{ b: 'upperarm01R', ax: 'x', a: -0.25, s: 'hold' }, { b: 'upperarm01R', ax: 'z', a: 0.3, s: 'hold' }, { b: 'lowerarm01R', ax: 'x', a: -1.75, s: 'hold' }, { b: 'lowerarm01R', ax: 'y', a: 0.95, s: 'hold' }, { b: 'R', ax: 'fist', a: 1, s: 'hold' }, { b: 'spine02', ax: 'x', a: 0.05, s: 'twice' }, { b: 'head', ax: 'x', a: -0.1, s: 'late' }] }
  ],
  // First Light: a runner; economical, light, never wastes a gesture
  firstlight: [
    { name: 'breath out', dur: 1.4, tier: 1, moves: [{ b: 'spine02', ax: 'x', a: 0.05, s: 'hit' }, { b: 'clavicle*', ax: 'z', a: -0.05, s: 'hit', m: 1 }, { b: 'head', ax: 'x', a: 0.06, s: 'late' }] },
    { name: 'small nod', dur: 0.9, tier: 1, moves: [{ b: 'head', ax: 'x', a: 0.13, s: 'hit' }, { b: 'neck01', ax: 'x', a: 0.05, s: 'hit' }] },
    { name: 'checks the watch', dur: 1.6, tier: 2, moves: [{ b: 'upperarm01L', ax: 'x', a: -0.35, s: 'hold' }, { b: 'lowerarm01L', ax: 'x', a: -1.6, s: 'hold' }, { b: 'lowerarm01L', ax: 'tw', a: 0.9, s: 'hold' }, { b: 'head', ax: 'x', a: 0.28, s: 'hold' }, { b: 'head', ax: 'y', a: 0.15, s: 'hold' }] },
    { name: 'shakes out the arms', dur: 1.2, tier: 2, moves: [{ b: 'upperarm01*', ax: 'z', a: 0.12, s: 'twice', m: 1 }, { b: 'lowerarm01*', ax: 'tw', a: 0.5, s: 'twice', m: 1 }, { b: 'spine02', ax: 'x', a: 0.04, s: 'hit' }] },
    { name: 'hands on hips', dur: 1.6, tier: 3, moves: [{ b: 'upperarm01*', ax: 'z', a: 0.55, s: 'hold', m: 1 }, { b: 'lowerarm01*', ax: 'z', a: 1.2, s: 'hold', m: 1 }, { b: 'spine02', ax: 'x', a: -0.05, s: 'hit' }, { b: 'head', ax: 'x', a: -0.1, s: 'late' }] },
    { name: 'chin up', dur: 1.2, tier: 3, moves: [{ b: 'head', ax: 'x', a: -0.18, s: 'hit' }, { b: 'spine02', ax: 'x', a: -0.07, s: 'hit' }, { b: '*', ax: 'fist', a: 0.6, s: 'hit' }] }
  ],
  // the monk: still, slow, inward
  monk: [
    { name: 'a bow', dur: 1.6, tier: 1, moves: [{ b: 'spine04', ax: 'x', a: 0.1, s: 'hit' }, { b: 'head', ax: 'x', a: 0.2, s: 'hit' }] },
    { name: 'a long breath out', dur: 2.4, tier: 1, moves: [{ b: 'spine02', ax: 'x', a: 0.05, s: 'hold' }, { b: 'clavicle*', ax: 'z', a: -0.06, s: 'hold', m: 1 }] },
    { name: 'eyes up, slowly', dur: 2.2, tier: 2, moves: [{ b: 'head', ax: 'x', a: -0.14, s: 'hold' }, { b: 'neck01', ax: 'x', a: -0.06, s: 'hold' }] },
    { name: 'a slow turn', dur: 2.4, tier: 2, moves: [{ b: 'head', ax: 'y', a: 0.16, s: 'swing' }, { b: 'spine03', ax: 'y', a: 0.04, s: 'swing' }] },
    { name: 'hands meet', dur: 2.4, tier: 3, moves: [{ b: 'upperarm01*', ax: 'x', a: -0.27, s: 'hold' }, { b: 'upperarm01*', ax: 'z', a: 0.1, s: 'hold', m: 1 }, { b: 'lowerarm01*', ax: 'x', a: -1.2, s: 'hold' }, { b: 'lowerarm01*', ax: 'y', a: -0.82, s: 'hold', m: 1 }, { b: 'lowerarm01*', ax: 'tw', a: -0.72, s: 'hold', m: 1 }, { b: 'head', ax: 'x', a: 0.14, s: 'hold' }] },
    { name: 'a deep bow', dur: 2.2, tier: 3, moves: [{ b: 'spine04', ax: 'x', a: 0.16, s: 'hold' }, { b: 'spine02', ax: 'x', a: 0.08, s: 'hold' }, { b: 'head', ax: 'x', a: 0.24, s: 'hold' }] }
  ],
  // the phoenix: rising, fire under the skin. Arms stay low (raising them hides the feather mantle), only the
  // upper back arches (the lower back stretches the cape), and the shoulders come with it (or the mantle slides behind)
  phoenix: [
    { name: 'flare', dur: 1.1, tier: 1, moves: [{ b: 'spine02', ax: 'x', a: -0.06, s: 'hit' }, { b: 'clavicle*', ax: 'x', a: 0.1, s: 'hit' }, { b: 'head', ax: 'x', a: -0.06, s: 'hit' }, { b: 'wings', ax: 'wing', a: 0.035, s: 'hit' }] },
    { name: 'chin lifts', dur: 1.3, tier: 1, moves: [{ b: 'head', ax: 'x', a: -0.14, s: 'hit' }, { b: 'spine02', ax: 'x', a: -0.03, s: 'hit' }, { b: 'clavicle*', ax: 'x', a: 0.08, s: 'hit' }] },
    { name: 'shoulders roll back', dur: 1.4, tier: 2, moves: [{ b: 'clavicle*', ax: 'x', a: 0.12, s: 'twice' }, { b: 'spine02', ax: 'x', a: -0.05, s: 'twice' }, { b: '*', ax: 'fist', a: 0.6, s: 'hold' }] },
    { name: 'eyes down, then up', dur: 1.9, tier: 2, moves: [{ b: 'head', ax: 'x', a: 0.15, s: 'swing' }, { b: 'neck01', ax: 'x', a: 0.05, s: 'swing' }, { b: '*', ax: 'fist', a: 0.5, s: 'hold' }] },
    { name: 'rise', dur: 1.8, tier: 3, moves: [{ b: 'spine02', ax: 'x', a: -0.11, s: 'hold' }, { b: 'head', ax: 'x', a: -0.16, s: 'hold' }, { b: 'clavicle*', ax: 'x', a: 0.1, s: 'hold' }] },
    { name: 'fists of fire', dur: 1.7, tier: 3, moves: [{ b: '*', ax: 'fist', a: 1, s: 'hold' }, { b: 'lowerarm01*', ax: 'x', a: -0.45, s: 'hold' }, { b: 'spine02', ax: 'x', a: -0.06, s: 'hold' }, { b: 'clavicle*', ax: 'x', a: 0.1, s: 'hold' }, { b: 'head', ax: 'x', a: -0.1, s: 'hold' }] }
  ]
};

/**
 * Which reaction comes next. `progress` is how much of the day is done after this task (0..1).
 * Early: tiers 1-2; past halfway: 1-3; the last stretch: 2-3. Never the last one again, and the bag empties
 * before anything repeats. Returns the index and how strong to play it.
 */
export class ReactionPicker {
  private bag: number[] = [];
  private last = -1;
  constructor(private list: Reaction[], private rnd: () => number = Math.random) {}
  next(progress: number): { v: number; k: number } {
    const allowed = (i: number) => { const t = this.list[i].tier; return progress < 0.4 ? t <= 2 : progress < 0.75 ? true : t >= 2; };
    if (!this.bag.some(allowed)) this.bag = this.list.map((_, i) => i);
    let pool = this.bag.filter((i) => allowed(i) && i !== this.last);
    if (!pool.length) pool = this.list.map((_, i) => i).filter((i) => allowed(i) && i !== this.last);
    const v = pool[Math.floor(this.rnd() * pool.length) % pool.length];
    this.bag = this.bag.filter((i) => i !== v); this.last = v;
    return { v, k: 0.55 + 0.45 * Math.min(1, Math.max(0, progress)) };
  }
}
