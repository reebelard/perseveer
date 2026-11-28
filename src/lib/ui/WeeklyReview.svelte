<script lang="ts">
  /**
   * The weekly review: a short recap that plays in, one line at a time, over the world. Days won, the best
   * day, the streak across the week, calorie and protein consistency, training (when Garmin is connected),
   * then one line on what to work on next week. Every number is real; nothing is projected.
   */
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { app, type DayRecord } from '../state.svelte';
  import { attack, dur } from '../motion';
  import { getSetting, setSetting } from '../db';

  let { week, onclose }: { week: string; onclose: () => void } = $props();
  let first = $state(false);
  let r = $state<null | { days: DayRecord[]; won: number; best: DayRecord | null; from: number; to: number; kcal: number; p: number; fed: number; next: string }>(null);

  const label = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }); };
  const range = (k: string) => { const [y, m, d] = k.split('-').map(Number), a = new Date(y, m - 1, d), b = new Date(y, m - 1, d + 6); return `${a.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${b.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`; };

  onMount(async () => {
    const h = await app.history(), t = app.targets;
    const end = (() => { const [y, m, d] = week.split('-').map(Number), x = new Date(y, m - 1, d + 6); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; })();
    const days = h.days.filter((d) => d.date >= week && d.date <= end);
    // the run on the day before the week, and at its end
    let run = 0, from = 0, to = 0;
    for (const d of h.days) { if (d.status === 'won') run++; else if (d.reset) run = 0; if (d.date < week) from = run; if (d.date <= end) to = run; }
    const won = days.filter((d) => d.status === 'won').length;
    // best day: won, most done, closest to the food targets
    const score = (d: DayRecord) => (d.status === 'won' ? 10 : 0) + d.mustsDone + d.extrasDone * 0.5 + (t && d.kcal ? 2 - Math.min(2, Math.abs(d.kcal - t.kcal) / t.kcal * 5) + Math.min(1, d.p / t.p) : 0);
    const best = days.length ? [...days].sort((a, b) => score(b) - score(a))[0] : null;
    const fed = days.filter((d) => d.kcal > 0);
    const kcal = t ? fed.filter((d) => Math.abs(d.kcal - t.kcal) <= t.kcal * 0.1).length : 0, p = t ? fed.filter((d) => d.p >= t.p * 0.9).length : 0;
    const planned = days.filter((d) => d.musts > 0).length;
    const next = won < planned - 2 ? 'Next week: win one more day than this one.'
      : t && fed.length >= 3 && p < fed.length / 2 ? 'Next week: protein to target on more days.'
      : t && fed.length >= 3 && kcal < fed.length / 2 ? 'Next week: calories within 10% of target on more days.'
      : !fed.length && t ? 'Next week: log what you eat, even roughly.'
      : 'Next week: the same again. It is working.';
    // the first perfect week gets its own line, once
    if (won === 7 && !(await getSetting('perfectWeek', false))) { first = true; await setSetting('perfectWeek', week); }
    r = { days, won, best, from, to, kcal, p, fed: fed.length, next };
  });
  const d = (i: number) => dur(500 + i * 650);
</script>

