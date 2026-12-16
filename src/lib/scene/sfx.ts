/**
 * The won-day moment's sound, made live with Web Audio (no files). As time slows: a downward whoosh (a tape slowing),
 * a heartbeat, then a swell pulled into the snap; on the snap a deep hit, a crack and the room. With no song playing,
 * a short beat carries on after it. The snap lands `snap` seconds after moment() (the same number the hero was given).
 */
import { M_SLOW, M_IN } from './hero';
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

  /** play the moment, starting now (call from a tap so the phone allows sound); kit: a beat after the snap when no song plays */
  moment(snap: number, kit = true) {
    const c = this.ctx; if (c.state === 'suspended') void c.resume(); const t0 = c.currentTime + 0.02, tf = t0 + snap, ts = t0 + Math.max(0.4, snap - M_SLOW);
    // the slow-down: noise falling through a closing filter, like a tape losing speed
    const w = this.noise(M_IN + 0.5), lp = c.createBiquadFilter(), wg = c.createGain(); lp.type = 'lowpass'; lp.Q.value = 2.2; lp.frequency.setValueAtTime(3200, ts); lp.frequency.exponentialRampToValueAtTime(220, ts + M_IN + 0.4);
    wg.gain.setValueAtTime(0.0001, ts); wg.gain.exponentialRampToValueAtTime(0.22, ts + 0.12); wg.gain.exponentialRampToValueAtTime(0.0001, ts + M_IN + 0.45); w.connect(lp).connect(wg).connect(this.out); w.start(ts); w.stop(ts + M_IN + 0.5);
    // a heartbeat in the slow part
    for (const at of [tf - 1.02, tf - 0.84, tf - 0.5, tf - 0.33]) if (at > ts + 0.2) this.kick(at, 0.3, 70);
    // the swell: a reversed breath pulled into the beat, cut dead on it
    const sw = this.noise(0.9), bp = c.createBiquadFilter(), sg0 = c.createGain(); bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.setValueAtTime(500, tf - 0.85); bp.frequency.exponentialRampToValueAtTime(6000, tf);
    sg0.gain.setValueAtTime(0.0001, tf - 0.85); sg0.gain.exponentialRampToValueAtTime(0.3, tf - 0.012); sg0.gain.setValueAtTime(0.0001, tf); sw.connect(bp).connect(sg0).connect(this.out); sw.start(tf - 0.85); sw.stop(tf + 0.02);
    // the snap: a sub drop, a crack of noise, the room
    const sub = c.createOscillator(), sg = c.createGain(); sub.frequency.setValueAtTime(80, tf); sub.frequency.exponentialRampToValueAtTime(30, tf + 0.8); this.env(sg, tf, 0.85, 0.006, 1.3); sub.connect(sg); sg.connect(this.out); sg.connect(this.verb); sub.start(tf); sub.stop(tf + 1.5);
    const cr = this.noise(0.4), hp = c.createBiquadFilter(), cg = c.createGain(); hp.type = 'highpass'; hp.frequency.value = 1200; this.env(cg, tf, 0.42, 0.002, 0.25); cr.connect(hp).connect(cg); cg.connect(this.out); cg.connect(this.verb); cr.start(tf);
    if (kit) for (let i = 1; i <= 8; i++) { const t = tf + i * BEAT, k = 1 - i / 10; this.kick(t, 0.7 * k); this.hat(t + BEAT / 2, 0.15 * k); if (i % 2 === 1) this.bass(t, 0.28 * k); }
  }
  private kick(t: number, v: number, f = 140) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); this.env(g, t, v, 0.003, 0.32); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.4); }
  private hat(t: number, v: number) { const c = this.ctx, n = this.noise(0.08), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = 7000; this.env(g, t, v, 0.002, 0.05); n.connect(f).connect(g).connect(this.out); n.start(t); }
  private bass(t: number, v: number) { const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 55; f.type = 'lowpass'; f.frequency.value = 320; this.env(g, t, v, 0.01, 0.42); o.connect(f).connect(g).connect(this.out); o.start(t); o.stop(t + 0.5); }
}
