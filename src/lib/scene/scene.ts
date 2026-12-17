/**
 * The scene: owns the canvas, the view and the painted world. It reads a WorldState (lib/measures) and the clock;
 * it never writes anything back. The hero (package 4) draws through the `hero` hook between the ground and the front.
 *
 * - View: the screen's height always maps to 873 units; width shows as much of the tiled world as fits.
 * - Speed: renders at up to 2.5x device pixels and steps down to 1.5x if frames run slow.
 * - Dusk and night follow the clock; a change crossfades over three seconds.
 */
import { H, LEDGE, clamp } from './paint';
import { World, type Cam, type View } from './world';
import { paletteOf, moodAt, skyAt, type Mood } from './palette';
import { WeatherLayer } from './weather';
import type { DayLook } from './director';
import type { WorldState } from '../measures';

/** the hero plugs in here: `step` moves him (and says how fast time runs: below 1 is slow motion), `draw` paints him */
export interface HeroHook { step?: (dt: number) => number; shadow?: () => { x0: number; x1: number; a: number } | null; draw: (ctx: CanvasRenderingContext2D, scene: Scene, dt: number) => void;
  /** draws the ground itself (the front-facing shot) and returns true, or false for the usual ledge */
  ground?: (ctx: CanvasRenderingContext2D, scene: Scene) => boolean;
  /** true while the world's foreground layer should be left out */
  noFront?: () => boolean;
  /** a pass over the finished frame (the whip pan) */
  post?: (ctx: CanvasRenderingContext2D, scene: Scene) => void }

export class Scene {
  ctx: CanvasRenderingContext2D; world = new World(); view!: View; sc = 1; dpr: number; mood: Mood;
  cam: Cam = { x: 0, y: 0, zoom: 0, focus: [126, LEDGE - 100], dim: 0, grain: [0, 0] };
  hero: HeroHook | null = null; reduced: boolean;
  /** frame rate and cost over the last 30 frames, for the speed check */
  stats = { fps: 0, ms: 0 };
  fade: { img: HTMLCanvasElement; t: number } | null = null; fadeSecs = 3; private last = 0; private raf = 0; private acc: number[] = []; private cost: number[] = []; private slow = 0; private moodCheck = 0;

  constructor(public canvas: HTMLCanvasElement, opts: { reduced?: boolean; mood?: Mood; dpr?: number } = {}) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.reduced = opts.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
    // phones start at 2× (sharp on a 6-inch screen, and the Poco holds 120 Hz there); laptops up to 2.5×
    this.dpr = opts.dpr ?? Math.min(devicePixelRatio || 1, typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 2 : 2.5);
    this.mood = opts.mood ?? moodAt();
    this.layout();
  }
  /** the hero's spot on the ledge in screen units (frame B's composition, kept centred on wide screens) */
  get heroX() { return 126 + this.view.ox + (this.day?.framing === 'left' ? -30 : this.day?.framing === 'right' ? 44 : 0); }
  /** today's look from the director (weather, season, framing) and whether dawn is earned; the camera's resting zoom */
  day: DayLook | null = null; dawn = false; weather = new WeatherLayer();
  get baseZoom() { return this.day?.framing === 'close' ? 0.16 : 0; }
  private skyNow() { const w = this.day?.weather; return this.day ? skyAt(new Date(), { dawn: this.dawn, overcast: w === 'rain' || w === 'fog' }) : moodAt(); }
  /** set today's look: the weather and season details change now, the sky crossfades to match */
  setDay(look: DayLook, dawn = false) { this.day = look; this.dawn = dawn; this.weather.set(look.weather, look.season); this.setMood(this.skyNow()); }
  /** seconds since the scene started; hold: true while a cinematic plays (no resolution change then) */
  age = 0; hold = false;
  layout() {
    const r = this.canvas.getBoundingClientRect(), vw = r.width || innerWidth, vh = r.height || innerHeight; this.sc = vh / H;
    const S = this.sc * this.dpr, Wv = vw / this.sc; this.view = { S, Wv, ox: (Wv - 393) / 2 };
    this.canvas.width = Math.round(vw * this.dpr); this.canvas.height = Math.round(vh * this.dpr);
    this.world.build(this.view, paletteOf(this.mood), this.ctx);
  }
  setState(ws: WorldState, instant = false) { this.world.setStars(ws.stars, instant); }
  /** switch dusk and night; the old look fades out over the new one */
  setMood(m: Mood) {
    if (m === this.mood) return;
    const img = document.createElement('canvas'); img.width = this.canvas.width; img.height = this.canvas.height; img.getContext('2d')!.drawImage(this.canvas, 0, 0);
    this.mood = m; this.world.build(this.view, paletteOf(m), this.ctx); if (!this.reduced) this.fade = { img, t: 1 };
  }

  frame(dt: number) {
    const t0 = performance.now(), ctx = this.ctx, raw = dt;
    dt *= this.hero?.step?.(dt) ?? 1;
    this.world.update(dt);
    if (!this.reduced) this.cam.grain = [Math.random() * 160 | 0, Math.random() * 160 | 0];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.world.drawBack(ctx, this.cam);
    if (!this.hero?.ground?.(ctx, this)) this.world.drawGround(ctx, this.cam, this.hero?.shadow?.() ?? null);
    this.hero?.draw(ctx, this, dt);
    if (!this.hero?.noFront?.()) this.world.drawFront(ctx, this.cam);
    this.weather.draw(ctx, this, dt);
    this.hero?.post?.(ctx, this);
    if (this.fade) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = clamp(this.fade.t, 0, 1); ctx.drawImage(this.fade.img, 0, 0); ctx.globalAlpha = 1; this.fade.t -= raw / this.fadeSecs; if (this.fade.t <= 0) this.fade = null; }
    // speed check: drop the resolution a step if it can't hold about 46 frames a second
    this.acc.push(raw); this.cost.push(performance.now() - t0);
    if (this.acc.length >= 30) {
      this.stats = { fps: 30 / this.acc.reduce((a, b) => a + b, 0), ms: this.cost.reduce((a, b) => a + b, 0) / 30 }; this.acc = []; this.cost = [];
      // not in the first seconds (everything is still loading) and never in a cinematic (a rebuild there is a visible hitch)
      if (this.age > 4 && !this.hold && this.stats.fps < 46 && this.dpr > 1.5) { if (++this.slow >= 3) { this.dpr = Math.max(1.5, this.dpr - 0.5); this.slow = 0; this.layout(); } } else this.slow = 0;
    }
    this.age += raw; this.moodCheck += raw; if (this.moodCheck > 30) { this.moodCheck = 0; this.setMood(this.skyNow()); }
  }
  start(onFrame?: (dt: number) => void) {
    const loop = (now: number) => { const dt = clamp((now - this.last) / 1000, 0, 1 / 20); this.last = now; onFrame?.(dt); this.frame(dt); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame((n) => { this.last = n; loop(n); });
  }
  stop() { cancelAnimationFrame(this.raf); }
}
