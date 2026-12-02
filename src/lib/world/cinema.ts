/**
 * The all-tasks-done cinematic, one per character.
 *
 * Faces of the old characters are never framed in close-up: no shot comes closer than 2.9 m at head height. The
 * rebuilt characters (MPFB2, with real faces) may come closer in their celebrations (the underdog's selfie: 1.75 m).
 * Each script is a list of shots around the character (polar: azimuth from the front, height, distance, the
 * height looked at, lens). A shot with `from` cuts; without it, the camera keeps moving from where the last
 * shot ended. Everything before the climax is stretched or squeezed (at most about a third) so the climax,
 * the final pose and camera stop, lands on a downbeat of the song. Shots marked `beats` are placed on the
 * beats before the climax instead, so their cuts land on the music too.
 *
 * Lengths: about 7 s for the daily versions and 11 s for milestones. Long enough to feel earned, short
 * enough to watch every day, and skippable with a tap.
 */
import { attack, camera, release, bezier } from '../motion';
import type { CharacterId } from './characters';
import type { Reaction, Move } from './reactions';

/** [azimuth deg (0 = in front, + = screen right), camera height m, distance m, look-at height m, lens fov deg] */
export type View = [number, number, number, number, number];
export interface Shot { dur: number; to: View; from?: View; ease?: 'camera' | 'release' | 'attack' | 'land' | 'track'; beats?: number }
export interface Script {
  name: string;
  shots: Shot[];
  /** seconds from the start (nominal) when the climax lands */
  climax: number;
  /** handheld drift, in metres */
  hand?: number;
  /** dutch angle at the climax, degrees */
  roll?: number;
  /** how dark the lead-in is (0 none, 1 silhouette only) */
  hush: number;
  /** extra rings and shafts for milestones */
  big?: boolean;
  /** speed ramp: full speed until `into` s before the climax, then `slow` (0.3 = 30%) until `out` s after it, then back */
  ramp?: { into: number; slow: number; out: number };
  /** freeze the final frame for this many seconds at the end (the result is shown over it) */
  freeze?: number;
  /** the character looks into the lens from this many seconds after the climax */
  gaze?: number;
  /** the body's own action: bone moves started `at` seconds from the climax (negative = before). With acts the
   * generic arms-open ending is off: the action is the ending */
  acts?: { at: number; r: Reaction }[];
  /** where the character stands for this one: x, z (world), and which way it faces (radians; PI = towards the city) */
  place?: [number, number, number];
  /** seconds from the climax when the hood is pulled back (characters with a hood) */
  hood?: number;
  /** seconds from the climax when the world's own beat lands (the underdog's city lights come on block by block) */
  wipe?: number;
}

/** Scene speed at time t (real seconds) of a laid-out celebration: the speed ramp and the final freeze. */
export function speedAt(tl: Timeline, t: number): number {
  const s = tl.script, c = tl.climax;
  if (s.freeze && t >= tl.length - s.freeze) return Math.max(0, 1 - (t - (tl.length - s.freeze)) / 0.18);
  if (!s.ramp) return 1;
  const { into, slow, out } = s.ramp, a = c - into, b = c + out;
  if (t < a - 0.25) return 1;
  if (t < a) return 1 - (1 - slow) * ((t - (a - 0.25)) / 0.25); // ramp down over a quarter second
  if (t < b) return slow;
  if (t < b + 0.35) return slow + (1 - slow) * ((t - b) / 0.35);
  return 1;
}

