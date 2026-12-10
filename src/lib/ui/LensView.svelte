<script lang="ts">
  /**
   * Lens: progress photos in the same pose and frame each time. The camera shows your last photo as a ghost to line
   * up with, and a 3-second timer lets you step back. Compare any two with a slider. Kept on this device, off the Wall,
   * behind the same lock.
   */
  import { onMount } from 'svelte';
  import { wall } from '../wall/wall.svelte';
  import { db, type Picture } from '../db';
  import { app } from '../state.svelte';
  import { haptic } from '../platform';
  let { onclose }: { onclose: () => void } = $props();
  type Ph = { id: number; date: string; url: string };
  let photos = $state<Ph[]>([]), mode = $state<'gallery' | 'camera'>('gallery'), err = $state(''), busy = $state(false);
  let video = $state<HTMLVideoElement | null>(null), stream: MediaStream | null = null, timer = $state(true), count = $state(0);
  let a = $state<number | null>(null), b = $state<number | null>(null), split = $state(50), confirmRm = $state(false), side = $state<'a' | 'b'>('a');
  /* tap two photos to compare them: each tap fills the other side */
  function pickPhoto(id: number) { if (side === 'a') a = id; else b = id; side = side === 'a' ? 'b' : 'a'; confirmRm = false; }
  const urls: string[] = [];
  async function load() {
    const all: Picture[] = await wall.lensPhotos();
    photos = all.map((p) => { const url = URL.createObjectURL(p.full); urls.push(url); return { id: p.id!, date: p.lens!, url }; });
    if (photos.length >= 2) { a = photos[0].id; b = photos[photos.length - 1].id; } else { a = photos[0]?.id ?? null; b = null; }
  }
  onMount(() => { void load(); return () => { stop(); urls.forEach((u) => URL.revokeObjectURL(u)); }; });
  const last = $derived(photos.at(-1) ?? null), A = $derived(photos.find((p) => p.id === a) ?? null), Bp = $derived(photos.find((p) => p.id === b) ?? null);
  async function openCamera() {
    err = '';
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1440 }, height: { ideal: 1920 } }, audio: false });
      mode = 'camera'; await Promise.resolve(); if (video) { video.srcObject = stream; await video.play(); }
    } catch { err = 'The camera isn’t available here. Choose a photo instead.'; fileInput?.click(); }
  }
  function stop() { stream?.getTracks().forEach((t) => t.stop()); stream = null; }
  let fileInput = $state<HTMLInputElement | null>(null);
  async function save(blob: Blob) { busy = true; try { await wall.addLens(blob, app.today); haptic(); await load(); } catch (e) { err = (e as Error).message; } busy = false; }
  async function shoot() {
    if (!video) return;
    if (timer) { for (count = 3; count > 0; count--) await new Promise((r) => setTimeout(r, 1000)); }
    const c = document.createElement('canvas'), w = video.videoWidth, h = video.videoHeight; c.width = w; c.height = h;
    const x = c.getContext('2d')!; x.translate(w, 0); x.scale(-1, 1); x.drawImage(video, 0, 0, w, h); // saved as you saw it, so the next ghost lines up
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92)); stop(); mode = 'gallery';
    if (blob) await save(blob);
  }
  async function remove(id: number) { await db.pictures.delete(id); confirmRm = false; await load(); }
  const pretty = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
