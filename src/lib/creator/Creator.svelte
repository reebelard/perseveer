<script lang="ts">
  /**
   * The creator: your character on its spot in your world, in your world's light, the camera on whatever you're
   * editing. Presets first, sliders after (ranges clamped so nothing looks broken); every change shows live and
   * eases in. Save keeps the look; Looks is the Mirror (switch between saved looks any time; nothing is locked in).
   * Drag on the scene to turn the character.
   */
  import { fly, fade, slide } from 'svelte/transition';
  import { attack, release, dur } from '../motion';
  import { app } from '../state.svelte';
  import { GROUPS, PRESETS, DEFAULT_LOOK, randomFace, newId, type Look, type SliderDef } from './look';
  import { SKIN_BASES, toneColor } from './skin';
  import { HAIR_STYLES, OUTFITS } from './me';
  import type { World } from '../world/world';
  import PhotoFace from './photo/PhotoFace.svelte';

  let { world, onclose }: { world: World; onclose: () => void } = $props();

  const start = (): Look => {
    if (app.look) return structuredClone($state.snapshot(app.look));
    const p = PRESETS.find((x) => x.id === app.identity && !x.preset) ?? DEFAULT_LOOK;
    return { ...structuredClone(p), id: newId(), name: 'My look' };
  };
  let look = $state<Look>(start());
  const original = $state.snapshot(app.look);
  type Tab = 'start' | 'body' | 'face' | 'skin' | 'hair' | 'eyes' | 'outfit' | 'looks';
  const TABS: [Tab, string][] = [['start', 'Start'], ['body', 'Body'], ['face', 'Face'], ['skin', 'Skin'], ['hair', 'Hair'], ['eyes', 'Eyes'], ['outfit', 'Outfit'], ['looks', 'Looks']];
  let tab = $state<Tab>('start'), open = $state('head'), studio = $state(false), spin = $state(0), saved = $state(false), photos = $state(false);
  const focus = $derived<'body' | 'face'>(photos || tab === 'face' || tab === 'skin' || tab === 'hair' || tab === 'eyes' ? 'face' : 'body');
  $effect(() => { world.creator(true, focus, spin); });
  $effect(() => { world.studio(studio); });
  $effect(() => { void world.setLook($state.snapshot(look) as Look); });
  $effect(() => () => { world.creator(false); world.studio(false); });

  // the slider's value as stored: macros are 0..1, face and body sliders -1..1 (0 = the base)
  const val = (d: SliderDef) => (d.macro ? look.shape.macro[d.macro] : look.shape.s[d.id] ?? 0);
  function set(d: SliderDef, v: number) {
    saved = false; look.preset = undefined;
    if (d.macro) look.shape.macro[d.macro] = v; else if (Math.abs(v) < 0.005) delete look.shape.s[d.id]; else look.shape.s[d.id] = v;
  }
  function usePreset(p: Look) { saved = false; look = { ...structuredClone($state.snapshot(p) as Look), id: look.id, name: look.name }; }
  function fromPhotos(l: Look | null) { if (l) { look = { ...structuredClone(l), id: look.id, name: look.name }; saved = false; } }
  function noPhotoFace() { delete look.face; saved = false; }
  function random() { saved = false; look = randomFace($state.snapshot(look) as Look); }
  async function save() { await app.setLook($state.snapshot(look) as Look); saved = true; }
  async function saveNew() { look = { ...($state.snapshot(look) as Look), id: newId(), name: nextName() }; await save(); }
  const nextName = () => { let n = app.looks.length + 1; while (app.looks.some((l) => l.name === `Look ${n}`)) n++; return `Look ${n}`; };
  function wearSaved(l: Look) { look = structuredClone($state.snapshot(l) as Look); void app.setLook(look, false); saved = true; }
  function cancel() { if (original) void world.setLook(original as Look); else void world.setLook(null); onclose(); }
  async function done() { await save(); onclose(); }

  // turning the character: drag anywhere on the scene (not on the panel)
  let dragX: number | null = null, spin0 = 0;
  function down(e: PointerEvent) { if ((e.target as HTMLElement).closest('.panel, .bar')) return; dragX = e.clientX; spin0 = spin; }
  function move(e: PointerEvent) { if (dragX != null) spin = spin0 + (e.clientX - dragX) * 0.008; }
  function up() { dragX = null; }

  const HAIR_COLOURS = ['#0e0b0a', '#241a14', '#3b2a1e', '#5a3d26', '#7a5434', '#a07a52', '#c9a46a', '#8a3a22', '#6e6a66', '#d8d2c8'];
  const IRISES: [string, string][] = [['brown', '#5a3a22'], ['brownlight', '#8a6234'], ['green', '#4e6b3a'], ['bluegreen', '#3f6a6a'], ['blue', '#3d5e8a'], ['lightblue', '#6f93b8'], ['deepblue', '#253c66'], ['grey', '#6f7478'], ['ice', '#a9c2cf']];
  const tone = (t: number, u: number) => '#' + toneColor(t, u).convertLinearToSRGB().getHexString();
  const toneTrack = $derived(`linear-gradient(90deg, ${[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => tone(t, look.skin.under)).join(', ')})`);
  const NAMES: Record<string, string> = { fine: 'Fine', even: 'Even', deep: 'Deep', freckled: 'Freckled', weathered: 'Weathered', rugged: 'Rugged' };
