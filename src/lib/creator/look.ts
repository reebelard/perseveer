/**
 * A look: everything the creator sets, as plain data (saved, synced and backed up like any setting).
 * Also the creator's sliders (the ones that matter, in plain words, with ranges clamped so nothing looks broken),
 * the presets (the six identities as starting looks) and a random face.
 */
import { DEFAULT_MACRO, type Shape } from './body';
import type { SkinBase } from './skin';

export interface Look {
  v: 1; id: string; name: string;
  /** 'phoenix': the original phoenix, kept exactly as it was (its own files), instead of a built body */
  preset?: 'phoenix';
  shape: Shape;
  skin: { base: SkinBase; tone: number; under: number };
  iris: string;
  hair: { style: string; colour: string };
  /** 0..1 */
  stubble: number;
  outfit: string;
  /** your face painted from your photos (photo/bake.ts); stays on this device unless you sync, then it's encrypted */
  face?: FacePatch;
}
/** a patch drawn over the skin texture: a webp with alpha, and where it goes in a size x size texture (top left origin) */
export interface FacePatch { tex: string; rect: [number, number, number, number]; size: number }

/* ------------------------------------------------------------------ the creator's sliders */
export interface SliderDef { id: string; label: string; min: number; max: number; macro?: keyof Omit<Shape['macro'], 'race'> }
export interface SliderGroup { id: string; label: string; focus: 'body' | 'face'; sliders: SliderDef[] }
const m = (id: SliderDef['macro'] & string, label: string, min: number, max: number): SliderDef => ({ id, label, min, max, macro: id });
const s = (id: string, label: string, r = 0.8): SliderDef => ({ id, label, min: -r, max: r });
const one = (id: string, label: string, r = 0.8): SliderDef => ({ id, label, min: 0, max: r });
export const GROUPS: SliderGroup[] = [
  { id: 'body', label: 'Body', focus: 'body', sliders: [
    m('gender', 'Feminine to masculine', 0, 1), m('height', 'Height', 0.15, 0.85), m('muscle', 'Muscle', 0, 1), m('weight', 'Weight', 0.1, 0.9),
    m('proportions', 'Proportions', 0.3, 1),
    s('measure-shoulder-dist-decr-incr', 'Shoulders', 0.7), s('torso-vshape-decr-incr', 'V shape', 0.7), s('measure-waist-circ-decr-incr', 'Waist', 0.6),
    s('measure-hips-circ-decr-incr', 'Hips', 0.6), s('measure-upperarm-length-decr-incr', 'Arm length', 0.5), s('upperlegs-height-decr-incr', 'Leg length', 0.5),
    s('neck-scale-horiz-decr-incr', 'Neck thickness', 0.8), s('neck-scale-vert-decr-incr', 'Neck length', 0.6), s('hand-scale-decr-incr', 'Hands', 0.5), s('foot-scale-decr-incr', 'Feet', 0.5)] },
  { id: 'head', label: 'Head', focus: 'face', sliders: [
    one('head-oval', 'Oval'), one('head-round', 'Round'), one('head-square', 'Square'), one('head-rectangular', 'Long'), one('head-triangular', 'Triangle'),
    one('head-invertedtriangular', 'Heart'), one('head-diamond', 'Diamond'),
    s('head-scale-horiz-decr-incr', 'Width'), s('head-scale-vert-decr-incr', 'Height'), s('head-scale-depth-decr-incr', 'Depth'),
    s('forehead-scale-vert-decr-incr', 'Forehead height'), s('forehead-trans-backward-forward', 'Forehead slope'), s('forehead-temple-decr-incr', 'Temples')] },
  { id: 'jaw', label: 'Jaw and chin', focus: 'face', sliders: [
    s('chin-bones-decr-incr', 'Jaw width'), s('chin-jaw-drop-decr-incr', 'Jaw drop'), s('chin-prominent-decr-incr', 'Chin forward'), s('chin-width-decr-incr', 'Chin width'),
    s('chin-height-decr-incr', 'Chin height'), s('chin-prognathism-decr-incr', 'Underbite'), one('chin-cleft-decr-incr', 'Cleft')] },
  { id: 'cheeks', label: 'Cheeks', focus: 'face', sliders: [
    s('cheek-bones-decr-incr', 'Cheekbones'), s('cheek-volume-decr-incr', 'Fullness'), s('cheek-trans-down-up', 'Height'), s('cheek-inner-decr-incr', 'Hollows')] },
  { id: 'eyes', label: 'Eyes', focus: 'face', sliders: [
    s('eye-scale-decr-incr', 'Size', 0.6), s('eye-trans-in-out', 'Spacing', 0.6), s('eye-trans-down-up', 'Height', 0.6), s('eye-corner1-down-up', 'Inner corners'),
    s('eye-corner2-down-up', 'Outer corners'), s('eye-eyefold-down-up', 'Eyelids'), s('eye-epicanthus-in-out', 'Inner fold'), one('eye-bag-decr-incr', 'Bags', 0.7)] },
  { id: 'brows', label: 'Brows', focus: 'face', sliders: [
    s('eyebrows-trans-down-up', 'Height'), s('eyebrows-angle-down-up', 'Angle'), s('eyebrows-trans-backward-forward', 'Ridge')] },
  { id: 'nose', label: 'Nose', focus: 'face', sliders: [
    s('nose-scale-horiz-decr-incr', 'Width'), s('nose-scale-vert-decr-incr', 'Length'), s('nose-scale-depth-decr-incr', 'Depth'), s('nose-hump-decr-incr', 'Bridge hump'),
    s('nose-greek-decr-incr', 'Straight bridge'), s('nose-curve-concave-convex', 'Curve'), s('nose-point-down-up', 'Tip'), s('nose-nostrils-width-decr-incr', 'Nostrils'),
    s('nose-flaring-decr-incr', 'Flare'), s('nose-width1-decr-incr', 'Bridge width'), s('nose-trans-down-up', 'Height', 0.5)] },
  { id: 'mouth', label: 'Mouth', focus: 'face', sliders: [
    s('mouth-scale-horiz-decr-incr', 'Width'), s('mouth-upperlip-volume-decr-incr', 'Upper lip'), s('mouth-lowerlip-volume-decr-incr', 'Lower lip'),
    s('mouth-cupidsbow-decr-incr', 'Cupid’s bow'), s('mouth-angles-down-up', 'Corners'), s('mouth-trans-down-up', 'Height', 0.5), s('mouth-scale-depth-decr-incr', 'Depth', 0.6),
    s('mouth-trans-backward-forward', 'Forward', 0.6)] },
  { id: 'ears', label: 'Ears', focus: 'face', sliders: [
    s('ear-scale-decr-incr', 'Size'), s('ear-flap-decr-incr', 'Stick out'), s('ear-lobe-decr-incr', 'Lobes'), s('ear-shape-pointed-triangle', 'Pointed'), s('ear-trans-down-up', 'Height', 0.6)] }
];
export const ALL_SLIDERS = GROUPS.flatMap((g) => g.sliders);

