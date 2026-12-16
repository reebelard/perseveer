/**
 * The hero on screen: his motion (hero.ts) drawn on his own small canvas every frame, lit on the side facing the
 * light, with his headband cloth, the dust he kicks up, contact shadows under his soles, and a camera that follows him
 * like someone filming (it leads a little and trails his starts and stops). Plugs into the scene as its HeroHook.
 */
import { type V, LEDGE, clamp, lerp, smooth01, canvas } from './paint';
import { Spring, noise, G } from './physics';
import { Mover, drawHero, joints, type Pose } from './hero';
import type { Scene, HeroHook } from './scene';

const HS = 1.18;                                   // the hero's scale on screen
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

export class HeroView implements HeroHook {
  mover = new Mover(); pose: Pose; tails = [{ ch: mkChain(7, 3.1), w: 4.4 }, { ch: mkChain(6, 3.0), w: 3.8 }]; tailsInit = false;
  dust: Mote[] = []; camX = new Spring(0, 1.1, 0.92); shake = new Spring(0, 7, 0.3); heroX = 0;
  private hc!: HTMLCanvasElement; private hx!: CanvasRenderingContext2D; private r1!: HTMLCanvasElement; private r1x!: CanvasRenderingContext2D; private r2!: HTMLCanvasElement; private r2x!: CanvasRenderingContext2D; private S = 0;
  motes = Array.from({ length: 26 }, (_, i) => ({ a: (i / 26) * Math.PI * 2, r: 30 + (i * 37) % 50, y: (i * 53) % 120, s: 6 + (i * 13) % 9, z: 0.6 + ((i * 7) % 10) / 20 }));

  constructor(public scene: Scene) { this.mover.reduced = scene.reduced; this.pose = this.mover.last; scene.hero = this; }

