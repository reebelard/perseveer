<script lang="ts">
  /**
   * Wall mode (redesigned 18 Dec 2026): your pictures as strips of film, several at once, each running on its own loop
   * at its own speed, alternating direction. The whole field is yours to throw around in any direction, like the Apple
   * Watch's app grid: it follows the finger, carries on with the flick's speed and settles; then the strips pick up again.
   * The field is seen through a lens: frames in the middle are full size, those toward the edges shrink and dim, so the
   * eye always rests in the middle. A tap brings a frame up close with its caption; swipe through, tap to put it back.
   *
   * Half-frame 35mm: portrait frames (3:4) side by side on the strip, four sprocket holes above and below each, the
   * frame number and the stock name printed on the edge. Everything is drawn on one canvas, once per frame.
   */
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { wall } from '../wall/wall.svelte';
  import { db, getSetting, setSetting } from '../db';
  import { app } from '../state.svelte';
  import { library } from '../audio/library.svelte';
  import { reduced, dur, release } from '../motion';
  let { onclose, onedit }: { onclose: () => void; onedit?: () => void } = $props();

  type Card = { key: string; img: ImageBitmap | HTMLCanvasElement | null; caption?: string; note?: string; who?: 'jar' | 'mirror'; pic?: number; frame?: string };
  const FW = 120, FH = 160, GAP = 14, PERF = 22, BAND = FH + 2 * PERF;   // a frame, the gap, the margin with the holes (CSS px at the middle)
  const PITCH = BAND + 26, CELL = FW + GAP;
  const rm = reduced(), band = library.band;
  let cv = $state<HTMLCanvasElement | null>(null), cards = $state<Card[]>([]), climb = $state(false), chrome = $state(true), hint = $state(true);
  let open = $state<{ card: Card; url: string | null; from: DOMRect } | null>(null), list: Card[] = [];
  let chromeT = 0;

  /* ---------- the pictures, decoded once, cropped to the frame ---------- */
  async function bitmap(src: Blob | string): Promise<ImageBitmap | null> {
    try {
      const blob = typeof src === 'string' ? await (await fetch(src)).blob() : src, b = await createImageBitmap(blob);
      const r = FW / FH, w = b.width, h = b.height, cw = w / h > r ? h * r : w, ch = w / h > r ? h : w / r;
      const out = await createImageBitmap(b, (w - cw) / 2, (h - ch) / 2, cw, ch, { resizeWidth: FW * 3, resizeHeight: FH * 3, resizeQuality: 'high' }); b.close(); return out;
    } catch { return null; }
  }
  /** a Cookie Jar or Mirror note, printed on a frame of its own */
  function noteFrame(text: string, who: 'jar' | 'mirror') {
    const c = document.createElement('canvas'); c.width = FW * 3; c.height = FH * 3; const x = c.getContext('2d')!;
    x.fillStyle = who === 'jar' ? '#1d1510' : '#11141a'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = who === 'jar' ? '#e9a35a' : '#9fb4e6'; x.font = `500 ${11 * 3}px Barlow, system-ui, sans-serif`; x.fillText(who === 'jar' ? 'COOKIE JAR' : 'THE MIRROR', 30, 60);
    x.fillStyle = '#f2ede4'; x.font = `600 ${17 * 3}px 'Barlow Condensed', system-ui, sans-serif`;
    const words = text.split(/\s+/), lines: string[] = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > c.width - 60 && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur);
    lines.slice(0, 7).forEach((l, i) => x.fillText(l, 30, 130 + i * 60)); return c;
  }
  async function load() {
    const pics: Card[] = await Promise.all(wall.pics.map(async (p) => ({ key: 'p' + p.id, pic: p.id, img: await bitmap(p.thumb), caption: (await db.pictures.get(p.id))?.caption })));
    const notes: Card[] = [...app.cookieJar.map((n) => ({ key: 'j' + n.id, img: noteFrame(n.text, 'jar'), note: n.text, who: 'jar' as const })), ...app.mirror.map((n) => ({ key: 'm' + n.id, img: noteFrame(n.text, 'mirror'), note: n.text, who: 'mirror' as const }))];
    const frames: Card[] = climb ? await Promise.all((await app.frames()).slice(0, 30).map(async (f) => ({ key: 'f' + f.date, frame: f.date, img: await bitmap(f.full), caption: `Day won · ${f.date}` }))) : [];
    // notes between the pictures, one in every four frames
    const out: Card[] = []; let ni = 0; [...pics, ...frames].forEach((c, i) => { out.push(c); if (i % 3 === 2 && ni < notes.length) out.push(notes[ni++]); }); while (ni < notes.length) out.push(notes[ni++]);
    for (const c of list) if (c.img && 'close' in c.img && !out.includes(c)) c.img.close();
    list = out.filter((c) => c.img); cards = list;
  }

  /* ---------- the field: strips drifting, the pan, the throw ---------- */
  const STRIPS = 5, SPEED = [18, -12, 24, -16, 14];   // CSS px a second, each strip its own pace and way
  let drift = Array(STRIPS).fill(0), px = 0, py = 0, vx = 0, vy = 0, pace = 1;   // pace: the drift's share (0 while held, back to 1 after)
  let held: { id: number; x: number; y: number; t: number; moved: boolean; hist: [number, number, number][] } | null = null;
  let raf = 0, last = 0, W = 0, H = 0, dpr = 1, ctx: CanvasRenderingContext2D | null = null, beat = 0;
  /** the lens: where something at offset u from the middle lands (it compresses outward), and how big it is there */
  const lensRx = () => Math.max(160, W * 0.55), lensRy = () => Math.max(220, H * 0.55);
  const lensX = (u: number, R: number) => 0.32 * u + 0.68 * R * Math.tanh(u / R);
  const lensD = (u: number, R: number) => { const t = Math.tanh(u / R); return 0.32 + 0.68 * (1 - t * t); };
  /** which card sits in row r, cell c: each repeat of a strip starts further along, so no two rows read the same */
  const cardAt = (r: number, c: number) => { const n = list.length; return list[(((c + r * 7) % n) + n) % n]; };

  function size() {
    if (!cv) return; dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx = cv.getContext('2d', { alpha: false });
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now;
    if (!ctx || !cv) return;
    // the throw: carries on and settles (about 0.3 s to lose two thirds of its speed); the drift comes back after a hand lets go
    if (!held) { px += vx * dt; py += vy * dt; const k = Math.exp(-dt * (rm ? 30 : 3.4)); vx *= k; vy *= k; pace += (1 - pace) * (1 - Math.exp(-dt * 0.9)); }
    else pace += (0 - pace) * (1 - Math.exp(-dt * 8));
    if (!rm) for (let i = 0; i < STRIPS; i++) drift[i] += SPEED[i] * pace * dt;
    const fr = library.playing ? band.analyse() : null; beat += ((fr?.bass ?? 0) - beat) * (1 - Math.exp(-dt * (((fr?.bass ?? 0) > beat) ? 14 : 3)));
    draw(now / 1000);
  }

  function draw(t: number) {
    const x = ctx!, Rx = lensRx(), Ry = lensRy(), cx = W / 2, cy = H / 2, holes = new Path2D();
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#070605'; x.fillRect(0, 0, W, H);
    if (!list.length) return;
    // the rows on screen: the field repeats up and down forever
    const r0 = Math.floor((-H / 2 / 0.32 - py) / PITCH) - 1, r1 = Math.ceil((H / 2 / 0.32 - py) / PITCH) + 1;   // generous: rows off screen are skipped below
    for (let r = r0; r <= r1; r++) {
      const v = r * PITCH + py, gy = lensX(v, Ry), sy = lensD(v, Ry), yc = cy + gy; const bh = BAND * sy;
      if (yc + bh < -20 || yc - bh > H + 20) continue;
      const k = ((r % STRIPS) + STRIPS) % STRIPS, off = px + drift[k];
      const c0 = Math.floor((-W / 2 / 0.32 - off) / CELL) - 1, c1 = Math.ceil((W / 2 / 0.32 - off) / CELL) + 1;
      for (let c = c0; c <= c1; c++) {
        const u0 = c * CELL + off - CELL / 2, u1 = u0 + CELL, xa = cx + lensX(u0, Rx), xb = cx + lensX(u1, Rx); if (xb < -10 || xa > W + 10) continue;
        const sx = lensD((u0 + u1) / 2, Rx), s = Math.min(sx, sy), cw = xb - xa, dim = 1 - 0.62 * (1 - s) ** 0.9;
        // the strip under this frame: its base, the holes above and below, the edge printing
        x.globalAlpha = 1; x.fillStyle = '#14100d'; x.fillRect(xa - 0.5, yc - bh / 2, cw + 1, bh);
        x.fillStyle = '#1f1914'; x.fillRect(xa - 0.5, yc - bh / 2, cw + 1, Math.max(0.6, sy)); x.fillRect(xa - 0.5, yc + bh / 2 - Math.max(0.6, sy), cw + 1, Math.max(0.6, sy));   // the film's edges catch a little light
        const ph = PERF * sy, hw = cw / 8, hh = Math.min(7 * sy, ph * 0.42);
        for (let i = 0; i < 4; i++) { const hx = xa + cw * (i + 0.5) / 4 - hw / 2; for (const hy of [yc - bh / 2 + (ph - hh) / 2, yc + bh / 2 - ph + (ph - hh) / 2]) holes.roundRect(hx, hy, hw, hh, Math.min(hh, hw) * 0.28); }
        if (s > 0.55) { x.globalAlpha = (s - 0.55) / 0.45 * 0.75; x.fillStyle = '#d88a3a'; x.font = `600 ${Math.max(6, 7.5 * s)}px 'Barlow Condensed', system-ui, sans-serif`; x.textBaseline = 'middle';
          const n = ((c % 36) + 36) % 36 + 1; x.fillText(`${n}${c % 2 ? 'A' : ''}  ▸`, xa + 3 * s, yc + bh / 2 - ph * 0.14); if (((c % 6) + 6) % 6 === 2) x.fillText('PERSEVEER 400', xa + cw * 0.36, yc - bh / 2 + ph * 0.14); }
        // the picture, sized by the lens, slightly darker toward the edges; a hair of light on the beat
        const card = cardAt(r, c); if (!card?.img) continue;
        const fw = Math.min(cw - GAP * sx, FW * s), fh = fw * FH / FW, fx = xa + (cw - fw) / 2, fy = yc - fh / 2;
        x.globalAlpha = 1; x.drawImage(card.img, fx, fy, fw, fh);
        const shade = 1 - dim * (1 + 0.06 * beat); if (shade > 0.01) { x.globalAlpha = Math.min(0.85, shade); x.fillStyle = '#070605'; x.fillRect(fx, fy, fw, fh); }
        x.globalAlpha = 1;
      }
    }
    x.globalAlpha = 1; x.fillStyle = '#070605'; x.fill(holes);   // every sprocket hole at once
    // the vignette and the grain are layers over the canvas (the GPU composites them; nothing to redraw)
  }

  /** what's under a point: the inverse of the lens, found by stepping (both maps only ever grow, so a bisection finds it) */
  function hit(px0: number, py0: number) {
    const Rx = lensRx(), Ry = lensRy(), inv = (g: number, R: number) => { let a = -1e5, b = 1e5; for (let i = 0; i < 48; i++) { const m = (a + b) / 2; if (lensX(m, R) < g) a = m; else b = m; } return (a + b) / 2; };
    const v = inv(py0 - H / 2, Ry), r = Math.round((v - py) / PITCH), vr = r * PITCH + py; if (Math.abs(v - vr) > FH / 2) return null;
    const k = ((r % STRIPS) + STRIPS) % STRIPS, off = px + drift[k], u = inv(px0 - W / 2, Rx), c = Math.round((u - off) / CELL);
    const card = cardAt(r, c); if (!card) return null;
    const u0 = c * CELL + off - CELL / 2, xa = W / 2 + lensX(u0, Rx), xb = W / 2 + lensX(u0 + CELL, Rx), yc = H / 2 + lensX(vr, Ry), sx = lensD(u0 + CELL / 2, Rx), s = Math.min(sx, lensD(vr, Ry));
    const fw = Math.min(xb - xa - GAP * sx, FW * s), fh = fw * FH / FW;
    return { card, rect: new DOMRect(xa + (xb - xa - fw) / 2, yc - fh / 2, fw, fh) };
  }

  /* ---------- touch and mouse ---------- */
  function down(e: PointerEvent) {
    if (open || held) return; cv!.setPointerCapture(e.pointerId); bump();
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, hist: [[performance.now(), e.clientX, e.clientY]] }; vx = vy = 0;
  }
  function move(e: PointerEvent) {
    if (!held || e.pointerId !== held.id) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y; if (!held.moved && Math.hypot(dx, dy) < 8) return;
    if (!held.moved) { held.moved = true; hint = false; held.x = e.clientX; held.y = e.clientY; return; }
    // the field follows the finger at the middle's scale, so what's under the finger stays under it
    px += dx; py += dy; held.x = e.clientX; held.y = e.clientY;
    held.hist.push([performance.now(), e.clientX, e.clientY]); if (held.hist.length > 6) held.hist.shift();
  }
  function up(e: PointerEvent) {
    if (!held || e.pointerId !== held.id) return; const h = held; held = null;
    if (!h.moved && performance.now() - h.t < 450) { const r = cv!.getBoundingClientRect(), got = hit(e.clientX - r.left, e.clientY - r.top); if (got) void show(got.card, new DOMRect(got.rect.x + r.left, got.rect.y + r.top, got.rect.width, got.rect.height)); else bump(); return; }
    const a = h.hist[0], b = h.hist[h.hist.length - 1], ms = b[0] - a[0];
    if (ms > 0 && performance.now() - b[0] < 80) { vx = ((b[1] - a[1]) / ms) * 1000; vy = ((b[2] - a[2]) / ms) * 1000; const sp = Math.hypot(vx, vy), mx = 4200; if (sp > mx) { vx *= mx / sp; vy *= mx / sp; } }
  }

  /* ---------- a frame up close ---------- */
  async function show(card: Card, from: DOMRect) {
    let url: string | null = null;
    if (card.pic != null) url = await wall.full(card.pic);
    else if (card.frame) { const f = (await app.frames()).find((x) => x.date === card.frame); url = f ? URL.createObjectURL(f.full) : null; }
    open = { card, url, from };
  }
  function shut() { if (open?.url) URL.revokeObjectURL(open.url); open = null; }
  function step(d: number) { if (!open) return; const i = list.indexOf(open.card), n = list[(i + d + list.length) % list.length]; shut(); void show(n, new DOMRect(innerWidth / 2 - 40, innerHeight / 2 - 50, 80, 100)); }
  let big = $state<HTMLElement | null>(null);
  $effect(() => {
    if (!big || !open || rm) return; const to = big.getBoundingClientRect(); if (!to.width) return; const f = open.from;
    big.animate([{ transform: `translate(${f.left + f.width / 2 - (to.left + to.width / 2)}px, ${f.top + f.height / 2 - (to.top + to.height / 2)}px) scale(${f.width / to.width})`, filter: 'brightness(.8)' }, { transform: 'none', filter: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.2,1)' });
  });
  let sx0 = 0, sy0 = 0;

  function bump() { chrome = true; clearTimeout(chromeT); chromeT = window.setTimeout(() => (chrome = false), 3400); }
  onMount(() => {
    void (async () => { climb = await getSetting('wallClimb', false); await load(); })();
    size(); raf = requestAnimationFrame(frame); bump();
    const ro = new ResizeObserver(size); if (cv) ro.observe(cv);
    const t = setTimeout(() => (hint = false), 5200);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); clearTimeout(t); clearTimeout(chromeT); for (const c of list) if (c.img && 'close' in c.img) c.img.close(); if (open?.url) URL.revokeObjectURL(open.url); };
  });
  async function toggleClimb() { climb = !climb; await setSetting('wallClimb', climb); await load(); bump(); }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); if (open) shut(); else onclose(); return; }
    if (open) { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); return; }
    const k: Record<string, [number, number]> = { ArrowLeft: [420, 0], ArrowRight: [-420, 0], ArrowUp: [0, 420], ArrowDown: [0, -420] }; const m = k[e.key]; if (m) { e.preventDefault(); [vx, vy] = m; }
  }
