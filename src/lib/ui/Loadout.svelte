<script lang="ts">
  /**
   * The Loadout: him, and everything about him. Outfit: the nine slots down the right edge, what he wears in each; tap
   * one for everything you own for it (and "Nothing"), tap an item to see it on him, then wear it or take it off.
   * Skills: the real numbers behind him: each North Star's stage and Momentum, habit streaks, days won, Consistency.
   * Nothing here is a game stat: there are no levels or XP, only what you actually did.
   */
  import { econ } from '../econ/store.svelte';
  import { CATALOG, SLOTS, TIERS, TIER_COLOR, type Item, type Slot } from '../econ/econ';
  import { goals, LANDMARKS } from '../goalsStore.svelte';
  import { app } from '../state.svelte';
  import { stage } from '../measures';
  import { UNSORTED } from '../goals';
  import { haptic } from '../platform';
  let { onclose, onshop }: { onclose: () => void; onshop?: () => void } = $props();

  let view = $state<'outfit' | 'skills'>('outfit'), pick = $state<Slot | null>(null);
  const worn = (s: Slot) => { const id = econ.equip[s]; return id ? CATALOG.find((i) => i.id === id) : undefined; };
  const ownedFor = (s: Slot) => CATALOG.filter((i) => i.slot === s && econ.wallet.owned.has(i.id)).sort((a, b) => a.tier - b.tier);
  function open(s: Slot) { pick = pick === s ? null : s; econ.trying = null; haptic(); }
  function preview(it: Item | null) { econ.trying = it; haptic(); }
  async function wear(s: Slot, it: Item | null) { await econ.wear(s, it?.id ?? null); econ.trying = null; haptic(); }
  function close() { econ.trying = null; pick = null; onclose(); }
  const shown = $derived(pick ? econ.trying ?? worn(pick) : undefined);
  const habits = $derived(app.routines.filter((r) => !r.paused).map((r) => ({ r, h: app.habits[r.id] })).filter((x) => x.h).sort((a, b) => b.h.current - a.h.current));
  const stars = $derived(goals.live.filter((s) => s.id !== UNSORTED));
  $effect(() => { void goals.measure(app.today, $state.snapshot(app.routines)); });
</script>