const C: Partial<Record<CharacterId, { daily: Script[]; milestone: Script }>> = {
  /* The hero: classic, warm, a crane that rises with him. Storm ruins. */
  hero: {
    daily: [
      { name: 'Rise', climax: 4.3, hush: 0.7, shots: [
        { dur: 0.01, from: [34, 0.22, 2.9, 1.25, 36], to: [34, 0.22, 2.9, 1.25, 36] },
        { dur: 4.29, to: [-14, 1.75, 5.0, 2.05, 32], ease: 'land' },
        { dur: 2.8, to: [-9, 1.9, 5.4, 2.05, 31], ease: 'release' }] },
      { name: 'Orbit', climax: 4.4, hush: 0.6, shots: [
        { dur: 0.01, from: [72, 1.5, 6.2, 1.8, 30], to: [72, 1.5, 6.2, 1.8, 30] },
        { dur: 4.39, to: [-18, 1.9, 4.8, 2.05, 30], ease: 'land' },
        { dur: 2.7, to: [-22, 2.0, 5.1, 2.05, 30], ease: 'release' }] },
      { name: 'Reveal', climax: 4.2, hush: 0.55, shots: [
        { dur: 0.01, from: [4, 3.6, 13, 1.6, 34], to: [4, 3.6, 13, 1.6, 34] },
        { dur: 4.19, to: [8, 1.9, 4.9, 2.05, 30], ease: 'land' },
        { dur: 2.9, to: [10, 1.95, 4.6, 2.1, 30], ease: 'track' }] }
    ],
    milestone: { name: 'Ascent', climax: 6.6, hush: 0.8, big: true, shots: [
      { dur: 1.6, from: [6, 1.35, 2.9, 1.3, 24], to: [4, 1.35, 2.9, 1.3, 24], ease: 'track' },
      { dur: 2.2, from: [40, 0.4, 8.5, 1.4, 34], to: [22, 0.6, 7.2, 1.6, 34], ease: 'track' },
      { dur: 2.8, to: [-12, 1.8, 5.0, 2.05, 30], ease: 'land' },
      { dur: 4.4, to: [-4, 3.4, 12.5, 1.6, 34], ease: 'release' }] }
  },
  /* The warrior: still, symmetric, telephoto. Deliberate moves, clean cuts. Bamboo courtyard. */
  warrior: {
    daily: [
      { name: 'Approach', climax: 4.6, hush: 0.65, shots: [
        { dur: 0.01, from: [0, 1.6, 15, 1.8, 20], to: [0, 1.6, 15, 1.8, 20] },
        { dur: 4.59, to: [0, 1.85, 7.6, 1.95, 22], ease: 'land' },
        { dur: 2.5, to: [0, 1.85, 7.3, 1.95, 22], ease: 'track' }] },
      { name: 'Profile', climax: 4.4, hush: 0.7, shots: [
        { dur: 2.2, from: [84, 1.6, 5.6, 1.9, 26], to: [78, 1.6, 5.4, 1.9, 26], ease: 'track' },
        { dur: 2.2, from: [-30, 1.2, 6.2, 1.9, 26], to: [-14, 1.7, 6.0, 2.0, 26], ease: 'land' },
        { dur: 2.7, to: [-12, 1.75, 6.2, 2.0, 26], ease: 'track' }] },
      { name: 'Stillness', climax: 4.2, hush: 0.75, shots: [
        { dur: 2.0, from: [18, 1.35, 2.9, 1.3, 24], to: [14, 1.35, 2.9, 1.3, 24], ease: 'track' },
        { dur: 2.2, from: [0, 2.1, 9.5, 1.9, 22], to: [0, 2.0, 8.6, 1.95, 22], ease: 'track' },
        { dur: 2.8, to: [0, 2.0, 8.2, 1.95, 22], ease: 'track' }] }
    ],
    milestone: { name: 'Discipline', climax: 6.4, hush: 0.8, big: true, roll: 0, shots: [
      { dur: 1.8, from: [0, 1.35, 2.9, 1.3, 22], to: [0, 1.35, 2.9, 1.3, 22], ease: 'track' },
      { dur: 2.0, from: [90, 1.4, 6.0, 1.8, 24], to: [70, 1.5, 6.0, 1.8, 24], ease: 'track' },
      { dur: 2.6, from: [0, 1.4, 16, 1.8, 22], to: [0, 1.85, 8.0, 1.95, 22], ease: 'land' },
      { dur: 4.6, to: [0, 3.2, 14, 1.7, 28], ease: 'release' }] }
  },
  /* Glossy floors (hangar, rooftop) mirror the key light from above, so these two pull back level, never high. */
  /* The machine: locked-off shots that cut on the beat, then one hard push. Forge hangar. */
  machine: {
    daily: [
      { name: 'Sequence', climax: 4.0, hush: 0.8, roll: -3, shots: [
        { dur: 1, beats: 4, from: [38, 0.55, 4.6, 1.5, 30], to: [30, 0.6, 4.4, 1.55, 30], ease: 'track' },
        { dur: 1, beats: 3, from: [-55, 1.15, 4.4, 1.25, 30], to: [-53, 1.15, 4.3, 1.25, 30], ease: 'track' },
        { dur: 1, beats: 2, from: [22, 0.85, 2.5, 1.0, 28], to: [20, 0.85, 2.4, 1.0, 28], ease: 'track' }, // the hands, never the face
        { dur: 1, beats: 1, from: [0, 1.6, 8.5, 1.8, 30], to: [0, 1.7, 7.5, 1.9, 30], ease: 'attack' },
        { dur: 2.8, to: [0, 1.75, 6.6, 1.95, 30], ease: 'track' }] },
      { name: 'Scan', climax: 4.4, hush: 0.75, shots: [
        { dur: 4.4, from: [-70, 2.4, 4.6, 1.2, 28], to: [-12, 1.8, 5.2, 2.0, 28], ease: 'land' },
        { dur: 2.7, to: [-8, 1.8, 5.4, 2.0, 28], ease: 'track' }] },
      { name: 'Ignition', climax: 4.0, hush: 0.85, roll: 4, shots: [
        { dur: 2, beats: 4, from: [0, 0.3, 4.2, 0.8, 28], to: [0, 0.3, 4.0, 0.9, 28], ease: 'track' },
        { dur: 2, beats: 2, from: [28, 1.3, 6.0, 1.9, 30], to: [20, 1.5, 5.3, 2.0, 30], ease: 'attack' },
        { dur: 3, to: [16, 1.6, 5.1, 2.0, 30], ease: 'track' }] }
    ],
    milestone: { name: 'Online', climax: 8.0, hush: 0.9, big: true, roll: -3, shots: [
      { dur: 2, beats: 16, from: [22, 0.85, 2.5, 1.0, 28], to: [20, 0.85, 2.4, 1.0, 28], ease: 'track' },
      { dur: 2, beats: 12, from: [75, 0.5, 3.6, 1.3, 30], to: [72, 0.5, 3.5, 1.3, 30], ease: 'track' },
      { dur: 2, beats: 8, from: [-75, 1.2, 4.6, 1.3, 30], to: [-72, 1.2, 4.5, 1.3, 30], ease: 'track' },
      { dur: 2, beats: 4, from: [0, 1.6, 9, 1.8, 30], to: [0, 1.75, 6.8, 1.95, 30], ease: 'attack' },
      { dur: 4.2, to: [0, 2.1, 8.5, 1.8, 34], ease: 'release' }] }
  },
  /* The underdog: handheld, close, wide lens, never quite still. Rooftop gym. */
  underdog: {
    daily: [
      { name: 'Corner', climax: 4.2, hush: 0.6, hand: 0.05, shots: [
        { dur: 4.2, from: [48, 1.2, 3.2, 1.7, 46], to: [-10, 1.6, 3.6, 2.0, 44], ease: 'land' },
        { dur: 2.8, to: [-16, 1.5, 3.9, 2.0, 44], ease: 'release' }] },
      { name: 'Last rep', climax: 4.4, hush: 0.7, hand: 0.06, roll: -4, shots: [
        { dur: 2.0, from: [-20, 1.0, 2.2, 1.3, 50], to: [-12, 1.05, 2.1, 1.4, 50], ease: 'track' },
        { dur: 2.4, from: [26, 0.4, 4.0, 1.7, 46], to: [8, 0.6, 3.6, 1.9, 46], ease: 'land' },
        { dur: 2.8, to: [4, 0.65, 3.8, 1.95, 46], ease: 'release' }] },
      { name: 'Skyline', climax: 4.3, hush: 0.55, hand: 0.04, shots: [
        { dur: 4.3, from: [-6, 2.0, 6.8, 1.75, 40], to: [14, 1.5, 4.0, 2.0, 42], ease: 'land' },
        { dur: 2.8, to: [20, 1.6, 4.3, 2.0, 42], ease: 'release' }] }
    ],
    milestone: { name: 'Made it', climax: 6.5, hush: 0.75, big: true, hand: 0.05, roll: -3, shots: [
      { dur: 1.8, from: [8, 1.35, 2.9, 1.3, 36], to: [6, 1.35, 2.9, 1.3, 36], ease: 'track' },
      { dur: 2.0, from: [-40, 0.5, 3.0, 1.4, 50], to: [-30, 0.6, 3.0, 1.5, 50], ease: 'track' },
      { dur: 2.7, from: [40, 0.5, 4.6, 1.8, 46], to: [6, 0.7, 3.7, 1.95, 46], ease: 'land' },
      { dur: 4.4, to: [0, 2.0, 7.0, 1.8, 42], ease: 'release' }] }
  },
  /* The monk: slow, high, wide. The climax arrives like a bell. Bell temple. */
  monk: {
    daily: [
      { name: 'Descent', climax: 4.6, hush: 0.5, shots: [
        { dur: 4.6, from: [10, 3.8, 9.5, 1.4, 40], to: [6, 1.9, 6.4, 1.9, 36], ease: 'land' },
        { dur: 2.6, to: [5, 1.9, 6.6, 1.9, 36], ease: 'track' }] },
      { name: 'Circle', climax: 4.8, hush: 0.45, shots: [
        { dur: 4.8, from: [-50, 1.6, 6.8, 1.6, 38], to: [10, 1.8, 6.2, 1.85, 38], ease: 'land' },
        { dur: 2.4, to: [14, 1.8, 6.3, 1.85, 38], ease: 'track' }] },
      { name: 'Breath', climax: 4.5, hush: 0.6, shots: [
        { dur: 4.5, from: [0, 1.75, 3.2, 1.9, 30], to: [0, 1.9, 7.6, 1.85, 36], ease: 'land' },
        { dur: 2.6, to: [0, 1.95, 8.0, 1.85, 36], ease: 'track' }] }
    ],
    milestone: { name: 'Stillpoint', climax: 7.0, hush: 0.65, big: true, shots: [
      { dur: 2.4, from: [0, 1.35, 2.9, 1.3, 30], to: [0, 2.0, 2.6, 2.1, 30], ease: 'track' },
      { dur: 4.6, from: [-35, 4.2, 11, 1.4, 40], to: [4, 1.9, 6.6, 1.9, 36], ease: 'land' },
      { dur: 4.2, to: [4, 3.8, 14, 1.6, 40], ease: 'release' }] }
  },
  /* The phoenix: from the embers at its feet up into the open wings. Ash field. */
  phoenix: {
    daily: [
      { name: 'Ignite', climax: 4.3, hush: 0.8, shots: [
        { dur: 0.01, from: [10, 0.25, 3.0, 0.4, 34], to: [10, 0.25, 3.0, 0.4, 34] },
        { dur: 4.29, to: [4, 1.8, 6.6, 2.1, 34], ease: 'land' },
        { dur: 2.8, to: [2, 1.9, 7.1, 2.1, 34], ease: 'release' }] },
      { name: 'Wingspan', climax: 4.4, hush: 0.7, shots: [
        { dur: 4.4, from: [-40, 1.5, 6.0, 1.9, 32], to: [0, 1.9, 7.4, 2.1, 36], ease: 'land' },
        { dur: 2.7, to: [0, 2.0, 7.8, 2.1, 36], ease: 'track' }] },
      { name: 'Pyre', climax: 4.2, hush: 0.75, shots: [
        { dur: 2.0, from: [0, 1.35, 2.9, 1.3, 28], to: [0, 1.35, 2.9, 1.3, 28], ease: 'track' },
        { dur: 2.2, from: [24, 0.6, 8.6, 1.6, 34], to: [12, 1.4, 7.0, 2.0, 34], ease: 'land' },
        { dur: 2.9, to: [10, 1.5, 7.3, 2.05, 34], ease: 'release' }] }
    ],
    milestone: { name: 'Rebirth', climax: 6.6, hush: 0.9, big: true, shots: [
      { dur: 1.8, from: [0, 0.2, 2.6, 0.3, 30], to: [0, 0.22, 2.4, 0.35, 30], ease: 'track' },
      { dur: 2.0, from: [0, 1.35, 2.9, 1.3, 26], to: [0, 1.35, 2.9, 1.3, 26], ease: 'track' },
      { dur: 2.8, from: [-50, 1.0, 7.0, 1.7, 34], to: [0, 1.85, 7.6, 2.1, 36], ease: 'land' },
      { dur: 4.4, to: [0, 3.8, 15, 1.9, 40], ease: 'release' }] }
  }
};

