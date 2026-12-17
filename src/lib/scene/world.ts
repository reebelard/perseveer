/**
 * The dusk world: painted layers baked once at the screen's resolution, then moved every frame at their own depth.
 * Each band tiles seamlessly; its rim light is baked for both sides of the sun and faded by distance from it as it scrolls.
 */
import { type C2, type V, H, LEDGE, FLOOR, NOISE, canvas, softBlur, setSeed, rnd, rr, lerp, rgba, setGlow, glowCtx, win, tank, dish, palm, pole, wire, rooftops, smooth } from './paint';
import type { Palette } from './palette';
import { shapeOf, drawLights, SLOTS, type Shape } from './landmarks';
import type { WorldState } from '../measures';

export interface View { S: number; Wv: number; ox: number; }   // px per unit, visible width in units, side margin against the 393-wide frame
type Haze = [string, number, number, number, number];
interface Spec { tw: number; y0: number; y1: number; p: number; depth: number; blur: number; gen: (x: C2, TW: number) => void; post?: (x: C2, TW: number) => void; haze?: Haze; mot?: [number, number]; rim?: [string, number, number]; casters?: [number, number, number][] }
/** glow: the band's window light alone, so the city can flare and pulse live without re-baking */
/** a baked picture: a canvas here, or a bitmap handed over from the painting worker */
export type Img = HTMLCanvasElement | ImageBitmap | OffscreenCanvas;
export interface Band { spec: Spec; TW: number; base: Img; rimL: Img | null; rimR: Img | null; glow: Img | null }
/** everything slow to paint for one sky, as plain pictures (no code), so a worker can paint it and hand it over */
export interface Layers { bands: Omit<Band, 'spec'>[]; sky: Img; floor: Img; grade: Img; vignette: Img; grain: Img }
const BANDS = (sp: ReturnType<typeof specs>) => [sp.FAR, sp.MIDFAR, sp.MID, sp.NEAR, sp.LEDGE_BAND, sp.PLANT];
/** paint one sky's layers, one layer per step (the scene's fallback when there is no worker spreads them over frames) */
export function* bakeSteps(v: View, P: Palette): Generator<void, Layers> {
  const bands: Omit<Band, 'spec'>[] = [];
  for (const b of BANDS(specs(P))) { const { spec: _s, ...rest } = bake(b, v.S, P); bands.push(rest); yield; }
  const sky = bakeSky(v, P); yield; const floor = bakeFloor(v, P); yield; const gr = bakeGrade(v, P);
  return { bands, sky, floor, grade: gr.grade, vignette: gr.vignette, grain: gr.grain };
}
export function bakeLayers(v: View, P: Palette): Layers { const g = bakeSteps(v, P); for (;;) { const r = g.next(); if (r.done) return r.value; } }

/* ---------- baking ---------- */
function bake(spec: Spec, S: number, P: Palette): Band {
  const ti = spec.mot ? Math.max(64, Math.round(256 * spec.mot[1] * S / 2.75)) : 1;
  const twPx = spec.mot ? Math.max(1, Math.round(spec.tw * S / ti)) * ti : Math.round(spec.tw * S), TW = twPx / S, hPx = Math.ceil((spec.y1 - spec.y0) * S);
  const [c, x] = canvas(3 * twPx, hPx), [g, gx] = canvas(3 * twPx, hPx);
  for (let k = 0; k < 3; k++) { x.setTransform(S, 0, 0, S, k * twPx, -spec.y0 * S); gx.setTransform(S, 0, 0, S, k * twPx, -spec.y0 * S); setGlow(gx); spec.gen(x, TW); }
  setGlow(null);
  x.setTransform(S, 0, 0, S, 0, -spec.y0 * S);
  if (spec.haze) { const [col, t, b, a0, a1] = spec.haze; x.save(); x.globalCompositeOperation = 'source-atop'; const gr = x.createLinearGradient(0, t, 0, b); gr.addColorStop(0, rgba(col, a0)); gr.addColorStop(1, rgba(col, a1)); x.fillStyle = gr; x.fillRect(0, spec.y0, 3 * TW, spec.y1 - spec.y0); x.restore(); }
  const rimR = spec.rim ? rimOf(c, 1, spec.rim, S, spec.y0, P) : null, rimL = spec.rim ? rimOf(c, -1, spec.rim, S, spec.y0, P) : null;
  if (spec.mot) { const [n, nx] = canvas(ti, ti); nx.drawImage(NOISE, 0, 0, ti, ti); const [m, mx] = canvas(c.width, c.height); mx.fillStyle = mx.createPattern(n, 'repeat')!; mx.fillRect(0, 0, m.width, m.height);
    mx.globalCompositeOperation = 'destination-in'; mx.drawImage(c, 0, 0); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = spec.mot[0]; x.drawImage(m, 0, 0); x.restore(); }
  if (spec.post) for (let k = 0; k < 3; k++) { x.save(); x.setTransform(S, 0, 0, S, k * twPx, -spec.y0 * S); spec.post(x, TW); x.restore(); }
  // window glow blooms into the layer itself, so it travels with its building
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.7; x.drawImage(softBlur(g, 3 * S), 0, 0); x.globalAlpha = 0.4; x.drawImage(softBlur(g, 0.8 * S), 0, 0); x.restore();
  const crop = (src: HTMLCanvasElement) => { const [o, ox] = canvas(twPx, hPx); ox.drawImage(spec.blur > 0 ? softBlur(src, spec.blur * S) : src, -twPx, 0); return o; };
  let glow: HTMLCanvasElement | null = null;
  if (spec.depth < 1) { const [o, ox] = canvas(twPx, hPx); ox.drawImage(softBlur(g, 1.6 * S), -twPx, 0); ox.globalCompositeOperation = 'lighter'; ox.drawImage(g, -twPx, 0); glow = o; }
  return { spec, TW, base: crop(c), rimL: rimL && crop(rimL), rimR: rimR && crop(rimR), glow };
}
/** the edges that face the sun, as a thin band of light: dir 1 lights right-hand edges (for things left of the sun) */
function rimOf(c: HTMLCanvasElement, dir: number, rim: [string, number, number], S: number, y0: number, P: Palette) {
  const [r, x] = canvas(c.width, c.height); x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = rim[0]; x.fillRect(0, 0, r.width, r.height);
  x.globalCompositeOperation = 'destination-out'; x.drawImage(c, -dir * rim[1] * S, 0.35 * rim[1] * S);
  x.globalCompositeOperation = 'destination-in'; const g = x.createLinearGradient(0, (380 - y0) * S, 0, (560 - y0) * S); g.addColorStop(0, `rgba(0,0,0,${P.sun ? 0.35 : 0.8})`); g.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = g; x.fillRect(0, 0, r.width, r.height);
  return r;
}

