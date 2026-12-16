/**
 * Landmarks: each North Star raises one on the skyline. Its floors light from the bottom up, a fifth of them per
 * stage (Momentum 10, 30, 70, 150, 300), and its beacon burns in the North Star's colour.
 * Shapes are drawn in frame units around a centre x on a base line; lights come in rows, bottom row first.
 */
import { type C2, type V, lerp, win } from './paint';
import type { Landmark } from '../goals';

export interface Light { x: number; y: number; w: number; h: number; warm: number }
export interface Shape { box: [number, number, number, number]; draw: (x: C2) => void; rows: Light[][]; beacon: V }

/** where each North Star's landmark stands on the skyline (frame x), in the order the stars are listed */
export const SLOTS = [262, 346, 64, 470, 566];

export function shapeOf(kind: Landmark, cx: number): Shape {
  switch (kind) {
    case 'spire': return spire(cx);
    case 'tower': return tower(cx);
    case 'bridge': return bridge(cx);
    case 'dome': return dome(cx);
    case 'mast': return mast(cx);
  }
}

function spire(sx: number, b = 620): Shape {
  const rows: Light[][] = [];
  for (let y = b - 36; y > b - 156; y -= 5.2) { const half = lerp(12, 6, (b - 36 - y) / 120), row: Light[] = [];
    for (let wx = sx - half + 1.4; wx < sx + half - 1.6; wx += 3.1) if (((wx * 7 + y * 3) % 5) > 0.9) row.push({ x: wx, y, w: 1.3, h: 2.2, warm: ((wx + y) % 3) / 3 }); rows.push(row); }
  return { box: [sx - 24, b - 230, 48, 262], beacon: [sx, b - 222], rows, draw: (x) => {
    x.beginPath(); x.moveTo(sx - 22, b + 30); x.lineTo(sx - 22, b - 18); x.lineTo(sx - 17, b - 18); x.lineTo(sx - 17, b - 40); x.lineTo(sx - 13, b - 40);
    x.lineTo(sx - 7, b - 160); x.lineTo(sx - 4, b - 160); x.lineTo(sx - 1.2, b - 222); x.lineTo(sx + 1.2, b - 222); x.lineTo(sx + 4, b - 160); x.lineTo(sx + 7, b - 160); x.lineTo(sx + 13, b - 40);
    x.lineTo(sx + 17, b - 40); x.lineTo(sx + 17, b - 18); x.lineTo(sx + 22, b - 18); x.lineTo(sx + 22, b + 30); x.closePath(); x.fill(); } };
}
function tower(tx: number, tb = 622): Shape {
  const rows: Light[][] = [];
  for (let k = 3; k >= 0; k--) { const y = tb - 6 - k * 12; rows.push([{ x: tx - 15.5, y, w: 1.6, h: 1.6, warm: 1 }, { x: tx + 13.6, y, w: 1.6, h: 1.6, warm: 1 }]); }
  rows.reverse();
  for (let wy = tb - 62; wy > tb - 80; wy -= 6) { const row: Light[] = []; for (let wx = tx - 15; wx < tx + 15; wx += 5) row.push({ x: wx, y: wy, w: 2, h: 2.6, warm: 0.5 }); rows.push(row); }
  return { box: [tx - 22, tb - 96, 44, 128], beacon: [tx, tb - 90], rows, draw: (x) => {
    x.fillRect(tx - 15, tb - 52, 2.2, 82); x.fillRect(tx + 13, tb - 52, 2.2, 82); x.fillRect(tx - 1, tb - 52, 2, 82);
    x.lineWidth = 1; x.beginPath(); for (let k = 0; k < 3; k++) { const y0 = tb - 52 + k * 17; x.moveTo(tx - 14, y0); x.lineTo(tx + 14, y0 + 17); x.moveTo(tx + 14, y0); x.lineTo(tx - 14, y0 + 17); } x.stroke();
    x.beginPath(); x.moveTo(tx - 19, tb - 52); x.lineTo(tx - 19, tb - 76); x.lineTo(tx - 15, tb - 82); x.lineTo(tx, tb - 88); x.lineTo(tx + 15, tb - 82); x.lineTo(tx + 19, tb - 76); x.lineTo(tx + 19, tb - 52); x.closePath(); x.fill(); } };
}
function bridge(cx: number, b = 626): Shape {
  const top = b - 168, deck = b - 42, rows: Light[][] = [];
  rows.push(Array.from({ length: 9 }, (_, i) => ({ x: cx - 64 + i * 16, y: deck - 3.2, w: 1.6, h: 1.6, warm: 1 })));
  for (let k = 1; k <= 5; k++) { const u = k / 6, y = lerp(deck, top + 8, u), row: Light[] = []; for (const s of [-1, 1]) for (const reach of [0.45, 0.8]) row.push({ x: lerp(cx + s * reach * 66, cx + s * 2, u), y: lerp(deck - 4, top + 8, u) + (y - y), w: 1.4, h: 1.4, warm: 0.9 }); rows.push(row); }
  return { box: [cx - 74, top - 12, 148, b - top + 44], beacon: [cx, top - 4], rows, draw: (x) => {
    x.beginPath(); x.moveTo(cx - 16, b + 30); x.lineTo(cx - 3, top); x.lineTo(cx + 3, top); x.lineTo(cx + 16, b + 30); x.lineTo(cx + 11, b + 30); x.lineTo(cx + 1.4, top + 14); x.lineTo(cx - 1.4, top + 14); x.lineTo(cx - 11, b + 30); x.closePath(); x.fill();
    x.fillRect(cx - 12, b - 72, 24, 3); x.fillRect(cx - 72, deck, 144, 4); x.fillRect(cx - 72, deck + 4, 3, 40); x.fillRect(cx + 69, deck + 4, 3, 40);
    x.lineWidth = 0.6; x.beginPath(); for (const s of [-1, 1]) for (const reach of [0.25, 0.45, 0.65, 0.85, 1]) { x.moveTo(cx + s * 1.5, top + 10 + reach * 6); x.lineTo(cx + s * reach * 70, deck); } x.stroke(); } };
}
function dome(cx: number, b = 624): Shape {
  const rows: Light[][] = [];
  for (const y of [b - 14, b - 30]) rows.push(Array.from({ length: 6 }, (_, i) => ({ x: cx - 28 + i * 10.4, y, w: 3, h: 4, warm: 0.6 })));
  rows.push(Array.from({ length: 5 }, (_, i) => ({ x: cx - 19 + i * 9, y: b - 56, w: 2.2, h: 4, warm: 0.9 })));
  for (const [r, n] of [[0.35, 7], [0.75, 5]] as const) rows.push(Array.from({ length: n }, (_, i) => { const a = Math.PI * (1 + (i + 0.5) / n), rr = 26 * Math.cos(Math.asin(r)); return { x: cx + Math.cos(a) * rr - 0.7, y: b - 62 - 26 * r, w: 1.4, h: 1.4, warm: 1 }; }));
  rows.push([{ x: cx - 1.5, y: b - 94, w: 3, h: 4, warm: 1 }]);
  return { box: [cx - 40, b - 112, 80, 144], beacon: [cx, b - 104], rows, draw: (x) => {
    x.fillRect(cx - 36, b - 40, 72, 70); x.fillRect(cx - 38, b - 44, 76, 5); x.fillRect(cx - 27, b - 64, 54, 22);
    x.beginPath(); x.arc(cx, b - 62, 26, Math.PI, 0); x.fill(); x.fillRect(cx - 4, b - 98, 8, 12); x.beginPath(); x.moveTo(cx - 5, b - 98); x.lineTo(cx, b - 104); x.lineTo(cx + 5, b - 98); x.fill(); } };
}
function mast(cx: number, b = 624): Shape {
  const top = b - 206, rows: Light[][] = [];
  for (let k = 0; k < 6; k++) { const y = b - 30 - k * 32, half = lerp(7, 1.4, (b - y) / (b - top)); rows.push([{ x: cx - half - 1.4, y, w: 1.6, h: 1.6, warm: 1 }, { x: cx + half - 0.2, y, w: 1.6, h: 1.6, warm: 1 }]); }
  return { box: [cx - 60, top - 10, 120, b - top + 42], beacon: [cx, top - 2], rows, draw: (x) => {
    x.beginPath(); x.moveTo(cx - 7, b + 30); x.lineTo(cx - 1.2, top); x.lineTo(cx + 1.2, top); x.lineTo(cx + 7, b + 30); x.lineTo(cx + 5, b + 30); x.lineTo(cx, top + 30); x.lineTo(cx - 5, b + 30); x.closePath(); x.fill();
    x.lineWidth = 0.7; x.beginPath(); for (let y = b; y > top + 20; y -= 14) { const h0 = lerp(7, 1.2, (b - y) / (b - top)), h1 = lerp(7, 1.2, (b - y + 14) / (b - top)); x.moveTo(cx - h0, y); x.lineTo(cx + h1, y - 14); x.moveTo(cx + h0, y); x.lineTo(cx - h1, y - 14); } x.stroke();
    x.lineWidth = 0.4; x.beginPath(); for (const s of [-1, 1]) for (const k of [0.35, 0.65]) { x.moveTo(cx, b - (b - top) * k); x.lineTo(cx + s * 56, b + 6); } x.stroke(); } };
}

/** Draw the lit floors: rows bottom first, `lit` 0..rows.length (a fraction lights part of the next row, flickering in) */
export function drawLights(x: C2, rows: Light[][], lit: number[], winMul: number) {
  rows.forEach((row, i) => { const a = lit[i] ?? 0; if (a <= 0) return; const f = a < 1 ? (Math.sin(a * 40) > -0.2 ? a : a * 0.3) : 1;
    x.globalAlpha = f; for (const l of row) win(x, l.x, l.y, l.w, l.h, l.warm * Math.min(1, winMul), 0.6); });
  x.globalAlpha = 1;
}
