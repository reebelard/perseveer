/**
 * The scene: owns the canvas, the view and the painted world. It reads a WorldState (lib/measures) and the clock;
 * it never writes anything back. The hero (package 4) draws through the `hero` hook between the ground and the front.
 *
 * - View: the screen's height always maps to 873 units; width shows as much of the tiled world as fits.
 * - Speed: renders at up to 2.5x device pixels and steps down to 1.5x if frames run slow.
 * - Dusk and night follow the clock; a change crossfades over three seconds.
 * - Painting a sky is slow (up to a second on a phone), so it happens in a worker and the frames keep running; without
 *   a worker it is spread over frames, one layer each.
 */
import { H, LEDGE, clamp } from './paint';
import { World, bakeSteps, type Cam, type View, type Layers } from './world';
import BakeWorker from './bake.worker?worker&inline';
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

/** a sky to paint: fit carries a new canvas size, applied when its layers land */
interface Req { id: number; mood: Mood; fade: boolean; fit: { view: View; size: [number, number]; sc: number } | null }

export class Scene {
  ctx: CanvasRenderingContext2D; world = new World(); view!: View; sc = 1; dpr: number; mood: Mood;
  cam: Cam = { x: 0, y: 0, zoom: 0, focus: [126, LEDGE - 100], dim: 0, grain: [0, 0] };
  hero: HeroHook | null = null; reduced: boolean;
  /** frame rate and cost over the last 30 frames, for the speed check */
  stats = { fps: 0, ms: 0 };
  fade: { img: HTMLCanvasElement; t: number; secs: number } | null = null; fadeSecs = 3; private last = 0; private raf = 0; private acc: number[] = []; private cost: number[] = []; private slow = 0; private moodCheck = 0;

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
  age = 0; hold = false; private steppedDown = false;
  /**
   * Fit the canvas to its box. The new size is painted in the background: until it lands the browser stretches the old
   * frame, then the canvas, the view and the world change together (never a world drawn at the wrong scale).
   */
  layout() {
    const r = this.canvas.getBoundingClientRect(), vw = r.width || innerWidth, vh = r.height || innerHeight, sc = vh / H;
    const S = sc * this.dpr, Wv = vw / sc, view = { S, Wv, ox: (Wv - 393) / 2 }, size: [number, number] = [Math.round(vw * this.dpr), Math.round(vh * this.dpr)];
    if (!this.world.v) { this.sc = sc; this.view = view; [this.canvas.width, this.canvas.height] = size; }
    this.request(this.want?.mood ?? this.busy?.mood ?? this.mood, false, { view, size, sc });
  }
  setState(ws: WorldState, instant = false) { this.world.setStars(ws.stars, instant); }
  /** change the sky: painted in the background; when it's ready the old world fades out over the new one, under him */
  setMood(m: Mood) { if (m !== (this.want?.mood ?? this.busy?.mood ?? this.done?.mood ?? this.mood)) this.request(m, true); }