/** the hero's roof edge: the ledge and everything on it; the floor in front is drawn live */
const CASTERS: [number, number, number][] = [[20, 24.6, 0.85], [94, 98.6, 0.85], [166, 173, 0.7], [190, 212, 0.8], [312, 324, 0.6], [336, 348, 0.7], [366, 378, 0.55], [470, 473, 0.8], [610, 636, 0.85], [760, 763, 0.7], [880, 892, 0.6], [910, 922, 0.6], [940, 952, 0.6], [1020, 1024, 0.6]];
const pots = (x: C2, list: [number, number][], s: number) => { setSeed(s); for (const [px, ph] of list) { x.beginPath(); x.moveTo(px - 6, LEDGE - 9); x.lineTo(px + 6, LEDGE - 9); x.lineTo(px + 4.6, LEDGE); x.lineTo(px - 4.6, LEDGE); x.closePath(); x.fill(); x.fillRect(px - 6.8, LEDGE - 10.5, 13.6, 2);
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + rr(-1.1, 1.1), L = ph * rr(0.6, 1), ex = px + Math.cos(a) * L, ey = LEDGE - 10 + Math.sin(a) * L; x.lineWidth = 0.7; x.beginPath(); x.moveTo(px, LEDGE - 10); x.quadraticCurveTo(px + Math.cos(a) * L * 0.3, ey + L * 0.3, ex, ey); x.stroke();
    x.save(); x.translate(ex, ey); x.rotate(a + Math.PI / 2); x.beginPath(); x.ellipse(0, 0, 1.6, 3.4, 0, 0, 7); x.fill(); x.restore(); } } };
