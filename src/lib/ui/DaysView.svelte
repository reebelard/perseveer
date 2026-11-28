<script lang="ts">
  /**
   * Every day since the start, at a glance. Current and best streak first. Won days are lit, partial
   * days fill as far as they got, missed days stay dark, and a reset (where the user chose to start
   * fresh) is marked on the day it happened. Tap a day for what was done and eaten.
   */
  import { fly, fade } from 'svelte/transition';
  import { app, type DayRecord } from '../state.svelte';
  import type { Task, Entry } from '../db';
  import { attack, dur } from '../motion';

  let { onfood, onreplay }: { onfood: (date: string) => void; onreplay?: (date: string) => void } = $props();
  let data = $state<{ days: DayRecord[]; current: number; best: number } | null>(null);
  let picked = $state<string | null>(null);
  let detail = $state<{ tasks: Task[]; entries: Entry[]; cine: { c: string; v: number; m: boolean } | null } | null>(null);

  $effect(() => { void app.streak; void app.wonToday; app.history().then((h) => (data = h)); });

  const months = $derived.by(() => {
    if (!data) return [];
    const out: { label: string; cells: (DayRecord | null)[] }[] = [];
    for (const d of data.days) {
      const [y, m, dd] = d.date.split('-').map(Number);
      const label = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      let cur = out[out.length - 1];
      if (!cur || cur.label !== label) {
        cur = { label, cells: [] }; out.push(cur);
        const lead = (new Date(y, m - 1, dd).getDay() + 6) % 7; // Monday first
        for (let i = 0; i < lead; i++) cur.cells.push(null);
      }
      cur.cells.push(d);
    }
    return out.reverse(); // newest month first
  });
  const rec = $derived(data?.days.find((d) => d.date === picked) ?? null);
  async function pick(d: DayRecord) {
    if (picked === d.date) { picked = null; return; }
    picked = d.date; detail = null; detail = await app.dayDetail(d.date);
  }
  const words: Record<DayRecord['status'], string> = { won: 'Won.', partial: 'Partly done', missed: 'Missed', empty: 'Not planned', today: 'Today, in play' };
  const fill = (d: DayRecord) => (d.status === 'won' ? 1 : d.musts ? d.mustsDone / d.musts : 0);
  const pretty = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }); };
  const fmt = (n: number) => Math.round(n).toLocaleString();
</script>

