/**
 * What he wears (Phase D): scarf, coat with tails that move like cloth, hood, hand wraps, headband with tails, shoes,
 * an aura style, a trail for his steps and a prop on his roof. Each tier adds one layer to everything below it:
 * Uncommon a coloured trim, Rare a tinted rim light, Epic drifting particles, Legendary a burning tail and a steady
 * aura, Mythic glowing eyes and a turning sigil, Ascendant warm rays, AURA a world that cracks with light.
 */
import { g, add, dir, lerp, clamp, hash, rgba, mixc, limb, dot, chain, stepChain, type Chain, type Sk, type Pal, type V, STRIKER as B } from './engine';
import type { Item, Slot } from '../econ/econ';

export type Look = Partial<Record<Slot, Item>>;
export interface Gear { coatA: Chain; coatB: Chain; band: Chain; sparks: { x: number; y: number; vx: number; vy: number; a: number; c: string }[]; bag: { x: number; v: number } }
export const gear = (): Gear => ({ coatA: chain(9, 4.6), coatB: chain(6, 4), band: chain(4, 3), sparks: [], bag: { x: 0, v: 0 } });
export const topTier = (l: Look) => Math.max(-1, ...Object.values(l).map((i) => i?.tier ?? -1));
/** an item's colour as it sits on a silhouette in this realm: strong on bone (Void), muted against a backlit sky */
export const tone = (P: Pal, c: string, k = 0.6) => (P.realm === 'void' || P.realm === 'aura' ? c : P.ink ? mixc(P.fig, c, 0.8) : mixc(P.fig, c, k));