<div class="lo" role="dialog" aria-label="Loadout">
  <header>
    <h2>Loadout</h2>
    <div class="seg" role="tablist"><button role="tab" aria-selected={view === 'outfit'} onclick={() => { view = 'outfit'; }}>Outfit</button><button role="tab" aria-selected={view === 'skills'} onclick={() => { view = 'skills'; pick = null; econ.trying = null; }}>Skills</button></div>
    <button class="x" aria-label="Close the loadout" onclick={close}>×</button>
  </header>

  {#if view === 'outfit'}
    <ul class="slots">
      {#each SLOTS as s (s.k)}
        {@const it = econ.trying?.slot === s.k ? econ.trying : worn(s.k)}
        <li><button class="slot" class:on={pick === s.k} class:empty={!it} style:--tc={it ? TIER_COLOR[it.tier] : 'var(--line)'} onclick={() => open(s.k)} aria-expanded={pick === s.k}>
          <small>{s.name}</small><span>{it?.name ?? 'Nothing'}</span>
        </button></li>
      {/each}
    </ul>
    {#if pick}
      {@const list = ownedFor(pick)}
      {@const on = worn(pick)}
      <div class="drawer" role="group" aria-label={SLOTS.find((s) => s.k === pick)?.name}>
        <div class="dh"><b>{SLOTS.find((s) => s.k === pick)?.name}</b>{#if shown}<span style:color={TIER_COLOR[shown.tier]}>{TIERS[shown.tier]}</span>{/if}</div>
        {#if shown}<p class="lore">{shown.lore}</p>{/if}
        <div class="items scrollx">
          <button class="it" class:sel={econ.trying === null && !on} onclick={() => { if (on) void wear(pick!, null); else preview(null); }}>Nothing</button>
          {#each list as it (it.id)}<button class="it" class:sel={(econ.trying ?? on)?.id === it.id} style:--tc={TIER_COLOR[it.tier]} onclick={() => preview(it)}>{it.name}{#if on?.id === it.id}<em>on</em>{/if}</button>{/each}
          {#if !list.length}<span class="none">Nothing owned for this slot yet.</span>{/if}
        </div>
        <div class="acts">
          {#if econ.trying && econ.trying.id !== on?.id}<button class="go" onclick={() => wear(pick!, econ.trying)}>Wear {econ.trying.name}</button>
          {:else if on}<button class="go" onclick={() => wear(pick!, null)}>Take off {on.name}</button>{/if}
          {#if onshop}<button class="link" onclick={() => { close(); onshop?.(); }}>Find more in the shop</button>{/if}
        </div>
      </div>
    {:else}
      <div class="drawer">
        <div class="dh"><b>Pick a slot</b><span>{CATALOG.filter((i) => econ.wallet.owned.has(i.id)).length} of {CATALOG.length} owned</span></div>
        <p class="lore">Tap a slot to see what you own for it on him, then wear it or take it off.</p>
        {#if onshop}<div class="acts"><button class="link" onclick={() => { close(); onshop?.(); }}>Find more in the shop</button></div>{/if}
      </div>
    {/if}
  {:else}
    <div class="skills">
      <div class="big"><div><b>{app.wonTotal}</b><small>days won</small></div><div><b>{app.streak}</b><small>streak · best {app.best}</small></div><div><b>{goals.ws ? Math.round(goals.ws.consistency28) : '–'}<i>%</i></b><small>consistency, 28 days</small></div></div>
      <h3>North Stars</h3>
      {#each stars as s (s.id)}
        {@const m = goals.momentum[s.id] ?? 0}
        {@const st = stage(m)}
        <div class="row" style:--c={s.colour}><span class="n">{s.title}<small>{LANDMARKS.find((l) => l.k === s.shape)?.name} · stage {st.stage} of 5</small></span><span class="v">{m}<small>momentum</small></span><i class="bar"><i style:width="{Math.round(st.into * 100)}%"></i></i></div>
      {:else}<p class="none">No North Stars yet. Add one in Goals and it raises a landmark.</p>{/each}
      <h3>Habits</h3>
      {#each habits as { r, h } (r.id)}
        <div class="row"><span class="n">{r.title}</span><span class="v">{h.current}<small>{h.unit} · best {h.best}</small></span></div>
      {:else}<p class="none">Repeat rules show their streaks here.</p>{/each}
    </div>
  {/if}
</div>

<style>
  .lo { position: fixed; inset: 0; z-index: 12; pointer-events: none; display: flex; flex-direction: column; }
  .lo > * { pointer-events: auto; }
  header { display: flex; align-items: center; gap: 12px; padding: calc(env(safe-area-inset-top, 0px) + 12px) 16px 8px; }
  h2 { margin: 0; flex: 1; font: 600 26px var(--display); letter-spacing: .02em; color: var(--text-bright); text-shadow: 0 2px 12px rgba(0,0,0,.6); }
  .seg { display: flex; gap: 14px; }
  .seg button { min-height: 36px; padding: 0; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--text-muted); font: 600 16px var(--display); cursor: pointer; }
  .seg button[aria-selected='true'] { color: var(--text); border-bottom-color: var(--sky); }
  .x { width: 40px; height: 40px; border: 0; background: none; color: var(--text-secondary); font-size: 26px; cursor: pointer; }
  /* the slots: down the right edge, him on the left */
  .slots { list-style: none; margin: 6px 12px 0 auto; padding: 0; width: min(46vw, 190px); display: flex; flex-direction: column; gap: 4px; }
  .slot { width: 100%; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; min-height: 44px; padding: 5px 10px; border: 0; border-left: 2px solid var(--tc); border-radius: 0; background: rgba(11,8,9,.72); color: var(--text); text-align: left; cursor: pointer; transition: background 220ms var(--ease-attack), transform 220ms var(--ease-attack); }
  .slot small { font: 500 10px var(--body); letter-spacing: .12em; text-transform: uppercase; color: var(--text-muted); }
  .slot span { font: 600 15px/1.15 var(--display); }
  .slot.empty span { color: var(--text-muted); font-weight: 500; }
  .slot.on { background: rgba(11,8,9,.92); transform: translateX(-6px); }
  .drawer { margin-top: auto; padding: 12px 16px calc(env(safe-area-inset-bottom, 0px) + 14px); background: var(--ink); border-top: 1px solid var(--sky-dim); display: flex; flex-direction: column; gap: 10px; }
  .dh { display: flex; justify-content: space-between; align-items: baseline; }
  .dh b { font: 600 20px var(--display); color: var(--text-bright); }
  .dh span { font: 500 11px var(--body); letter-spacing: .12em; text-transform: uppercase; }
  .lore { margin: -4px 0 0; font-size: 13px; color: var(--text-muted); }
  .items { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; touch-action: pan-x; }
  .it { flex: none; min-height: 44px; padding: 0 14px; border: 0; border-bottom: 2px solid var(--tc, var(--line)); border-radius: 0; background: rgba(255,236,210,.04); color: var(--text-secondary); font: 600 15px var(--display); white-space: nowrap; cursor: pointer; }
  .it.sel { color: var(--text-bright); background: rgba(255,236,210,.1); }
  .it em { margin-left: 6px; font: 500 10px var(--body); letter-spacing: .1em; text-transform: uppercase; font-style: normal; color: var(--sky); }
  .acts { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
  .go { min-height: 46px; padding: 0; border: 0; border-bottom: 2px solid var(--sky); background: none; color: var(--text-bright); font: 600 18px var(--display); cursor: pointer; }
  .link { border: 0; background: none; padding: 0; min-height: 40px; color: var(--text-muted); font-size: 13px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .none { margin: 0; font-size: 13px; color: var(--text-muted); }
  /* skills: the numbers behind him, one big row then rows on hairlines */
  .skills { margin-top: auto; max-height: 58dvh; overflow-y: auto; padding: 14px 16px calc(env(safe-area-inset-bottom, 0px) + 16px); background: var(--ink); border-top: 1px solid var(--sky-dim); display: flex; flex-direction: column; gap: 8px; }
  .big { display: flex; gap: 22px; padding-bottom: 6px; }
  .big div { display: flex; flex-direction: column; }
  .big b { font: 600 38px/1 var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .big b i { font-style: normal; font-size: 20px; color: var(--text-muted); }
  .big small { font: 500 10px var(--body); letter-spacing: .12em; text-transform: uppercase; color: var(--text-muted); margin-top: 4px; }
  h3 { margin: 8px 0 0; font: 500 11px var(--body); letter-spacing: .14em; text-transform: uppercase; color: var(--sky); }
  .row { position: relative; display: flex; justify-content: space-between; align-items: baseline; gap: 10px; padding: 10px 0 12px; border-bottom: 1px solid rgba(255,236,210,.07); }
  .n { display: flex; flex-direction: column; font-size: 16px; color: var(--text); }
  .n small, .v small { font: 500 11px var(--body); color: var(--text-muted); letter-spacing: .02em; }
  .v { display: flex; flex-direction: column; align-items: flex-end; font: 600 24px/1 var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .bar { position: absolute; left: 0; right: 0; bottom: -1px; height: 1px; }
  .bar i { display: block; height: 100%; background: var(--c); box-shadow: 0 0 6px var(--c); }
</style>
