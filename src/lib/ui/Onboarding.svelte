<script lang="ts">
  import { fly, fade } from 'svelte/transition';
  import { app, IDENTITIES } from '../state.svelte';
  import AddTask from './AddTask.svelte';
  import TaskBand from './TaskBand.svelte';
  import { attack, release, dur } from '../motion';
  import { library } from '../audio/library.svelte';
  let { onsong, ondone }: { onsong: (f: File) => void; ondone: () => void } = $props();
  let step = $state(0), feel = $state(app.feeling), name = $state(app.name), pending = $state(''), nudge = $state(false);
  const songName = $derived(library.tracks.find((t) => t.id === library.current)?.name ?? null);
  function nextFromFeel() { app.setFeeling(feel); if (name.trim()) app.setName(name); step = 1; }
  const chosen = $derived(IDENTITIES.find((i) => i.k === app.identity)!);
  const canStart = $derived(app.musts.length > 0 || pending.trim().length > 0);
  function pickSong(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) onsong(f); }
  async function start() {
    if (pending.trim()) { await app.addTask(app.today, pending, 'must'); pending = ''; }
    if (!app.musts.length) { nudge = true; return; }
    ondone();
  }
</script>

<section class="ob">
  <div class="steps" aria-hidden="true">{#each [0, 1, 2] as i}<i class:on={i <= step}></i>{/each}</div>
  {#key step}
    <div class="step" in:fly={{ y: 18, duration: dur(800), delay: dur(260), easing: attack }} out:fade={{ duration: dur(220), easing: release }}>
      {#if step === 0}
        <div class="label">{chosen.name}</div>
        <h1 class="display-1">How do you want to feel when you win?</h1>
        <input class="big" bind:value={feel} placeholder="Unstoppable, calm, proven right…" aria-label="How you want to feel" maxlength="60"
          onkeydown={(e) => { if (e.key === 'Enter') nextFromFeel(); }} />
        <input class="big small" bind:value={name} placeholder="Your first name, for the greeting" aria-label="Your name" maxlength="40" autocomplete="given-name"
          onkeydown={(e) => { if (e.key === 'Enter') nextFromFeel(); }} />
        <button class="next" onclick={nextFromFeel}>{feel.trim() || name.trim() ? 'Next' : 'Skip'}</button>
      {:else if step === 1}
        <div class="label">Your walk-out song</div>
        <h1 class="display-1">Which song makes you feel {app.feeling || 'it'}?</h1>
        <p class="note">Pick a song file you own. It stays on this device.</p>
        <label class="file">{songName ? '♪ ' + songName : 'Choose a song file'}<input type="file" accept="audio/*" onchange={pickSong} /></label>
        <button class="next" onclick={() => (step = 2)}>{songName ? 'Next' : 'Skip for now'}</button>
      {:else}
        <div class="label">Today</div>
        <h1 class="display-1">What has to happen today?</h1>
        <p class="note">Musts decide the day. Up to three works best. Extras add to it.</p>
        <div class="list">
          {#each app.tasks as t (t.uid)}<div in:fly={{ y: 8, duration: dur(420), easing: attack }}><TaskBand task={t} onremove={() => app.removeTask(t)} /></div>{/each}
          <AddTask bind:title={pending} onadd={(title, kind) => { app.addTask(app.today, title, kind); nudge = false; }} placeholder="Z2 run, 40 min" />
        </div>
        {#if nudge}<p class="warn" role="alert" in:fade={{ duration: dur(200) }}>Add at least one must: the thing that decides today.</p>{/if}
        <button class="next" class:dim={!canStart} onclick={start}>Start the day</button>
      {/if}
    </div>
  {/key}
</section>

<style>
  .ob { position: fixed; inset: 0; display: flex; flex-direction: column; justify-content: center; padding: var(--space-12) max(6vw, 24px);
    background: linear-gradient(90deg, rgba(7,7,6,.9) 0 42%, rgba(7,7,6,0) 75%); }
  .steps { position: absolute; top: max(4vh, 20px); left: max(6vw, 24px); display: flex; gap: 6px; }
  .steps i { width: 26px; height: 2px; background: var(--line); transition: background 600ms var(--ease-release); }
  .steps i.on { background: var(--id); }
  .step { display: flex; flex-direction: column; gap: var(--space-4); max-width: 620px; }
  .display-1 { margin: 0; text-wrap: balance; }
  .note { margin: 0; color: var(--text-secondary); max-width: 460px; }
  .warn { margin: 0; color: var(--won-text); font-size: 14px; }
  .big { min-height: 52px; font: 500 22px var(--display); padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text); max-width: 460px; }
  .big.small { min-height: 44px; font: 400 16px var(--body); }
  .file { position: relative; display: inline-flex; align-items: center; min-height: 48px; padding: 0 var(--space-4); border: 1px dashed var(--line-strong); border-radius: var(--radius-sm); cursor: pointer; max-width: 460px; color: var(--text); }
  .file input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .file:focus-within { outline: 2px solid var(--text); outline-offset: 3px; }
  .list { display: flex; flex-direction: column; gap: var(--space-2); max-width: 500px; }
  .next { align-self: flex-start; min-height: 46px; padding: 0 var(--space-6); border-radius: var(--radius-sm); border: 1px solid var(--id); background: var(--id); color: var(--on-light); font-weight: 500; cursor: pointer; transition: opacity 200ms; }
  .next.dim { opacity: .5; }
  @media (hover: hover) { .next:hover { filter: brightness(1.1); } .file:hover { border-color: var(--id); } .big:hover { border-color: var(--line-strong); } }
  .next:active { transform: scale(.98); }
</style>
