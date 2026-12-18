/**
 * The hero on screen: his motion (hero.ts) drawn on his own small canvas every frame, lit on the side facing the
 * light, with his headband cloth, the dust he kicks up, contact shadows under his soles, and a camera that follows him
 * like someone filming (it leads a little and trails his starts and stops). Plugs into the scene as its HeroHook.
 */
import { type V, H, LEDGE, clamp, lerp, smooth01, canvas } from './paint';
import { Spring, noise, G } from './physics';
import { Mover, drawHero, drawHeroFront, joints, headCenter, shade, JOG_V, type Pose, type Outfit } from './hero';
/** the celebration's beat, in seconds (120 a minute); the app will take it from your song */
export const BEAT = 0.5;
import type { Scene, HeroHook } from './scene';
import type { AudioFrame } from '../audio/band';

export const HS = 1.18;                                   // the hero's scale on screen
const HC = { w: 300, h: 270, rx: 175, ry: 225 };   // his canvas in body units, and where his root sits in it

interface Pt { x: number; y: number; px: number; py: number }
const mkChain = (n: number, seg: number) => ({ seg, t: 0, p: Array.from({ length: n }, (_, i): Pt => ({ x: -i * seg, y: i * 0.5, px: -i * seg, py: i * 0.5 })) });
type Chain = ReturnType<typeof mkChain>;
/**
 * The headband tails: each point feels gravity, quadratic drag against the air moving past (breeze minus his speed), his
 * acceleration (the cloth's frame is his body), and a flutter across the flow that quickens with air speed. They rest
 * on his head and back, never pass through them.
 */
function stepChain(ch: Chain, pin: V, h: number, air: V, accel: number, cols: [V, number][], caps: [V, V, number][]) {
  const p = ch.p, CD = 0.047; ch.t += h; p[0].x = p[0].px = pin[0]; p[0].y = p[0].py = pin[1];
  for (let i = 1; i < p.length; i++) { const q = p[i], vx = (q.x - q.px) / h, vy = (q.y - q.py) / h, rx = air[0] - vx, ry = air[1] - vy, m = Math.hypot(rx, ry);
    const fl = 0.3 * CD * m * m * Math.sin(ch.t * 2 * Math.PI * (1.5 + m / 45) - i * 0.9) * (i / p.length);
    const ax = CD * rx * m - accel - (ry / (m || 1)) * fl, ay = G + CD * ry * m + (rx / (m || 1)) * fl;
    q.px = q.x; q.py = q.y; q.x += vx * h * 0.996 + ax * h * h; q.y += vy * h * 0.996 + ay * h * h; }
  for (let k = 0; k < 6; k++) {
    for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4, f = (d - ch.seg) / d; if (i === 1) { b.x -= dx * f; b.y -= dy * f; } else { a.x += dx * f * 0.5; a.y += dy * f * 0.5; b.x -= dx * f * 0.5; b.y -= dy * f * 0.5; } }
    for (let i = 2; i < p.length; i++) { const q = p[i];
      for (const [c, r] of cols) { const dx = q.x - c[0], dy = q.y - c[1], d = Math.hypot(dx, dy); if (d < r && d > 1e-4) { q.x = c[0] + dx / d * r; q.y = c[1] + dy / d * r; } }
      for (const [a, b, r] of caps) { const ex = b[0] - a[0], ey = b[1] - a[1], u = clamp(((q.x - a[0]) * ex + (q.y - a[1]) * ey) / (ex * ex + ey * ey), 0, 1), cx = a[0] + ex * u, cy = a[1] + ey * u, dx = q.x - cx, dy = q.y - cy, d = Math.hypot(dx, dy); if (d < r && d > 1e-4) { q.x = cx + dx / d * r; q.y = cy + dy / d * r; } } }
  }
}
function strip(x: CanvasRenderingContext2D, p: Pt[], w0: number, w1: number) {
  const L: V[] = [], R: V[] = [], n = p.length;
  for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, w = lerp(w0, w1, i / (n - 1)) / 2, tw = 0.55 + 0.45 * Math.abs(Math.cos(i * 0.7 + 0.4));
    L.push([p[i].x - (dy / d) * w * tw, p[i].y + (dx / d) * w * tw]); R.push([p[i].x + (dy / d) * w * tw, p[i].y - (dx / d) * w * tw]); }
  const pts = [...L, ...R.reverse()]; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length; i++) { const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
    x.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]); }
  x.closePath(); x.fill();
}
interface Mote { x: number; y: number; vx: number; vy: number; life: number; age: number; r: number }
/** a spark of the aura: 'in' is pulled toward him while he charges, 'burst' flies out at the release, 'flame' rises off his body */
interface Spark extends Mote { kind: 'in' | 'burst' | 'flame'; seed: number; col?: string }
/** what he wears: the shop's items as colours (Glow tints his light, Trail colours his steps, Rooftop sets an object by him) */
export type Look = Outfit & { aura?: string; trail?: string; prop?: string };
const rgbOf = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; };

export class HeroView implements HeroHook {
  mover = new Mover(); pose: Pose; tails = [{ ch: mkChain(7, 3.1), w: 4.4 }, { ch: mkChain(6, 3.0), w: 3.8 }]; tailsInit = false;
  dust: Mote[] = []; camX = new Spring(0, 1.1, 0.92); shake = new Spring(0, 7, 0.3); heroX = 0;
  sparks: Spark[] = []; shock = -1; beam = 0; glowPulse = 0; beatT = -1; beats = 0; eye = 0; private zcap = 1.12;
  /** the camera's sideways drift in the slow part (parallax gives the depth), sprung so the snap whips it back */
  dolly = new Spring(0, 3.4, 0.5);
  /** an unlocked piece he wears: ember wraps on the wrists (0 none, 1 on); wrapGlow lights them as they appear */
  wraps = 0; wrapGlow = 0; private chestPt: [number, number] = [0, 0]; private eyePt2: [number, number, number, number] | null = null;
  /** what rose today, shown floating around him from the slow part on (the page fills it: "+86 Grit", "42 days won") */
  values: string[] = []; private valT = -1;
  look: Look = {}; scarfCh = mkChain(8, 3.2); private scarfInit = false;
  /** the fitting room: the camera comes in on him, head to shoes, while you try something on */
  fit = false;
  /**
   * A won day: after the moment, the aura stays on him for the rest of the day and plays with the music. Set by
   * the release, or by the app when the day is already won. `music` is the band's analysis for this frame.
   */
  dayWon = false; music: AudioFrame | null = null;
  private env = { bass: 0, level: 0, mid: 0, high: 0, beat: 0 }; private wonW = 0;
  /** light radiating off him: each beat sends a soft wave of it outward from his body (age in s, strength 0..1) */
  private waves: { age: number; a: number }[] = []; private waveCd = 0; private calmT = 0;
  private gb!: HTMLCanvasElement; private gbx!: CanvasRenderingContext2D; private gc!: HTMLCanvasElement; private gcx!: CanvasRenderingContext2D; private headU: V = [0, -165];
  /** called at the moment of release, for the words and anything else the page wants on the beat */
  onBurst?: () => void;
  private g3!: HTMLCanvasElement; private g3x!: CanvasRenderingContext2D; private eyePt: [number, number, number, number] = [0, 0, 0, 0];
  private hc!: HTMLCanvasElement; private hx!: CanvasRenderingContext2D; private r1!: HTMLCanvasElement; private r1x!: CanvasRenderingContext2D; private r2!: HTMLCanvasElement; private r2x!: CanvasRenderingContext2D; private S = 0;
  motes = Array.from({ length: 26 }, (_, i) => ({ a: (i / 26) * Math.PI * 2, r: 30 + (i * 37) % 50, y: (i * 53) % 120, s: 6 + (i * 13) % 9, z: 0.6 + ((i * 7) % 10) / 20 }));

