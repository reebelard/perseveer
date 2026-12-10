<script lang="ts">
  import { fly } from 'svelte/transition';
  import { onMount } from 'svelte';
  import { app, IDENTITIES } from '../state.svelte';
  import { isPhone, autoPreset, PRESETS, type Preset } from '../world/render';
  import { exportToFile, restoreFromFile, autoBackups, restoreAuto, dailyBackup, counts } from '../backup';
  let held = $state<Awaited<ReturnType<typeof counts>> | null>(null);
  // counted on open, and again after each sync (what came in shows up here)
  $effect(() => { void sync.lastAt; void counts().then((c) => (held = c)); });
  import { isTauri } from '../platform';
  import { sounds, THEMES, type ThemeId } from '../audio/sounds.svelte';
  import { renderPrefs } from '../world/render';
  import { canNotify } from '../reminders';
  import SyncPanel from './SyncPanel.svelte';
  import PinPad from './PinPad.svelte';
  import HoldRing from './HoldRing.svelte';
  import { lock } from '../lock.svelte';
  import { REALMS } from '../hero/hero';
  import { exportCsv, deleteEverything } from '../datatools';
  import { saveAs } from '../platform';
  import { dayKey } from '../time';
  import { sync } from '../sync/sync.svelte';
  import { attack, dur, reduced } from '../motion';

  import { getSetting, setSetting } from '../db';
  let claudeKey = $state(''), learnedCount = $state(0);
  onMount(async () => { claudeKey = await getSetting('claudeKey', ''); learnedCount = Object.keys(await getSetting<Record<string, unknown>>('foodLearn', {})).length; });
  async function saveKey(v: string) { claudeKey = v.trim(); await setSetting('claudeKey', claudeKey); }
  async function forgetLearned() { await setSetting('foodLearn', {}); learnedCount = 0; }
  let { onclose, onblur, onquality, oncharacter }: { onclose: () => void; onblur: (on: boolean) => void; onquality: () => void; oncharacter?: () => void } = $props();
  const who = $derived(IDENTITIES.find((i) => i.k === app.identity));
  let name = $state(app.name);
  const auto = !isPhone();
  const blurValue = $derived(app.motionBlur === null ? 'auto' : app.motionBlur ? 'on' : 'off');
  function setBlur(v: string) { const val = v === 'auto' ? null : v === 'on'; app.setMotionBlur(val); onblur(val ?? auto); }
  const qualities: ('auto' | Preset)[] = ['auto', 'ultra', 'high', 'balanced', 'battery'];

  /* data */
  let busy = $state(''), note = $state(''), backups = $state<string[]>([]), confirmRestore = $state<string | null>(null);
  onMount(async () => { if (isTauri()) backups = await autoBackups(); });
  async function doExport() { busy = 'export'; note = ''; try { if (await exportToFile()) note = 'Backup saved.'; } catch (e) { note = 'Could not save the backup: ' + (e as Error).message; } busy = ''; }
  async function doCsv() { busy = 'csv'; note = ''; try { await saveAs(`aura-export-${dayKey()}.zip`, await exportCsv()); note = 'Spreadsheets saved (a zip of CSV files).'; } catch (e) { note = 'Could not export: ' + (e as Error).message; } busy = ''; }
  /* the Wall's lock, and deleting everything */
  let pinMode = $state<'set' | 'enter' | null>(null), pinThen = $state<(() => void) | null>(null);
  $effect(() => { void lock.load(); });
  let wipeTyped = $state(''), wiping = $state(false);
  async function wipe() { wiping = true; await deleteEverything(); location.reload(); }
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
  let soundNote = $state(''), links = $state<Record<string, string>>({ ...sounds.links }), shake = $state(app.shake), hand = $state(app.handheld);
  async function importPack(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    try { const id = await sounds.importFile(f); soundNote = `${THEMES.find((t) => t.id === id)?.name ?? id} is on this device.`; } catch (err) { soundNote = (err as Error).message; sounds.play('error'); }
  }
  let notifyNote = $state('');
  async function setRemind(k: 'evening' | 'bedtime', on: boolean) {
    if (on && !(await canNotify(true))) { notifyNote = 'Notifications are blocked for Aura. Allow them in your system settings to get reminders.'; }
    else notifyNote = '';
    await app.setReminders({ [k]: on });
  }
  const kb = (b: number) => (b / 1024).toFixed(0) + ' KB';
  const pretty = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }); };
