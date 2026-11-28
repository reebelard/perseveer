/**
 * Band mode: the user's own song (a local file, never uploaded) plays behind a "wall".
 * Each must opens it further: a lowpass wall rises and the low / mid / high bands come up.
 * All musts done = the drop: the wall opens fully. Extras add air on top.
 * Speed is the user's choice; pitch is preserved.
 */
export class Band {
  private ctx: AudioContext | null = null;
  private el = new Audio();
  private url: string | null = null;
  private wall!: BiquadFilterNode;
  private air!: BiquadFilterNode;
  private gLow!: GainNode;
  private gMid!: GainNode;
  private gHigh!: GainNode;
  private master!: GainNode;
  private analyser!: AnalyserNode;
  private buf = new Uint8Array(64);
  blocked = false;

  constructor() {
    this.el.loop = true;
    this.el.preload = 'auto';
    (this.el as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = true;
  }

  private graph() {
    if (this.ctx) return;
    const ctx = (this.ctx = new AudioContext());
    const src = ctx.createMediaElementSource(this.el);
    const filter = (type: BiquadFilterType, f: number, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    // three-band crossover
    const lowF = filter('lowpass', 250), midHP = filter('highpass', 250), midLP = filter('lowpass', 2600), highF = filter('highpass', 2600);
    this.gLow = ctx.createGain(); this.gMid = ctx.createGain(); this.gHigh = ctx.createGain();
    src.connect(lowF).connect(this.gLow);
    src.connect(midHP).connect(midLP).connect(this.gMid);
    src.connect(highF).connect(this.gHigh);
    const sum = ctx.createGain();
    [this.gLow, this.gMid, this.gHigh].forEach((g) => g.connect(sum));
    this.wall = filter('lowpass', 360, 0.8);
    this.air = filter('highshelf', 6000); this.air.gain.value = 0;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 128;
    sum.connect(this.wall).connect(this.air).connect(this.master).connect(ctx.destination);
    this.master.connect(this.analyser);
    this.setProgress(0, 0, false, true);
  }

  async load(blob: Blob) {
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(blob);
    this.el.src = this.url;
    this.graph();
  }

  /** Try to start; in a browser this may need one click. In the Windows app autoplay is allowed. */
  async play(): Promise<boolean> {
    if (!this.ctx || !this.el.src) return false;
    try {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      await this.el.play();
      this.blocked = this.ctx.state !== 'running';
      if (!this.blocked) this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.8);
      return !this.blocked;
    } catch {
      this.blocked = true;
      return false;
    }
  }

  setSpeed(rate: number) { this.el.playbackRate = rate; }
  setMuted(m: boolean) { if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.25); }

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

  /** 0..1 loudness of the low end, for the world to breathe with the music. */
  level() {
    if (!this.ctx || this.ctx.state !== 'running') return 0;
    this.analyser.getByteFrequencyData(this.buf);
    let s = 0;
    for (let i = 1; i < 6; i++) s += this.buf[i];
    return s / (5 * 255);
  }
}
