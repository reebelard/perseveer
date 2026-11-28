<script lang="ts">
  /**
   * Food: the day reads in two seconds. Calories left is the headline, protein second, carbs and fat
   * after. Everything eaten sits below, grouped by meal, each with its macros; tap one to change the
   * portion or delete it. The arrows step back through past days (view and edit).
   */
  import { onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import { app } from '../state.svelte';
  import type { Entry } from '../db';
  import foodsRaw from '../food/indb.json';
  import { index, search, parse, grams, servingLabel, type Food, type Indexed } from '../food/search';
  import { addDays, prettyDay } from '../time';
  import { attack, dur } from '../motion';
  import { sounds } from '../audio/sounds.svelte';

  let { onlogged, day = $bindable(app.today) }: { onlogged: (wonNow: boolean) => void; day?: string } = $props();

  /* the search index is built while the app is idle, so the first keystroke never stalls */
  let ix: Indexed[] | null = null;
  const buildIndex = () => (ix ??= index(foodsRaw as Food[]));
  onMount(() => {
    const ric = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(buildIndex, { timeout: 2500 }); else setTimeout(buildIndex, 600);
  });
  const own = $derived(app.ownFoods.map((f) => ({ id: String(f.id), n: f.n, a: [], u: f.u, g: f.g, k: f.k, p: f.p, c: f.c, f: f.f, own: true }) as Food));
  const ownIx = $derived(index(own));
  const recentIds = $derived(new Set(app.recent.map((e) => e.foodId)));
  let q = $state(''), sel = $state(0), flash = $state(false), adding = $state(false);
  const parsed = $derived(parse(q));
  const results = $derived.by(() => {
    if (!q.trim() || !parsed.query) return [];
    return search([...ownIx, ...buildIndex()], parsed.query, 5, (f) => (f.own ? 0.12 : 0) + (recentIds.has('indb:' + f.id) ? 0.1 : 0));
  });
  $effect(() => { void results; sel = 0; });

  const isToday = $derived(day === app.today);
  let past = $state<Entry[]>([]);
  async function loadPast() { past = isToday ? [] : await app.entriesOn(day); }
  $effect(() => { void day; void loadPast(); });
  const list = $derived(isToday ? app.entries : past);
  const tot = $derived(list.reduce((t, e) => ({ kcal: t.kcal + e.kcal, p: t.p + e.p, c: t.c + e.c, f: t.f + e.f }), { kcal: 0, p: 0, c: 0, f: 0 }));

  const fmt = (n: number) => Math.round(n).toLocaleString();
  function log(food: Food) {
    const g = grams(food, parsed.qty, parsed.unit);
    const won = app.logFood(food, g);
    q = ''; flash = true; setTimeout(() => (flash = false), 1200); sounds.play('foodLogged');
    onlogged(won);
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, results.length - 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); }
    if (e.key === 'Enter') { e.preventDefault(); if (results[sel]) log(results[sel].food); else if (q.trim()) openOwn(); }
    if (e.key === 'Escape') q = '';
  }

  /* own food: entered per serving, stored per 100 g */
  let of = $state({ n: '', u: 'serving', g: 100, k: 0, p: 0, c: 0, f: 0 });
  function openOwn() {
    const u = parsed.unit && !['g', 'ml', 'kg', 'l'].includes(parsed.unit) ? parsed.unit : 'serving';
    of = { n: parsed.query || q, u, g: 100, k: 0, p: 0, c: 0, f: 0 }; adding = true;
  }
  async function saveOwn(e: Event) {
    e.preventDefault(); if (!of.n.trim() || !of.g || !of.k) return;
    const r = 100 / of.g;
    const food = await app.addOwnFood({ n: of.n.trim(), u: of.u.trim() || 'serving', g: of.g, k: of.k * r, p: of.p * r, c: of.c * r, f: of.f * r });
    adding = false; log(food);
  }

  /* targets */
  let tg = $state({ kcal: app.targets?.kcal ?? 0, p: app.targets?.p ?? 0, c: app.targets?.c ?? 0, f: app.targets?.f ?? 0 });
  let editT = $state(false);
  function saveTargets(e: Event) {
    e.preventDefault(); if (!tg.kcal || !tg.p) return;
    app.setTargets({ kcal: tg.kcal, p: tg.p, c: tg.c || undefined, f: tg.f || undefined }); editT = false; onlogged(false);
  }
  const t = $derived(app.targets);
  const kLeft = $derived(t ? t.kcal - tot.kcal : 0), pLeft = $derived(t ? t.p - tot.p : 0);
  const pct = (v: number, of?: number) => (of ? Math.min(100, (v / of) * 100) : 0);

  /* meals: grouped by the time they were logged */
  const MEALS = [{ k: 'Breakfast', to: 11 }, { k: 'Lunch', to: 16 }, { k: 'Snacks', to: 19 }, { k: 'Dinner', to: 29 }];
  const meals = $derived(MEALS.map((m, i) => {
    const from = i ? MEALS[i - 1].to : 0;
    const es = list.filter((e) => { const h = new Date(e.at).getHours() + (new Date(e.at).getHours() < 4 ? 24 : 0); return h >= from && h < m.to; });
    return { k: m.k, es, kcal: es.reduce((a, e) => a + e.kcal, 0), p: es.reduce((a, e) => a + e.p, 0) };
  }).filter((m) => m.es.length));

  /* editing a portion */
  let open = $state<string | null>(null), g = $state(0);
  function edit(e: Entry) { open = open === e.uid ? null : e.uid!; g = e.grams; }
  async function setGrams(e: Entry, v: number) {
    g = Math.max(1, Math.round(v));
    const n = await app.regram(e, g);
    if (!isToday) past = past.map((x) => (x.uid === e.uid ? n : x));
    onlogged(false);
  }
  async function del(e: Entry) {
    open = null;
    await app.removeEntry(e);
    if (!isToday) past = past.filter((x) => x.uid !== e.uid);
    onlogged(false);
  }
  const step = (e: Entry) => (e.grams >= 150 ? 25 : 10);