  step(dt: number) {
    const sc = this.scene, m = this.mover, ts = m.timeScale, d = dt * ts;
    this.pose = m.step(d);
    // the camera follows like someone filming: it leads him a little and trails his starts and stops
    const heroW = m.ground * HS;
    if (sc.reduced) this.camX.x = heroW; else this.camX.step(heroW + 0.2 * m.v * HS, d);
    sc.cam.x = this.camX.x; this.heroX = sc.heroX + clamp(heroW - sc.cam.x, -70, 90);
    for (const ev of m.events) { const wx = heroW + ev.x * HS; if (ev.kind === 'step') this.kick(wx, 0.55 * ev.power, 6); else if (ev.kind === 'dust') this.kick(wx, ev.power, 14); else { this.kick(wx, ev.power * 1.3, 26); if (!sc.reduced) this.shake.v += 22 * ev.power; } }
    this.dustStep(d); this.shake.step(0, d);
    const fz = m.floatW; sc.cam.zoom += ((sc.reduced ? 0 : 0.075 * smooth01(fz)) - sc.cam.zoom) * (1 - Math.exp(-d * 2.2));
    sc.cam.focus = [this.heroX + 10, LEDGE - 100]; sc.cam.dim = smooth01(fz); sc.cam.y = sc.reduced ? 0 : this.shake.x * 0.6;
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
    w.layerT(ctx, sc.cam, 1);
    // contact shadows: dark where a sole meets the ledge, fading as the foot lifts
    if (!p.rot) for (const [A, ft] of [[j.A1, p.ft1], [j.A2, p.ft2]] as const) { const hgt = -(A[1] + 6.2) - Math.max(0, -ft) * 0.12; if (hgt > 12) continue; const a = 0.6 * (1 - Math.max(0, hgt) / 12);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(5,2,4,${a})`); g.addColorStop(1, 'rgba(5,2,4,0)');
      ctx.save(); ctx.translate(heroX + (A[0] + 4) * HS, LEDGE + 0.4); ctx.scale(10 * HS * (1 + Math.max(0, hgt) / 16), 2.2); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore(); }
    const fz = this.mover.floatW; if (fz > 0.01) this.aura(ctx, p, fz);
    const zH = 1 + sc.cam.zoom, side = heroX < P.light[0] + sc.view.ox ? 1 : -1, { rx, ry } = this.render(p, zH, dt, side, P.rim.hero, P.rim.wrap, P.sun ? 1 : 0.6);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const [fx, fy] = sc.cam.focus; ctx.drawImage(this.hc, S * (fx + (heroX - fx) * zH) - rx, S * (fy + (LEDGE - fy) * zH + sc.cam.y) - ry);
    w.layerT(ctx, sc.cam, 1);
    if (this.dust.length) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const tint = P.sun ? '255,186,132' : '170,170,220';
      for (const d of this.dust) { const k = d.age / d.life, a = (P.sun ? 0.42 : 0.25) * Math.sin(Math.PI * Math.min(1, k * 1.6)) * (1 - k), x = sc.heroX + d.x - sc.cam.x;
        ctx.fillStyle = `rgba(${tint},${a})`; ctx.beginPath(); ctx.arc(x, d.y, d.r * (1 + k * 1.5), 0, 7); ctx.fill(); } ctx.restore(); }
    if (fz > 0.01) this.motesDraw(ctx, p, fz);
  }

  private alloc(S: number) {
    this.S = S; [this.hc, this.hx] = canvas(HC.w * S * HS * 1.12, HC.h * S * HS * 1.12);
    [this.r1, this.r1x] = canvas(this.hc.width, this.hc.height); [this.r2, this.r2x] = canvas(this.hc.width / 2, this.hc.height / 2);
  }
  /** him on his own canvas: the silhouette, the cloth, sky on his upper planes, a crisp rim and a soft wrap of light */
  private render(p: Pose, z: number, dt: number, side: number, rimCol: string, wrapCol: string, rimA: number) {
    const k = this.S * HS * z, rx = HC.rx * k, ry = HC.ry * k, toU = (d: DOMPoint): V => [(d.x - rx) / k, (d.y - ry) / k], hx = this.hx, hc = this.hc, m = this.mover;
    hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, hc.width, hc.height); hx.setTransform(k, 0, 0, k, rx, ry);
    const pts = drawHero(hx, p, m.soft), pin = toU(pts.knot), head = toU(pts.head), C = toU(pts.C), P = toU(pts.P);
    if (!this.tailsInit) { for (const t of this.tails) t.ch.p.forEach((q, i) => { q.x = q.px = pin[0] - i * 2.6; q.y = q.py = pin[1] + i * 1.6; }); this.tailsInit = true; }
    const tt = m.t, air: V = [-95 - 90 * Math.max(0, noise(tt * 0.45, 9)) - 30 * noise(tt * 1.7, 10) - m.v, -12 * noise(tt * 0.9, 11) - 10];
    const n = Math.max(1, Math.ceil(dt * 240)), h = Math.max(1e-4, dt / n);
    for (const t of this.tails) { for (let i = 0; i < n && dt > 0; i++) stepChain(t.ch, pin, h, air, m.a, [[head, 11.5]], [[C, P, 12.5]]); hx.fillStyle = '#0e080c'; strip(hx, t.ch.p, t.w, 1.4); }
    hx.setTransform(1, 0, 0, 1, 0, 0); hx.globalCompositeOperation = 'source-atop';
    const g = hx.createLinearGradient(0, ry - 170 * k, 0, ry); g.addColorStop(0, 'rgba(110,90,160,0.16)'); g.addColorStop(1, 'rgba(40,20,40,0)'); hx.fillStyle = g; hx.fillRect(0, 0, hc.width, hc.height);
    const d1 = 1.1 * this.S * z, d2 = 3.2 * this.S * z, r1 = this.r1, r1x = this.r1x, r2 = this.r2, r2x = this.r2x, w2 = r2.width, h2 = r2.height;
    r1x.globalCompositeOperation = 'copy'; r1x.drawImage(hc, 0, 0); r1x.globalCompositeOperation = 'source-in'; r1x.fillStyle = rimCol; r1x.fillRect(0, 0, hc.width, hc.height);
    r1x.globalCompositeOperation = 'destination-out'; r1x.drawImage(hc, -side * d1, 0.35 * d1);
    hx.globalAlpha = rimA; hx.drawImage(r1, 0, 0);
    r2x.globalCompositeOperation = 'copy'; r2x.drawImage(hc, 0, 0, w2, h2); r2x.globalCompositeOperation = 'source-in'; r2x.fillStyle = wrapCol; r2x.fillRect(0, 0, w2, h2);
    r2x.globalCompositeOperation = 'destination-out'; r2x.drawImage(hc, -side * d2 / 2, 0.35 * d2 / 2, w2, h2);
    r2x.filter = `blur(${0.8 * this.S * z}px)`; r2x.globalCompositeOperation = 'copy'; r2x.drawImage(r2, 0, 0); r2x.filter = 'none';
    r2x.globalCompositeOperation = 'destination-in'; r2x.drawImage(hc, 0, 0, w2, h2);
    hx.globalAlpha = 0.22 * rimA; hx.drawImage(r2, 0, 0, hc.width, hc.height); hx.globalAlpha = 1; hx.globalCompositeOperation = 'source-over';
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
