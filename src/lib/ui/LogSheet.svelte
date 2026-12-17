<script lang="ts">
  /**
   * The + button's sheet: log anything in two taps. Pick what (task, meal, weight, set), then it's one field or it takes
   * you straight to the place that logs it. Task and weight are logged right here; meal and set open Fuel where they live.
   */
  import { fly, fade } from 'svelte/transition';
  import { app } from '../state.svelte';
  import { attack, release, dur } from '../motion';
  import { haptic } from '../platform';
  import { sounds } from '../audio/sounds.svelte';

  type Kind = 'task' | 'meal' | 'weight' | 'set';
  let { onclose, ontask, onmeal, onset }: { onclose: () => void; ontask: (title: string, kind: 'must' | 'extra') => void; onmeal: () => void; onset: () => void } = $props();
  let pick = $state<Kind | null>(null), title = $state(''), must = $state(true), kg = $state(''), field = $state<HTMLInputElement | null>(null);
  const todayKg = $derived(app.weights.find((w) => w.date === app.today)?.kg ?? null);
  const last = $derived(app.weights.at(-1)?.kg ?? null);
  function choose(k: Kind) {
    haptic();
    if (k === 'meal') { onclose(); onmeal(); return; }
    if (k === 'set') { onclose(); onset(); return; }
    pick = k; setTimeout(() => field?.focus(), 40);
  }
  function addTask(e: Event) { e.preventDefault(); const t = title.trim(); if (!t) return; ontask(t, must ? 'must' : 'extra'); onclose(); }
  function logKg(e: Event) { e.preventDefault(); const v = parseFloat(kg.replace(',', '.')); if (!(v > 20 && v < 400)) return; app.logWeight(v); sounds.play('confirm'); haptic(); onclose(); }
  const OPTIONS: { k: Kind; name: string; sub: () => string; d: string }[] = [
    { k: 'task', name: 'Task', sub: () => `${app.mustsTotalAll} musts today`, d: 'M5 12.5l4.2 4L19 7' },
    { k: 'meal', name: 'Meal', sub: () => (app.targets ? `${Math.round(app.totals.kcal)} of ${app.targets.kcal} kcal` : 'Type what you ate'), d: 'M6 3v8a3 3 0 0 0 6 0V3M9 11v10M16 21V3c2.5 1.2 3.5 4 3.5 7.5S18 15 16 15' },
    { k: 'weight', name: 'Weight', sub: () => (todayKg != null ? `${todayKg} kg today` : last != null ? `Last ${last} kg` : 'Morning, before food'), d: 'M5 20h14l-2-11H7L5 20ZM9 9a3 3 0 0 1 6 0' },
    { k: 'set', name: 'Set', sub: () => `${app.lifts.reduce((a, l) => a + l.sets.length, 0)} sets today`, d: 'M3 12h2M19 12h2M6 8v8M18 8v8M8.5 9.5v5M15.5 9.5v5M8.5 12h7' }
  ];
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') { e.preventDefault(); if (pick) pick = null; else onclose(); } }} />
<div class="scrim" role="presentation" onclick={onclose} transition:fade={{ duration: dur(220) }}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-label="Log" in:fly={{ y: 220, duration: dur(420), easing: attack }} out:fly={{ y: 220, duration: dur(260), easing: release }}>
  {#if !pick}
    <p class="label">Log</p>
    <div class="grid">
      {#each OPTIONS as o, i (o.k)}
        <button onclick={() => choose(o.k)} in:fly={{ y: 12, duration: dur(360), delay: dur(40 + i * 35), easing: attack }}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={o.d} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <b>{o.name}</b><small>{o.sub()}</small>
        </button>
      {/each}
    </div>
  {:else if pick === 'task'}
    <form onsubmit={addTask} in:fly={{ x: 24, duration: dur(320), easing: attack }}>
      <button type="button" class="back" onclick={() => (pick = null)}>‹ Log</button>
      <input bind:this={field} bind:value={title} maxlength="80" placeholder="What has to happen?" aria-label="Task name" enterkeyhint="done" />
      <div class="seg" role="radiogroup" aria-label="Kind">
        <button type="button" role="radio" aria-checked={must} onclick={() => (must = true)}>Must</button>
        <button type="button" role="radio" aria-checked={!must} onclick={() => (must = false)}>Extra</button>
        <button type="submit" class="go" disabled={!title.trim()}>Add</button>
      </div>
    </form>
  {:else}
    <form onsubmit={logKg} in:fly={{ x: 24, duration: dur(320), easing: attack }}>
      <button type="button" class="back" onclick={() => (pick = null)}>‹ Log</button>
      <div class="kg"><input bind:this={field} bind:value={kg} inputmode="decimal" placeholder={last != null ? String(last) : '72.5'} aria-label="Weight in kg" enterkeyhint="done" /><span>kg</span></div>
      <div class="seg"><span class="note">{todayKg != null ? 'Replaces today\'s ' + todayKg + ' kg' : 'Saved to today'}</span><button type="submit" class="go" disabled={!kg.trim()}>Log</button></div>
    </form>
  {/if}
</div>

<style>
  .scrim { position: fixed; inset: 0; z-index: 40; background: rgba(5,4,5,.55); }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 41; padding: var(--space-4) var(--space-4) calc(env(safe-area-inset-bottom, 0px) + var(--space-6)); background: var(--ink);
    border-top: 1px solid var(--sky-dim); box-shadow: 0 -24px 40px -28px var(--sky-dim); display: flex; flex-direction: column; gap: var(--space-3); }
  @media (min-width: 761px) { .sheet { left: auto; right: max(3vw, 20px); bottom: 4vh; width: min(420px, 44vw); border: 1px solid var(--sky-dim); } }
  .label { margin: 0; color: var(--sky); }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: var(--hair); }
  .grid button { display: grid; grid-template-columns: 24px 1fr; grid-template-rows: auto auto; column-gap: var(--space-3); align-items: center; min-height: 72px; padding: var(--space-3) var(--space-2); border: 0; background: var(--ink); color: var(--text); text-align: left; cursor: pointer; }
  .grid svg { grid-row: 1 / 3; color: var(--sky); }
  .grid b { font: 600 var(--t-20)/1 var(--display); color: var(--text-bright); }
  .grid small { font-size: var(--t-12); color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .grid button:active { background: #15100f; }
  form { display: flex; flex-direction: column; gap: var(--space-3); }
  .back { align-self: flex-start; min-height: 32px; padding: 0; border: 0; background: none; color: var(--text-muted); font: 500 var(--t-14) var(--body); cursor: pointer; }
  input { min-height: 48px; padding: 0 2px; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: none; color: var(--text-bright); font: 500 var(--t-20) var(--body); }
  input:focus { outline: none; border-bottom-color: var(--sky); }
  .kg { display: flex; align-items: baseline; gap: var(--space-2); }
  .kg input { flex: 1; font: 600 var(--t-44)/1 var(--display); min-height: 56px; }
  .kg span { color: var(--text-muted); font-size: var(--t-16); }
  .seg { display: flex; align-items: center; gap: var(--space-2); }
  .seg [role=radio] { min-height: 48px; padding: 0 var(--space-3); border: 0; border-bottom: 2px solid transparent; background: none; color: var(--text-muted); font: 600 var(--t-16) var(--display); cursor: pointer; }
  .seg [role=radio][aria-checked='true'] { color: var(--text-bright); border-bottom-color: var(--sky); }
  .note { flex: 1; font-size: var(--t-12); color: var(--text-muted); }
  .go { margin-left: auto; min-height: 48px; min-width: 88px; padding: 0 var(--space-6); border: 0; border-radius: var(--radius-sm); background: var(--sky); color: #140d08; font: 600 var(--t-16) var(--display); cursor: pointer; }
  .go:disabled { opacity: .35; cursor: default; }
</style>