</script>

<div class="food">
  <div class="days" aria-label="Day">
    <button class="nav" aria-label="Previous day" onclick={() => (day = addDays(day, -1))}>‹</button>
    <span>{isToday ? 'Today' : prettyDay(day)}</span>
    <button class="nav" aria-label="Next day" disabled={isToday} onclick={() => (day = addDays(day, 1))}>›</button>
  </div>

  {#if !t || editT}
    <form class="targets" onsubmit={saveTargets}>
      <p class="label">Daily targets</p>
      <div class="grid">
        <label>Calories<input type="number" min="800" max="8000" bind:value={tg.kcal} required /></label>
        <label>Protein (g)<input type="number" min="20" max="400" bind:value={tg.p} required /></label>
        <label>Carbs (g)<input type="number" min="0" max="900" bind:value={tg.c} placeholder="optional" /></label>
        <label>Fat (g)<input type="number" min="0" max="400" bind:value={tg.f} placeholder="optional" /></label>
      </div>
      <label class="check"><input type="checkbox" checked={app.foodMust} onchange={(e) => app.setFoodMust((e.target as HTMLInputElement).checked)} /> Hitting these counts as a must</label>
      <div class="row"><button class="primary" type="submit">Save targets</button>{#if t}<button type="button" onclick={() => (editT = false)}>Cancel</button>{/if}</div>
    </form>
  {:else}
    <button class="totals" onclick={() => (editT = true)} aria-label="Food against targets. Edit targets">
      <div class="hero">
        <span class="big" class:over={kLeft < 0}>{fmt(Math.abs(kLeft))}</span>
        <span class="unit">kcal {kLeft < 0 ? 'over' : 'left'}</span>
        <span class="of">{fmt(tot.kcal)} of {fmt(t.kcal)}</span>
        <i class="bar"><b style:width={pct(tot.kcal, t.kcal) + '%'}></b></i>
      </div>
      <div class="protein">
        <span class="k">Protein</span>
        <span class="v">{fmt(tot.p)}<small> / {fmt(t.p)} g</small></span>
        <span class="left">{pLeft > 0 ? fmt(pLeft) + ' g to go' : 'reached'}</span>
        <i class="bar"><b style:width={pct(tot.p, t.p) + '%'} class:done={pLeft <= 0}></b></i>
      </div>
      <div class="pair">
        {#each [{ k: 'Carbs', v: tot.c, t: t.c }, { k: 'Fat', v: tot.f, t: t.f }] as m (m.k)}
          <div class="mini"><span class="k">{m.k}</span><span class="v">{fmt(m.v)}<small>{m.t ? ' / ' + fmt(m.t) : ''} g</small></span>{#if m.t}<i class="bar"><b style:width={pct(m.v, m.t) + '%'}></b></i>{/if}</div>
        {/each}
      </div>
    </button>
  {/if}

  {#if isToday}
    <div class="log">
      <input bind:value={q} onkeydown={key} onfocus={buildIndex} placeholder="Log food: 2 roti, dal 200 g, poha…" aria-label="Log food" autocomplete="off"
        role="combobox" aria-expanded={results.length > 0} aria-controls="food-results" aria-activedescendant={results.length ? 'fr-' + sel : undefined} />
      <span class="flash" class:on={flash} aria-live="polite">{flash ? 'Logged.' : ''}</span>
      {#if results.length}
        <ul id="food-results" role="listbox">
          {#each results as r, i (r.food.id + (r.food.own ? 'o' : ''))}
            {@const gr = grams(r.food, parsed.qty, parsed.unit)}
            <li id={'fr-' + i} role="option" aria-selected={i === sel}>
              <button onclick={() => log(r.food)} onmouseenter={() => (sel = i)}>
                <span class="n">{r.food.n}{#if r.food.own}<em> · yours</em>{/if}</span>
                <span class="m">{['g', 'ml', 'kg', 'l'].includes(parsed.unit ?? '') ? '' : parsed.qty !== 1 || parsed.unit ? `${parsed.qty}${parsed.unit ? ' ' + parsed.unit : ' ×'} · ` : servingLabel(r.food) + ' · '}{Math.round(gr)} g · {fmt(r.food.k * gr / 100)} kcal · {fmt(r.food.p * gr / 100)} g protein</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if q.trim().length > 2}
        <button class="ownlink" onclick={openOwn}>{results.length ? 'Not it? ' : ''}Add “{parsed.query || q}” as your own food</button>
      {/if}
    </div>

    {#if adding}
      <form class="own" onsubmit={saveOwn}>
        <p class="label">Your food · values for one serving</p>
        <label class="wide">Name<input bind:value={of.n} required /></label>
        <div class="grid">
          <label>Serving<input bind:value={of.u} placeholder="scoop, egg, glass" /></label>
          <label>Weight (g)<input type="number" min="1" bind:value={of.g} required /></label>
          <label>Calories<input type="number" min="0" bind:value={of.k} required /></label>
          <label>Protein (g)<input type="number" min="0" step="0.1" bind:value={of.p} /></label>
          <label>Carbs (g)<input type="number" min="0" step="0.1" bind:value={of.c} /></label>
          <label>Fat (g)<input type="number" min="0" step="0.1" bind:value={of.f} /></label>
        </div>
        <div class="row"><button class="primary" type="submit">Save and log</button><button type="button" onclick={() => (adding = false)}>Cancel</button></div>
      </form>
    {/if}

    {#if app.recent.length && !q}
      <div class="recent" aria-label="Recent foods, one tap to log again">
        {#each app.recent as e (e.foodId)}<button onclick={() => { sounds.play('foodLogged'); onlogged(app.relog(e)); }} title={`${e.grams} g · ${Math.round(e.kcal)} kcal`}>{e.name.length > 22 ? e.name.slice(0, 21) + '…' : e.name}</button>{/each}
      </div>
    {/if}
  {/if}

  {#if meals.length}
    <div class="meals">
      {#each meals as m (m.k)}
        <section class="meal">
          <header><span>{m.k}</span><small>{fmt(m.kcal)} kcal · {fmt(m.p)} g protein</small></header>
          <ul>
            {#each m.es as e (e.uid)}
              <li class:open={open === e.uid} in:fly={{ y: 6, duration: dur(360), easing: attack }}>
                <button class="item" onclick={() => edit(e)} aria-expanded={open === e.uid}>
                  <span class="n">{e.name}</span><span class="kc">{fmt(e.kcal)}</span>
                  <span class="mm">{e.grams} g · P {fmt(e.p)} · C {fmt(e.c)} · F {fmt(e.f)}</span>
                </button>
                {#if open === e.uid}
                  <div class="editor" in:fly={{ y: -4, duration: dur(260), easing: attack }}>
                    <button aria-label="Less" onclick={() => setGrams(e, e.grams - step(e))}>−</button>
                    <label><input type="number" min="1" value={g} aria-label="Grams" onchange={(ev) => setGrams(e, +(ev.target as HTMLInputElement).value)} /> g</label>
                    <button aria-label="More" onclick={() => setGrams(e, e.grams + step(e))}>+</button>
                    <button class="del" onclick={() => del(e)}>Delete</button>
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>
  {:else}
    <p class="empty">{isToday ? 'Nothing logged yet today.' : 'Nothing logged this day.'}</p>
  {/if}
  <p class="src">Food values: Indian Nutrient Databank (Vijayakumar et al., 2024) and UK CoFID / USDA via INDB.</p>
</div>

<style>
  .food { display: flex; flex-direction: column; gap: var(--space-3); }
  input { min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text); font: inherit; width: 100%;
    transition: border-color var(--hover-t) var(--ease-attack); }
  input:hover { border-color: var(--line-strong); }
  input::placeholder { color: var(--text-muted); }
  .label { margin: 0; }
  .days { display: flex; align-items: center; justify-content: space-between; font: 500 16px var(--display); color: var(--text-secondary); }
  .nav { width: 36px; height: 32px; border-radius: var(--radius-sm); border: 1px solid transparent; background: none; color: var(--text-secondary); font-size: 20px; cursor: pointer; }
  .nav:disabled { opacity: .3; cursor: default; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .grid label, .wide { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--text-muted); }
  .check { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--text-secondary); }
  .check input { width: auto; min-height: 0; }
  .row { display: flex; gap: 6px; }
  .row button, .ownlink { min-height: 38px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  .row .primary { background: var(--id); border-color: var(--id); color: var(--on-light); font-weight: 500; }
  .targets, .own { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4); border-radius: var(--radius-md); background: rgba(26,23,20,.9); border: 1px solid var(--line); }

  /* totals: the headline number first */
  .totals { display: grid; gap: 14px; padding: var(--space-4); border-radius: var(--radius-md); border: 1px solid var(--line); background: rgba(13,12,11,.66); text-align: left; cursor: pointer; }
  .hero { display: grid; grid-template-columns: auto 1fr; align-items: baseline; column-gap: 8px; row-gap: 6px; }
  .big { font: 600 44px/0.9 var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .big.over { color: var(--won-text); }
  .unit { font: 500 16px var(--display); color: var(--text-secondary); }
  .of { grid-column: 1 / -1; font-size: 12px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .bar { grid-column: 1 / -1; display: block; height: 3px; background: var(--line); border-radius: 2px; overflow: hidden; }
  .bar b { display: block; height: 100%; background: var(--id); transition: width 520ms var(--ease-attack); }
  .bar b.done { background: var(--won-text); }
  .protein { display: grid; grid-template-columns: auto 1fr auto; align-items: baseline; column-gap: 10px; row-gap: 6px; }
  .k { font-size: 12px; color: var(--text-muted); letter-spacing: .04em; }
  .v { font: 500 20px/1 var(--display); color: var(--text); font-variant-numeric: tabular-nums; }
  .v small { font: 400 12px var(--body); color: var(--text-muted); }
  .left { font-size: 12px; color: var(--text-secondary); }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .mini { display: grid; gap: 4px; }
  .mini .v { font-size: 16px; }

  .log { position: relative; }
  .flash { position: absolute; right: 10px; top: 10px; font-size: 13px; color: var(--won-text); opacity: 0; transition: opacity 180ms; pointer-events: none; }
  .flash.on { opacity: 1; }
  ul { list-style: none; margin: 0; padding: 0; }
  #food-results { margin-top: 4px; border: 1px solid var(--line); border-radius: var(--radius-sm); background: rgba(20,18,16,.97); overflow: hidden; }
  #food-results button { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; padding: 8px 12px; border: 0; background: none; text-align: left; cursor: pointer; }
  #food-results li[aria-selected='true'] button { background: var(--surface-raised); }
  #food-results .n { color: var(--text); }
  #food-results em { font-style: normal; color: var(--text-muted); }
  #food-results .m { font-size: 12px; color: var(--text-muted); }
  .ownlink { margin-top: 4px; width: 100%; text-align: left; }
  .recent { display: flex; flex-wrap: wrap; gap: 6px; }
  .recent button { min-height: 32px; padding: 0 10px; border-radius: var(--radius-full); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text-secondary); font-size: 12px; cursor: pointer; }

  .meals { display: flex; flex-direction: column; gap: var(--space-3); }
  .meal header { display: flex; justify-content: space-between; align-items: baseline; padding: 0 2px 4px; border-bottom: 1px solid var(--line); }
  .meal header span { font: 600 15px var(--display); color: var(--text-secondary); letter-spacing: .02em; }
  .meal header small { font-size: 11px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .meal li { border-bottom: 1px solid rgba(58,52,45,.45); }
  .item { display: grid; grid-template-columns: 1fr auto; column-gap: 10px; width: 100%; padding: 8px 4px; border: 0; background: none; text-align: left; cursor: pointer; border-radius: var(--radius-sm); }
  .item .n { color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item .kc { font: 500 16px var(--display); color: var(--text); font-variant-numeric: tabular-nums; }
  .item .mm { grid-column: 1 / -1; font-size: 12px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .editor { display: flex; align-items: center; gap: 6px; padding: 2px 4px 10px; }
  .editor button { min-width: 38px; min-height: 36px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text); cursor: pointer; font-size: 16px; }
  .editor label { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-muted); }
  .editor input { width: 82px; min-height: 36px; text-align: right; font-variant-numeric: tabular-nums; }
  .editor .del { margin-left: auto; font-size: 13px; color: var(--text-secondary); padding: 0 12px; }
  .empty { margin: 0; font-size: 13px; color: var(--text-muted); }
  .src { margin: 0; font-size: 11px; color: var(--text-muted); }

  @media (hover: hover) {
    .nav:not(:disabled):hover { border-color: var(--line); color: var(--text); }
    .totals { transition: border-color var(--hover-t) var(--ease-attack), background-color var(--hover-t) var(--ease-attack), transform var(--hover-t) var(--ease-attack); }
    .totals:hover { border-color: var(--line-strong); background: rgba(20,18,16,.74); transform: translateY(-1px); }
    .item { transition: background-color var(--hover-t) var(--ease-attack); }
    .item:hover { background: rgba(36,32,27,.55); }
    .recent button, .row button, .ownlink, .editor button { transition: border-color var(--hover-t) var(--ease-attack), color var(--hover-t) var(--ease-attack); }
    .recent button:hover, .row button:hover, .ownlink:hover, .editor button:hover { border-color: var(--id); color: var(--text); }
  }
  .totals:active, .item:active, .recent button:active, .editor button:active { transform: scale(.985); transition-duration: 80ms; }
</style>
