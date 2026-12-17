/**
 * The world's two looks for Phase 5: dusk (the sun low behind the city) and night (moonlight from high on the left,
 * the city's windows doing most of the lighting). The clock picks one; a change crossfades (see scene.ts).
 */
import type { V } from './paint';

export type Mood = 'dusk' | 'night' | 'golden' | 'blue' | 'overcast' | 'dawn';
export interface Palette {
  mood: Mood;
  sky: [number, string][];            // gradient stops over the top 600 units
  sun: boolean; light: V;             // where the light comes from (frame units): rims face it, the floor is lit from it
  stars: number; moonGlow: number; clouds: [string, string];   // cloud core and lit edge
  far: string; midFar: string; mid: string; near: string; ledge: string; plant: string; landmark: string;
  haze: { far: string; midFar: string; mid: string; near: string; landmark: string };
  hz: [string, number][];             // the three haze bands between layers
  rim: { midFar: string; mid: string; near: string; ledge: string; plant: string; landmark: string; hero: string; wrap: string };
  rimA: number;                       // overall rim strength
  win: number;                        // how many windows are lit, relative to dusk
  floor: { tint: string; a: number } | null;   // the warm wedge on the roof floor (dusk only)
  grade: [string, string, string]; vignette: number;
}

export const DUSK: Palette = {
  mood: 'dusk',
  sky: [[0, '#13152e'], [0.3, '#272552'], [0.55, '#4a3468'], [0.72, '#8a4a6a'], [0.84, '#d46a4e'], [0.93, '#f39a55'], [1, '#ffc472']],
  sun: true, light: [176, 560], stars: 90, moonGlow: 0.16, clouds: ['rgba(26,22,52,0.32)', 'rgba(210,110,140,0.2)'],
  far: '#b87670', midFar: '#7a4552', mid: '#3d2331', near: '#22131b', ledge: '#140c11', plant: '#0a0608', landmark: '#8c5a66',
  haze: { far: '#f1b58c', midFar: '#d98a6e', mid: '#b8665a', near: '#7a3f44', landmark: '#e9a27e' },
  hz: [['#f2a978', 0.32], ['#d98266', 0.3], ['#b05e58', 0.22]],
  rim: { midFar: '#ffc78f', mid: '#ffb878', near: '#ffb070', ledge: '#ffb070', plant: '#ff9e60', landmark: '#ffd09a', hero: '#ffd3a0', wrap: '#ff9a62' },
  rimA: 1, win: 1, floor: { tint: '255,160,100', a: 0.34 },
  grade: ['rgba(60,70,140,0.35)', 'rgba(255,150,90,0.18)', 'rgba(40,20,30,0.3)'], vignette: 0.55
};

export const NIGHT: Palette = {
  mood: 'night',
  sky: [[0, '#05060f'], [0.35, '#0c0f26'], [0.6, '#171836'], [0.8, '#251f40'], [0.92, '#3a2a48'], [1, '#4d3450']],
  sun: false, light: [72, 168], stars: 220, moonGlow: 0.3, clouds: ['rgba(8,8,20,0.45)', 'rgba(150,160,220,0.12)'],
  far: '#3a2c44', midFar: '#2a2034', mid: '#1b1324', near: '#130d18', ledge: '#0c080e', plant: '#060407', landmark: '#33283f',
  haze: { far: '#5b4a6e', midFar: '#463a5c', mid: '#382c4a', near: '#2a2038', landmark: '#4b3d60' },
  hz: [['#5a4470', 0.3], ['#43355c', 0.26], ['#32284a', 0.2]],
  rim: { midFar: '#8f9ad0', mid: '#8a94c8', near: '#9aa4d6', ledge: '#a6aedc', plant: '#7f88bc', landmark: '#a9b2e0', hero: '#c3c9ee', wrap: '#7d86c4' },
  rimA: 0.55, win: 2.6, floor: null,
  grade: ['rgba(30,40,110,0.4)', 'rgba(90,80,160,0.12)', 'rgba(10,8,20,0.4)'], vignette: 0.65
};

/** Golden: the afternoon. The sun higher and whiter, the city lit warm, fewer windows. */
export const GOLDEN: Palette = { ...DUSK, mood: 'golden',
  sky: [[0, '#1f3a6e'], [0.35, '#3d5f96'], [0.6, '#7d8fb0'], [0.78, '#d9a77e'], [0.9, '#f6c88a'], [1, '#ffe2a8']],
  light: [176, 470], stars: 0, moonGlow: 0, clouds: ['rgba(60,70,120,0.22)', 'rgba(255,214,170,0.28)'],
  far: '#c4927a', midFar: '#8d5a58', mid: '#4a2c35', haze: { far: '#f6cfa0', midFar: '#e3a982', mid: '#c48268', near: '#86504a', landmark: '#f0bb8e' },
  hz: [['#f6c894', 0.3], ['#e2a07a', 0.26], ['#c07a64', 0.18]], win: 0.35, floor: { tint: '255,190,120', a: 0.3 },
  grade: ['rgba(80,110,170,0.22)', 'rgba(255,190,110,0.16)', 'rgba(40,24,30,0.24)'], vignette: 0.45 };