/**
 * Celebrations (the brief's B2), shot handheld. Proof: the phoenix, "Low hero". The camera lies near the ground and
 * creeps in while the phoenix stands with its head bowed; a quarter second before the downbeat the film ramps
 * into slow motion, the wings open on the beat and the head lifts and looks down into the lens; it ramps back,
 * the operator settles the shot, and the frame holds on "Day 47. Won."
 */
const act = (name: string, dur: number, moves: Move[]): Reaction => ({ name, dur, tier: 3, moves });
/** a slip: the head and shoulders duck off the line between punches */
const slip: Move[] = [{ b: 'spine02', ax: 'z', a: 0.12, s: 'hit' }, { b: 'spine02', ax: 'x', a: 0.08, s: 'hit' }, { b: 'head', ax: 'z', a: 0.08, s: 'hit' }];

export const CELEBRATIONS: Partial<Record<CharacterId, Script[]>> = {
  /*
   * The underdog. Handheld, close, never posed: he gets ready, he works, he looks up. The rare one (4) plays on
   * milestones: he stands at the parapet and the city comes on behind the drop.
   */
  underdog: [
    { name: 'Low hero', climax: 2.4, hush: 0.75, hand: 0.05, roll: -2, ramp: { into: 0.3, slow: 0.32, out: 1.2 }, freeze: 1.4, gaze: 0.35, shots: [
      { dur: 2.4, from: [24, 0.28, 3.6, 1.4, 44], to: [8, 0.32, 3.0, 1.62, 42], ease: 'land' },
      { dur: 3.2, to: [4, 0.34, 2.9, 1.7, 42], ease: 'track' }],
      // tightening the wraps, head down; the hands drop and the head comes up on the beat
      acts: [{ at: -2.4, r: act('wraps', 3.0, [{ b: 'upperarm01*', ax: 'x', a: -0.45, s: 'hold' }, { b: 'lowerarm01*', ax: 'x', a: -1.7, s: 'hold' }, { b: 'lowerarm01*', ax: 'y', a: -0.55, s: 'hold', m: 1 },
        { b: 'lowerarm01R', ax: 'tw', a: 0.5, s: 'swing' }, { b: 'L', ax: 'fist', a: 0.7, s: 'hold' }, { b: 'head', ax: 'x', a: 0.42, s: 'hold' }, { b: 'spine02', ax: 'x', a: 0.1, s: 'hold' }]) }] },
    { name: 'Shadowbox', climax: 3.0, hush: 0.5, hand: 0.07, roll: 1.5, ramp: { into: 0.25, slow: 0.3, out: 1.0 }, freeze: 1.4, shots: [
      { dur: 1.8, from: [-38, 1.35, 3.4, 1.45, 40], to: [-26, 1.35, 3.1, 1.5, 40], ease: 'track' },
      { dur: 1.2, to: [-8, 1.4, 2.6, 1.5, 38], ease: 'land' },
      { dur: 2.6, to: [-6, 1.4, 2.55, 1.5, 38], ease: 'track' }],
      // motion-captured (Mixamo): a bouncing guard, two jab-crosses and a slip; the last cross lands on the beat and stays
      acts: [{ at: -3.0, r: { ...act('guard', 7, [{ b: '*', ax: 'fist', a: 1, s: 'keep' }]), clip: { id: 'fightidle', loop: true, hold: true, fade: 0.4 } } },
        { at: -2.7, r: { ...act('jab-cross', 1.2, []), clip: { id: 'jabcross', from: 0.2, to: 1.4, fade: 0.15 } } },
        { at: -1.45, r: act('slip', 0.6, slip) },
        { at: -1.4 + 0.12, r: { ...act('jab-cross', 1.0, []), clip: { id: 'jabcross', from: 0.25, to: 1.25, fade: 0.15 } } },
        { at: -0.567, r: { ...act('cross', 2.8, []), clip: { id: 'jabcross', from: 0.1, to: 0.667, hold: true, fade: 0.12 } } }] },
    { name: 'Hood back', climax: 2.2, hush: 0.55, hand: 0.06, ramp: { into: 0.25, slow: 0.35, out: 1.1 }, freeze: 1.3, gaze: 0.25, hood: -0.04, shots: [
      { dur: 2.2, from: [10, 1.95, 2.15, 1.78, 40], to: [4, 1.9, 1.8, 1.78, 40], ease: 'land' },
      { dur: 3.0, to: [2, 1.88, 1.75, 1.78, 40], ease: 'track' }],
      // both hands go up to the hood and push it back on the beat; then a breath out
      acts: [{ at: -1.6, r: act('hood back', 2.5, [{ b: 'upperarm01*', ax: 'z', a: 2.1, s: 'hold', m: 1 }, { b: 'upperarm01*', ax: 'x', a: -0.35, s: 'hold' }, { b: 'lowerarm01*', ax: 'z', a: 2.3, s: 'hold', m: 1 },
        { b: 'head', ax: 'x', a: 0.18, s: 'hold' }]) },
        { at: 0.1, r: { ...act('settle', 4, []), clip: { id: 'breathing', from: 1, loop: true, hold: true, fade: 0.8, k: 0.7 } } },
        { at: 0.2, r: act('breath out', 1.6, [{ b: 'spine02', ax: 'x', a: 0.06, s: 'hit' }, { b: 'clavicle*', ax: 'z', a: -0.05, s: 'hit', m: 1 }, { b: 'head', ax: 'x', a: -0.08, s: 'late' }]) }] },
    { name: 'The edge', climax: 3.4, hush: 0.85, big: true, hand: 0.045, ramp: { into: 0.3, slow: 0.35, out: 1.4 }, freeze: 1.6, wipe: 0, place: [0, -5.9, Math.PI], shots: [
      { dur: 3.4, from: [12, 0.9, 5.8, 1.6, 44], to: [4, 1.25, 3.7, 1.85, 40], ease: 'land' },
      { dur: 3.4, to: [2, 1.3, 3.5, 1.95, 40], ease: 'track' }],
      // he stands at the parapet, looking out; the head lifts as the city comes on
      acts: [{ at: -2.4, r: { ...act('look around', 12, []), clip: { id: 'lookaround', from: 1.5, loop: true, hold: true, fade: 0.8, k: 0.75 } } },
        { at: -1.0, r: act('look out', 12, [{ b: 'head', ax: 'x', a: -0.16, s: 'keep' }, { b: 'spine02', ax: 'x', a: -0.05, s: 'keep' }, { b: '*', ax: 'fist', a: 0.6, s: 'keep' }]) }] }
  ],
  /*
   * First Light. A runner on his terrace before dawn; nothing showy. Motion-captured (Mixamo) and retargeted.
   * The rare one (4) plays on milestones: he walks to the parapet and the sun breaks over the city on the drop.
   */
  firstlight: [
    // from the floor under the bar: a muscle-up, the top lands on the beat and he holds it, still
    { name: 'Low hero', climax: 2.6, hush: 0.7, hand: 0.05, roll: -2, ramp: { into: 0.3, slow: 0.32, out: 1.2 }, freeze: 1.4, place: [3.2, -1.67, 0], shots: [
      { dur: 2.6, from: [26, 0.22, 3.4, 1.9, 44], to: [10, 0.26, 3.0, 2.4, 42], ease: 'land' },
      { dur: 3.0, to: [6, 0.28, 2.9, 2.5, 42], ease: 'track' }],
      acts: [{ at: -3.6, r: { ...act('hang', 1.6, [{ b: '*', ax: 'fist', a: 0.8, s: 'keep' }]), clip: { id: 'fl_hang', loop: true, fade: 0.3 } } },
        { at: -2.07, r: { ...act('muscle-up', 9, [{ b: '*', ax: 'fist', a: 0.8, s: 'keep' }]), clip: { id: 'fl_climb', from: 0, to: 2.07, hold: true, fade: 0.25 } } }] },
    // friend filming: he finishes a sprint across the roof, slows, hands on his head, and turns to the lens on the drop
    { name: 'Friend filming', climax: 2.4, hush: 0.5, hand: 0.07, roll: 1.5, ramp: { into: 0.25, slow: 0.32, out: 1.0 }, freeze: 1.4, gaze: 0.0, place: [0.6, -0.4, -0.9], shots: [
      { dur: 2.4, from: [-40, 1.5, 5.2, 1.6, 42], to: [-28, 1.55, 4.2, 1.8, 40], ease: 'track' },
      { dur: 3.0, to: [-22, 1.6, 3.8, 1.9, 40], ease: 'land' }],
      acts: [{ at: -2.4, r: { ...act('sprint in', 1.77, []), clip: { id: 'fl_runstop', anchor: 'end', hold: true, fade: 0.1 } } },
        { at: -0.9, r: { ...act('catch his breath', 9, []), clip: { id: 'fl_fitidle', loop: true, hold: true, fade: 0.6, k: 0.8 } } },
        { at: -0.6, r: act('hands on head', 6, [{ b: 'upperarm01*', ax: 'z', a: 2.2, s: 'keep', m: 1 }, { b: 'upperarm01*', ax: 'x', a: -0.2, s: 'keep' }, { b: 'lowerarm01*', ax: 'z', a: 2.3, s: 'keep', m: 1 }, { b: 'spine02', ax: 'x', a: -0.06, s: 'keep' }]) }] },
    // selfie: phone up, a look at the watch, a slow breath out; eyes into the lens on the beat, then a small sure nod
    { name: 'Selfie', climax: 2.2, hush: 0.5, hand: 0.06, ramp: { into: 0.25, slow: 0.35, out: 1.1 }, freeze: 1.3, gaze: 0.0, shots: [
      { dur: 2.2, from: [14, 1.92, 1.3, 1.84, 46], to: [6, 1.9, 1.05, 1.86, 46], ease: 'land' },
      { dur: 3.0, to: [4, 1.9, 1.0, 1.87, 46], ease: 'track' }],
      acts: [{ at: -2.2, r: act('checks the watch', 1.6, [{ b: 'upperarm01L', ax: 'x', a: -0.35, s: 'hold' }, { b: 'lowerarm01L', ax: 'x', a: -1.6, s: 'hold' }, { b: 'lowerarm01L', ax: 'tw', a: 0.9, s: 'hold' }, { b: 'head', ax: 'x', a: 0.3, s: 'hold' }, { b: 'head', ax: 'y', a: 0.15, s: 'hold' }]) },
        { at: -0.55, r: act('breath out', 1.4, [{ b: 'spine02', ax: 'x', a: 0.05, s: 'hit' }, { b: 'clavicle*', ax: 'z', a: -0.05, s: 'hit', m: 1 }]) },
        { at: 0.35, r: { ...act('nod', 1.4, []), clip: { id: 'fl_nod', from: 0.3, to: 1.7, fade: 0.2, k: 0.7 } } }] },
    // the rare one: a follow shot to the parapet; he stops, and the sun breaks over the skyline on the beat
    { name: 'First light', climax: 3.0, hush: 0.85, big: true, hand: 0.045, ramp: { into: 0.3, slow: 0.35, out: 1.4 }, freeze: 1.6, wipe: 0, place: [0.3, -5.6, Math.PI], shots: [
      { dur: 3.0, from: [8, 1.9, 4.6, 1.9, 42], to: [4, 1.7, 3.6, 2.0, 40], ease: 'track' },
      { dur: 3.4, to: [2, 1.6, 3.4, 2.05, 40], ease: 'land' }],
      acts: [{ at: -2.9, r: { ...act('walk to the edge', 2.9, []), clip: { id: 'fl_startwalk', anchor: 'end', hold: true, fade: 0.05 } } },
        { at: -0.3, r: { ...act('stands', 9, [{ b: 'head', ax: 'x', a: -0.1, s: 'keep' }]), clip: { id: 'fl_fitidle', loop: true, hold: true, fade: 0.6, k: 0.6 } } }] }
  ],
  /*
   * The hero. Storm ruins, gold light. Upright and generous; he never celebrates, he stands.
   */
  hero: [
    // from one knee he stands; on the beat the cape catches the wind
    { name: 'Low hero', climax: 2.2, hush: 0.75, hand: 0.05, roll: -2, ramp: { into: 0.3, slow: 0.32, out: 1.2 }, freeze: 1.4, gaze: 0.4, shots: [
      { dur: 2.2, from: [22, 0.3, 3.8, 1.3, 44], to: [8, 0.34, 3.2, 1.75, 42], ease: 'land' },
      { dur: 3.4, to: [4, 0.36, 3.1, 1.85, 42], ease: 'track' }],
      acts: [{ at: -1.9, r: { ...act('stands', 9, [{ b: '*', ax: 'fist', a: 0.8, s: 'keep' }]), clip: { id: 'kneelup', from: 4.8, to: 6.9, hold: true, fade: 0.05 } } }] },
    // friend filming: he walks through the ruins; stops on the beat and looks to the camera
    { name: 'Through the ruins', climax: 2.6, hush: 0.55, hand: 0.06, ramp: { into: 0.25, slow: 0.32, out: 1.1 }, freeze: 1.4, gaze: 0.0, place: [0.6, 0.3, -0.5], shots: [
      { dur: 2.6, from: [-44, 1.6, 5.6, 1.7, 42], to: [-30, 1.6, 4.6, 1.8, 40], ease: 'track' },
      { dur: 3.0, to: [-24, 1.6, 4.3, 1.85, 40], ease: 'land' }],
      acts: [{ at: -2.6, r: { ...act('walks', 2.6, []), clip: { id: 'startwalk', from: 0.3, to: 2.9, anchor: 'end', hold: true, fade: 0.3 } } },
        { at: -0.2, r: act('stands tall', 9, [{ b: 'spine02', ax: 'x', a: -0.06, s: 'keep' }, { b: '*', ax: 'fist', a: 0.8, s: 'keep' }]) }] },
    // selfie: head down in the rain, eyes closed; he looks up into the lens on the beat
    { name: 'Rain', climax: 2.2, hush: 0.5, hand: 0.06, ramp: { into: 0.25, slow: 0.35, out: 1.1 }, freeze: 1.3, gaze: 0.0, shots: [
      { dur: 2.2, from: [14, 2.45, 1.5, 2.2, 46], to: [6, 2.42, 1.2, 2.2, 46], ease: 'land' },
      { dur: 3.0, to: [4, 2.4, 1.15, 2.2, 46], ease: 'track' }],
      acts: [{ at: -2.2, r: act('head down', 2.25, [{ b: 'head', ax: 'x', a: 0.32, s: 'hold' }, { b: 'neck01', ax: 'x', a: 0.1, s: 'hold' }, { b: '*', ax: 'shut', a: 1, s: 'hold' }]) },
        { at: -0.1, r: act('chin up', 9, [{ b: 'head', ax: 'x', a: -0.1, s: 'keep' }, { b: 'spine02', ax: 'x', a: -0.04, s: 'keep' }]) }] },
    // the rare one: he walks to the cliff edge; the gold shaft breaks through on the drop
    { name: 'The edge', climax: 3.0, hush: 0.85, big: true, hand: 0.045, ramp: { into: 0.3, slow: 0.35, out: 1.4 }, freeze: 1.6, place: [0, -1.6, Math.PI], shots: [
      { dur: 3.0, from: [8, 1.9, 5.4, 1.8, 42], to: [4, 1.7, 4.4, 1.9, 40], ease: 'track' },
      { dur: 3.4, to: [2, 1.6, 4.2, 2.0, 40], ease: 'land' }],
      acts: [{ at: -3.0, r: { ...act('walks to the edge', 2.6, []), clip: { id: 'startwalk', from: 0.3, to: 2.9, anchor: 'end', hold: true, fade: 0.3 } } },
        { at: -0.2, r: act('stands', 9, [{ b: 'head', ax: 'x', a: -0.12, s: 'keep' }, { b: '*', ax: 'fist', a: 0.8, s: 'keep' }]) }] }
  ],
  /*
   * The silent warrior. Moonlit bamboo. Small, exact, still: the staff does the talking.
   */
  warrior: [
    // he plants the staff; on the beat he lifts his head, eyes still closed
    { name: 'Low hero', climax: 2.2, hush: 0.75, hand: 0.04, roll: -1.5, ramp: { into: 0.3, slow: 0.32, out: 1.2 }, freeze: 1.4, shots: [
      { dur: 2.2, from: [24, 0.3, 3.8, 1.3, 44], to: [8, 0.34, 3.2, 1.75, 42], ease: 'land' },
      { dur: 3.4, to: [4, 0.36, 3.1, 1.85, 42], ease: 'track' }],
      acts: [{ at: -1.6, r: act('plants the staff', 9, [{ b: 'upperarm01R', ax: 'x', a: -0.25, s: 'keep' }, { b: 'lowerarm01R', ax: 'x', a: 0.3, s: 'keep' }, { b: 'spine02', ax: 'x', a: 0.05, s: 'keep' }, { b: '*', ax: 'shut', a: 1, s: 'keep' }]) },
        { at: -1.5, r: act('head bowed', 1.8, [{ b: 'head', ax: 'x', a: 0.3, s: 'hold' }]) }] },
    // friend filming, slow: one clean turn of the staff, ending on the beat
    { name: 'One turn', climax: 2.4, hush: 0.55, hand: 0.05, ramp: { into: 0.25, slow: 0.3, out: 1.1 }, freeze: 1.4, shots: [
      { dur: 2.4, from: [-50, 1.5, 4.8, 1.6, 40], to: [-70, 1.5, 4.4, 1.7, 40], ease: 'track' },
      { dur: 3.0, to: [-78, 1.5, 4.3, 1.75, 40], ease: 'land' }],
      acts: [{ at: -1.2, r: act('turns the staff', 1.25, [{ b: 'wristR', ax: 'tw', a: 3.1, s: 'keep' }, { b: 'lowerarm01R', ax: 'x', a: -0.6, s: 'hit' }, { b: 'spine02', ax: 'y', a: 0.12, s: 'hit' }]) },
        { at: 0, r: act('still', 9, [{ b: 'head', ax: 'y', a: 0.25, s: 'keep' }]) }] },
    // selfie: he opens his eyes on the beat
    { name: 'Eyes', climax: 2.2, hush: 0.5, hand: 0.04, ramp: { into: 0.25, slow: 0.35, out: 1.1 }, freeze: 1.3, gaze: 0.0, shots: [
      { dur: 2.2, from: [10, 2.45, 1.4, 2.2, 44], to: [4, 2.42, 1.15, 2.2, 44], ease: 'land' },
      { dur: 3.0, to: [3, 2.4, 1.1, 2.2, 44], ease: 'track' }],
      acts: [{ at: -2.2, r: act('eyes closed', 2.2, [{ b: '*', ax: 'shut', a: 1, s: 'hold' }, { b: 'head', ax: 'x', a: 0.08, s: 'hold' }]) }] },
    // the rare one: he walks into the bamboo, back to the camera, the moon ahead
    { name: 'The grove', climax: 3.0, hush: 0.85, big: true, hand: 0.04, ramp: { into: 0.3, slow: 0.35, out: 1.4 }, freeze: 1.6, place: [0, -1.6, Math.PI], shots: [
      { dur: 3.0, from: [6, 1.9, 5.4, 1.8, 42], to: [3, 1.7, 4.4, 1.9, 40], ease: 'track' },
      { dur: 3.4, to: [2, 1.6, 4.2, 2.0, 40], ease: 'land' }],
      acts: [{ at: -3.0, r: { ...act('walks', 2.6, []), clip: { id: 'startwalk', from: 0.3, to: 2.9, anchor: 'end', hold: true, fade: 0.3 } } },
        { at: -0.2, r: act('stands', 9, [{ b: 'head', ax: 'x', a: -0.14, s: 'keep' }]) }] }
  ],
  /*
   * The machine. The forge hangar, violet light. Precise, mechanical, never wasted.
   */
  machine: [
    // powering up: head down, fists closing; on the beat the head comes up and the chest locks out
    { name: 'Low hero', climax: 2.2, hush: 0.8, hand: 0.04, roll: -2, ramp: { into: 0.3, slow: 0.32, out: 1.2 }, freeze: 1.4, gaze: 0.3, shots: [
      { dur: 2.2, from: [24, 0.3, 3.8, 1.3, 44], to: [8, 0.34, 3.2, 1.75, 42], ease: 'land' },
      { dur: 3.4, to: [4, 0.36, 3.1, 1.85, 42], ease: 'track' }],
      acts: [{ at: -2.2, r: act('powers down', 2.2, [{ b: 'head', ax: 'x', a: 0.4, s: 'hold' }, { b: 'spine02', ax: 'x', a: 0.08, s: 'hold' }]) },
        { at: -1.6, r: act('fists', 9, [{ b: '*', ax: 'fist', a: 1, s: 'keep' }, { b: 'lowerarm01*', ax: 'x', a: -0.4, s: 'keep' }]) },
        { at: -0.05, r: act('locks out', 9, [{ b: 'spine02', ax: 'x', a: -0.08, s: 'keep' }, { b: 'clavicle*', ax: 'z', a: 0.06, s: 'keep', m: 1 }]) }] },
    // friend filming: he rolls his neck and shoulders; a hard stop on the beat, head tilted to the lens
    { name: 'Neck roll', climax: 2.6, hush: 0.55, hand: 0.05, ramp: { into: 0.25, slow: 0.3, out: 1.1 }, freeze: 1.4, gaze: 0.0, shots: [
      { dur: 2.6, from: [-36, 1.6, 4.6, 1.8, 40], to: [-24, 1.65, 4.0, 1.9, 40], ease: 'track' },
      { dur: 3.0, to: [-20, 1.65, 3.9, 1.95, 40], ease: 'land' }],
      acts: [{ at: -2.6, r: { ...act('neck roll', 2.6, []), clip: { id: 'neckstretch', from: 0.2, to: 2.8, fade: 0.3 } } },
        { at: -0.05, r: act('hard stop', 9, [{ b: 'head', ax: 'z', a: 0.12, s: 'keep' }, { b: '*', ax: 'fist', a: 1, s: 'keep' }]) }] },
    // selfie: close, half the face in violet; the head tilts into the lens on the beat
    { name: 'Visor', climax: 2.2, hush: 0.6, hand: 0.04, ramp: { into: 0.25, slow: 0.35, out: 1.1 }, freeze: 1.3, gaze: 0.0, shots: [
      { dur: 2.2, from: [-16, 2.45, 1.4, 2.2, 44], to: [-8, 2.42, 1.15, 2.2, 44], ease: 'land' },
      { dur: 3.0, to: [-6, 2.4, 1.1, 2.2, 44], ease: 'track' }],
      acts: [{ at: -0.1, r: act('tilt', 9, [{ b: 'head', ax: 'z', a: -0.1, s: 'keep' }, { b: 'head', ax: 'x', a: -0.05, s: 'keep' }]) }] },
    // the rare one: he walks out of the hangar into the light
    { name: 'Doors', climax: 3.0, hush: 0.85, big: true, hand: 0.04, ramp: { into: 0.3, slow: 0.35, out: 1.4 }, freeze: 1.6, place: [0, -1.6, Math.PI], shots: [
      { dur: 3.0, from: [6, 1.9, 5.4, 1.8, 42], to: [3, 1.7, 4.4, 1.9, 40], ease: 'track' },
      { dur: 3.4, to: [2, 1.6, 4.2, 2.0, 40], ease: 'land' }],
      acts: [{ at: -3.0, r: { ...act('walks out', 2.6, []), clip: { id: 'startwalk', from: 0.3, to: 2.9, anchor: 'end', hold: true, fade: 0.3 } } },
        { at: -0.2, r: act('stands', 9, [{ b: '*', ax: 'fist', a: 1, s: 'keep' }]) }] }
  ],
  /*
   * The monk. The bell temple at dawn. Slow, inward; the gestures are the old ones, given time.
   */
  monk: [
    // palms together; they open on the beat, low, palms up
    { name: 'Low hero', climax: 2.2, hush: 0.75, hand: 0.035, roll: -1.5, ramp: { into: 0.3, slow: 0.32, out: 1.2 }, freeze: 1.4, gaze: 0.5, shots: [
      { dur: 2.2, from: [22, 0.3, 3.8, 1.3, 44], to: [8, 0.34, 3.2, 1.75, 42], ease: 'land' },
      { dur: 3.4, to: [4, 0.36, 3.1, 1.85, 42], ease: 'track' }],
      acts: [{ at: -2.2, r: act('palms together', 2.2, [{ b: 'upperarm01*', ax: 'x', a: -0.32, s: 'hold' }, { b: 'upperarm01*', ax: 'z', a: 0.12, s: 'hold', m: 1 }, { b: 'lowerarm01*', ax: 'x', a: -1.45, s: 'hold' },
          { b: 'lowerarm01*', ax: 'y', a: -1.0, s: 'hold', m: 1 }, { b: 'lowerarm01*', ax: 'tw', a: -0.9, s: 'hold', m: 1 }, { b: 'head', ax: 'x', a: 0.2, s: 'hold' }]) },
        { at: -0.05, r: act('opens', 9, [{ b: 'upperarm01*', ax: 'z', a: 0.5, s: 'keep', m: 1 }, { b: 'upperarm01*', ax: 'x', a: -0.3, s: 'keep' }, { b: 'lowerarm01*', ax: 'z', a: 0.2, s: 'keep', m: 1 }, { b: 'lowerarm01*', ax: 'tw', a: -1.25, s: 'keep', m: 1 }, { b: 'head', ax: 'x', a: -0.12, s: 'keep' }]) }] },
    // friend filming, slow: a formal bow; he rises as the bell sounds on the beat
    { name: 'The bow', climax: 2.6, hush: 0.55, hand: 0.035, ramp: { into: 0.25, slow: 0.3, out: 1.1 }, freeze: 1.4, shots: [
      { dur: 2.6, from: [-40, 1.5, 5.0, 1.6, 40], to: [-28, 1.5, 4.4, 1.7, 40], ease: 'track' },
      { dur: 3.0, to: [-24, 1.5, 4.3, 1.75, 40], ease: 'land' }],
      acts: [{ at: -2.2, r: { ...act('bows', 2.8, []), clip: { id: 'bow', fade: 0.3 } } }] },
    // selfie: his eyes open slowly on the beat; the trace of a smile
    { name: 'Eyes', climax: 2.2, hush: 0.5, hand: 0.035, ramp: { into: 0.25, slow: 0.35, out: 1.1 }, freeze: 1.3, gaze: 0.2, shots: [
      { dur: 2.2, from: [10, 2.45, 1.4, 2.2, 44], to: [4, 2.42, 1.15, 2.2, 44], ease: 'land' },
      { dur: 3.0, to: [3, 2.4, 1.1, 2.2, 44], ease: 'track' }],
      acts: [{ at: -2.2, r: act('eyes closed', 2.25, [{ b: '*', ax: 'shut', a: 1, s: 'hold' }, { b: 'head', ax: 'x', a: 0.1, s: 'hold' }]) }] },
    // the rare one: he walks up the temple steps; the sun clears the mountains on the drop
    { name: 'The steps', climax: 3.0, hush: 0.85, big: true, hand: 0.035, ramp: { into: 0.3, slow: 0.35, out: 1.4 }, freeze: 1.6, place: [-1.2, -2.6, Math.PI], shots: [
      { dur: 3.0, from: [6, 1.9, 6.0, 1.8, 42], to: [3, 1.7, 5.0, 1.9, 40], ease: 'track' },
      { dur: 3.4, to: [2, 1.6, 4.8, 2.0, 40], ease: 'land' }],
      acts: [{ at: -3.0, r: { ...act('walks', 2.6, []), clip: { id: 'startwalk', from: 0.3, to: 2.9, anchor: 'end', hold: true, fade: 0.3 } } },
        { at: -0.2, r: act('stands', 9, [{ b: 'head', ax: 'x', a: -0.14, s: 'keep' }]) }] }
  ],
  /*
   * The phoenix: low, slow, ember light. Low hero is the proof the language started from.
   */
  phoenix: [
    { name: 'Low hero', climax: 2.3, hush: 0.75, hand: 0.055, roll: -2.5, ramp: { into: 0.3, slow: 0.32, out: 1.25 }, freeze: 1.4, gaze: 0.5, shots: [
      { dur: 2.3, from: [18, 0.24, 3.9, 1.45, 44], to: [6, 0.3, 3.25, 1.62, 42], ease: 'land' },
      { dur: 3.4, to: [2, 0.32, 3.1, 1.72, 42], ease: 'track' }] },
    // friend filming, circling slowly: it walks out of the smoke; one wing beat on the drop throws embers past the lens
    { name: 'Out of the smoke', climax: 2.6, hush: 0.6, hand: 0.06, ramp: { into: 0.25, slow: 0.32, out: 1.1 }, freeze: 1.4, gaze: 0.3, place: [0.4, 0.4, -0.35], shots: [
      { dur: 2.6, from: [-46, 1.5, 5.4, 1.7, 42], to: [-30, 1.45, 4.4, 1.75, 40], ease: 'track' },
      { dur: 3.0, to: [-24, 1.4, 4.1, 1.8, 40], ease: 'land' }],
      acts: [{ at: -2.6, r: { ...act('walks out', 2.6, []), clip: { id: 'startwalk', from: 0.3, to: 2.9, anchor: 'end', hold: true, fade: 0.3 } } },
        { at: -0.1, r: act('wing beat', 1.4, [{ b: '*', ax: 'wing', a: 1.2, s: 'hit' }, { b: 'spine02', ax: 'x', a: -0.06, s: 'hit' }, { b: 'head', ax: 'x', a: -0.1, s: 'late' }]) }] },
    // selfie: close, looking down into the lens; a slow breath out on the beat lights the cracks in its skin
    { name: 'Embers', climax: 2.2, hush: 0.55, hand: 0.05, ramp: { into: 0.25, slow: 0.35, out: 1.1 }, freeze: 1.3, gaze: 0.0, shots: [
      { dur: 2.2, from: [12, 2.5, 1.5, 2.0, 46], to: [6, 2.45, 1.2, 2.0, 46], ease: 'land' },
      { dur: 3.0, to: [4, 2.42, 1.15, 2.0, 46], ease: 'track' }],
      acts: [{ at: -2.2, r: { ...act('breathing', 9, [{ b: 'head', ax: 'x', a: -0.12, s: 'keep' }]), clip: { id: 'breathing', loop: true, hold: true, fade: 0.5, k: 0.6 } } },
        { at: -0.3, r: act('breath out', 1.8, [{ b: 'spine02', ax: 'x', a: 0.06, s: 'hit' }, { b: 'clavicle*', ax: 'z', a: -0.06, s: 'hit', m: 1 }, { b: 'head', ax: 'x', a: 0.05, s: 'late' }]) }] },
    // the rare one: follow, then turn; it walks away and turns on the drop as the wings rise above its head
    { name: 'Turn', climax: 3.0, hush: 0.8, big: true, hand: 0.045, ramp: { into: 0.3, slow: 0.35, out: 1.4 }, freeze: 1.6, gaze: 0.3, place: [0, -1.4, Math.PI], shots: [
      { dur: 3.0, from: [6, 1.9, 5.2, 1.8, 42], to: [3, 1.7, 4.4, 1.9, 40], ease: 'track' },
      { dur: 3.4, to: [2, 1.6, 4.2, 2.0, 40], ease: 'land' }],
      acts: [{ at: -3.0, r: { ...act('walks away', 2.6, []), clip: { id: 'startwalk', from: 0.3, to: 2.9, anchor: 'end', hold: true, fade: 0.3 } } },
        { at: -0.5, r: { ...act('turns', 9, []), clip: { id: 'walkturn', from: 0, to: 1.0, hold: true, fade: 0.2 } } },
        { at: -0.1, r: act('wings rise', 9, [{ b: '*', ax: 'wing', a: 1, s: 'keep' }, { b: 'head', ax: 'x', a: -0.12, s: 'keep' }]) }] }
  ]
};

