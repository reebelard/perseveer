<script lang="ts">
  /**
   * Wall mode: your pictures as a film, in one of six places. Captions in your words under each picture's moment;
   * Cookie Jar and Mirror notes pasted between them; your won days' final frames can join as your climb.
   * The morning after a missed day, a win from the Cookie Jar comes first. A tap shows the controls.
   */
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { wall } from '../wall/wall.svelte';
  import { createFilm, STYLES, type Style, type Card } from '../wall/film';
  import { db, getSetting, setSetting } from '../db';
  import { app } from '../state.svelte';
  import { library } from '../audio/library.svelte';
  import { realmFor } from '../hero/hero';
  import { reduced, dur } from '../motion';
  import Admire from './Admire.svelte';
  let { onclose }: { onclose: () => void } = $props();
  let host = $state<HTMLDivElement | null>(null), style = $state<Style | 'film'>('rooftop'), climb = $state(false), chrome = $state(true), moment = $state<Card | null>(null);
  let film: ReturnType<typeof createFilm> | null = null, chromeT = 0;
  const band = library.band;
  onMount(() => { void (async () => { style = await getSetting<Style | 'film'>('wallStyle', 'rooftop'); climb = await getSetting('wallClimb', false); })(); bump(); return () => film?.dispose(); });
  function bump() { chrome = true; clearTimeout(chromeT); chromeT = window.setTimeout(() => (chrome = false), 3200); }
  async function cards(): Promise<Card[]> {
    const pics: Card[] = wall.pics.map((p) => ({ key: 'p' + p.id, kind: 'pic', w: p.w, h: p.h, pinned: p.pinned, caption: undefined, thumb: p.thumb, load: async () => (await db.pictures.get(p.id))?.full ?? null }));
    for (const c of pics) { const row = await db.pictures.get(+c.key.slice(1)); c.caption = row?.caption; }
    const notes: Card[] = [...app.cookieJar.map((n) => ({ key: 'j' + n.id, kind: 'note' as const, w: 1, h: 1, text: n.text, who: 'jar' as const })), ...app.mirror.map((n) => ({ key: 'm' + n.id, kind: 'note' as const, w: 1, h: 1, text: n.text, who: 'mirror' as const }))];
    const frames: Card[] = climb ? (await app.frames()).slice(0, 30).map((f) => ({ key: 'f' + f.date, kind: 'frame' as const, w: 16, h: 10, caption: `Day won · ${f.date}`, load: async () => f.full })) : [];
    // notes between pictures, every third; a hard day opens on a win from the Cookie Jar
    const out: Card[] = []; let ni = 0; [...pics, ...frames].forEach((c, i) => { out.push(c); if (i % 3 === 2 && ni < notes.length) out.push(notes[ni++]); });
    while (ni < notes.length) out.push(notes[ni++]);
    if (app.hardDay) { const j = out.findIndex((c) => c.who === 'jar'); if (j > 0) out.unshift(...out.splice(j, 1)); }
    return out;
  }
  async function build() {
    film?.dispose(); film = null; moment = null;
    if (style === 'film' || !host) return;
    const list = await cards(); if (!list.length) return;
    film = createFilm(host, { cards: list, style, realm: app.realm === 'auto' ? realmFor(app.wonTotal) : app.realm, music: () => band.analyse(), beatIn: () => (library.playing ? band.nextBeatIn(false) : null), reduce: reduced(), onMoment: (c) => (moment = c) });
  }
  $effect(() => { void style; void climb; void host; void build(); });
  async function pick(s: Style | 'film') { style = s; await setSetting('wallStyle', s); bump(); }
</script>
<svelte:window onkeydown={(e) => { if (style === 'film') return; if (e.key === 'Escape') onclose(); else if (e.key === 'ArrowRight') film?.skip(1); else if (e.key === 'ArrowLeft') film?.skip(-1); }} />
<div class="wm" role="dialog" tabindex="-1" aria-modal="true" aria-label="Wall mode" onpointerdown={bump}>
  {#if style === 'film'}<Admire pics={wall.pics} start={0} onclose={() => pick('rooftop')} />{:else}<div class="stage" bind:this={host}></div>{/if}
  {#if moment && (moment.caption || moment.text)}
    {#key moment.key}<p class="cap" class:note={moment.kind === 'note'} in:fade={{ duration: dur(500) }} out:fade={{ duration: dur(300) }}>{#if moment.kind === 'note'}<span class="label">{moment.who === 'mirror' ? 'The Mirror' : 'From the Cookie Jar'}</span>{/if}{moment.caption ?? moment.text}</p>{/key}
  {/if}
  {#if chrome}
    <div class="bar" transition:fade={{ duration: dur(200) }}>
      <div class="chips" role="radiogroup" aria-label="Style">
        {#each STYLES as s (s.k)}<button role="radio" aria-checked={style === s.k} onclick={() => pick(s.k)}>{s.name}</button>{/each}
        <button role="radio" aria-checked={style === 'film'} onclick={() => pick('film')}>Film</button>
      </div>
      <label class="climb"><input type="checkbox" bind:checked={climb} onchange={() => setSetting('wallClimb', climb)} /> Your climb</label>
      <button class="x" onclick={onclose}>Close</button>
    </div>
    {#if style !== 'film'}<button class="nav l" aria-label="Previous" onclick={() => film?.skip(-1)}>‹</button><button class="nav r" aria-label="Next" onclick={() => film?.skip(1)}>›</button>{/if}
  {/if}
  {#if !wall.pics.length && !app.cookieJar.length && !app.mirror.length}<p class="empty">Add pictures to your Wall first: the reasons you climb.</p>{/if}
</div>
<style>
  .wm { position: fixed; inset: 0; z-index: 45; background: #050504; }
  .stage { position: absolute; inset: 0; }
  .bar { position: absolute; left: 0; right: 0; top: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: max(12px, env(safe-area-inset-top)) 14px 10px; background: linear-gradient(rgba(0,0,0,.7), rgba(0,0,0,0)); z-index: 3; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; flex: 1; }
  .chips button { min-height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid rgba(236,230,218,.25); background: rgba(0,0,0,.35); color: #b9b2a6; cursor: pointer; font-size: 12px; }
  .chips button[aria-checked='true'] { color: #ece6da; border-color: #ece6da; }
  .climb { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #b9b2a6; }
  .x { min-height: 34px; padding: 0 14px; border-radius: 4px; border: 1px solid rgba(236,230,218,.3); background: rgba(0,0,0,.35); color: #ece6da; cursor: pointer; }
  .nav { position: absolute; top: 50%; transform: translateY(-50%); width: 44px; height: 64px; border: 0; background: rgba(0,0,0,.25); color: #ece6da; font-size: 28px; cursor: pointer; z-index: 3; border-radius: 4px; }
  .nav.l { left: 8px; } .nav.r { right: 8px; }
  .cap { position: absolute; left: 50%; bottom: max(28px, env(safe-area-inset-bottom)); transform: translateX(-50%); max-width: min(680px, 88vw); margin: 0; padding: 10px 16px; border-radius: 4px; background: rgba(8,7,10,.62); color: #ece6da; font: 500 18px/1.35 var(--body); text-align: center; z-index: 2; }
  .cap.note { font: 600 clamp(22px, 3.6vw, 34px)/1.2 var(--display); background: rgba(8,7,10,.72); }
  .cap .label { display: block; margin-bottom: 4px; }
  .empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; margin: 0; color: #b9b2a6; }
</style>
