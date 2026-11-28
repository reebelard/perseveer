<script lang="ts">
  /** The music library: every song added stays here. Play, reorder, remove, pick the opener, choose how it plays. */
  import { fly } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import { library, clock, type PlayMode } from '../audio/library.svelte';
  import { app } from '../state.svelte';
  import { db } from '../db';
  import { attack, dur } from '../motion';
  import type { Mood } from '../db';
  const MOODS: Mood[] = ['aggressive', 'calm', 'warm', 'dark', 'euphoric'];

  let { onclose, onplay }: { onclose: () => void; onplay: () => void } = $props();
  let confirm = $state<number | null>(null), dragging = $state<number | null>(null), over = $state<number | null>(null);
  let size = $state(0);
  $effect(() => { void library.tracks.length; db.songs.toArray().then((all) => (size = all.reduce((a, s) => a + s.blob.size, 0))); });
  const modes: { k: PlayMode; l: string }[] = [{ k: 'one', l: 'Repeat one' }, { k: 'order', l: 'In order' }, { k: 'shuffle', l: 'Shuffle' }];
  const playing = $derived(library.playing);

  async function add(files: FileList | File[] | null | undefined) {
    if (!files?.length) return;
    const first = await library.add([...files]);
    if (first != null && library.current == null) { await library.cue(first); onplay(); }
  }
  async function toggle() { if (playing) await library.pause(); else onplay(); }
  function drop(id: number) {
    if (dragging == null || dragging === id) return;
    const ids = library.tracks.map((t) => t.id).filter((x) => x !== dragging);
    ids.splice(ids.indexOf(id), 0, dragging);
    void library.reorder(ids); dragging = over = null;
  }
  const mb = (b: number) => (b / 1048576).toFixed(b > 104857600 ? 0 : 1);
</script>

