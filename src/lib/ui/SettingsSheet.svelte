<script lang="ts">
  import { fly } from 'svelte/transition';
  import { onMount } from 'svelte';
  import { app } from '../state.svelte';
  import { isPhone, autoPreset, PRESETS, type Preset } from '../world/render';
  import { exportToFile, restoreFromFile, autoBackups, restoreAuto, dailyBackup } from '../backup';
  import { isTauri } from '../platform';
  import { attack, dur, reduced } from '../motion';

  let { onclose, onblur, onquality }: { onclose: () => void; onblur: (on: boolean) => void; onquality: () => void } = $props();
  let name = $state(app.name);
  const auto = !isPhone();
  const blurValue = $derived(app.motionBlur === null ? 'auto' : app.motionBlur ? 'on' : 'off');
  function setBlur(v: string) { const val = v === 'auto' ? null : v === 'on'; app.setMotionBlur(val); onblur(val ?? auto); }
  const qualities: ('auto' | Preset)[] = ['auto', 'ultra', 'high', 'balanced', 'battery'];

  /* data */
  let busy = $state(''), note = $state(''), backups = $state<string[]>([]), confirmRestore = $state<string | null>(null);
  onMount(async () => { if (isTauri()) backups = await autoBackups(); });
  async function doExport() { busy = 'export'; note = ''; try { if (await exportToFile()) note = 'Backup saved.'; } catch (e) { note = 'Could not save the backup: ' + (e as Error).message; } busy = ''; }
  async function doRestoreFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    busy = 'restore'; note = '';
    try { await restoreFromFile(f); note = 'Restored. Reopening…'; setTimeout(() => location.reload(), 900); } catch (err) { note = (err as Error).message; busy = ''; }
  }
  async function doRestoreAuto(d: string) {
    busy = 'restore'; note = '';
    try { await restoreAuto(d); note = 'Restored. Reopening…'; setTimeout(() => location.reload(), 900); } catch (err) { note = (err as Error).message; busy = ''; }
  }
  async function backupNow() { busy = 'backup'; await dailyBackup(true); backups = await autoBackups(); note = 'Backed up.'; busy = ''; }
  const pretty = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }); };
</script>

