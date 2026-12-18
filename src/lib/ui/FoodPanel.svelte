<script lang="ts">
  /**
   * Food, in the order you read it:
   *   1. at a glance: calories left is the one big number; protein, carbs and fat each in their own colour
   *   2. add food: always here, with quick picks (often, recent, saved meals) and the meal it goes to
   *   3. meals: each with its own calorie subtotal; tap a food to change the portion, move it or delete it
   *   4. insights: small and folded away
   * Past days are one tap back with the arrows, and open in Days.
   */
  import { onMount } from 'svelte';
  import { fly, slide } from 'svelte/transition';
  import { app, mealOf, mealNow, MEAL_NAMES } from '../state.svelte';
  import type { Entry, Meal, SavedMeal } from '../db';
  import { DIET_TARGETS } from '../food/diet';
  import { grams, portionLabel, type Food, type Match } from '../food/search';
  import { warm, load, ready, resolveNow, learn, sourceOf, claudeEstimate } from '../food/store';
  import { getSetting } from '../db';
  import { addDays, prettyDay } from '../time';
  import { attack, dur } from '../motion';
  import { sounds } from '../audio/sounds.svelte';

  let { onlogged, ondays, day = $bindable(app.today) }: { onlogged: (wonNow: boolean) => void; ondays?: (date: string) => void; day?: string } = $props();

  /* the food list loads while the app is idle, so the first keystroke never waits */
  let loaded = $state(ready());
  const warmUp = () => { warm(); if (!loaded) load().then(() => (loaded = true)); };
  onMount(() => {
    const ric = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(warmUp, { timeout: 2500 }); else setTimeout(warmUp, 600);
  });
  const own = $derived(app.ownFoods.map((f) => ({ id: String(f.id), n: f.n, a: [], u: f.u, g: f.g, k: f.k, p: f.p, c: f.c, f: f.f, own: true }) as Food));
  const recentIds = $derived(new Set(app.recent.map((e) => e.foodId)));
  let q = $state(''), sel = $state(0), flash = $state(false), adding = $state(false), input = $state<HTMLInputElement>();

  /* what you typed, as foods: one line can hold a whole meal ("2 rotis with dal fry, a bowl of curd and a banana") */
  let extra = $state<Food | null>(null); // a Claude estimate you asked for, for the current text
  const matches = $derived.by((): Match[] => {
    void loaded; if (!q.trim()) return [];
    const t0 = performance.now(), r = resolveNow(q, own, recentIds);
    (window as unknown as { __foodMs?: number[] }).__foodMs?.push(performance.now() - t0); // timing, when a test asks for it
    return r;
  });
  const cands = (m: Match) => [m.food, ...m.alts.filter((a, i, all) => a.id !== m.food.id && all.findIndex((b) => b.id === a.id) === i)].slice(0, 5);
  const single = $derived(matches.length === 1 ? (extra ? [extra, ...cands(matches[0])] : cands(matches[0])) : []);
  let picks = $state<number[]>([]); // which candidate each food in a meal line is on (tap a food to change it)
  $effect(() => { void q; sel = 0; picks = matches.map(() => 0); });
  $effect(() => { void q; extra = null; });
  const gramsFor = (m: Match, f: Food, first: boolean) => (first ? m.grams : grams(f, m.parsed.qty, m.parsed.unit));
  const parsed = $derived(matches[0]?.parsed ?? { query: q.trim(), qty: 1, unit: null });
  const isToday = $derived(day === app.today);
  let past = $state<Entry[]>([]);
  async function loadPast() { past = isToday ? [] : await app.entriesOn(day); }
  $effect(() => { void day; void loadPast(); });
  const list = $derived(isToday ? app.entries : past);
  const sum = (es: Entry[]) => es.reduce((t, e) => ({ kcal: t.kcal + e.kcal, p: t.p + e.p, c: t.c + e.c, f: t.f + e.f }), { kcal: 0, p: 0, c: 0, f: 0 });
  const tot = $derived(sum(list));
  const fmt = (n: number) => Math.round(n).toLocaleString();

  /* where new food goes: the meal for this hour, unless you pick another */
  let target = $state<Meal>(mealNow());
  let picked = false;
  $effect(() => { if (!picked) target = mealNow(); });
  function aim(m: Meal) { target = m; picked = true; input?.focus(); }
  function done(won: boolean) { q = ''; flash = true; setTimeout(() => (flash = false), 1200); sounds.play('foodLogged'); onlogged(won); }
  /** Log one food from a single-food line; picking anything but the first teaches search what you meant. */
  function log(i: number) {
    const m = matches[0], f = single[i]; if (!m || !f) return;
    if (i > 0 || (extra && f === extra)) void learn(m.parsed.query, f);
    done(app.logFood(named(m, f, i === 0 && !extra), gramsFor(m, f, i === 0 && !extra), target));
  }
  /** Log every food in a meal line at once. */
  function logAll() {
    let won = false;
    matches.forEach((m, i) => {
      const c = cands(m), k = picks[i] ?? 0, f = c[k];
      if (k > 0) void learn(m.parsed.query, f);
      won = app.logFood(named(m, f, k === 0), gramsFor(m, f, k === 0), target) || won;
    });
    done(won);
  }
  function key(e: KeyboardEvent) {
    const n = single.length;
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); sel = Math.min(sel + 1, n - 1); }
    if (e.key === 'ArrowUp' && n) { e.preventDefault(); sel = Math.max(sel - 1, 0); }
    if (e.key === 'Enter') { e.preventDefault(); if (matches.length > 1) logAll(); else if (n) log(sel); else if (q.trim()) openOwn(); }
    if (e.key === 'Escape') q = '';
  }
  /* a Claude estimate: only with your own key, only when you tap */
  let asking = $state(false), askErr = $state('');
  async function askClaude() {
    const keyv = await getSetting('claudeKey', ''); if (!keyv) return;
    asking = true; askErr = '';
    try { extra = await claudeEstimate(parsed.query, keyv); sel = 0; } catch (err) { askErr = (err as Error).message; } finally { asking = false; }
  }
  let hasKey = $state(false);
  onMount(async () => { hasKey = !!(await getSetting('claudeKey', '')); });
  const dot = (m: Match) => (m.food.est ? 'est' : m.confidence);
  /* when your words matched a table food exactly ("curd" → "Yogurt, plain, whole milk"), show and log your words;
     the table's own name stays in the source line */
  const titled = (q: string) => q.replace(/\b\w/g, (c) => c.toUpperCase());
  const label = (m: Match, f: Food, first: boolean) => (first && m.confidence === 'high' && !f.own && !f.est && f.n.includes(',') && m.parsed.query ? titled(m.parsed.query) : f.n);
  const named = (m: Match, f: Food, first: boolean): Food => { const n = label(m, f, first); return n === f.n ? f : { ...f, n }; };
  const DOT_LABEL: Record<string, string> = { high: 'Close match', medium: 'Likely match', low: 'Check this match', est: 'Estimate' };

  /* quick picks */
  let tab = $state<'often' | 'recent' | 'saved'>(app.frequent.length ? 'often' : 'recent');
  const chips = $derived(tab === 'often' ? app.frequent : tab === 'recent' ? app.recent : []);
  const short = (n: string) => (n.length > 22 ? n.slice(0, 21) + '…' : n);

  /* own food: entered per serving, stored per 100 g */
  let of = $state({ n: '', u: 'serving', g: 100, k: 0, p: 0, c: 0, f: 0 });
  function openOwn(from?: Food) {
    const u = parsed.unit && !['g', 'ml', 'kg', 'l'].includes(parsed.unit) ? parsed.unit : 'serving';
    // saving an estimate starts from its numbers (per serving), so you only fix what you know is different
    if (from) { const r = from.g / 100; of = { n: parsed.query || from.n, u: from.u, g: from.g, k: Math.round(from.k * r), p: +(from.p * r).toFixed(1), c: +(from.c * r).toFixed(1), f: +(from.f * r).toFixed(1) }; }
    else of = { n: parsed.query || q, u, g: 100, k: 0, p: 0, c: 0, f: 0 };
    adding = true;
  }
  async function saveOwn(e: Event) {
    e.preventDefault(); if (!of.n.trim() || !of.g || !of.k) return;
    const r = 100 / of.g;
    const food = await app.addOwnFood({ n: of.n.trim(), u: of.u.trim() || 'serving', g: of.g, k: of.k * r, p: of.p * r, c: of.c * r, f: of.f * r });
    adding = false; done(app.logFood(food, food.g, target));
  }

  /* targets */
  let tg = $state({ kcal: app.targets?.kcal ?? 0, p: app.targets?.p ?? 0, c: app.targets?.c ?? 0, f: app.targets?.f ?? 0 });
  let editT = $state(false);
  function saveTargets(e: Event) {
    e.preventDefault(); if (!tg.kcal || !tg.p) return;
    app.setTargets({ kcal: tg.kcal, p: tg.p, c: tg.c || undefined, f: tg.f || undefined }); editT = false; onlogged(false);
  }
  const t = $derived(app.targets);
  const kLeft = $derived(t ? t.kcal - tot.kcal : 0);
  const pct = (v: number, of?: number) => (of ? Math.min(100, (v / of) * 100) : 0);
  /** One honest line: are you on track? Calories against the clock, protein against calories. */
  const status = $derived.by(() => {
    if (!t || !list.length) return '';
    const kf = tot.kcal / t.kcal, pf = tot.p / t.p;
    if (kf > 1.05) return `${fmt(tot.kcal - t.kcal)} kcal over`;
    if (pf >= 1 && kf >= 0.9) return 'Targets met';
    if (pf < kf - 0.15) return 'Protein is behind your calories';
    return 'On track';
  });
  const MACROS = $derived(t ? [{ k: 'Protein', v: tot.p, t: t.p, c: 'p' }, { k: 'Carbs', v: tot.c, t: t.c, c: 'c' }, { k: 'Fat', v: tot.f, t: t.f, c: 'f' }] : []);

  /* meals: the four everyday ones always, pre- and post-workout once used, in the order they were eaten */
  const DEFAULT_H: Record<Meal, number> = { breakfast: 8, pre: 0, post: 0, lunch: 13, snacks: 17, dinner: 20.5 };
  const meals = $derived.by(() => {
    const by = new Map<Meal, Entry[]>();
    for (const e of list) { const m = mealOf(e); by.set(m, [...(by.get(m) ?? []), e]); }
    const keys: Meal[] = ['breakfast', 'lunch', 'snacks', 'dinner', ...(['pre', 'post'] as Meal[]).filter((m) => by.has(m))];
    return keys.map((k) => {
      const es = by.get(k) ?? [];
      const h = es.length ? Math.min(...es.map((e) => { const d = new Date(e.at); return d.getHours() + d.getMinutes() / 60 + (d.getHours() < 4 ? 24 : 0); })) : DEFAULT_H[k];
      return { k, es, h, ...sum(es) };
    }).sort((a, b) => a.h - b.h);
  });
  const MOVE: Meal[] = ['breakfast', 'pre', 'post', 'lunch', 'snacks', 'dinner'];

  /* editing a portion, moving, deleting */
  let open = $state<string | null>(null), g = $state(0);
  function edit(e: Entry) { open = open === e.uid ? null : e.uid!; g = e.grams; }
  async function setGrams(e: Entry, v: number) {
    g = Math.max(1, Math.round(v));
    const n = await app.regram(e, g);
    if (!isToday) past = past.map((x) => (x.uid === e.uid ? n : x));
    onlogged(false);
  }
  async function move(e: Entry, m: Meal) {
    const n = await app.moveEntry(e, m); open = null;
    if (!isToday) past = past.map((x) => (x.uid === e.uid ? n : x));
  }
  async function del(e: Entry) {
    open = null;
    await app.removeEntry(e);
    if (!isToday) past = past.filter((x) => x.uid !== e.uid);
    onlogged(false);
  }
  const step = (e: Entry) => (e.grams >= 150 ? 25 : 10);

  /* saving a meal */
  let naming = $state<Meal | null>(null), mealName = $state('');
  async function keepMeal(m: { k: Meal; es: Entry[] }) { if (!mealName.trim()) return; await app.saveMeal(mealName, m.es); naming = null; mealName = ''; sounds.play('confirm'); tab = 'saved'; }
  function logSaved(m: SavedMeal) { done(app.logSaved(m, target)); }
  /* the fixed diet: today's six meals, one tap each */
  let dietOpen = $state<string | null>(null);
  const dietNext = $derived(app.diet.find((m) => !app.dietDone.includes(m.key))?.key ?? null);
  function logDiet(m: (typeof app.diet)[number]) { done(app.logDiet(m)); }

  /* insights */
  let week = $state<Awaited<ReturnType<typeof app.foodWeek>> | null>(null);
  async function loadWeek() { week = await app.foodWeek(day); }