/** A calm still version for reduced motion: no camera moves, the light and the pose do the work. */
export const STILL: Script = { name: 'Still', climax: 1.4, hush: 0.5, shots: [{ dur: 4, from: [8, 1.9, 5.6, 2.0, 34], to: [8, 1.9, 5.6, 2.0, 34], ease: 'track' }] };

export const MILESTONES = [7, 30, 100, 365];
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

/** Which cinematic a day gets: the same day always replays the same one. A character with its four
 * celebrations gets one of the first three, never the same as yesterday's, and the fourth on milestones. */
export function pick(character: CharacterId, date: string, wonCount: number, reduce = false): { script: Script; variant: number; milestone: boolean } {
  if (reduce) return { script: STILL, variant: -1, milestone: false };
  const cel = CELEBRATIONS[character];
  if (cel && cel.length >= 4) {
    if (MILESTONES.includes(wonCount)) return { script: cel[3], variant: 3, milestone: true };
    const w = dailyOf(character, date);
    return { script: cel[w], variant: w, milestone: false };
  }
  const set = C[character] ?? C.hero!;
  if (MILESTONES.includes(wonCount)) return { script: set.milestone, variant: 3, milestone: true };
  const v = Math.floor(hash(character + date) * set.daily.length);
  return { script: set.daily[v], variant: v, milestone: false };
}
/** The three daily ones take turns, so no two days in a row get the same one (each character starts elsewhere). */
const dailyOf = (character: CharacterId, date: string) => (Math.round(Date.parse(date + 'T00:00:00Z') / 864e5) + Math.floor(hash(character) * 3)) % 3;
export function scriptOf(character: CharacterId, variant: number): Script {
  const cel = CELEBRATIONS[character];
  if (cel && cel.length >= 4) return variant < 0 ? STILL : cel[Math.min(3, variant)];
  const set = C[character] ?? C.hero!;
  return variant < 0 ? STILL : variant >= set.daily.length ? set.milestone : set.daily[variant];
}
export const variantsOf = (character: CharacterId) => { const cel = CELEBRATIONS[character]; return cel && cel.length >= 4 ? [...cel] : [...(C[character] ?? C.hero!).daily, (C[character] ?? C.hero!).milestone]; };

