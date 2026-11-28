<script lang="ts">
  /**
   * Admire: the wall as a short film of your pictures, with your song. Each picture holds for a few seconds
   * with a slow push and pan, then hands over with one of six transitions, rotated so none repeats twice in
   * a row: a push-in dissolve, a page turn, depth layers sliding apart, a film-strip pass, a focus pull, and
   * (rarely) a soft light leak. With the music on, each handover starts on a downbeat.
   * Reduced motion: plain dissolves, no movement.
   */
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { wall, type Pic } from '../wall/wall.svelte';
  import { library } from '../audio/library.svelte';
  const band = library.band;
  import { getSetting, setSetting } from '../db';
  import { dur, reduced } from '../motion';

  let { pics, start = 0, onclose }: { pics: Pic[]; start?: number; onclose: () => void } = $props();
  const rm = reduced();
  let stage: HTMLDivElement, chrome = $state(true), paused = $state(false), onBeat = $state(true), idx = 0;
  let cur: HTMLDivElement | null = null, timer = 0, chromeT = 0, alive = true;
  const urls = new Map<number, Promise<string>>();
  const urlOf = (p: Pic) => { let u = urls.get(p.id); if (!u) { u = wall.full(p.id).then((x) => x ?? p.thumb); urls.set(p.id, u); } return u; };

  const CAM = 'cubic-bezier(.45,0,.15,1)', REL = 'cubic-bezier(.3,0,.1,1)';
  const HOLD = 6.2;
  type Fx = 'push' | 'fold' | 'layers' | 'strip' | 'focus' | 'leak';
  let lastFx: Fx | null = null, sinceLeak = 0;
  function nextFx(): Fx {
    if (rm) return 'push';
    const pool: Fx[] = ['push', 'fold', 'layers', 'strip', 'focus'];
    if (sinceLeak >= 5) pool.push('leak', 'leak');
    const pick = pool.filter((f) => f !== lastFx)[Math.floor(Math.random() * (pool.length - 1))] ?? 'push';
    sinceLeak = pick === 'leak' ? 0 : sinceLeak + 1; lastFx = pick; return pick;
  }

  /** One slide: a frame holding the picture, which slowly pushes and pans while it's on screen. */
  function slide(url: string, p: Pic) {
    const el = document.createElement('div'); el.className = 'slide';
    const img = document.createElement('img'); img.src = url; img.alt = ''; img.decoding = 'async';
    img.style.objectFit = p.w / p.h > 1.25 ? 'cover' : 'contain';
    el.appendChild(img); stage.appendChild(el);
    if (!rm) {
      const a = Math.random() * Math.PI * 2, d = 2.2, s0 = 1.02 + Math.random() * 0.03, s1 = s0 + 0.07;
      img.animate([{ transform: `scale(${s0}) translate(${(Math.cos(a) * d).toFixed(2)}%, ${(Math.sin(a) * d).toFixed(2)}%)` },
        { transform: `scale(${s1}) translate(${(-Math.cos(a) * d).toFixed(2)}%, ${(-Math.sin(a) * d).toFixed(2)}%)` }], { duration: (HOLD + 4) * 1000, easing: 'linear', fill: 'forwards' });
    }
    return el;
  }
  const done = (a: Animation) => a.finished.catch(() => {});

  /** Hand over from `out` to `inc` with one effect. Resolves when the old slide can go. */
  async function run(fx: Fx, out: HTMLDivElement, inc: HTMLDivElement) {
    const o = { fill: 'forwards' as const };
    if (fx === 'push' || fx === 'leak') {
      inc.style.opacity = '0';
      const a = inc.animate([{ opacity: 0, transform: 'scale(1.06)', filter: 'brightness(.7)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: dur(1700), easing: CAM, ...o });
      out.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur(1700), easing: REL, ...o });
      if (fx === 'leak') {
        const l = document.createElement('div'); l.className = 'leak'; stage.appendChild(l);
        // a warm wash drifting across, kept soft (never above a third), slow: no flash
        l.animate([{ opacity: 0, transform: 'translateX(-40%)' }, { opacity: 0.32, offset: 0.45 }, { opacity: 0, transform: 'translateX(40%)' }], { duration: 2200, easing: REL, ...o }).finished.then(() => l.remove());
      }
      await done(a); return;
    }
    if (fx === 'fold') {
      out.style.zIndex = '2'; out.style.transformOrigin = '0% 50%'; out.style.backfaceVisibility = 'hidden';
      inc.animate([{ filter: 'brightness(.45)' }, { filter: 'none' }], { duration: 1500, easing: REL, ...o });
      await done(out.animate([{ transform: 'perspective(1800px) rotateY(0deg)', filter: 'brightness(1)' }, { transform: 'perspective(1800px) rotateY(88deg)', filter: 'brightness(.25)' }], { duration: 1500, easing: CAM, ...o }));
      return;
    }
    if (fx === 'layers') {
      // the old picture splits into three bands that slide apart at their own depth
      const img = out.querySelector('img')!, t = getComputedStyle(img).transform; out.style.opacity = '0';
      const bands = [[0, 66], [33, 33], [66, 0]].map(([top, bottom], i) => {
        const b = out.cloneNode(true) as HTMLDivElement; b.style.opacity = '1'; b.style.zIndex = '2'; b.style.clipPath = `inset(${top}% 0 ${bottom}% 0)`;
        (b.querySelector('img') as HTMLImageElement).style.transform = t; stage.appendChild(b);
        const dx = [-1, 1, -1][i] * (40 + i * 18);
        return b.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${dx}%) scale(${1 + 0.06 * (2 - i)})`, opacity: 0 }], { duration: 1600 + i * 140, easing: CAM, ...o });
      });
      inc.animate([{ transform: 'scale(1.08)', filter: 'brightness(.5)' }, { transform: 'none', filter: 'none' }], { duration: 1700, easing: CAM, ...o });
      await Promise.all(bands.map(done)); bands.forEach((a) => (a.effect as KeyframeEffect).target && ((a.effect as KeyframeEffect).target as HTMLElement).remove());
      return;
    }
    if (fx === 'strip') {
      stage.classList.add('film');
      // both frames shrink onto one strip, slide past by one frame, and grow back
      out.animate([{ transform: 'translateX(0) scale(1)' }, { transform: 'translateX(-45%) scale(.86)', offset: 0.5 }, { transform: 'translateX(-100%) scale(1)' }], { duration: 1900, easing: CAM, ...o });
      const a = inc.animate([{ transform: 'translateX(100%) scale(1)' }, { transform: 'translateX(45%) scale(.86)', offset: 0.5 }, { transform: 'translateX(0) scale(1)' }], { duration: 1900, easing: CAM, ...o });
      await done(a); stage.classList.remove('film'); return;
    }
    // focus pull: the new picture racks from soft to sharp while the old one falls away
    out.animate([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(14px)' }], { duration: 1500, easing: REL, ...o });
    await done(inc.animate([{ opacity: 0, filter: 'blur(22px) brightness(.6)', transform: 'scale(1.04)' }, { opacity: 1, filter: 'blur(0) brightness(1)', transform: 'none' }], { duration: 1900, easing: CAM, ...o }));
  }

  let busy = false;
  async function go(step: number, fx?: Fx) {
    if (busy || !pics.length || !alive) return; busy = true; clearTimeout(timer);
    idx = (idx + step + pics.length) % pics.length;
    const p = pics[idx], url = await urlOf(p); void urlOf(pics[(idx + 1) % pics.length]);
    const inc = slide(url, p);
    await new Promise<void>((r) => { const im = inc.querySelector('img')!; if (im.complete) r(); else { im.onload = () => r(); im.onerror = () => r(); } });
    if (cur) { const out = cur; await run(fx ?? nextFx(), out, inc); out.remove(); }
    else inc.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur(1200), easing: REL });
    cur = inc; busy = false; schedule();
  }
  /** The next handover: after the hold, on a downbeat when the music is playing. */
  function schedule() {
    clearTimeout(timer); if (paused || !alive) return;
    const land = onBeat && library.playing ? band.landing(HOLD - 1, HOLD + 1.8) : null;
    timer = setTimeout(() => go(1), (land?.at ?? HOLD) * 1000);
  }
  function poke() { chrome = true; clearTimeout(chromeT); chromeT = setTimeout(() => (chrome = false), 2400); }
  function togglePause() { paused = !paused; if (paused) clearTimeout(timer); else schedule(); }

  /* swipe */
  let sx = 0, sy = 0;
  const down = (e: PointerEvent) => { sx = e.clientX; sy = e.clientY; };
  const up = (e: PointerEvent) => { const dx = e.clientX - sx; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - sy)) go(dx < 0 ? 1 : -1, rm ? 'push' : 'strip'); else poke(); };

  onMount(() => {
    void getSetting('wallBeat', true).then((v) => (onBeat = v));
    if (library.current != null && !library.playing) void library.start();
    idx = start - 1; void go(1); poke();
    if (location.search.includes('debug')) (window as unknown as Record<string, unknown>).__admire = (fx: Fx) => { paused = true; clearTimeout(timer); return go(1, fx); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onclose(); }
      if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1);
      if (e.key === ' ') { e.preventDefault(); togglePause(); }
    };
    addEventListener('keydown', key, true);
    return () => { alive = false; clearTimeout(timer); clearTimeout(chromeT); removeEventListener('keydown', key, true); for (const u of urls.values()) u.then((x) => x.startsWith('blob:') && URL.revokeObjectURL(x)); };
  });
</script>

<div class="admire" role="dialog" tabindex="-1" aria-modal="true" aria-label="Admire your wall" transition:fade={{ duration: dur(700) }} onpointermove={poke} onpointerdown={down} onpointerup={up}>
  <div class="stage" bind:this={stage}></div>
  <div class="vignette" aria-hidden="true"></div>
  <div class="chrome" class:on={chrome}>
    <button onclick={() => go(-1)} aria-label="Previous picture">‹</button>
    <button onclick={togglePause}>{paused ? 'Play' : 'Pause'}</button>
    <label class="beat"><input type="checkbox" bind:checked={onBeat} onchange={() => { void setSetting('wallBeat', onBeat); schedule(); }} /> On the beat</label>
    <button onclick={onclose}>Leave</button>
    <button onclick={() => go(1)} aria-label="Next picture">›</button>
  </div>
</div>

<style>
  .admire { position: fixed; inset: 0; z-index: 40; background: #030303; overflow: hidden; cursor: none; touch-action: pan-y; }
  .admire:hover .chrome.on, .chrome.on { opacity: 1; pointer-events: auto; }
  .admire:has(.chrome.on) { cursor: default; }
  .stage { position: absolute; inset: 0; perspective: 1800px; }
  .stage :global(.slide) { position: absolute; inset: 0; overflow: hidden; background: #030303; will-change: transform, opacity; }
  .stage :global(.slide img) { width: 100%; height: 100%; display: block; will-change: transform; }
  .stage :global(.leak) { position: absolute; inset: -10%; z-index: 3; pointer-events: none; mix-blend-mode: screen; opacity: 0;
    background: radial-gradient(40% 60% at 30% 40%, rgba(255,170,90,.9), transparent 70%), radial-gradient(30% 50% at 70% 60%, rgba(255,120,60,.6), transparent 70%); }
  .stage:global(.film)::before, .stage:global(.film)::after { content: ''; position: absolute; left: 0; right: 0; height: 7vh; z-index: 4; pointer-events: none;
    background: #030303 repeating-linear-gradient(90deg, transparent 0 18px, rgba(243,230,207,.10) 18px 30px, transparent 30px 40px) center / 100% 40% no-repeat; }
  .stage:global(.film)::before { top: 0; } .stage:global(.film)::after { bottom: 0; }
  .vignette { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(0,0,0,.55)); z-index: 5; }
  .chrome { position: absolute; left: 50%; bottom: max(4vh, 18px); transform: translateX(-50%); z-index: 6; display: flex; align-items: center; gap: 6px; opacity: 0; pointer-events: none; transition: opacity 600ms var(--ease-release); }
  .chrome button, .beat { min-height: 40px; min-width: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.72); color: var(--text-secondary); cursor: pointer; font-size: 13px; display: inline-flex; align-items: center; gap: 6px; }
  .beat input { accent-color: var(--id); }
  @media (hover: hover) { .chrome button:hover { border-color: var(--id); color: var(--text); } }
</style>
