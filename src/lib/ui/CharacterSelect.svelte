<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { IDENTITIES } from '../state.svelte';
  import { createSelect, type Select } from '../select/select';
  import type { CharacterId } from '../world/characters';
  import HoldRing from './HoldRing.svelte';
  import { release, dur } from '../motion';

  let { start = 'hero', onchosen }: { start?: string; onchosen: (id: string) => void } = $props();
  const STATIONS = [
    { id: 'hero', note: 110, motion: [0.22, 0.25, 15] }, { id: 'warrior', note: 98, motion: [-0.12, 0.4, 13] },
    { id: 'machine', note: 82.4, motion: [0.9, 0.08, 9] }, { id: 'underdog', note: 73.4, motion: [-2.6, 0.03, 8] },
    { id: 'monk', note: 130.8, motion: [0.12, 0.5, 18] }, { id: 'phoenix', note: 87.3, motion: [0.55, 0.35, 16] },
    { id: 'firstlight', note: 92.5, motion: [0.3, 0.3, 12] }
  ] as const;
  const ids = STATIONS.map((s) => IDENTITIES.find((i) => i.k === s.id)!);
  let canvas: HTMLCanvasElement;
  let sel = $state.raw<Select | null>(null);
  let index = $state(Math.max(0, STATIONS.findIndex((s) => s.id === start)));
  let loaded = $state(0), cold = $state(true), chosen = $state(false), holdP = $state(0);
  const cur = $derived(ids[index]);

  onMount(() => {
    sel = createSelect(canvas, STATIONS.map((s, i) => ({ id: s.id as CharacterId, colour: ids[i].colour, note: s.note, motion: [...s.motion] as [number, number, number] })), index);
    sel.onArrive((i) => (index = i));
    sel.onLoad((n) => (loaded = n));
    const t = setTimeout(() => (cold = false), dur(2600));
    let wheelAcc = 0, wheelLock = 0;
    const onWheel = (e: WheelEvent) => {
      if (chosen) return; const now = performance.now(); if (now < wheelLock) return;
      wheelAcc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(wheelAcc) > 60) { wheelAcc > 0 ? sel!.next() : sel!.prev(); wheelAcc = 0; wheelLock = now + 650; }
    };
    const onKey = (e: KeyboardEvent) => { if (chosen) return; if (e.key === 'ArrowRight') sel!.next(); if (e.key === 'ArrowLeft') sel!.prev(); };
    let dx0: number | null = null;
    const down = (e: PointerEvent) => { dx0 = e.clientX; sel!.unlockAudio(); };
    const move = (e: PointerEvent) => { if (dx0 === null || chosen) return; const d = e.clientX - dx0; if (Math.abs(d) > 70) { d < 0 ? sel!.next() : sel!.prev(); dx0 = e.clientX; } };
    const up = () => (dx0 = null);
    addEventListener('wheel', onWheel, { passive: true }); addEventListener('keydown', onKey);
    canvas.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);
    return () => { clearTimeout(t); removeEventListener('wheel', onWheel); removeEventListener('keydown', onKey); removeEventListener('pointermove', move); removeEventListener('pointerup', up); sel?.dispose(); };
  });
  function choose() {
    chosen = true; sel?.choose();
    setTimeout(() => onchosen(cur.k), dur(1900));
  }
</script>