  constructor(public scene: Scene) { this.mover.reduced = scene.reduced; this.pose = this.mover.last; scene.hero = this; }

  step(dt: number) {
    const sc = this.scene, m = this.mover, ts = m.timeScale, d = dt * ts;
    this.pose = m.step(d, dt);
    // the camera follows like someone filming: it leads him a little and trails his starts and stops
    const heroW = m.ground * HS;
    if (sc.reduced) this.camX.x = heroW; else this.camX.step(heroW + 0.2 * m.v * HS, d);
    const cl = m.cel; this.dolly.step(0, dt); void cl;
    sc.cam.x = this.camX.x + this.dolly.x; this.heroX = sc.heroX + clamp(heroW - sc.cam.x, -70, 90);
    for (const ev of m.events) { const wx = heroW + ev.x * HS;
      if (ev.kind === 'step') { this.kick(wx, 0.55 * ev.power, 6); if (this.look.trail && !sc.reduced) for (let i = 0; i < 5; i++) this.sparks.push({ kind: 'flame', x: wx + (Math.random() - 0.5) * 10, y: LEDGE - 2 - Math.random() * 4, vx: (Math.random() - 0.5) * 30 - m.v * 0.2, vy: -20 - Math.random() * 40, life: 0.5 + Math.random() * 0.5, age: 0, r: 0.5 + Math.random() * 0.7, seed: Math.random() * 100, col: rgbOf(this.look.trail) }); } else if (ev.kind === 'dust') this.kick(wx, ev.power, 14);
      else if (ev.kind === 'burst') this.release(heroW, ev.power);
      else { this.kick(wx, ev.power * 1.3, 26); if (!sc.reduced) this.shake.v += 22 * ev.power; } }
    this.dustStep(d); this.shake.step(0, d); this.sparkStep(d, heroW);
    // the beat after the release, in real time (the music doesn't slow down with the picture)
    if (this.beatT >= 0) { this.beatT += dt; while (this.beatT >= (this.beats + 1) * BEAT && this.beats < 8) { this.beats++; const k = 1 - this.beats / 10; sc.world.beat(0.85 * k); this.glowPulse = k; this.puff(heroW, 10 * k); } if (this.beats >= 8) this.beatT = -1; }
    this.shock = this.shock >= 0 ? this.shock + d : -1; if (this.shock > 1.2) this.shock = -1;
    this.beam *= Math.exp(-d / 0.5); this.glowPulse *= Math.exp(-dt / 0.18);
    this.feel(dt, heroW);
    const c = m.cel; this.eye += ((m.face.eye) - this.eye) * (1 - Math.exp(-dt * 14));   // never snaps on: about 70 ms to full
    const fz = m.floatW, zT = sc.reduced ? 0 : Math.max(0.075 * smooth01(fz), c.zoom, this.fit && !m.power ? 0.42 : 0, sc.baseZoom);
    sc.cam.zoom += (zT - sc.cam.zoom) * (1 - Math.exp(-dt * (c.zoom > 0.01 ? 5 : 2.2)));
    const j0 = joints(this.pose); sc.cam.focus = this.fit && !m.power ? [this.heroX + j0.P[0] * HS, LEDGE + 4] : c.zoom > 0.01 || sc.cam.zoom > 0.1 ? [this.heroX + j0.S0[0] * HS, LEDGE + (j0.S0[1] + 6) * HS] : [this.heroX + 10, LEDGE - 100];
    this.wrapGlow *= Math.exp(-dt / 1.4);
    if (m.power && this.valT < 0 && (m.view === 'front' || m.power.t >= m.power.snap || (sc.reduced && m.power.t > m.power.snap - 1.2))) this.valT = 0; else if (this.valT >= 0) { this.valT += dt; if (this.valT > 5.2) this.valT = -1; }
    if (m.view === 'front') { sc.cam.zoom = 0.05 * smooth01(m.frontK); sc.cam.focus = [sc.view.Wv / 2, LEDGE - 120]; }
    sc.cam.dim = Math.max(smooth01(fz), c.dim, m.power && m.talkK >= 0 ? 0.3 * m.closeK : 0); sc.cam.y = sc.reduced ? 0 : this.shake.x * 0.6;
    return ts;
  }
  /** his shadow on the floor, from his feet, fading as he leaves the ground */
  shadow() {
    const j = joints(this.pose), sole = -(Math.max(j.A1[1], j.A2[1]) + 6.2), lift = clamp(sole / 50, 0, 1);
    const l = Math.min(j.A1[0], j.A2[0], j.P[0] - 9) * HS, r = Math.max(j.A1[0], j.A2[0], j.P[0] + 9) * HS + 8;
    return { x0: this.heroX + l - 2, x1: this.heroX + r, a: 0.95 * (1 - lift * 0.8) };
  }
  draw(ctx: CanvasRenderingContext2D, sc: Scene, dt: number) {
    const p = this.pose, w = sc.world, P = w.P, S = sc.view.S, heroX = this.heroX, j = joints(p);
    if (this.S !== S) this.alloc(S);
    if (this.mover.view === 'front') { this.drawFrontShot(ctx, sc, dt); return; }
    if (this.look.prop) this.propDraw(ctx, sc);
    this.eyePt2 = null;
    w.layerT(ctx, sc.cam, 1);
    // contact shadows: dark where a sole meets the ledge, fading as the foot lifts
    if (!p.rot) for (const [A, ft] of [[j.A1, p.ft1], [j.A2, p.ft2]] as const) { const hgt = -(A[1] + 6.2) - Math.max(0, -ft) * 0.12; if (hgt > 12) continue; const a = 0.6 * (1 - Math.max(0, hgt) / 12);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(5,2,4,${a})`); g.addColorStop(1, 'rgba(5,2,4,0)');
      ctx.save(); ctx.translate(heroX + (A[0] + 4) * HS, LEDGE + 0.4); ctx.scale(10 * HS * (1 + Math.max(0, hgt) / 16), 2.2); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore(); }
    const fz = this.mover.floatW; if (fz > 0.01) this.aura(ctx, p, fz);
    const zH = 1 + sc.cam.zoom; this.capFor(S, zH);
    const side = heroX < P.light[0] + sc.view.ox ? 1 : -1, { rx, ry } = this.render(p, zH, dt, side, P.rim.hero, P.rim.wrap, P.sun ? 1 : 0.6);
    const c = this.mover.cel, glow = Math.min(1.4, Math.max(c.aura * 0.95 + c.charge * 0.25, this.wonGlow()) + this.glowPulse * 0.35);
    if (glow > 0.01 || this.beam > 0.01 || this.shock >= 0) this.light(ctx, p, glow);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const [fx, fy] = sc.cam.focus, dx = S * (fx + (heroX - fx) * zH) - rx, dy = S * (fy + (LEDGE - fy) * zH + sc.cam.y) - ry;
    if (glow > 0.01) this.silhouetteGlow(ctx, dx, dy, glow, zH);
    // the aura's flames and the first rush of the burst come from behind him; his body hides what's in front
    if (this.sparks.length) { w.layerT(ctx, sc.cam, 1); this.sparkDraw(ctx, sc, true); ctx.setTransform(1, 0, 0, 1, 0, 0); }
    ctx.drawImage(this.hc, dx, dy);
    if (c.charge > 0.01) this.core(ctx, dx, dy, zH, c.charge);
    if (this.eye > 0.01) this.eyeLight(ctx, dx, dy, zH);
    if (c.flash > 0.01 || (this.eye > 0.3 && sc.cam.zoom > 0.3)) this.flare(ctx, dx, dy, zH, Math.max(c.flash, 0.25 * this.eye * smooth01((sc.cam.zoom - 0.3) / 0.5)));
    w.layerT(ctx, sc.cam, 1);
    if (this.sparks.length) this.sparkDraw(ctx, sc, false);
    if (this.dust.length) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const tint = P.sun ? '255,186,132' : '170,170,220';
      for (const d of this.dust) { const k = d.age / d.life, a = (P.sun ? 0.42 : 0.25) * Math.sin(Math.PI * Math.min(1, k * 1.6)) * (1 - k), x = sc.heroX + d.x - sc.cam.x;
        ctx.fillStyle = `rgba(${tint},${a})`; ctx.beginPath(); ctx.arc(x, d.y, d.r * (1 + k * 1.5), 0, 7); ctx.fill(); } ctx.restore(); }
    if (fz > 0.01) this.motesDraw(ctx, p, fz);
    ctx.setTransform(1, 0, 0, 1, 0, 0); this.valuesDraw(ctx, S, heroX, LEDGE, 1);
  }

  /** a Rooftop item, standing on the roof by his spot (it stays there when he runs) */
  private propDraw(ctx: CanvasRenderingContext2D, sc: Scene) {
    const S = sc.view.S, x0 = sc.heroX - 52 - sc.cam.x, y = LEDGE, id = this.look.prop!, t = this.mover.t, pulse = 0.5 + 0.5 * (this.env.beat ? 1 : Math.sin(t * 2));
    if (x0 < -60 || x0 > sc.view.Wv + 60) return;
    void S; ctx.save(); sc.world.layerT(ctx, sc.cam, 1); ctx.translate(x0, y); ctx.fillStyle = '#0e080c'; ctx.strokeStyle = '#0e080c'; ctx.lineCap = 'round';
    if (id.includes('bar')) { ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-18, -92); ctx.moveTo(18, 0); ctx.lineTo(18, -92); ctx.moveTo(-22, -90); ctx.lineTo(22, -90); ctx.stroke(); }
    else if (id.includes('plant')) { ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-11, -14); ctx.lineTo(11, -14); ctx.lineTo(9, 0); ctx.fill(); for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.32 + 0.06 * Math.sin(t * 1.3 + i); ctx.beginPath(); ctx.ellipse(Math.cos(a) * 12, -14 + Math.sin(a) * 12, 3, 9, a + Math.PI / 2, 0, 7); ctx.fill(); } }
    else if (id.includes('speaker')) { ctx.fillRect(-13, -36, 26, 36); ctx.strokeStyle = `rgba(255,190,130,${0.25 + 0.35 * this.env.bass})`; ctx.lineWidth = 1; for (const [cy, r] of [[-25, 6], [-10, 8]] as const) { ctx.beginPath(); ctx.arc(0, cy, r * (1 + 0.08 * this.env.bass), 0, 7); ctx.stroke(); } }
    else if (id.includes('bag')) { const sw = 0.05 * Math.sin(t * 1.1); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-30, -120); ctx.lineTo(30, -120); ctx.stroke(); ctx.translate(0, -120); ctx.rotate(sw); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 12); ctx.stroke(); ctx.beginPath(); ctx.roundRect(-11, 12, 22, 54, 9); ctx.fill(); }
    else if (id.includes('sign')) { ctx.fillRect(-2, -60, 2.4, 60); ctx.translate(0, -78); ctx.font = `700 15px 'Barlow Condensed', sans-serif`; ctx.textAlign = 'center'; ctx.shadowColor = '#ff5ac8'; ctx.shadowBlur = 10 + 6 * pulse; ctx.fillStyle = `rgba(255,${120 + 50 * pulse | 0},220,0.95)`; ctx.fillText('ONWARD', 0, 0); }
    else { ctx.fillRect(-10, -22, 20, 22); }
    ctx.restore();
  }

  /* ---------- the turn: the camera in front of him ---------- */
  /** how big he is and where his feet are, as he walks toward us (the camera eases in a little faster than he comes) */
  private frontPlace(sc: Scene) {
    const m = this.mover, Wv = sc.view.Wv;
    if (m.talkK >= 0 && m.power) {
      // the talk, cut in close: his head about a third down, legs going out under the bottom bar; a slow push all the way
      const k = smooth01(m.talkK), sh = m.power.shot, z = sh === 1 ? lerp(2.28, 2.46, k) : sh === 2 ? lerp(2.12, 2.24, k) : lerp(2.2, 2.34, k);
      const x = sh === 2 ? Wv * lerp(0.37, 0.4, k) : Wv / 2;
      return { z, x, y: 0.37 * H + 200.6 * z };
    }
    const k = smooth01(m.frontK); return { z: lerp(1.0, 1.75, k), x: Wv / 2, y: LEDGE + 34 + 56 * k };
  }
  noFront() { return this.mover.view === 'front'; }
  /** the roof seen along its length: dark, its seams running to the far edge and sliding toward us as he walks */
  ground(ctx: CanvasRenderingContext2D, sc: Scene) {
    if (this.mover.view !== 'front') return false;
    const S = sc.view.S, Wv = sc.view.Wv, f = this.frontPlace(sc), vx = Wv / 2, vy = LEDGE - 150;
    ctx.setTransform(S, 0, 0, S, 0, 0); ctx.fillStyle = '#120a0f'; ctx.fillRect(0, LEDGE - 2, Wv, H - LEDGE + 2);
    ctx.fillStyle = '#1e1219'; ctx.fillRect(0, LEDGE - 9, Wv, 9); ctx.fillStyle = 'rgba(255,190,130,0.32)'; ctx.fillRect(0, LEDGE - 9, Wv, 0.8);
    ctx.strokeStyle = 'rgba(255,190,140,0.07)'; ctx.lineWidth = 0.8; ctx.beginPath();
    for (let i = -6; i <= 6; i++) { const bx = vx + i * Wv * 0.22, t = (H - LEDGE) / (H - vy); ctx.moveTo(bx, H); ctx.lineTo(bx + (vx - bx) * t, LEDGE); }
    const off = (this.mover.ground / 60) % 1; for (let k = 0; k < 9; k++) { const u = (k + off) / 9, y = LEDGE + (H - LEDGE) * u * u; ctx.moveTo(0, y); ctx.lineTo(Wv, y); }
    ctx.stroke();
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 90 * f.z); g.addColorStop(0, `rgba(255,180,120,${0.16 + 0.2 * this.mover.face.eye})`); g.addColorStop(1, 'rgba(255,160,110,0)');
    ctx.save(); ctx.translate(f.x, f.y); ctx.scale(1, 0.22); ctx.translate(-f.x, -f.y); ctx.fillStyle = g; ctx.fillRect(f.x - 100 * f.z, f.y - 100 * f.z, 200 * f.z, 200 * f.z); ctx.restore();
    ctx.fillStyle = 'rgba(4,2,3,0.55)'; ctx.beginPath(); ctx.ellipse(f.x, f.y + 1, 22 * f.z, 3.4 * f.z, 0, 0, 7); ctx.fill();
    return true;
  }
  private drawFrontShot(ctx: CanvasRenderingContext2D, sc: Scene, dt: number) {
    const S = sc.view.S, f = this.frontPlace(sc), c = this.mover.cel, P = sc.world.P, m = this.mover, e = m.power && m.talkK >= 0 ? m.closeK : 0;
    let zH = f.z, dx: number, dy: number;
    if (e > 0.001) {
      /*
       * As his line comes, the camera pushes in to his face. Drawn around a point that slides from his middle to just
       * under his face, in the same canvas (it never grows): the zoom is exponential, so it reads as one even push.
       */
      const zC = 7.5, mid: V = [0, -95], to: V = [this.headU[0], this.headU[1] + 12], u: V = [lerp(mid[0], to[0], e), lerp(mid[1], to[1], e)];
      zH = f.z * Math.pow(zC / f.z, e); this.capFor(S, 2.4);
      const tx = lerp(f.x + u[0] * HS * f.z, f.x, e), ty = lerp(f.y + u[1] * HS * f.z, 0.5 * H, e);   // his eyes about 0.38 down, the canvas filling the frame between the bars
      this.render(this.pose, zH, dt, -1, P.rim.hero, P.rim.wrap, 1, { front: true, face: 0.12 + 0.3 * this.eye, center: u });
      dx = S * tx - this.hc.width / 2; dy = S * ty - this.hc.height / 2;
    } else {
      this.capFor(S, zH);
      const { rx, ry } = this.render(this.pose, zH, dt, -1, P.rim.hero, P.rim.wrap, 1, { front: true, face: 0.12 + 0.3 * this.eye });
      dx = S * f.x - rx; dy = S * f.y - ry;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const glow = Math.min(1.2, c.aura * 0.95 + c.charge * 0.25 + this.glowPulse * 0.35);
    if (glow > 0.01) this.silhouetteGlow(ctx, dx, dy, glow, zH);
    ctx.drawImage(this.hc, dx, dy);
    if (c.charge > 0.01) this.core(ctx, dx, dy, zH, c.charge);
    if (this.eye > 0.01) this.eyeLight(ctx, dx, dy, zH);
    if (c.flash > 0.01 || this.eye > 0.3) this.flare(ctx, dx, dy, Math.min(zH, 2.6), Math.max(c.flash, 0.22 * this.eye));
    if (e < 0.05) this.valuesDraw(ctx, S, f.x, f.y, f.z);
  }
  /** the whip pan: the frame smeared sideways for a moment as the camera swings round */
  post(ctx: CanvasRenderingContext2D, sc: Scene) {
    const w = this.mover.whip; if (Math.abs(w) < 0.02 || sc.reduced) return;
    const cv = ctx.canvas, d = Math.sign(w) * cv.width * 0.035 * Math.abs(w); ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 1; i <= 2; i++) { ctx.globalAlpha = 0.45 * Math.abs(w); ctx.drawImage(cv, d * i * 1.4, 0); }
    ctx.globalAlpha = 0.1 * Math.abs(w); ctx.fillStyle = '#ffd9b0'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.globalAlpha = 1;
  }
  /** what rose today, floating around him: each fades in on its own beat, drifts up, stays long enough to read */
  private valuesDraw(ctx: CanvasRenderingContext2D, S: number, x: number, y: number, z: number) {
    if (this.valT < 0 || !this.values.length) return;
    const spots: V[] = [[-82, -176], [80, -204], [-78, -112], [84, -136], [-74, -240], [78, -262]], W = ctx.canvas.width, m = 58 * S;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    this.values.forEach((v, i) => { const age = this.valT - i * 0.28, a = clamp(age / 0.45, 0, 1) * (1 - clamp((this.valT - 4.6) / 0.6, 0, 1)); if (a <= 0) return;
      const [ox, oy] = spots[i % spots.length], px = clamp(S * (x + ox * HS * Math.min(z, 1.4)), m, W - m), py = S * (y + oy * HS * Math.min(z, 1.4) - 10 * age - 8 * (1 - smooth01(a)));
      const [num, ...rest] = v.split(' '), fs = 17 * S, ls = 11 * S;
      ctx.globalAlpha = a; ctx.shadowColor = 'rgba(255,150,80,0.7)'; ctx.shadowBlur = 10 * S;
      ctx.font = `600 ${fs}px system-ui,sans-serif`; ctx.fillStyle = '#ffe6c6'; ctx.fillText(num, px, py);
      ctx.shadowBlur = 0; ctx.font = `500 ${ls}px system-ui,sans-serif`; ctx.fillStyle = 'rgba(255,226,196,0.72)'; ctx.fillText(rest.join(' '), px, py + fs * 0.85); });
    ctx.restore();
  }

  /**
   * His canvas is sized for how close the camera can get: small for the home, bigger when zoomed, biggest for the whole
   * won-day moment, allocated once when it starts (never mid-shot, where a new canvas would cost a frame).
   */
  private capFor(S: number, zH: number) {
    const want = this.mover.power ? 2.5 : zH > 1.1 ? 1.95 : 1.12;
    if (want !== this.zcap && zH <= want - 0.02) { this.zcap = want; this.S = 0; this.alloc(S); }
    else if (zH > this.zcap - 0.02) { this.zcap = Math.max(want, 2.5); this.S = 0; this.alloc(S); }
  }
  private alloc(S: number) {
    this.S = S; [this.hc, this.hx] = canvas(HC.w * S * HS * this.zcap, HC.h * S * HS * this.zcap);
    [this.r1, this.r1x] = canvas(this.hc.width, this.hc.height); [this.r2, this.r2x] = canvas(this.hc.width / 2, this.hc.height / 2); [this.g3, this.g3x] = canvas(this.hc.width / 3, this.hc.height / 3);
    [this.gb, this.gbx] = canvas(this.hc.width / 9, this.hc.height / 9); [this.gc, this.gcx] = canvas(this.hc.width / 22, this.hc.height / 22);
  }

  /* ---------- the won day's aura: it plays with the music ---------- */
  /**
   * Envelopes follow the music without flashing: at least 70 ms to rise and 300 ms to fall (the concept's rule).
   * Reduced motion: light only, slower and at half strength. Silence: a slow, calm breath of light.
   */
  private feel(dt: number, heroW: number) {
    const red = this.scene.reduced, fr = this.music, e = this.env, k = red ? 0.5 : 1;
    const follow = (key: keyof typeof e, v: number, att: number, rel: number) => { const tau = v > e[key] ? att : rel; e[key] += (v - e[key]) * (1 - Math.exp(-dt / tau)); };
    follow('bass', (fr?.bass ?? 0) * k, red ? 0.2 : 0.07, red ? 0.6 : 0.32); follow('level', (fr?.level ?? 0) * k, 0.12, 0.5);
    follow('mid', (fr?.mid ?? 0) * k, 0.08, 0.35); follow('high', (fr?.high ?? 0) * k, 0.07, 0.3);
    this.wonW += ((this.dayWon && !this.mover.power ? 1 : 0) - this.wonW) * (1 - Math.exp(-dt / 1.6));
    // the waves of light: they age and fade; a beat sends a new one (at most one in 0.28 s); in silence, a slow calm one
    this.waveCd -= dt; for (const w of this.waves) w.age += dt; this.waves = this.waves.filter((w) => w.age < 1.3);
    if (!red && this.wonW > 0.3 && !fr) { this.calmT += dt; if (this.calmT > 2.6) { this.calmT = 0; this.waves.push({ age: 0, a: 0.45 }); } }
    if (this.wonW < 0.02 || !fr) return;
    if (!red && (fr.beat ?? 0) > 0.2 && this.waveCd <= 0 && this.waves.length < 4) { this.waves.push({ age: 0, a: 0.5 + 0.5 * (fr.beat ?? 0) }); this.waveCd = 0.28; }
    const beat = fr.beat ?? 0;
    if (beat > 0.2) {   // a beat: a pulse of light, a breath of flame off his shoulders, the city's windows answer softly
      this.glowPulse = Math.max(this.glowPulse, beat * 0.8 * k * this.wonW); this.scene.world.beat(0.32 * beat * k * this.wonW);
      if (!red) this.puff(heroW, Math.round(4 + 8 * beat * this.wonW));
    }
    if ((fr.downbeat ?? 0) > 0 && !red && this.shock < 0) this.shock = 0.55;   // a soft ring on the roof each bar
    // highs: fine bright motes lift off him
    if (!red && this.sparks.length < 300) { let n = e.high * this.wonW * 50 * dt; const j = joints(this.pose); while (n > Math.random()) { n -= 1; const q = Math.random() < 0.5 ? headCenter(this.pose, j) : j.S0;
      this.sparks.push({ kind: 'flame', x: heroW + (q[0] + (Math.random() - 0.5) * 16) * HS, y: LEDGE + (q[1] + (Math.random() - 0.5) * 8) * HS, vx: (Math.random() - 0.5) * 20, vy: -90 - 120 * e.high, life: 0.5 + Math.random() * 0.6, age: 0, r: 0.5 + Math.random() * 0.5, seed: Math.random() * 100 }); } }
  }
  /** how strongly the won aura burns this frame */
  private wonGlow() { const e = this.env; return this.wonW * (0.42 + 0.75 * e.bass + 0.22 * e.level + 0.08 * Math.sin(this.mover.t * 1.3)); }

  /* ---------- the won-day moment ---------- */
  /** the snap (power below 1): a ring along the roof, the city answering, a breath of embers; no explosion */
  private release(heroW: number, power = 1) {
    const sc = this.scene, j = joints(this.pose), cx = heroW + j.C[0] * HS, cy = LEDGE + j.C[1] * HS, soft = power < 1, n = sc.reduced ? 20 : soft ? 40 : 150;
    sc.world.burst(this.heroX); this.shock = 0; this.beam = soft ? 0 : 1; this.beatT = 0; this.beats = 0; this.glowPulse = soft ? 0.6 : 1;
    if (!sc.reduced) this.shake.v += soft ? 16 : 48;
    if (this.wraps > 0) this.wrapGlow = 1;
    if (soft) { for (let i = 0; i < n; i++) this.sparks.push({ kind: 'flame', x: cx + (Math.random() - 0.5) * 40, y: cy + (Math.random() - 0.3) * 50, vx: (Math.random() - 0.5) * 60, vy: -50 - Math.random() * 110, life: 0.8 + Math.random() * 1.1, age: 0, r: 0.6 + Math.random() * 1.1, seed: Math.random() * 100 });
      this.kick(heroW, 1.1, 40); this.dayWon = true; this.onBurst?.(); return; }
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.9, v = 140 + Math.random() * 330;
      this.sparks.push({ kind: 'burst', x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.85, life: 1.2 + Math.random() * 1.8, age: 0, r: 0.6 + Math.random() * 1.6, seed: Math.random() * 100 }); }
    if (this.sparks.length > 420) this.sparks.splice(0, this.sparks.length - 420);
    this.kick(heroW, 2.2, 60); this.dayWon = true; this.onBurst?.();
  }
  /** a small breath of sparks on each beat */
  private puff(heroW: number, n: number) {
    const j = joints(this.pose); for (let i = 0; i < n; i++) this.sparks.push({ kind: 'flame', x: heroW + (j.C[0] + (Math.random() - 0.5) * 30) * HS, y: LEDGE + (j.C[1] + Math.random() * 20) * HS, vx: (Math.random() - 0.5) * 40, vy: -60 - Math.random() * 80, life: 0.6 + Math.random() * 0.6, age: 0, r: 0.8 + Math.random(), seed: Math.random() * 100 });
  }
  private sparkStep(d: number, heroW: number) {
    const m = this.mover, c = m.cel, j = joints(this.pose), cx = heroW + j.C[0] * HS, cy = LEDGE + (j.C[1] + 6) * HS, lim = this.scene.reduced ? 60 : 420;
    if (d > 0 && this.sparks.length < lim) {
      // charging: specks drawn in from the air around him
      let k = c.charge * (m.power && !m.power.fired ? 70 : 0) * d; while (k > Math.random()) { k -= 1; const a = Math.random() * Math.PI * 2, r = 110 + Math.random() * 90;
        this.sparks.push({ kind: 'in', x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.8, vx: 0, vy: 0, life: 2, age: 0, r: 0.5 + Math.random() * 0.9, seed: Math.random() * 100 }); }
      // the aura: flames lifting off his body
      const pts = [j.C, j.S0, j.E1, j.E2, j.W1, j.W2, j.P, j.K1, j.K2, headCenter(this.pose, j)];
      k = (c.aura * 110 + this.wonW * (34 + 90 * this.env.mid) * (this.scene.reduced ? 0 : 1)) * d; while (k > Math.random()) { k -= 1; const q = pts[Math.floor(Math.random() * pts.length)];
        this.sparks.push({ kind: 'flame', x: heroW + (q[0] + (Math.random() - 0.5) * 10) * HS, y: LEDGE + (q[1] + (Math.random() - 0.5) * 10) * HS, vx: (Math.random() - 0.5) * 30, vy: -40 - Math.random() * 70, life: 0.45 + Math.random() * 0.7, age: 0, r: 0.9 + Math.random() * 1.5, seed: Math.random() * 100 }); }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) { const s = this.sparks[i]; s.age += d; if (s.age > s.life) { this.sparks.splice(i, 1); continue; }
      if (s.kind === 'in') {   // pulled in harder the closer it gets; gone when it reaches him
        const dx = cx - s.x, dy = cy - s.y, r = Math.hypot(dx, dy) || 1, a = 900 / Math.max(0.35, r / 60); s.vx += (dx / r * a - s.vx * 1.5) * d; s.vy += (dy / r * a - s.vy * 1.5) * d; if (r < 12) { this.sparks.splice(i, 1); continue; }
      } else {   // air drag, then rising warm air and a little turbulence
        const drag = Math.exp(-d * (s.kind === 'burst' ? 2.1 : 1.2)); s.vx = s.vx * drag + noise(s.seed + s.age * 1.3, 7) * 90 * d; s.vy = s.vy * drag - (s.kind === 'burst' ? 70 : 40) * d;
      }
      s.x += s.vx * d; s.y = Math.min(LEDGE + 2, s.y + s.vy * d);
    }
  }
  private sparkDraw(ctx: CanvasRenderingContext2D, sc: Scene, behind: boolean) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const s of this.sparks) { if ((s.kind === 'flame' || (s.kind === 'burst' && s.age < 0.22)) !== behind) continue; const k = s.age / s.life, x = sc.heroX + s.x - sc.cam.x, y = s.y;
      const a = s.kind === 'in' ? Math.min(1, s.age * 3) * 0.8 : (1 - k) * (s.kind === 'burst' ? 0.95 : 0.7) * (0.75 + 0.25 * Math.sin(s.seed + s.age * 30));
      const hot = s.kind === 'flame' ? 1 - k : 1 - k * 0.7, col = s.col ?? `${255},${Math.round(150 + 90 * hot)},${Math.round(70 + 120 * hot * hot)}`;
      const r = s.r * (s.kind === 'flame' ? 1.4 - k * 0.8 : 1);
      if (s.kind === 'burst' && k < 0.5) { ctx.strokeStyle = `rgba(${col},${a * 0.6})`; ctx.lineWidth = r * 0.9; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s.vx * 0.022, y - s.vy * 0.022); ctx.stroke(); }
      ctx.fillStyle = `rgba(${col},${a})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  /** light the moment throws: a warm bloom around him, a pillar of light, a pool on the roof, and the shockwave along it */
  private light(ctx: CanvasRenderingContext2D, p: Pose, glow: number) {
    const j = joints(p), cx = this.heroX + j.C[0] * HS, cy = LEDGE + (j.C[1] + 4) * HS;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 120 + 120 * glow); g.addColorStop(0, `rgba(255,214,160,${0.38 * glow})`); g.addColorStop(0.4, `rgba(255,140,80,${0.16 * glow})`); g.addColorStop(1, 'rgba(255,110,70,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - 260, cy - 260, 520, 520);
    if (this.beam > 0.01) { const bw = 26 + 40 * (1 - this.beam); g = ctx.createLinearGradient(cx - bw, 0, cx + bw, 0); g.addColorStop(0, 'rgba(255,200,140,0)'); g.addColorStop(0.5, `rgba(255,226,180,${0.42 * this.beam})`); g.addColorStop(1, 'rgba(255,200,140,0)'); ctx.fillStyle = g; ctx.fillRect(cx - bw, -200, bw * 2, cy + 200); }
    g = ctx.createRadialGradient(cx, LEDGE, 0, cx, LEDGE, 110); g.addColorStop(0, `rgba(255,190,120,${0.42 * glow})`); g.addColorStop(1, 'rgba(255,170,110,0)'); ctx.save(); ctx.translate(cx, LEDGE); ctx.scale(1, 0.16); ctx.translate(-cx, -LEDGE); ctx.fillStyle = g; ctx.fillRect(cx - 120, LEDGE - 120, 240, 240); ctx.restore();
    if (this.shock >= 0) { const u = this.shock / 1.2, r = 20 + 300 * (1 - (1 - u) ** 3), a = (1 - u) ** 2;
      ctx.strokeStyle = `rgba(255,214,170,${0.75 * a})`; ctx.lineWidth = 3 * (1 - u) + 0.6; ctx.beginPath(); ctx.ellipse(cx, LEDGE + 2, r, r * 0.11, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,170,110,${0.3 * a})`; ctx.lineWidth = 9 * (1 - u); ctx.beginPath(); ctx.ellipse(cx, LEDGE + 2, r * 0.92, r * 0.1, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  /** the aura hugging his outline: his own silhouette, tinted, blurred and slightly larger, added behind him */
  /**
   * His aura: light radiating off him, not copies of him. His shape, tinted and blurred soft (drawn small, then scaled up
   * smooth), sits just around him as a halo; each beat sends a wave of the same soft light outward from his chest that
   * grows and thins as it goes. All of it scaled about his chest, so it spreads from him evenly.
   */
  private silhouetteGlow(ctx: CanvasRenderingContext2D, dx: number, dy: number, glow: number, z: number) {
    void z; const g = this.g3x, w = this.g3.width, h = this.g3.height;
    g.globalCompositeOperation = 'copy'; g.drawImage(this.hc, 0, 0, w, h);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = this.look.aura ? `rgb(${rgbOf(this.look.aura)})` : 'rgb(255,170,90)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    // two softnesses: near (a ninth of the size) and far (a twenty-second), both drawn back up smooth; no offset copies of him
    const b = this.gbx; b.globalCompositeOperation = 'copy'; b.imageSmoothingQuality = 'high'; b.drawImage(this.g3, 0, 0, this.gb.width, this.gb.height); b.globalCompositeOperation = 'source-over';
    const fb = this.gcx; fb.globalCompositeOperation = 'copy'; fb.imageSmoothingQuality = 'high'; fb.drawImage(this.gb, 0, 0, this.gc.width, this.gc.height); fb.globalCompositeOperation = 'source-over';
    const W = this.hc.width, Hh = this.hc.height, cx = dx + this.chestPt[0], cy = dy + this.chestPt[1];
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const at = (img: HTMLCanvasElement, s: number, a: number) => { if (a < 0.005) return; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(img, cx - (cx - dx) * s, cy - (cy - dy) * s, W * s, Hh * s); };
    at(this.gb, 1, glow * 0.7); at(this.gc, 1.02, glow * (0.5 + 0.25 * this.env.bass * this.wonW));
    // a beat's wave: the far glow swells a little and thins, so the light seems to roll off him and away
    for (const wv of this.waves) { const k = wv.age / 1.3, out = 1 - (1 - k) ** 3; at(this.gc, 1.03 + 0.16 * out, glow * wv.a * 0.55 * (1 - k) ** 1.6); }
    ctx.restore();
  }
  /** something in him: a warm light in his chest that grows toward the beat */
  private core(ctx: CanvasRenderingContext2D, dx: number, dy: number, z: number, k: number) {
    const [cx0, cy0] = this.chestPt, x = dx + cx0, y = dy + cy0, S = this.S * z * HS;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, (6 + 16 * k) * S); g.addColorStop(0, `rgba(255,226,180,${0.55 * k})`); g.addColorStop(0.35, `rgba(255,160,90,${0.22 * k})`); g.addColorStop(1, 'rgba(255,120,70,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 24 * S, y - 24 * S, 48 * S, 48 * S);
    ctx.restore();
  }
  /** a thin horizontal streak of light through the eye, as a lens catches it */
  private flare(ctx: CanvasRenderingContext2D, dx: number, dy: number, z: number, a: number) {
    const x = dx + (this.eyePt2 ? (this.eyePt[0] + this.eyePt2[0]) / 2 : this.eyePt[0]), y = dy + this.eyePt[1], S = this.S * z * HS, L = 70 * S * (0.6 + 0.4 * a);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(x - L, 0, x + L, 0);
    g.addColorStop(0, 'rgba(255,190,130,0)'); g.addColorStop(0.5, `rgba(255,232,200,${0.5 * a})`); g.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = g; ctx.fillRect(x - L, y - 0.5 * S, 2 * L, 1 * S); ctx.restore();
  }
  /** the eye: a slit of light that cuts the dark head, with a small halo */
  private eyeLight(ctx: CanvasRenderingContext2D, dx: number, dy: number, z: number, pt = this.eyePt): void {
    if (pt === this.eyePt && this.eyePt2) this.eyeLight(ctx, dx, dy, z, this.eyePt2);
    const [ex, ey, tx, ty] = pt, x = dx + ex, y = dy + ey, a = Math.atan2(ty - ey, tx - ex), S = this.S * z * HS, br = this.mover.face.brow;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, 9 * S); g.addColorStop(0, `rgba(255,214,160,${0.55 * this.eye})`); g.addColorStop(1, 'rgba(255,160,90,0)'); ctx.fillStyle = g; ctx.fillRect(x - 9 * S, y - 9 * S, 18 * S, 18 * S);
    ctx.translate(x, y); ctx.rotate(a - 0.18 * br); ctx.fillStyle = `rgba(255,244,222,${this.eye})`; ctx.beginPath(); ctx.ellipse(0.4 * S, 0, 1.9 * S, (0.75 - 0.3 * br) * S, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  /** him on his own canvas: the silhouette, the cloth, sky on his upper planes, a crisp rim and a soft wrap of light */
  /**
   * opts.center: a point on him (his own units, feet at 0,0) to put in the middle of the canvas, for close-ups where
   * the whole body won't fit at that size. opts.face: how much warm light falls on his face (0 to 1): a broad band on
   * the edges that face forward, strongest at the head, so the profile, brow, nose, lips and jaw read.
   */
  private render(p: Pose, z: number, dt: number, side: number, rimCol: string, wrapCol: string, rimA: number, opts: { center?: V; face?: number; front?: boolean } = {}) {
    const k = this.S * HS * z, rx = opts.center ? this.hc.width / 2 - opts.center[0] * k : HC.rx * k, ry = opts.center ? this.hc.height * 0.5 - opts.center[1] * k : HC.ry * k, toU = (d: DOMPoint): V => [(d.x - rx) / k, (d.y - ry) / k], hx = this.hx, hc = this.hc, m = this.mover;
    hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, hc.width, hc.height); hx.setTransform(k, 0, 0, k, rx, ry);
    const fit: Outfit = { ...this.look, sway: clamp(m.v / JOG_V, 0, 1.4) * 7 + m.a * 0.004 }, pts = opts.front ? drawHeroFront(hx, p, m.soft, fit) : drawHero(hx, p, m.soft, fit); this.eyePt = [pts.eye.x, pts.eye.y, pts.eyeTip.x, pts.eyeTip.y];
    const p2 = pts as { eye2?: DOMPoint; eyeTip2?: DOMPoint }; this.eyePt2 = p2.eye2 && p2.eyeTip2 ? [p2.eye2.x, p2.eye2.y, p2.eyeTip2.x, p2.eyeTip2.y] : null; this.chestPt = [pts.C.x * 0.62 + pts.P.x * 0.38, pts.C.y * 0.62 + pts.P.y * 0.38];
    if (this.wraps > 0 && !opts.front) {   // ember wraps on both wrists: cloth bands just above the hands, lit as they appear
      const jw = joints(p); hx.lineCap = 'round';
      for (const [E, Wr] of [[jw.E2, jw.W2], [jw.E1, jw.W1]] as const) { const a0: V = [Wr[0] + (E[0] - Wr[0]) * 0.06, Wr[1] + (E[1] - Wr[1]) * 0.06], a1: V = [Wr[0] + (E[0] - Wr[0]) * 0.34, Wr[1] + (E[1] - Wr[1]) * 0.34];
        hx.strokeStyle = `rgba(${Math.round(120 + 135 * this.wrapGlow)},${Math.round(58 + 150 * this.wrapGlow)},${Math.round(36 + 110 * this.wrapGlow)},${this.wraps})`; hx.lineWidth = 4.3; hx.beginPath(); hx.moveTo(a0[0], a0[1]); hx.lineTo(a1[0], a1[1]); hx.stroke();
        hx.strokeStyle = `rgba(40,16,14,${0.6 * this.wraps})`; hx.lineWidth = 0.5; for (const u of [0.4, 0.7]) { const q: V = [a0[0] + (a1[0] - a0[0]) * u, a0[1] + (a1[1] - a0[1]) * u], nx = -(a1[1] - a0[1]), ny = a1[0] - a0[0], nl = Math.hypot(nx, ny) || 1; hx.beginPath(); hx.moveTo(q[0] - nx / nl * 2.2, q[1] - ny / nl * 2.2); hx.lineTo(q[0] + nx / nl * 2.2, q[1] + ny / nl * 2.2); hx.stroke(); } }
    } const pin = toU(pts.knot), head = toU(pts.head), C = toU(pts.C), P = toU(pts.P); if (opts.front) this.headU = head;
    if (!this.tailsInit) { for (const t of this.tails) t.ch.p.forEach((q, i) => { q.x = q.px = pin[0] - i * 2.6; q.y = q.py = pin[1] + i * 1.6; }); this.tailsInit = true; }
    const tt = m.t, air: V = [-95 - 90 * Math.max(0, noise(tt * 0.45, 9)) - 30 * noise(tt * 1.7, 10) - m.v, -12 * noise(tt * 0.9, 11) - 10];
    const n = Math.max(1, Math.ceil(dt * 240)), h = Math.max(1e-4, dt / n);
    const tailCol = this.look.band && !this.look.hood ? shade(this.look.band, 0.2) : '#0e080c';
    for (const t of this.tails) { for (let i = 0; i < n && dt > 0; i++) stepChain(t.ch, pin, h, air, m.a, [[head, 11.5]], [[C, P, 12.5]]); hx.fillStyle = tailCol; strip(hx, t.ch.p, t.w, 1.4); }
    const sp = (pts as { scarfPin?: DOMPoint }).scarfPin;
    if (this.look.scarf && sp) {   // the scarf's tail: the same cloth physics as the headband, heavier, from the back of the neck
      const sPin = toU(sp); if (!this.scarfInit) { this.scarfCh.p.forEach((q, i) => { q.x = q.px = sPin[0] - i * 2.8; q.y = q.py = sPin[1] + i * 1.2; }); this.scarfInit = true; }
      for (let i = 0; i < n && dt > 0; i++) stepChain(this.scarfCh, sPin, h, air, m.a, [[head, 11.5]], [[C, P, 12.5]]); hx.fillStyle = shade(this.look.scarf); strip(hx, this.scarfCh.p, 5.2, 2.2);
    } else this.scarfInit = false;
    hx.setTransform(1, 0, 0, 1, 0, 0); hx.globalCompositeOperation = 'source-atop';
    const g = hx.createLinearGradient(0, ry - 170 * k, 0, ry); g.addColorStop(0, 'rgba(110,90,160,0.16)'); g.addColorStop(1, 'rgba(40,20,40,0)'); hx.fillStyle = g; hx.fillRect(0, 0, hc.width, hc.height);
    const zr = Math.min(z, 2.6), d1 = 1.1 * this.S * zr, d2 = 3.2 * this.S * zr,   // rim widths stop growing past a medium shot: close up they'd read as a second silhouette
    r1 = this.r1, r1x = this.r1x, r2 = this.r2, r2x = this.r2x, w2 = r2.width, h2 = r2.height;
    r1x.globalCompositeOperation = 'copy'; r1x.drawImage(hc, 0, 0); r1x.globalCompositeOperation = 'source-in'; r1x.fillStyle = rimCol; r1x.fillRect(0, 0, hc.width, hc.height);
    r1x.globalCompositeOperation = 'destination-out'; r1x.drawImage(hc, -side * d1, 0.35 * d1);
    hx.globalAlpha = rimA; hx.drawImage(r1, 0, 0);
    r2x.globalCompositeOperation = 'copy'; r2x.drawImage(hc, 0, 0, w2, h2); r2x.globalCompositeOperation = 'source-in'; r2x.fillStyle = wrapCol; r2x.fillRect(0, 0, w2, h2);
    r2x.globalCompositeOperation = 'destination-out'; r2x.drawImage(hc, -side * d2 / 2, 0.35 * d2 / 2, w2, h2);
    r2x.globalCompositeOperation = 'destination-in'; r2x.drawImage(hc, 0, 0, w2, h2);
    hx.globalAlpha = 0.22 * rimA; hx.drawImage(r2, 0, 0, hc.width, hc.height); hx.globalAlpha = 1; hx.globalCompositeOperation = 'source-over';
    const fl = opts.face ?? 0;
    if (fl > 0.01) {   // light on the face: a wide forward-facing band, softened, kept to the head and neck
      const dF = 3.4 * this.S * Math.min(z, 2.6);
      r2x.globalCompositeOperation = 'copy'; r2x.drawImage(hc, 0, 0, w2, h2); r2x.globalCompositeOperation = 'source-in'; r2x.fillStyle = 'rgb(255,196,150)'; r2x.fillRect(0, 0, w2, h2);
      r2x.globalCompositeOperation = 'destination-out'; r2x.drawImage(hc, -dF / 2, -0.15 * dF / 2, w2, h2);
      r2x.globalCompositeOperation = 'destination-in'; r2x.drawImage(hc, 0, 0, w2, h2);
      const hd = pts.head, R0 = 26 * k / 2, gm = r2x.createRadialGradient(hd.x / 2 + 4 * k / 2, hd.y / 2 + 2 * k / 2, 0, hd.x / 2 + 4 * k / 2, hd.y / 2 + 2 * k / 2, R0);
      gm.addColorStop(0, 'rgba(0,0,0,1)'); gm.addColorStop(0.55, 'rgba(0,0,0,0.6)'); gm.addColorStop(1, 'rgba(0,0,0,0)'); r2x.fillStyle = gm; r2x.fillRect(0, 0, w2, h2);
      r2x.globalCompositeOperation = 'source-over';
      hx.globalCompositeOperation = 'source-atop'; hx.globalAlpha = Math.min(1, fl * 0.85); hx.drawImage(r2, 0, 0, hc.width, hc.height);
      // the planes of the face catching the light: cheekbone and brow, very faint
      const ck = pts.cheek, g2 = hx.createRadialGradient(ck.x, ck.y, 0, ck.x, ck.y, 4.2 * k); g2.addColorStop(0, `rgba(255,190,140,${0.22 * fl})`); g2.addColorStop(1, 'rgba(255,190,140,0)');
      hx.globalAlpha = 1; hx.fillStyle = g2; hx.fillRect(ck.x - 5 * k, ck.y - 5 * k, 10 * k, 10 * k); hx.globalCompositeOperation = 'source-over';
    }
    return { rx, ry };
  }
  /** dust: kicked up by footstrikes, the roll and landings; slowed by the air, settling under gravity */
  private kick(worldX: number, power: number, spread: number) {
    const n = Math.round(5 + 9 * power);
    for (let i = 0; i < n && this.dust.length < 160; i++) this.dust.push({ x: worldX + (Math.random() - 0.5) * spread, y: LEDGE - Math.random() * 2, vx: -(20 + Math.random() * 70) * power + (Math.random() - 0.5) * 30, vy: -(12 + Math.random() * 45) * power, life: 0.7 + Math.random() * 0.9, age: 0, r: 0.5 + Math.random() * 1.2 });
  }
  private dustStep(dt: number) {
    for (let i = this.dust.length - 1; i >= 0; i--) { const d = this.dust[i]; d.age += dt; if (d.age > d.life) { this.dust.splice(i, 1); continue; }
      const k = Math.exp(-dt * 3.2); d.vx *= k; d.vy = d.vy * k + 70 * dt; d.x += d.vx * dt; d.y = Math.min(LEDGE, d.y + d.vy * dt); }
  }
  private aura(ctx: CanvasRenderingContext2D, p: Pose, fz: number) {
    const j = joints(p), cx = this.heroX + j.C[0] * HS, cy = LEDGE + (j.C[1] + 8) * HS, pulse = 0.85 + 0.15 * Math.sin(this.mover.t * 1.6);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 95 * pulse); g.addColorStop(0, `rgba(255,210,150,${0.42 * fz})`); g.addColorStop(0.45, `rgba(255,150,90,${0.17 * fz})`); g.addColorStop(1, 'rgba(255,120,80,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - 100, cy - 100, 200, 200);
    g = ctx.createRadialGradient(cx, LEDGE, 0, cx, LEDGE, 60); g.addColorStop(0, `rgba(255,190,120,${0.18 * fz})`); g.addColorStop(1, 'rgba(255,190,120,0)'); ctx.fillStyle = g; ctx.fillRect(cx - 60, LEDGE - 20, 120, 40);
    ctx.restore();
  }
  private motesDraw(ctx: CanvasRenderingContext2D, p: Pose, fz: number) {
    const j = joints(p), cx = this.heroX + j.P[0] * HS, t = this.mover.t; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const m of this.motes) { const k = ((t * m.s + m.y) % 120) / 120, x = cx + Math.cos(m.a + t * 0.3) * m.r * m.z, y = LEDGE - 10 - k * 150, a = fz * Math.sin(k * Math.PI) * 0.8;
      ctx.fillStyle = `rgba(255,214,160,${a})`; ctx.beginPath(); ctx.arc(x, y, 1.15 * m.z, 0, 7); ctx.fill(); }
    ctx.restore();
  }
}