/* ---------- the bands, far to near, painted in a palette ---------- */
function specs(P: Palette) {
const W = P.win;
const FAR: Spec = { tw: 800, y0: 470, y1: 740, p: 0.06, depth: 0.3, blur: 0.9, haze: [P.haze.far, 520, 610, 0.15, 0.5], mot: [0.35, 2],
  gen(x, TW) { x.fillStyle = P.far; x.strokeStyle = P.far; rooftops(x, 7, 600, 16, 46, 6, 16, 0.9, { palms: 0.08, tanks: 0.3, wins: 0.02 * W, depth: 0.2, x0: 0, x1: TW });
    setSeed(77); for (let i = 0; i < 14; i++) { const bx = rr(0, TW), w = rr(8, 16), h = rr(40, 70); x.fillRect(bx, 600 - h, w, h + 160); } } };
const MIDFAR: Spec = { tw: 900, y0: 530, y1: 760, p: 0.16, depth: 0.45, blur: 0.5, haze: [P.haze.midFar, 560, 670, 0.05, 0.45], mot: [0.3, 2], rim: [P.rim.midFar, 0.8, 0.6 * P.rimA],
  gen(x, TW) { x.fillStyle = P.midFar; x.strokeStyle = P.midFar; rooftops(x, 19, 660, 40, 80, 16, 34, 1.7, { palms: 0.22, tanks: 0.45, wins: 0.035 * W, depth: 0.4, x0: 0, x1: TW });
    setSeed(29); const ps: number[] = []; for (let px = 40; px < TW; px += rr(110, 170)) { ps.push(px); pole(x, px, 662 + rr(-3, 4), rr(62, 70)); }
    for (let i = 0; i < ps.length; i++) { const a = ps[i], b = i + 1 < ps.length ? ps[i + 1] : TW + 40; wire(x, [a, 600], [b, 600], (b - a) * 0.11, 0.5); } wire(x, [-10, 600], [40, 600], 6, 0.5); } };
const MID: Spec = { tw: 1000, y0: 520, y1: 780, p: 0.36, depth: 0.6, blur: 0.25, haze: [P.haze.mid, 600, 720, 0, 0.35], mot: [0.28, 3], rim: [P.rim.mid, 1.0, 0.75 * P.rimA],
  gen(x, TW) { x.fillStyle = P.mid; x.strokeStyle = P.mid; rooftops(x, 31, 720, 70, 120, 40, 80, 2.8, { palms: 0.18, tanks: 0.6, wins: 0.05 * W, depth: 0.7, x0: 0, x1: TW });
    setSeed(43); palm(x, 214, 660, 70, 0.12); palm(x, 30, 670, 58, -0.1); palm(x, 560, 664, 64, 0.08); palm(x, 820, 668, 52, -0.14);
    for (const px of [196, 520, 860]) pole(x, px, 720, 110);
    wire(x, [-20, 628], [196, 618], 26, 0.8); wire(x, [196, 618], [520, 620], 40, 0.8); wire(x, [520, 620], [860, 618], 38, 0.8); wire(x, [860, 618], [TW + 196 - 0.01, 618], 30, 0.8);
    wire(x, [-20, 640], [196, 626], 30, 0.6); wire(x, [196, 626], [520, 628], 44, 0.6); } };
const NEAR: Spec = { tw: 1300, y0: 520, y1: 790, p: 0.62, depth: 0.8, blur: 0, haze: [P.haze.near, 600, 760, 0, 0.25], mot: [0.25, 3], rim: [P.rim.near, 1.1, 0.85 * P.rimA],
  gen(x) { const col = P.near; x.fillStyle = col; x.strokeStyle = col;
    // home across the gap: a rooftop room with a lamp over its door, a tank on its stand, washing on a line
    x.fillRect(248, 640, 170, 300); x.fillRect(243, 635, 180, 6); x.fillRect(246, 642, 174, 1.6); x.fillRect(250, 700, 168, 2.4);
    x.fillRect(286, 584, 80, 56); x.fillRect(282, 580, 88, 5); tank(x, 342, 580, 16, 22); dish(x, 300, 572, 9, -0.6);
    for (let i = 0; i < 7; i++) x.fillRect(368 + i * 5, 636 - i * 7.5, 6, 3);
    x.lineWidth = 1.2; x.beginPath(); x.moveTo(370, 620); x.lineTo(404, 572); x.moveTo(370, 636); x.lineTo(370, 620); x.moveTo(387, 610); x.lineTo(387, 596); x.moveTo(404, 588); x.lineTo(404, 572); x.stroke();
    x.fillRect(254, 596, 1.6, 40); wire(x, [255, 600], [286, 604], 5, 0.6);
    setSeed(3); for (const [cx, w, h] of [[262, 6, 10], [270, 5, 14], [278, 7, 9]]) { const y = 601 + Math.sin((cx - 255) / 31 * Math.PI) * 4.2; x.beginPath(); x.moveTo(cx - w / 2, y); x.lineTo(cx + w / 2, y + 0.3); x.lineTo(cx + w / 2 + rr(-1, 1), y + h); x.lineTo(cx - w / 2 + rr(-1, 1), y + h + rr(-1, 1)); x.closePath(); x.fill(); }
    x.fillRect(410, 640, 2.2, 200); x.fillRect(296, 646, 120, 1.8); x.fillRect(296, 646, 1.8, 30);
    const ac = (ax: number, ay: number) => { x.fillRect(ax, ay, 16, 11); x.fillRect(ax + 2, ay + 11, 1.4, 3); x.fillRect(ax + 12.6, ay + 11, 1.4, 3); };
    ac(384, 688); ac(258, 712);
    x.fillStyle = P.sun ? '#3c2520' : '#2a1c1e'; x.fillRect(312, 602, 18, 38); x.fillStyle = col; x.fillRect(317, 594, 8, 3);
    const lg = x.createRadialGradient(321, 598, 0, 321, 598, 46); lg.addColorStop(0, 'rgba(255,190,120,0.55)'); lg.addColorStop(1, 'rgba(255,170,100,0)');
    x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = lg; x.fillRect(270, 560, 110, 90); x.restore();
    const L = glowCtx(); if (L) { L.fillStyle = 'rgba(255,214,150,0.95)'; L.beginPath(); L.arc(321, 598, 3, 0, 7); L.fill(); }
    for (const [wx, wy, warm, cur] of [[262, 662, 0.5, 0], [278, 662, 0.6, 0.5], [352, 674, 0.5, 0], [368, 674, 0.2, 0.7], [262, 688, 1, 0]] as const) {
      win(x, wx, wy, 9, 12, warm, 1); x.fillStyle = col; x.fillRect(wx + 4, wy, 0.9, 12); x.fillRect(wx, wy + 5.5, 9, 0.9);
      if (cur) { x.fillStyle = 'rgba(90,40,40,0.75)'; x.fillRect(wx, wy, 9 * cur, 12); } x.fillStyle = col; }
    // a taller block with a billboard frame and a ladder
    x.fillRect(640, 610, 120, 300); x.fillRect(636, 605, 128, 5); x.fillRect(662, 560, 3, 46); x.fillRect(736, 560, 3, 46); x.fillRect(656, 552, 90, 3); x.fillRect(656, 576, 90, 2);
    x.lineWidth = 0.8; x.beginPath(); for (let k = 0; k < 4; k++) { x.moveTo(662, 560 + k * 11); x.lineTo(739, 571 + k * 11); } x.stroke();
    x.fillRect(770, 640, 2, 120); for (let k = 0; k < 14; k++) x.fillRect(764, 646 + k * 8, 10, 1.2); x.fillRect(776, 640, 2, 120);
    for (const [wx, wy, warm] of [[652, 640, 0.6], [700, 652, 0.3], [722, 688, 1]] as const) { win(x, wx, wy, 8, 11, warm, 1); x.fillStyle = col; x.fillRect(wx + 3.6, wy, 0.8, 11); }
    // a low terrace with a pergola and a lantern
    x.fillRect(960, 676, 210, 300); x.fillRect(956, 671, 218, 5);
    for (let k = 0; k < 5; k++) x.fillRect(980 + k * 26, 630, 2.4, 42); x.fillRect(974, 628, 120, 3); for (let k = 0; k < 9; k++) x.fillRect(978 + k * 14, 624, 1.6, 8);
    x.fillRect(1040, 632, 1, 10); win(x, 1037.5, 642, 6, 7, 1, 1); x.fillStyle = col;
    palm(x, 1130, 676, 54, -0.08); tank(x, 1110, 671, 10, 0);
  } };
const LEDGE_BAND: Spec = { tw: 1100, y0: 560, y1: 748, p: 1, depth: 1, blur: 0, mot: [0.2, 4], rim: [P.rim.ledge, 0.9, 0.9 * P.rimA], casters: CASTERS,
  gen(x, TW) { const col = P.ledge; x.fillStyle = col; x.strokeStyle = col;
    x.fillRect(-10, LEDGE, TW + 20, FLOOR - LEDGE);
    x.fillRect(20, 590, 4.6, LEDGE - 590 + 22); x.fillRect(94, 594, 4.6, LEDGE - 594 + 22); x.fillRect(18, 588, 82, 4); x.beginPath(); x.arc(22.3, 588.6, 3, 0, 7); x.arc(96.3, 592.6, 3, 0, 7); x.fill();
    x.fillRect(166, LEDGE - 19, 7, 19); x.fillRect(167.5, LEDGE - 22, 4, 3);
    x.beginPath(); x.moveTo(190, LEDGE); x.quadraticCurveTo(200, LEDGE - 3, 210, LEDGE); x.lineTo(212, LEDGE + 16); x.quadraticCurveTo(206, LEDGE + 20, 201, LEDGE + 14); x.quadraticCurveTo(196, LEDGE + 20, 190, LEDGE + 16); x.closePath(); x.fill();
    pots(x, [[318, 16], [342, 22], [372, 13]], 57);
    // an aerial mast with guy wires, a crate, a pipe with a tap, more pots, a broom
    x.fillRect(470, 600, 3, LEDGE - 600); for (let k = 0; k < 4; k++) x.fillRect(462 - k, 606 + k * 10, 19 + 2 * k, 1.2); x.lineWidth = 0.5; x.beginPath(); x.moveTo(471.5, 604); x.lineTo(446, LEDGE); x.moveTo(471.5, 604); x.lineTo(498, LEDGE); x.stroke();
    x.fillRect(610, LEDGE - 17, 26, 17); x.fillRect(608, LEDGE - 18, 30, 2.4); x.fillRect(616, LEDGE - 27, 13, 10);
    x.fillRect(760, 640, 3, LEDGE - 640); x.fillRect(760, 662, 12, 3); x.fillRect(769, 662, 3, 7); x.fillRect(766, 668, 9, 2);
    pots(x, [[886, 14], [916, 20], [946, 12]], 61);
    x.save(); x.translate(1022, LEDGE); x.rotate(0.2); x.fillRect(-1, -46, 2.2, 46); x.beginPath(); x.moveTo(-5, -46); x.lineTo(5, -46); x.lineTo(3, -58); x.lineTo(-3, -58); x.closePath(); x.fill(); x.restore(); },
  post(x, TW) { const g = x.createLinearGradient(0, LEDGE, 0, FLOOR); g.addColorStop(0, 'rgba(120,70,90,0.35)'); g.addColorStop(1, 'rgba(60,30,45,0.2)'); x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(-10, LEDGE + 1.5, TW + 20, FLOOR - LEDGE - 1.5);
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(-10, FLOOR - 0.6, TW + 20, 1.2); } };
const PLANT: Spec = { tw: 1500, y0: 640, y1: 880, p: 1.35, depth: 1.3, blur: 1.4, rim: [P.rim.plant, 1.2, 0.6 * P.rimA],
  gen(x) { x.fillStyle = P.plant; x.strokeStyle = P.plant;
    const plant = (ox: number, s: number, n: number) => { setSeed(s); x.beginPath(); x.moveTo(ox - 6, 770); x.lineTo(ox + 62, 770); x.lineTo(ox + 54, 900); x.lineTo(ox, 900); x.closePath(); x.fill(); x.fillRect(ox - 8, 764, 72, 9);
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + rr(-1.25, 1.1), L = rr(45, 90), bx = ox + 28, by = 766, ex = bx + Math.cos(a) * L, ey = by + Math.sin(a) * L * 0.9;
        x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo((bx + ex) / 2 + rr(-8, 8), (by + ey) / 2, ex, ey); x.lineWidth = 1.2; x.stroke();
        const lw = rr(7, 12); x.save(); x.translate(ex, ey); x.rotate(a + Math.PI / 2 + rr(-0.4, 0.4)); x.beginPath(); x.ellipse(0, 0, lw * 0.45, lw, 0, 0, 7); x.fill(); x.restore(); } };
    plant(0, 91, 14); plant(820, 17, 11); } };
