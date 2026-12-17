<script lang="ts">
  /** Repeat rules and habits: make one in a few taps, see each one's streak, pause or stop it. */
  import { untrack } from 'svelte';
  import { goals } from '../goalsStore.svelte';
  import { app } from '../state.svelte';
  import { describe, parseAmount, WEEKDAYS, WEEKEND, type Rule, type HabitType, type Routine } from '../routines';
  import type { Kind } from '../db';
  let { onclose, title: start = '', kind: startKind = 'must' }: { onclose: () => void; title?: string; kind?: Kind } = $props();

  type Pick = 'daily' | 'weekdays' | 'weekends' | 'days' | 'every' | 'weekly';
  let title = $state(untrack(() => start)), kind = $state<Kind>(untrack(() => startKind)), pick = $state<Pick>('daily');
  let days = $state<number[]>([1, 3, 5]), every = $state(2), times = $state(3), rest = $state<number[]>([]);
  let type = $state<HabitType>('yes'), target = $state<number | null>(null), unit = $state('');
  let confirmStop = $state<string | null>(null), exp = $state('');
  const DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const ORDER = [1, 2, 3, 4, 5, 6, 0];
  // an amount in the name sets the habit's amount ("Run 5 km" → 5 km)
  $effect(() => { const a = parseAmount(title); if (a && target == null) { target = a.target; unit = a.unit; type = a.type; } });
  const rule = $derived<Rule>(pick === 'daily' ? { t: 'daily' } : pick === 'weekdays' ? { t: 'days', days: WEEKDAYS } : pick === 'weekends' ? { t: 'days', days: WEEKEND }
    : pick === 'days' ? { t: 'days', days: [...days].sort() } : pick === 'every' ? { t: 'every', n: every } : { t: 'weekly', times });
  const canRest = $derived(pick === 'daily' || pick === 'every' || pick === 'weekly');
  const valid = $derived(!!title.trim() && (pick !== 'days' || days.length > 0) && (type === 'yes' || type === 'avoid' || (target ?? 0) > 0));
  const toggleIn = (list: number[], d: number) => (list.includes(d) ? list.filter((x) => x !== d) : [...list, d]);

  async function save(e: Event) {
    e.preventDefault(); if (!valid) return;
    const r: Omit<Routine, 'id' | 'from'> = { title: (type === 'avoid' && !/^no\b/i.test(title.trim()) ? 'No ' : '') + title.trim(), kind, rule, type, rest: canRest ? rest : [] };
    if (exp) r.exp = exp;
    if ((type === 'count' || type === 'time') && target) { r.target = target; r.unit = unit.trim() || (type === 'time' ? 'min' : 'times'); }
    await app.addRoutine(r);
    title = ''; target = null; unit = ''; type = 'yes'; rest = [];
  }
  const routines = $derived([...app.routines].sort((a, b) => Number(!!a.paused) - Number(!!b.paused)));
