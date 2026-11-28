<script lang="ts">
  import { app } from '../state.svelte';
  import foodsRaw from '../food/indb.json';
  import { index, search, parse, grams, servingLabel, type Food, type Indexed } from '../food/search';

  let { onlogged }: { onlogged: (wonNow: boolean) => void } = $props();

  let ix: Indexed[] | null = null;
  const own = $derived(app.ownFoods.map((f) => ({ id: String(f.id), n: f.n, a: [], u: f.u, g: f.g, k: f.k, p: f.p, c: f.c, f: f.f, own: true }) as Food));
  const recentIds = $derived(new Set(app.recent.map((e) => e.foodId)));
  let q = $state(''), sel = $state(0), flash = $state(false), adding = $state(false);
  const parsed = $derived(parse(q));
  const results = $derived.by(() => {
    if (!q.trim() || !parsed.query) return [];
    ix ??= index(foodsRaw as Food[]);
    const all = [...index(own), ...ix];
    return search(all, parsed.query, 5, (f) => (f.own ? 0.12 : 0) + (recentIds.has('indb:' + f.id) ? 0.1 : 0));
  });
  $effect(() => { void results; sel = 0; });

  const fmt = (n: number) => Math.round(n).toLocaleString();
  function log(food: Food) {
    const g = grams(food, parsed.qty, parsed.unit);
    const won = app.logFood(food, g);
    q = ''; flash = true; setTimeout(() => (flash = false), 1200);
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
  const lines = $derived([
    { k: 'Protein', v: app.totals.p, t: app.targets?.p, u: 'g' },
    { k: 'Calories', v: app.totals.kcal, t: app.targets?.kcal, u: '' },
    { k: 'Carbs', v: app.totals.c, t: app.targets?.c, u: 'g' },
    { k: 'Fat', v: app.totals.f, t: app.targets?.f, u: 'g' }
  ]);
</script>

<div class="food">
  {#if !app.targets || editT}
    <form class="targets" onsubmit={saveTargets}>
      <p class="label">Daily targets</p>
      <div class="grid">
        <label>Calories<input type="number" min="800" max="8000" bind:value={tg.kcal} required /></label>
        <label>Protein (g)<input type="number" min="20" max="400" bind:value={tg.p} required /></label>
        <label>Carbs (g)<input type="number" min="0" max="900" bind:value={tg.c} placeholder="optional" /></label>
        <label>Fat (g)<input type="number" min="0" max="400" bind:value={tg.f} placeholder="optional" /></label>
      </div>
      <label class="check"><input type="checkbox" checked={app.foodMust} onchange={(e) => app.setFoodMust((e.target as HTMLInputElement).checked)} /> Hitting these counts as a must</label>
      <div class="row"><button class="primary" type="submit">Save targets</button>{#if app.targets}<button type="button" onclick={() => (editT = false)}>Cancel</button>{/if}</div>
    </form>
  {:else}
    <button class="lines" onclick={() => (editT = true)} aria-label="Today's food against targets. Edit targets">
      {#each lines as l (l.k)}
        {#if l.t}
          <div class="line">
            <span class="k">{l.k}</span><span class="v">{fmt(l.v)}<small> / {fmt(l.t)}{l.u}</small></span>
            <i><b style:width={Math.min(100, (l.v / l.t) * 100) + '%'} class:over={l.k === 'Calories' && l.v > l.t * 1.1}></b></i>
          </div>
        {/if}
      {/each}
    </button>
  {/if}

  <div class="log">
    <input bind:value={q} onkeydown={key} placeholder="Log food: 2 roti, dal 200 g, poha…" aria-label="Log food" autocomplete="off"
      role="combobox" aria-expanded={results.length > 0} aria-controls="food-results" aria-activedescendant={results.length ? 'fr-' + sel : undefined} />
    <span class="flash" class:on={flash} aria-live="polite">{flash ? 'Logged.' : ''}</span>
    {#if results.length}
      <ul id="food-results" role="listbox">
        {#each results as r, i (r.food.id + (r.food.own ? 'o' : ''))}
          {@const g = grams(r.food, parsed.qty, parsed.unit)}
          <li id={'fr-' + i} role="option" aria-selected={i === sel}>
            <button onclick={() => log(r.food)} onmouseenter={() => (sel = i)}>
              <span class="n">{r.food.n}{#if r.food.own}<em> · yours</em>{/if}</span>
              <span class="m">{['g', 'ml', 'kg', 'l'].includes(parsed.unit ?? '') ? '' : parsed.qty !== 1 || parsed.unit ? `${parsed.qty}${parsed.unit ? ' ' + parsed.unit : ' ×'} · ` : servingLabel(r.food) + ' · '}{Math.round(g)} g · {fmt(r.food.k * g / 100)} kcal · {fmt(r.food.p * g / 100)} g protein</span>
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
      {#each app.recent as e (e.foodId)}<button onclick={() => onlogged(app.relog(e))} title={`${e.grams} g · ${Math.round(e.kcal)} kcal`}>{e.name.length > 22 ? e.name.slice(0, 21) + '…' : e.name}</button>{/each}
    </div>
  {/if}

  {#if app.entries.length}
    <ul class="entries" aria-label="Eaten today">
      {#each app.entries as e (e.uid)}
        <li><span class="n">{e.name}</span><span class="m">{e.grams} g · {fmt(e.kcal)} kcal · {fmt(e.p)} g</span><button aria-label={'Remove ' + e.name} onclick={() => { app.removeEntry(e); onlogged(false); }}>×</button></li>
      {/each}
    </ul>
  {/if}
  <p class="src">Food values: Indian Nutrient Databank (Vijayakumar et al., 2024) and UK CoFID / USDA via INDB.</p>
</div>

<style>
  .food { display: flex; flex-direction: column; gap: var(--space-3); }
  input { min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text); font: inherit; width: 100%; }
  input::placeholder { color: var(--text-muted); }
  .label { margin: 0; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .grid label, .wide { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--text-muted); }
  .check { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--text-secondary); }
  .check input { width: auto; min-height: 0; }
  .row { display: flex; gap: 6px; }
  .row button, .ownlink { min-height: 38px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  .row .primary { background: var(--id); border-color: var(--id); color: var(--on-light); font-weight: 500; }
  .targets, .own { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4); border-radius: var(--radius-md); background: rgba(26,23,20,.9); border: 1px solid var(--line); }
  .lines { display: flex; flex-direction: column; gap: 8px; background: none; border: 0; padding: 0; text-align: left; cursor: pointer; }
  .line { display: grid; grid-template-columns: 1fr auto; row-gap: 4px; }
  .line .k { font-size: 12px; color: var(--text-muted); letter-spacing: .04em; }
  .line .v { font: 500 18px/1 var(--display); color: var(--text); font-variant-numeric: tabular-nums; }
  .line small { font: 400 12px var(--body); color: var(--text-muted); }
  .line i { grid-column: 1 / -1; height: 3px; background: var(--line); border-radius: 2px; overflow: hidden; }
  .line b { display: block; height: 100%; background: var(--id); transition: width 520ms var(--ease-attack); }
  .line b.over { background: var(--won-text); }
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
  .recent button:hover { border-color: var(--id); color: var(--text); }
  .entries { display: flex; flex-direction: column; gap: 2px; max-height: 160px; overflow: auto; }
  .entries li { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; align-items: center; font-size: 13px; padding: 4px 0; border-bottom: 1px solid rgba(58,52,45,.5); }
  .entries .n { color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .entries .m { color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .entries button { border: 0; background: none; color: var(--text-muted); cursor: pointer; font-size: 16px; }
  .src { margin: 0; font-size: 11px; color: var(--text-muted); }
</style>