return { FAR, MIDFAR, MID, NEAR, LEDGE_BAND, PLANT };
}

/* ---------- the sky and the overlays, baked per view and palette ---------- */
function bakeSky(v: View, P: Palette) {
  const { S, Wv, ox } = v, [c, x] = canvas(Wv * S, H * S); x.setTransform(S, 0, 0, S, 0, 0);
  const light: V = [P.light[0] + ox, P.light[1]];
  const g = x.createLinearGradient(0, 0, 0, 600); for (const [o, col] of P.sky) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, Wv, H);
  setSeed(41); const ns = Math.round(P.stars * Wv / 393), reach = P.sun ? 360 : 520;
  for (let i = 0; i < ns; i++) { const sx = rnd() * Wv, sy = rnd() * (reach - 30), a = (0.2 + 0.7 * rnd() * rnd()) * Math.max(0, 1 - sy / reach); x.fillStyle = `rgba(240,236,255,${a})`; const r = rnd() < 0.08 ? 0.75 : 0.45; x.beginPath(); x.arc(sx, sy, r, 0, 7); x.fill(); }
  if (P.sun) {   // long thin clouds lit from below
    setSeed(5); x.save(); x.globalCompositeOperation = 'screen';
    for (let i = 0; i < Math.round(13 * Wv / 393); i++) { const cy = rr(410, 535), cx = rr(-40, Wv + 40), rx = rr(50, 140), ry = rr(1.6, 6), warm = (cy - 400) / 130;
      x.save(); x.translate(cx, cy); x.scale(1, ry / rx); const gr = x.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, `rgba(${Math.round(lerp(190, 255, warm))},${Math.round(lerp(100, 160, warm))},${Math.round(lerp(130, 100, warm))},${0.22 + 0.2 * rnd()})`); gr.addColorStop(1, 'rgba(200,110,120,0)');
      x.fillStyle = gr; x.fillRect(-rx, -rx, rx * 2, rx * 2); x.restore(); }
    x.restore();
  }
  setSeed(23); for (let i = 0; i < Math.round(5 * Wv / 393); i++) { const cy = rr(170, 340), cx = rr(-60, Wv + 60), rx = rr(90, 190), ry = rr(14, 26);
    x.save(); x.translate(cx, cy); x.scale(1, ry / rx); let gr = x.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, P.clouds[0]); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(-rx, -rx, rx * 2, rx * 2); x.restore();
    x.save(); x.translate(cx + rx * 0.1, cy + (P.sun ? ry * 0.8 : -ry * 0.6)); x.scale(1, (ry * 0.35) / (rx * 0.8)); gr = x.createRadialGradient(0, 0, 0, 0, 0, rx * 0.8); gr.addColorStop(0, P.clouds[1]); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(-rx, -rx, rx * 2, rx * 2); x.restore(); }
  if (P.sun) {
    x.save(); x.globalCompositeOperation = 'lighter';
    let r = x.createRadialGradient(light[0], light[1], 0, light[0], light[1], 300); r.addColorStop(0, 'rgba(255,170,90,0.55)'); r.addColorStop(0.3, 'rgba(240,110,70,0.2)'); r.addColorStop(1, 'rgba(200,80,80,0)'); x.fillStyle = r; x.fillRect(0, 200, Wv, 500);
    r = x.createRadialGradient(light[0], light[1], 14, light[0], light[1], 60); r.addColorStop(0, 'rgba(255,220,150,0.7)'); r.addColorStop(1, 'rgba(255,180,110,0)'); x.fillStyle = r; x.fillRect(light[0] - 60, light[1] - 60, 120, 120);
    x.restore();
    const sg = x.createLinearGradient(0, light[1] - 22, 0, light[1] + 22); sg.addColorStop(0, '#fff0c8'); sg.addColorStop(1, '#ffc06a'); x.fillStyle = sg; x.beginPath(); x.arc(light[0], light[1], 22, 0, 7); x.fill();
    const [b, bx] = canvas(c.width, c.height); bx.setTransform(S, 0, 0, S, 0, 0); bx.fillStyle = 'rgba(255,200,120,0.9)'; bx.beginPath(); bx.arc(light[0], light[1], 26, 0, 7); bx.fill();
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.5; x.drawImage(softBlur(b, 9 * S), 0, 0); x.restore();
  } else {   // night: the city glows on the haze at the horizon
    const hg = x.createLinearGradient(0, 470, 0, 620); hg.addColorStop(0, 'rgba(120,70,110,0)'); hg.addColorStop(1, 'rgba(150,90,120,0.35)'); x.fillStyle = hg; x.fillRect(0, 470, Wv, 150);
  }
  // the moon: thin at dusk, fuller and brighter at night; not in a day sky or behind cloud
  if (P.mood === 'dusk' || P.mood === 'night' || P.mood === 'blue') { const mx = 72 + ox, my = 168, mr = P.sun ? 8.5 : 10.5, gw = P.sun ? 46 : 90; const gr = x.createRadialGradient(mx, my, 0, mx, my, gw); gr.addColorStop(0, `rgba(200,190,255,${P.moonGlow})`); gr.addColorStop(1, 'rgba(200,190,255,0)'); x.fillStyle = gr; x.fillRect(mx - gw, my - gw, gw * 2, gw * 2);
    const [mc, mcx] = canvas(c.width, c.height); mcx.setTransform(S, 0, 0, S, 0, 0); mcx.fillStyle = '#f3ead8'; mcx.beginPath(); mcx.arc(mx, my, mr, 0, 7); mcx.fill(); mcx.globalCompositeOperation = 'destination-out'; mcx.beginPath(); mcx.arc(mx - (P.sun ? 3.6 : 5.2), my - (P.sun ? 2.2 : 3), mr * 0.95, 0, 7); mcx.fill();
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(mc, 0, 0); x.restore(); }
  return c;
}
function bakeFloor(v: View, P: Palette) {
  const { S, Wv } = v, [c, x] = canvas(Wv * S, (H - FLOOR + 4) * S); x.fillStyle = P.ledge; x.fillRect(0, 0, c.width, c.height);
  const [n, nx] = canvas(256 * S, 256 * S); nx.drawImage(NOISE, 0, 0, n.width, n.height); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.25; x.fillStyle = x.createPattern(n, 'repeat')!; x.fillRect(0, 0, c.width, c.height);
  return c;
}
function bakeGrade(v: View, P: Palette) {
  const { S, Wv } = v, [c, x] = canvas(Wv * S, H * S);
  const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, P.grade[0]); g.addColorStop(0.6, P.grade[1]); g.addColorStop(1, P.grade[2]); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  const [vg, vx] = canvas(Wv * S, H * S); const cx = c.width * 0.45, cy = c.height * 0.6, R = c.height;
  const r = vx.createRadialGradient(cx, cy, R * 0.25, cx, cy, R * 0.75); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, `rgba(6,4,10,${P.vignette})`); vx.fillStyle = r; vx.fillRect(0, 0, vg.width, vg.height);
  const [gn, gx] = canvas(160, 160); const d = gx.createImageData(160, 160); setSeed(99); for (let i = 0; i < d.data.length; i += 4) { const k = 128 + (rnd() - 0.5) * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = k; d.data[i + 3] = 255; } gx.putImageData(d, 0, 0);
  return { grade: c, vignette: vg, grain: gn };
}