</script>
<div class="sheet" role="dialog" aria-modal="true" aria-label="Repeats and habits">
  <div class="label">Repeats and habits</div>
  <form class="new" onsubmit={save}>
    <input bind:value={title} placeholder="Run 5 km, Read 20 pages, No sugar…" aria-label="What repeats" maxlength="80" />
    <div class="seg" role="radiogroup" aria-label="Must or extra">
      <button type="button" role="radio" aria-checked={kind === 'must'} onclick={() => (kind = 'must')}>Must</button>
      <button type="button" role="radio" aria-checked={kind === 'extra'} onclick={() => (kind = 'extra')}>Extra</button>
    </div>
    <div class="chips" role="radiogroup" aria-label="When">
      {#each [['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends'], ['days', 'Pick days'], ['every', 'Every few days'], ['weekly', 'Times a week']] as const as [k, l] (k)}
        <button type="button" role="radio" aria-checked={pick === k} onclick={() => (pick = k)}>{l}</button>
      {/each}
    </div>
    {#if pick === 'days'}
      <div class="days" role="group" aria-label="Days">{#each ORDER as d (d)}<button type="button" aria-pressed={days.includes(d)} aria-label={NAMES[d]} onclick={() => (days = toggleIn(days, d))}>{DAY[d]}</button>{/each}</div>
    {:else if pick === 'every'}
      <label class="num">Every <input type="number" min="2" max="14" bind:value={every} /> days</label>
    {:else if pick === 'weekly'}
      <label class="num"><input type="number" min="1" max="7" bind:value={times} /> times a week <small>an extra while there's room, a must when the days run out</small></label>
    {/if}
    <div class="chips" role="radiogroup" aria-label="Kind of habit">
      {#each [['yes', 'Yes or no'], ['count', 'An amount'], ['time', 'Time'], ['avoid', 'Avoid']] as const as [k, l] (k)}
        <button type="button" role="radio" aria-checked={type === k} onclick={() => (type = k)}>{l}</button>
      {/each}
    </div>
    {#if type === 'count' || type === 'time'}
      <label class="num"><input type="number" min="0.1" step="any" bind:value={target} aria-label="Amount" /> <input class="unit" bind:value={unit} placeholder={type === 'time' ? 'min' : 'km, pages…'} aria-label="Unit" maxlength="12" /> <small>part of it counts toward the day</small></label>
    {:else if type === 'avoid'}
      <p class="hint">Tick it at night when you kept it.</p>
    {/if}
    {#if canRest}
      <div class="rest"><span>Rest days</span><div class="days" role="group" aria-label="Rest days">{#each ORDER as d (d)}<button type="button" aria-pressed={rest.includes(d)} aria-label={'Rest on ' + NAMES[d]} onclick={() => (rest = toggleIn(rest, d))}>{DAY[d]}</button>{/each}</div></div>
    {/if}
    {#if goals.linkable.length}<label class="link">Serves <select bind:value={exp} aria-label="Expedition this serves"><option value="">No Expedition</option>{#each goals.linkable as x}<option value={x.id}>{x.title}{goals.starOf(x.star) ? ` · ${goals.starOf(x.star)?.title}` : ''}</option>{/each}</select></label>{/if}
    <button class="go" type="submit" disabled={!valid}>Add</button>
  </form>

  {#if routines.length}
    <ul class="list">
      {#each routines as r (r.id)}
        {@const s = app.habits[r.id]}
        <li class:paused={r.paused}>
          <div class="what"><strong>{r.title}</strong><small>{describe(r)}{r.target ? ` · ${r.target} ${r.unit ?? ''}` : ''}{r.kind === 'extra' && r.rule.t !== 'weekly' ? ' · extra' : ''}{r.paused ? ' · paused' : ''}</small></div>
          <div class="st" title="Current streak, and the best">{s?.current ?? 0}<small>{s?.unit === 'weeks' ? 'wk' : 'd'} · best {s?.best ?? 0}</small></div>
          <div class="acts">
            <button onclick={() => app.pauseRoutine(r.id, !r.paused)}>{r.paused ? 'Resume' : 'Pause'}</button>
            {#if confirmStop === r.id}<button class="stop" onclick={() => { void app.removeRoutine(r.id); confirmStop = null; }}>Stop it</button>
            {:else}<button onclick={() => (confirmStop = r.id)} aria-label={'Stop ' + r.title}>Stop</button>{/if}
          </div>
        </li>
      {/each}
    </ul>
    <p class="hint">Stopping keeps its past days. Paused habits don't break their streak.</p>
  {/if}
  <button class="close" onclick={onclose}>Close</button>
</div>
<style>
  .sheet { position: fixed; right: max(3vw, 16px); bottom: max(3vh, 16px); width: min(440px, calc(100vw - 32px)); max-height: calc(100vh - 6vh - 32px); overflow: auto; padding: var(--space-6); border-radius: var(--radius-md);
    background: rgba(26,23,20,.96); border: 1px solid var(--line); display: flex; flex-direction: column; gap: var(--space-4); backdrop-filter: blur(6px); animation: arrive 420ms var(--ease-attack) both; }
  @keyframes arrive { from { opacity: 0; transform: translateY(14px); } }
  .new { display: flex; flex-direction: column; gap: var(--space-3); }
  input { min-height: 44px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; }
  .num input { width: 72px; min-height: 36px; text-align: center; } .num input.unit { width: 110px; text-align: left; }
  .num { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--text-secondary); font-size: 14px; }
  small { color: var(--text-muted); font-size: 12px; }
  .seg { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden; }
  .seg button, .chips button, .days button, .acts button { border: 0; background: none; color: var(--text-muted); cursor: pointer; font-size: 13px; min-height: 36px; }
  .seg button[aria-checked='true'] { background: var(--surface-raised); color: var(--text); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chips button { padding: 0 12px; border: 1px solid var(--line); border-radius: 999px; }
  .chips button[aria-checked='true'] { border-color: var(--id); color: var(--text); }
  .days { display: flex; gap: 4px; }
  .days button { width: 36px; border: 1px solid var(--line); border-radius: var(--radius-sm); }
  .days button[aria-pressed='true'] { background: var(--surface-raised); color: var(--text); border-color: var(--line-strong); }
  .rest { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--text-secondary); font-size: 13px; }
  .hint { margin: 0; color: var(--text-muted); font-size: 12px; }
  .go { min-height: 44px; border-radius: var(--radius-sm); border: 1px solid var(--id); background: transparent; color: var(--text); cursor: pointer; font-weight: 500; }
  .go:disabled { opacity: .35; border-color: var(--line); cursor: default; }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .list li { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 10px 12px; border: 1px solid var(--line); border-radius: var(--radius-sm); }
  .list li.paused { opacity: .6; }
  .what { display: flex; flex-direction: column; gap: 2px; min-width: 0; } .what strong { font-weight: 500; overflow-wrap: anywhere; }
  .st { font-size: 20px; font-variant-numeric: tabular-nums; text-align: right; line-height: 1.1; } .st small { display: block; font-size: 11px; }
  .acts { grid-column: 1 / -1; display: flex; gap: 6px; }
  .acts button { padding: 0 12px; border: 1px solid var(--line); border-radius: var(--radius-sm); }
  .acts .stop { border-color: #b4553f; color: var(--text); }
  .close { align-self: flex-end; min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  @media (hover: hover) { .chips button:hover, .days button:hover, .acts button:hover, .seg button:hover { color: var(--text); } .go:not(:disabled):hover { background: var(--id); color: var(--on-light); } }
  button:active { transform: scale(.97); }
  .link { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); }
  .link select { flex: 1; min-height: 38px; padding: 0 8px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; font-size: 14px; color-scheme: dark; }
</style>