</script>

<svelte:window onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} />

<div class="creator" in:fade={{ duration: dur(300), easing: attack }} out:fade={{ duration: dur(260), easing: release }}>
  <header class="bar">
    <input class="name" aria-label="Look name" bind:value={look.name} maxlength="32" oninput={() => (saved = false)} />
    <div class="acts">
      <button class="ghost" aria-pressed={studio} onclick={() => (studio = !studio)} title="A plain light over your world's own">Studio light</button>
      <button class="ghost" onclick={cancel}>Cancel</button>
      <button class="go" onclick={done}>{saved ? 'Done' : 'Save'}</button>
    </div>
  </header>

  <section class="panel" aria-label="Edit your look" in:fly={{ x: 24, duration: dur(420), easing: attack }}>
    <nav class="tabs" aria-label="What to edit">
      {#each TABS as [t, label]}<button class:on={!photos && tab === t} aria-pressed={!photos && tab === t} onclick={() => { photos = false; tab = t; }}>{label}</button>{/each}
    </nav>
    <div class="body">
      {#if photos}
        <PhotoFace look={$state.snapshot(look) as Look} onresult={fromPhotos} onclose={() => (photos = false)} />
      {:else if tab === 'start'}
        <p class="hint">Start from one of these, then change anything.</p>
        <div class="grid">
          {#each PRESETS as p (p.id)}
            <button class="card" onclick={() => usePreset(p)}>{p.name}{#if p.preset}<small>kept exactly as it was</small>{/if}</button>
          {/each}
        </div>
        <button class="wide" onclick={random}>A random face</button>
        <button class="wide" onclick={() => (photos = true)}>Your face from photos</button>
      {:else if tab === 'body'}
        {#each GROUPS.filter((g) => g.id === 'body') as g}
          {#each g.sliders as d (d.id)}
            <label class="sl"><span>{d.label}</span><input type="range" min={d.min} max={d.max} step="0.01" value={val(d)} oninput={(e) => set(d, +e.currentTarget.value)} /></label>
          {/each}
        {/each}
      {:else if tab === 'face'}
        <div class="two"><button onclick={random}>A random face</button><button onclick={() => (photos = true)}>From your photos</button></div>
        {#each GROUPS.filter((g) => g.focus === 'face') as g (g.id)}
          <div class="grp">
            <button class="gh" aria-expanded={open === g.id} onclick={() => (open = open === g.id ? '' : g.id)}>{g.label}</button>
            {#if open === g.id}
              <div transition:slide={{ duration: dur(220), easing: attack }}>
                {#each g.sliders as d (d.id)}
                  <label class="sl"><span>{d.label}</span><input type="range" min={d.min} max={d.max} step="0.01" value={val(d)} oninput={(e) => set(d, +e.currentTarget.value)} ondblclick={() => set(d, 0)} /></label>
                {/each}
              </div>
            {/if}
          </div>
        {/each}
      {:else if tab === 'skin'}
        <p class="lbl">Skin</p>
        <div class="chips">{#each SKIN_BASES as b}<button class:on={look.skin.base === b} onclick={() => { look.skin.base = b; saved = false; }}>{NAMES[b]}</button>{/each}</div>
        <label class="sl"><span>Tone</span><input type="range" min="0" max="1" step="0.005" bind:value={look.skin.tone} oninput={() => (saved = false)} style:--track={toneTrack} class="tone" /></label>
        <label class="sl"><span>Cool to warm</span><input type="range" min="-1" max="1" step="0.01" bind:value={look.skin.under} oninput={() => (saved = false)} /></label>
        {#if look.face}<div class="painted"><span>Painted from your photos</span><button onclick={noPhotoFace}>Remove</button></div>{/if}
        <label class="sl"><span>Stubble</span><input type="range" min="0" max="1" step="0.01" bind:value={look.stubble} oninput={() => (saved = false)} /></label>
      {:else if tab === 'hair'}
        <p class="lbl">Style</p>
        <div class="chips">{#each Object.entries(HAIR_STYLES) as [id, name]}<button class:on={look.hair.style === id} onclick={() => { look.hair.style = id; saved = false; }}>{name}</button>{/each}</div>
        <p class="hint">More styles come with the wardrobe.</p>
        <p class="lbl">Colour</p>
        <div class="sw">
          {#each HAIR_COLOURS as c}<button aria-label={c} class:on={look.hair.colour === c} style:background={c} onclick={() => { look.hair.colour = c; saved = false; }}></button>{/each}
          <label class="own" title="Any colour"><input type="color" bind:value={look.hair.colour} oninput={() => (saved = false)} /></label>
        </div>
      {:else if tab === 'eyes'}
        <p class="lbl">Iris</p>
        <div class="sw">{#each IRISES as [id, c]}<button aria-label={id} class:on={look.iris === id} style:background={c} onclick={() => { look.iris = id; saved = false; }}></button>{/each}</div>
        <p class="hint">Eye shape is under Face, Eyes.</p>
      {:else if tab === 'outfit'}
        <div class="chips">{#each Object.entries(OUTFITS) as [id, o]}<button class:on={look.outfit === id} onclick={() => { look.outfit = id; saved = false; }}>{o.name}</button>{/each}</div>
        <p class="hint">Eleven more outfits, with capes and scarves, come with the wardrobe.</p>
      {:else if tab === 'looks'}
        {#if app.looks.length}
          <ul class="looks">
            {#each app.looks as l (l.id)}
              <li class:cur={l.id === look.id}>
                <span>{l.name}</span>
                {#if l.id === look.id}<em>Wearing</em>{:else}<button onclick={() => wearSaved(l)}>Wear</button>{/if}
                <button class="x" aria-label="Delete {l.name}" onclick={() => app.deleteLook(l.id)}>Delete</button>
              </li>
            {/each}
          </ul>
        {:else}<p class="hint">Saved looks show here. Switch between them any time.</p>{/if}
        <button class="wide" onclick={saveNew}>Save as a new look</button>
      {/if}
    </div>
  </section>
</div>

<style>
  .creator { position: fixed; inset: 0; z-index: 30; pointer-events: none; }
  .creator > * { pointer-events: auto; }
  .bar { position: absolute; top: calc(env(safe-area-inset-top, 0px) + 14px); left: 16px; right: 16px; display: flex; align-items: center; gap: 12px; }
  .name { flex: 1; min-width: 0; max-width: 280px; min-height: 40px; padding: 0 12px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.6); color: var(--text); font: 500 15px var(--body); }
  .acts { margin-left: auto; display: flex; gap: 6px; }
  button { min-height: 40px; padding: 0 14px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.6); color: var(--text-secondary); font-size: 13px; cursor: pointer; }
  button.ghost[aria-pressed='true'] { border-color: var(--id); color: var(--text); }
  button.go { background: var(--id); border-color: var(--id); color: var(--on-light); font-weight: 600; }
  .panel { position: absolute; right: 16px; top: calc(env(safe-area-inset-top, 0px) + 66px); bottom: 16px; width: 360px; display: flex; flex-direction: column;
    border-radius: var(--radius-md); border: 1px solid var(--line); background: rgba(13,12,11,.86); backdrop-filter: blur(6px); overflow: hidden; }
  .tabs { display: flex; flex-wrap: wrap; gap: 4px; padding: 10px; border-bottom: 1px solid var(--line); }
  .tabs button { min-height: 32px; padding: 0 10px; font-size: 13px; background: none; border-color: transparent; }
  .tabs button.on { border-color: var(--line-strong); color: var(--text); background: rgba(255,255,255,.04); }
  .body { flex: 1; overflow-y: auto; padding: 12px 14px 20px; display: flex; flex-direction: column; gap: 10px; }
  .hint { margin: 0; font-size: 12px; color: var(--text-muted); }
  .lbl { margin: 4px 0 0; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--text-muted); }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .card { min-height: 52px; text-align: left; display: flex; flex-direction: column; justify-content: center; gap: 2px; color: var(--text); }
  .card small { font-size: 11px; color: var(--text-muted); }
  .wide { width: 100%; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .painted { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); }
  .painted span { flex: 1; }
  .sl { display: grid; grid-template-columns: 116px 1fr; align-items: center; gap: 10px; font-size: 13px; color: var(--text-secondary); min-height: 34px; }
  input[type='range'] { width: 100%; accent-color: var(--id); }
  input.tone { -webkit-appearance: none; appearance: none; height: 10px; border-radius: 5px; background: var(--track); }
  input.tone::-webkit-slider-thumb { -webkit-appearance: none; width: 18px; height: 18px; border-radius: 50%; background: var(--text); border: 2px solid rgba(0,0,0,.5); }
  .grp { border-top: 1px solid var(--line); padding-top: 6px; }
  .gh { width: 100%; text-align: left; background: none; border: none; padding: 0; min-height: 34px; color: var(--text); font-size: 14px; }
  .gh::after { content: '+'; float: right; color: var(--text-muted); }
  .gh[aria-expanded='true']::after { content: '\2013'; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chips button.on { border-color: var(--id); color: var(--text); }
  .sw { display: flex; flex-wrap: wrap; gap: 8px; }
  .sw button { width: 34px; min-height: 34px; height: 34px; padding: 0; border-radius: 50%; border: 2px solid rgba(255,255,255,.1); }
  .sw button.on { border-color: var(--text); }
  .own { position: relative; width: 34px; height: 34px; border-radius: 50%; border: 1px dashed var(--line-strong); overflow: hidden; }
  .own input { position: absolute; inset: -6px; width: 46px; height: 46px; opacity: 0; cursor: pointer; }
  .looks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .looks li { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 4px 0 12px; border: 1px solid var(--line); border-radius: var(--radius-sm); color: var(--text); font-size: 14px; }
  .looks li.cur { border-color: var(--line-strong); }
  .looks li span { flex: 1; }
  .looks em { font-style: normal; font-size: 12px; color: var(--won-text); padding-right: 8px; }
  .looks .x { color: var(--text-muted); border-color: transparent; }
  @media (max-width: 760px) {
    .panel { left: 0; right: 0; bottom: 0; top: auto; width: auto; height: 46dvh; border-radius: 16px 16px 0 0; }
    .tabs { flex-wrap: nowrap; overflow-x: auto; }
    .name { max-width: none; }
    .acts .ghost:first-child { display: none; }
  }
  @media (hover: hover) { button:hover { border-color: var(--line-strong); color: var(--text); } }
  button:active { transform: scale(.97); }
</style>
