/**
 * The world's two looks for Phase 5: dusk (the sun low behind the city) and night (moonlight from high on the left,
 * the city's windows doing most of the lighting). The clock picks one; a change crossfades (see scene.ts).
 */
import type { V } from './paint';

export type Mood = 'dusk' | 'night';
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

/** Night from 19:30 to 05:00, dusk the rest of the time (Phase 6 brings dawn and day). */
export function moodAt(d = new Date()): Mood { const m = d.getHours() * 60 + d.getMinutes(); return m >= 19 * 60 + 30 || m < 5 * 60 ? 'night' : 'dusk'; }
export const paletteOf = (m: Mood) => (m === 'night' ? NIGHT : DUSK);
