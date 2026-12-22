<script lang="ts">
  /**
   * The shop: one tab, never the app. The wallet, what's waiting for you, today's rotation, the packs with their
   * odds and your pity counters in plain numbers, the AURA you're chasing, and the collection book.
   */
  import { econ } from '../econ/store.svelte';
  import { app } from '../state.svelte';
  import { CATALOG, TIERS, TIER_COLOR, PRICE, CRAFT, COST, ODDS, VOID_SLOT, PITY, SLOTS, AURA_ITEMS, auraReady, type Item, type Pack } from '../econ/econ';
  import { sounds } from '../audio/sounds.svelte';
  import ItemPic from './ItemPic.svelte';
  let { onopen, onopenmany }: { onopen: (pack: Pack, key?: string) => void; onopenmany?: (pack: 'daily' | 'chest', n: number) => void } = $props();
  let view = $state<'shop' | 'book'>('shop'), odds = $state<Pack | null>(null), slot = $state<string>('all'), busy = $state(false);
  const w = $derived(econ.wallet);
  $effect(() => { void econ.refresh(); });
  const auraItem = $derived(AURA_ITEMS.find((i) => i.realm === (app.realm === 'ink' || app.wonTotal < 30 ? 'ink' : app.wonTotal >= 180 ? 'void' : 'dusk')) ?? AURA_ITEMS[1]);
  async function buy(it: Item) { busy = true; if (await econ.buy(it)) { sounds.play('confirm'); econ.trying = null; } busy = false; }
  async function craft(it: Item) { busy = true; if (await econ.craft(it)) sounds.play('confirm'); busy = false; }
  const art = (w: string) => (/^[AEIOU]/.test(w) ? 'An' : 'A');
  const tryingId = () => econ.trying?.id;
  const tryOn = (it: Item) => (econ.trying = econ.trying?.id === it.id ? null : it);
  const wearing = (it: Item) => econ.equip[it.slot] === it.id;
  const shown = $derived(CATALOG.filter((i) => slot === 'all' || i.slot === slot));
  const owned = $derived(CATALOG.filter((i) => w.owned.has(i.id)).length);
  /** the fitting room's run of items: today's four if the one on him is from there, else the shelf you were on */
  const run = $derived(econ.trying && econ.today.some((i) => i.id === econ.trying!.id) ? econ.today : view === 'book' ? CATALOG.filter((i) => w.owned.has(i.id) || i.slot === econ.trying?.slot) : shown);
  const at = $derived(Math.max(0, run.findIndex((i) => i.id === econ.trying?.id)));
  const step = (d: number) => { if (run.length) econ.trying = run[(at + d + run.length) % run.length]; };
  let sx = 0, sy = 0;
  const swipe = (e: PointerEvent) => { const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(dy)) step(dx < 0 ? 1 : -1); };
</script>