/* ---------- landmarks: one per North Star, its floors lit by its Momentum ---------- */
interface Mark { small?: HTMLCanvasElement; id: string; colour: string; shape: Shape; slot: number; kind: string; pal: Palette; S: number; x0: number; y0: number; w: number; h: number; base: HTMLCanvasElement; rimL: HTMLCanvasElement; rimR: HTMLCanvasElement;
  lights: HTMLCanvasElement; lx: C2; glow: HTMLCanvasElement; gx: C2; lit: number[]; target: number; t: number; from: number; dirty: boolean; boost: number; stage: number }
const LM_P = 0.1, LM_PERIOD = 1300, LM_DEPTH = 0.35;
function bakeMark(S: number, P: Palette, id: string, colour: string, kind: WorldState['stars'][number]['shape'], slot: number): Mark {
  const shape = shapeOf(kind, slot), [bx0, by0, bw, bh] = shape.box, pad = 6, x0 = bx0 - pad, y0 = by0 - pad, w = bw + pad * 2, h = bh + pad * 2;
  const [c, x] = canvas(w * S, h * S), [g, gx] = canvas(c.width, c.height);
  const T = (k: C2) => k.setTransform(S, 0, 0, S, -x0 * S, -y0 * S);
  T(x); T(gx); x.fillStyle = P.landmark; x.strokeStyle = P.landmark; setGlow(gx); shape.draw(x); setGlow(null);
  x.save(); x.globalCompositeOperation = 'source-atop'; const hz = x.createLinearGradient(0, 380, 0, 630); hz.addColorStop(0, rgba(P.haze.landmark, 0.12)); hz.addColorStop(1, rgba(P.haze.landmark, 0.5)); x.fillStyle = hz; x.fillRect(x0, y0, w, h); x.restore();
  const rim = (dir: number) => rimOf(c, dir, [P.rim.landmark, 0.9, 0.55], S, y0, P);
  const rR = rim(1), rL = rim(-1);
  { const [n, nx] = canvas(256 * S * 0.7, 256 * S * 0.7); nx.drawImage(NOISE, 0, 0, n.width, n.height); const [m, mx] = canvas(c.width, c.height); mx.fillStyle = mx.createPattern(n, 'repeat')!; mx.fillRect(0, 0, m.width, m.height); mx.globalCompositeOperation = 'destination-in'; mx.drawImage(c, 0, 0);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.3; x.drawImage(m, 0, 0); x.restore(); }
  const blur = (src: HTMLCanvasElement) => softBlur(src, 0.45 * S);
  const [lights, lx] = canvas(c.width, c.height), [glow, glx] = canvas(c.width, c.height);
  return { id, colour, shape, slot, kind, pal: P, S, x0, y0, w, h, base: blur(c), rimL: blur(rL), rimR: blur(rR), lights, lx, glow, gx: glx, lit: shape.rows.map(() => 0), target: 0, t: 0, from: 0, dirty: true, boost: 0, stage: 0 };
}

