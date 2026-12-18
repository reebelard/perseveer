<script lang="ts">
  /**
   * Body: water in two taps, weight with its trend (the line under the daily noise) and an honest pace, and the
   * strength log: sets in one tap (filled from last time), records marked, ladders that say when the next step is ready.
   */
  import { app } from '../state.svelte';
  import { rate, projection, lastOf, fmtSet, best, score, type LiftSet, type ExKind } from '../body';
  import { addDays } from '../time';
  import { sounds } from '../audio/sounds.svelte';
  import { haptic } from '../platform';

  /* ---------- water ---------- */
  const L = (ml: number) => (Math.round(ml / 10) / 100).toString();
  let editTarget = $state(false), targetL = $state('');

  /* ---------- weight ---------- */
  let kg = $state('');
  const todayKg = $derived(app.weights.find((w) => w.date === app.today)?.kg ?? null);
  const tr = $derived(app.weightTrend), now = $derived(tr.length ? tr[tr.length - 1].kg : null), pace = $derived(rate(tr));
  const proj = $derived(now != null && pace && app.weightGoal ? projection(now, app.weightGoal, pace) : null);
  let goal = $state(''), editGoal = $state(false);
  function logKg(e: Event) { e.preventDefault(); const v = parseFloat(kg.replace(',', '.')); if (v > 20 && v < 400) { app.logWeight(v); kg = ''; sounds.play('confirm'); } }
  const weeks = (w: number) => (w === Infinity ? 'not yet clear' : w < 1 ? 'under a week' : `${Math.round(w)} week${Math.round(w) === 1 ? '' : 's'}`);
  const when = (w: number) => { const d = new Date(); d.setDate(d.getDate() + Math.round(w * 7)); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
  /* the chart: the last 60 days, dots for weigh-ins, a line for the trend */
  const chart = $derived.by(() => {
    const from = addDays(app.today, -59), pts = app.weights.filter((w) => w.date >= from), tl = tr.filter((w) => w.date >= from);
    if (pts.length < 2) return null;
    const all = [...pts.map((p) => p.kg), ...tl.map((p) => p.kg), ...(app.weightGoal ? [app.weightGoal] : [])], lo = Math.min(...all) - 0.4, hi = Math.max(...all) + 0.4;
    const x = (d: string) => (((Date.parse(d) - Date.parse(from)) / 864e5) / 59) * 300, y = (v: number) => 90 - ((v - lo) / (hi - lo)) * 80;
    return { dots: pts.map((p) => [x(p.date), y(p.kg)]), line: tl.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.kg).toFixed(1)}`).join(''), goal: app.weightGoal ? y(app.weightGoal) : null, lo, hi };
  });

  /* ---------- measurements ---------- */
  const PARTS = ['Waist', 'Chest', 'Arm', 'Thigh', 'Hips'];
  const mIn = $state<Record<string, string>>({});
  const lastM = (k: string) => { for (let i = app.measures.length - 1; i >= 0; i--) if (app.measures[i].m[k] != null) return app.measures[i]; return null; };
  const firstM = (k: string) => app.measures.find((x) => x.m[k] != null) ?? null;
  function saveM(e: Event) { e.preventDefault(); const m: Record<string, number> = {}; for (const k of PARTS) { const v = parseFloat((mIn[k] ?? '').replace(',', '.')); if (v > 0) m[k] = v; } void app.saveMeasures(m); for (const k of PARTS) mIn[k] = ''; sounds.play('confirm'); }
  let { onlens }: { onlens?: () => void } = $props();

  /* ---------- strength ---------- */
  let pick = $state(''), newKind = $state<ExKind>('body'), tplName = $state(''), saving = $state(false);
  const known = $derived(new Set(app.exercises.map((e) => e.name.toLowerCase())));
  function addEx(e: Event) {
    e.preventDefault(); const n = pick.trim(); if (!n) return;
    if (!known.has(n.toLowerCase())) void app.addExercise(n, newKind);
    const name = app.exercises.find((x) => x.name.toLowerCase() === n.toLowerCase())?.name ?? n;
    app.startExercise(name); pick = '';
  }
  /* each exercise's set inputs, filled from the last set (today's, or last session's) */
  const draft = $state<Record<string, { reps: string; kg: string; secs: string }>>({});
  $effect(() => {
    for (const l of app.lifts) if (!draft[l.ex]) {
      const s = l.sets.at(-1) ?? lastOf(app.liftHistory, l.ex, app.today);
      draft[l.ex] = { reps: s?.reps?.toString() ?? '', kg: s?.kg?.toString() ?? '', secs: s?.secs?.toString() ?? '' };
    }
  });
  let flash = $state<{ ex: string; pr: boolean; ready: string | null } | null>(null);
  function addSet(ex: string) {
    const d = draft[ex], kind = app.kindOf(ex), n = (v: string) => (v.trim() ? parseFloat(v.replace(',', '.')) : undefined);
    const set: Omit<LiftSet, 'at'> = kind === 'hold' ? { secs: n(d.secs), kg: n(d.kg) } : { reps: n(d.reps), kg: n(d.kg) };
    if (!d || (kind === 'hold' ? !(set.secs! > 0) : !(set.reps! > 0))) return;
    const r = app.addSet(ex, set); flash = { ex, ...r }; haptic(); sounds.play(r.pr ? 'allDone' : 'taskDone');
    setTimeout(() => { if (flash?.ex === ex) flash = null; }, 4000);
  }
  const bests = $derived.by(() => {
    const names = [...new Set([...app.liftHistory.flatMap((d) => d.lifts.map((l) => l.ex))])];
    return names.map((ex) => { const kind = app.kindOf(ex); let b: LiftSet | null = null, bs = 0;
      for (const d of app.liftHistory) for (const l of d.lifts) if (l.ex === ex) for (const s of l.sets) { const v = score(kind, s); if (v > bs) { bs = v; b = s; } }
      return { ex, kind, set: b }; }).filter((x) => x.set).slice(0, 12);
  });
  const isPr = (ex: string, s: LiftSet) => { const kind = app.kindOf(ex), before = best(app.liftHistory, ex, kind, app.today), today = app.lifts.find((l) => l.ex === ex)?.sets ?? []; const v = score(kind, s);
    return before > 0 && v > before && today.filter((x) => x.at < s.at).every((x) => score(kind, x) < v); };
</script>

<div class="body">
  <!-- water -->
  <section class="card">
    <p class="label">Water <small>{L(app.water)} of {L(app.waterTarget)} L</small></p>
    <div class="bar" aria-hidden="true"><b style:width={Math.min(100, (app.water / app.waterTarget) * 100) + '%'}></b></div>
    <div class="row">
      <button class="big" onclick={() => { app.addWater(250); haptic(); }}>+ Glass <small>250 ml</small></button>
      <button class="big" onclick={() => { app.addWater(500); haptic(); }}>+ Bottle <small>500 ml</small></button>
      {#if editTarget}
        <form class="inline" onsubmit={(e) => { e.preventDefault(); const v = parseFloat(targetL.replace(',', '.')); if (v > 0) void app.setWaterTarget(v * 1000); editTarget = false; }}>
          <input inputmode="decimal" bind:value={targetL} aria-label="Daily water target in litres" placeholder="L" /><button>Set</button>
        </form>
      {:else}<button class="link" onclick={() => { targetL = L(app.waterTarget); editTarget = true; }}>Target</button>{/if}
    </div>
  </section>

  <!-- weight -->
  <section class="card">
    <p class="label">Weight {#if todayKg != null}<small>{todayKg} kg today</small>{/if}</p>
    <form class="row" onsubmit={logKg}>
      <input inputmode="decimal" bind:value={kg} placeholder={todayKg != null ? 'Weigh again' : "Today's weight, kg"} aria-label="Weight in kg" />
      <button class="go" disabled={!kg.trim()}>Log</button>
    </form>
    {#if chart}
      <svg class="chart" viewBox="0 0 300 96" role="img" aria-label="Weight over the last 60 days: dots are weigh-ins, the line is the trend">
        {#if chart.goal != null}<line x1="0" x2="300" y1={chart.goal} y2={chart.goal} class="goal" /><text x="298" y={chart.goal - 3} text-anchor="end">goal</text>{/if}
        {#each chart.dots as [x, y], i (i)}<circle cx={x} cy={y} r="1.8" />{/each}
        <path d={chart.line} />
      </svg>
    {/if}
    {#if now != null}
      <p class="stats">
        <span><b>{now.toFixed(1)}</b> kg trend</span>
        {#if pace}<span><b>{pace.perWeek > 0 ? '+' : ''}{pace.perWeek.toFixed(2)}</b> kg a week</span>{:else}<span>A pace shows after a week of weigh-ins.</span>{/if}
      </p>
      {#if app.weightGoal}
        <p class="note">Goal {app.weightGoal} kg: {proj ? (proj.hi === 0 ? "you're there." : Math.round(proj.lo) === Math.round(proj.hi) ? `in about ${weeks(proj.lo)} (around ${when((proj.lo + proj.hi) / 2)}) at this pace.` : `in ${weeks(proj.lo)} to ${weeks(proj.hi)}${proj.hi !== Infinity ? ` (${when(proj.lo)} – ${when(proj.hi)})` : ''} at this pace.`) : pace ? 'not at this pace: the trend is moving the other way.' : 'a date shows once there is a pace.'}
          <button class="link" onclick={() => { goal = String(app.weightGoal ?? ''); editGoal = true; }}>Change</button></p>
      {/if}
    {/if}
    {#if editGoal || (!app.weightGoal && now != null)}
      <form class="row" onsubmit={(e) => { e.preventDefault(); void app.setWeightGoal(parseFloat(goal.replace(',', '.')) || null); editGoal = false; }}>
        <input inputmode="decimal" bind:value={goal} placeholder="Goal weight, kg (optional)" aria-label="Goal weight in kg" /><button>{goal.trim() ? 'Set' : 'None'}</button>
      </form>
    {/if}
  </section>

  <!-- measurements and Lens -->
  <section class="card">
    <p class="label">Measurements <small>cm</small></p>
    <form class="meas" onsubmit={saveM}>
      {#each PARTS as k (k)}
        {@const l = lastM(k)}{@const f = firstM(k)}
        <label><span>{k}</span><input inputmode="decimal" bind:value={mIn[k]} placeholder={l ? String(l.m[k]) : '—'} aria-label={k + ' in cm'} />
          {#if l && f && l.date !== f.date}{@const d = l.m[k] - f.m[k]}<small class:down={d < 0}>{d > 0 ? '+' : ''}{d.toFixed(1)}</small>{/if}</label>
      {/each}
      <button class="go" disabled={!PARTS.some((k) => (mIn[k] ?? '').trim())}>Save</button>
    </form>
    {#if onlens}<button class="big lensb" onclick={onlens}>Lens <small>progress photos, same pose each time</small></button>{/if}
  </section>

  <!-- strength -->
  <section class="card">
    <p class="label">Strength <small>{app.lifts.reduce((a, l) => a + l.sets.length, 0)} sets today</small></p>
    {#if app.liftTemplates.length && !app.lifts.length}
      <div class="chips">{#each app.liftTemplates as t (t.name)}<button onclick={() => t.ex.forEach((x) => app.startExercise(x))}>{t.name}</button>{/each}</div>
    {/if}
    {#each app.lifts as l (l.ex)}
      {@const kind = app.kindOf(l.ex)}
      <div class="ex">
        <div class="exh"><strong>{l.ex}</strong>{#if !l.sets.length}<button class="link" onclick={() => app.dropExercise(l.ex)}>Remove</button>{/if}</div>
        {#if l.sets.length}<div class="sets">{#each l.sets as s (s.at)}<button class="set" class:pr={isPr(l.ex, s)} onclick={() => app.removeSet(l.ex, s.at)} title="Tap to remove" aria-label={`Set ${fmtSet(kind, s)}${isPr(l.ex, s) ? ', a record' : ''}. Tap to remove`}>{fmtSet(kind, s)}{#if isPr(l.ex, s)}<i>PR</i>{/if}</button>{/each}</div>{/if}
        {#if draft[l.ex]}
          <form class="row add" onsubmit={(e) => { e.preventDefault(); addSet(l.ex); }}>
            {#if kind === 'hold'}<input inputmode="numeric" bind:value={draft[l.ex].secs} placeholder="sec" aria-label="Seconds" />{:else}<input inputmode="numeric" bind:value={draft[l.ex].reps} placeholder="reps" aria-label="Reps" />{/if}
            <input inputmode="decimal" bind:value={draft[l.ex].kg} placeholder={kind === 'weight' ? 'kg' : '+kg'} aria-label="Weight in kg" />
            <button class="go">Add set</button>
          </form>
        {/if}
        {#if flash?.ex === l.ex && (flash.pr || flash.ready)}
          <p class="hit">{flash.pr ? 'A record.' : ''}{#if flash.ready} Next step ready: <button class="link" onclick={() => app.startExercise(flash!.ready!)}>{flash.ready}</button>{/if}</p>
        {/if}
      </div>
    {/each}
    <form class="row" onsubmit={addEx}>
      <input list="ex-list" bind:value={pick} placeholder="Add an exercise" aria-label="Exercise" />
      <datalist id="ex-list">{#each app.exercises as e (e.name)}<option value={e.name}></option>{/each}</datalist>
      {#if pick.trim() && !known.has(pick.trim().toLowerCase())}
        <select bind:value={newKind} aria-label="Kind of exercise"><option value="body">Reps</option><option value="weight">Weight</option><option value="hold">Hold</option></select>
      {/if}
      <button class="go" disabled={!pick.trim()}>Add</button>
    </form>
    {#if app.lifts.length}
      {#if saving}
        <form class="row" onsubmit={(e) => { e.preventDefault(); void app.saveTemplate(tplName); saving = false; tplName = ''; }}>
          <input bind:value={tplName} placeholder="Template name, e.g. Push day" aria-label="Template name" /><button class="go" disabled={!tplName.trim()}>Save</button>
        </form>
      {:else}<button class="link" onclick={() => (saving = true)}>Save today's exercises as a template</button>{/if}
    {/if}
    {#if bests.length}
      <details><summary>Bests</summary><ul class="bests">{#each bests as b (b.ex)}<li><span>{b.ex}</span><b>{fmtSet(b.kind, b.set!)}</b></li>{/each}</ul></details>
    {/if}
  </section>
</div>

<style>
  /* the redesign: sections split by hairlines under sky labels, underlined fields, round 48 px actions */
  .body { display: flex; flex-direction: column; gap: 0; }
  .card { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4) 0; border-bottom: 1px solid var(--hair); }
  .card:first-child { padding-top: 0; }
  .label { margin: 0; display: flex; justify-content: space-between; align-items: baseline; color: var(--sky); }
  .label small { font-size: var(--t-12); text-transform: none; letter-spacing: 0; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
  .row { display: flex; gap: var(--space-2); align-items: stretch; }
  input, select { flex: 1; min-width: 0; min-height: 48px; padding: 0 2px; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: none; color: var(--text); font: 500 var(--t-16) var(--body); }
  input:focus, select:focus { outline: none; border-bottom-color: var(--sky); }
  select { flex: 0 0 auto; }
  .add input { max-width: 96px; }
  input::placeholder { color: var(--text-muted); }
  button { font: inherit; }
  .big { flex: 1; min-height: 56px; border-radius: var(--radius-full); border: 1px solid var(--hair); background: none; color: var(--text-bright); cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; font: 600 var(--t-16) var(--display); }
  .big small { font: 400 var(--t-12) var(--body); color: var(--text-muted); }
  .go, .inline button, form > button:not(.link) { min-width: 72px; min-height: 48px; border-radius: var(--radius-full); border: 1px solid var(--sky); background: transparent; color: var(--text-bright); cursor: pointer; font: 600 var(--t-14) var(--display); }
  .go:disabled { opacity: .35; border-color: var(--hair); cursor: default; }
  .inline { display: flex; gap: var(--space-2); flex: 0 0 132px; } .inline input { width: 56px; }
  .link { align-self: flex-start; min-height: 40px; border: 0; background: none; padding: 0; color: var(--sky); cursor: pointer; font-size: var(--t-12); }
  .bar { height: 4px; border-radius: 2px; background: var(--hair); overflow: hidden; }
  .bar b { display: block; height: 100%; background: #6aa9d8; border-radius: 2px; transition: width 420ms var(--ease-attack); }
  .chart { width: 100%; height: auto; }
  .chart circle { fill: var(--text-muted); }
  .chart path { fill: none; stroke: var(--sky); stroke-width: 1.6; stroke-linejoin: round; }
  .chart .goal { stroke: var(--line-strong); stroke-dasharray: 3 3; }
  .chart text { fill: var(--text-muted); font-size: 8px; }
  .stats { margin: 0; display: flex; gap: var(--space-6); flex-wrap: wrap; font-size: var(--t-12); color: var(--text-muted); }
  .stats b { font: 600 var(--t-20) var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .note { margin: 0; font-size: var(--t-14); color: var(--text-secondary); }
  .meas { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: var(--space-2) var(--space-4); align-items: end; }
  .meas label { display: flex; flex-direction: column; gap: 0; font-size: var(--t-12); color: var(--text-muted); position: relative; }
  .meas input { width: 100%; }
  .meas small { position: absolute; right: 2px; bottom: 14px; font-size: var(--t-12); color: var(--text-secondary); } .meas small.down { color: #7fc79a; }
  .lensb { flex-direction: row; gap: var(--space-2); }
  .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .chips button { min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-full); border: 1px solid var(--hair); background: none; color: var(--text-secondary); cursor: pointer; font-size: var(--t-14); }
  .ex { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-3) 0 var(--space-3) var(--space-3); box-shadow: inset 2px 0 0 var(--sky-dim); }
  .exh { display: flex; justify-content: space-between; align-items: center; } .exh strong { font: 600 var(--t-16) var(--display); color: var(--text-bright); }
  .sets { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .set { position: relative; min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-full); border: 1px solid var(--hair); background: none; color: var(--text); font-size: var(--t-14); font-variant-numeric: tabular-nums; cursor: pointer; }
  .set.pr { border-color: var(--sky); }
  .set i { margin-left: 6px; font-style: normal; font-size: 10px; letter-spacing: .08em; color: var(--sky); }
  .hit { margin: 0; font-size: var(--t-14); color: var(--text); }
  details summary { display: flex; align-items: center; min-height: 40px; cursor: pointer; color: var(--sky); font-size: var(--t-12); }
  .bests { list-style: none; margin: var(--space-1) 0 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-1); font-size: var(--t-14); }
  .bests li { display: flex; justify-content: space-between; color: var(--text-secondary); } .bests b { color: var(--text-bright); font-weight: 500; font-variant-numeric: tabular-nums; }
  @media (hover: hover) { .big:hover, .chips button:hover, .set:hover { border-color: var(--sky); } .go:not(:disabled):hover { background: var(--sky); color: #140d08; } .link:hover { color: var(--text-bright); } }
  .big:active, .go:active, .set:active { transform: scale(.97); }
</style>
