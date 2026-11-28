<script lang="ts">
  import { fly } from 'svelte/transition';
  import { app } from '../state.svelte';
  import { isPhone } from '../world/render';
  import { attack, dur, reduced } from '../motion';

  let { onclose, onblur }: { onclose: () => void; onblur: (on: boolean) => void } = $props();
  let name = $state(app.name);
  const auto = !isPhone();
  const blurValue = $derived(app.motionBlur === null ? 'auto' : app.motionBlur ? 'on' : 'off');
  function setBlur(v: string) {
    const val = v === 'auto' ? null : v === 'on';
    app.setMotionBlur(val); onblur(val ?? auto);
  }
</script>

<div class="sheet" role="dialog" aria-modal="true" aria-label="Settings" in:fly={{ y: 14, duration: dur(420), easing: attack }}>
  <div class="label">Settings</div>
  <form class="field" onsubmit={(e) => { e.preventDefault(); app.setName(name); }}>
    <label for="nm">Your name <small>for the greeting when Aura opens</small></label>
    <div class="row"><input id="nm" bind:value={name} maxlength="40" autocomplete="given-name" placeholder="Vedanth" /><button type="submit" disabled={name.trim() === app.name}>Save</button></div>
  </form>
  <div class="field">
    <span class="lbl" id="mb">Motion blur <small>on camera moves only, never on text</small></span>
    <div class="seg" role="radiogroup" aria-labelledby="mb">
      {#each [['auto', `Auto (${auto ? 'on' : 'off'} here)`], ['on', 'On'], ['off', 'Off']] as [v, l] (v)}
        <button role="radio" aria-checked={blurValue === v} onclick={() => setBlur(v)} disabled={reduced()}>{l}</button>
      {/each}
    </div>
    {#if reduced()}<p class="note">Off while your system asks for reduced motion.</p>{/if}
  </div>
  <p class="note">Reduced motion follows your system setting: the world stays still, the music only glows, and transitions are instant.</p>
  <p class="note">Everything (tasks, meals, songs, pictures) is stored on this device only.</p>
  <button class="close" onclick={onclose}>Close</button>
</div>

<style>
  .sheet { position: fixed; right: max(3vw, 16px); bottom: max(3vh, 16px); width: min(420px, calc(100vw - 32px)); padding: var(--space-6); border-radius: var(--radius-md);
    background: rgba(22,20,17,.95); border: 1px solid var(--line); display: flex; flex-direction: column; gap: var(--space-4); backdrop-filter: blur(8px); z-index: 20; }
  .field { display: flex; flex-direction: column; gap: 8px; }
  label, .lbl { font-size: 13px; color: var(--text-secondary); }
  small { color: var(--text-muted); font-size: 12px; margin-left: 4px; }
  .row { display: flex; gap: 6px; }
  input { flex: 1; min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text); font: inherit; }
  .row button, .close { min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  .row button:not(:disabled) { background: var(--id); border-color: var(--id); color: var(--on-light); }
  .row button:disabled { opacity: .4; cursor: default; }
  .seg { display: grid; grid-template-columns: 1.4fr 1fr 1fr; border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden; }
  .seg button { min-height: 36px; border: 0; background: none; color: var(--text-muted); font-size: 13px; cursor: pointer; transition: background-color 240ms var(--ease-attack), color 240ms; }
  .seg button[aria-checked='true'] { background: var(--surface-raised); color: var(--text); }
  .seg button:disabled { cursor: default; opacity: .5; }
  .note { margin: 0; font-size: 12px; color: var(--text-muted); }
  .close { align-self: flex-end; }
  @media (hover: hover) { .close:hover, .seg button:not(:disabled):hover { color: var(--text); } .close:hover { border-color: var(--id); } input:hover { border-color: var(--line-strong); } }
</style>