/* ---------- the world ---------- */
export class World {
  v!: View; P!: Palette; bands: Band[] = []; far!: Band; midFar!: Band; mid!: Band; near!: Band; ledge!: Band; plant!: Band;
  sky!: Img; floor!: Img; grade!: Img; vignette!: Img; grainPat!: CanvasPattern;
  light!: HTMLCanvasElement; lightX!: C2; marks: Mark[] = []; stars: WorldState['stars'] = [];
  birds = [[112, 470, 3.2, 0], [124, 462, 2.6, 1.3], [131, 474, 2.2, 2.1], [96, 482, 1.8, 0.7]].map(([x, y, s, ph]) => ({ x, y, s, ph, vx: 0, vy: 0 }));
  /** the city answering a celebration: excite flares every window, the wave runs outward from him, beats pulse the lights */
  excite = 0; pulse = 0; wave: { x: number; r: number } | null = null;
  /** the moment of release: every window flares, a wave of light runs out from x (view units), beacons flare, birds scatter */
  burst(x: number) {
    this.excite = 1.25; this.wave = { x, r: 0 }; for (const m of this.marks) m.boost = 1;
    for (const b of this.birds) { b.vx = -(70 + Math.random() * 90); b.vy = -(50 + Math.random() * 60); }
  }
  /** a beat of the music: the windows pulse (k 0 to 1) */
  beat(k: number) { this.pulse = Math.max(this.pulse, k); }

  build(v: View, P: Palette, ctx: C2) { this.commit(v, P, ctx, bakeLayers(v, P)); }
  /** swap in a sky's painted layers at once (the landmarks are quick and are baked here, keeping how lit each one is) */
  commit(v: View, P: Palette, ctx: C2, L: Layers) {
    const S = v.S, sp = BANDS(specs(P));
    const marks = this.stars.filter((s) => s.id !== 'st-unsorted').slice(0, SLOTS.length).map((s, i) => bakeMark(S, P, s.id, s.colour, s.shape, SLOTS[i]));
    this.v = v; this.P = P; [this.far, this.midFar, this.mid, this.near, this.ledge, this.plant] = L.bands.map((b, i) => ({ ...b, spec: sp[i] }));
    this.sky = L.sky; this.floor = L.floor; this.grade = L.grade; this.vignette = L.vignette; this.grainPat = ctx.createPattern(L.grain, 'repeat')!;
    [this.light, this.lightX] = canvas(v.Wv * S / 2, (H - FLOOR + 4) * S / 2);   // soft light: half resolution is plenty
    this.marks = marks.map((m) => { const prev = this.marks.find((k) => k.id === m.id); if (prev && prev.lit.length === m.lit.length) { m.lit = prev.lit; m.target = prev.target; m.stage = prev.stage; m.boost = prev.boost; } return m; });
    this.setStars(this.stars);
  }

  /**
   * Landmarks follow the North Stars: one each (Unsorted has none), floors lit in proportion to the climb through the five
   * stages. New floors light one after another with a flicker; reaching a new stage flares the beacon.
   */
  setStars(stars: WorldState['stars'], instant = false) {
    this.stars = stars; if (!this.v) return;
    const real = stars.filter((s) => s.id !== 'st-unsorted').slice(0, SLOTS.length);
    this.marks = real.map((s, i) => {
      let m = this.marks.find((k) => k.id === s.id && k.slot === SLOTS[i] && k.kind === s.shape && k.pal === this.P && k.S === this.v.S);
      if (!m) {   // new, moved, reshaped or repainted: bake it again, keeping how far its floors are lit
        const prev = this.marks.find((k) => k.id === s.id);
        m = bakeMark(this.v.S, this.P, s.id, s.colour, s.shape, SLOTS[i]);
        if (prev && prev.lit.length === m.lit.length) { m.lit = prev.lit; m.target = prev.target; m.stage = prev.stage; m.boost = prev.boost; }
        else if (prev) { instant = true; m.stage = prev.stage; }
      }
      m.colour = s.colour;
      const target = Math.round(m.shape.rows.length * Math.min(1, (s.stage + s.into) / 5));
      if (s.stage > m.stage && !instant) m.boost = 1;
      m.stage = s.stage;
      if (target !== m.target) { m.from = Math.min(m.target, target); m.target = target; m.t = 0; }
      if (instant) m.lit = m.shape.rows.map((_, r) => (r < target ? 1 : 0));
      m.dirty = true; return m;
    });
  }