  /*
   * Painting: one sky at a time. `want` is the latest ask, `busy` the one being painted, `done` painted and waiting for the
   * next frame to swap in. Asks that pile up while one paints collapse into the newest.
   */
  private want: Req | null = null; private busy: Req | null = null; private done: (Req & { layers: Layers }) | null = null;
  private steps: Generator<void, Layers> | null = null; private reqs = 0; private static worker: Worker | null | undefined;
  /** one painting worker for every scene; null where workers or OffscreenCanvas are missing (or it failed once) */
  private static get painter() {
    if (Scene.worker === undefined) { try { Scene.worker = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' ? new BakeWorker() : null; } catch { Scene.worker = null; } }
    return Scene.worker;
  }
  private request(mood: Mood, fade: boolean, fit?: Req['fit']) {
    const prev = this.want; this.want = { id: ++this.reqs, mood, fade: fade || (prev?.fade ?? false), fit: fit ?? prev?.fit ?? this.busy?.fit ?? this.done?.fit ?? null };
    this.pump();
  }
  private pump() {
    if (this.busy || !this.want) return;
    const r = this.busy = this.want; this.want = null; const v = r.fit?.view ?? this.view, w = Scene.painter;
    if (!w) { this.steps = bakeSteps(v, paletteOf(r.mood)); return; }
    const on = (e: MessageEvent) => {
      if (e.data.id !== r.id) return; w.removeEventListener('message', on); w.removeEventListener('error', fail);
      if (e.data.layers) this.finish(r, e.data.layers); else fail();
    };
    const fail = () => { w.removeEventListener('message', on); w.removeEventListener('error', fail); Scene.worker = null; this.steps = bakeSteps(v, paletteOf(r.mood)); };
    w.addEventListener('message', on); w.addEventListener('error', fail); w.postMessage({ id: r.id, v, mood: r.mood });
  }
  private finish(r: Req, layers: Layers) { this.busy = null; this.steps = null; this.done = { ...r, layers }; this.pump(); }
  /** resolves once every sky asked for is painted and in (tests and the contact sheet wait on this) */
  async ready() { while (this.want || this.busy || this.done) { await new Promise((r) => setTimeout(r, 16)); this.stepBuild(); } }
  private stepBuild() {
    if (this.steps && this.busy) { const r = this.steps.next(); if (r.done) this.finish(this.busy, r.value); }
    const n = this.done; if (!n) return; this.done = null;
    const first = !this.world.v;
    let img: HTMLCanvasElement | null = null;
    if (!this.reduced && (n.fade || first)) {   // the old world (or the dark, at the start) without him, for the crossfade
      img = document.createElement('canvas'); img.width = this.canvas.width; img.height = this.canvas.height; const x = img.getContext('2d', { alpha: false })!;
      if (first) { x.fillStyle = '#0b0809'; x.fillRect(0, 0, img.width, img.height); } else { this.world.drawBack(x, this.cam); this.world.drawGround(x, this.cam, null); }
    }
    if (n.fit) { this.sc = n.fit.sc; this.view = n.fit.view; if (this.canvas.width !== n.fit.size[0] || this.canvas.height !== n.fit.size[1]) [this.canvas.width, this.canvas.height] = n.fit.size; }
    if (img) this.fade = { img, t: 1, secs: first ? 0.6 : this.fadeSecs };
    this.world.commit(this.view, paletteOf(n.mood), this.ctx, n.layers); this.mood = n.mood;
  }

  frame(dt: number) {
    const t0 = performance.now(), ctx = this.ctx, raw = dt;
    dt *= this.hero?.step?.(dt) ?? 1;
    this.stepBuild();
    if (!this.world.v) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0809'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); return; }
    this.world.update(dt);
    if (!this.reduced) this.cam.grain = [Math.random() * 160 | 0, Math.random() * 160 | 0];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.world.drawBack(ctx, this.cam);
    if (!this.hero?.ground?.(ctx, this)) this.world.drawGround(ctx, this.cam, this.hero?.shadow?.() ?? null);
    // the old sky fading out: over the world, under him
    if (this.fade) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = clamp(this.fade.t, 0, 1); ctx.drawImage(this.fade.img, 0, 0, this.canvas.width, this.canvas.height); ctx.globalAlpha = 1; this.fade.t -= raw / this.fade.secs; if (this.fade.t <= 0) this.fade = null; }
    this.hero?.draw(ctx, this, dt);
    if (!this.hero?.noFront?.()) this.world.drawFront(ctx, this.cam);
    this.weather.draw(ctx, this, dt);
    this.hero?.post?.(ctx, this);
    // speed check: if drawing itself costs too much for about three seconds running, drop the resolution one step, once.
    // It reads the work per frame (not the frame rate, which a busy moment or a background tab also lowers), and never
    // fires while the sky is changing, in a cinematic or in the first seconds; a step down rebuilds everything.
    this.acc.push(raw); this.cost.push(performance.now() - t0);
    if (this.acc.length >= 30) {
      this.stats = { fps: 30 / this.acc.reduce((a, b) => a + b, 0), ms: [...this.cost].sort((a, b) => a - b)[15] }; this.acc = []; this.cost = [];
      if (this.age > 6 && !this.hold && !this.busy && !this.want && !this.fade && !this.steppedDown && this.stats.ms > 18 && this.dpr > 1.5) { if (++this.slow >= 3) { this.steppedDown = true; this.dpr = Math.max(1.5, this.dpr - 0.5); this.slow = 0; this.layout(); } } else this.slow = 0;
    }
    this.age += raw; this.moodCheck += raw; if (this.moodCheck > 30) { this.moodCheck = 0; this.setMood(this.skyNow()); }
  }
  start(onFrame?: (dt: number) => void) {
    const loop = (now: number) => { const dt = clamp((now - this.last) / 1000, 0, 1 / 20); this.last = now; onFrame?.(dt); this.frame(dt); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame((n) => { this.last = n; loop(n); });
  }
  stop() { cancelAnimationFrame(this.raf); }
}
