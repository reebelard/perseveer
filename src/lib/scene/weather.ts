/**
 * Weather and season details over the world (Phase 6, variety). Scenery only, never a reward.
 * Kept cheap for the phone: rain is one stroked path of streaks, fog is three pre-drawn bands that drift, wind is a
 * dozen leaves, haze is one gradient. The festive season puts diyas on the ledge, flickering.
 */
import type { Weather, Season } from './director';
import { H, LEDGE, canvas, rgba } from './paint';
import type { Scene } from './scene';

interface Drop { x: number; y: number; v: number; l: number }
interface Leaf { x: number; y: number; vx: number; vy: number; r: number; s: number }

export class WeatherLayer {
  kind: Weather = 'clear'; season: Season = 'winter';
  private drops: Drop[] = []; private leaves: Leaf[] = []; private fogBand: HTMLCanvasElement | null = null; private t = 0;
  set(kind: Weather, season: Season) {
    this.kind = kind; this.season = season; this.drops = []; this.leaves = [];
    const n = kind === 'rain' ? 150 : kind === 'drizzle' ? 55 : 0;
    for (let i = 0; i < n; i++) this.drops.push({ x: Math.random() * 1200, y: Math.random() * H, v: (kind === 'rain' ? 900 : 520) * (0.8 + Math.random() * 0.4), l: kind === 'rain' ? 16 + Math.random() * 12 : 7 + Math.random() * 6 });
    if (kind === 'wind') for (let i = 0; i < 12; i++) this.leaves.push({ x: Math.random() * 1200, y: 300 + Math.random() * 400, vx: 60 + Math.random() * 70, vy: 0, r: 2.2 + Math.random() * 1.6, s: Math.random() * 10 });
    if (kind === 'fog' && !this.fogBand) { const [c, x] = canvas(512, 96), g = x.createLinearGradient(0, 0, 0, 96);
      g.addColorStop(0, 'rgba(220,222,232,0)'); g.addColorStop(0.5, 'rgba(220,222,232,0.55)'); g.addColorStop(1, 'rgba(220,222,232,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 96); this.fogBand = c; }
  }
  draw(ctx: CanvasRenderingContext2D, sc: Scene, dt: number) {
    this.t += dt; const S = sc.view.S, W = sc.view.Wv, k = this.kind, night = sc.mood === 'night' || sc.mood === 'blue';
    ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
    if (this.season === 'festive') this.diyas(ctx, sc);
    if (k === 'haze') { const g = ctx.createLinearGradient(0, LEDGE, 0, 260); g.addColorStop(0, 'rgba(255,196,140,0.16)'); g.addColorStop(1, 'rgba(255,196,140,0)'); ctx.fillStyle = g; ctx.fillRect(0, 260, W, LEDGE - 260); }
    if (k === 'fog' && this.fogBand) {
      ctx.globalAlpha = night ? 0.35 : 0.55;
      for (const [y, h, sp, o] of [[470, 120, 6, 0], [560, 140, 10, 170], [640, 90, 15, 330]] as const) {
        const w = 512 * 2.2, x0 = -((this.t * sp + o) % w); for (let x = x0; x < W; x += w) ctx.drawImage(this.fogBand, x, y, w, h); }
      ctx.globalAlpha = 1; ctx.fillStyle = night ? 'rgba(120,126,150,0.08)' : 'rgba(210,212,222,0.1)'; ctx.fillRect(0, 0, W, H);
    }
    if (this.drops.length) {
      ctx.strokeStyle = night ? 'rgba(170,184,220,0.32)' : 'rgba(225,230,240,0.34)'; ctx.lineWidth = k === 'rain' ? 1 : 0.7; ctx.beginPath();
      for (const d of this.drops) { d.y += d.v * dt; d.x -= d.v * 0.18 * dt; if (d.y > H) { d.y = -20; d.x = Math.random() * (W + 200); } ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.18, d.y - d.l); }
      ctx.stroke();
      if (k === 'rain') { ctx.fillStyle = night ? 'rgba(20,24,40,0.12)' : 'rgba(60,66,80,0.1)'; ctx.fillRect(0, 0, W, H); }
    }
    if (this.leaves.length) {
      ctx.fillStyle = '#120a0e';
      for (const l of this.leaves) { l.x += l.vx * dt; l.vy = Math.sin(this.t * 2 + l.s) * 26; l.y += l.vy * dt; if (l.x > W + 20) { l.x = -20; l.y = 300 + Math.random() * 400; }
        ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(this.t * 3 + l.s); ctx.beginPath(); ctx.ellipse(0, 0, l.r * 1.8, l.r, 0, 0, 7); ctx.fill(); ctx.restore(); }
    }
    ctx.restore();
  }
  /** Deepavali season: small lamps along the ledge, each flickering on its own */
  private diyas(ctx: CanvasRenderingContext2D, sc: Scene) {
    ctx.save(); sc.world.layerT(ctx, sc.cam, 1);
    for (let i = 0; i < 9; i++) { const x = 30 + i * 118 + (i % 2) * 34, y = LEDGE - 2, f = 0.75 + 0.25 * Math.sin(this.t * (7 + i) + i * 1.7);
      const g = ctx.createRadialGradient(x, y - 4, 0, x, y - 4, 16 * f); g.addColorStop(0, rgba('#ffb45a', 0.55 * f)); g.addColorStop(1, rgba('#ff8a3a', 0)); ctx.fillStyle = g; ctx.fillRect(x - 18, y - 22, 36, 30);
      ctx.fillStyle = '#2a140e'; ctx.beginPath(); ctx.ellipse(x, y, 4.4, 2, 0, 0, Math.PI); ctx.fill();
      ctx.fillStyle = rgba('#ffd27a', 0.95); ctx.beginPath(); ctx.ellipse(x, y - 3.4 - f, 1.2, 2.8 * f, 0, 0, 7); ctx.fill(); }
    ctx.restore();
  }
}
