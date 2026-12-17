/**
 * Render and comfort preferences (moved out of the old three.js render module in package 8, 17 Dec 2026, so nothing
 * here pulls in three.js). Reduced motion, shake, the quality preset and frame stats are read by the 2D scene and the UI.
 */
export const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;

export type Preset = 'ultra' | 'high' | 'balanced' | 'battery';
/** What each quality preset allows. The governor then moves resolution within it to hold the frame rate. */
export const PRESETS: Record<Preset, { dpr: number; msaa: number; shadow: number; particles: number; fps: number; label: string }> = {
  ultra: { dpr: 2, msaa: 4, shadow: 2048, particles: 1, fps: 0, label: 'Ultra' },
  high: { dpr: 1.5, msaa: 4, shadow: 1024, particles: 1, fps: 0, label: 'High' },
  balanced: { dpr: 1.25, msaa: 2, shadow: 1024, particles: 0.7, fps: 0, label: 'Balanced' },
  battery: { dpr: 1, msaa: 0, shadow: 512, particles: 0.5, fps: 30, label: 'Battery' }
};
/** The device's own pick: a phone starts balanced, a laptop high (ultra on dense, large screens). */
export function autoPreset(): Preset {
  if (isPhone()) return 'balanced';
  return devicePixelRatio >= 1.5 && screen.width * devicePixelRatio >= 2500 ? 'ultra' : 'high';
}
/** Settings shared by every scene; the app sets them from the user's settings. */
export type Pixels = 'fine' | 'classic';
/** The 3D's vertical resolution for each pixel setting. */
export const LINES: Record<Pixels, number> = { fine: 720, classic: 480 };
export const renderPrefs = { motionBlur: !isPhone(), reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, preset: autoPreset() as Preset, shake: 0.35, hand: 0.5, pixels: 'fine' as Pixels };

/* the closing touch of the look: colours quantised to 64 levels per channel through a 4x4 ordered dither, in screen space */
export const frameStats = {
  times: [] as number[], last: 0, lines: 0,
  push(now: number) { if (this.last) { this.times.push(now - this.last); if (this.times.length > 120) this.times.shift(); } this.last = now; },
  read() { const t = [...this.times].sort((a, b) => a - b); if (!t.length) return null; const avg = this.times.reduce((a, b) => a + b, 0) / this.times.length; return { fps: 1000 / avg, avg, p95: t[Math.floor(t.length * 0.95)], worst: t[t.length - 1] }; }
};

