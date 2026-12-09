<script lang="ts">
  /**
   * Settings → Sync. Off: a passphrase (typed, or made here) turns it on. On: when it last ran, how much is
   * synced, and the rare question (a mass deletion) it won't answer by itself.
   */
  import { sync, prepare, turnOn, turnOff, syncNow, setServer, DEFAULT_SERVER } from '../sync/sync.svelte';
  import { makePassphrase, strongEnough, type Keys } from '../sync/crypto';
  import { SyncError } from '../sync/engine';

  let pass = $state(''), made = $state(false), step = $state<'idle' | 'keying' | 'fresh' | 'starting'>('idle'), err = $state('');
  let ready: { m: Uint8Array; k: Keys } | null = null, server = $state(sync.server);
  let now = $state(Date.now());
  $effect(() => { const t = setInterval(() => (now = Date.now()), 20_000); return () => clearInterval(t); });

  function ago(t: number) {
    if (!t) return 'not yet';
    const s = Math.max(0, Math.round((now - t) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }
  function make() { pass = makePassphrase(); made = true; err = ''; }
  async function start() {
    err = ''; step = 'keying';
    try {
      if (server !== sync.server) await setServer(server);
      const p = await prepare(pass); ready = p;
      if (p.fresh) { step = 'fresh'; return; } // nothing stored under it yet: make sure that's meant
      await begin();
    } catch (e) { err = e instanceof SyncError ? e.message : 'Could not reach the sync server.'; step = 'idle'; }
  }
  async function begin() {
    if (!ready) return; step = 'starting';
    await turnOn(ready); ready = null; pass = ''; made = false; step = 'idle';
  }
</script>

<section>
  <h3>Sync</h3>
  {#if !sync.on}
    <p class="note">Keeps your phone and laptop the same: tasks, food, days, songs, Wall pictures and your won days' stills. Everything is locked on this device with your passphrase before it leaves. The server can't read it.</p>
    <div class="field">
      <label for="syncp">Passphrase <small>the same one on each device</small></label>
      <div class="row">
        <input id="syncp" bind:value={pass} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="At least 16 characters" disabled={step !== 'idle'} oninput={() => { made = false; err = ''; }} />
        <button onclick={make} disabled={step !== 'idle'}>Make one</button>
      </div>
      {#if made}<p class="note strong">Keep it somewhere safe, like your password manager, and type it on your other device. If it's lost, everything stays on your devices, but the synced copy can't be opened.</p>{/if}
    </div>
    {#if !DEFAULT_SERVER}
      <div class="field">
        <label for="syncs">Sync server <small>its address, until it's built in</small></label>
        <input id="syncs" bind:value={server} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…workers.dev" disabled={step !== 'idle'} />
      </div>
    {/if}
    {#if step === 'fresh'}
      <div class="ask" role="alert">
        <p>Nothing is synced under this passphrase yet. If this is your first device, start here. If your other device already syncs, check this one for a typo.</p>
        <div class="row"><button class="go" onclick={begin}>Start with this device</button><button onclick={() => { step = 'idle'; ready = null; }}>Retype it</button></div>
      </div>
    {:else}
      <div class="row">
        <button class="go" onclick={start} disabled={step !== 'idle' || !strongEnough(pass) || !(server || DEFAULT_SERVER)}>
          {step === 'keying' ? 'Making your key…' : step === 'starting' ? 'Syncing…' : 'Turn on sync'}
        </button>
      </div>
    {/if}
    {#if err}<p class="note strong" aria-live="polite">{err}</p>{/if}
  {:else}
    <p class="status" aria-live="polite">
      {#if sync.busy}{sync.progress || 'Syncing…'}
      {:else if sync.error && sync.code !== 'deletes'}{sync.error}
      {:else}On · synced {ago(sync.lastAt)}{sync.total ? ` · ${sync.total.toLocaleString()} items` : ''}{/if}
    </p>
    {#if sync.code === 'deletes'}
      <div class="ask" role="alert">
        <p>{sync.error} That's a lot at once, so sync stopped to check. Was it meant?</p>
        <div class="row"><button class="warn" onclick={() => syncNow({ allowDeletes: true })}>Yes, remove them</button><button onclick={() => (sync.code = '')}>Not now</button></div>
      </div>
    {/if}
    <div class="row wrap">
      <button onclick={() => syncNow()} disabled={sync.busy}>Sync now</button>
      <button onclick={turnOff} disabled={sync.busy}>Turn off on this device</button>
    </div>
    <p class="note">Turning it off keeps everything here and on your other devices; this device just stops syncing.</p>
  {/if}
</section>

<style>
  section { display: flex; flex-direction: column; gap: 10px; padding-top: var(--space-3); border-top: 1px solid var(--line); }
  h3 { margin: 0; font: 600 15px var(--display); letter-spacing: .04em; color: var(--text-secondary); text-transform: uppercase; }
  .field { display: flex; flex-direction: column; gap: 8px; }
  label { font-size: 13px; color: var(--text-secondary); }
  small { color: var(--text-muted); font-size: 12px; margin-left: 4px; }
  .row { display: flex; gap: 6px; }
  .row.wrap { flex-wrap: wrap; }
  input { flex: 1; min-width: 0; min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text); font: inherit; letter-spacing: .02em; }
  button { position: relative; display: inline-flex; align-items: center; min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; font-size: 13px; white-space: nowrap; }
  button:disabled { opacity: .4; cursor: default; }
  .go:not(:disabled) { background: var(--id); border-color: var(--id); color: var(--on-light); }
  .warn { border-color: var(--won-text); color: var(--won-text); }
  .note { margin: 0; font-size: 12px; color: var(--text-muted); }
  .note.strong { color: var(--text-secondary); }
  .status { margin: 0; font-size: 14px; color: var(--text); font-variant-numeric: tabular-nums; }
  .ask { display: flex; flex-direction: column; gap: 8px; padding: var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.5); }
  .ask p { margin: 0; font-size: 13px; color: var(--text-secondary); }
  @media (hover: hover) { button:not(:disabled):hover { border-color: var(--id); color: var(--text); } input:hover { border-color: var(--line-strong); } }
  button:active { transform: scale(.97); }
</style>