</script>

<div class="food">
  <div class="days" aria-label="Day">
    <button class="nav" aria-label="Previous day" onclick={() => (day = addDays(day, -1))}>‹</button>
    <span>{isToday ? 'Today' : prettyDay(day)}</span>
    {#if !isToday && ondays}<button class="indays" onclick={() => ondays?.(day)}>Open in Days</button>{/if}
    <button class="nav" aria-label="Next day" disabled={isToday} onclick={() => (day = addDays(day, 1))}>›</button>
  </div>

  <!-- 1. at a glance -->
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
    <section class="totals" aria-label="Today at a glance">
      <button class="edit-t" onclick={() => (editT = true)} aria-label="Edit targets">Targets</button>
      <div class="hero">
        <span class="big" class:over={kLeft < 0}>{fmt(Math.abs(kLeft))}</span>
        <span class="unit">kcal {kLeft < 0 ? 'over' : 'left'}</span>
      </div>
      <div class="kline"><i class="bar k"><b style:width={pct(tot.kcal, t.kcal) + '%'}></b></i><span>{fmt(tot.kcal)} of {fmt(t.kcal)}</span></div>
      {#if status}<p class="status" class:warn={status !== 'On track' && status !== 'Targets met'}>{status}</p>{/if}
      <div class="macros">
        {#each MACROS as m (m.k)}
          <div class="mac {m.c}">
            <span class="k">{m.k}</span>
            <span class="v">{fmt(m.v)}<small>{m.t ? ' / ' + fmt(m.t) : ''} g</small></span>
            <i class="bar"><b style:width={(m.t ? pct(m.v, m.t) : 0) + '%'}></b></i>
          </div>
        {/each}
      </div>
    </section>
  {/if}

  <!-- 2. add food -->
  {#if isToday}
    <section class="add" aria-label="Add food">
      <div class="log">
        <input bind:this={input} bind:value={q} onkeydown={key} onfocus={warmUp} placeholder="2 rotis with dal fry, a bowl of curd…" aria-label="Log food" autocomplete="off"
          role="combobox" aria-expanded={single.length > 0 || matches.length > 1} aria-controls="food-results" aria-activedescendant={single.length ? 'fr-' + sel : undefined} />
        <select class="to" bind:value={target} onchange={() => (picked = true)} aria-label="Meal to add to">
          {#each MOVE as m (m)}<option value={m}>{MEAL_NAMES[m]}</option>{/each}
        </select>
        <span class="flash" class:on={flash} aria-live="polite">{flash ? 'Logged.' : ''}</span>
      </div>
      {#if matches.length > 1}
        <!-- a whole meal on one line: each food once; tap one to switch it to the next match -->
        <ul id="food-results" class="meal-line" aria-label="Foods in this line">
          {#each matches as m, i (i)}
            {@const c = cands(m)}
            {@const f = c[picks[i] ?? 0]}
            {@const gr = gramsFor(m, f, (picks[i] ?? 0) === 0)}
            <li>
              <button onclick={() => (picks[i] = ((picks[i] ?? 0) + 1) % c.length)} title={c.length > 1 ? 'Not it? Tap for the next match' : ''}>
                <i class="dot {(picks[i] ?? 0) === 0 ? dot(m) : 'high'}" title={DOT_LABEL[(picks[i] ?? 0) === 0 ? dot(m) : 'high']}></i>
                <span class="n">{label(m, f, (picks[i] ?? 0) === 0)}{#if f.est}<em class="tag">estimate</em>{:else if f.calc}<em class="tag">from a recipe</em>{/if}</span>
                <span class="m">{portionLabel(f, m.parsed, gr)} · <b class="ck">{fmt(f.k * gr / 100)} kcal</b> · <b class="cp">{fmt(f.p * gr / 100)} g protein</b>{#if (picks[i] ?? 0) > 0}<span class="alt"> · match {(picks[i] ?? 0) + 1} of {c.length}</span>{/if}</span>
              </button>
            </li>
          {/each}
          <li class="all">
            <button class="primary" onclick={logAll}>Log {matches.length} foods · {fmt(matches.reduce((a, m, i) => { const f = cands(m)[picks[i] ?? 0]; return a + f.k * gramsFor(m, f, (picks[i] ?? 0) === 0) / 100; }, 0))} kcal</button>
          </li>
        </ul>
      {:else if single.length}
        <ul id="food-results" role="listbox">
          {#each single as f, i (f.id + (f.own ? 'o' : '') + i)}
            {@const m = matches[0]}
            {@const gr = gramsFor(m, f, i === 0 && !extra)}
            <li id={'fr-' + i} role="option" aria-selected={i === sel}>
              <button onclick={() => log(i)} onmouseenter={() => (sel = i)}>
                <span class="n">{#if i === 0}<i class="dot {extra ? 'est' : dot(m)}" title={DOT_LABEL[extra ? 'est' : dot(m)]}></i>{/if}{label(m, f, i === 0 && !extra)}{#if f.own}<em class="tag">yours</em>{:else if f.est}<em class="tag">{f.db === 'Claude estimate' ? 'Claude estimate' : 'estimate'}</em>{:else if f.calc}<em class="tag">from a recipe</em>{/if}</span>
                <span class="m">{portionLabel(f, parsed, gr)} · <b class="ck">{fmt(f.k * gr / 100)} kcal</b> · <b class="cp">{fmt(f.p * gr / 100)} g protein</b></span>
              </button>
            </li>
          {/each}
        </ul>
        {#if single[sel]}<p class="why">{sourceOf(single[sel])}{#if label(matches[0], single[sel], sel === 0 && !extra) !== single[sel].n} · {single[sel].n}{/if}{#if single[sel].est && single[sel].db !== 'Claude estimate'} · <button class="linkish" onclick={() => openOwn(single[sel])}>Save as your food</button>{#if hasKey} · <button class="linkish" disabled={asking} onclick={askClaude}>{asking ? 'Asking Claude…' : 'Ask Claude'}</button>{/if}{:else if single[sel].db === 'Claude estimate'} · <button class="linkish" onclick={() => openOwn(single[sel])}>Check and save</button>{/if}{#if askErr}<span class="err"> · {askErr}</span>{/if}</p>{/if}
      {:else if q.trim() && !loaded}
        <p class="why">Loading foods…</p>
      {/if}
      {#if q.trim().length > 2 && matches.length < 2}
        <button class="ownlink" onclick={() => openOwn()}>{single.length ? 'Not it? ' : ''}Add “{parsed.query || q}” as your own food</button>
      {/if}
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
      {#if !q && (app.recent.length || app.savedMeals.length)}
        <div class="picktabs" role="tablist" aria-label="Quick picks">
          {#if app.frequent.length}<button role="tab" aria-selected={tab === 'often'} onclick={() => (tab = 'often')}>Often</button>{/if}
          <button role="tab" aria-selected={tab === 'recent'} onclick={() => (tab = 'recent')}>Recent</button>
          <button role="tab" aria-selected={tab === 'saved'} onclick={() => (tab = 'saved')}>Saved meals{app.savedMeals.length ? ' · ' + app.savedMeals.length : ''}</button>
        </div>
        <div class="recent" aria-label="One tap to log">
          {#if tab === 'saved'}
            {#each app.savedMeals as m (m.id)}
              <span class="saved"><button onclick={() => logSaved(m)} title={`${m.items.length} foods · ${fmt(m.items.reduce((a, i) => a + i.kcal, 0))} kcal`}>{short(m.name)}<small>{fmt(m.items.reduce((a, i) => a + i.kcal, 0))}</small></button><button class="x" aria-label={`Remove saved meal ${m.name}`} onclick={() => app.removeSavedMeal(m.id)}>×</button></span>
            {:else}<p class="hint">Save a meal from its header to log it again in one tap.</p>{/each}
          {:else}
            {#each chips as e (e.foodId)}<button onclick={() => done(app.relog(e, target))} title={`${e.grams} g · ${Math.round(e.kcal)} kcal`}>{short(e.name)}<small>{e.grams} g</small></button>{/each}
          {/if}
        </div>
      {/if}
    </section>
  {/if}

  <!-- the diet: the same day, every day -->
  {#if isToday}
    <section class="diet" aria-label="Your diet">
      <p class="label">Your diet <small>{app.dietDone.length} of {app.diet.length} logged</small></p>
      {#if !app.targets || app.targets.kcal !== DIET_TARGETS.kcal || app.targets.p !== DIET_TARGETS.p}
        <p class="dt">The diet's day is {fmt(DIET_TARGETS.kcal)} kcal · {DIET_TARGETS.p} g protein. <button onclick={() => app.useDietTargets()}>Use as targets</button></p>
      {/if}
      <ol>
        {#each app.diet as m (m.key)}
          {@const k = m.items.reduce((a, i) => a + i.kcal, 0)}
          {@const pr = m.items.reduce((a, i) => a + i.p, 0)}
          {@const isDone = app.dietDone.includes(m.key)}
          <li class:done={isDone} class:next={m.key === dietNext}>
            <button class="dm" onclick={() => (dietOpen = dietOpen === m.key ? null : m.key)} aria-expanded={dietOpen === m.key}>
              <span class="t">{m.time}</span><span class="n">{m.name}</span><span class="v">{fmt(k)} kcal · {fmt(pr)} g P</span>
            </button>
            <button class="dl" disabled={isDone} onclick={() => logDiet(m)} aria-label={isDone ? `${m.name} logged` : `Log ${m.name}`}>{isDone ? 'Logged.' : 'Log'}</button>
            {#if dietOpen === m.key}<ul class="items">{#each m.items as i (i.name + i.grams)}<li><span>{i.how}</span><small>{fmt(i.kcal)} kcal · {fmt(i.p)} g P</small></li>{/each}</ul>{/if}
          </li>
        {/each}
      </ol>
    </section>
  {/if}


  <!-- 3. meals -->
  {#if list.length}
    <div class="meals">
      {#each meals as m (m.k)}
        <section class="meal" class:empty={!m.es.length} aria-label={MEAL_NAMES[m.k]}>
          {#if !m.es.length}
            {#if isToday}<button class="emptymeal" onclick={() => aim(m.k)}><span>{MEAL_NAMES[m.k]}</span><small>add</small></button>{/if}
          {:else}
            <header>
              <span class="mn">{MEAL_NAMES[m.k]}</span>
              <span class="mk">{fmt(m.kcal)}<small> kcal</small></span>
              <span class="mm"><b class="cp">P {fmt(m.p)}</b><b class="cc">C {fmt(m.c)}</b><b class="cf">F {fmt(m.f)}</b></span>
              {#if m.es.length > 1}<button class="keep" onclick={() => { naming = naming === m.k ? null : m.k; mealName = MEAL_NAMES[m.k]; }} aria-expanded={naming === m.k}>Save</button>{/if}
            </header>
            {#if naming === m.k}
              <form class="name" transition:slide={{ duration: dur(220) }} onsubmit={(e) => { e.preventDefault(); keepMeal(m); }}>
                <input bind:value={mealName} maxlength="40" aria-label="Name for this meal" /><button class="primary" type="submit">Keep</button>
              </form>
            {/if}
            <ul>
              {#each m.es as e (e.uid)}
                <li class:open={open === e.uid} in:fly={{ y: 6, duration: dur(360), easing: attack }}>
                  <button class="item" onclick={() => edit(e)} aria-expanded={open === e.uid}>
                    <span class="n">{e.name}<small>{e.grams} g</small></span><span class="kc">{fmt(e.kcal)}</span>
                    <span class="row3"><b class="cp">P {fmt(e.p)}</b><b class="cc">C {fmt(e.c)}</b><b class="cf">F {fmt(e.f)}</b></span>
                  </button>
                  {#if open === e.uid}
                    <div class="editor" transition:slide={{ duration: dur(220) }}>
                      <div class="grams">
                        <button aria-label="Less" onclick={() => setGrams(e, e.grams - step(e))}>−</button>
                        <label><input type="number" min="1" value={g} aria-label="Grams" onchange={(ev) => setGrams(e, +(ev.target as HTMLInputElement).value)} /> g</label>
                        <button aria-label="More" onclick={() => setGrams(e, e.grams + step(e))}>+</button>
                        <button class="del" onclick={() => del(e)}>Delete</button>
                      </div>
                      <div class="moveto" role="group" aria-label="Move to">
                        <span>Move to</span>
                        {#each MOVE.filter((x) => x !== m.k) as x (x)}<button onclick={() => move(e, x)}>{MEAL_NAMES[x]}</button>{/each}
                      </div>
                    </div>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/each}
    </div>
  {:else}
    <p class="empty">{isToday ? 'Nothing logged yet today.' : 'Nothing logged this day.'}</p>
  {/if}

  <!-- 4. insights -->
  {#if list.length && t}
    <details class="insights" ontoggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) loadWeek(); }}>
      <summary>Insights</summary>
      <div class="ins">
        <div>
          <p class="ik">Protein by meal</p>
          <div class="spread" aria-label="Protein by meal">
            {#each meals.filter((m) => m.p > 0) as m (m.k)}<i style:flex={m.p} title={`${MEAL_NAMES[m.k]}: ${fmt(m.p)} g`}><span>{MEAL_NAMES[m.k]} {fmt(m.p)}</span></i>{/each}
          </div>
        </div>
        {#if week}
          {#if week.days}
            <div class="vs">
              <p class="ik">Against your last {week.days} {week.days === 1 ? 'day' : 'days'}</p>
              <p><b class="ck">{fmt(tot.kcal)}</b> kcal vs {fmt(week.kcal)} average · <b class="cp">{fmt(tot.p)}</b> g protein vs {fmt(week.p)}</p>
            </div>
            {#if week.top.length}<div><p class="ik">Most protein this week</p><p>{#each week.top as x, i (x.n)}{i ? ' · ' : ''}{x.n} <b class="cp">{fmt(x.p)} g</b>{/each}</p></div>{/if}
          {:else}<p class="ik">A week of logging gives you averages to compare against.</p>{/if}
        {/if}
      </div>
    </details>
  {/if}
  <p class="src">Food values: Indian Nutrient Databank (Vijayakumar et al., 2024); IFCT 2017 (ICMR-NIN); USDA FoodData Central SR Legacy, via TempoLife (tempolife.app, CC BY 4.0); dishes marked “from a recipe” are calculated from these.</p>
</div>

<style>
  /* the redesign: no boxes. Hairlines separate, small sky labels name, one big number leads; every target is 48 px */
  .food { display: flex; flex-direction: column; gap: var(--space-6); }
  input, select { min-height: 48px; padding: 0 2px; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: none; color: var(--text); font: 500 var(--t-16) var(--body); width: 100%;
    transition: border-color var(--hover-t) var(--ease-attack); }
  input:focus, select:focus { outline: none; border-bottom-color: var(--sky); }
  input::placeholder { color: var(--text-muted); }
  .label { margin: 0; color: var(--sky); }
  .ck { color: var(--m-kcal); } .cp { color: var(--m-p); } .cc { color: var(--m-c); } .cf { color: var(--m-f); }
  b { font-weight: 500; }
  .days { display: flex; align-items: center; gap: var(--space-2); margin-bottom: calc(-1 * var(--space-2)); font: 600 var(--t-16) var(--display); color: var(--text-secondary); }
  .days > span { flex: 1; text-align: center; }
  .nav { width: 48px; height: 48px; border: 0; background: none; color: var(--text-secondary); font-size: var(--t-20); cursor: pointer; }
  .nav:disabled { opacity: .25; cursor: default; }
  .indays { min-height: 48px; border: 0; background: none; color: var(--sky); font-size: var(--t-12); cursor: pointer; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-2) var(--space-4); }
  .grid label, .wide { display: flex; flex-direction: column; gap: 0; font-size: var(--t-12); color: var(--text-muted); }
  .check { display: flex; gap: var(--space-3); align-items: center; min-height: 48px; font-size: var(--t-14); color: var(--text-secondary); }
  .check input { width: 18px; height: 18px; min-height: 0; accent-color: var(--sky); }
  .row { display: flex; gap: var(--space-2); }
  .row button, .ownlink, .name button { min-height: 48px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 0; background: none; color: var(--text-secondary); font: 500 var(--t-14) var(--body); cursor: pointer; }
  .primary { background: var(--sky) !important; color: #140d08 !important; font: 600 var(--t-16) var(--display) !important; }
  .targets, .own { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4) 0; border-top: 1px solid var(--hair); border-bottom: 1px solid var(--hair); }

  /* 1. at a glance: one big number, the rest quiet */
  .totals { position: relative; display: grid; gap: var(--space-3); padding-bottom: var(--space-4); border-bottom: 1px solid var(--hair); }
  .edit-t { position: absolute; right: 0; top: 0; min-height: 48px; padding: 0 2px; border: 0; background: none; color: var(--sky); font-size: var(--t-12); letter-spacing: .1em; text-transform: uppercase; cursor: pointer; }
  .hero { display: flex; align-items: baseline; gap: var(--space-2); }
  .big { font: 600 var(--t-44)/1 var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .big.over { color: var(--m-f); }
  .unit { font: 500 var(--t-16) var(--display); color: var(--text-secondary); }
  .kline { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: var(--space-3); font-size: var(--t-12); color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .bar { display: block; height: 4px; background: var(--hair); border-radius: 2px; overflow: hidden; }
  .bar b { display: block; height: 100%; border-radius: 2px; transition: width 520ms var(--ease-attack); }
  .bar.k b { background: var(--m-kcal); }
  .status { margin: 0; font-size: var(--t-14); color: var(--text-secondary); }
  .status.warn { color: var(--m-f); }
  .macros { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-4); padding-top: var(--space-2); }
  .mac { display: grid; gap: var(--space-1); }
  .mac .k { font-size: var(--t-12); letter-spacing: .1em; text-transform: uppercase; }
  .mac.p .k { color: var(--m-p); } .mac.c .k { color: var(--m-c); } .mac.f .k { color: var(--m-f); }
  .mac.p .bar b { background: var(--m-p); } .mac.c .bar b { background: var(--m-c); } .mac.f .bar b { background: var(--m-f); }
  .mac .v { font: 600 var(--t-20)/1 var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .mac .v small { font: 400 var(--t-12) var(--body); color: var(--text-muted); }

  /* 2. add food */
  .add { display: flex; flex-direction: column; gap: var(--space-3); }
  .log { position: relative; display: grid; grid-template-columns: 1fr auto; gap: var(--space-3); }
  .to { width: auto; max-width: 132px; font-size: var(--t-14); color: var(--sky); cursor: pointer; }
  .flash { position: absolute; right: 148px; top: 14px; font-size: var(--t-14); color: var(--won-text); opacity: 0; transition: opacity 180ms; pointer-events: none; }
  .flash.on { opacity: 1; }
  ul { list-style: none; margin: 0; padding: 0; }
  #food-results { border-top: 1px solid var(--hair); }
  #food-results li { border-bottom: 1px solid var(--hair); }
  #food-results button { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; min-height: 56px; justify-content: center; padding: var(--space-2) 2px; border: 0; background: none; text-align: left; cursor: pointer; }
  #food-results li[aria-selected='true'] button { background: rgba(255,236,210,.04); }
  #food-results .n { color: var(--text-bright); font-size: var(--t-16); }
  #food-results em { font-style: normal; color: var(--text-muted); }
  #food-results .m { font-size: var(--t-12); color: var(--text-muted); }
  .ownlink { width: 100%; text-align: left; padding: 0 2px !important; color: var(--sky) !important; }
  /* how sure the match is: quiet unless it matters */
  .dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin: 0 var(--space-2) 1px 0; vertical-align: middle; flex: none; }
  .dot.high { background: var(--won-text); opacity: .55; }
  .dot.medium { border: 1.5px solid var(--won-text); opacity: .6; }
  .dot.low { border: 1.5px solid var(--m-f); }
  .dot.est { border: 1.5px dashed var(--m-f); }
  .meal-line button { display: grid !important; grid-template-columns: auto 1fr; column-gap: 0; }
  .meal-line .dot { grid-row: 1; margin-top: 8px; }
  .meal-line .m { grid-column: 2; }
  .meal-line .alt { color: var(--text-muted); }
  .meal-line .all { border-bottom: 0 !important; padding-top: var(--space-3); }
  .meal-line .all button { display: block !important; text-align: center !important; min-height: 48px; border-radius: var(--radius-sm); }
  .tag { margin-left: 6px; } .tag::before { content: '· '; }
  .why { margin: 0; font-size: var(--t-12); color: var(--text-muted); }
  .why .err { color: var(--m-f); }
  .linkish { border: 0; background: none; padding: 0; color: var(--sky); cursor: pointer; font: inherit; }
  .picktabs { display: flex; gap: var(--space-4); }
  .picktabs button { position: relative; min-height: 40px; border: 0; background: none; padding: 0; font: 500 var(--t-12) var(--body); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); cursor: pointer; }
  .picktabs button[aria-selected='true'] { color: var(--sky); }
  .picktabs button[aria-selected='true']::after { content: ''; position: absolute; left: 0; right: 0; bottom: 6px; height: 1px; background: var(--sky); }
  .recent { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .recent button { display: inline-flex; align-items: baseline; gap: 6px; min-height: 44px; padding: 0 var(--space-3); border-radius: var(--radius-full); border: 1px solid var(--hair); background: none; color: var(--text); font: 500 var(--t-14) var(--body); cursor: pointer; align-items: center; }
  .recent small { color: var(--text-muted); font-size: var(--t-12); }
  .diet { display: flex; flex-direction: column; gap: var(--space-2); }
  .diet .dt { margin: 0; font-size: var(--t-12); color: var(--text-secondary); }
  .diet .dt button { margin-left: var(--space-2); min-height: 40px; padding: 0; border: 0; background: none; color: var(--sky); font-size: var(--t-12); cursor: pointer; }
  .diet .label small { color: var(--text-muted); font-weight: 400; margin-left: var(--space-2); text-transform: none; letter-spacing: 0; }
  .diet ol { list-style: none; margin: 0; padding: 0; display: grid; border-top: 1px solid var(--hair); }
  .diet ol > li { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: var(--space-2); border-bottom: 1px solid var(--hair); }
  .diet .dm { display: grid; grid-template-columns: 44px 1fr; grid-template-rows: auto auto; column-gap: var(--space-3); align-items: baseline; min-height: 56px; padding: var(--space-2) 2px; border: 0; background: none; color: var(--text-secondary); text-align: left; cursor: pointer; }
  .diet .dm .t { grid-row: 1 / 3; color: var(--text-muted); font-variant-numeric: tabular-nums; font-size: var(--t-12); }
  .diet .dm .n { color: var(--text-bright); font: 600 var(--t-16) var(--display); }
  .diet .dm .v { grid-column: 2; font-size: var(--t-12); color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .diet li.next .dm .t { color: var(--sky); }
  .diet li.done .dm { opacity: .5; }
  .diet .dl { min-height: 40px; min-width: 72px; padding: 0 var(--space-3); border-radius: var(--radius-full); border: 1px solid var(--hair); background: none; color: var(--text); cursor: pointer; font: 600 var(--t-14) var(--display); }
  .diet li.next .dl { background: var(--sky); border-color: var(--sky); color: #140d08; }
  .diet .dl:disabled { cursor: default; color: var(--won-text); background: none; border-color: transparent; }
  .diet .items { grid-column: 1 / -1; list-style: none; margin: 0 0 var(--space-3); padding: 0 2px 0 58px; display: grid; gap: var(--space-1); font-size: var(--t-12); color: var(--text-secondary); }
  .diet .items li { display: flex; justify-content: space-between; gap: var(--space-3); }
  .diet .items small { color: var(--text-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
  @media (hover: hover) { .diet .dm:hover .n { color: var(--text-bright); } .diet .dl:not(:disabled):hover { border-color: var(--sky); } }
  .saved { display: inline-flex; }
  .saved > button:first-child { border-radius: var(--radius-full) 0 0 var(--radius-full); }
  .saved .x { border-radius: 0 var(--radius-full) var(--radius-full) 0; border-left: 0; padding: 0 var(--space-3); }
  .hint { margin: 0; font-size: var(--t-12); color: var(--text-muted); }

  /* 3. meals */
  .meals { display: flex; flex-direction: column; gap: var(--space-6); }
  .meal header { display: grid; grid-template-columns: 1fr auto auto; align-items: baseline; column-gap: var(--space-3); padding: 0 2px var(--space-2); border-bottom: 1px solid var(--hair); }
  .mn { font: 500 var(--t-12) var(--body); color: var(--sky); letter-spacing: .12em; text-transform: uppercase; }
  .mk { font: 600 var(--t-20)/1 var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .mk small { font: 400 var(--t-12) var(--body); color: var(--text-muted); margin-left: 3px; }
  .mm, .row3 { display: flex; gap: var(--space-3); font-size: var(--t-12); font-variant-numeric: tabular-nums; }
  .mm { grid-column: 1 / 3; margin-top: 2px; }
  .keep { grid-row: 1; grid-column: 3; min-height: 40px; border: 0; background: none; color: var(--text-muted); font-size: var(--t-12); cursor: pointer; padding: 0 2px; }
  .name { display: flex; gap: var(--space-2); padding: var(--space-2) 0; }
  .meal li { border-bottom: 1px solid var(--hair); }
  .item { display: grid; grid-template-columns: 1fr auto; column-gap: var(--space-3); row-gap: 3px; width: 100%; min-height: 56px; padding: var(--space-2) 2px; border: 0; background: none; text-align: left; cursor: pointer; }
  .item .n { color: var(--text); font-size: var(--t-16); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item .n small { margin-left: var(--space-2); font-size: var(--t-12); color: var(--text-muted); }
  .item .kc { font: 600 var(--t-16) var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .row3 { grid-column: 1 / -1; }
  .emptymeal { display: flex; justify-content: space-between; align-items: center; width: 100%; min-height: 48px; padding: 0 2px; border: 0; border-bottom: 1px solid var(--hair); background: none; cursor: pointer; }
  .emptymeal span { font: 500 var(--t-12) var(--body); color: var(--text-muted); letter-spacing: .12em; text-transform: uppercase; }
  .emptymeal small { font-size: var(--t-12); color: var(--sky); }
  .editor { display: flex; flex-direction: column; gap: var(--space-2); padding: 0 2px var(--space-3); }
  .grams { display: flex; align-items: center; gap: var(--space-2); }
  .grams button { min-width: 48px; min-height: 48px; border-radius: 50%; border: 1px solid var(--hair); background: none; color: var(--text); cursor: pointer; font-size: var(--t-16); }
  .grams label { display: flex; align-items: center; gap: var(--space-2); font-size: var(--t-14); color: var(--text-muted); }
  .grams input { width: 82px; text-align: right; font-variant-numeric: tabular-nums; }
  .grams .del { margin-left: auto; min-width: 0; border-radius: var(--radius-sm); border: 0; font-size: var(--t-14); color: var(--m-f); padding: 0 var(--space-2); }
  .moveto { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1); font-size: var(--t-12); color: var(--text-muted); }
  .moveto span { margin-right: var(--space-1); }
  .moveto button { min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-full); border: 1px solid var(--hair); background: none; color: var(--text-secondary); font-size: var(--t-12); cursor: pointer; }
  .empty { margin: 0; font-size: var(--t-14); color: var(--text-muted); }

  /* 4. insights */
  .insights { border-top: 1px solid var(--hair); }
  .insights summary { display: flex; align-items: center; min-height: 48px; cursor: pointer; font: 500 var(--t-12) var(--body); letter-spacing: .12em; text-transform: uppercase; color: var(--sky); list-style: none; }
  .insights summary::after { content: '+'; margin-left: auto; color: var(--text-muted); font-size: var(--t-16); } .insights[open] summary::after { content: '−'; }
  .ins { display: flex; flex-direction: column; gap: var(--space-3); padding-bottom: var(--space-3); font-size: var(--t-14); color: var(--text-secondary); }
  .ins p { margin: 0; }
  .ik { font-size: var(--t-12) !important; color: var(--text-muted); margin-bottom: var(--space-1) !important; }
  .spread { display: flex; gap: 2px; height: 24px; border-radius: 4px; overflow: hidden; }
  .spread i { display: flex; align-items: center; padding: 0 6px; background: color-mix(in srgb, var(--m-p) 22%, transparent); border-left: 2px solid var(--m-p); min-width: 0; }
  .spread span { font-style: normal; font-size: var(--t-12); color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .src { margin: 0; font-size: var(--t-12); color: var(--text-muted); }

  @media (hover: hover) {
    .nav:not(:disabled):hover { color: var(--text); }
    .item, .emptymeal { transition: background-color var(--hover-t) var(--ease-attack); }
    .item:hover, .emptymeal:hover { background: rgba(255,236,210,.03); }
    .recent button, .row button, .grams button, .moveto button, .keep { transition: border-color var(--hover-t) var(--ease-attack), color var(--hover-t) var(--ease-attack); }
    .recent button:hover, .grams button:hover, .moveto button:hover { border-color: var(--sky); color: var(--text-bright); }
    .row button:not(.primary):hover, .keep:hover, .edit-t:hover { color: var(--text-bright); }
  }
  .item:active, .recent button:active, .grams button:active, .diet .dl:active { transform: scale(.97); transition-duration: 80ms; }
</style>