<div class="review" role="dialog" aria-modal="true" aria-label="Your week" transition:fade={{ duration: dur(600) }}>
  <button class="scrim" aria-label="Close" onclick={onclose}></button>
  {#if r}
    <div class="body">
      <p class="label" in:fly={{ y: 10, duration: dur(700), delay: dur(150), easing: attack }}>Your week · {range(week)}</p>
      {#if first}<p class="first" in:fly={{ y: 10, duration: dur(800), delay: dur(300), easing: attack }}>Your first perfect week.</p>{/if}
      <h2 in:fly={{ y: 16, duration: dur(900), delay: d(0), easing: attack }}><span class="n">{r.won}</span> of {r.days.length} days won</h2>
      <div class="dots" in:fade={{ duration: dur(600), delay: d(0) }}>{#each r.days as x, i (x.date)}<i class={x.status} style:animation-delay={dur(700 + i * 90) + 'ms'}></i>{/each}</div>
      <dl>
        {#if r.best}<div in:fly={{ y: 10, duration: dur(700), delay: d(1), easing: attack }}><dt>Best day</dt><dd>{label(r.best.date)}{r.best.status === 'won' ? ' · won' : ''}</dd></div>{/if}
        <div in:fly={{ y: 10, duration: dur(700), delay: d(2), easing: attack }}><dt>Streak</dt><dd>{r.from} → <strong>{r.to}</strong>{r.to < r.from ? ' · started fresh' : ''}</dd></div>
        {#if app.targets}
          <div in:fly={{ y: 10, duration: dur(700), delay: d(3), easing: attack }}><dt>Calories</dt><dd><b class="ck">{r.kcal}</b> of {r.fed} logged days within 10%</dd></div>
          <div in:fly={{ y: 10, duration: dur(700), delay: d(4), easing: attack }}><dt>Protein</dt><dd><b class="cp">{r.p}</b> of {r.fed} logged days at target</dd></div>
        {/if}
        <div in:fly={{ y: 10, duration: dur(700), delay: d(5), easing: attack }}><dt>Training</dt><dd class="muted">Garmin isn't connected yet.</dd></div>
      </dl>
      <p class="next" in:fly={{ y: 12, duration: dur(900), delay: d(6), easing: attack }}>{r.next}</p>
      <button class="close" in:fade={{ duration: dur(500), delay: d(7) }} onclick={onclose}>Close</button>
    </div>
  {/if}
</div>

<style>
  .review { position: fixed; inset: 0; z-index: 45; display: flex; align-items: center; justify-content: flex-start; padding: 0 max(6vw, 24px); }
  .scrim { position: absolute; inset: 0; border: 0; cursor: default; background: linear-gradient(90deg, rgba(5,5,4,.94) 0 50%, rgba(5,5,4,.82)); }
  .body { position: relative; display: flex; flex-direction: column; gap: 18px; max-width: 520px; }
  .first { margin: 0; font: 500 20px var(--display); color: var(--won-text); letter-spacing: .02em; }
  h2 { margin: 0; font: 600 clamp(34px, 4.6vw, 52px)/1 var(--display); color: var(--text); }
  h2 .n { font-size: 1.6em; color: var(--text-bright); }
  .dots { display: flex; gap: 6px; }
  .dots i { width: 22px; height: 22px; border-radius: 5px; background: rgba(58,52,45,.4); animation: pop 500ms var(--ease-attack) backwards; }
  .dots i.won { background: var(--id); box-shadow: 0 0 12px -3px var(--id); } .dots i.partial, .dots i.today { background: color-mix(in srgb, var(--id) 35%, rgba(58,52,45,.5)); }
  .dots i.missed { background: rgba(7,7,6,.9); outline: 1px solid var(--line-strong); outline-offset: -1px; }
  @keyframes pop { from { opacity: 0; transform: scale(.6); } }
  dl { margin: 0; display: flex; flex-direction: column; gap: 10px; }
  dl div { display: grid; grid-template-columns: 96px 1fr; align-items: baseline; }
  dt { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); }
  dd { margin: 0; font-size: 16px; color: var(--text); }
  dd strong { font: 600 20px var(--display); color: var(--text-bright); }
  .muted { color: var(--text-muted); font-size: 14px; }
  .ck { color: var(--m-kcal); font-weight: 600; } .cp { color: var(--m-p); font-weight: 600; }
  .next { margin: 6px 0 0; font: 500 22px/1.25 var(--display); color: var(--won-text); }
  .close { align-self: flex-start; min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text-secondary); cursor: pointer; }
  @media (hover: hover) { .close:hover { border-color: var(--id); color: var(--text); } }
</style>
