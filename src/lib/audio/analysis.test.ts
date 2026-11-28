import { describe, it, expect } from 'vitest';
import { analyseSamples } from './analysisCore';

/** A synthetic loop: kick on every beat, snare on 2 and 4, hats on eighths. */
function loop(bpm: number, secs: number, sr = 22050, quietIntro = 0) {
  const x = new Float32Array(sr * secs), beat = (60 / bpm) * sr;
  for (let i = 0; i < x.length; i++) {
    const b = i % beat, t = b / sr, k = Math.floor(i / beat), loud = i / sr < quietIntro ? 0.25 : 1;
    let v = Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-t * 30)) * t) * Math.exp(-t * 9) * 0.8;
    if (k % 2 === 1) v += (Math.sin(i * 12.9898) * 43758.5453 % 1) * Math.exp(-t * 18) * 0.3;
    v += (Math.sin(i * 78.233) * 12345.678 % 1) * Math.exp(-((i % (beat / 2)) / sr) * 60) * 0.1;
    x[i] = v * loud;
  }
  return x;
}

describe('song analysis', () => {
  it('finds the tempo of a 120 BPM loop', () => { expect(Math.abs(analyseSamples(loop(120, 30), 22050).bpm - 120)).toBeLessThan(2); });
  it('finds the tempo of a 96 BPM loop', () => { expect(Math.abs(analyseSamples(loop(96, 30), 22050).bpm - 96)).toBeLessThan(2); });
  it('puts beats on the kicks', () => {
    const a = analyseSamples(loop(120, 20), 22050);
    const off = a.beats.slice(2, 20).map((b) => Math.min(b % 0.5, 0.5 - (b % 0.5)));
    expect(Math.max(...off)).toBeLessThan(0.05);
  });
  it('marks a quiet intro and a lift', () => {
    const a = analyseSamples(loop(120, 60, 22050, 20), 22050);
    expect(a.sections.length).toBeGreaterThan(1);
    expect(a.sections[0].kind).toBe('intro');
  });
});
