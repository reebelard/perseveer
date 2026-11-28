<script lang="ts">
  /**
   * Deep work. Pick a length, start; the world calms and dims, the day steps aside, and this card is all
   * that's left: the time remaining. When the block ends it logs itself (an extra, "Deep work · 90 min").
   */
  import { onMount } from 'svelte';
  import { fly, fade } from 'svelte/transition';
  import { app } from '../state.svelte';
  import { attack, dur } from '../motion';

  let { onstart, onend, oncancel }: { onstart: (min: number) => void; onend: (log: boolean) => void; oncancel?: () => void } = $props();
  let now = $state(Date.now()), custom = $state(75), asking = $state(false);
  onMount(() => { const t = setInterval(() => (now = Date.now()), 1000); return () => clearInterval(t); });
  const f = $derived(app.focus);
  const left = $derived(f ? Math.max(0, f.start + f.minutes * 60000 - now) : 0);
  const done = $derived(f ? Math.min(1, (now - f.start) / (f.minutes * 60000)) : 0);
  const mmss = (ms: number) => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0'); };
  const ends = $derived(f ? new Date(f.start + f.minutes * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
  const spent = $derived(f ? Math.round((now - f.start) / 60000) : 0);
  $effect(() => { if (f && left <= 0) onend(true); });
</script>

{#if f}
  <section class="focus running" aria-label="Deep work" in:fly={{ y: 14, duration: dur(900), easing: attack }} out:fade={{ duration: dur(400) }}>
    <div class="label">Deep work · {f.minutes} min · ends {ends}</div>
    <p class="time" aria-live="off">{mmss(left)}</p>
    <i class="bar"><b style:width={done * 100 + '%'}></b></i>
    {#if asking}
      <div class="row" in:fade={{ duration: dur(200) }}>
        {#if spent >= 5}<button class="primary" onclick={() => onend(true)}>Log {spent} min</button>{/if}
        <button onclick={() => onend(false)}>{spent >= 5 ? "Don't log it" : 'End it'}</button>
        <button onclick={() => (asking = false)}>Keep going</button>
      </div>
    {:else}
      <div class="row"><button class="quiet" onclick={() => (asking = true)}>End early</button></div>
    {/if}
  </section>
{:else}
  <section class="focus pick" aria-label="Start deep work" in:fly={{ y: 8, duration: dur(420), easing: attack }}>
    <p class="label">Deep work</p>
    <p class="lead">The world goes quiet and the day steps aside until the block is done.</p>
    <div class="lens">
      {#each [25, 50, 90, 120] as m (m)}<button onclick={() => onstart(m)}>{m}<small>min</small></button>{/each}
    </div>
    <form class="row" onsubmit={(e) => { e.preventDefault(); if (custom >= 5) onstart(Math.min(240, custom)); }}>
      <input type="number" min="5" max="240" bind:value={custom} aria-label="Minutes" /><button type="submit">Start {custom} min</button>
      {#if oncancel}<button type="button" class="quiet" onclick={oncancel}>Not now</button>{/if}
    </form>
  </section>
{/if}

<style>
  .focus { display: flex; flex-direction: column; gap: 10px; }
  /* the right third, where the day panel was, so the character stays in view */
  .running { position: fixed; right: max(5vw, 24px); top: 50%; transform: translateY(-50%); align-items: center; text-align: center; width: min(460px, 88vw); }
  @media (max-width: 760px) { .running { right: 50%; top: auto; bottom: 12vh; transform: translateX(50%); } }
  .time { margin: 0; font: 600 clamp(84px, 13vw, 150px)/0.9 var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; letter-spacing: .01em; text-shadow: 0 0 40px rgba(0,0,0,.6); }
  .bar { display: block; width: 100%; height: 2px; background: rgba(58,52,45,.6); border-radius: 1px; overflow: hidden; }
  .bar b { display: block; height: 100%; background: var(--id); transition: width 1000ms linear; }
  .pick { position: fixed; right: max(3vw, 16px); bottom: max(3vh, 16px); width: min(380px, calc(100vw - 32px)); padding: var(--space-6); border-radius: var(--radius-md);
    background: rgba(26,23,20,.95); border: 1px solid var(--line); backdrop-filter: blur(6px); z-index: 8; }
  .lead { margin: 0; font-size: 13px; color: var(--text-secondary); }
  .lens { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .lens button { display: flex; flex-direction: column; align-items: center; padding: 10px 0; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.6); color: var(--text); font: 600 24px/1 var(--display); cursor: pointer; }
  .lens small { font: 400 11px var(--body); color: var(--text-muted); margin-top: 4px; }
  .row { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
  .pick .row { justify-content: flex-start; }
  input { width: 80px; min-height: 40px; padding: 0 10px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text); font: inherit; }
  button { min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text-secondary); cursor: pointer; }
  button.primary { background: var(--id); border-color: var(--id); color: var(--on-light); font-weight: 500; }
  button.quiet { border-color: transparent; background: none; color: var(--text-muted); }
  @media (hover: hover) { button:hover { border-color: var(--id); color: var(--text); } .lens button:hover { border-color: var(--id); } }
</style>
