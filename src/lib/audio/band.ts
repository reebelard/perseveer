/**
 * Band mode and the music library player. The user's own songs (local files, never uploaded) play behind
 * a "wall": each must opens it further and the low / mid / high bands come up; all musts done = the drop.
 * Extras add air on top. Speed is the user's choice; pitch is preserved.
 *
 * Two decks, so nothing ever cuts: switching songs crossfades, a looping song crossfades into its own
 * start, opening fades in, pausing and closing fade out. Equal-power curves keep loudness steady.
 *
 * The analyser feeds the world: bass, mids, highs, a beat detector and overall level, delayed by the
 * device's output latency so the light moves when you hear the sound, not before.
 */
import type { Analysis, Mood } from '../db';
/**
 * One frame of the music as heard now. bass/mid/high/level are 0..1 (auto-gained). kick/snare/hat are hit
 * strengths (0 most frames). beat comes from the song's saved beat grid when it has one (exact), else from
 * live detection. section and mood come from the saved analysis; drop is 1 on the frame a drop starts.
 */
export interface AudioFrame { bass: number; mid: number; high: number; beat: number; level: number;
  kick?: number; snare?: number; hat?: number; bright?: number; downbeat?: number; drop?: number;
  section?: string; sectionEnergy?: number; mood?: Mood | null; bpm?: number }
export const SILENT_FRAME: AudioFrame = { bass: 0, mid: 0, high: 0, beat: 0, level: 0 };
export interface Fades { cross: number; loop: number; open: number; close: number }
/** Recommended: long enough to feel like a DJ blend, short enough that a skip responds. Seconds. */
export const DEFAULT_FADES: Fades = { cross: 2.5, loop: 3, open: 2, close: 0.8 };

interface Deck { el: HTMLAudioElement; src: MediaElementAudioSourceNode | null; gain: GainNode | null; id: number | null; leaving: boolean }
const LOUD = 0.9;

function curve(n: number, rising: boolean) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / (n - 1); c[i] = rising ? Math.sin(t * Math.PI / 2) : Math.cos(t * Math.PI / 2); }
  return c;
}