  update(dt: number) {
    for (const m of this.marks) {
      m.t += dt; let changed = false;
      for (let i = 0; i < m.lit.length; i++) {
        const want = i < m.target ? 1 : 0;
        if (m.lit[i] !== want && (want === 0 || m.t > (i - m.from) * 0.085)) { const r = m.lit[i] + (want ? dt * 7 : -dt * 4); m.lit[i] = want ? Math.min(1, r) : Math.max(0, r); changed = true; }
      }
      if (changed) m.dirty = true;
      m.boost = Math.max(0, m.boost - dt * 0.45);
    }
    for (const b of this.birds) {
      const flee = Math.abs(b.vx) > 1; b.x += (flee ? b.vx : -7) * dt; b.y += b.vy * dt; b.vy *= Math.exp(-dt * 0.8); b.vx *= Math.exp(-dt * 0.25); b.ph += dt * (flee ? 16 : 7.5);
      if (b.x < -20 || b.y < -20) { b.x = this.v.Wv - this.v.ox * 2 + 40 + Math.random() * 60; b.y = 462 + Math.random() * 22; b.vx = 0; b.vy = 0; }
    }
    this.excite *= Math.exp(-dt / 1.4); this.pulse *= Math.exp(-dt / 0.22);
    if (this.wave) { this.wave.r += dt * 520; if (this.wave.r > this.v.Wv + 500) this.wave = null; }
  }
  private drawLights(m: Mark) {
    const S = this.v.S;
    for (const k of [m.lx, m.gx]) { k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, m.lights.width, m.lights.height); k.setTransform(S, 0, 0, S, -m.x0 * S, -m.y0 * S); }
    setGlow(m.gx); drawLights(m.lx, m.shape.rows, m.lit, this.P.win); setGlow(null);
    const x = m.lx; x.save(); x.globalCompositeOperation = 'source-atop'; const hz = x.createLinearGradient(0, 380, 0, 630); hz.addColorStop(0, rgba(this.P.haze.landmark, 0.12)); hz.addColorStop(1, rgba(this.P.haze.landmark, 0.5)); x.fillStyle = hz; x.fillRect(m.x0, m.y0, m.w, m.h); x.restore();
    // the windows' bloom: through a small canvas (shrunk and drawn back up), not the blur filter, which made every
    // floor lighting up during a stage change a hitch
    const k = Math.max(1, 2.2 * S), sw = Math.max(1, Math.round(m.glow.width / k)), sh = Math.max(1, Math.round(m.glow.height / k));
    if (!m.small || m.small.width !== sw || m.small.height !== sh) m.small = canvas(sw, sh)[0];
    const sx = m.small.getContext('2d')!; sx.clearRect(0, 0, sw, sh); sx.imageSmoothingQuality = 'high'; sx.drawImage(m.glow, 0, 0, sw, sh);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.8; x.imageSmoothingQuality = 'high'; x.drawImage(m.small, 0, 0, m.glow.width, m.glow.height); x.restore();
    m.dirty = false;
  }

  /** screen position (units) of a North Star's beacon, for the chip that names it; null when off screen */
  landmarkPos(i: number, camX: number): V | null {
    const m = this.marks[i]; if (!m) return null;
    const bx = m.shape.beacon[0]; let sx = bx - camX * LM_P + this.v.ox; sx = ((sx + 200) % LM_PERIOD + LM_PERIOD) % LM_PERIOD - 200;
    return [sx, m.shape.beacon[1]];
  }

  /** paint everything behind the hero */
  drawBack(ctx: C2, cam: Cam) {
    const { Wv, ox } = this.v, lightX = this.P.light[0] + ox;
    for (const m of this.marks) if (m.dirty) this.drawLights(m);
    this.layerT(ctx, cam, 0.12); ctx.drawImage(this.sky, 0, 0, Wv, H);
    if (this.P.sun) { ctx.fillStyle = '#2a1830'; for (const b of this.birds) { const fl = Math.sin(b.ph) * b.s * 0.35, bx = b.x + ox, by = b.y, bs = b.s; ctx.beginPath(); ctx.moveTo(bx - bs, by - bs * 0.2 + fl); ctx.quadraticCurveTo(bx - bs * 0.4, by - bs * 0.55 - fl, bx, by); ctx.quadraticCurveTo(bx + bs * 0.4, by - bs * 0.55 - fl, bx + bs, by - bs * 0.2 + fl); ctx.quadraticCurveTo(bx + bs * 0.4, by - bs * 0.25, bx, by + bs * 0.18); ctx.quadraticCurveTo(bx - bs * 0.4, by - bs * 0.25, bx - bs, by - bs * 0.2 + fl); ctx.fill(); } }
    this.band(ctx, cam, this.far, lightX);
    this.hz(ctx, cam, 0.3, 560, 640, this.P.hz[0][0], this.P.hz[0][1]);
    this.layerT(ctx, cam, LM_DEPTH);
    this.marks.forEach((m, i) => {
      const pos = this.landmarkPos(i, cam.x); if (!pos) return; const [lx] = pos, dx = lx - m.shape.beacon[0];
      if (lx < -100 || lx > Wv + 100) return;
      const X = m.x0 + dx; ctx.drawImage(m.base, X, m.y0, m.w, m.h); ctx.drawImage(m.lights, X, m.y0, m.w, m.h);
      const near = Math.abs(lx - lightX), a = 0.55 * this.P.rimA * Math.max(0.3, 1 - near / 260); ctx.globalAlpha = a; ctx.drawImage(lx < lightX ? m.rimR : m.rimL, X, m.y0, m.w, m.h); ctx.globalAlpha = 1;
      this.beacon(ctx, lx, m.shape.beacon[1], m);
    });
    this.band(ctx, cam, this.midFar, lightX);
    this.hz(ctx, cam, 0.45, 600, 690, this.P.hz[1][0], this.P.hz[1][1]);
    this.band(ctx, cam, this.mid, lightX);
    this.hz(ctx, cam, 0.6, 660, 740, this.P.hz[2][0], this.P.hz[2][1]);
    this.band(ctx, cam, this.near, lightX);
  }
  /** the floor in front of the ledge (live: seams follow the camera; at dusk the low sun throws long shadows), then the ledge */
  drawGround(ctx: C2, cam: Cam, heroShadow: { x0: number; x1: number; a: number } | null) {
    const { S, Wv, ox } = this.v, P = this.P, VPx = P.sun ? P.light[0] + ox : 176 + ox, VPy = 560, k = (H - VPy) / (FLOOR - VPy);
    this.layerT(ctx, cam, 1);
    ctx.drawImage(this.floor, 0, FLOOR - 1, Wv, H - FLOOR + 4);
    ctx.lineWidth = 0.5; ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath();
    const lo = VPx + (-80 - VPx) / k, hi = VPx + (Wv + 80 - VPx) / k, sp = 46;
    for (let X = Math.floor((lo + cam.x - ox) / sp) * sp; X - cam.x + ox < hi; X += sp) { const xl = X - cam.x + ox; ctx.moveTo(xl, FLOOR); ctx.lineTo(VPx + (xl - VPx) * k, H); }
    ctx.stroke();
    for (let i = 1; i < 7; i++) { const y = FLOOR + (H - FLOOR) * Math.pow(i / 7, 1.7); ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(Wv, y); ctx.stroke(); ctx.strokeStyle = P.sun ? 'rgba(255,170,120,0.05)' : 'rgba(160,170,230,0.04)'; ctx.beginPath(); ctx.moveTo(0, y + 0.6); ctx.lineTo(Wv, y + 0.6); ctx.stroke(); }
    if (P.floor) {
      const L = this.lightX; L.setTransform(1, 0, 0, 1, 0, 0); L.clearRect(0, 0, this.light.width, this.light.height); L.setTransform(S / 2, 0, 0, S / 2, 0, -(FLOOR - 1) * S / 2);
      const g = L.createRadialGradient(VPx, FLOOR, 0, VPx, FLOOR, 190); g.addColorStop(0, `rgba(${P.floor.tint},${P.floor.a})`); g.addColorStop(0.5, `rgba(220,105,95,${P.floor.a * 0.38})`); g.addColorStop(1, 'rgba(160,70,90,0)');
      L.fillStyle = g; L.beginPath(); L.moveTo(VPx - 116, FLOOR); L.lineTo(VPx + 124, FLOOR); L.lineTo(VPx + 204, H); L.lineTo(VPx - 216, H); L.closePath(); L.fill();
      L.globalCompositeOperation = 'destination-out';   // the half-size canvas already softens the shadows' edges
      const shadow = (x0: number, x1: number, a: number) => { if (x1 < VPx - 260 || x0 > VPx + 260) return; const f = (px: number) => px + (px - VPx) / (FLOOR - VPy) * (H - FLOOR);
        L.fillStyle = `rgba(0,0,0,${a})`; L.beginPath(); L.moveTo(x0, FLOOR); L.lineTo(x1, FLOOR); L.lineTo(f(x1) + 8, H + 60); L.lineTo(f(x0) - 8, H + 60); L.closePath(); L.fill(); };
      const b = this.ledge, off = ((cam.x % b.TW) + b.TW) % b.TW;
      for (let t = -1; t < Math.ceil(Wv / b.TW) + 1; t++) { const sx = t * b.TW - off + ox; for (const [a0, a1, a] of b.spec.casters!) shadow(sx + a0, sx + a1, a); }
      if (heroShadow) shadow(heroShadow.x0, heroShadow.x1, heroShadow.a);
      L.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.light, 0, FLOOR - 1, Wv, H - FLOOR + 4);
    }
    this.band(ctx, cam, this.ledge, P.light[0] + ox);
  }
  drawFront(ctx: C2, cam: Cam) {
    const { S, Wv, ox } = this.v; this.band(ctx, cam, this.plant, this.P.light[0] + ox);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'soft-light'; ctx.drawImage(this.grade, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(this.vignette, 0, 0);
    if (cam.dim > 0) { ctx.fillStyle = `rgba(8,6,14,${cam.dim * 0.35})`; ctx.fillRect(0, 0, Wv * S, H * S); }
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.09; ctx.save(); ctx.translate(cam.grain[0], cam.grain[1]); ctx.fillStyle = this.grainPat; ctx.fillRect(-cam.grain[0], -cam.grain[1], Wv * S, H * S); ctx.restore();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /** the camera for a layer at a depth: a zoom about the focal point and a small vertical drift, both scaled by depth */
  layerT(ctx: C2, cam: Cam, depth: number) { const S = this.v.S, z = 1 + cam.zoom * depth, [fx, fy] = cam.focus; ctx.setTransform(S * z, 0, 0, S * z, S * fx * (1 - z), S * (fy * (1 - z) + cam.y * depth)); }
  private hz(ctx: C2, cam: Cam, depth: number, top: number, bot: number, col: string, a: number) { this.layerT(ctx, cam, depth); const g = ctx.createLinearGradient(0, top, 0, bot); g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.6, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(-40, top, this.v.Wv + 80, bot - top); }
  private band(ctx: C2, cam: Cam, b: Band, lightX: number) {
    this.layerT(ctx, cam, b.spec.depth); const { Wv, ox } = this.v, TW = b.TW, hb = b.spec.y1 - b.spec.y0, off = (((cam.x * b.spec.p) % TW) + TW) % TW;
    const tiles = (img: Img) => { for (let t = -1; t * TW - off + ox < Wv + 60; t++) { const sx = t * TW - off + ox; if (sx + TW < -60) continue; ctx.drawImage(img, sx, b.spec.y0, TW, hb); } };
    tiles(b.base);
    this.flare(ctx, b, tiles);
    if (!b.rimL || !b.rimR) return;
    const a0 = b.spec.rim![2];
    for (const [d0, d1, a] of STRIPS) {
      ctx.save(); ctx.beginPath(); ctx.rect(lightX - d1, b.spec.y0, d1 - d0, hb); ctx.clip(); ctx.globalAlpha = a * a0; tiles(b.rimR); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(lightX + d0, b.spec.y0, d1 - d0, hb); ctx.clip(); ctx.globalAlpha = a * a0; tiles(b.rimL); ctx.restore();
    }
  }
  /** live window light on top of the baked band: an overall flare, the beat's pulse, and the wave's bright ring */
  private flare(ctx: C2, b: Band, tiles: (img: Img) => void) {
    if (!b.glow) return; const base = Math.min(1.1, this.excite * 0.55 + this.pulse * 0.4), hb = b.spec.y1 - b.spec.y0;
    if (base < 0.01 && !this.wave) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    if (base > 0.01) { ctx.globalAlpha = Math.min(1, base); tiles(b.glow); }
    if (this.wave) { const { x, r } = this.wave, a = 0.9 * Math.max(0, 1 - r / (this.v.Wv + 400));
      for (const sx of [x - r - 46, x + r - 8]) { ctx.save(); ctx.beginPath(); ctx.rect(sx, b.spec.y0, 54, hb); ctx.clip(); ctx.globalAlpha = a; tiles(b.glow); tiles(b.glow); ctx.restore(); } }
    ctx.restore();
  }
  /** the beacon burns in its North Star's colour, brighter with each stage, flaring when a new one is reached */
  private beacon(ctx: C2, x: number, y: number, m: Mark) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(m.colour.slice(i, i + 2), 16)), lvl = 0.35 + 0.13 * m.stage, k = lvl * (1 + m.boost * 1.6);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    let gr = ctx.createRadialGradient(x, y, 0, x, y, 20 * (0.7 + 0.3 * lvl) * (1 + m.boost * 0.8)); gr.addColorStop(0, `rgba(255,244,220,${Math.min(1, 0.9 * k)})`); gr.addColorStop(0.35, `rgba(${r},${g},${b},${Math.min(1, 0.55 * k)})`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`); ctx.fillStyle = gr; ctx.fillRect(x - 50, y - 50, 100, 100);
    if (m.stage > 0) { gr = ctx.createLinearGradient(0, y, 0, y - 180); gr.addColorStop(0, `rgba(${r},${g},${b},${0.28 * k})`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`); ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x - 1.6, y); ctx.lineTo(x - 6, y - 180); ctx.lineTo(x + 6, y - 180); ctx.lineTo(x + 1.6, y); ctx.fill(); }
    ctx.restore(); ctx.fillStyle = '#fff4dc'; ctx.beginPath(); ctx.arc(x, y, 1.4, 0, 7); ctx.fill();
  }
}
const STRIPS: [number, number, number][] = [[0, 50, 1], [50, 120, 0.75], [120, 220, 0.5], [220, 3000, 0.32]];
export interface Cam { x: number; y: number; zoom: number; focus: V; dim: number; grain: V }