</script>

<svelte:window onkeydown={key} />
<div class="wm" role="dialog" tabindex="-1" aria-modal="true" aria-label="Wall mode" in:fade={{ duration: dur(500) }} out:fade={{ duration: dur(320), easing: release }}>
  <canvas bind:this={cv} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} aria-hidden="true"></canvas>
  <div class="vig" aria-hidden="true"></div>{#if !rm}<div class="grain" aria-hidden="true"></div>{/if}
  <!-- the same pictures as a list for a screen reader or a keyboard -->
  <ul class="sr" aria-label="Pictures">{#each cards as c (c.key)}<li><button onclick={() => void show(c, new DOMRect(innerWidth / 2 - 40, innerHeight / 2 - 50, 80, 100))}>{c.caption ?? c.note ?? 'Picture'}</button></li>{/each}</ul>

  {#if chrome && !open}
    <div class="top" transition:fade={{ duration: dur(220) }}>
      <span class="label">Wall</span>
      <button class="tog" aria-pressed={climb} onclick={toggleClimb}>Your climb</button>
      {#if onedit}<button class="tog" onclick={onedit}>Edit</button>{/if}
      <button class="x" onclick={onclose} aria-label="Close wall mode"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg></button>
    </div>
  {/if}
  {#if hint && cards.length}<p class="hint" transition:fade={{ duration: dur(400) }}>Drag anywhere. Tap a frame.</p>{/if}
  {#if !cards.length && !wall.pics.length && !app.cookieJar.length && !app.mirror.length}<p class="empty">Add pictures to your Wall first: the reasons you climb.</p>{/if}

  {#if open}
    {@const c = open.card}
    <div class="close-up" role="dialog" aria-label="Picture" transition:fade={{ duration: dur(260) }}>
      <button class="scrim" aria-label="Put it back" onclick={shut}></button>
      <figure onpointerdown={(e) => { sx0 = e.clientX; sy0 = e.clientY; }} onpointerup={(e) => { const dx = e.clientX - sx0, dy = e.clientY - sy0; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1); else if (dy > 70) shut(); else if (Math.hypot(dx, dy) < 8) shut(); }}>
        {#if open.url}<img bind:this={big} src={open.url} alt={c.caption ?? ''} draggable="false" />
        {:else if c.note}<blockquote bind:this={big} class:jar={c.who === 'jar'}><span class="label">{c.who === 'jar' ? 'From the Cookie Jar' : 'The Mirror'}</span>{c.note}</blockquote>{/if}
        {#if c.caption}<figcaption>{c.caption}</figcaption>{/if}
      </figure>
    </div>
  {/if}
</div>

<style>
  .wm { position: fixed; inset: 0; z-index: 45; background: #070605; touch-action: none; user-select: none; -webkit-user-select: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
  canvas:active { cursor: grabbing; }
  .vig { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse 75% 70% at 50% 50%, rgba(0,0,0,0) 40%, rgba(0,0,0,.78) 100%); }
  /* film grain: a noise tile that jumps to a new place ten times a second, like the grain of a projected print */
  .grain { position: absolute; inset: -100px; pointer-events: none; opacity: .07; mix-blend-mode: overlay;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");
    animation: grain 1s steps(10) infinite; will-change: transform; }
  @keyframes grain { 0% { transform: translate(0, 0); } 10% { transform: translate(-37px, 21px); } 20% { transform: translate(18px, -44px); } 30% { transform: translate(-52px, -9px); } 40% { transform: translate(41px, 33px); } 50% { transform: translate(-14px, 57px); } 60% { transform: translate(63px, -27px); } 70% { transform: translate(-29px, -61px); } 80% { transform: translate(9px, 46px); } 90% { transform: translate(-66px, 12px); } 100% { transform: translate(0, 0); } }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); margin: 0; padding: 0; list-style: none; }
  .top { position: absolute; left: 0; right: 0; top: 0; z-index: 3; display: flex; align-items: center; gap: var(--space-4); padding: calc(env(safe-area-inset-top, 0px) + var(--space-3)) var(--space-4) var(--space-6);
    background: linear-gradient(rgba(7,6,5,.86), rgba(7,6,5,0)); pointer-events: none; }
  .top > * { pointer-events: auto; }
  .top .label { color: #d88a3a; flex: 1; }
  .tog { min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-full); border: 1px solid rgba(242,237,228,.14); background: none; color: rgba(242,237,228,.62); font: 500 var(--t-12) var(--body); letter-spacing: .08em; text-transform: uppercase; cursor: pointer; }
  .tog[aria-pressed='true'] { color: #f2ede4; border-color: #d88a3a; }
  .x { width: 48px; height: 48px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: #f2ede4; cursor: pointer; }
  .hint { position: absolute; left: 0; right: 0; bottom: calc(env(safe-area-inset-bottom, 0px) + var(--space-8)); margin: 0; text-align: center; font: 500 var(--t-12) var(--body); letter-spacing: .14em; text-transform: uppercase; color: rgba(242,237,228,.55); pointer-events: none; }
  .empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; margin: 0; padding: 0 12vw; text-align: center; color: rgba(242,237,228,.6); }
  .close-up { position: absolute; inset: 0; z-index: 5; display: grid; place-items: center; }
  .scrim { position: absolute; inset: 0; border: 0; background: rgba(7,6,5,.92); cursor: zoom-out; }
  figure { position: relative; margin: 0; display: flex; flex-direction: column; align-items: center; gap: var(--space-4); touch-action: none; }
  figure img { max-width: 90vw; max-height: 74vh; width: auto; height: auto; display: block; box-shadow: 0 40px 100px -30px #000; }
  blockquote { margin: 0; width: min(78vw, 420px); padding: var(--space-8) var(--space-6); background: #11141a; color: #f2ede4; font: 600 clamp(24px, 6vw, 34px)/1.2 var(--display); }
  blockquote.jar { background: #1d1510; } blockquote .label { display: block; margin-bottom: var(--space-3); color: #9fb4e6; } blockquote.jar .label { color: #e9a35a; }
  figcaption { max-width: 86vw; font: 500 var(--t-16)/1.35 var(--body); color: #f2ede4; text-align: center; }
  @media (hover: hover) { .x:hover, .tog:hover { color: #f2ede4; } }
</style>
