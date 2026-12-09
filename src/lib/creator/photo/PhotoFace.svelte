<script lang="ts">
  /**
   * Your face from photos: what happens to them first, then up to three photos (straight on, turned each way), then
   * your face on your character. The photos are read and used here and thrown away; only the finished face is kept.
   */
  import { untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import { attack, release, dur } from '../../motion';
  import type { Look } from '../look';
  import type { Photo } from './bake';
  import { photoCanvas, readFace, warmReader, forget } from './reader';

  let { look, onresult, onclose }: { look: Look; onresult: (l: Look | null) => void; onclose: () => void } = $props();

  type Step = 'about' | 'photos' | 'working' | 'done';
  let step = $state<Step>('about'), error = $state('');
  const SLOTS = [['front', 'Straight on', 'Needed'], ['left', 'Turned a little left', 'Better fit'], ['right', 'Turned a little right', 'Better fit']] as const;
  type Slot = { state: 'empty' | 'reading' | 'ok' | 'none'; photo: Photo | null; thumb: string };
  let slots = $state<Record<string, Slot>>(Object.fromEntries(SLOTS.map(([id]) => [id, { state: 'empty', photo: null, thumb: '' }])));
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const ready = $derived(slots.front.state === 'ok');
  // the look before any photos, for Undo and Try again
  const before = untrack(() => $state.snapshot(look) as Look);

  function begin() { warmReader(); step = 'photos'; }
  async function pick(id: string, e: Event) {
    const input = e.currentTarget as HTMLInputElement, file = input.files?.[0]; input.value = '';
    if (!file) return;
    const s = slots[id]; forget(s.photo); s.photo = null; s.state = 'reading'; error = '';
    try {
      const img = await photoCanvas(file);
      const t = document.createElement('canvas'), k = 96 / Math.max(img.width, img.height); t.width = Math.round(img.width * k); t.height = Math.round(img.height * k);
      t.getContext('2d')!.drawImage(img, 0, 0, t.width, t.height); s.thumb = t.toDataURL('image/jpeg', 0.7);
      const p = await readFace(img);
      if (p) { s.photo = p; s.state = 'ok'; } else { forget({ img }); s.state = 'none'; }
    } catch { s.state = 'none'; error = 'That photo couldn’t be read.'; }
  }
  /** let go of every photo (thumbnails too) */
  function drop() { for (const [id] of SLOTS) { forget(slots[id].photo); slots[id] = { state: 'empty', photo: null, thumb: '' }; } }
  async function make() {
    const photos = SLOTS.map(([id]) => slots[id].photo).filter((p): p is Photo => !!p);
    step = 'working'; error = '';
    try {
      const { faceFromPhotos } = await import('./index');
      const r = await faceFromPhotos(before, photos);
      onresult(r.look); step = 'done';
      if (r.quality > 3) error = 'The photos didn’t line up well. Straight on, good light and nothing over the face helps.';
    } catch (e) { console.error(e); error = 'Something went wrong making your face. Your photos are gone; try again.'; step = 'photos'; }
    drop();
  }
  function again() { onresult(before); drop(); step = 'photos'; }
  function undo() { onresult(before); drop(); onclose(); }
  function cancel() { drop(); onclose(); }
  $effect(() => () => drop());
</script>

<div class="pf" in:fade={{ duration: dur(220), easing: attack }} out:fade={{ duration: dur(180), easing: release }}>
  {#if step === 'about'}
    <h3>Your face from photos</h3>
    <p>Up to three photos: straight on, then turned a little each way. Good light, hair off your face, no glasses if you can.</p>
    <p>They're read on this device and thrown away when it's done. Only the finished face is kept with your look, and it syncs encrypted like everything else.</p>
    <div class="row"><button class="ghost" onclick={cancel}>Cancel</button><button class="go" onclick={begin}>Continue</button></div>
  {:else if step === 'photos'}
    {#each SLOTS as [id, label, need]}
      {@const s = slots[id]}
      <div class="slot" class:ok={s.state === 'ok'}>
        <div class="thumb">{#if s.thumb}<img src={s.thumb} alt="" />{/if}</div>
        <div class="what">
          <b>{label}</b>
          <small>{s.state === 'reading' ? 'Reading…' : s.state === 'ok' ? 'Face found' : s.state === 'none' ? 'No face found. Try another.' : need}</small>
        </div>
        <div class="acts">
          {#if touch}<label class="btn">Take<input type="file" accept="image/*" capture="user" onchange={(e) => pick(id, e)} /></label>{/if}
          <label class="btn">{touch ? 'Choose' : s.photo ? 'Change' : 'Choose'}<input type="file" accept="image/*" onchange={(e) => pick(id, e)} /></label>
        </div>
      </div>
    {/each}
    {#if error}<p class="err">{error}</p>{/if}
    <div class="row"><button class="ghost" onclick={cancel}>Cancel</button><button class="go" disabled={!ready} onclick={make}>Make my face</button></div>
  {:else if step === 'working'}
    <p class="busy">Shaping your face<span class="dots"></span></p>
  {:else}
    <p>That's your face on your character. Turn it with a drag; tone and eyes can still be changed.</p>
    {#if error}<p class="err">{error}</p>{/if}
    <div class="row"><button class="ghost" onclick={undo}>Undo</button><button class="ghost" onclick={again}>Try again</button><button class="go" onclick={onclose}>Keep</button></div>
  {/if}
</div>

<style>
  .pf { display: flex; flex-direction: column; gap: 10px; }
  h3 { margin: 0; font: 600 16px var(--body); color: var(--text); }
  p { margin: 0; font-size: 13px; line-height: 1.45; color: var(--text-secondary); }
  .row { display: flex; gap: 6px; justify-content: flex-end; margin-top: 4px; }
  button, .btn { min-height: 40px; padding: 0 14px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.6); color: var(--text-secondary); font-size: 13px; cursor: pointer; display: inline-flex; align-items: center; }
  button.go { background: var(--id); border-color: var(--id); color: var(--on-light); font-weight: 600; }
  button:disabled { opacity: .4; cursor: default; }
  .btn input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  .btn { position: relative; }
  .btn:focus-within { outline: 2px solid var(--id); outline-offset: 2px; }
  .slot { display: grid; grid-template-columns: 52px 1fr auto; gap: 10px; align-items: center; padding: 8px; border: 1px solid var(--line); border-radius: var(--radius-sm); }
  .slot.ok { border-color: var(--line-strong); }
  .thumb { width: 52px; height: 52px; border-radius: 6px; background: rgba(255,255,255,.04); overflow: hidden; }
  .thumb img { width: 100%; height: 100%; object-fit: cover; }
  .what { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .what b { font-weight: 500; font-size: 14px; color: var(--text); }
  .what small { font-size: 12px; color: var(--text-muted); }
  .slot.ok small { color: var(--won-text); }
  .acts { display: flex; gap: 6px; }
  .err { color: var(--text); font-size: 12px; }
  .busy { color: var(--text); }
  .dots::after { content: ''; display: inline-block; width: 1.2em; text-align: left; animation: dots 1.2s steps(4, end) infinite; }
  @keyframes dots { 0% { content: ''; } 25% { content: '.'; } 50% { content: '..'; } 75% { content: '...'; } }
  @media (prefers-reduced-motion: reduce) { .dots::after { animation: none; content: '...'; } }
  @media (hover: hover) { button:not(:disabled):hover, .btn:hover { border-color: var(--line-strong); color: var(--text); } }
</style>