</script>
<div class="lens" role="dialog" aria-modal="true" aria-label="Lens: progress photos">
  {#if mode === 'camera'}
    <div class="cam">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={video} playsinline muted></video>
      {#if last}<img class="ghost" src={last.url} alt="" />{/if}
      <i class="guide v"></i><i class="guide h"></i>
      {#if count}<p class="count">{count}</p>{/if}
      <div class="bar">
        <button onclick={() => { stop(); mode = 'gallery'; }}>Cancel</button>
        <button class="shutter" onclick={shoot} disabled={!!count} aria-label="Take the photo"></button>
        <button aria-pressed={timer} onclick={() => (timer = !timer)}>{timer ? 'Timer 3 s' : 'No timer'}</button>
      </div>
      <p class="tip">Line up with the ghost of your last photo: same spot, same light.</p>
    </div>
  {:else}
    <header><p class="label">Lens · {photos.length} photo{photos.length === 1 ? '' : 's'}</p><button class="x" onclick={onclose} aria-label="Close">×</button></header>
    {#if A && Bp}
      <div class="compare" style:--split={split + '%'}>
        <img src={A.url} alt={'Lens ' + A.date} /><img class="top" src={Bp.url} alt={'Lens ' + Bp.date} />
        <input type="range" min="0" max="100" bind:value={split} aria-label="Compare the two photos" />
        <span class="tag l">{pretty(A.date)}</span><span class="tag r">{pretty(Bp.date)}</span>
      </div>
      <p class="hint">Tap two photos below to compare them. Drag across to see the change.</p>
    {:else if A}
      <img class="one" src={A.url} alt={'Lens ' + A.date} />
    {:else}<p class="hint">Your first photo starts the record. Same pose, same place, every week or two.</p>{/if}
    <div class="strip">
      {#each photos as p (p.id)}
        <button class:sel={p.id === a || p.id === b} onclick={() => pickPhoto(p.id)}><img src={p.url} alt="" /><small>{pretty(p.date)}</small></button>
      {/each}
    </div>
    <div class="row">
      <button class="go" onclick={openCamera} disabled={busy}>{busy ? 'Saving…' : 'Take a photo'}</button>
      <label class="btn">Choose a photo<input bind:this={fileInput} type="file" accept="image/*" capture="user" onchange={async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) await save(f); }} /></label>
      {#if A}{#if confirmRm}<button class="warn" onclick={() => remove(A.id)}>Delete {pretty(A.date)}</button>{:else}<button onclick={() => (confirmRm = true)}>Delete…</button>{/if}{/if}
    </div>
    {#if err}<p class="hint" aria-live="polite">{err}</p>{/if}
  {/if}
</div>
<style>
  .lens { position: fixed; inset: 0; z-index: 58; background: #08070a; display: flex; flex-direction: column; gap: var(--space-3); padding: max(16px, env(safe-area-inset-top)) 16px 16px; overflow: auto; animation: arrive 300ms var(--ease-attack) both; }
  @keyframes arrive { from { opacity: 0; } }
  header { display: flex; justify-content: space-between; align-items: center; }
  .x { width: 40px; height: 40px; border: 1px solid var(--line); border-radius: var(--radius-sm); background: none; color: var(--text); font-size: 20px; cursor: pointer; }
  .compare { position: relative; width: min(100%, 520px); align-self: center; aspect-ratio: 3 / 4; overflow: hidden; border-radius: var(--radius-sm); }
  .compare img, .one { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .one { position: static; width: min(100%, 520px); align-self: center; aspect-ratio: 3 / 4; border-radius: var(--radius-sm); }
  .compare .top { clip-path: inset(0 0 0 var(--split)); }
  .compare::after { content: ''; position: absolute; top: 0; bottom: 0; left: var(--split); width: 2px; background: var(--text-bright, #fff); pointer-events: none; }
  .compare input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: ew-resize; margin: 0; }
  .tag { position: absolute; bottom: 8px; padding: 2px 8px; border-radius: var(--radius-sm); background: rgba(0,0,0,.6); font-size: 12px; pointer-events: none; } .tag.l { left: 8px; } .tag.r { right: 8px; }
  .strip { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
  .strip button { flex: none; width: 72px; padding: 0; border: 1px solid var(--line); border-radius: var(--radius-sm); background: none; color: var(--text-muted); cursor: pointer; overflow: hidden; }
  .strip button.sel { border-color: var(--id); } .strip img { display: block; width: 100%; aspect-ratio: 3 / 4; object-fit: cover; } .strip small { font-size: 10px; }
  .row { display: flex; gap: 6px; flex-wrap: wrap; }
  .row button, .btn { min-height: 44px; padding: 0 16px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text); cursor: pointer; display: inline-flex; align-items: center; font: inherit; font-size: 14px; }
  .row .go { border-color: var(--id); } .row .warn { border-color: #b4553f; }
  .btn input { display: none; }
  .hint { margin: 0; color: var(--text-muted); font-size: 13px; }
  .cam { position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  video, .ghost { width: min(100%, 560px); aspect-ratio: 3 / 4; object-fit: cover; border-radius: var(--radius-sm); }
  video { transform: scaleX(-1); background: #000; }
  .ghost { position: absolute; opacity: .35; pointer-events: none; }
  .guide { position: absolute; background: rgba(236,230,218,.25); pointer-events: none; } .guide.v { width: 1px; height: 70%; } .guide.h { height: 1px; width: min(60%, 340px); top: 38%; }
  .count { position: absolute; font: 700 120px/1 var(--display); color: #fff; text-shadow: 0 2px 20px #000; margin: 0; }
  .bar { display: flex; align-items: center; gap: 20px; margin-top: 12px; }
  .bar button { min-height: 40px; padding: 0 12px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text); cursor: pointer; }
  .bar .shutter { width: 68px; height: 68px; border-radius: 50%; border: 3px solid #ece6da; background: rgba(236,230,218,.15); padding: 0; }
  .bar .shutter:active { transform: scale(.94); }
  .tip { color: var(--text-muted); font-size: 12px; margin: 8px 0 0; }
</style>