<div class="cs" style:--id={cur.colour} out:fade={{ duration: dur(900), easing: release }}>
  <canvas bind:this={canvas} aria-label="Six characters on a dark stage. Use the arrows or the list to move between them."></canvas>

  {#if cold}
    <div class="cold" aria-hidden="true" out:fade={{ duration: dur(700), easing: release }}><i></i><p>Who are you becoming?</p></div>
  {/if}

  <p class="q" class:on={!cold}>Who are you becoming?</p>
  {#if !cold && !chosen && sel && !sel.isLoaded(index) && loaded < ids.length}<p class="loading" in:fade={{ duration: dur(300) }}>Lighting the set…</p>{/if}

  <div class="card" class:on={!cold} class:gone={chosen}>
    <div class="label">{index + 1} of {ids.length}</div>
    {#key index}
      <h1 class="name">{cur.name}</h1>
      <p class="line">{cur.line}</p>
    {/key}
    <div class="nav">
      <button class="arrow" aria-label="Previous character" disabled={index === 0 || chosen} onclick={() => sel?.prev()}>‹</button>
      <div class="dots" role="tablist" aria-label="Characters">
        {#each ids as id, i (id.k)}
          <button role="tab" aria-selected={i === index} aria-label={id.name} style:--c={id.colour} disabled={chosen} onclick={() => sel?.goTo(i)}></button>
        {/each}
      </div>
      <button class="arrow" aria-label="Next character" disabled={index === ids.length - 1 || chosen} onclick={() => sel?.next()}>›</button>
    </div>
  </div>

  <div class="choose" class:on={!cold}>
    {#key index}
      <HoldRing big ms={3000} label={'Hold to become ' + cur.name.replace('The ', '')} done="Chosen" onprogress={(p) => { holdP = p; sel?.setHold(p); }} onhold={choose} />
    {/key}
    <p class="hint" class:show={holdP > 0 && holdP < 1}>Keep holding</p>
  </div>
</div>

<style>
  .cs { position: fixed; inset: 0; background: #050504; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .cold { position: absolute; inset: 0; display: grid; place-items: center; background: #050504; pointer-events: none; }
  .cold i { position: absolute; top: 50%; left: 50%; height: 1px; width: 0; background: var(--text-bright); transform: translate(-50%, 44px); box-shadow: 0 0 18px 2px rgba(243,230,207,.5);
    animation: line 1100ms var(--ease-attack) 200ms forwards; }
  .cold p { margin: 0; font: 600 clamp(36px, 5vw, 60px)/1 var(--display); color: var(--text-bright); opacity: 0; padding: 0.12em 0.2em 0.22em; clip-path: inset(0 50% 0 50%);
    animation: reveal 1000ms var(--ease-release) 700ms forwards; }
  @keyframes line { to { width: min(420px, 70vw); } }
  @keyframes reveal { to { opacity: 1; clip-path: inset(0 0 0 0); } }
  .q { position: absolute; top: max(4vh, 20px); left: max(4vw, 24px); margin: 0; font: 600 20px var(--display); color: var(--text-secondary); opacity: 0; transform: translateY(-6px);
    transition: opacity 800ms var(--ease-release), transform 900ms var(--ease-attack); }
  .q.on { opacity: 1; transform: none; }
  .loading { position: absolute; top: 50%; width: 100%; text-align: center; margin: 0; color: var(--text-muted); }
  .card { position: absolute; left: max(4vw, 24px); bottom: max(6vh, 28px); max-width: 560px; display: flex; flex-direction: column; gap: 6px;
    opacity: 0; transform: translateY(12px); transition: opacity 900ms var(--ease-release), transform 1000ms var(--ease-attack); }
  .card.on { opacity: 1; transform: none; }
  .card.gone { opacity: 0; transform: translateY(8px); transition-duration: 600ms; }
  .card .label { color: var(--id); transition: color 600ms; }
  .name { margin: 0; font: 600 clamp(48px, 7vw, 88px)/.92 var(--display); color: var(--text-bright);
    -webkit-mask-image: linear-gradient(100deg, #000 40%, rgba(0,0,0,.15) 50%, transparent 60%); mask-image: linear-gradient(100deg, #000 40%, rgba(0,0,0,.15) 50%, transparent 60%);
    -webkit-mask-size: 260% 100%; mask-size: 260% 100%; -webkit-mask-position: 100% 0; mask-position: 100% 0; animation: sweep 1100ms var(--ease-release) 260ms forwards; }
  @keyframes sweep { to { -webkit-mask-position: 0 0; mask-position: 0 0; } }
  .line { margin: 0; color: var(--text-secondary); font-size: 16px; opacity: 0; animation: up 700ms var(--ease-attack) 700ms forwards; }
  @keyframes up { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  .nav { display: flex; align-items: center; gap: var(--space-3); margin-top: var(--space-3); }
  .arrow { width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--line); background: rgba(13,12,11,.5); color: var(--text); font-size: 24px; line-height: 1; cursor: pointer; transition: border-color 200ms, opacity 200ms; }
  .arrow:hover:not(:disabled) { border-color: var(--id); }
  .arrow:disabled { opacity: .3; cursor: default; }
  .dots { display: flex; gap: 8px; }
  .dots button { width: 10px; height: 10px; padding: 0; border-radius: 50%; border: 1px solid var(--c); background: transparent; cursor: pointer; transition: background 300ms, transform 300ms var(--ease-attack); }
  .dots button[aria-selected='true'] { background: var(--c); transform: scale(1.3); }
  .choose { position: absolute; right: max(4vw, 24px); bottom: max(6vh, 28px); display: flex; flex-direction: column; align-items: flex-end; gap: 4px; opacity: 0; transition: opacity 900ms var(--ease-release) 300ms; }
  .choose.on { opacity: 1; }
  .hint { margin: 0; font-size: 12px; color: var(--text-muted); opacity: 0; transition: opacity 200ms; }
  .hint.show { opacity: 1; }
  @media (max-width: 760px) { .choose { left: 24px; right: auto; bottom: 24px; align-items: flex-start; } .card { bottom: 130px; } }
</style>
