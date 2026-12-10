/**
 * Wall mode (Phase W): your pictures as a film you watch, not a grid you scroll. Six places to see them:
 * - Rooftop: the wall of the stair room on his roof, where he pastes up the reasons he climbs. He walks along it,
 *   stops at a picture, looks up, and the camera pushes in until it fills the screen.
 * - Gallery: a museum after dark, a spotlight on each frame. He walks along it too.
 * - Billboards: your pictures over the night skyline; he watches from the roof edge.
 * - Polaroids: prints on a table, the camera gliding from one to the next.
 * - Constellation: each picture a star, joined by lines; the camera flies to each one and it opens.
 * The realm styles the Rooftop wall: Ink pastes prints with curling edges and drips, Dusk hangs posters in low sun with
 * long shadows and a warm neon frame, Void floats frames of light that flicker at the edges.
 * Each picture's moment is a slow push inside its frame with light gathering in the middle (no segmentation runs
 * on the device, so true depth isn't faked). Changes land on the music's downbeats, light sweeps across on the bass, and a
 * drop gives the most-pinned picture its moment. Notes from the Cookie Jar and the Mirror are pasted between pictures.
 * Only the pictures near the camera are decoded (3 to 5 at a time).
 */
import { setTarget, view, g, pal, world, finish, figure, lit, skel, STRIKER as B, EX, lerp, clamp, EZ, hash, rgba, mixc, L, CALM, WORLD, type Cam, type Realm } from '../hero/engine';
import { mover, stepMover, type Mover } from '../hero/hero';
import { ledgeSit } from '../hero/idles';
import type { AudioFrame } from '../audio/band';

export type Style = 'rooftop' | 'gallery' | 'billboards' | 'polaroids' | 'constellation';
export const STYLES: { k: Style; name: string }[] = [{ k: 'rooftop', name: 'Rooftop' }, { k: 'gallery', name: 'Gallery' }, { k: 'billboards', name: 'Billboards' }, { k: 'polaroids', name: 'Polaroids' }, { k: 'constellation', name: 'Constellation' }];
export interface Card { key: string; kind: 'pic' | 'note' | 'frame'; w: number; h: number; pinned?: boolean; caption?: string; text?: string; who?: 'jar' | 'mirror'; thumb?: string; load?: () => Promise<Blob | null> }
interface Placed extends Card { x: number; y: number; cw: number; ch: number; rot: number; img?: ImageBitmap | null; th?: ImageBitmap | null; loading?: boolean }
export interface FilmOptions { cards: Card[]; style: Style; realm: Realm; music: () => AudioFrame; beatIn: () => number | null; reduce: boolean; onMoment: (c: Card | null) => void }

