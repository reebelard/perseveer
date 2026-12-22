<script lang="ts">
  /**
   * Opening a pack. Common to Rare opens in a moment; Epic and Legendary build their colour up to their tier; Mythic
   * and up get a beat of silence and one soft bloom (never a strobe), then the items, the best one last. A tap anywhere
   * skips to the result. Reduced motion: straight to the result.
   */
  import { onMount, untrack } from 'svelte';
  import { byId, TIERS, TIER_COLOR, type Got, type Pack } from '../econ/econ';
  import { econ } from '../econ/store.svelte';
  import { tierSound } from '../econ/sound';
  import { reduced } from '../motion';
  import ItemPic from './ItemPic.svelte';
  let { result, onclose }: { result: { got: Got[]; embers: number; pack: Pack }; onclose: () => void } = $props();
  // what came out is fixed for this reveal (the parent clears it when the reveal closes)
  const res = untrack(() => result), items = [...res.got].sort((a, b) => (byId.get(a.id)?.tier ?? 0) - (byId.get(b.id)?.tier ?? 0));
  const top = Math.max(res.embers ? 7 : 0, ...res.got.map((g) => byId.get(g.id)?.tier ?? 0));
  let stage = $state<'lift' | 'climb' | 'hush' | 'burst' | 'show'>('lift'), climb = $state(0), shown = $state(0);
  const timers: number[] = [];
  const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
  function reveal() { timers.forEach(clearTimeout); stage = 'show'; shown = items.length + (res.embers ? 1 : 0); tierSound(top); }
  onMount(() => {
    if (reduced()) { reveal(); return; }
    let t = 400; at(t, () => (stage = 'climb'));
    if (top <= 2) t += 700; else { for (let k = 1; k <= Math.min(top, 6); k++) { const kk = k; at(t, () => { climb = kk; tierSound(0); }); t += 380; } }
    if (top >= 5) { at(t, () => (stage = 'hush')); t += 450; }
    at(t, () => { stage = 'burst'; }); t += 350;
    at(t, () => { stage = 'show'; });
    const n = items.length + (res.embers ? 1 : 0);
    for (let i = 0; i < n; i++) { const k = i; at(t + i * (n > 4 ? 220 : 420), () => { shown = k + 1; const g = items[k]; tierSound(g ? byId.get(g.id)!.tier : 7); }); }
    return () => timers.forEach(clearTimeout);
  });
  const names: Record<Pack, string> = { daily: 'Daily Pack', rooftop: 'Rooftop Pack', void: 'Void Pack', chest: 'Weekly Chest', gift: 'A reward' };
  const label = res.pack === 'daily' && res.got.length > 1 ? `${res.got.length} Daily Packs` : names[res.pack];
  function wear(id: string) { const it = byId.get(id); if (it) void econ.wear(it.slot, it.id); onclose(); }