/* ---------- a script laid out in real seconds ---------- */
/** land: already moving at the start, settling into a stop exactly at the end (the climax). */
const EASE = { camera, release, attack, land: bezier(0.25, 0.4, 0.2, 1), track: (x: number) => x * (0.7 + 0.3 * x) } as const;
export interface Timeline { shots: { start: number; end: number; from: View; to: View; ease: (x: number) => number }[]; climax: number; length: number; script: Script }

/**
 * Lay a script out so its climax lands `landing` seconds from now (on a downbeat), with beat-placed shots
 * on the beats before it (`period` seconds apart). With no music, landing is the script's own climax.
 */
export function layout(script: Script, landing: number | null, period: number | null): Timeline {
  const c = landing ?? script.climax, k = c / script.climax, p = period ?? 0.5;
  const map = (n: number) => (n <= script.climax ? n * k : c + (n - script.climax));
  const starts: number[] = []; let nominal = 0;
  script.shots.forEach((s, i) => {
    let st = i === 0 ? 0 : s.beats != null ? c - s.beats * p : map(nominal);
    if (i > 0) st = Math.max(st, starts[i - 1] + 0.05);
    starts.push(st); nominal += s.dur;
  });
  const total = map(nominal); let prev: View | null = null;
  const shots = script.shots.map((s, i) => {
    const from: View = s.from ?? prev ?? s.to; prev = s.to;
    return { start: starts[i], end: i < starts.length - 1 ? starts[i + 1] : total, from, to: s.to, ease: EASE[s.ease ?? 'land'] };
  });
  return { shots, climax: c, length: total, script };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** The camera view at time t (seconds from the start). */
export function viewAt(tl: Timeline, t: number, out: View): View {
  let s = tl.shots[0];
  for (const x of tl.shots) { if (t >= x.start) s = x; else break; }
  const u = s.ease(Math.max(0, Math.min(1, (t - s.start) / (s.end - s.start))));
  for (let i = 0; i < 5; i++) out[i] = lerp(s.from[i], s.to[i], u);
  return out;
}
