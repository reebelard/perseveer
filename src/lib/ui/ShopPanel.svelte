<script lang="ts">
  /**
   * The shop: one tab, never the app. The wallet, what's waiting for you, today's rotation, the packs with their
   * odds and your pity counters in plain numbers, the AURA you're chasing, and the collection book.
   */
  import { econ } from '../econ/store.svelte';
  import { app } from '../state.svelte';
  import { CATALOG, TIERS, TIER_COLOR, PRICE, CRAFT, COST, ODDS, VOID_SLOT, PITY, SLOTS, AURA_ITEMS, auraReady, type Item, type Pack } from '../econ/econ';
  import { sounds } from '../audio/sounds.svelte';
  let { onopen, onopenmany }: { onopen: (pack: Pack, key?: string) => void; onopenmany?: (pack: 'daily' | 'chest', n: number) => void } = $props();
  let view = $state<'shop' | 'book'>('shop'), odds = $state<Pack | null>(null), slot = $state<string>('all'), busy = $state(false);
  const w = $derived(econ.wallet);
  $effect(() => { void econ.refresh(); });
  const auraItem = $derived(AURA_ITEMS.find((i) => i.realm === (app.realm === 'ink' || app.wonTotal < 30 ? 'ink' : app.wonTotal >= 180 ? 'void' : 'dusk')) ?? AURA_ITEMS[1]);
  async function buy(it: Item) { busy = true; if (await econ.buy(it)) { sounds.play('confirm'); econ.trying = null; } busy = false; }
  async function craft(it: Item) { busy = true; if (await econ.craft(it)) sounds.play('confirm'); busy = false; }
  const art = (w: string) => (/^[AEIOU]/.test(w) ? 'An' : 'A');
  const tryOn = (it: Item) => (econ.trying = econ.trying?.id === it.id ? null : it);
  const wearing = (it: Item) => econ.equip[it.slot] === it.id;
  const shown = $derived(CATALOG.filter((i) => slot === 'all' || i.slot === slot));
  const owned = $derived(CATALOG.filter((i) => w.owned.has(i.id)).length);
</script>

