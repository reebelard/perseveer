<script lang="ts">
  import { app } from '../state.svelte';
  import { addDays, prettyDay } from '../time';
  import AddTask from './AddTask.svelte';
  import TaskBand from './TaskBand.svelte';
  import HoldRing from './HoldRing.svelte';
  import { sounds } from '../audio/sounds.svelte';
  let { onclose, onsealed }: { onclose: () => void; onsealed?: () => void } = $props();
  const canRepeat = $derived(!app.tomorrowSealed && app.musts.length > 0 && !app.tomorrow.some((t) => t.kind === 'must'));
  const k = $derived(addDays(app.today, 1));
  /* the night's line and energy: optional, saved as you go */
  let line = $state(app.todayLine), energy = $state<number | null>(app.todayEnergy);
  const saveRef = () => void app.saveReflection(line, energy);
</script>
<div class="sheet" role="dialog" aria-modal="true" aria-label="Set tomorrow">
  <div class="label">Night · {prettyDay(k)}</div>
  <p class="today">Today · {app.wonToday ? 'Won.' : app.mustsTotalAll ? `${app.mustsDoneAll} of ${app.mustsTotalAll} musts` : 'nothing planned'}{app.streak ? ` · ${app.streak} won in a row` : ''}</p>
  <div class="ref">
    <input bind:value={line} onblur={saveRef} onkeydown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} maxlength="140" placeholder="What won today? One line." aria-label="What won today" />
    <div class="en" role="radiogroup" aria-label="Energy today, 1 to 5"><span>Energy</span>{#each [1, 2, 3, 4, 5] as n (n)}<button role="radio" aria-checked={energy === n} onclick={() => { energy = energy === n ? null : n; saveRef(); }}>{n}</button>{/each}</div>
  </div>
  <h2 class="title">{app.tomorrowSealed ? 'Tomorrow is sealed. It will be waiting.' : 'Set tomorrow, then seal it.'}</h2>
  <div class="list">
    {#each app.tomorrow as t (t.uid)}<TaskBand task={t} onremove={app.tomorrowSealed ? undefined : () => app.removeTask(t)} />{/each}
    {#if canRepeat}<button class="repeat" onclick={() => app.repeatMusts()}>Same musts as today</button>{/if}
    {#if !app.tomorrowSealed}<AddTask onadd={(title, kind) => app.addTask(k, title, kind)} placeholder="Tomorrow's first must" />{/if}
  </div>
  <div class="foot">
    {#if !app.tomorrowSealed && app.tomorrow.some((t) => t.kind === 'must')}
      <HoldRing label="Hold to seal tomorrow" done="Sealed" onhold={() => { app.sealTomorrow(); sounds.play('seal'); onsealed?.(); }} />
    {/if}
    <button class="close" onclick={onclose}>{app.tomorrowSealed ? 'Close' : 'Not now'}</button>
  </div>
</div>
<style>
  .sheet { position: fixed; right: max(3vw, 16px); bottom: max(3vh, 16px); width: min(420px, calc(100vw - 32px)); padding: var(--space-6); border-radius: var(--radius-md);
    background: rgba(26,23,20,.94); border: 1px solid var(--line); display: flex; flex-direction: column; gap: var(--space-4); backdrop-filter: blur(6px);
    animation: arrive 420ms var(--ease-attack) both; }
  @keyframes arrive { from { opacity: 0; transform: translateY(14px); } }
  .title { margin: 0; }
  .today { margin: 0; font-size: 13px; color: var(--text-muted); }
  .repeat { align-self: flex-start; min-height: 36px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px dashed var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  .repeat:hover { color: var(--text); }
  .ref { display: flex; flex-direction: column; gap: 6px; }
  .ref input { min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; }
  .en { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--text-muted); }
  .en span { margin-right: 6px; }
  .en button { width: 34px; min-height: 30px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-muted); cursor: pointer; font-variant-numeric: tabular-nums; }
  .en button[aria-checked='true'] { border-color: var(--id); color: var(--text); }
  .list { display: flex; flex-direction: column; gap: var(--space-2); }
  .foot { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
  .close { min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; margin-left: auto; }
</style>