</script>

<div class="sheet" role="dialog" aria-modal="true" aria-label="Settings" in:fly={{ y: 14, duration: dur(420), easing: attack }}>
  <div class="label">Settings</div>

  <section>
    <form class="field" onsubmit={(e) => { e.preventDefault(); app.setName(name); }}>
      <label for="nm">Your name <small>for the greeting when Aura opens</small></label>
      <div class="row"><input id="nm" bind:value={name} maxlength="40" autocomplete="given-name" placeholder="Vedanth" /><button type="submit" class="go" disabled={name.trim() === app.name}>Save</button></div>
    </form>
    {#if oncharacter}
      <div class="field">
        <span class="lbl">Character <small>who stands in your world</small></span>
        <div class="row"><span class="who"><i style:background={who?.colour}></i>{who?.name}</span><button onclick={oncharacter}>Change character</button></div>
      </div>
    {/if}
  </section>

  <section>
    <h3>Look and motion</h3>
    <div class="field">
      <span class="lbl" id="lk">Hero <small>who stands in your world</small></span>
      <div class="seg two" role="radiogroup" aria-labelledby="lk">
        <button role="radio" aria-checked={app.look === 'stickman'} onclick={() => app.setLook('stickman')}>Stickman</button>
        <button role="radio" aria-checked={app.look === 'classic'} onclick={() => app.setLook('classic')}>Classic 3D</button>
      </div>
    </div>
    {#if app.look === 'stickman'}
      <div class="field">
        <span class="lbl" id="rl">World <small>Auto follows your chapter by days won. Any place you've reached can be your home.</small></span>
        <div class="seg three" role="radiogroup" aria-labelledby="rl">
          <button role="radio" aria-checked={app.realm === 'auto'} onclick={() => app.setRealm('auto')}>Auto</button>
          {#each REALMS as r (r.k)}
            <button role="radio" aria-checked={app.realm === r.k} disabled={app.wonTotal < r.from} title={app.wonTotal < r.from ? `At ${r.from} days won` : r.name} onclick={() => app.setRealm(r.k)}>{app.wonTotal < r.from ? `${r.name.replace('The ', '')} · ${r.from}` : r.name.replace('The ', '')}</button>
          {/each}
        </div>
      </div>
    {/if}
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
      <span class="lbl" id="px">Pixels <small>The 3D's resolution; the text always stays sharp</small></span>
      <div class="seg two" role="radiogroup" aria-labelledby="px">
        <button role="radio" aria-checked={app.pixels === 'fine'} onclick={() => { app.setPixels('fine'); onquality(); }}>Fine</button>
        <button role="radio" aria-checked={app.pixels === 'classic'} onclick={() => { app.setPixels('classic'); onquality(); }}>Classic</button>
      </div>
      <p class="note">Fine draws 720 lines. Classic draws 480, chunkier and lighter on the battery.</p>
    </div>
    <div class="field">
      <span class="lbl" id="mb">Motion blur <small>camera moves only, never on text</small></span>
      <div class="seg" role="radiogroup" aria-labelledby="mb">
        {#each [['auto', `Auto (${auto ? 'on' : 'off'} here)`], ['on', 'On'], ['off', 'Off']] as [v, l] (v)}
          <button role="radio" aria-checked={blurValue === v} onclick={() => setBlur(v)} disabled={reduced()}>{l}</button>
        {/each}
      </div>
    </div>
    <div class="field">
      <label for="shk">Camera shake on hard hits <small>{reduced() ? 'off with reduced motion' : shake === 0 ? 'off' : Math.round(shake * 100) + '%'}</small></label>
      <input id="shk" type="range" min="0" max="1" step="0.05" bind:value={shake} disabled={reduced()} onchange={() => { app.setShake(shake); renderPrefs.shake = shake; }} />
    </div>
    <div class="field">
      <label for="hnd">Handheld camera <small>{reduced() ? 'steady with reduced motion' : hand === 0 ? 'steady' : Math.round(hand * 100) + '%'}</small></label>
      <input id="hnd" type="range" min="0" max="1" step="0.05" bind:value={hand} disabled={reduced()} oninput={() => (renderPrefs.hand = hand)} onchange={() => app.setHandheld(hand)} />
    </div>
    <label class="check"><input type="checkbox" checked={app.perfOverlay} onchange={(e) => app.setPerfOverlay((e.target as HTMLInputElement).checked)} /> Show frame rate</label>
    <button class="btn" onclick={() => (location.href = location.pathname + '?perf')}>Run the smoothness test</button>
    <small class="hint">About 2 minutes, on its own test data: your days aren't touched. It ends with a table of frame rates per screen.</small>
    <p class="note">Reduced motion follows your system setting: the world stays still, the music only glows, and transitions are instant.</p>
  </section>

  <section>
    <h3>Food</h3>
    <div class="field">
      <label for="ck">Claude API key <small>optional: lets you ask Claude to estimate a food the list doesn't have. Stays on this device; sent only to Anthropic, only when you tap “Ask Claude”.</small></label>
      <input id="ck" type="password" autocomplete="off" value={claudeKey} placeholder="sk-ant-…" onchange={(e) => saveKey((e.target as HTMLInputElement).value)} />
    </div>
    <div class="field">
      <span>Food search learns when you pick a different match{learnedCount ? ` (${learnedCount} so far)` : ''}.</span>
      {#if learnedCount}<button class="btn" onclick={forgetLearned}>Forget what it learned</button>{/if}
    </div>
  </section>

  <section>
    <h3>Starting a new run</h3>
    <div class="field">
      <label for="d1n">Name of the button <small>press and hold it on the home screen or in Days; your history stays</small></label>
      <input id="d1n" value={app.dayOneName} maxlength="24" onchange={(e) => app.setDayOneName((e.target as HTMLInputElement).value)} />
    </div>
  </section>

  <section>
    <h3>Comfort</h3>
    <div class="field">
      <span class="fl">Motion</span>
      <div class="seg three" role="radiogroup" aria-label="Motion">
        {#each [['system', 'Follow system'], ['reduce', 'Reduce'], ['full', 'Full']] as [v, l] (v)}<button role="radio" aria-checked={app.motion === v} onclick={() => app.setComfort('motion', v)}>{l}</button>{/each}
      </div>
    </div>
    <div class="field">
      <span class="fl">Text size</span>
      <div class="seg four" role="radiogroup" aria-label="Text size">
        {#each [[0.9, 'Small'], [1, 'Normal'], [1.15, 'Large'], [1.3, 'Larger']] as [v, l] (v)}<button role="radio" aria-checked={app.textSize === v} onclick={() => app.setComfort('textSize', v)}>{l}</button>{/each}
      </div>
    </div>
    <label class="check"><input type="checkbox" checked={app.contrast} onchange={(e) => app.setComfort('contrast', (e.target as HTMLInputElement).checked)} /> Higher contrast</label>
    <p class="note">Always on: no flashing anywhere. Light follows the music with eased, capped changes, never a strobe; shake has its own slider above and stops with reduced motion. Reduced motion swaps every cinematic and transition for a calm, still version.</p>
  </section>

  <section>
    <h3>Reminders</h3>
    <label class="check"><input type="checkbox" checked={app.reminders.evening} onchange={(e) => setRemind('evening', (e.target as HTMLInputElement).checked)} /> In the evening, if musts are still open
      <input class="time" type="time" value={app.reminders.eveningAt} onchange={(e) => app.setReminders({ eveningAt: (e.target as HTMLInputElement).value })} aria-label="Evening reminder time" /></label>
    <label class="check"><input type="checkbox" checked={app.reminders.bedtime} onchange={(e) => setRemind('bedtime', (e.target as HTMLInputElement).checked)} /> Before bed, if tomorrow isn't set
      <input class="time" type="time" value={app.reminders.bedtimeAt} onchange={(e) => app.setReminders({ bedtimeAt: (e.target as HTMLInputElement).value })} aria-label="Bedtime reminder time" /></label>
    <div class="row quiet"><span>Quiet hours</span>
      <input class="time" type="time" value={app.reminders.quietFrom} onchange={(e) => app.setReminders({ quietFrom: (e.target as HTMLInputElement).value })} aria-label="Quiet hours start" />
      <span>to</span><input class="time" type="time" value={app.reminders.quietTo} onchange={(e) => app.setReminders({ quietTo: (e.target as HTMLInputElement).value })} aria-label="Quiet hours end" /></div>
    <p class="note">Each one at most once a day, and only while Aura is running in the background. If you're looking at Aura, it won't interrupt you.</p>
    {#if notifyNote}<p class="note strong">{notifyNote}</p>{/if}
  </section>

  <section>
    <h3>Sound</h3>
    <div class="seg two" role="radiogroup" aria-label="Sound">
      {#each THEMES as t (t.id)}<button role="radio" aria-checked={sounds.theme === t.id} disabled={!sounds.installed[t.id]} onclick={() => sounds.use(t.id)}>On</button>{/each}
      <button role="radio" aria-checked={sounds.theme === 'off'} onclick={() => sounds.use('off')}>Off</button>
    </div>
    {#each THEMES as t (t.id)}
      <div class="theme">
        <div class="tl"><strong>{t.name}</strong><small>{t.blurb}</small></div>
        {#if sounds.installed[t.id]}
          <div class="row wrap"><button onclick={() => sounds.preview(t.id as ThemeId)}>Preview</button><span class="ok">On this device · {kb(sounds.installed[t.id].size)}</span><button onclick={() => sounds.remove(t.id as ThemeId)}>Remove</button></div>
        {:else}
          <div class="row"><input placeholder="Link to this theme in your storage" bind:value={links[t.id]} onchange={() => sounds.setLink(t.id as ThemeId, links[t.id] ?? '')} aria-label={`Download link for ${t.name}`} />
            <button onclick={async () => { await sounds.setLink(t.id as ThemeId, links[t.id] ?? ''); await sounds.download(t.id as ThemeId); }} disabled={sounds.progress[t.id] != null}>
              {sounds.progress[t.id] != null ? ((sounds.progress[t.id] ?? 0) < 0 ? kb(-(sounds.progress[t.id] ?? 0)) : Math.round((sounds.progress[t.id] ?? 0) * 100) + '%') : sounds.error[t.id] ? 'Retry' : 'Download'}</button></div>
          {#if sounds.error[t.id]}<p class="note strong">{sounds.error[t.id]}</p>{/if}
        {/if}
      </div>
    {/each}
    <label class="btn">Import a theme file (.aurasound)<input type="file" accept=".aurasound,application/octet-stream" onchange={importPack} /></label>
    <div class="field">
      <label for="uiv">Interface volume <small>{sounds.muted ? 'muted' : Math.round(sounds.volume * 100) + '%'} · the music has its own</small></label>
      <div class="row"><input id="uiv" type="range" min="0" max="1" step="0.05" value={sounds.volume} oninput={(e) => sounds.setVolume(+(e.target as HTMLInputElement).value)} />
        <button onclick={() => sounds.setMuted(!sounds.muted)}>{sounds.muted ? 'Unmute' : 'Mute'}</button></div>
    </div>
    <label class="check"><input type="checkbox" checked={sounds.hover} onchange={(e) => sounds.setHover((e.target as HTMLInputElement).checked)} /> Soft sound on hover</label>
    {#if soundNote}<p class="note strong">{soundNote}</p>{/if}
  </section>

  <section>
    <h3>Your data</h3>
    <p class="note">Everything (tasks, meals, songs, pictures, settings) lives on this device.{isTauri() ? ' Aura also keeps a copy of your songs and pictures in its own folder and a backup of everything each day (the last 14).' : ''}</p>
    {#if held}<p class="note">On this device: {held.days} days · {held.tasks} tasks · {held.entries} foods logged · {held.songs} songs · {held.pictures} Wall pictures.</p>{/if}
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
    <div class="row wrap">
      <button onclick={doCsv} disabled={!!busy}>{busy === 'csv' ? 'Exporting…' : 'Export as spreadsheets (CSV)'}</button>
    </div>
    {#if note}<p class="note strong" aria-live="polite">{note}</p>{/if}
  </section>

  <section>
    <h3>Privacy</h3>
    <div class="field">
      <span class="lbl">Lock the Wall <small>{lock.on ? 'A PIN opens the Wall. It locks again when Aura goes to the background.' : 'Ask for a PIN before the Wall opens'}</small></span>
      <div class="row wrap">
        {#if lock.on}
          <button onclick={() => { pinMode = 'enter'; pinThen = () => { pinMode = 'set'; pinThen = null; }; }}>Change the PIN</button>
          <button onclick={() => { pinMode = 'enter'; pinThen = () => { void lock.clear(); pinMode = null; pinThen = null; }; }}>Remove the lock</button>
        {:else}<button onclick={() => { pinMode = 'set'; pinThen = null; }}>Set a PIN</button>{/if}
      </div>
    </div>
    <div class="field">
      <span class="lbl">Delete everything on this device <small>Every day, task, meal, song, picture and setting here{isTauri() ? ", and Aura's own backup folder" : ''}. It can't be undone. If sync is on, this device stops syncing first: the encrypted copy on the server and your other devices keep their data.</small></span>
      <div class="row wrap">
        <input class="typed" bind:value={wipeTyped} placeholder="Type delete" aria-label="Type delete to confirm" autocomplete="off" />
        {#if wipeTyped.trim().toLowerCase() === 'delete'}<HoldRing label={wiping ? 'Deleting…' : 'Hold to delete everything'} done="Deleted" ms={3000} onhold={wipe} />{/if}
      </div>
    </div>
  </section>
  {#if pinMode}{#key pinMode}<PinPad mode={pinMode} onok={() => { if (pinThen) pinThen(); else pinMode = null; }} oncancel={() => { pinMode = null; pinThen = null; }} />{/key}{/if}

  <SyncPanel />

  <section>
    <h3>Credits</h3>
    <p class="note">Sounds by Romain Raynal (Open Sounds, Modern UI Vol.1). Food values: Indian Nutrient Databank (Vijayakumar et al., 2024); IFCT 2017 (ICMR-NIN); USDA FoodData Central, via TempoLife (tempolife.app), CC BY 4.0. Characters built on MakeHuman (CC0).</p>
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
  .who { flex: 1; display: inline-flex; align-items: center; gap: 8px; color: var(--text); font-size: 14px; }
  .who i { width: 8px; height: 8px; border-radius: 50%; }
  .row.wrap { flex-wrap: wrap; }
  input:not([type=checkbox]) { flex: 1; min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text); font: inherit; }
  .row button, .btn, .close, .backs button { position: relative; display: inline-flex; align-items: center; min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; font-size: 13px; }
  .btn input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .btn:focus-within { outline: 2px solid var(--text); outline-offset: 3px; }
  .row .go:not(:disabled) { background: var(--id); border-color: var(--id); color: var(--on-light); }
  .row button:disabled { opacity: .4; cursor: default; }
  .seg { display: grid; grid-template-columns: 1.4fr 1fr 1fr; border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden; }
  .seg.five { grid-template-columns: repeat(5, 1fr); }
  .seg.two { grid-template-columns: 1fr 1fr; }
  .seg.three { grid-template-columns: repeat(3, 1fr); }
  .seg.two { grid-template-columns: 1fr 1fr; }
  .seg.four { grid-template-columns: repeat(4, 1fr); }
  .fl { font-size: 13px; color: var(--text); }
  .time { width: auto; min-height: 32px; margin-left: auto; padding: 0 8px; }
  .quiet { align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); }
  .theme { display: flex; flex-direction: column; gap: 6px; }
  .tl { display: flex; flex-direction: column; gap: 2px; font-size: 13px; color: var(--text); }
  .tl small { margin: 0; }
  .ok { align-self: center; font-size: 12px; color: var(--text-muted); }
  input[type=range] { accent-color: var(--id); min-height: 0; padding: 0; border: 0; background: none; }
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
  .hint { display: block; color: var(--text-muted); font-size: 12px; margin-top: 4px; }
</style>