<div class="days">
  {#if data}
    <div class="streaks" in:fly={{ y: 10, duration: dur(600), easing: attack }}>
      <div class="cur"><span class="n">{data.current}</span><span class="k">day streak</span></div>
      <div class="best"><span class="n">{data.best}</span><span class="k">best</span></div>
      <div class="since"><span class="n">{data.days.length}</span><span class="k">{data.days.length === 1 ? "day" : "days"} since you started</span></div>
    </div>
    <div class="legend" aria-hidden="true">
      <span><i class="sw won"></i>Won</span><span><i class="sw part"></i>Partly</span><span><i class="sw miss"></i>Missed</span><span><i class="sw reset"></i>Started fresh</span>
    </div>

    {#each months as mo, mi (mo.label)}
      <section class="month">
        <h3>{mo.label}</h3>
        <div class="grid" role="grid" aria-label={mo.label}>
          {#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as w, wi (wi)}<span class="wd" aria-hidden="true">{w}</span>{/each}
          {#each mo.cells as d, i (d?.date ?? 'pad' + i)}
            {#if d}
              <button class="cell {d.status}" class:reset={d.reset} class:kept={d.kept} class:sel={picked === d.date} style:--f={fill(d)}
                style:animation-delay={dur(Math.min(600, (mi * 31 + i) * 9)) + 'ms'}
                aria-label={`${pretty(d.date)}: ${words[d.status]}${d.musts ? `, ${d.mustsDone} of ${d.musts} musts` : ''}${d.reset ? ', started fresh' : ''}`}
                onclick={() => pick(d)}><span>{+d.date.slice(8)}</span></button>
            {:else}<span class="pad"></span>{/if}
          {/each}
        </div>
        {#if rec && mo.cells.some((c) => c?.date === picked)}
          <div class="detail" in:fly={{ y: -6, duration: dur(380), easing: attack }} out:fade={{ duration: dur(150) }}>
            <p class="dt">{pretty(rec.date)} · <strong>{words[rec.status]}</strong>{rec.reset ? ' · started fresh' : rec.kept ? ' · kept the streak' : ''}
              {#if rec.status === 'won' && onreplay}<button class="replay" onclick={() => onreplay(rec.date)} aria-label={`Replay the cinematic for ${pretty(rec.date)}`}>Replay{detail?.cine?.m ? ' the milestone' : ''}</button>{/if}</p>
            {#if detail}
              {#if detail.tasks.length}
                <ul class="tasks">
                  {#each detail.tasks as t (t.id)}<li class:done={t.done}><i></i>{t.title}<small>{t.kind}</small></li>{/each}
                </ul>
              {:else}<p class="none">No tasks were planned.</p>{/if}
              {#if detail.entries.length}
                {@const tot = detail.entries.reduce((a, e) => ({ k: a.k + e.kcal, p: a.p + e.p, c: a.c + e.c, f: a.f + e.f }), { k: 0, p: 0, c: 0, f: 0 })}
                <button class="foodline" onclick={() => onfood(rec.date)}>
                  <span><strong>{fmt(tot.k)}</strong> kcal · P {fmt(tot.p)} · C {fmt(tot.c)} · F {fmt(tot.f)} g</span><small>{detail.entries.length} foods · open</small>
                </button>
              {:else}<p class="none">No food logged.</p>{/if}
            {/if}
          </div>
        {/if}
      </section>
    {/each}
  {/if}
</div>

<style>
  .days { display: flex; flex-direction: column; gap: var(--space-4); }
  .streaks { display: grid; grid-template-columns: auto auto 1fr; align-items: end; gap: 22px; }
  .streaks > div { display: flex; flex-direction: column; gap: 4px; }
  .n { font: 600 22px/0.9 var(--display); color: var(--text); font-variant-numeric: tabular-nums; }
  .cur .n { font-size: 56px; color: var(--text-bright); text-shadow: 0 0 24px color-mix(in srgb, var(--id) 35%, transparent); }
  .k { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); }
  .since { justify-self: end; text-align: right; }
  .legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 11px; color: var(--text-muted); }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .sw { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
  .sw.won { background: var(--id); } .sw.part { background: linear-gradient(0deg, color-mix(in srgb, var(--id) 55%, transparent) 50%, rgba(13,12,11,.7) 50%); border: 1px solid var(--line); }
  .sw.miss { border: 1px solid var(--line-strong); } .sw.reset { width: 3px; background: var(--won-text); }
  .month h3 { margin: 0 0 8px; font: 500 15px var(--display); color: var(--text-secondary); letter-spacing: .02em; }
  .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; }
  .wd { font-size: 10px; text-align: center; color: var(--text-muted); padding-bottom: 2px; }
  .pad { aspect-ratio: 1; }
  .cell { position: relative; aspect-ratio: 1; border-radius: 6px; border: 1px solid var(--line); cursor: pointer; padding: 0; overflow: hidden;
    background: linear-gradient(0deg, color-mix(in srgb, var(--id) 55%, transparent) calc(var(--f) * 100%), rgba(13,12,11,.6) calc(var(--f) * 100%));
    animation: cellIn 520ms var(--ease-attack) backwards; }
  @keyframes cellIn { from { opacity: 0; transform: scale(.9); } }
  .cell span { position: absolute; left: 5px; top: 3px; font-size: 10px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .cell.won { background: var(--id); border-color: var(--id); box-shadow: 0 0 14px -4px var(--id); }
  .cell.won span { color: var(--on-light); }
  .cell.missed { background: rgba(7,7,6,.7); border-color: var(--line-strong); }
  .cell.missed::after { content: ''; position: absolute; left: 30%; right: 30%; top: 50%; height: 1px; background: var(--line-strong); }
  .cell.kept::before { content: ''; position: absolute; left: -6px; right: -6px; bottom: 3px; border-bottom: 1px dotted color-mix(in srgb, var(--id) 70%, transparent); }
  .cell.empty { background: none; border-style: dashed; border-color: rgba(58,52,45,.55); }
  .cell.today { border-color: var(--text); animation: cellIn 520ms var(--ease-attack) backwards, today 2.8s ease-in-out 1s infinite; }
  @keyframes today { 50% { box-shadow: 0 0 0 3px color-mix(in srgb, var(--id) 30%, transparent); } }
  .cell.reset { box-shadow: inset 3px 0 0 var(--won-text); }
  .cell.sel { outline: 2px solid var(--text); outline-offset: 2px; }
  .dt { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .replay { margin-left: auto; min-height: 30px; padding: 0 12px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; font-size: 12px; }
  .replay:hover { color: var(--text); border-color: var(--text-muted); }
  .detail { margin-top: 10px; padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); border: 1px solid var(--line); background: rgba(20,18,16,.9); display: flex; flex-direction: column; gap: 8px; }
  .dt { margin: 0; font-size: 13px; color: var(--text-secondary); }
  .dt strong { color: var(--text); font-weight: 500; }
  .tasks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--text-muted); }
  .tasks li { display: flex; align-items: center; gap: 8px; }
  .tasks li.done { color: var(--text); }
  .tasks i { width: 8px; height: 8px; border-radius: 2px; border: 1px solid var(--line-strong); flex: none; }
  .tasks li.done i { background: var(--id); border-color: var(--id); }
  .tasks small { margin-left: auto; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: var(--text-muted); }
  .none { margin: 0; font-size: 12px; color: var(--text-muted); }
  .foodline { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding: 8px 10px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); font-size: 13px; cursor: pointer; text-align: left; }
  .foodline strong { color: var(--text); font-weight: 500; }
  .foodline small { color: var(--text-muted); white-space: nowrap; }
  @media (hover: hover) {
    .cell { transition: transform var(--hover-t) var(--ease-attack), border-color var(--hover-t) var(--ease-attack), box-shadow var(--hover-t) var(--ease-attack); }
    .cell:hover { transform: translateY(-2px) scale(1.04); border-color: var(--text-secondary); z-index: 1; }
    .foodline { transition: border-color var(--hover-t) var(--ease-attack), color var(--hover-t) var(--ease-attack); }
    .foodline:hover { border-color: var(--id); color: var(--text); }
  }
  .cell:active, .foodline:active { transform: scale(.96); transition-duration: 80ms; }
</style>
