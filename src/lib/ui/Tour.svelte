<script lang="ts">
  /**
   * The first-run tour: seven steps at most, each a light on one part of the tracker with two short lines about it.
   * The light glides from one part to the next; Skip ends it at any step; Esc skips, Enter or → moves on.
   * Steps can move the app first (switch a section), then the light follows where the part has moved to.
   */
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { dur } from '../motion';
  export interface Step { target: string; title: string; body: string; before?: () => void }
  let { steps, onclose }: { steps: Step[]; onclose: (finished: boolean) => void } = $props();
  let i = $state(0), rect = $state<{ x: number; y: number; w: number; h: number } | null>(null), card = $state<HTMLElement | null>(null), cardH = $state(160);
  let follow = 0;
  /** keep the light on its part for a moment after each step starts (sections slide in; the light rides along) */
  function track(ms: number) {
    cancelAnimationFrame(follow); const t0 = performance.now();
    const f = () => {
      const el = document.querySelector(steps[i].target) as HTMLElement | null, r = el?.getBoundingClientRect();
      if (r && r.width) { const pad = 8, top = Math.max(4, r.top - pad), bottom = Math.min(innerHeight - 4, r.bottom + pad); rect = { x: Math.max(4, r.left - pad), y: top, w: Math.min(innerWidth - 8, r.width + 2 * pad), h: Math.max(24, bottom - top) }; }
      if (performance.now() - t0 < ms) follow = requestAnimationFrame(f);
    };
    f();
  }
  function go(n: number) { if (n >= steps.length) { onclose(true); return; } i = n; steps[i].before?.(); track(700); }
  onMount(() => { go(0); const r = () => track(50); addEventListener('resize', r); return () => { removeEventListener('resize', r); cancelAnimationFrame(follow); }; });
  $effect(() => { if (card) cardH = card.offsetHeight; });
  // the card sits on whichever side of the light has more room, clear of it
  const place = $derived.by(() => {
    if (!rect) return { top: innerHeight / 2 - cardH / 2 };
    const below = innerHeight - (rect.y + rect.h), above = rect.y;
    return below >= cardH + 24 || below > above ? { top: Math.min(innerHeight - cardH - 16, rect.y + rect.h + 14) } : { top: Math.max(16, rect.y - cardH - 14) };
  });
  function key(e: KeyboardEvent) { if (e.key === 'Escape') { e.preventDefault(); onclose(false); } else if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); } }
</script>

<svelte:window onkeydown={key} />
<div class="tour" role="dialog" aria-modal="true" aria-label="How Perseveer works" transition:fade={{ duration: dur(260) }}>
  <div class="light" class:none={!rect} style:left={(rect?.x ?? innerWidth / 2) + 'px'} style:top={(rect?.y ?? innerHeight / 2) + 'px'} style:width={(rect?.w ?? 0) + 'px'} style:height={(rect?.h ?? 0) + 'px'}></div>
  <div class="card" bind:this={card} style:top={place.top + 'px'} aria-live="polite">
    <p class="label">{i + 1} of {steps.length}</p>
    {#key i}<div class="txt" in:fade={{ duration: dur(260) }}><h2>{steps[i].title}</h2><p>{steps[i].body}</p></div>{/key}
    <div class="row">
      <button class="skip" onclick={() => onclose(false)}>Skip</button>
      <span class="dots" aria-hidden="true">{#each steps as _, k}<i class:on={k === i}></i>{/each}</span>
      <button class="next" onclick={() => go(i + 1)}>{i === steps.length - 1 ? 'Start' : 'Next'}</button>
    </div>
  </div>
</div>

<style>
  .tour { position: fixed; inset: 0; z-index: 60; }
  /* the light: a clear window in the dark, gliding between parts */
  .light { position: fixed; border-radius: 12px; box-shadow: 0 0 0 200vmax rgba(6,5,5,.74), 0 0 0 1px var(--sky-dim), 0 0 32px 2px var(--sky-dim);
    transition: left 480ms var(--ease-page), top 480ms var(--ease-page), width 480ms var(--ease-page), height 480ms var(--ease-page); pointer-events: none; }
  .light.none { box-shadow: 0 0 0 200vmax rgba(6,5,5,.74); }
  .card { position: fixed; left: 50%; width: min(360px, calc(100vw - 32px)); transform: translateX(-50%); padding: var(--space-4); background: var(--ink); border-top: 1px solid var(--sky);
    display: flex; flex-direction: column; gap: var(--space-2); transition: top 480ms var(--ease-page); box-shadow: 0 24px 60px -20px #000; }
  .label { margin: 0; color: var(--sky); }
  h2 { margin: 0 0 var(--space-1); font: 600 var(--t-20)/1.15 var(--display); color: var(--text-bright); }
  .txt p { margin: 0; font: 400 var(--t-14)/1.5 var(--body); color: var(--text-secondary); }
  .row { display: flex; align-items: center; gap: var(--space-3); margin-top: var(--space-2); }
  .skip { min-height: 48px; padding: 0; border: 0; background: none; color: var(--text-muted); font: 500 var(--t-14) var(--body); cursor: pointer; }
  .dots { flex: 1; display: flex; justify-content: center; gap: 6px; }
  .dots i { width: 5px; height: 5px; border-radius: 50%; background: var(--line); transition: background 260ms, transform 260ms var(--ease-attack); }
  .dots i.on { background: var(--sky); transform: scale(1.3); }
  .next { min-height: 48px; min-width: 96px; padding: 0 var(--space-6); border: 0; border-radius: var(--radius-full); background: var(--sky); color: #140d08; font: 600 var(--t-16) var(--display); cursor: pointer; }
  .next:active { transform: scale(.96); }
  @media (hover: hover) { .skip:hover { color: var(--text); } }
  @media (prefers-reduced-motion: reduce) { .light, .card { transition-duration: 1ms; } }
</style>