<div class="sheet" role="dialog" aria-modal="true" aria-label="Music" in:fly={{ y: 14, duration: dur(420), easing: attack }}>
  <header>
    <div>
      <div class="label">Music</div>
      <h2 class="title">{library.tracks.find((t) => t.id === library.current)?.name ?? 'No song yet'}</h2>
    </div>
    <div class="transport">
      <button aria-label="Previous song" onclick={() => library.prev()} disabled={library.tracks.length < 2}>⏮</button>
      <button class="pp" aria-label={playing ? 'Pause' : 'Play'} onclick={toggle} disabled={!library.tracks.length}>{playing ? '❚❚' : '▶'}</button>
      <button aria-label="Next song" onclick={() => library.next()} disabled={library.tracks.length < 2}>⏭</button>
    </div>
  </header>

  <div class="modes" role="radiogroup" aria-label="How songs play">
    {#each modes as m (m.k)}<button role="radio" aria-checked={library.mode === m.k} onclick={() => library.setMode(m.k)}>{m.l}</button>{/each}
  </div>

  <ul class="tracks" aria-label="Your songs">
    {#each library.tracks as t, i (t.id)}
      <li animate:flip={{ duration: dur(320), easing: attack }} class:now={t.id === library.current} class:over={over === t.id}
        draggable="true" ondragstart={() => (dragging = t.id)} ondragend={() => (dragging = over = null)}
        ondragover={(e) => { e.preventDefault(); over = t.id; }} ondrop={(e) => { e.preventDefault(); drop(t.id); }}>
        <span class="grip" aria-hidden="true">⋮⋮</span>
        <button class="name" onclick={() => { if (t.id !== library.current) library.play(t.id); if (!playing) onplay(); }} aria-current={t.id === library.current}>
          {#if t.id === library.current && playing}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>{/if}
          <span class="n">{t.name}</span><span class="len">{clock(t.duration)}</span>
        </button>
        <select class="mood" aria-label={`Mood of ${t.name}`} title={t.auto ? `Read as ${t.auto}${t.bpm ? ', ' + Math.round(t.bpm) + ' BPM' : ''}` : 'Reading the song…'}
          value={t.mood ?? ''} onchange={(e) => library.setMood(t.id, ((e.target as HTMLSelectElement).value || null) as Mood | null)}>
          <option value="">{t.auto ? `Auto · ${t.auto}` : 'Auto'}</option>
          {#each MOODS as m (m)}<option value={m}>{m[0].toUpperCase() + m.slice(1)}</option>{/each}
        </select>
        <button class="open" class:on={library.openingTrack() === t.id} aria-pressed={library.opener === t.id}
          title="Opens Aura" aria-label={`Open Aura with ${t.name}`} onclick={() => library.setOpener(library.opener === t.id ? null : t.id)}>★</button>
        <span class="moves">
          <button aria-label={`Move ${t.name} up`} disabled={i === 0} onclick={() => library.move(t.id, -1)}>↑</button>
          <button aria-label={`Move ${t.name} down`} disabled={i === library.tracks.length - 1} onclick={() => library.move(t.id, 1)}>↓</button>
        </span>
        {#if confirm === t.id}
          <button class="rm sure" onclick={() => { library.remove(t.id); confirm = null; }}>Remove</button>
        {:else}
          <button class="rm" aria-label={`Remove ${t.name}`} onclick={() => (confirm = t.id)}>×</button>
        {/if}
      </li>
    {/each}
  </ul>

  <label class="add" ondragover={(e) => e.preventDefault()} ondrop={(e) => { e.preventDefault(); add(e.dataTransfer?.files); }}>
    <span>+ Add songs</span><small>or drop audio files here</small>
    <input type="file" accept="audio/*" multiple onchange={(e) => add((e.target as HTMLInputElement).files)} />
  </label>

  <div class="settings">
    <label class="fade">Crossfade <strong>{library.fades.cross.toFixed(1)} s</strong>
      <input type="range" min="0" max="6" step="0.5" value={library.fades.cross} oninput={(e) => { const v = +(e.target as HTMLInputElement).value; library.setFades({ cross: v, loop: Math.max(v, 0.5) + 0.5 }); }} />
    </label>
    <div class="row">
      <select aria-label="Song speed" value={app.speed} onchange={(e) => { const v = +(e.target as HTMLSelectElement).value; app.setSpeed(v); library.band.setSpeed(v); }}>
        {#each [0.8, 0.9, 1, 1.1, 1.2] as s}<option value={s}>{s}× speed</option>{/each}
      </select>
      <button aria-pressed={app.muted} onclick={() => { app.setMuted(!app.muted); library.band.setMuted(app.muted); }}>{app.muted ? 'Sound off' : 'Sound on'}</button>
    </div>
    <p class="note">Aura reads each song's tempo, beats and mood when you add it. The mood is a rough reading; set it yourself if it's off.</p>
    <p class="note">{library.tracks.length} {library.tracks.length === 1 ? 'song' : 'songs'} · {mb(size)} MB on this device. Songs never leave it.</p>
  </div>
  <button class="close" onclick={onclose}>Close</button>
</div>

<style>
  .sheet { position: fixed; right: max(3vw, 16px); bottom: max(3vh, 16px); width: min(440px, calc(100vw - 32px)); max-height: min(720px, calc(100vh - 32px)); overflow: auto; padding: var(--space-6);
    border-radius: var(--radius-md); background: rgba(22,20,17,.95); border: 1px solid var(--line); display: flex; flex-direction: column; gap: var(--space-4); backdrop-filter: blur(8px); z-index: 20; }
  header { display: flex; justify-content: space-between; align-items: flex-end; gap: var(--space-3); }
  .title { margin: 2px 0 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px; }
  .transport { display: flex; gap: 4px; }
  .transport button { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--line); background: none; color: var(--text); cursor: pointer; font-size: 13px; }
  .transport .pp { background: var(--id); border-color: var(--id); color: var(--on-light); }
  .transport button:disabled { opacity: .35; cursor: default; }
  .modes { display: grid; grid-template-columns: repeat(3, 1fr); border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden; }
  .modes button { min-height: 36px; border: 0; background: none; color: var(--text-muted); cursor: pointer; font-size: 13px; transition: background-color 240ms var(--ease-attack), color 240ms; }
  .modes button[aria-checked='true'] { background: var(--surface-raised); color: var(--text); }
  .tracks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .tracks li { display: grid; grid-template-columns: 16px 1fr auto auto auto auto; align-items: center; gap: 4px; border-radius: var(--radius-sm); border: 1px solid transparent; }
  .tracks li.now { background: rgba(36,32,27,.7); border-color: var(--line); }
  .tracks li.over { border-color: var(--id); }
  .grip { color: var(--text-muted); font-size: 11px; cursor: grab; text-align: center; letter-spacing: -2px; }
  .name { display: flex; align-items: center; gap: 8px; min-height: 42px; border: 0; background: none; color: var(--text-secondary); cursor: pointer; text-align: left; padding: 0 4px; min-width: 0; }
  .now .name { color: var(--text); }
  .n { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .len { font-size: 12px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .eq { display: inline-flex; gap: 2px; align-items: flex-end; height: 12px; }
  .eq i { width: 2px; background: var(--id); animation: eq 900ms ease-in-out infinite; height: 40%; }
  .eq i:nth-child(2) { animation-delay: -300ms; } .eq i:nth-child(3) { animation-delay: -600ms; }
  @keyframes eq { 50% { height: 100%; } }
  .mood { max-width: 108px; min-height: 30px; padding: 0 6px; border-radius: var(--radius-sm); border: 1px solid transparent; background: none; color: var(--text-muted); font-size: 11px; cursor: pointer; text-transform: capitalize; }
  .mood:hover, .mood:focus { border-color: var(--line); color: var(--text); }
  .open { width: 32px; height: 32px; border: 0; background: none; color: var(--line-strong); cursor: pointer; font-size: 14px; border-radius: var(--radius-sm); }
  .open.on { color: var(--won-text); }
  .moves { display: inline-flex; }
  .moves button, .rm { width: 28px; height: 32px; border: 0; background: none; color: var(--text-muted); cursor: pointer; border-radius: var(--radius-sm); }
  .moves button:disabled { opacity: .25; cursor: default; }
  .rm.sure { width: auto; padding: 0 8px; color: var(--won-text); font-size: 12px; border: 1px solid var(--line); }
  .add { position: relative; display: flex; align-items: baseline; gap: 10px; padding: 12px 14px; border-radius: var(--radius-sm); border: 1px dashed var(--line-strong); cursor: pointer; color: var(--text-secondary); }
  .add small { color: var(--text-muted); font-size: 12px; }
  .add input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .add:focus-within { outline: 2px solid var(--text); outline-offset: 3px; }
  .settings { display: flex; flex-direction: column; gap: 10px; }
  .fade { display: grid; grid-template-columns: 1fr auto; gap: 6px; font-size: 13px; color: var(--text-secondary); }
  .fade strong { font-weight: 500; color: var(--text); font-variant-numeric: tabular-nums; }
  .fade input { grid-column: 1 / -1; accent-color: var(--id); }
  .row { display: flex; gap: 6px; }
  .row select, .row button { min-height: 38px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text-secondary); font-size: 13px; cursor: pointer; }
  .note { margin: 0; font-size: 12px; color: var(--text-muted); }
  .close { align-self: flex-end; min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  @media (hover: hover) {
    .tracks li { transition: background-color var(--hover-t) var(--ease-attack), border-color var(--hover-t) var(--ease-attack); }
    .tracks li:hover { background: rgba(36,32,27,.5); }
    .transport button:not(:disabled):hover, .close:hover, .row button:hover, .row select:hover { border-color: var(--id); color: var(--text); }
    .transport .pp:not(:disabled):hover { filter: brightness(1.12); color: var(--on-light); }
    .add:hover { border-color: var(--id); color: var(--text); }
    .open:hover, .moves button:not(:disabled):hover, .rm:hover { color: var(--text); }
  }
  .transport button:active, .name:active, .add:active { transform: scale(.97); }
  @media (prefers-reduced-motion: reduce) { .eq i { animation: none; height: 70%; } }
</style>