<div class="shop">
  <div class="wallet" aria-label="Wallet">
    <span><b>{w.grit.toLocaleString()}</b> Grit</span><span><b>{w.shards.toLocaleString()}</b> Shards</span><span><b>{w.embers}</b> Embers</span>
    <div class="seg" role="tablist"><button role="tab" aria-selected={view === 'shop'} onclick={() => (view = 'shop')}>Shop</button><button role="tab" aria-selected={view === 'book'} onclick={() => (view = 'book')}>Collection · {owned}/{CATALOG.length}</button></div>
  </div>

  {#if view === 'shop'}
    {#if w.dailyLeft || w.chestsLeft || w.gifts.length}
      <section class="waiting">
        <p class="label">Earned, waiting for you</p>
        {#if w.dailyLeft}<div class="pair"><button class="row" onclick={() => onopen('daily')}><span>Daily Pack{w.dailyLeft > 1 ? ` × ${w.dailyLeft}` : ''}<small>for a won day · 1 item</small></span><em>Open</em></button>{#if w.dailyLeft > 1 && onopenmany}<button class="many" onclick={() => onopenmany('daily', Math.min(10, w.dailyLeft))}>Open {Math.min(10, w.dailyLeft)}</button>{/if}</div>{/if}
        {#if w.chestsLeft}<button class="row" onclick={() => onopen('chest')}><span>Weekly Chest{w.chestsLeft > 1 ? ` × ${w.chestsLeft}` : ''}<small>a perfect week · one Rare or better</small></span><em>Open</em></button>{/if}
        {#each w.gifts as gft (gft.key)}<button class="row" onclick={() => onopen('gift', gft.key)}><span style:color={TIER_COLOR[gft.tier]}>{art(TIERS[gft.tier])} {TIERS[gft.tier]} item<small>for {gft.why}</small></span><em>Open</em></button>{/each}
      </section>
    {/if}

    <section>
      <p class="label">Today <small>4 items, new each day</small></p>
      <div class="cards">
        {#each econ.today as it (it.id)}
          <div class="card" style:--tc={TIER_COLOR[it.tier]} class:trying={econ.trying?.id === it.id}>
            <span class="tier">{TIERS[it.tier]} · {SLOTS.find((s) => s.k === it.slot)?.name}</span><strong>{it.name}</strong><p>{it.lore}</p>
            <div class="acts">
              {#if w.owned.has(it.id)}<span class="own">Owned</span>
              {:else}<button onclick={() => tryOn(it)}>{econ.trying?.id === it.id ? 'Take off' : 'Try on'}</button><button class="buy" disabled={busy || w.grit < PRICE[it.tier]} onclick={() => buy(it)}>Buy · {PRICE[it.tier]}</button>{/if}
            </div>
          </div>
        {/each}
      </div>
    </section>

    <section>
      <p class="label">Packs <small>{econ.monthWon} days won this month · odds on every pack</small></p>
      {#each [['rooftop', 'Rooftop Pack', '3 items'], ['void', 'Void Pack', '3 items, one Epic or better']] as const as [k, name, what] (k)}
        <div class="pack">
          <div><strong>{name}</strong><small>{what}</small></div>
          <button class="link" onclick={() => (odds = odds === k ? null : k)}>{odds === k ? 'Hide odds' : 'Odds'}</button>
          <button class="buy" disabled={w.grit < COST[k]} onclick={() => onopen(k)}>Open · {COST[k]}</button>
        </div>
        {#if odds === k}
          <ul class="odds">
            {#each ODDS.rooftop as p, t (t)}{#if p}<li><span style:color={TIER_COLOR[t]}>{TIERS[t]}</span><b>{p}%</b></li>{/if}{/each}
            {#if k === 'void'}<li class="sub">Third item:</li>{#each VOID_SLOT.tiers as p, t (t)}{#if p}<li><span style:color={TIER_COLOR[t]}>{TIERS[t]}</span><b>{p}%</b></li>{/if}{/each}<li><span style:color={TIER_COLOR[7]}>AURA Ember</span><b>{VOID_SLOT.ember}%</b></li>{/if}
          </ul>
        {/if}
      {/each}
      <p class="pity">Guaranteed: an Epic within {PITY.epic - w.pity.epic} packs · a Legendary within {PITY.legendary - w.pity.legendary} · a Mythic within {PITY.mythic - w.pity.mythic}. Duplicates turn into Shards.</p>
    </section>

    <section class="chase" style:--tc={TIER_COLOR[7]}>
      <p class="label">What you're chasing</p>
      <div class="aura"><i class="sil" aria-hidden="true"></i>
        <div><strong>{auraItem.name}</strong><small>AURA · {auraItem.lore}</small>
          <div class="bar"><b style:width={Math.min(100, (app.wonTotal / 365) * 100) + '%'}></b></div><small>{Math.min(app.wonTotal, 365)} of 365 days won</small>
          <div class="bar"><b style:width={Math.min(100, (w.embers / 10) * 100) + '%'}></b></div><small>{Math.min(w.embers, 10)} of 10 Embers</small>
          {#if w.owned.has(auraItem.id)}<span class="own">Earned</span>
          {:else if auraReady(app.wonTotal, w.embers)}<button class="buy" onclick={() => econ.unlockAura(auraItem)}>Unlock {auraItem.name}</button>
          {:else}<button class="buy" disabled>Earned, never bought.</button>{/if}
        </div>
      </div>
    </section>
  {:else}
    <div class="chips" role="radiogroup" aria-label="Slot">
      <button role="radio" aria-checked={slot === 'all'} onclick={() => (slot = 'all')}>All</button>
      {#each SLOTS as s (s.k)}<button role="radio" aria-checked={slot === s.k} onclick={() => (slot = s.k)}>{s.name}</button>{/each}
    </div>
    <div class="book">
      {#each shown as it (it.id)}
        {@const has = w.owned.has(it.id)}
        <div class="item" class:has style:--tc={TIER_COLOR[it.tier]}>
          <span class="tier">{TIERS[it.tier]}</span><strong>{has ? it.name : '???'}</strong>
          {#if has}<p>{it.lore}</p><button class:on={wearing(it)} onclick={() => econ.wear(it.slot, wearing(it) ? null : it.id)}>{wearing(it) ? 'Wearing' : 'Wear'}</button>
          {:else if it.tier === 7}<p>365 days won and 10 Embers.</p>
          {:else}<p>{SLOTS.find((s) => s.k === it.slot)?.name} · from packs{it.tier <= 4 ? ' or the rotation' : ''}</p><button disabled={busy || w.shards < CRAFT[it.tier]} onclick={() => craft(it)}>Craft · {CRAFT[it.tier].toLocaleString()} shards</button>{/if}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .shop { display: flex; flex-direction: column; gap: var(--space-4); }
  section { display: flex; flex-direction: column; gap: var(--space-2); }
  .label { margin: 0; display: flex; justify-content: space-between; } .label small { text-transform: none; letter-spacing: 0; font-size: 12px; color: var(--text-muted); }
  .wallet { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 16px; font-size: 13px; color: var(--text-secondary); }
  .wallet b { font: 600 20px var(--display); color: var(--text); font-variant-numeric: tabular-nums; }
  .seg { margin-left: auto; display: flex; border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden; }
  .seg button { min-height: 32px; padding: 0 10px; border: 0; background: none; color: var(--text-muted); cursor: pointer; font-size: 12px; }
  .seg button[aria-selected='true'] { background: var(--surface-raised); color: var(--text); }
  .pair { display: flex; gap: 6px; } .pair .row { flex: 1; }
  .many { min-height: 48px; padding: 0 14px; border: 1px solid var(--id); border-radius: var(--radius-sm); background: rgba(13,12,11,.6); color: var(--text); cursor: pointer; font: inherit; font-style: italic; }
  .waiting .row { display: flex; justify-content: space-between; align-items: center; min-height: 48px; padding: 0 12px; border: 1px solid var(--id); border-radius: var(--radius-sm); background: rgba(13,12,11,.6); color: var(--text); cursor: pointer; text-align: left; font: inherit; }
  .row span { display: flex; flex-direction: column; } .row small { color: var(--text-muted); font-size: 12px; } .row em { font-style: normal; font-weight: 600; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
  .card, .item { display: flex; flex-direction: column; gap: 4px; padding: 10px; border: 1px solid var(--line); border-top: 2px solid var(--tc); border-radius: 4px; background: rgba(13,12,11,.66); }
  .card.trying { border-color: var(--tc); }
  .tier { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: var(--tc); }
  strong { font: 600 16px var(--display); } .card p, .item p { margin: 0; font-size: 12px; color: var(--text-muted); flex: 1; }
  .acts { display: flex; gap: 4px; margin-top: 4px; }
  button { font: inherit; }
  .acts button, .item button, .pack button { min-height: 32px; padding: 0 8px; border-radius: 4px; border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; font-size: 12px; }
  .buy:not(:disabled) { border-color: #ff9a4a; color: var(--text); }
  button:disabled { opacity: .38; cursor: default; }
  .own { font-size: 12px; color: var(--text-muted); }
  .pack { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 4px; }
  .pack > div { flex: 1; display: flex; flex-direction: column; } .pack small { font-size: 12px; color: var(--text-muted); }
  .link { border: 0 !important; text-decoration: underline; text-underline-offset: 3px; }
  .odds { list-style: none; margin: 0 0 4px; padding: 6px 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 16px; font-size: 12px; border: 1px dashed var(--line); border-radius: 4px; }
  .odds li { display: flex; justify-content: space-between; } .odds .sub { grid-column: 1 / -1; color: var(--text-muted); margin-top: 4px; } .odds b { font-weight: 500; font-variant-numeric: tabular-nums; }
  .pity { margin: 0; font-size: 12px; color: var(--text-muted); }
  .aura { display: flex; gap: 12px; padding: 12px; border: 1px solid var(--line); border-radius: 4px; position: relative; overflow: hidden; }
  .aura > div { flex: 1; display: flex; flex-direction: column; gap: 4px; } .aura small { font-size: 12px; color: var(--text-muted); }
  .sil { width: 56px; flex: none; border-radius: 4px; background: conic-gradient(from var(--a, 0deg), #ff5a5a, #ffd25a, #5affb0, #5ab4ff, #c45aff, #ff5a5a); filter: blur(10px) saturate(.8); opacity: .55; animation: spin 8s linear infinite; }
  @property --a { syntax: '<angle>'; inherits: false; initial-value: 0deg; }
  @keyframes spin { to { --a: 360deg; } }
  .bar { height: 4px; border-radius: 2px; background: var(--line); overflow: hidden; } .bar b { display: block; height: 100%; background: linear-gradient(90deg, #ffd25a, #c45aff); }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .chips button { min-height: 30px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--line); background: none; color: var(--text-muted); cursor: pointer; font-size: 12px; }
  .chips button[aria-checked='true'] { color: var(--text); border-color: var(--line-strong); }
  .book { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; }
  .item:not(.has) strong { color: var(--text-muted); letter-spacing: .2em; } .item:not(.has) { opacity: .75; }
  .item button.on { border-color: var(--tc); color: var(--text); }
  @media (hover: hover) { .acts button:not(:disabled):hover, .item button:not(:disabled):hover, .pack button:not(:disabled):hover { border-color: var(--line-strong); color: var(--text); } }
  @media (prefers-reduced-motion: reduce) { .sil { animation: none; } }
</style>