/** Blue hour: the sun just gone, everything cool, the first windows coming on. */
export const BLUE: Palette = { ...NIGHT, mood: 'blue',
  sky: [[0, '#0b1230'], [0.4, '#1b2858'], [0.7, '#34467e'], [0.88, '#5d6a9e'], [1, '#9a86a8']],
  stars: 60, moonGlow: 0.14, far: '#4c4a6e', midFar: '#363556', mid: '#221f38', haze: { far: '#7a7fae', midFar: '#5e6290', mid: '#474a74', near: '#2f2f52', landmark: '#6c70a0' },
  hz: [['#7076a6', 0.3], ['#545a8a', 0.24], ['#3c3f6a', 0.18]], rimA: 0.6, win: 1.8,
  grade: ['rgba(40,60,140,0.36)', 'rgba(120,110,190,0.12)', 'rgba(12,12,30,0.34)'], vignette: 0.6 };
/** Overcast: rain or fog days. Flat grey light, soft rims, the city's windows on early. */
export const OVERCAST: Palette = { ...DUSK, mood: 'overcast', sun: false, light: [196, 300],
  sky: [[0, '#2a2e3a'], [0.4, '#40444f'], [0.7, '#5d5f68'], [0.9, '#7c7a7e'], [1, '#918b8a']],
  stars: 0, moonGlow: 0, clouds: ['rgba(40,42,52,0.5)', 'rgba(170,170,180,0.16)'],
  far: '#6a6870', midFar: '#4d4a54', mid: '#302c36', near: '#1d1920', haze: { far: '#9a989e', midFar: '#7e7b84', mid: '#625e68', near: '#3e3a44', landmark: '#8e8b94' },
  hz: [['#9c9aa2', 0.34], ['#7f7c86', 0.28], ['#5e5a66', 0.2]],
  rim: { midFar: '#c8c4c8', mid: '#bcb8c0', near: '#b4b0b8', ledge: '#b8b4bc', plant: '#9a96a0', landmark: '#d0ccd2', hero: '#d8d4dc', wrap: '#a8a4b0' },
  rimA: 0.42, win: 1.5, floor: null, grade: ['rgba(60,66,80,0.3)', 'rgba(160,160,170,0.08)', 'rgba(20,18,24,0.34)'], vignette: 0.6 };
/** Dawn: earned, never by chance (yesterday was won). Cool pink low light from the other side of the city. */
export const DAWN: Palette = { ...DUSK, mood: 'dawn', light: [300, 590],
  sky: [[0, '#1a2346'], [0.35, '#34406e'], [0.6, '#7a6c96'], [0.8, '#d99aa4'], [0.92, '#f6c4a6'], [1, '#ffe6c4']],
  stars: 30, moonGlow: 0.08, far: '#a88a94', midFar: '#6c5468', mid: '#382a3e', haze: { far: '#e8c4c0', midFar: '#c89aa6', mid: '#9a7088', near: '#5e4458', landmark: '#e2b8b8' },
  hz: [['#efc2b8', 0.3], ['#cf9ca6', 0.26], ['#9c6e86', 0.18]],
  rim: { midFar: '#ffd6c4', mid: '#ffcab8', near: '#ffc2b0', ledge: '#ffc4b4', plant: '#f4a8a0', landmark: '#ffe0cc', hero: '#ffe2d0', wrap: '#f8a8a0' },
  win: 0.6, floor: { tint: '255,190,180', a: 0.26 }, grade: ['rgba(70,80,150,0.3)', 'rgba(255,170,170,0.14)', 'rgba(30,20,34,0.3)'], vignette: 0.5 };

/**
 * The sky by the real clock: night until 5:00, then blue hour (or dawn, if yesterday was won) until 6:30, golden until
 * 16:30, dusk until 18:45, blue hour until 19:45, then night. Rain and fog make the day overcast (never the night).
 */
export function skyAt(d = new Date(), o: { dawn?: boolean; overcast?: boolean } = {}): Mood {
  const m = d.getHours() * 60 + d.getMinutes();
  const base: Mood = m < 300 || m >= 1185 ? 'night' : m < 390 ? (o.dawn ? 'dawn' : 'blue') : m < 990 ? 'golden' : m < 1125 ? 'dusk' : 'blue';
  return o.overcast && base !== 'night' && base !== 'blue' ? 'overcast' : base;
}
const PALETTES: Record<Mood, Palette> = { dusk: DUSK, night: NIGHT, golden: GOLDEN, blue: BLUE, overcast: OVERCAST, dawn: DAWN };
/** Night from 19:30 to 05:00, dusk the rest of the time (Phase 6 brings dawn and day). */
export function moodAt(d = new Date()): Mood { const m = d.getHours() * 60 + d.getMinutes(); return m >= 19 * 60 + 30 || m < 5 * 60 ? 'night' : 'dusk'; }
export const paletteOf = (m: Mood) => PALETTES[m];
