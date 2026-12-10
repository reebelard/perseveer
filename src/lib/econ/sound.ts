/**
 * Each tier sounds better than the one below (synthesised, original): a soft tick, bell notes, a chord with shimmer,
 * a rising arpeggio, a sub drop and a warm chord, a deep hit and a dark chord, an impact and a bright major chord, and
 * for AURA: silence, two heartbeats, a swell, then a high bell cluster. Quiet under your music.
 */
import { sounds } from '../audio/sounds.svelte';
let ac: AudioContext | null = null;
function ctx() { ac ??= new AudioContext({ latencyHint: 'interactive' }); if (ac.state === 'suspended') void ac.resume(); return ac; }
function tone(c: AudioContext, out: AudioNode, f: number, at: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, glide?: number) {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (glide) o.frequency.exponentialRampToValueAtTime(glide, at + dur);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, at + dur); o.connect(g).connect(out); o.start(at); o.stop(at + dur + 0.05);
}
function noise(c: AudioContext, out: AudioNode, at: number, dur: number, vol: number, hp = 2000) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol; s.connect(f).connect(g).connect(out); s.start(at);
}
const N = (semi: number) => 440 * 2 ** (semi / 12);
export function tierSound(tier: number) {
  if (sounds.muted) return;
  try {
    const c = ctx(), out = c.createGain(); out.gain.value = 0.55; out.connect(c.destination); const t = c.currentTime + 0.02;
    if (tier <= 0) { tone(c, out, 1800, t, 0.05, 'triangle', 0.12); return; }
    if (tier === 1) { tone(c, out, N(7), t, 0.6, 'sine', 0.15); tone(c, out, N(12), t + 0.09, 0.7, 'sine', 0.13); return; }
    if (tier === 2) { [0, 4, 7].forEach((s, i) => tone(c, out, N(s + 3), t + i * 0.01, 1.1, 'sine', 0.1)); noise(c, out, t, 0.5, 0.04, 6000); return; }
    if (tier === 3) { [0, 4, 7, 12].forEach((s, i) => tone(c, out, N(s + 2), t + i * 0.09, 0.9, 'triangle', 0.09)); noise(c, out, t + 0.3, 0.6, 0.035, 7000); return; }
    if (tier === 4) { tone(c, out, 110, t, 0.9, 'sine', 0.35, 45); [0, 4, 7, 11].forEach((s) => tone(c, out, N(s - 2), t + 0.12, 1.6, 'triangle', 0.07)); noise(c, out, t + 0.15, 1, 0.03, 8000); return; }
    if (tier === 5) { noise(c, out, t, 0.25, 0.2, 80); tone(c, out, 70, t, 1.2, 'sine', 0.4, 40); [0, 3, 7].forEach((s) => { tone(c, out, N(s - 14), t + 0.1, 2, 'sawtooth', 0.025); tone(c, out, N(s - 14) * 1.006, t + 0.1, 2, 'sawtooth', 0.025); }); return; }
    if (tier === 6) { noise(c, out, t, 0.3, 0.25, 60); tone(c, out, 90, t, 1.4, 'sine', 0.45, 30); [0, 4, 7, 12, 16].forEach((s, i) => tone(c, out, N(s), t + 0.18 + i * 0.02, 2.2, 'triangle', 0.07)); noise(c, out, t + 0.2, 1.4, 0.04, 9000); return; }
    // AURA: silence, two heartbeats, a swell, then a high bell cluster
    [0.35, 0.62, 1.35, 1.62].forEach((d, i) => tone(c, out, i % 2 ? 48 : 55, t + d, 0.25, 'sine', 0.5, 35));
    const sw = c.createOscillator(), g = c.createGain(); sw.type = 'sawtooth'; sw.frequency.setValueAtTime(110, t + 1.9); sw.frequency.exponentialRampToValueAtTime(440, t + 3.1); g.gain.setValueAtTime(0, t + 1.9); g.gain.linearRampToValueAtTime(0.06, t + 3.0); g.gain.linearRampToValueAtTime(0, t + 3.15);
    const lp = c.createBiquadFilter(); lp.frequency.value = 1800; sw.connect(lp).connect(g).connect(out); sw.start(t + 1.9); sw.stop(t + 3.2);
    [12, 16, 19, 24, 28].forEach((s, i) => tone(c, out, N(s), t + 3.15 + i * 0.03, 2.6, 'sine', 0.06));
  } catch { /* no sound is better than an error */ }
}
