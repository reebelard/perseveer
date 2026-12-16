/**
 * The won-day moment's sound, made live with Web Audio (no files): a riser while he gathers and charges, a heavy
 * impact on the release, then a beat that carries the aura and fades. Timed to the hero: the release lands exactly
 * P_FIRE seconds after start(). In the app the impact will land on your song's downbeat and the beat will be your
 * song's; this kit plays on top.
 */
import { P_FIRE } from './hero';
import { BEAT } from './heroview';

export class CelebrationSound {
  ctx: AudioContext; out: GainNode; private verb: ConvolverNode;
  constructor() {
    this.ctx = new AudioContext(); this.out = this.ctx.createGain(); this.out.gain.value = 0.9;
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; this.out.connect(comp).connect(this.ctx.destination);
    this.verb = this.ctx.createConvolver(); this.verb.buffer = this.impulse(2.6); const vg = this.ctx.createGain(); vg.gain.value = 0.32; this.verb.connect(vg).connect(this.out);
  }
  /** a room for the impact: decaying noise */
  private impulse(sec: number) { const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); } return b; }
  private noise(sec: number) { const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; }
  private env(g: GainNode, t: number, peak: number, att: number, dec: number) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec); }

  /** play the whole moment, starting now (call from a tap so the phone allows sound) */
  start() {
    const c = this.ctx; if (c.state === 'suspended') void c.resume(); const t0 = c.currentTime + 0.02, tf = t0 + P_FIRE;
    // the riser: filtered noise sweeping up, a low tone climbing, a heartbeat that quickens
    const n = this.noise(P_FIRE + 0.1), bp = c.createBiquadFilter(), ng = c.createGain(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(260, t0); bp.frequency.exponentialRampToValueAtTime(5200, tf);
    ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(0.32, tf - 0.04); ng.gain.exponentialRampToValueAtTime(0.0001, tf + 0.05); n.connect(bp).connect(ng).connect(this.out); n.start(t0); n.stop(tf + 0.1);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(55, t0); o.frequency.exponentialRampToValueAtTime(110, tf);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(200, t0); lp.frequency.exponentialRampToValueAtTime(1400, tf);
    og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.16, tf - 0.05); og.gain.exponentialRampToValueAtTime(0.0001, tf + 0.03); o.connect(lp).connect(og).connect(this.out); o.start(t0); o.stop(tf + 0.1);
    for (const at of [0, 0.6, 0.95, 1.18, 1.33, 1.43]) this.kick(t0 + at, 0.35);
    // the impact: a sub drop, a crack of noise, the room
    const sub = c.createOscillator(), sg = c.createGain(); sub.frequency.setValueAtTime(90, tf); sub.frequency.exponentialRampToValueAtTime(32, tf + 0.9); this.env(sg, tf, 1, 0.006, 1.6); sub.connect(sg); sg.connect(this.out); sg.connect(this.verb); sub.start(tf); sub.stop(tf + 1.8);
    const cr = this.noise(0.5), hp = c.createBiquadFilter(), cg = c.createGain(); hp.type = 'highpass'; hp.frequency.value = 900; this.env(cg, tf, 0.6, 0.002, 0.35); cr.connect(hp).connect(cg); cg.connect(this.out); cg.connect(this.verb); cr.start(tf);
    // the beat: kick on every beat, a bass note on 1 and 3, hats off the beat, fading over eight beats
    for (let i = 1; i <= 8; i++) { const t = tf + i * BEAT, k = 1 - i / 10; this.kick(t, 0.75 * k); this.hat(t + BEAT / 2, 0.16 * k); if (i % 2 === 1) this.bass(t, 0.3 * k); }
  }
  private kick(t: number, v: number) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); this.env(g, t, v, 0.003, 0.32); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.4); }
  private hat(t: number, v: number) { const c = this.ctx, n = this.noise(0.08), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = 7000; this.env(g, t, v, 0.002, 0.05); n.connect(f).connect(g).connect(this.out); n.start(t); }
  private bass(t: number, v: number) { const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 55; f.type = 'lowpass'; f.frequency.value = 320; this.env(g, t, v, 0.01, 0.42); o.connect(f).connect(g).connect(this.out); o.start(t); o.stop(t + 0.5); }
}