const TRAVEL = 2.4, APPROACH = 1.3, HOLD = 4.6, BACK = 1.0;
export function createFilm(host: HTMLElement, o: FilmOptions) {
  const canvas = document.createElement('canvas'); canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; host.appendChild(canvas);
  const cx = canvas.getContext('2d', { alpha: false })!;
  let W = 1, H = 1, raf = 0, last = 0, clock = 0, paused = false, disposed = false;
  const resize = () => { const d = Math.min(devicePixelRatio || 1, 2); W = Math.max(1, Math.round(host.clientWidth * d)); H = Math.max(1, Math.round(host.clientHeight * d)); canvas.width = W; canvas.height = H; };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  /* ---------- placing the cards in the style's space ---------- */
  const placed: Placed[] = o.cards.map((c, i) => {
    const ar = c.w / c.h || 1, size = c.kind === 'note' ? 46 : 70, cw = ar >= 1 ? size * Math.min(ar, 1.8) : size, ch = ar >= 1 ? size : size / Math.max(ar, 0.6);
    let x = i * 120, y = -100, rot = 0;
    if (o.style === 'gallery') { x = i * 140; y = -95; }
    else if (o.style === 'billboards') { x = i * 170; y = -150 - hash(i * 3.1) * 50; }
    else if (o.style === 'polaroids') { x = (i % 4) * 110 + (hash(i) - 0.5) * 30; y = Math.floor(i / 4) * 120 + (hash(i * 2) - 0.5) * 30; rot = (hash(i * 5) - 0.5) * 0.3; }
    else if (o.style === 'constellation') { const a = i * 2.399, r = 60 + Math.sqrt(i) * 70; x = Math.cos(a) * r; y = Math.sin(a) * r * 0.7; }
    else if (c.kind === 'note') y = -80;
    return { ...c, x, y, cw: c.kind === 'note' ? 46 : cw, ch: c.kind === 'note' ? 40 : ch, rot };
  });
  /* the order: pinned pictures come up twice as often; notes in between */
  const walks = o.style === 'rooftop' || o.style === 'gallery';
  const order: number[] = []; placed.forEach((p, i) => { order.push(i); if (p.pinned && !walks) order.push(i); });
  // walking styles go along the wall in order (pinned ones hold longer); the others shuffle, pinned twice as often
  if (!walks) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(hash(i * 7.7 + placed.length) * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let k = 0, cur = order[0] ?? 0, phase: 'travel' | 'approach' | 'hold' | 'back' = 'travel', t0 = 0, from = { x: 0, y: 0 }, holdUntil = HOLD;
  const P = pal(o.realm === 'aura' ? 'void' : o.realm, 0.6, null);

  /* ---------- decoding only what's near ---------- */
  async function ensure(i: number) { const p = placed[i]; if (!p || p.img !== undefined || p.loading || !p.load) return; p.loading = true; try { const b = await p.load(); p.img = b ? await createImageBitmap(b) : null; } catch { p.img = null; } p.loading = false; }
  /* small thumbnails for everything in view (cheap), the full picture only for the one having its moment and the next two */
  async function ensureThumb(p: Placed) { if (p.th !== undefined || !p.thumb) return; p.th = null; try { const b = await (await fetch(p.thumb)).blob(); p.th = await createImageBitmap(b); } catch { p.th = null; } }
  function keepNear() { const want = new Set([cur, order[(k + 1) % order.length], order[(k + 2) % order.length]]); placed.forEach((p, i) => { if (want.has(i)) void ensure(i); else if (p.img && !want.has(i) && Math.abs(i - cur) > 3) { p.img.close(); p.img = undefined; } }); }
  keepNear();

  /* ---------- him: a walker along the wall (Rooftop, Gallery) ---------- */
  const FLAT = [{ x0: -1e5, x1: 1e5, y: 0 }];
  const flat = <T,>(f: () => T): T => { const saved = WORLD.roofs; WORLD.roofs = FLAT; try { return f(); } finally { WORLD.roofs = saved; } };
  let walker: Mover | null = walks ? flat(() => mover((placed[cur]?.x ?? 0) - 160, () => 0)) : null, target = placed[cur]?.x ?? 0;

  /* ---------- music ---------- */
  let bass = 0, sweep = -1, wantPinned = false;
  let firstFrame = true; // the camera starts where it should be, not easing in from a default
  const STEP = 1 / 120; let acc = 0, simT = 0; // the walker steps at a fixed rate, like the stage, so it stays stable at any frame rate
  const cam = { x: placed[cur]?.x ?? 0, y: -70, h: 300 };

  function next() { k = (k + 1) % Math.max(1, order.length); cur = order[k]; if (wantPinned) { const pi = placed.findIndex((p) => p.pinned); if (pi >= 0) cur = pi; wantPinned = false; } phase = 'travel'; t0 = clock; from = { x: cam.x, y: cam.y }; target = placed[cur].x; if (o.reduce && walker) walker = flat(() => mover(target - 20, () => 0)); keepNear(); o.onMoment(null); }

  function frame(now: number) {
    const dt = clamp(now - last, 0, 0.05); last = now; clock += dt; const t = clock;
    const f = o.music(); bass = bass + ((f.bass ?? 0) - bass) * (1 - Math.exp(-dt / ((f.bass ?? 0) > bass ? 0.04 : 0.3)));
    if ((f.kick ?? 0) > 0.6 && sweep < 0 && !o.reduce) sweep = 0; if (sweep >= 0) { sweep += dt / 1.1; if (sweep > 1) sweep = -1; }
    if (f.drop) wantPinned = true;
    const card = placed[cur], u = t - t0;
    /* the timeline: travel, push in, the moment, pull back; the next one starts on a downbeat when music plays */
    if (phase === 'travel' && (walks ? (walker && Math.abs(walker.x - (target - 20)) < 16 && Math.abs(walker.vx) < 6 && u > 0.6) || u > 9 : u > TRAVEL)) { phase = 'approach'; t0 = t; }
    else if (phase === 'approach' && u > APPROACH) { phase = 'hold'; t0 = t; holdUntil = card.pinned && walks ? HOLD * 1.6 : card.kind === 'note' ? HOLD * 0.8 : HOLD; o.onMoment(card); }
    else if (phase === 'hold' && u > holdUntil) { const b = o.beatIn(); if (b == null || b < 120 || u > holdUntil + 2) { phase = 'back'; t0 = t; o.onMoment(null); } }
    else if (phase === 'back' && u > BACK) next();
    /* him walking to the picture */
    if (walker) { const tx = target - 20; walker.vt = () => (phase === 'travel' && walker!.x < tx - 2 ? (tx - walker!.x > 30 ? 88 : Math.max(0, (tx - walker!.x) * 2.6)) : 0); if (walker.x > tx + 40) walker = flat(() => mover(tx - 120, () => 0)); const w = walker; acc = Math.min(acc + dt, 0.1); flat(() => { while (acc >= STEP) { simT += STEP; stepMover(w, simT, STEP); acc -= STEP; } }); }
    /* the camera: along the wall at a distance, then into the picture until it fills the screen */
    // wide: on a tall phone screen the view takes in more sky above the wall, so the push-in still reads
    const fillH = Math.max(card.ch * 1.1, (card.cw * 1.1 * H) / W), base = o.style === 'constellation' ? 420 : o.style === 'billboards' ? 360 : 340;
    const wideH = walks ? Math.max(base, (250 * H) / W) : Math.max(base, fillH * 1.9);
    const cyWide = o.style === 'polaroids' || o.style === 'constellation' ? card.y + card.ch / 2 : walks ? -wideH * 0.27 : -wideH * 0.3;
    let tx = card.x + card.cw / 2, ty = cyWide, th = wideH;
    if (phase === 'travel') { const e = EZ.io(clamp(u / TRAVEL, 0, 1)); tx = walks && walker ? walker.x + 40 : lerp(from.x, tx, e); ty = lerp(from.y, cyWide, e); }
    else if (phase === 'approach') { const e = EZ.io(clamp(u / APPROACH, 0, 1)); ty = lerp(cyWide, card.y + card.ch / 2, e); th = lerp(wideH, fillH, e); }
    else if (phase === 'hold') { ty = card.y + card.ch / 2; th = fillH * (1 - 0.04 * clamp(u / holdUntil, 0, 1)); }
    else { const e = EZ.io(clamp(u / BACK, 0, 1)); ty = lerp(card.y + card.ch / 2, cyWide, e); th = lerp(fillH, wideH, e); }
    const k2 = o.reduce || firstFrame ? 1 : 1 - Math.exp(-dt * 6); firstFrame = false; cam.x += (tx - cam.x) * k2; cam.y += (ty - cam.y) * k2; cam.h += (th - cam.h) * k2;
    draw(t, card, phase === 'hold' ? clamp(u / holdUntil, 0, 1) : -1);
  }

  function draw(t: number, card: Placed, holdU: number) {
    setTarget(cx, W, H); view(0, 0, W, H);
    const c: Cam = { x: cam.x, y: cam.y, h: cam.h }, ctx = g();
    /* the place */
    if (o.style === 'rooftop' || o.style === 'billboards') world(c, { ...P, sun: o.style === 'billboards' ? 0 : P.sun }, [], -10, { ...CALM, t, alt: 0, stars: o.style === 'billboards' ? 1 : 0, glow: bass * 0.6 });
    else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = o.style === 'gallery' ? '#0e0c0b' : o.style === 'polaroids' ? '#1d1612' : '#05060a'; ctx.fillRect(0, 0, W, H); }
    L(c, 1);
    if (o.style === 'rooftop') {
      // the stair room's wall: paper-pale in Ink, warm in the low Dusk sun, near-black in the Void
      const voidy = P.realm === 'void' || P.realm === 'aura', wallC = P.ink ? mixc(P.far, P.mid, 0.35) : voidy ? '#0d0d11' : mixc(P.far, P.sl, 0.3);
      ctx.fillStyle = wallC; ctx.fillRect(c.x - 2000, -170, 4000, 170);
      if (!P.ink && !voidy) { const gr = ctx.createLinearGradient(c.x - c.h, 0, c.x + c.h, 0); gr.addColorStop(0, rgba(P.sl, 0.28)); gr.addColorStop(1, rgba(P.sl, 0)); ctx.fillStyle = gr; ctx.fillRect(c.x - 2000, -170, 4000, 170); }
      ctx.fillStyle = rgba('#000', 0.35); ctx.fillRect(c.x - 2000, -170, 4000, 4); for (let x = Math.floor((c.x - 600) / 60) * 60; x < c.x + 600; x += 60) { ctx.fillStyle = rgba('#000', 0.08); ctx.fillRect(x, -170, 1, 170); }
      ctx.fillStyle = P.near; ctx.fillRect(c.x - 2000, 0, 4000, 600); ctx.fillStyle = rgba(P.sl, 0.25); ctx.fillRect(c.x - 2000, 0, 4000, 1.2); }
    else if (o.style === 'gallery') { ctx.fillStyle = '#16131a'; ctx.fillRect(c.x - 2000, -200, 4000, 200); ctx.fillStyle = '#0a0908'; ctx.fillRect(c.x - 2000, 0, 4000, 600); ctx.fillStyle = '#211d24'; ctx.fillRect(c.x - 2000, -6, 4000, 6); }
    else if (o.style === 'polaroids') { for (let i = 0; i < 18; i++) { ctx.fillStyle = rgba('#3a2a20', 0.25 + 0.15 * hash(i)); ctx.fillRect(c.x - 2000, -400 + i * 60, 4000, 2); } }
    else if (o.style === 'constellation') { for (let i = 0; i < 160; i++) { const x = (hash(i * 3.3) - 0.5) * 1600, y = (hash(i * 7.1) - 0.5) * 1200; ctx.fillStyle = rgba('#ece6da', 0.2 + 0.4 * hash(i) * (0.7 + 0.3 * Math.sin(t + i))); ctx.fillRect(x, y, 1.2, 1.2); }
      ctx.strokeStyle = rgba('#c9b6ff', 0.25); ctx.lineWidth = 0.6; ctx.beginPath(); placed.forEach((p, i) => { const a = placed[(i + 1) % placed.length]; if (i < placed.length - 1) { ctx.moveTo(p.x + p.cw / 2, p.y + p.ch / 2); ctx.lineTo(a.x + a.cw / 2, a.y + a.ch / 2); } }); ctx.stroke(); }
    /* the cards */
    for (const p of placed) if (Math.abs(p.x + p.cw / 2 - c.x) < c.h * 2.2 + p.cw && Math.abs(p.y - c.y) < c.h) { void ensureThumb(p); drawCard(p, t, p === card ? holdU : -1, c); }
    /* him */
    if (walker && holdU < 0) { const look = card && Math.abs(walker.x - (card.x - 20)) < 10 ? { ...walker.pose, hd: walker.pose.hd - 12, nk: walker.pose.nk - 3 } : walker.pose;
      const s2 = skel(look, [walker.x, walker.y], B); if (o.style === 'gallery') figure(s2, B, EX.calm, { ...P, fig: '#050505', fig2: '#1b1918' }); else lit(s2, B, EX.calm, P, {}, 0.8); }
    if (o.style === 'billboards' && holdU < 0) { const half = (c.h * W) / H / 2, ex = c.x - half * 0.35, gy = 20, s = ledgeSit(ex, gy, t); ctx.fillStyle = P.near; ctx.fillRect(ex - 600, gy, 600, 600); ctx.fillStyle = rgba(P.sl, 0.3); ctx.fillRect(ex - 600, gy, 600, 1); lit(skel(s.pose, s.P, B), B, EX.calm, P, {}, 0.8); }
    /* light sweeping across on the bass */
    if (sweep >= 0 && holdU < 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); const x = lerp(-0.3, 1.3, sweep) * W, gr = ctx.createLinearGradient(x - W * 0.15, 0, x + W * 0.15, H * 0.3); gr.addColorStop(0, 'rgba(255,230,190,0)'); gr.addColorStop(0.5, `rgba(255,230,190,${0.1 + 0.15 * bass})`); gr.addColorStop(1, 'rgba(255,230,190,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
    finish(P, t, { vig: 0.5, grain: !o.reduce });
  }

  function drawCard(p: Placed, t: number, holdU: number, c: Cam) {
    const ctx = g(); ctx.save(); ctx.translate(p.x + p.cw / 2, p.y + p.ch / 2); ctx.rotate(p.rot); ctx.translate(-p.cw / 2, -p.ch / 2);
    const ink = o.style === 'rooftop' && P.realm === 'ink', voidy = o.style === 'rooftop' && (P.realm === 'void' || P.realm === 'aura'), dusk = o.style === 'rooftop' && !ink && !voidy;
    if (p.kind === 'note' && o.style === 'constellation') { const gr = ctx.createRadialGradient(p.cw / 2, p.ch / 2, 0, p.cw / 2, p.ch / 2, 14); gr.addColorStop(0, 'rgba(255,214,150,.85)'); gr.addColorStop(1, 'rgba(255,214,150,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.fillRect(p.cw / 2 - 14, p.ch / 2 - 14, 28, 28); ctx.globalCompositeOperation = 'source-over'; ctx.restore(); return; }
    if (p.kind === 'note' && o.style === 'billboards') { ctx.fillStyle = '#0b0b0e'; ctx.fillRect(p.cw * 0.2, p.ch, 2, 60); ctx.fillRect(p.cw * 0.8, p.ch, 2, 60); ctx.fillStyle = '#121216'; ctx.fillRect(-3, -3, p.cw + 6, p.ch + 6); ctx.save(); ctx.shadowColor = '#ff9a4a'; ctx.shadowBlur = 6; ctx.fillStyle = '#ffcf9a'; ctx.font = '600 5px "Barlow Condensed", sans-serif'; wrap(ctx, p.text ?? '', 3, 8, p.cw - 6, 5.8); ctx.restore(); ctx.restore(); return; }
    if (p.kind === 'note') {
      ctx.fillStyle = p.who === 'mirror' ? '#d9d4ca' : '#efe2c0'; ctx.fillRect(0, 0, p.cw, p.ch); ctx.fillStyle = '#1a1612'; ctx.font = '600 5px "Barlow Condensed", sans-serif';
      wrap(ctx, p.text ?? '', 3, 7, p.cw - 6, 5.6); ctx.restore(); return;
    }
    // frames by style
    if (dusk) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.moveTo(4, p.ch); ctx.lineTo(p.cw + 4, p.ch); ctx.lineTo(p.cw + 26, p.ch + 18); ctx.lineTo(26, p.ch + 18); ctx.fill(); }
    if (o.style === 'gallery') { const gr = ctx.createRadialGradient(p.cw / 2, -40, 4, p.cw / 2, p.ch / 2, p.ch * 1.4); gr.addColorStop(0, 'rgba(255,240,210,.18)'); gr.addColorStop(1, 'rgba(255,240,210,0)'); ctx.fillStyle = gr; ctx.fillRect(-p.cw, -60, p.cw * 3, p.ch * 2.5); ctx.fillStyle = '#060505'; ctx.fillRect(-6, -6, p.cw + 12, p.ch + 12); ctx.fillStyle = '#e8e2d6'; ctx.fillRect(-3.5, -3.5, p.cw + 7, p.ch + 7); }
    if (o.style === 'polaroids') { ctx.fillStyle = '#f1ece2'; ctx.fillRect(-4, -4, p.cw + 8, p.ch + 18); }
    if (o.style === 'billboards') { ctx.fillStyle = '#0b0b0e'; ctx.fillRect(p.cw * 0.2, p.ch, 2, 60); ctx.fillRect(p.cw * 0.8, p.ch, 2, 60); ctx.fillStyle = '#16161b'; ctx.fillRect(-3, -3, p.cw + 6, p.ch + 6); }
    if (o.style === 'constellation' && holdU < 0) { ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(p.cw / 2, p.ch / 2, 0, p.cw / 2, p.ch / 2, 22); gr.addColorStop(0, 'rgba(236,230,218,.9)'); gr.addColorStop(1, 'rgba(236,230,218,0)'); ctx.fillStyle = gr; ctx.fillRect(p.cw / 2 - 22, p.ch / 2 - 22, 44, 44); ctx.globalCompositeOperation = 'source-over';
      if (c.h > 200) { ctx.restore(); return; } }
    // the picture, with depth during its moment
    const im = p.img ?? p.th;
    if (im) {
      if (holdU >= 0 && !o.reduce) moment(ctx, im, p.cw, p.ch, holdU);
      else cover(ctx, im, 0, 0, p.cw, p.ch);
    } else { ctx.fillStyle = o.style === 'polaroids' ? '#3a332c' : '#1b1917'; ctx.fillRect(0, 0, p.cw, p.ch); }
    if (ink) { ctx.fillStyle = '#efe8da'; ctx.beginPath(); ctx.moveTo(p.cw - 9, 0); ctx.lineTo(p.cw, 0); ctx.lineTo(p.cw, 9); ctx.fill(); ctx.strokeStyle = rgba('#15120e', 0.7); ctx.lineWidth = 0.8; for (let i = 0; i < 4; i++) { const x = p.cw * (0.15 + 0.22 * i) + hash(i + p.x) * 4; ctx.beginPath(); ctx.moveTo(x, p.ch); ctx.lineTo(x, p.ch + 4 + hash(i * 3 + p.x) * 10); ctx.stroke(); } }
    if (dusk && P.rim) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.shadowColor = '#ff9a4a'; ctx.shadowBlur = 8; ctx.strokeStyle = rgba('#ffb06a', 0.75); ctx.lineWidth = 1.1; ctx.strokeRect(-2, -2, p.cw + 4, p.ch + 4); ctx.restore(); }
    if (voidy) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const fl = 0.55 + 0.45 * (hash(Math.floor(t * 12) + p.x) > 0.15 ? 1 : 0.2); ctx.strokeStyle = rgba('#ece6da', 0.8 * fl); ctx.lineWidth = 1; ctx.strokeRect(-3, -3, p.cw + 6, p.ch + 6); ctx.restore(); }
    ctx.restore();
  }
  /** a picture's moment: it drifts slowly toward you inside its frame, and light gathers in its middle */
  function moment(ctx: CanvasRenderingContext2D, img: ImageBitmap, w: number, h: number, u: number) {
    const e = EZ.io(u), k = 1 + 0.07 * e, ox = (w * (k - 1)) / 2 + (u - 0.5) * w * 0.02, oy = (h * (k - 1)) / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); cover(ctx, img, -ox, -oy, w * k, h * k);
    const gr = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
    gr.addColorStop(0, `rgba(255,240,220,${0.05 + 0.08 * bass})`); gr.addColorStop(0.55, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.38)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h); ctx.restore();
  }
  function cover(ctx: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number) { const r = Math.max(w / img.width, h / img.height), sw = w / r, sh = h / r; ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h); }
  function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, mw: number, lh: number) { let line = ''; for (const w of text.split(' ')) { const tst = line ? line + ' ' + w : w; if (ctx.measureText(tst).width > mw && line) { ctx.fillText(line, x, y); y += lh; line = w; } else line = tst; } if (line) ctx.fillText(line, x, y); }

  function loop(ts: number) { raf = 0; if (disposed || paused) return; frame(ts / 1000); raf = requestAnimationFrame(loop); }
  const start = () => { if (!raf && !paused && !disposed) { last = performance.now() / 1000; raf = requestAnimationFrame(loop); } };
  const vis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else start(); };
  document.addEventListener('visibilitychange', vis); start();
  if ((import.meta as unknown as { env: { DEV: boolean } }).env.DEV) (window as unknown as { __film: unknown }).__film = () => ({ phase, cur, k, walker: walker && { x: walker.x, y: walker.y, mode: walker.mode, vx: walker.vx }, cam: { ...cam }, target });
  return {
    pause(on: boolean) { paused = on; if (on) { cancelAnimationFrame(raf); raf = 0; } else start(); },
    skip(d: 1 | -1) { if (d < 0) k = (k - 2 + order.length) % Math.max(1, order.length); next(); },
    dispose() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis); placed.forEach((p) => { p.img?.close(); p.th?.close(); }); canvas.remove(); }
  };
}