<div class="shop">
  {#if econ.trying}
    {@const it = econ.trying}
    <!-- the fitting room: the shop steps aside so you can see it on him -->
    <div class="fitting" style:--tc={TIER_COLOR[it.tier]} onpointerdown={(e) => { sx = e.clientX; sy = e.clientY; }} onpointerup={swipe} role="group" aria-label={'Trying on ' + it.name}>
      <div class="fh"><button class="back" onclick={() => (econ.trying = null)}>‹ Shop</button><span class="tier">{TIERS[it.tier]} · {SLOTS.find((s) => s.k === it.slot)?.name}</span><span class="count">{at + 1}/{run.length}</span></div>
      <div class="fi"><button class="nav" aria-label="Previous item" onclick={() => step(-1)}>‹</button><div class="nm"><strong>{it.name}</strong><p>{it.lore}</p></div><button class="nav" aria-label="Next item" onclick={() => step(1)}>›</button></div>
      <div class="fa">
        {#if w.owned.has(it.id)}<button class="buy" onclick={() => { void econ.wear(it.slot, wearing(it) ? null : it.id); econ.trying = null; }}>{wearing(it) ? 'Take it off' : 'Wear it'}</button>
        {:else if econ.today.some((t) => t.id === it.id)}<button class="buy" disabled={busy || w.grit < PRICE[it.tier]} onclick={() => buy(it)}>Buy · {PRICE[it.tier]} Grit</button><span class="have">You have {w.grit.toLocaleString()}</span>
        {:else if it.tier === 7}<span class="have">Earned, never bought: 365 days won and 10 Embers.</span>
        {:else}<button class="buy" disabled={busy || w.shards < CRAFT[it.tier]} onclick={() => craft(it)}>Craft · {CRAFT[it.tier].toLocaleString()} Shards</button><span class="have">Or from packs{it.tier <= 4 ? ' and the daily four' : ''}. You have {w.shards.toLocaleString()} Shards.</span>{/if}
      </div>
    </div>
  {:else}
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
          <div class="card" style:--tc={TIER_COLOR[it.tier]} class:trying={tryingId() === it.id}>
            <button class="see" aria-label={'See the ' + it.name + ' on him'} onclick={() => tryOn(it)}><ItemPic item={it} size={76} /></button>
            <span class="tier">{TIERS[it.tier]} · {SLOTS.find((s) => s.k === it.slot)?.name}</span><strong>{it.name}</strong><p>{it.lore}</p>
            <div class="acts">
              {#if w.owned.has(it.id)}<span class="own">Owned</span>
              {:else}<button onclick={() => tryOn(it)}>{tryingId() === it.id ? 'Take off' : 'Try on'}</button><button class="buy" disabled={busy || w.grit < PRICE[it.tier]} onclick={() => buy(it)}>Buy · {PRICE[it.tier]}</button>{/if}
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
      <div class="aura"><button class="see" aria-label={'See ' + auraItem.name + ' on him'} onclick={() => tryOn(auraItem)}><ItemPic item={auraItem} size={104} /></button>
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
          <button class="see" aria-label={'See the ' + it.name + ' on him'} onclick={() => tryOn(it)}><ItemPic item={it} size={132} dim={!has} /></button>
          <span class="tier">{TIERS[it.tier]}</span><strong>{it.name}</strong>
          {#if has}<p>{it.lore}</p><button class:on={wearing(it)} onclick={() => econ.wear(it.slot, wearing(it) ? null : it.id)}>{wearing(it) ? 'Wearing' : 'Wear'}</button>
          {:else if it.tier === 7}<p>365 days won and 10 Embers.</p>
          {:else}<p>{SLOTS.find((s) => s.k === it.slot)?.name} · from packs{it.tier <= 4 ? ' or the rotation' : ''}</p><button disabled={busy || w.shards < CRAFT[it.tier]} onclick={() => craft(it)}>Craft · {CRAFT[it.tier].toLocaleString()} shards</button>{/if}
        </div>
      {/each}
    </div>
  {/if}
  {/if}
</div>

<style>
  .fitting { display: flex; flex-direction: column; gap: 8px; padding: 4px 0 6px; touch-action: pan-y; }
  .fh { display: flex; align-items: center; gap: 10px; }
  .fh .tier { flex: 1; font: 500 11px var(--body); letter-spacing: .12em; text-transform: uppercase; color: var(--tc); }
  .fh .count { font: 500 12px var(--body); color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .back { min-height: 36px; padding: 0; border: 0; background: none; color: var(--text-secondary); font: 600 16px var(--display); cursor: pointer; }
  .fi { display: flex; align-items: center; gap: 6px; }
  .nm { flex: 1; min-width: 0; border-left: 2px solid var(--tc); padding-left: 12px; }
  .nm strong { display: block; font: 600 24px/1.1 var(--display); color: var(--text-bright); }
  .nm p { margin: 4px 0 0; font-size: 13px; line-height: 1.4; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nav { width: 40px; min-height: 48px; border: 0; background: none; color: var(--text-secondary); font-size: 28px; line-height: 1; cursor: pointer; }
  .fa { display: flex; align-items: center; gap: 12px; }
  .fa .buy { min-height: 46px; padding: 0 18px; border: 0; border-bottom: 2px solid var(--sky); border-radius: 0; background: none; color: var(--text-bright); font: 600 18px var(--display); letter-spacing: .02em; cursor: pointer; }
  .fa .buy:disabled { opacity: .4; border-bottom-color: var(--line); }
  .have { font-size: 12px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  /* the redesign: rows on hairlines, not boxes; the tier speaks through one coloured line; tap targets of 48 px */
  .shop { display: flex; flex-direction: column; gap: var(--space-6); }
  section { display: flex; flex-direction: column; gap: 0; }
  .label { margin: 0 0 var(--space-2); display: flex; justify-content: space-between; color: var(--sky); } .label small { text-transform: none; letter-spacing: 0; font-size: var(--t-12); color: var(--text-muted); }
  .wallet { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2) var(--space-6); padding-bottom: var(--space-3); border-bottom: 1px solid var(--hair); font-size: var(--t-12); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }
  .wallet span { display: inline-flex; align-items: baseline; gap: var(--space-2); }
  .wallet b { font: 600 var(--t-20) var(--display); letter-spacing: 0; color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .seg { margin-left: auto; display: flex; gap: var(--space-4); }
  .seg button { position: relative; min-height: 40px; padding: 0; border: 0; background: none; color: var(--text-muted); cursor: pointer; font: 500 var(--t-12) var(--body); letter-spacing: .1em; text-transform: uppercase; }
  .seg button[aria-selected='true'] { color: var(--sky); }
  .seg button[aria-selected='true']::after { content: ''; position: absolute; left: 0; right: 0; bottom: 6px; height: 1px; background: var(--sky); }
  .pair { display: flex; gap: var(--space-2); align-items: center; border-bottom: 1px solid var(--hair); } .pair .row { flex: 1; border-bottom: 0 !important; }
  .many { min-height: 40px; padding: 0 var(--space-3); border: 1px solid var(--hair); border-radius: var(--radius-full); background: none; color: var(--text); cursor: pointer; font: 600 var(--t-14) var(--display); }
  .waiting { border-top: 1px solid var(--hair); }
  .waiting .label { margin-top: 0; padding-top: var(--space-3); }
  .waiting .row { display: flex; justify-content: space-between; align-items: center; width: 100%; min-height: 56px; padding: 0 2px; border: 0; border-bottom: 1px solid var(--hair); background: none; color: var(--text); cursor: pointer; text-align: left; }
  .row span { display: flex; flex-direction: column; font: 600 var(--t-16) var(--display); color: var(--text-bright); } .row small { font: 400 var(--t-12) var(--body); color: var(--text-muted); }
  .row em { font-style: normal; display: inline-grid; place-items: center; min-height: 40px; min-width: 72px; padding: 0 var(--space-3); border-radius: var(--radius-full); background: var(--sky); color: #140d08; font: 600 var(--t-14) var(--display); }
  .cards { display: flex; flex-direction: column; border-top: 1px solid var(--hair); }
  .see { padding: 0 !important; border: 0 !important; background: none; cursor: pointer; border-radius: 6px !important; min-height: 0 !important; display: block; } .see:active { transform: scale(.97); }
  .card { display: grid; grid-template-columns: auto 1fr auto; grid-template-rows: auto auto auto; column-gap: var(--space-3); padding: var(--space-3) 2px var(--space-3) var(--space-3); border-bottom: 1px solid var(--hair); box-shadow: inset 2px 0 0 var(--tc); }
  .card .see { grid-column: 1; grid-row: 1 / 4; align-self: center; } .card .tier { grid-column: 2; align-self: end; } .card strong { grid-column: 2; } .card p { grid-column: 2; }
  .card .acts { grid-column: 3; grid-row: 1 / 4; align-self: center; margin: 0; flex-direction: column; align-items: stretch; }
  .card.trying { background: color-mix(in srgb, var(--tc) 8%, transparent); }
  .item { display: flex; flex-direction: column; gap: var(--space-1); padding: var(--space-3) 2px; border-top: 2px solid var(--tc); }
  .tier { font-size: var(--t-12); letter-spacing: .1em; text-transform: uppercase; color: var(--tc); }
  strong { font: 600 var(--t-20)/1.15 var(--display); color: var(--text-bright); } .card p, .item p { margin: 2px 0 0; font-size: var(--t-12); color: var(--text-muted); flex: 1; }
  .acts { display: flex; gap: var(--space-2); margin-top: var(--space-1); }
  button { font: inherit; }
  .acts button, .item button, .pack button { min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-full); border: 1px solid var(--hair); background: none; color: var(--text-secondary); cursor: pointer; font: 600 var(--t-14) var(--display); }
  .buy:not(:disabled) { border-color: var(--sky) !important; color: var(--text-bright) !important; }
  button:disabled { opacity: .38; cursor: default; }
  .own { font-size: var(--t-12); letter-spacing: .1em; text-transform: uppercase; color: var(--won-text); }
  .pack { display: flex; align-items: center; gap: var(--space-2); min-height: 64px; padding: 0 2px; border-bottom: 1px solid var(--hair); }
  section > .label + .pack { border-top: 1px solid var(--hair); }
  .pack > div { flex: 1; display: flex; flex-direction: column; } .pack strong { font-size: var(--t-16); } .pack small { font-size: var(--t-12); color: var(--text-muted); }
  .link { border: 0 !important; color: var(--sky) !important; font: 500 var(--t-12) var(--body) !important; }
  .odds { list-style: none; margin: 0; padding: var(--space-3) 2px; display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-1) var(--space-6); font-size: var(--t-12); border-bottom: 1px solid var(--hair); }
  .odds li { display: flex; justify-content: space-between; } .odds .sub { grid-column: 1 / -1; color: var(--text-muted); margin-top: var(--space-1); } .odds b { font-weight: 500; font-variant-numeric: tabular-nums; }
  .pity { margin: var(--space-3) 0 0; font-size: var(--t-12); line-height: 1.5; color: var(--text-muted); }
  .aura { display: flex; gap: var(--space-4); padding: var(--space-3) 0; border-top: 1px solid var(--hair); border-bottom: 1px solid var(--hair); position: relative; overflow: hidden; }
  .aura > div { flex: 1; display: flex; flex-direction: column; gap: var(--space-1); } .aura small { font-size: var(--t-12); color: var(--text-muted); }
  .aura .buy { margin-top: var(--space-2); min-height: 48px; border-radius: var(--radius-full); border: 1px solid var(--hair); background: none; color: var(--text-secondary); font: 600 var(--t-14) var(--display); }
  .bar { height: 4px; border-radius: 2px; background: var(--hair); overflow: hidden; margin-top: var(--space-1); } .bar b { display: block; height: 100%; background: linear-gradient(90deg, #ffd25a, #c45aff); }
  .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .chips button { min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-full); border: 1px solid var(--hair); background: none; color: var(--text-muted); cursor: pointer; font-size: var(--t-14); }
  .chips button[aria-checked='true'] { color: var(--text-bright); border-color: var(--sky); }
  .book { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: var(--space-2) var(--space-4); }
  .item:not(.has) strong { color: var(--text-muted); } .item .see { align-self: flex-start; margin: 0 0 var(--space-1); }
  .item button { align-self: flex-start; margin-top: var(--space-1); }
  .item button.on { border-color: var(--tc); color: var(--text-bright); }
  @media (hover: hover) { .acts button:not(:disabled):hover, .item button:not(:disabled):hover, .pack button:not(:disabled):hover, .chips button:hover { border-color: var(--sky); color: var(--text-bright); } }
  .acts button:active, .row:active, .pack button:active { transform: scale(.97); transition-duration: 80ms; }
</style>