export function stepGear(G: Gear, sk: Sk, look: Look, dt: number, wind: number, facing: number) {
  const back = (v: V, dx: number): V => [v[0] - dx * facing, v[1]];
  if (look.coat) { stepChain(G.coatA, back(add(sk.P, [0, 1], 0), 5), dt, [wind, 0], 700, 4); stepChain(G.coatB, back(add(sk.P, [0, 1], 2), 1), dt, [wind * 0.8, 0], 700, 4); }
  if (look.band) { const hb = back(add(sk.Hc, dir(sk.rot + 100), 0), 7 * B.hs); stepChain(G.band, [hb[0], sk.Hc[1] - 3], dt, [wind * 1.2, -60], 500, 3); }
  // sparks drift up and fade
  for (let i = G.sparks.length - 1; i >= 0; i--) { const s = G.sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy -= 8 * dt; s.a -= dt * 0.7; if (s.a <= 0) G.sparks.splice(i, 1); }
}
function ribbon(ch: Chain, col: string, w0: number, w1: number, burn?: string) {
  const ctx = g(), p = ch.p, n = p.length, L: V[] = [], R: V[] = [];
  for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, w = lerp(w0, w1, i / (n - 1)) / 2; L.push([p[i].x - (dy / d) * w, p[i].y + (dx / d) * w]); R.push([p[i].x + (dy / d) * w, p[i].y - (dx / d) * w]); }
  if (burn) { const gr = ctx.createLinearGradient(p[0].x, p[0].y, p[n - 1].x, p[n - 1].y); gr.addColorStop(0, col); gr.addColorStop(0.6, col); gr.addColorStop(1, burn); ctx.fillStyle = gr; } else ctx.fillStyle = col;
  ctx.beginPath(); L.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]); ctx.closePath(); ctx.fill();
}
/** behind the body: coat tails, headband tails, a hood's back */
export function drawBehind(G: Gear, sk: Sk, look: Look, P: Pal, t: number) {
  const top = topTier(look);
  if (look.coat) { const c = tone(P, look.coat.color, 0.45), burn = look.coat.tier >= 6 ? '#ffb347' : undefined; ribbon(G.coatA, c, 11, 4, burn); ribbon(G.coatB, mixc(c, P.fig, 0.3), 8, 3); if (burn) emit(G, G.coatA.p[G.coatA.p.length - 1], '#ffb347', t, 0.6); }
  if (look.band) ribbon(G.band, tone(P, look.band.color, 0.75), 2.6, 1);
  if (top >= 3) { const src = look.scarf ? null : look.coat ? G.coatA.p[G.coatA.p.length - 1] : null; if (src) emit(G, src, look.coat!.color, t, 0.25); }
}
function emit(G: Gear, at: { x: number; y: number }, c: string, t: number, rate: number) { if (hash(t * 97.3) < rate && G.sparks.length < 60) G.sparks.push({ x: at.x, y: at.y, vx: (hash(t * 13) - 0.5) * 14, vy: -8 - hash(t * 7) * 12, a: 1, c }); }
/** the scarf's colour and its tail (the scarf itself is drawn by the figure, under the torso) */
export function scarfStyle(look: Look, P: Pal): { col: string; burn?: string } {
  const s = look.scarf; if (!s) return { col: P.fig };
  return { col: tone(P, s.color, 0.7), burn: s.tier >= 4 ? (s.tier >= 6 ? '#ffe1a6' : '#ff8a3d') : undefined };
}
/** over the body: sleeves and coat front, wraps, shoes, the headband, the hood */
export function drawOver(G: Gear, sk: Sk, look: Look, P: Pal) {
  const ctx = g();
  if (look.coat) { const c = tone(P, look.coat.color, 0.45); ctx.fillStyle = c; limb(sk.S0, sk.E1, B.aw[0] + 1.6, B.aw[1] + 1.2, B.aw[2] + 1.4); limb(sk.P, sk.C, B.pw + 2, (B.pw + B.cw) / 2 + 1.5, B.cw + 1.5, 0.1);
    if (look.coat.tier >= 1) { ctx.strokeStyle = rgba(look.coat.color, 0.9); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(sk.C[0] + 3, sk.C[1] + 1); ctx.lineTo(sk.P[0] + 4, sk.P[1] - 1); ctx.stroke(); } }
  if (look.wraps) { const c = tone(P, look.wraps.color, 0.8); ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    for (const [E, H] of [[sk.E1, sk.H1], [sk.E2, sk.H2]] as const) { const dx = H[0] - E[0], dy = H[1] - E[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; for (const f of [0.66, 0.78, 0.9]) { const x = E[0] + dx * f, y = E[1] + dy * f, w = 3.2; ctx.beginPath(); ctx.moveTo(x - nx * w, y - ny * w); ctx.lineTo(x + nx * w + dx / l * 1.4, y + ny * w + dy / l * 1.4); ctx.stroke(); } }
    ctx.fillStyle = c; dot(sk.H1, B.fist * 0.45); }
  if (look.shoes) { ctx.fillStyle = tone(P, look.shoes.color, 0.75); for (const [A, T] of [[sk.A1, sk.T1], [sk.A2, sk.T2]] as const) limb(A, T, 4.8, 4.8, 2.8); }
  if (look.band || look.hood) {
    ctx.save(); ctx.translate(sk.Hc[0], sk.Hc[1]); ctx.rotate(sk.rot * Math.PI / 180); ctx.scale(B.hs, B.hs);
    if (look.hood) { ctx.fillStyle = tone(P, look.hood.color, 0.5); ctx.beginPath(); ctx.moveTo(3, -11.5); ctx.bezierCurveTo(-4, -14, -12.5, -9, -11.5, 1); ctx.bezierCurveTo(-11, 8, -7, 13, -2, 15); ctx.lineTo(-5, 9); ctx.bezierCurveTo(-8.5, 4, -8.5, -5, -4, -8.5); ctx.bezierCurveTo(-1, -10.5, 2, -10.6, 3, -11.5); ctx.fill();
      if (look.hood.tier >= 1) { ctx.strokeStyle = rgba(look.hood.color, 0.85); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(3, -11.2); ctx.bezierCurveTo(-1, -10.4, -4, -9, -5.5, -6); ctx.stroke(); } }
    if (look.band) { ctx.strokeStyle = tone(P, look.band.color, 0.75); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-8.6, -3.8); ctx.quadraticCurveTo(0, -6.8, 9.2, -4.2); ctx.stroke(); }
    ctx.restore();
  }
}
/** sparks from Epic+ items and burning tails, drawn with light */
export function drawSparks(G: Gear, P: Pal) { const ctx = g(); ctx.save(); if (!P.ink) ctx.globalCompositeOperation = 'lighter'; for (const s of G.sparks) { ctx.fillStyle = rgba(s.c, s.a * 0.9); ctx.fillRect(s.x, s.y, 1.1, 1.1); } ctx.restore(); }
/** Mythic: a slowly turning sigil at his feet */
export function sigil(x: number, gy: number, t: number, col: string, P: Pal) {
  const ctx = g(); ctx.save(); ctx.translate(x, gy - 0.5); ctx.scale(1, 0.22); if (!P.ink) ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(col, 0.7); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 24, 0, 7); ctx.stroke();
  ctx.rotate(t * 0.4); for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.fillStyle = rgba(col, 0.6); ctx.fillRect(25.5, -1.2, 3.5, i % 3 ? 1 : 2.4); }
  ctx.restore();
}
/** Ascendant: warm rays behind him */
export function rays(sk: Sk, t: number, col: string, P: Pal) {
  const ctx = g(), cx = sk.C[0], cy = sk.C[1] - 4; ctx.save(); if (!P.ink) ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.28 + Math.sin(t * 0.3 + i) * 0.04, l = 120 + hash(i) * 60, w = 0.07;
    const gr = ctx.createLinearGradient(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l); gr.addColorStop(0, rgba(col, 0.11)); gr.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - w) * l, cy + Math.sin(a - w) * l); ctx.lineTo(cx + Math.cos(a + w) * l, cy + Math.sin(a + w) * l); ctx.fill(); }
  ctx.restore();
}
/** AURA: the roof cracks with light around him */
export function cracks(x: number, gy: number, t: number, col: string) {
  const ctx = g(); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) { let px = x + (i - 3) * 9, py = gy + 0.5; const a = 0.4 + 0.4 * Math.sin(t * 2 + i); ctx.strokeStyle = rgba(col, a); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(px, py);
    for (let k = 0; k < 4; k++) { px += (hash(i * 9 + k) - 0.5) * 16 + (i - 3) * 4; py += 3 + hash(i * 3 + k) * 5; ctx.lineTo(px, py); } ctx.stroke(); }
  ctx.restore();
}
/** his roof: a pull-up bar, a plant that grows with the streak, a speaker on the bass, a punching bag the kicks swing, a neon sign */
export function prop(G: Gear, it: Item, x: number, gy: number, P: Pal, t: number, m: { bass: number; kick: number; flick: number; streak: number }, dt: number) {
  const ctx = g(), col = tone(P, it.color, 0.6), base = P.near === '#2a2520' ? P.near : mixc(P.near, P.fig2, 0.4);
  ctx.fillStyle = base; ctx.strokeStyle = base;
  if (it.id === 'prop-bar') { ctx.fillRect(x - 16, gy - 52, 2.4, 52); ctx.fillRect(x + 14, gy - 52, 2.4, 52); ctx.fillStyle = col; ctx.fillRect(x - 17, gy - 53, 34, 2); }
  else if (it.id === 'prop-plant') { ctx.beginPath(); ctx.moveTo(x - 7, gy); ctx.lineTo(x - 9, gy - 11); ctx.lineTo(x + 9, gy - 11); ctx.lineTo(x + 7, gy); ctx.fill();
    const n = clamp(2 + Math.floor(m.streak / 4), 2, 12); ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.fillStyle = col;
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / (n - 1 || 1) - 0.5) * 1.6 + Math.sin(t * 1.3 + i) * 0.06, l = 10 + (i % 3) * 5 + Math.min(10, m.streak / 6); const ex = x + Math.cos(a) * l, ey = gy - 11 + Math.sin(a) * l; ctx.beginPath(); ctx.moveTo(x, gy - 11); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.4, gy - 11 + Math.sin(a) * l * 0.7, ex, ey); ctx.stroke(); ctx.beginPath(); ctx.ellipse(ex, ey, 3, 1.3, a, 0, 7); ctx.fill(); } }
  else if (it.id === 'prop-speaker') { ctx.fillRect(x - 8, gy - 24, 16, 24); const s = 1 + m.bass * 0.18; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, gy - 9, 4.2 * s, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x, gy - 19, 2 * s, 0, 7); ctx.fill(); }
  else if (it.id === 'prop-bag') { const o = G.bag, w = 2 * Math.PI * 0.9; o.v += (-w * w * o.x - 2 * 0.12 * w * o.v) * dt + m.kick * 0.6; o.x += o.v * dt;
    ctx.fillRect(x - 1.2, gy - 70, 2.4, 70); ctx.fillRect(x - 1.2, gy - 70, 22, 2.2); const px = x + 19, py = gy - 68, a = o.x * 0.25, bx = px + Math.sin(a) * 18, by = py + Math.cos(a) * 18;
    ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(bx, by); ctx.stroke(); ctx.save(); ctx.translate(bx, by); ctx.rotate(-a); ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(-6, 0, 12, 26, 5); ctx.fill(); ctx.restore(); }
  else if (it.id === 'prop-sign') { ctx.save(); ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; const on = 0.75 + 0.25 * m.flick * (hash(Math.floor(t * 9)) > 0.3 ? 1 : 0.2);
    if (!P.ink) { ctx.globalCompositeOperation = 'lighter'; ctx.shadowColor = it.color; ctx.shadowBlur = 8; } ctx.fillStyle = rgba(it.color, on); ctx.fillText('ONWARD', x, gy - 40); ctx.restore();
    ctx.fillStyle = base; ctx.fillRect(x - 24, gy - 36, 1.6, 36); ctx.fillRect(x + 22, gy - 36, 1.6, 36); }
}
/** a footprint or a spark where a foot landed, in the trail's style */
export function step(it: Item | undefined, x: number, y: number, age: number, P: Pal) {
  const ctx = g(), id = it?.id;
  if (id === 'trail-ink') { const a = Math.max(0, 1 - age / 6); ctx.fillStyle = rgba('#15120e', 0.6 * a); ctx.beginPath(); ctx.ellipse(x, y + 0.3, 5, 0.9, 0, 0, 7); ctx.fill(); }
  else if (id === 'trail-ember') { if (age > 1.2) return; const a = 1 - age / 1.2; ctx.save(); if (!P.ink) ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { ctx.fillStyle = rgba('#ff8a3d', a); ctx.fillRect(x + (hash(i + x) - 0.5) * 8, y - age * (12 + hash(i * 3 + x) * 20), 1, 1); } ctx.restore(); }
  else if (id === 'trail-crack') { const a = Math.max(0, 1 - age / 3); ctx.save(); if (!P.ink) ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba('#c9b6ff', 0.8 * a); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x - 2, y + 1); ctx.lineTo(x + 1, y); ctx.lineTo(x + 6, y + 1.5); ctx.stroke(); ctx.restore(); }
  else if (id === 'trail-chalk') { if (age > 0.8) return; const a = 1 - age / 0.8; ctx.fillStyle = rgba('#e8e2d6', 0.5 * a); for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + (hash(i + x) - 0.5) * 10 - age * 6, y - age * (4 + i), 1.5 + age * 4, 0, 7); ctx.fill(); } }
}
