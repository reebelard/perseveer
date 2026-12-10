<script lang="ts">
  /**
   * Every day since the start. The current streak is the one big number. Below it, a month (or the whole
   * year) where won days are lit, partial days fill as far as they got, missed days stay dark and a reset
   * is marked; then the run of streaks with resets and milestones, each week in one row, and the trends.
   * Tap a day for what was done, eaten and played, and to replay its cinematic.
   */
  import { fly, fade, scale } from 'svelte/transition';
  import { app, type DayRecord } from '../state.svelte';
  import type { Task, Entry } from '../db';
  import { attack, release, dur } from '../motion';
  import { MILESTONES } from '../world/cinema';
  import { share, fmtAmount } from '../routines';
  import { patterns } from '../patterns';

  import DayOne from './DayOne.svelte';
  let { onfood, onreplay, onreview, ondayone, open }: { onfood: (date: string) => void; onreplay?: (date: string) => void; onreview?: () => void; ondayone?: () => void; open?: string } = $props();
  let data = $state<{ days: DayRecord[]; current: number; best: number } | null>(null);
  let picked = $state<string | null>(null);
  let detail = $state<{ tasks: Task[]; entries: Entry[]; cine: { c: string; v: number; m: boolean } | null; song: string | null } | null>(null);

  $effect(() => { void app.streak; void app.wonToday; void app.edits; app.history().then((h) => (data = h)); });
  /** A day that's over can still be corrected: tap a task to tick or untick it. The day is judged again and shows as edited. */
  async function editTask(t: Task) { await app.editPast(t, { done: share(t) < 1 }); detail = await app.dayDetail(t.date); }
  /* ---------- the reel: every won day's final frame, newest first; tap to replay, save the full frame ---------- */
  let reel = $state<{ date: string; url: string; grade?: string }[]>([]);
  $effect(() => {
    void app.wonToday; let urls: string[] = [];
    app.frames().then((fs) => { reel = fs.map((f) => ({ date: f.date, url: URL.createObjectURL(f.thumb), grade: f.grade })); urls = reel.map((r) => r.url); });
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  });
  async function saveFrame(date: string) {
    const f = (await app.frames()).find((x) => x.date === date); if (!f) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(f.full); a.download = `aura-${date}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------- month and year ---------- */
  let view = $state<'month' | 'year'>('month'), dir = $state(1);
  const monthKeys = $derived(data ? [...new Set(data.days.map((d) => d.date.slice(0, 7)))] : []);
  let mk = $state<string | null>(null);
  $effect(() => { if (open) { mk = open.slice(0, 7); void pick(open, true); } });
  const curMonth = $derived(mk && monthKeys.includes(mk) ? mk : monthKeys[monthKeys.length - 1] ?? null);
  const byDate = $derived(new Map((data?.days ?? []).map((d) => [d.date, d])));
  const label = (k: string, long = true) => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(undefined, long ? { month: 'long', year: 'numeric' } : { month: 'short' }); };
  /** Every date of a month, padded to start on Monday; days before the start or after today are null. */
  function cells(k: string) {
    const [y, m] = k.split('-').map(Number), n = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const out: ({ date: string; d: DayRecord | null } | null)[] = Array(lead).fill(null);
    for (let i = 1; i <= n; i++) { const date = `${k}-${String(i).padStart(2, '0')}`; out.push({ date, d: byDate.get(date) ?? null }); }
    return out;
  }
  const years = $derived([...new Set(monthKeys.map((k) => k.slice(0, 4)))]);
  let yr = $state<string | null>(null);
  const curYear = $derived(yr && years.includes(yr) ? yr : (curMonth ?? '').slice(0, 4));
  const yearMonths = $derived(Array.from({ length: 12 }, (_, i) => `${curYear}-${String(i + 1).padStart(2, '0')}`));
  function stepMonth(d: number) { const i = monthKeys.indexOf(curMonth ?? ''); const n = monthKeys[i + d]; if (n) { dir = d; mk = n; picked = null; } }
  function toMonth(k: string) { if (!monthKeys.includes(k)) return; mk = k; view = 'month'; picked = null; }

  async function pick(date: string, force = false) {
    if (picked === date && !force) { picked = null; return; }
    picked = date; detail = null; detail = await app.dayDetail(date);
  }
  const rec = $derived(picked ? byDate.get(picked) ?? null : null);
  const words: Record<DayRecord['status'], string> = { won: 'Won.', partial: 'Partly done', missed: 'Missed', empty: 'Not planned', today: 'Today, in play' };
  const fill = (d: DayRecord) => (d.status === 'won' ? 1 : d.musts ? d.mustsDone / d.musts : 0);
  const pretty = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }); };
  const short = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
  const fmt = (n: number) => Math.round(n).toLocaleString();

  /* ---------- the run of streaks: each run a bar, resets marked, milestones as dots ---------- */
  const runs = $derived.by(() => {
    const out: { start: string; end: string; len: number; reset: boolean; ms: number[] }[] = [];
    let cur: (typeof out)[number] | null = null;
    for (const d of data?.days ?? []) {
      if (d.dayOne && cur) { cur.reset = true; out.push(cur); cur = null; }
      if (d.status === 'won') { cur ??= { start: d.date, end: d.date, len: 0, reset: false, ms: [] }; cur.len++; cur.end = d.date; if (MILESTONES.includes(cur.len)) cur.ms.push(cur.len); }
      else if (d.reset && cur) { cur.reset = true; out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
    return out.slice(-12);
  });
  const runMax = $derived(Math.max(7, ...runs.map((r) => r.len)));

  /* ---------- weeks, newest first ---------- */
  const monday = (k: string) => { const [y, m, d] = k.split('-').map(Number), dt = new Date(y, m - 1, d); dt.setDate(d - ((dt.getDay() + 6) % 7)); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`; };
  const weeks = $derived.by(() => {
    const by = new Map<string, DayRecord[]>();
    for (const d of data?.days ?? []) { const w = monday(d.date); by.set(w, [...(by.get(w) ?? []), d]); }
    return [...by.entries()].map(([w, ds]) => {
      const fed = ds.filter((d) => d.kcal > 0), musts = ds.reduce((a, d) => a + d.musts, 0);
      return { w, ds, won: ds.filter((d) => d.status === 'won').length, rate: musts ? ds.reduce((a, d) => a + d.mustsDone, 0) / musts : 0,
        kcal: fed.length ? fed.reduce((a, d) => a + d.kcal, 0) / fed.length : 0, p: fed.length ? fed.reduce((a, d) => a + d.p, 0) / fed.length : 0 };
    }).reverse();
  });
  const weekDots = (ds: DayRecord[]) => { const out: (DayRecord | null)[] = Array(7).fill(null); for (const d of ds) { const [y, m, dd] = d.date.split('-').map(Number); out[(new Date(y, m - 1, dd).getDay() + 6) % 7] = d; } return out; };

  /* ---------- trends: small lines, the target as a faint rule ---------- */
  const last30 = $derived((data?.days ?? []).slice(-30));
  function line(vals: (number | null)[], max: number) {
    const n = Math.max(2, vals.length); let d = '', pen = false;
    vals.forEach((v, i) => { if (v == null) { pen = false; return; } const x = (i / (n - 1)) * 100, y = 36 - Math.min(1.15, v / max) * 30; d += `${pen ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`; pen = true; });
    return d;
  }
  const rateLine = $derived(line([...weeks].reverse().slice(-16).map((w) => w.rate), 1));
  const kcalLine = $derived(line(last30.map((d) => (d.kcal > 0 ? d.kcal : null)), app.targets?.kcal ?? Math.max(1, ...last30.map((d) => d.kcal))));
  const pLine = $derived(line(last30.map((d) => (d.kcal > 0 ? d.p : null)), app.targets?.p ?? Math.max(1, ...last30.map((d) => d.p))));
  const onTarget = $derived.by(() => {
    const t = app.targets, fed = last30.filter((d) => d.kcal > 0); if (!t || !fed.length) return null;
    return { k: fed.filter((d) => Math.abs(d.kcal - t.kcal) <= t.kcal * 0.1).length, p: fed.filter((d) => d.p >= t.p * 0.9).length, n: fed.length };
  });
  /* where this pace leads: the last four weeks' rate, carried forward. A projection, labelled as one. */
  const pace = $derived.by(() => {
    const done = (data?.days ?? []).filter((d) => d.status !== 'today'), recent = done.slice(-28);
    if (recent.length < 7) return null;
    const rate = recent.filter((d) => d.status === 'won').length / recent.length, total = done.filter((d) => d.status === 'won').length;
    const fed = recent.filter((d) => d.kcal > 0), t = app.targets, pRate = t && fed.length ? fed.filter((d) => d.p >= t.p * 0.9).length / fed.length : null;
    return { rate, days: recent.length, rows: [30, 90, 365].map((n) => ({ n, won: Math.round(rate * n), total: total + Math.round(rate * n), p: pRate == null ? null : Math.round(pRate * n) })) };
  });
  const pctOf = (v: number, t?: number) => (t ? Math.min(100, (v / t) * 100) : 0);