export class Band {
  private ctx: AudioContext | null = null;
  private decks: Deck[] = [0, 1].map(() => {
    const el = new Audio(); el.preload = 'auto'; (el as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = true;
    return { el, src: null, gain: null, id: null, leaving: false };
  });
  private on = 0; // active deck
  private wall!: BiquadFilterNode;
  private air!: BiquadFilterNode;
  private boom!: BiquadFilterNode; private hush!: BiquadFilterNode; private tapeAt: { pos: number; t: number } | null = null;
  private gLow!: GainNode; private gMid!: GainNode; private gHigh!: GainNode;
  private master!: GainNode;
  private analyser!: AnalyserNode;
  private spec = new Uint8Array(512);
  private rate = 1; private muted = false; private paused = true; private switching = false;
  private watch = 0;
  fades: Fades = { ...DEFAULT_FADES };
  blocked = false;
  /** Asked near the end of a track for what plays next (the same song to loop). */
  next: (() => Promise<{ id: number; blob: Blob } | null>) | null = null;
  onchange: ((id: number | null) => void) | null = null;

  get current() { return this.decks[this.on].id; }
  get playing() { return !this.paused && !this.blocked; }

  private graph() {
    if (this.ctx) return;
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const filter = (type: BiquadFilterType, f: number, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const input = ctx.createGain();
    for (const d of this.decks) { d.src = ctx.createMediaElementSource(d.el); d.gain = ctx.createGain(); d.gain.gain.value = 0; d.src.connect(d.gain).connect(input); }
    // three-band crossover
    const lowF = filter('lowpass', 250), midHP = filter('highpass', 250), midLP = filter('lowpass', 2600), highF = filter('highpass', 2600);
    this.gLow = ctx.createGain(); this.gMid = ctx.createGain(); this.gHigh = ctx.createGain();
    input.connect(lowF).connect(this.gLow);
    input.connect(midHP).connect(midLP).connect(this.gMid);
    input.connect(highF).connect(this.gHigh);
    const sum = ctx.createGain();
    [this.gLow, this.gMid, this.gHigh].forEach((g) => g.connect(sum));
    this.wall = filter('lowpass', 360, 0.8);
    this.air = filter('highshelf', 6000); this.air.gain.value = 0;
    this.boom = filter('lowshelf', 140); this.boom.gain.value = 0; this.hush = filter('lowpass', 20000, 0.5);
    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 1024; this.analyser.smoothingTimeConstant = 0.55;
    sum.connect(this.wall).connect(this.boom).connect(this.hush).connect(this.air).connect(this.master).connect(ctx.destination);
    this.master.connect(this.analyser);
    this.setProgress(0, 0, false, true);
    this.watch = window.setInterval(() => this.tick(), 100);
    for (const d of this.decks) d.el.addEventListener('ended', () => { if (this.decks[this.on] === d) void this.advance(0); });
  }

  private urls = new Map<number, string>();
  private urlFor(id: number, blob: Blob) { let u = this.urls.get(id); if (!u) { u = URL.createObjectURL(blob); this.urls.set(id, u); } return u; }
  private prune() { for (const [id, u] of this.urls) if (!this.decks.some((d) => d.id === id)) { URL.revokeObjectURL(u); this.urls.delete(id); } }

  private ramp(p: AudioParam, to: number, secs: number) {
    const t = this.ctx!.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t);
    if (secs <= 0.02) p.setValueAtTime(to, t); else p.linearRampToValueAtTime(to, t + secs);
  }
  private masterTo(secs: number) { this.ramp(this.master.gain, this.muted || this.paused || this.blocked ? 0 : LOUD, secs); }

  /** Put a song on the active deck without crossfading (first load). */
  async load(id: number, blob: Blob) {
    this.graph();
    const d = this.decks[this.on];
    d.el.src = this.urlFor(id, blob); d.el.playbackRate = this.rate; d.id = id; this.prune();
    d.gain!.gain.value = 1;
    this.onchange?.(id);
  }

  async canAutoplay() {
    this.graph();
    try { await Promise.race([this.ctx!.resume(), new Promise((r) => setTimeout(r, 300))]); } catch { /* blocked */ }
    return this.ctx!.state === 'running';
  }
  /** Start (or resume) playing with the opening fade. In a browser this may need one tap first. */
  async play(fade = this.fades.open): Promise<boolean> {
    if (!this.ctx) return false;
    const d = this.decks[this.on]; if (!d.el.src) return false;
    try {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      await d.el.play();
      this.blocked = this.ctx.state !== 'running'; this.paused = false;
      this.masterTo(fade);
      return !this.blocked;
    } catch {
      this.blocked = true;
      return false;
    }
  }
  /** Fade out, then pause. */
  async pause(fade = this.fades.close) {
    if (!this.ctx || this.paused) return;
    this.paused = true; this.masterTo(fade);
    await new Promise((r) => setTimeout(r, fade * 1000 + 30));
    if (this.paused) this.decks.forEach((d) => d.el.pause());
  }

  /** Crossfade to another song. Same id = restart it from the top with a crossfade (the loop). */
  async switchTo(id: number, blob: Blob, fade = this.fades.cross) {
    if (!this.ctx) { await this.load(id, blob); return; }
    if (this.switching) return; this.switching = true;
    try {
      const from = this.decks[this.on], to = this.decks[1 - this.on];
      to.el.src = this.urlFor(id, blob); to.id = id; to.el.currentTime = 0; to.el.playbackRate = this.rate;
      const len = Math.max(0.05, fade);
      const n = Math.max(2, Math.round(len * 60)), t = this.ctx.currentTime + 0.03;
      to.gain!.gain.cancelScheduledValues(0); to.gain!.gain.value = 0;
      if (!this.paused) { try { await to.el.play(); } catch { /* resumes on the next tap */ } }
      to.gain!.gain.setValueCurveAtTime(curve(n, true), t, len);
      from.gain!.gain.cancelScheduledValues(0); from.gain!.gain.setValueCurveAtTime(curve(n, false), t, len);
      this.on = 1 - this.on; this.onchange?.(id);
      setTimeout(() => { if (this.decks[1 - this.on] === from) { from.el.pause(); from.id = null; this.prune(); } }, len * 1000 + 120);
    } finally { this.switching = false; }
  }

  /** Near the end of the track, blend into whatever comes next. */
  private async advance(fade: number) {
    if (!this.next) return;
    const n = await this.next(); if (!n) return;
    await this.switchTo(n.id, n.blob, fade);
  }
  private tick() {
    if (this.paused || this.switching) return;
    const d = this.decks[this.on], el = d.el;
    if (!el.duration || !isFinite(el.duration) || el.paused) return;
    const fade = Math.min(this.fades.loop, el.duration / 3);
    const left = (el.duration - el.currentTime) / this.rate;
    if (fade > 0.05 && left <= fade && !d.leaving) {
      d.leaving = true;
      void this.advance(Math.max(0.05, left)).finally(() => (d.leaving = false));
    }
  }

  setSpeed(rate: number) { this.rate = rate; this.decks.forEach((d) => (d.el.playbackRate = rate)); }
  setMuted(m: boolean) { this.muted = m; if (this.ctx) this.masterTo(0.25); }

  /** musts and extras are 0..1. won opens the wall completely (the drop). */
  setProgress(musts: number, extras: number, won: boolean, instant = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, tc = instant ? 0.01 : 0.55;
    const f = won ? 19000 : 360 * Math.pow(2, musts * 5.1);
    this.wall.frequency.cancelScheduledValues(t);
    if (won && !instant) {
      this.wall.frequency.setValueAtTime(Math.max(60, this.wall.frequency.value), t);
      this.wall.frequency.exponentialRampToValueAtTime(f, t + 2.4);
    } else this.wall.frequency.setTargetAtTime(f, t, tc);
    this.gLow.gain.setTargetAtTime(0.55 + 0.45 * (won ? 1 : musts), t, tc);
    this.gMid.gain.setTargetAtTime(0.35 + 0.65 * (won ? 1 : musts), t, tc);
    this.gHigh.gain.setTargetAtTime(0.08 + 0.92 * (won ? 1 : musts), t, tc);
    this.air.gain.setTargetAtTime(3 * extras, t, tc);
  }

  /**
   * The last task's moment: the music closes to a muffled bar, holds, and opens on the downbeat `at` seconds
   * from now, where the celebration's climax lands (the drop). Called after setProgress(won), so it wins.
   */
  dropAt(at: number) {
    if (!this.ctx) return; const t = this.ctx.currentTime, f = this.wall.frequency, open = Math.max(0.5, at);
    f.cancelScheduledValues(t); f.setValueAtTime(Math.max(60, f.value), t); f.exponentialRampToValueAtTime(240, t + 0.35);
    f.setValueAtTime(240, t + open - 0.06); f.exponentialRampToValueAtTime(19000, t + open + 0.03);
  }

  /**
   * The won-day slow-down, k 0..1 each frame: the song slows like tape (its pitch drops with it), goes muffled and
   * heavier in the bass. snap() brings it back.
   */
  tape(k: number) {
    if (!this.ctx) return;
    if (k > 0.001 && !this.tapeAt) { this.tapeAt = { pos: this.decks[this.on].el.currentTime, t: performance.now() / 1000 }; this.decks.forEach((d) => ((d.el as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = false)); }
    if (!this.tapeAt) return;
    const r = Math.round(this.rate * (1 - 0.24 * k) * 200) / 200; this.decks.forEach((d) => { if (d.el.playbackRate !== r) d.el.playbackRate = r; });
    const t = this.ctx.currentTime; this.boom.gain.setTargetAtTime(11 * k, t, 0.03); this.hush.frequency.setTargetAtTime(20000 * Math.pow(700 / 20000, k), t, 0.03);
  }
  /** Back to speed on the beat: the song jumps to where it would be had it never slowed (the downbeat), the bass stays up a moment. */
  snap() {
    if (!this.ctx || !this.tapeAt) return; const el = this.decks[this.on].el;
    const to = this.tapeAt.pos + (performance.now() / 1000 - this.tapeAt.t) * this.rate; this.tapeAt = null;
    this.decks.forEach((d) => { d.el.playbackRate = this.rate; (d.el as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = true; });
    if (el.duration && to < el.duration - 0.1) el.currentTime = to;
    const t = this.ctx.currentTime; for (const p of [this.boom.gain, this.hush.frequency]) p.cancelScheduledValues(t);
    this.hush.frequency.setValueAtTime(20000, t); this.boom.gain.setValueAtTime(9, t); this.boom.gain.setTargetAtTime(0, t + 0.3, 0.45);
  }

  /* ---------- analysis for the world ---------- */
  private hist: { t: number; f: AudioFrame }[] = [];
  private agc = { bass: 0.3, mid: 0.3, high: 0.2, level: 0.3 };
  private flux: number[] = []; private prevBass = 0; private lastBeat = 0;
  private hits = { snare: { prev: 0, flux: [] as number[], last: 0 }, hat: { prev: 0, flux: [] as number[], last: 0 } };
  /** The saved analysis and the user's own mood for a song id (the library provides them). */
  info: ((id: number) => { analysis?: Analysis; mood?: Mood } | undefined) | null = null;
  private lastPos = -1; private lastSection = '';
  /** Where the active song is, as heard (seconds), or null with nothing playing. */
  heard(): number | null {
    const ctx = this.ctx, d = this.decks[this.on]; if (!ctx || this.paused || d.el.paused || !d.el.duration) return null;
    const lat = ((ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0) + (ctx.baseLatency ?? 0);
    return Math.max(0, d.el.currentTime - lat * this.rate);
  }
  /** Milliseconds until the next beat (or half beat when `half`) of the active song, from its beat grid. */
  nextBeatIn(half = false): number | null {
    const d = this.decks[this.on], a = d.id != null ? this.info?.(d.id)?.analysis : undefined, t = this.heard();
    if (!a || t == null || !a.beats.length) return null;
    const step = 60 / a.bpm / (half ? 2 : 1), first = a.beats[0];
    const k = Math.ceil((t - first) / step + 1e-6); const next = first + k * step;
    return ((next - t) / this.rate) * 1000;
  }
  /**
   * Where a moment `min`–`max` seconds from now should land: the first downbeat in that window, else the
   * first beat after `min`. Returns seconds from now and the beat length, or null with no grid or no music.
   */
  landing(min: number, max: number): { at: number; period: number } | null {
    const d = this.decks[this.on], a = d.id != null ? this.info?.(d.id)?.analysis : undefined, t = this.heard();
    if (!a || t == null || !a.beats.length || !a.bpm) return null;
    const step = 60 / a.bpm, first = a.beats[0], r = this.rate;
    const k0 = Math.ceil((t + min * r - first) / step - 1e-6);
    for (let k = k0; first + k * step <= t + max * r; k++) if (k >= 0 && k % 4 === 0) return { at: (first + k * step - t) / r, period: step / r };
    return { at: Math.max(min, (first + k0 * step - t) / r), period: step / r };
  }
  private hit(kind: 'snare' | 'hat', raw: number, now: number, gap: number) {
    const h = this.hits[kind], fl = Math.max(0, raw - h.prev); h.prev = raw;
    h.flux.push(fl); if (h.flux.length > 43) h.flux.shift();
    const m = h.flux.reduce((a, b) => a + b, 0) / h.flux.length, sd = Math.sqrt(h.flux.reduce((a, b) => a + (b - m) ** 2, 0) / h.flux.length);
    if (fl > m + 1.8 * sd && fl > 0.02 && now - h.last > gap) { h.last = now; return Math.min(1, fl / (m + 3 * sd + 1e-3)); }
    return 0;
  }
  private band(lo: number, hi: number) {
    const ny = this.ctx!.sampleRate / 2, n = this.spec.length;
    const a = Math.max(1, Math.floor((lo / ny) * n)), b = Math.min(n - 1, Math.ceil((hi / ny) * n));
    let s = 0; for (let i = a; i <= b; i++) s += this.spec[i]; return s / ((b - a + 1) * 255);
  }
  private norm(k: keyof typeof this.agc, v: number) {
    // automatic gain: quiet and loud songs both use the full range; the ceiling relaxes slowly
    this.agc[k] = Math.max(v, this.agc[k] * 0.997, 0.08);
    return Math.min(1, v / this.agc[k]);
  }
  /** One frame of music features, as heard right now (latency compensated). */
  analyse(): AudioFrame {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.paused) return SILENT_FRAME;
    this.analyser.getByteFrequencyData(this.spec);
    const bassRaw = this.band(30, 150), midRaw = this.band(300, 2000), highRaw = this.band(4000, 14000);
    const levelRaw = (bassRaw + midRaw + highRaw) / 3;
    // beat: a jump in the low end well above its recent average, at most ~4 a second
    const fl = Math.max(0, bassRaw - this.prevBass); this.prevBass = bassRaw;
    this.flux.push(fl); if (this.flux.length > 43) this.flux.shift();
    const mean = this.flux.reduce((a, b) => a + b, 0) / this.flux.length;
    const sd = Math.sqrt(this.flux.reduce((a, b) => a + (b - mean) ** 2, 0) / this.flux.length);
    let beat = 0;
    if (fl > mean + 1.6 * sd && fl > 0.025 && ctx.currentTime - this.lastBeat > 0.24) { beat = Math.min(1, fl / (mean + 2.5 * sd + 1e-3)); this.lastBeat = ctx.currentTime; }
    // snares: a burst in the upper mids; hats: ticks in the top end
    const snare = this.hit('snare', this.band(1500, 5000), ctx.currentTime, 0.18), hat = this.hit('hat', this.band(8000, 15000), ctx.currentTime, 0.09);
    const f: AudioFrame = { bass: this.norm('bass', bassRaw), mid: this.norm('mid', midRaw), high: this.norm('high', highRaw), beat, level: this.norm('level', levelRaw),
      kick: beat, snare, hat, bright: Math.min(1, highRaw / Math.max(0.02, levelRaw) * 0.6) };
    // the analyser hears samples before the speakers do: hold each frame back by the output latency
    const t = ctx.currentTime; this.hist.push({ t, f });
    const delay = ((ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0) + (ctx.baseLatency ?? 0);
    let carry = 0;
    while (this.hist.length > 1 && this.hist[1].t <= t - delay) carry = Math.max(carry, this.hist.shift()!.f.beat);
    const out = this.hist[0]; let res = out.f;
    if (out.f.beat || carry) { res = { ...out.f, beat: Math.max(out.f.beat, carry) }; out.f = { ...out.f, beat: 0, kick: 0, snare: 0, hat: 0 }; }
    return this.withGrid(res);
  }

  /** Lay the saved analysis over the live frame: exact beats from the grid, the section, the mood, drops. */
  private withGrid(f: AudioFrame): AudioFrame {
    const d = this.decks[this.on], meta = d.id != null ? this.info?.(d.id) : undefined, a = meta?.analysis, t = this.heard();
    if (!a || t == null) { this.lastPos = -1; return { ...f, mood: meta?.mood ?? null }; }
    let beat = 0, downbeat = 0;
    if (this.lastPos >= 0 && t > this.lastPos && t - this.lastPos < 0.25) {
      // a grid beat crossed since the last frame: that's the beat, exactly on time
      const step = 60 / a.bpm, first = a.beats[0];
      const k0 = Math.floor((this.lastPos - first) / step), k1 = Math.floor((t - first) / step);
      if (k1 > k0 && t >= first) { const e = a.energy[Math.min(a.energy.length - 1, Math.floor(t))] ?? 0.5; beat = 0.45 + 0.55 * e; downbeat = k1 % 4 === 0 ? 1 : 0; }
    }
    this.lastPos = t;
    const si = Math.floor(t), sec = a.sections.find((x) => si >= x.start && si < x.end) ?? a.sections[a.sections.length - 1];
    const drop = sec && sec.kind === 'drop' && this.lastSection !== sec.kind + sec.start ? 1 : 0;
    if (sec) this.lastSection = sec.kind + sec.start;
    const mood = meta?.mood ?? a.moods[Math.min(a.moods.length - 1, Math.floor(t / 4))] ?? a.mood;
    return { ...f, beat: Math.max(beat, f.beat * 0.4), kick: Math.max(f.kick ?? 0, beat * 0.8), downbeat, drop, section: sec?.kind, sectionEnergy: sec?.energy, mood, bpm: a.bpm };
  }

  dispose() { clearInterval(this.watch); this.decks.forEach((d) => { d.el.pause(); d.id = null; }); this.prune(); void this.ctx?.close(); }
}
