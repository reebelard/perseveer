<script lang="ts">
  /**
   * The motivation wall: your pictures drift in layered depth in a dark room. A slow light gives one
   * picture its moment at a time (pinned ones more often). Hover lifts a picture; a tap brings it forward.
   * Arrange switches to a plain grid to reorder, pin and remove. Pictures never leave this device.
   */
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import { wall, type Pic } from '../wall/wall.svelte';
  import { db } from '../db';
  import { attack, release, dur, reduced } from '../motion';
  import Admire from './Admire.svelte';
  import WallMode from './WallMode.svelte';
  /** the Wall opens as the film (wall mode); Edit drops into the room to add, arrange, pin and caption */
  let mode = $state(false), capText = $state(''), entered = $state(false);

  let { onclose, onnotes }: { onclose: () => void; onnotes?: () => void } = $props();
  let arrange = $state(false), lit = $state<number | null>(null), focus = $state<Pic | null>(null), full = $state<string | null>(null);
  let confirmRm = $state(false), dragging = $state<number | null>(null), admire = $state<number | null>(null);
  /* swipe through pictures in the close-up */
  let sx = 0, sy = 0;
  const sdown = (e: PointerEvent) => { sx = e.clientX; sy = e.clientY; };
  const sup = (e: PointerEvent) => { const dx = e.clientX - sx; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - sy)) step2(dx < 0 ? 1 : -1); };
  let room: HTMLDivElement, figure = $state<HTMLImageElement | null>(null);
  const rm = reduced();

  const hash = (n: number, s = 0) => { let h = (n * 2654435761 + s * 40503) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h % 10000) / 10000; };
  /* up to 36 on the wall at once, pinned first; positions are stable per picture */
  const shown = $derived([...wall.pics].sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order).slice(0, 36));
  const layout = $derived.by(() => {
    const n = shown.length, cols = Math.max(2, Math.ceil(Math.sqrt(n * 1.7))), rows = Math.max(1, Math.ceil(n / cols));
    return shown.map((p, i) => {
      const c = i % cols, r = Math.floor(i / cols), layer = Math.floor(hash(p.id) * 3);
      const x = ((c + 0.5) / cols) * 100 + (hash(p.id, 1) - 0.5) * (60 / cols);
      const y = ((r + 0.5) / rows) * 100 + (hash(p.id, 2) - 0.5) * (40 / rows);
      const w = (layer === 2 ? 19 : layer === 1 ? 15 : 12) * (p.w >= p.h ? 1.15 : 0.85) * (n < 6 ? 1.5 : 1);
      return { p, x, y, z: [-520, -260, 0][layer], w, rot: (hash(p.id, 3) - 0.5) * 5, delay: i * 60 };
    });
  });

  /* each picture gets its moment, one at a time */
  let bag: number[] = [];
  function nextLit() {
    if (!shown.length) { lit = null; return; }
    if (!bag.length) bag = shown.flatMap((p) => (p.pinned ? [p.id, p.id, p.id] : [p.id])).sort(() => Math.random() - 0.5);
    let id = bag.shift()!; if (id === lit && bag.length) id = bag.shift()!; lit = id;
  }

  /* pointer parallax, eased; only runs while the pointer moves */
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
  function move(e: PointerEvent) {
    if (rm || e.pointerType !== 'mouse') return;
    tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2;
    if (!raf) raf = requestAnimationFrame(step);
  }
  function step() {
    cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
    room.style.setProperty('--ry', (cx * 4).toFixed(3) + 'deg'); room.style.setProperty('--rx', (-cy * 3).toFixed(3) + 'deg');
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(step) : 0;
  }

  /* bring one forward: it flies from its place on the wall to the centre */
  let from: DOMRect | null = null;
  async function open(p: Pic, el: HTMLElement) {
    from = el.getBoundingClientRect(); confirmRm = false; focus = p; full = null; void loadCap(p.id);
    full = await wall.full(p.id);
  }
  $effect(() => {
    if (!figure || !from || rm) return;
    const to = figure.getBoundingClientRect(); if (!to.width) return;
    const sx = from.width / to.width, dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
    figure.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${sx})`, opacity: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.45,0,.15,1)' });
    from = null;
  });
  async function loadCap(id: number) { capText = (await db.pictures.get(id))?.caption ?? ''; }
  function saveCap() { if (focus) void wall.caption(focus.id, capText); }
  function close() { saveCap(); if (full) URL.revokeObjectURL(full); full = null; focus = null; }
  function step2(d: number) { if (!focus) return; saveCap(); const i = shown.findIndex((p) => p.id === focus!.id); const n = shown[(i + d + shown.length) % shown.length]; if (full) URL.revokeObjectURL(full); focus = n; full = null; void loadCap(n.id); wall.full(n.id).then((u) => (full = u)); }

  onMount(() => {
    wall.load().then(() => { nextLit(); if (!entered) { entered = true; if (wall.pics.length) mode = true; } });
    const t = setInterval(nextLit, rm ? 12000 : 7000);
    const key = (e: KeyboardEvent) => {
      if (admire != null || mode) return;
      if (e.key === 'Escape') { if (focus) close(); else onclose(); }
      if (focus && e.key === 'ArrowRight') step2(1); if (focus && e.key === 'ArrowLeft') step2(-1);
    };
    addEventListener('keydown', key);
    return () => { clearInterval(t); removeEventListener('keydown', key); cancelAnimationFrame(raf); if (full) URL.revokeObjectURL(full); };
  });
  function drop(e: DragEvent) { e.preventDefault(); const f = e.dataTransfer?.files; if (f?.length) wall.add([...f]); }
  function reorderTo(id: number) {
    if (dragging == null || dragging === id) return;
    const ids = wall.pics.map((p) => p.id).filter((x) => x !== dragging); ids.splice(ids.indexOf(id), 0, dragging); void wall.reorder(ids); dragging = null;
  }
</script>

<div class="wallroom" role="dialog" tabindex="-1" aria-modal="true" aria-label="Motivation wall" in:fade={{ duration: dur(700), easing: release }} out:fade={{ duration: dur(450), easing: release }}
  onpointermove={move} ondragover={(e) => e.preventDefault()} ondrop={drop} bind:this={room} style:visibility={entered && !mode ? 'visible' : 'hidden'}>
  <header>
    <div><div class="label">Wall</div><h2 class="title">{wall.pics.length ? 'What keeps you going.' : 'Your wall is empty.'}</h2></div>
    <div class="actions">
      <label class="btn add">Add pictures<input type="file" accept="image/*" multiple onchange={(e) => { const f = (e.target as HTMLInputElement).files; if (f) wall.add([...f]); }} /></label>
      {#if wall.pics.length}<button class="btn film" onclick={() => { arrange = false; mode = true; }}>Wall mode</button>{/if}
      {#if wall.pics.length}<button class="btn" aria-pressed={arrange} onclick={() => (arrange = !arrange)}>{arrange ? 'Done' : 'Arrange'}</button>{/if}
      {#if onnotes}<button class="btn" onclick={onnotes}>Cookie Jar · Mirror</button>{/if}
      <button class="btn" onclick={onclose}>Close</button>
    </div>
  </header>
  {#if wall.importing}<p class="importing" transition:fade={{ duration: dur(200) }}>Adding {wall.importing}…</p>{/if}

  {#if !wall.pics.length}
    <div class="empty" in:fly={{ y: 10, duration: dur(700), easing: attack }}>
      <p>Add the pictures that keep you going: where you started, where you're headed, the people you do it for.</p>
      <p class="small">Drop them anywhere here, or use Add pictures. They stay on this device.</p>
    </div>
  {:else if arrange}
    <div class="grid" role="list" aria-label="Arrange pictures, drag to reorder" in:fade={{ duration: dur(300) }}>
      {#each wall.pics as p (p.id)}
        <div class="tile" role="listitem" animate:flip={{ duration: dur(320), easing: attack }} draggable="true" ondragstart={() => (dragging = p.id)} ondragover={(e) => e.preventDefault()} ondrop={(e) => { e.preventDefault(); e.stopPropagation(); reorderTo(p.id); }}>
          <img src={p.thumb} alt="" decoding="async" loading="lazy" />
          <div class="tilebar">
            <button aria-pressed={p.pinned} aria-label={p.pinned ? 'Unpin' : 'Pin as favourite'} class:on={p.pinned} onclick={() => wall.pin(p.id, !p.pinned)}>★</button>
            <button aria-label="Remove picture" onclick={() => wall.remove(p.id)}>×</button>
          </div>
        </div>
      {/each}
    </div>
  {:else}
    <div class="field" class:still={rm}>
      {#each layout as c (c.p.id)}
        <button class="card" class:lit={lit === c.p.id} class:pinned={c.p.pinned}
          style:left={c.x + '%'} style:top={c.y + '%'} style:width={c.w + 'vmin'} style:--z={c.z + 'px'} style:--rot={c.rot + 'deg'} style:animation-delay={dur(c.delay) + 'ms'}
          aria-label="Bring this picture forward" onclick={(e) => open(c.p, e.currentTarget)}>
          <img src={c.p.thumb} alt="" decoding="async" style:aspect-ratio={c.p.w + ' / ' + c.p.h} />
        </button>
      {/each}
    </div>
  {/if}

  {#if focus}
    <div class="focus" role="dialog" aria-label="Picture" transition:fade={{ duration: dur(320), easing: release }}>
      <button class="scrim" aria-label="Back to the wall" onclick={close}></button>
      <img bind:this={figure} src={full ?? focus.thumb} alt="" class="big" style:aspect-ratio={focus.w + ' / ' + focus.h} onpointerdown={sdown} onpointerup={sup} draggable="false" />
      <input class="capin" maxlength="120" placeholder="Why this one? (shows in Wall mode)" aria-label="Caption" bind:value={capText} onchange={saveCap} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); }} in:fly={{ y: 8, duration: dur(400), delay: dur(160), easing: attack }} />
      <div class="bar" in:fly={{ y: 8, duration: dur(400), delay: dur(200), easing: attack }}>
        <button onclick={() => step2(-1)} aria-label="Previous picture">‹</button>
        <button aria-pressed={focus.pinned} class:on={focus.pinned} onclick={() => { wall.pin(focus!.id, !focus!.pinned); focus = { ...focus!, pinned: !focus!.pinned }; }}>{focus.pinned ? '★ Pinned' : '☆ Pin'}</button>
        {#if confirmRm}<button class="warn" onclick={() => { wall.remove(focus!.id); close(); }}>Remove it</button>{:else}<button onclick={() => (confirmRm = true)}>Remove</button>{/if}
        <button onclick={() => { const i = shown.findIndex((p) => p.id === focus!.id); close(); admire = Math.max(0, i); }}>Film from here</button>
        <button onclick={close}>Close</button>
        <button onclick={() => step2(1)} aria-label="Next picture">›</button>
      </div>
    </div>
  {/if}
</div>
{#if admire != null}<Admire pics={shown} start={admire} onclose={() => (admire = null)} />{/if}
{#if mode}<WallMode onclose={onclose} onedit={() => { mode = false; arrange = true; }} />{/if}

<style>
  .wallroom { position: fixed; inset: 0; z-index: 30; background: radial-gradient(120% 90% at 50% 40%, #16130f, #050504); overflow: hidden; --rx: 0deg; --ry: 0deg; perspective: 1400px; }
  header { position: absolute; left: max(4vw, 20px); right: max(4vw, 20px); top: max(3vh, 16px); display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; z-index: 3; flex-wrap: wrap; }
  .title { margin: 2px 0 0; }
  .actions { display: flex; gap: 6px; flex-wrap: wrap; }
  .btn { position: relative; display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--space-4); border-radius: var(--radius-full); border: 1px solid var(--hair); background: rgba(13,12,11,.5); color: var(--text-secondary); font: 500 var(--t-14) var(--body); cursor: pointer; }
  .btn.add { border-color: var(--sky); color: var(--text-bright); }
  .btn.film { color: var(--text); }
  .btn input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .btn:focus-within { outline: 2px solid var(--text); outline-offset: 3px; }
  .importing { position: absolute; right: max(4vw, 20px); top: calc(max(3vh, 16px) + 54px); margin: 0; font-size: 12px; color: var(--text-muted); z-index: 3; }
  .empty { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(460px, 86vw); text-align: center; color: var(--text-secondary); }
  .empty .small { font-size: 13px; color: var(--text-muted); }

  /* the drifting field: three depths, a slow drift, a little parallax under the pointer */
  /* the field itself takes no clicks: pictures sit behind its plane in depth */
  .field { position: absolute; inset: 14vh 4vw 6vh; pointer-events: none; transform-style: preserve-3d; transform: rotateX(var(--rx)) rotateY(var(--ry)); animation: drift 46s ease-in-out infinite alternate; }
  .field.still { animation: none; }
  @keyframes drift { from { translate: -1.2vw 0.6vh; } to { translate: 1.2vw -0.6vh; } }
  .card { position: absolute; padding: 0; border: 0; background: none; cursor: pointer; pointer-events: auto; transform-style: preserve-3d;
    transform: translate(-50%, -50%) translateZ(var(--z)) rotate(var(--rot)); filter: brightness(.72) saturate(.85);
    transition: filter 1400ms var(--ease-release), transform 900ms var(--ease-camera), box-shadow 1400ms var(--ease-release);
    animation: arrive 1100ms var(--ease-attack) backwards; border-radius: 3px; box-shadow: 0 18px 40px -18px rgba(0,0,0,.9); }
  @keyframes arrive { from { opacity: 0; transform: translate(-50%, -46%) translateZ(calc(var(--z) - 160px)) rotate(var(--rot)); } }
  .card img { display: block; width: 100%; height: auto; border-radius: 3px; }
  .card.pinned::after { content: '★'; position: absolute; right: 6px; top: 4px; font-size: 11px; color: var(--won-text); text-shadow: 0 1px 4px #000; }
  .card.lit { filter: brightness(1.08) saturate(1); transform: translate(-50%, -50%) translateZ(calc(var(--z) + 70px)) rotate(0deg);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--id) 40%, transparent), 0 30px 70px -20px color-mix(in srgb, var(--id) 45%, transparent); z-index: 2; }
  @media (hover: hover) {
    .card:hover { filter: brightness(1.02); transform: translate(-50%, -50%) translateZ(calc(var(--z) + 110px)) rotate(0deg); transition-duration: 360ms, 420ms, 420ms; z-index: 3; }
    .btn { transition: border-color var(--hover-t) var(--ease-attack), color var(--hover-t) var(--ease-attack); }
    .btn:hover { border-color: var(--sky); color: var(--text-bright); }
  }
  .card:active { transform: translate(-50%, -50%) translateZ(calc(var(--z) + 40px)) scale(.98); }

  .grid { position: absolute; inset: calc(max(3vh, 16px) + 72px) max(4vw, 20px) 24px; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; align-content: start; }
  .tile { position: relative; border-radius: var(--radius-sm); overflow: hidden; border: 1px solid var(--line); cursor: grab; aspect-ratio: 1; background: #0d0c0b; }
  .tile img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .tilebar { position: absolute; right: 4px; top: 4px; display: flex; gap: 4px; }
  .tilebar button { width: 30px; height: 30px; border-radius: 50%; border: 0; background: rgba(5,5,4,.75); color: var(--text-secondary); cursor: pointer; }
  .tilebar button.on { color: var(--won-text); }

  .focus { position: absolute; inset: 0; z-index: 5; display: grid; place-items: center; }
  .scrim { position: absolute; inset: 0; border: 0; background: rgba(5,5,4,.86); cursor: zoom-out; }
  .big { touch-action: pan-y; user-select: none; position: relative; max-width: 84vw; max-height: 74vh; width: auto; height: auto; border-radius: 4px; box-shadow: 0 40px 120px -30px #000, 0 0 0 1px rgba(243,230,207,.06); }
  .capin { position: absolute; bottom: calc(max(4vh, 18px) + 52px); left: 50%; transform: translateX(-50%); width: min(460px, 86vw); min-height: 40px; padding: 0 12px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.85); color: var(--text-primary); font: inherit; font-size: 14px; text-align: center; }
  .bar { position: absolute; bottom: max(4vh, 18px); left: 50%; transform: translateX(-50%); display: flex; gap: 6px; }
  .bar button { min-height: 40px; min-width: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.8); color: var(--text-secondary); cursor: pointer; font-size: 13px; }
  .bar button.on { color: var(--won-text); }
  .bar .warn { color: var(--won-text); border-color: var(--won-text); }
  @media (hover: hover) { .bar button:hover { border-color: var(--id); color: var(--text); } }
  @media (max-width: 760px) { .field { inset: 18vh 2vw 4vh; } }
</style>