</script>

<div class="days">
  {#if data}
    <div class="streaks" in:fly={{ y: 10, duration: dur(600), easing: attack }}>
      <div class="cur"><span class="n">{data.current}</span><span class="k">day streak</span></div>
      <div class="best"><span class="n">{data.best}</span><span class="k">best</span></div>
      <div class="since"><span class="n">{data.days.length}</span><span class="k">{data.days.length === 1 ? 'day' : 'days'} since you started</span></div>
    </div>

    {#if reel.length}
      <div class="reel" role="list" aria-label="Won days">
        {#each reel as r (r.date)}
          <div class="frame" class:gold={r.grade === 'gold'} class:dawn={r.grade === 'dawn'} role="listitem">
            <button class="shot" onclick={() => onreplay?.(r.date)} aria-label={`Replay ${pretty(r.date)}`}><img src={r.url} alt="" loading="lazy" /></button>
            <span class="when">{new Date(r.date + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
            <button class="save" onclick={() => saveFrame(r.date)} aria-label={`Save the frame from ${pretty(r.date)}`}>Save</button>
          </div>
        {/each}
      </div>
    {/if}

    <!-- month / year -->
    <div class="calhead">
      {#if view === 'month' && curMonth}
        <button class="nav" aria-label="Previous month" disabled={monthKeys.indexOf(curMonth) <= 0} onclick={() => stepMonth(-1)}>‹</button>
        <h3>{label(curMonth)}</h3>
        <button class="nav" aria-label="Next month" disabled={monthKeys.indexOf(curMonth) >= monthKeys.length - 1} onclick={() => stepMonth(1)}>›</button>
      {:else}
        <button class="nav" aria-label="Previous year" disabled={years.indexOf(curYear) <= 0} onclick={() => (yr = years[years.indexOf(curYear) - 1])}>‹</button>
        <h3>{curYear}</h3>
        <button class="nav" aria-label="Next year" disabled={years.indexOf(curYear) >= years.length - 1} onclick={() => (yr = years[years.indexOf(curYear) + 1])}>›</button>
      {/if}
      <div class="seg" role="radiogroup" aria-label="View">
        <button role="radio" aria-checked={view === 'month'} onclick={() => (view = 'month')}>Month</button>
        <button role="radio" aria-checked={view === 'year'} onclick={() => { view = 'year'; picked = null; }}>Year</button>
      </div>
    </div>

    <div class="stage">
      {#key view + (view === 'month' ? curMonth : curYear)}
        <div class="pane" in:fly={{ x: view === 'month' ? 24 * dir : 0, y: 0, duration: dur(520), easing: attack }} out:fade={{ duration: dur(140) }}>
          {#if view === 'month' && curMonth}
            <div class="grid" role="grid" aria-label={label(curMonth)} in:scale={{ start: 0.96, duration: dur(560), easing: release }}>
              {#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as w, wi (wi)}<span class="wd" aria-hidden="true">{w}</span>{/each}
              {#each cells(curMonth) as c, i (c?.date ?? 'pad' + i)}
                {#if c?.d}
                  {@const d = c.d}
                  <button class="cell {d.status}" class:reset={d.reset || d.dayOne} class:kept={d.kept} class:sel={picked === d.date} style:--f={fill(d)}
                    style:animation-delay={dur(Math.min(500, i * 12)) + 'ms'}
                    aria-label={`${pretty(d.date)}: ${words[d.status]}${d.musts ? `, ${d.mustsDone} of ${d.musts} musts` : ''}${d.reset ? ', started fresh' : ''}`}
                    onclick={() => pick(d.date)}><span>{+d.date.slice(8)}</span></button>
                {:else if c}<span class="cell off"><span>{+c.date.slice(8)}</span></span>
                {:else}<span class="pad"></span>{/if}
              {/each}
            </div>
          {:else}
            <div class="year">
              {#each yearMonths as k, mi (k)}
                <button class="mini" disabled={!monthKeys.includes(k)} onclick={() => toMonth(k)} aria-label={`Open ${label(k)}`} style:animation-delay={dur(mi * 30) + 'ms'}>
                  <span class="ml">{label(k, false)}</span>
                  <span class="mg">{#each cells(k) as c, i (c?.date ?? 'p' + i)}<i class={c?.d ? c.d.status : c ? 'off' : 'pad'} style:--f={c?.d ? fill(c.d) : 0}></i>{/each}</span>
                </button>
              {/each}
            </div>
          {/if}
        </div>
      {/key}
    </div>
    <div class="legend" aria-hidden="true">
      <span><i class="sw won"></i>Won</span><span><i class="sw part"></i>Partly</span><span><i class="sw miss"></i>Missed</span><span><i class="sw reset"></i>Started fresh</span>
    </div>

    {#if rec}
      <div class="detail" in:fly={{ y: -6, duration: dur(380), easing: attack }} out:fade={{ duration: dur(150) }}>
        <p class="dt">{pretty(rec.date)} · <strong>{words[rec.status]}</strong>{rec.reset ? ' · started fresh' : rec.kept ? ' · kept the streak' : ''}{rec.edited ? ' · edited' : ''}
          {#if rec.status === 'won' && onreplay}<button class="replay" onclick={() => onreplay(rec.date)} aria-label={`Replay the cinematic for ${pretty(rec.date)}`}>Replay{detail?.cine?.m ? ' the milestone' : ''}</button>{/if}</p>
        {#if detail}
          {#if detail.tasks.length}
            <ul class="tasks">
              {#each detail.tasks as t (t.id)}
                {@const amt = t.target != null ? ` · ${fmtAmount(t.got ?? 0)}/${fmtAmount(t.target)} ${t.unit ?? ''}` : ''}
                {#if rec.date < app.today}
                  <li class:done={share(t) >= 1}><button class="et" aria-pressed={share(t) >= 1} onclick={() => editTask(t)}><i></i>{t.title}{amt}<small>{t.kind}{t.edited ? ' · edited' : ''}</small></button></li>
                {:else}<li class:done={t.done}><i></i>{t.title}{amt}<small>{t.kind}</small></li>{/if}
              {/each}
            </ul>
            {#if rec.date < app.today}<p class="none">Tap a task to correct it. A changed day shows as edited.</p>{/if}
          {:else}<p class="none">No tasks were planned.</p>{/if}
          {#if rec.line || rec.energy}<p class="meta"><span>Night</span>{rec.line ? `“${rec.line}”` : ''}{rec.line && rec.energy ? ' · ' : ''}{rec.energy ? `energy ${rec.energy} of 5` : ''}</p>{/if}
          {#if detail.entries.length}
            {@const tot = detail.entries.reduce((a, e) => ({ k: a.k + e.kcal, p: a.p + e.p, c: a.c + e.c, f: a.f + e.f }), { k: 0, p: 0, c: 0, f: 0 })}
            {@const t = app.targets}
            <button class="foodline" onclick={() => onfood(rec.date)}>
              <span class="fk"><strong>{fmt(tot.k)}</strong> kcal{t ? ` of ${fmt(t.kcal)}` : ''}<small>{detail.entries.length} foods · open</small></span>
              {#if t}
                <span class="fb">
                  <i class="k"><b style:width={pctOf(tot.k, t.kcal) + '%'}></b></i><i class="p"><b style:width={pctOf(tot.p, t.p) + '%'}></b></i>
                  {#if t.c}<i class="c"><b style:width={pctOf(tot.c, t.c) + '%'}></b></i>{/if}{#if t.f}<i class="f"><b style:width={pctOf(tot.f, t.f) + '%'}></b></i>{/if}
                </span>
              {/if}
              <span class="fm"><b class="cp">P {fmt(tot.p)}</b><b class="cc">C {fmt(tot.c)}</b><b class="cf">F {fmt(tot.f)} g</b></span>
            </button>
          {:else}<p class="none">No food logged.</p>{/if}
          <p class="meta"><span>Training</span>Garmin isn't connected yet.</p>
          <p class="meta"><span>Song</span>{detail.song ?? (rec.status === 'won' ? 'No song was playing.' : '—')}</p>
        {/if}
      </div>
    {/if}

    {#if data}
      {@const pats = patterns(data.days, app.waterTarget)}
      {#if pats.length}<section class="block"><h4>Patterns</h4>{#each pats as p (p)}<p class="pat">{p}</p>{/each}</section>{/if}
    {/if}

    <!-- streaks over time -->
    {#if runs.length}
      <section class="block">
        <h4>Streaks{#if ondayone}<span class="d1"><DayOne compact onstart={ondayone} /></span>{/if}</h4>
        <div class="runs" aria-label="Streaks since you started">
          {#each runs as r, i (r.start)}
            <div class="run" class:now={i === runs.length - 1 && !r.reset} title={`${short(r.start)} – ${short(r.end)}: ${r.len} won${r.reset ? ', then started fresh' : ''}`}>
              <span class="rb" style:width={Math.max(6, (r.len / runMax) * 100) + '%'}>
                {#each r.ms as m (m)}<i class="ms" style:left={(m / r.len) * 100 + '%'} title={`${m} won`}></i>{/each}
              </span>
              <span class="rl">{r.len}<small> · {short(r.start)}</small></span>
              {#if r.reset}<i class="rs" title="Started fresh"></i>{/if}
            </div>
          {/each}
        </div>
        <p class="note"><i class="msd"></i> milestone (7, 30, 100, 365) <i class="rsd"></i> started fresh</p>
      </section>
    {/if}

    <!-- weeks -->
    {#if weeks.length}
      <section class="block">
        <h4>Weeks{#if onreview}<button class="rev" onclick={onreview}>This week's review</button>{/if}</h4>
        <ul class="weeks">
          {#each weeks.slice(0, 8) as w (w.w)}
            <li>
              <span class="wl">{short(w.w)}</span>
              <span class="wd7">{#each weekDots(w.ds) as d, i (i)}<i class={d ? d.status : 'none'} style:--f={d ? fill(d) : 0}></i>{/each}</span>
              <span class="wv"><strong>{w.won}</strong>/7 won</span>
              <span class="wf">{#if w.kcal}<b class="ck">{fmt(w.kcal)}</b> · <b class="cp">{fmt(w.p)} g</b>{:else}<small>no food</small>{/if}</span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <!-- trends -->
    {#if data.days.length > 2}
      <section class="block">
        <h4>Trends</h4>
        <div class="trends">
          <figure><figcaption>Musts done, by week</figcaption><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="rule" d="M0,6H100" /><path class="ln id" d={rateLine} /></svg></figure>
          <figure><figcaption>Calories, 30 days{onTarget ? ` · ${onTarget.k} of ${onTarget.n} within 10%` : ''}</figcaption><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="rule" d="M0,6H100" /><path class="ln k" d={kcalLine} /></svg></figure>
          <figure><figcaption>Protein, 30 days{onTarget ? ` · ${onTarget.p} of ${onTarget.n} at target` : ''}</figcaption><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="rule" d="M0,6H100" /><path class="ln p" d={pLine} /></svg></figure>
          <figure class="off"><figcaption>Training volume</figcaption><p>Shows here once Garmin is connected.</p></figure>
        </div>
      </section>
    {/if}

    {#if pace}
      <section class="block">
        <h4>Where this pace leads</h4>
        <p class="proj">A projection, not a promise: your last {pace.days} days ({Math.round(pace.rate * 100)}% won) carried forward.</p>
        <div class="future">
          {#each pace.rows as r (r.n)}
            <div><span class="fn">{r.n} days</span><strong>+{r.won}</strong><small>won · {r.total} in all</small>{#if r.p != null}<small><b class="cp">{r.p}</b> days at protein target</small>{/if}</div>
          {/each}
        </div>
      </section>
    {/if}
  {/if}
</div>

<style>
  .days { display: flex; flex-direction: column; gap: var(--space-4); }
  .ck { color: var(--m-kcal); } .cp { color: var(--m-p); } .cc { color: var(--m-c); } .cf { color: var(--m-f); }
  b { font-weight: 500; }
  .streaks { display: grid; grid-template-columns: auto auto 1fr; align-items: end; gap: 22px; }
  .streaks > div { display: flex; flex-direction: column; gap: 4px; }
  .n { font: 600 22px/0.9 var(--display); color: var(--text); font-variant-numeric: tabular-nums; }
  .cur .n { font-size: 56px; color: var(--text-bright); text-shadow: 0 0 24px color-mix(in srgb, var(--id) 35%, transparent); }
  .k { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); }
  .since { justify-self: end; text-align: right; }

  .calhead { display: grid; grid-template-columns: auto 1fr auto auto; align-items: center; gap: 6px; }
  .calhead h3 { margin: 0; font: 500 17px var(--display); color: var(--text-secondary); letter-spacing: .02em; }
  .nav { width: 32px; height: 30px; border-radius: var(--radius-sm); border: 1px solid transparent; background: none; color: var(--text-secondary); font-size: 18px; cursor: pointer; }
  .nav:disabled { opacity: .25; cursor: default; }
  .seg { display: flex; border: 1px solid var(--line); border-radius: var(--radius-full); padding: 2px; }
  .seg button { border: 0; background: none; color: var(--text-muted); font-size: 12px; padding: 4px 10px; border-radius: var(--radius-full); cursor: pointer; }
  .seg button[aria-checked='true'] { background: rgba(58,52,45,.8); color: var(--text); }
  .stage { display: grid; }
  .pane { grid-area: 1 / 1; }

  .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; }
  .wd { font-size: 10px; text-align: center; color: var(--text-muted); padding-bottom: 2px; }
  .pad { aspect-ratio: 1.3; }
  .cell { position: relative; aspect-ratio: 1.3; border-radius: 6px; border: 1px solid var(--line); cursor: pointer; padding: 0; overflow: hidden;
    background: linear-gradient(0deg, color-mix(in srgb, var(--id) 55%, transparent) calc(var(--f) * 100%), rgba(13,12,11,.6) calc(var(--f) * 100%));
    animation: cellIn 520ms var(--ease-attack) backwards; }
  @keyframes cellIn { from { opacity: 0; transform: scale(.9); } }
  .cell span { position: absolute; left: 5px; top: 3px; font-size: 10px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .cell.off { border-style: dotted; border-color: rgba(58,52,45,.35); background: none; cursor: default; animation: none; }
  .cell.off span { opacity: .45; }
  .cell.won { background: var(--id); border-color: var(--id); box-shadow: 0 0 14px -4px var(--id); }
  .cell.won span { color: var(--on-light); }
  .cell.missed { background: rgba(7,7,6,.7); border-color: var(--line-strong); }
  .cell.missed::after { content: ''; position: absolute; left: 30%; right: 30%; top: 50%; height: 1px; background: var(--line-strong); }
  .cell.kept::before { content: ''; position: absolute; left: -6px; right: -6px; bottom: 3px; border-bottom: 1px dotted color-mix(in srgb, var(--id) 70%, transparent); }
  .cell.empty { background: none; border-style: dashed; border-color: rgba(58,52,45,.55); }
  .cell.today { border-color: var(--text); }
  .cell.reset { box-shadow: inset 3px 0 0 var(--won-text); }
  .cell.sel { outline: 2px solid var(--text); outline-offset: 2px; }

  .year { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px 8px; }
  .mini { display: flex; flex-direction: column; gap: 4px; padding: 4px; border: 1px solid transparent; border-radius: var(--radius-sm); background: none; cursor: pointer; text-align: left; animation: cellIn 520ms var(--ease-attack) backwards; }
  .mini:disabled { cursor: default; opacity: .35; }
  .ml { font-size: 11px; color: var(--text-muted); letter-spacing: .04em; }
  .mg { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
  .mg i { aspect-ratio: 1; border-radius: 2px; background: rgba(58,52,45,.35); }
  .mg i.pad { background: none; } .mg i.off { background: rgba(58,52,45,.18); }
  .mg i.won { background: var(--id); box-shadow: 0 0 6px -2px var(--id); }
  .mg i.partial, .mg i.today { background: color-mix(in srgb, var(--id) calc(var(--f) * 60%), rgba(58,52,45,.4)); }
  .mg i.missed { background: rgba(7,7,6,.9); outline: 1px solid var(--line-strong); outline-offset: -1px; }

  .legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 11px; color: var(--text-muted); }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .sw { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
  .sw.won { background: var(--id); } .sw.part { background: linear-gradient(0deg, color-mix(in srgb, var(--id) 55%, transparent) 50%, rgba(13,12,11,.7) 50%); border: 1px solid var(--line); }
  .sw.miss { border: 1px solid var(--line-strong); } .sw.reset { width: 3px; background: var(--won-text); }

  .detail { padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); border: 1px solid var(--line); background: rgba(20,18,16,.9); display: flex; flex-direction: column; gap: 8px; }
  .dt { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0; font-size: 13px; color: var(--text-secondary); }
  .dt strong { color: var(--text); font-weight: 500; }
  .reel { display: flex; gap: 10px; overflow-x: auto; padding: 4px 0 14px; margin-bottom: 8px; scroll-snap-type: x mandatory; scrollbar-width: thin; }
  .frame { flex: 0 0 auto; width: 168px; scroll-snap-align: start; display: grid; grid-template-columns: 1fr auto; gap: 6px 8px; align-items: center; }
  .frame .shot { grid-column: 1 / -1; padding: 0; border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden; background: #000; cursor: pointer; aspect-ratio: 16 / 9; }
  .frame.gold .shot { border-color: #c8a04a; } .frame.dawn .shot { border-color: #a07890; }
  .frame img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 420ms var(--ease-attack); }
  .frame .when { font-size: 12px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
  .frame .save { min-height: 26px; padding: 0 10px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-muted); font-size: 11px; cursor: pointer; }
  @media (hover: hover) { .frame .shot:hover img { transform: scale(1.03); } .frame .save:hover { color: var(--text); border-color: var(--id); } }
  .replay { margin-left: auto; min-height: 30px; padding: 0 12px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; font-size: 12px; }
  .tasks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--text-muted); }
  .tasks li { display: flex; align-items: center; gap: 8px; }
  .tasks li.done { color: var(--text); }
  .pat { margin: 0 0 6px; font-size: 13px; color: var(--text-secondary); }
  .tasks .et { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 32px; padding: 0 6px; margin: 0 -6px; border: 1px solid transparent; border-radius: var(--radius-sm); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .tasks .et small { margin-left: auto; }
  @media (hover: hover) { .tasks .et:hover { border-color: var(--line); color: var(--text); } }
  .tasks .et:active { transform: scale(.99); }
  .tasks i { width: 8px; height: 8px; border-radius: 2px; border: 1px solid var(--line-strong); flex: none; }
  .tasks li.done i { background: var(--id); border-color: var(--id); }
  .tasks small { margin-left: auto; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: var(--text-muted); }
  .none { margin: 0; font-size: 12px; color: var(--text-muted); }
  .foodline { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); font-size: 13px; cursor: pointer; text-align: left; }
  .fk { display: flex; align-items: baseline; gap: 6px; }
  .fk strong { font: 600 18px var(--display); color: var(--text); }
  .fk small { margin-left: auto; color: var(--text-muted); font-size: 11px; }
  .fb { display: grid; gap: 3px; }
  .fb i { display: block; height: 3px; border-radius: 2px; background: rgba(58,52,45,.6); overflow: hidden; }
  .fb b { display: block; height: 100%; }
  .fb .k b { background: var(--m-kcal); } .fb .p b { background: var(--m-p); } .fb .c b { background: var(--m-c); } .fb .f b { background: var(--m-f); }
  .fm { display: flex; gap: 10px; font-size: 11px; }
  .meta { margin: 0; display: flex; gap: 10px; font-size: 12px; color: var(--text-secondary); }
  .meta span { width: 58px; flex: none; color: var(--text-muted); font-size: 11px; letter-spacing: .05em; text-transform: uppercase; }

  .block { display: flex; flex-direction: column; gap: 8px; }
  .rev { float: right; border: 0; background: none; color: var(--text-secondary); font: 400 12px var(--body); text-transform: none; letter-spacing: 0; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .d1 { float: right; text-transform: none; }
  .block h4 { margin: 0; font: 600 14px var(--display); letter-spacing: .04em; text-transform: uppercase; color: var(--text-muted); }
  .runs { display: flex; flex-direction: column; gap: 5px; }
  .run { position: relative; display: flex; align-items: center; gap: 8px; }
  .rb { position: relative; height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--id) 55%, transparent); flex: none; max-width: 70%; }
  .run.now .rb { background: var(--id); box-shadow: 0 0 10px -2px var(--id); }
  .ms { position: absolute; top: -2px; width: 4px; height: 12px; margin-left: -2px; border-radius: 2px; background: var(--text-bright); }
  .rl { font: 500 14px var(--display); color: var(--text); font-variant-numeric: tabular-nums; }
  .rl small { font: 400 11px var(--body); color: var(--text-muted); }
  .rs { width: 2px; height: 14px; background: var(--won-text); margin-left: auto; }
  .note { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--text-muted); }
  .msd { width: 4px; height: 10px; border-radius: 2px; background: var(--text-bright); display: inline-block; } .rsd { width: 2px; height: 10px; background: var(--won-text); display: inline-block; margin-left: 8px; }
  .weeks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .weeks li { display: grid; grid-template-columns: 52px auto 70px 1fr; align-items: center; gap: 10px; font-size: 12px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
  .wl { color: var(--text-muted); }
  .wd7 { display: flex; gap: 3px; }
  .wd7 i { width: 11px; height: 11px; border-radius: 3px; background: rgba(58,52,45,.3); }
  .wd7 i.won { background: var(--id); } .wd7 i.partial, .wd7 i.today { background: color-mix(in srgb, var(--id) calc(var(--f) * 60%), rgba(58,52,45,.4)); }
  .wd7 i.missed { background: rgba(7,7,6,.9); outline: 1px solid var(--line-strong); outline-offset: -1px; }
  .wv strong { color: var(--text); font-weight: 500; }
  .wf { text-align: right; } .wf small { color: var(--text-muted); }
  .trends { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  figure { margin: 0; display: flex; flex-direction: column; gap: 4px; }
  figcaption { font-size: 11px; color: var(--text-muted); }
  svg { width: 100%; height: 40px; overflow: visible; }
  .rule { stroke: var(--line); stroke-dasharray: 2 2; stroke-width: 1; vector-effect: non-scaling-stroke; fill: none; }
  .ln { fill: none; stroke-width: 1.6; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
  .ln.id { stroke: var(--id); } .ln.k { stroke: var(--m-kcal); } .ln.p { stroke: var(--m-p); }
  .proj { margin: 0; font-size: 12px; color: var(--text-muted); }
  .future { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .future div { display: flex; flex-direction: column; gap: 2px; padding: 10px; border: 1px dashed var(--line); border-radius: var(--radius-sm); }
  .future .fn { font-size: 11px; color: var(--text-muted); letter-spacing: .05em; text-transform: uppercase; }
  .future strong { font: 600 26px/1 var(--display); color: var(--text); }
  .future small { font-size: 11px; color: var(--text-secondary); }
  .off p { margin: 0; font-size: 12px; color: var(--text-muted); }
  @media (hover: hover) {
    .cell:not(.off), .mini, .nav { transition: transform var(--hover-t) var(--ease-attack), border-color var(--hover-t) var(--ease-attack); }
    .cell:not(.off):hover { transform: translateY(-2px) scale(1.04); border-color: var(--text-secondary); z-index: 1; }
    .mini:not(:disabled):hover { border-color: var(--line); }
    .nav:not(:disabled):hover { border-color: var(--line); color: var(--text); }
    .foodline:hover, .replay:hover { border-color: var(--id); color: var(--text); }
  }
  .cell:not(.off):active, .foodline:active { transform: scale(.96); transition-duration: 80ms; }
</style>