<div class="sheet" role="dialog" aria-modal="true" aria-label="Settings" in:fly={{ y: 14, duration: dur(420), easing: attack }}>
  <div class="label">Settings</div>

  <section>
    <form class="field" onsubmit={(e) => { e.preventDefault(); app.setName(name); }}>
      <label for="nm">Your name <small>for the greeting when Aura opens</small></label>
      <div class="row"><input id="nm" bind:value={name} maxlength="40" autocomplete="given-name" placeholder="Vedanth" /><button type="submit" class="go" disabled={name.trim() === app.name}>Save</button></div>
    </form>
  </section>

  <section>
    <h3>Look and motion</h3>
    <div class="field">
      <span class="lbl" id="q">Quality <small>Aura lowers detail on its own before it ever drops frames</small></span>
      <div class="seg five" role="radiogroup" aria-labelledby="q">
        {#each qualities as v (v)}
          <button role="radio" aria-checked={app.quality === v} onclick={() => { app.setQuality(v); onquality(); }}>{v === 'auto' ? `Auto` : PRESETS[v].label}</button>
        {/each}
      </div>
      <p class="note">Auto picks {PRESETS[autoPreset()].label} on this device, and Battery when the battery runs low.</p>
    </div>
    <div class="field">
      <span class="lbl" id="mb">Motion blur <small>camera moves only, never on text</small></span>
      <div class="seg" role="radiogroup" aria-labelledby="mb">
        {#each [['auto', `Auto (${auto ? 'on' : 'off'} here)`], ['on', 'On'], ['off', 'Off']] as [v, l] (v)}
          <button role="radio" aria-checked={blurValue === v} onclick={() => setBlur(v)} disabled={reduced()}>{l}</button>
        {/each}
      </div>
    </div>
    <label class="check"><input type="checkbox" checked={app.perfOverlay} onchange={(e) => app.setPerfOverlay((e.target as HTMLInputElement).checked)} /> Show frame rate</label>
    <p class="note">Reduced motion follows your system setting: the world stays still, the music only glows, and transitions are instant.</p>
  </section>

  <section>
    <h3>Your data</h3>
    <p class="note">Everything (tasks, meals, songs, pictures, settings) lives on this device.{isTauri() ? ' Aura also keeps a copy of your songs and pictures in its own folder and a backup of everything each day (the last 14).' : ''}</p>
    <div class="row wrap">
      <button onclick={doExport} disabled={!!busy}>{busy === 'export' ? 'Saving…' : 'Export a backup'}</button>
      <label class="btn">Restore from a file<input type="file" accept=".aura,application/octet-stream" onchange={doRestoreFile} disabled={!!busy} /></label>
      {#if isTauri()}<button onclick={backupNow} disabled={!!busy}>Back up now</button>{/if}
    </div>
    {#if backups.length}
      <ul class="backs" aria-label="Automatic backups">
        {#each backups.slice(0, 7) as d (d)}
          <li><span>{pretty(d)}</span>
            {#if confirmRestore === d}<button class="warn" onclick={() => doRestoreAuto(d)} disabled={!!busy}>Replace everything with this</button>
            {:else}<button onclick={() => (confirmRestore = d)}>Restore</button>{/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if note}<p class="note strong" aria-live="polite">{note}</p>{/if}
  </section>

  <section>
    <h3>Credits</h3>
    <p class="note">Sounds by Romain Raynal (Open Sounds). Music by Romain Raynal. Food values: Indian Nutrient Databank. Characters built on MakeHuman (CC0).</p>
  </section>
  <button class="close" onclick={onclose}>Close</button>
</div>

<style>
  .sheet { position: fixed; right: max(3vw, 16px); bottom: max(3vh, 16px); width: min(440px, calc(100vw - 32px)); max-height: min(760px, calc(100vh - 32px)); overflow-y: auto; padding: var(--space-6); border-radius: var(--radius-md);
    background: rgba(22,20,17,.96); border: 1px solid var(--line); display: flex; flex-direction: column; gap: var(--space-4); backdrop-filter: blur(8px); z-index: 20; overscroll-behavior: contain; }
  section { display: flex; flex-direction: column; gap: 10px; padding-top: var(--space-3); border-top: 1px solid var(--line); }
  section:first-of-type { border-top: 0; padding-top: 0; }
  h3 { margin: 0; font: 600 15px var(--display); letter-spacing: .04em; color: var(--text-secondary); text-transform: uppercase; }
  .field { display: flex; flex-direction: column; gap: 8px; }
  label, .lbl { font-size: 13px; color: var(--text-secondary); }
  small { color: var(--text-muted); font-size: 12px; margin-left: 4px; }
  .row { display: flex; gap: 6px; }
  .row.wrap { flex-wrap: wrap; }
  input:not([type=checkbox]) { flex: 1; min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text); font: inherit; }
  .row button, .btn, .close, .backs button { position: relative; display: inline-flex; align-items: center; min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; font-size: 13px; }
  .btn input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .btn:focus-within { outline: 2px solid var(--text); outline-offset: 3px; }
  .row .go:not(:disabled) { background: var(--id); border-color: var(--id); color: var(--on-light); }
  .row button:disabled { opacity: .4; cursor: default; }
  .seg { display: grid; grid-template-columns: 1.4fr 1fr 1fr; border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden; }
  .seg.five { grid-template-columns: repeat(5, 1fr); }
  .seg button { min-height: 36px; border: 0; background: none; color: var(--text-muted); font-size: 12px; cursor: pointer; transition: background-color 240ms var(--ease-attack), color 240ms; }
  .seg button[aria-checked='true'] { background: var(--surface-raised); color: var(--text); }
  .seg button:disabled { cursor: default; opacity: .5; }
  .check { display: flex; align-items: center; gap: 8px; }
  .note { margin: 0; font-size: 12px; color: var(--text-muted); }
  .note.strong { color: var(--text-secondary); }
  .backs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .backs li { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: var(--text-secondary); }
  .backs button { min-height: 32px; padding: 0 10px; font-size: 12px; }
  .backs .warn { border-color: var(--won-text); color: var(--won-text); }
  .close { align-self: flex-end; }
  @media (hover: hover) { .close:hover, .row button:not(:disabled):hover, .btn:hover, .backs button:hover { border-color: var(--id); color: var(--text); } .seg button:not(:disabled):hover { color: var(--text); } input:hover { border-color: var(--line-strong); } }
  .row button:active, .btn:active, .seg button:active { transform: scale(.97); }
</style>