/* ------------------------------------------------------------------ presets */
const T = (pairs: [string, number][]) => Object.fromEntries(pairs);
const ASH: Look = {
  v: 1, id: 'ash', name: 'Ash',
  shape: { macro: { gender: 1, muscle: 0.9, weight: 0.38, height: 0.55, proportions: 0.85, race: { african: 0.35, asian: 0.45, caucasian: 0.2 } },
    s: T([['head-square', 0.45], ['chin-prominent-decr-incr', 0.35], ['chin-width-decr-incr', 0.3], ['chin-jaw-drop-decr-incr', 0.15], ['cheek-bones-decr-incr', 0.5],
      ['cheek-volume-decr-incr', -0.4], ['eyebrows-trans-down-up', -0.3], ['eyebrows-angle-down-up', -0.25], ['nose-greek-decr-incr', 0.2], ['nose-width1-decr-incr', -0.15],
      ['neck-scale-horiz-decr-incr', 0.4], ['mouth-lowerlip-volume-decr-incr', -0.2]]) },
  skin: { base: 'even', tone: 0.42, under: 0.35 }, iris: 'brown', hair: { style: 'short02', colour: '#241a14' }, stubble: 0.7, outfit: 'traveller'
};
const look = (id: string, name: string, x: Partial<Look> & { macro?: Partial<Shape['macro']>; s?: Record<string, number> }): Look => ({
  ...ASH, ...x, id, name, shape: { macro: { ...DEFAULT_MACRO, ...x.macro }, s: x.s ?? {} }, skin: x.skin ?? ASH.skin, hair: x.hair ?? ASH.hair
});
export const PRESETS: Look[] = [
  ASH,
  look('hero', 'Hero', { macro: { gender: 1, muscle: 0.8, weight: 0.5, height: 0.62, proportions: 0.8 }, s: T([['head-square', 0.5], ['chin-bones-decr-incr', 0.4], ['chin-prominent-decr-incr', 0.3], ['neck-scale-horiz-decr-incr', 0.5], ['measure-shoulder-dist-decr-incr', 0.4]]),
    skin: { base: 'weathered', tone: 0.3, under: 0.3 }, hair: { style: 'short02', colour: '#3a2718' }, stubble: 0.9 }),
  look('warrior', 'Silent warrior', { macro: { gender: 1, muscle: 0.7, weight: 0.32, height: 0.55, proportions: 0.9 }, s: T([['cheek-bones-decr-incr', 0.4], ['cheek-volume-decr-incr', -0.5], ['eyebrows-trans-down-up', -0.4], ['eye-epicanthus-in-out', 0.4]]),
    skin: { base: 'even', tone: 0.35, under: 0.5 }, hair: { style: 'short02', colour: '#0f0d0c' }, stubble: 0.2 }),
  look('machine', 'Machine', { macro: { gender: 1, muscle: 0.95, weight: 0.6, height: 0.66, proportions: 0.7 }, s: T([['head-square', 0.7], ['chin-bones-decr-incr', 0.6], ['neck-scale-horiz-decr-incr', 0.8], ['torso-vshape-decr-incr', 0.5]]),
    skin: { base: 'rugged', tone: 0.2, under: -0.2 }, hair: { style: 'none', colour: '#1a1614' }, stubble: 0.4 }),
  look('underdog', 'Underdog', { macro: { gender: 1, muscle: 0.85, weight: 0.5, height: 0.52, proportions: 0.7, race: { african: 0.55, asian: 0.3, caucasian: 0.15 } }, s: T([['nose-scale-horiz-decr-incr', 0.3], ['mouth-lowerlip-volume-decr-incr', 0.3]]),
    skin: { base: 'deep', tone: 0.78, under: 0.2 }, hair: { style: 'short02', colour: '#0e0b0a' }, stubble: 0.5 }),
  look('monk', 'Monk', { macro: { gender: 1, muscle: 0.45, weight: 0.38, height: 0.5, proportions: 0.85 }, s: T([['head-oval', 0.5], ['cheek-volume-decr-incr', -0.3]]),
    skin: { base: 'fine', tone: 0.55, under: 0.6 }, hair: { style: 'none', colour: '#14110f' }, stubble: 0 }),
  { ...ASH, id: 'phoenix', name: 'Phoenix (original)', preset: 'phoenix' }
];
export const DEFAULT_LOOK = ASH;

/** A new random face (and a body near the current one): every face slider somewhere sensible, never at an extreme. */
export function randomFace(from: Look, rnd = Math.random): Look {
  const s: Record<string, number> = {};
  for (const g of GROUPS) if (g.focus === 'face') for (const d of g.sliders) {
    if (g.id === 'head' && d.min === 0) continue;
    const x = (rnd() * 2 - 1) * 0.55 * (rnd() < 0.6 ? 1 : 0.4); s[d.id] = Math.max(d.min, Math.min(d.max, x));
  }
  const shapes = ['head-oval', 'head-round', 'head-square', 'head-rectangular', 'head-triangular', 'head-invertedtriangular', 'head-diamond'];
  s[shapes[Math.floor(rnd() * shapes.length)]] = 0.25 + rnd() * 0.4;
  for (const d of GROUPS[0].sliders) if (!d.macro && from.shape.s[d.id] != null) s[d.id] = from.shape.s[d.id];
  return { ...from, preset: undefined, shape: { macro: from.shape.macro, s } };
}
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