</script>
<div class="open" role="dialog" aria-modal="true" aria-label={'Opening ' + label} onclick={() => (stage === 'show' && shown >= items.length ? null : reveal())} onkeydown={(e) => { if (e.key === 'Escape') onclose(); else if (stage !== 'show') reveal(); }} tabindex="-1" style:--tc={TIER_COLOR[Math.min(climb, 7)]}>
  {#if stage !== 'show'}
    <div class="pack" class:lift={stage !== 'lift'} class:shake={stage === 'climb' && climb >= 3} class:hush={stage === 'hush'} class:burst={stage === 'burst'}>
      <span>{label}</span><i class="seam"></i>
      {#if stage === 'climb' && climb}<p class="flick">{TIERS[climb]}</p>{/if}
    </div>
    {#if stage === 'burst'}<i class="bloom" style:--bc={TIER_COLOR[Math.min(top, 7)]}></i>{/if}
    <p class="skip">Tap to skip</p>
  {:else}
    <div class="got" class:compact={items.length > 4}>
      {#each items.slice(0, shown) as g, i (i)}
        {@const it = byId.get(g.id)!}
        <div class="card" style:--tc={TIER_COLOR[it.tier]}>
          <ItemPic item={it} size={items.length > 4 ? 72 : 112} />
          <span class="tier">{TIERS[it.tier]}{g.dup ? ' · duplicate' : ''}</span><strong>{it.name}</strong><p>{it.lore}</p>
          {#if g.dup}<small>+{g.shards} Shards</small>{:else}<button onclick={(e) => { e.stopPropagation(); wear(it.id); }}>Wear it</button>{/if}
        </div>
      {/each}
      {#if res.embers && shown > items.length}<div class="card ember" style:--tc={TIER_COLOR[7]}><span class="tier">AURA</span><strong>An Ember</strong><p>One of the ten. The rest are earned with time.</p></div>{/if}
    </div>
    <button class="done" onclick={onclose}>Done</button>
  {/if}
</div>
<style>
  .open { position: fixed; inset: 0; z-index: 62; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; background: rgba(8,7,10,.985); outline: none; }
  .pack { position: relative; width: 150px; height: 210px; border-radius: 6px; border: 1px solid rgba(236,230,218,.25); background: linear-gradient(160deg, #1a1714, #0c0b0a); display: flex; align-items: center; justify-content: center; transition: transform 400ms var(--ease-attack), box-shadow 300ms; }
  .pack span { font: 600 18px var(--display); color: var(--text-secondary); }
  .pack.lift { transform: translateY(-12px) scale(1.04); box-shadow: 0 0 40px -6px var(--tc); }
  .seam { position: absolute; left: 0; right: 0; top: 50%; height: 2px; background: var(--tc); box-shadow: 0 0 14px var(--tc); transition: background 200ms, box-shadow 200ms; }
  .shake { animation: shake 120ms infinite; }
  @keyframes shake { 0% { transform: translate(-1px, -12px) scale(1.04); } 50% { transform: translate(1.5px, -13px) scale(1.04) rotate(.4deg); } 100% { transform: translate(-1px, -12px) scale(1.04); } }
  .hush { box-shadow: none; filter: brightness(.25); } .hush .seam { background: #ffe1a6; box-shadow: 0 0 6px #ffe1a6; }
  .flick { position: absolute; top: -44px; margin: 0; font: 600 16px var(--display); letter-spacing: .1em; text-transform: uppercase; color: var(--tc); }
  .bloom { position: fixed; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 45%, var(--bc), transparent 60%); animation: bloom 350ms ease-out forwards; }
  @keyframes bloom { from { opacity: .85; } to { opacity: 0; } }
  .skip { position: fixed; bottom: 28px; margin: 0; font-size: 12px; color: var(--text-muted); }
  .got { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; max-width: 760px; max-height: 72vh; overflow-y: auto; padding: 0 16px; }
  .card { width: 200px; display: flex; flex-direction: column; gap: 6px; padding: 14px; border: 1px solid var(--tc); border-radius: 4px; background: rgba(20,18,16,.9); box-shadow: 0 0 30px -12px var(--tc); animation: in 420ms var(--ease-attack) both; }
  @keyframes in { from { opacity: 0; transform: translateY(12px) scale(.97); } }
  .tier { font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: var(--tc); }
  .card strong { font: 600 20px var(--display); } .card p { margin: 0; font-size: 13px; color: var(--text-muted); flex: 1; } .card small { color: var(--text-secondary); }
  .compact .card { width: calc(50% - 5px); max-width: 220px; padding: 10px 12px; gap: 4px; } .compact .card p { display: none; } .compact .card strong { font-size: 17px; } .compact .card button { min-height: 30px; }
  .card button { align-self: flex-start; min-height: 34px; padding: 0 12px; border-radius: 4px; border: 1px solid var(--tc); background: none; color: var(--text); cursor: pointer; }
  .ember { background: linear-gradient(135deg, rgba(255,90,90,.12), rgba(90,180,255,.12)); }
  .done { min-height: 44px; padding: 0 28px; border-radius: 4px; border: 1px solid var(--line-strong); background: none; color: var(--text); cursor: pointer; font: inherit; }
</style>
