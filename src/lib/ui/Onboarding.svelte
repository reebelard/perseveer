<script lang="ts">
  import { app, IDENTITIES } from '../state.svelte';
  import AddTask from './AddTask.svelte';
  import TaskBand from './TaskBand.svelte';
  let { onsong, ondone }: { onsong: (f: File) => void; ondone: () => void } = $props();
  let step = $state(0), feel = $state('');
  const chosen = $derived(IDENTITIES.find((i) => i.k === app.identity)!);
  function pickSong(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) onsong(f); }
</script>
<section class="ob" aria-live="polite">
  {#if step === 0}
    <div class="label">Perseveer</div>
    <h1 class="display-1">Who are you becoming?</h1>
    <div class="ids" role="radiogroup" aria-label="Identity">
      {#each IDENTITIES as id (id.k)}
        <button role="radio" aria-checked={app.identity === id.k} style:--c={id.colour} onclick={() => app.choose(id.k)}>
          <i></i><span class="n">{id.name.replace('The ', '')}</span><span class="l">{id.line}</span>
        </button>
      {/each}
    </div>
    {#if !chosen.world}<p class="note">{chosen.name}'s world is still being built. You'll start in the field of ash and move when it's ready.</p>{/if}
    <button class="next" onclick={() => (step = 1)}>Become {chosen.name.toLowerCase()}</button>
  {:else if step === 1}
    <div class="label">{chosen.name}</div>
    <h1 class="display-1">How do you want to feel when you win?</h1>
    <input class="big" bind:value={feel} placeholder="Unstoppable, calm, proven right…" aria-label="How you want to feel" maxlength="60" />
    <button class="next" onclick={() => { app.setFeeling(feel); step = 2; }}>{feel.trim() ? 'Next' : 'Skip'}</button>
  {:else if step === 2}
    <div class="label">Your walk-out song</div>
    <h1 class="display-1">Which song makes you feel {app.feeling || 'it'}?</h1>
    <p class="note">Pick a song file you own. It stays on this device.</p>
    <label class="file">{app.songName ? '♪ ' + app.songName : 'Choose a song file'}<input type="file" accept="audio/*" onchange={pickSong} /></label>
    <button class="next" onclick={() => (step = 3)}>{app.songName ? 'Next' : 'Skip for now'}</button>
  {:else}
    <div class="label">Today</div>
    <h1 class="display-1">What has to happen today?</h1>
    <p class="note">Musts decide the day. Up to three works best. Extras add to it.</p>
    <div class="list">
      {#each app.tasks as t (t.id)}<TaskBand task={t} onremove={() => app.removeTask(t.id!)} />{/each}
      <AddTask onadd={(title, kind) => app.addTask(app.today, title, kind)} placeholder="Z2 run, 40 min" />
    </div>
    <button class="next" disabled={!app.musts.length} onclick={ondone}>Start the day</button>
  {/if}
</section>
<style>
  .ob { position: fixed; inset: 0; display: flex; flex-direction: column; justify-content: center; gap: var(--space-4); padding: var(--space-12) max(6vw, 24px); max-width: 760px;
    background: linear-gradient(90deg, rgba(7,7,6,.94) 0 55%, rgba(7,7,6,0)); }
  .display-1 { margin: 0; text-wrap: balance; }
  .ids { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 6px; }
  .ids button { display: grid; grid-template-columns: 10px 1fr; column-gap: 10px; text-align: left; padding: 10px 12px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); cursor: pointer; }
  .ids i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); margin-top: 8px; grid-row: span 2; }
  .ids .n { font: 600 20px/1.2 var(--display); color: var(--text); }
  .ids .l { font-size: 13px; color: var(--text-muted); }
  .ids button[aria-checked='true'] { border-color: var(--c); background: rgba(36,32,27,.85); }
  .note { margin: 0; color: var(--text-secondary); max-width: 460px; }
  .big { min-height: 52px; font: 500 22px var(--display); padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text); max-width: 460px; }
  .file { display: inline-flex; align-items: center; min-height: 48px; padding: 0 var(--space-4); border: 1px dashed var(--line-strong); border-radius: var(--radius-sm); cursor: pointer; max-width: 460px; color: var(--text); }
  .file input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .file:focus-within { outline: 2px solid var(--text); outline-offset: 3px; }
  .list { display: flex; flex-direction: column; gap: var(--space-2); max-width: 460px; }
  .next { align-self: flex-start; min-height: 46px; padding: 0 var(--space-6); border-radius: var(--radius-sm); border: 1px solid var(--id); background: var(--id); color: var(--on-light); font-weight: 500; cursor: pointer; }
  .next:disabled { opacity: .4; cursor: default; }
</style>
