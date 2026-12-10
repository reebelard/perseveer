<script lang="ts">
  /** Enter the Wall's PIN, or set a new one (twice). A forgotten PIN can be cleared after a 30-second wait. */
  import { lock, validPin } from '../lock.svelte';
  import { haptic } from '../platform';
  let { mode = 'enter', onok, oncancel }: { mode?: 'enter' | 'set'; onok: () => void; oncancel: () => void } = $props();
  let pin = $state(''), first = $state<string | null>(null), msg = $state(''), busy = $state(false), wrong = $state(false);
  let forgot = $state<number | null>(null), left = $state(30), timer = 0;
  const title = $derived(mode === 'set' ? (first == null ? 'Choose a PIN for the Wall' : 'Once more, to be sure') : 'The Wall is locked');
  function key(d: string) { if (busy || pin.length >= 8) return; pin += d; msg = ''; wrong = false; if (mode === 'enter' && pin.length >= 4) void tryPin(); }
  async function tryPin() {
    busy = true; const ok = await lock.check(pin); busy = false;
    if (ok) { onok(); return; }
    // keep typing while it could still be a longer PIN; say it's wrong only at 8 or on Enter
    if (pin.length >= 8) { wrong = true; haptic('medium'); msg = 'Not that one.'; pin = ''; }
  }
  async function submit() {
    if (mode === 'enter') { busy = true; const ok = await lock.check(pin); busy = false; if (ok) onok(); else { wrong = true; haptic('medium'); msg = 'Not that one.'; pin = ''; } return; }
    if (!validPin(pin)) { msg = 'Use 4 to 8 digits.'; return; }
    if (first == null) { first = pin; pin = ''; return; }
    if (pin !== first) { msg = "Those didn't match. Start again."; first = null; pin = ''; return; }
    busy = true; await lock.set(pin); busy = false; onok();
  }
  function startForgot() { forgot = Date.now(); left = 30; clearInterval(timer); timer = window.setInterval(() => { left = Math.max(0, 30 - Math.floor((Date.now() - forgot!) / 1000)); if (!left) clearInterval(timer); }, 250); }
  $effect(() => () => clearInterval(timer));
  function onkey(e: KeyboardEvent) { if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') pin = pin.slice(0, -1); else if (e.key === 'Enter') void submit(); else if (e.key === 'Escape') oncancel(); }
</script>
<svelte:window onkeydown={onkey} />
<div class="pin" role="dialog" aria-modal="true" aria-label={title}>
  <p class="label">{title}</p>
  <div class="dots" class:wrong aria-live="polite" aria-label={`${pin.length} digits entered`}>{#each Array(Math.max(4, pin.length)) as _, i (i)}<i class:on={i < pin.length}></i>{/each}</div>
  <p class="msg" aria-live="assertive">{msg}</p>
  <div class="pad">
    {#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d (d)}<button onclick={() => key(d)}>{d}</button>{/each}
    <button class="sm" onclick={() => (pin = pin.slice(0, -1))} aria-label="Delete a digit">⌫</button>
    <button onclick={() => key('0')}>0</button>
    <button class="sm ok" onclick={submit} disabled={pin.length < 4} aria-label="OK">OK</button>
  </div>
  <div class="foot">
    <button class="link" onclick={oncancel}>Cancel</button>
    {#if mode === 'enter'}
      {#if forgot == null}<button class="link" onclick={startForgot}>Forgot it?</button>
      {:else if left > 0}<span class="note">Taking the lock off in {left} s. Your pictures stay.</span>
      {:else}<button class="link" onclick={async () => { await lock.clear(); onok(); }}>Take the lock off</button>{/if}
    {/if}
  </div>
</div>
<style>
  .pin { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-4); background: rgba(10,9,8,.99); animation: arrive 260ms var(--ease-attack) both; }
  @keyframes arrive { from { opacity: 0; } }
  .dots { display: flex; gap: 12px; height: 14px; }
  .dots i { width: 12px; height: 12px; border-radius: 50%; border: 1px solid var(--line-strong); transition: background 120ms; }
  .dots i.on { background: var(--id); border-color: var(--id); }
  .dots.wrong { animation: shake 320ms var(--ease-attack); }
  @keyframes shake { 25% { transform: translateX(-8px); } 50% { transform: translateX(6px); } 75% { transform: translateX(-3px); } }
  .msg { min-height: 18px; margin: 0; font-size: 13px; color: var(--text-secondary); }
  .pad { display: grid; grid-template-columns: repeat(3, 72px); gap: 12px; }
  .pad button { height: 64px; border-radius: 50%; border: 1px solid var(--line); background: rgba(26,23,20,.9); color: var(--text); font-size: 24px; cursor: pointer; font-variant-numeric: tabular-nums; }
  .pad .sm { font-size: 15px; }
  .pad .ok:not(:disabled) { border-color: var(--id); }
  .pad button:disabled { opacity: .35; cursor: default; }
  .pad button:active { transform: scale(.94); }
  .foot { display: flex; gap: var(--space-4); align-items: center; min-height: 40px; }
  .link { border: 0; background: none; color: var(--text-muted); cursor: pointer; font-size: 13px; text-decoration: underline; text-underline-offset: 3px; }
  .note { font-size: 13px; color: var(--text-muted); }
  @media (hover: hover) { .pad button:not(:disabled):hover { border-color: var(--line-strong); } .link:hover { color: var(--text); } }
  @media (prefers-reduced-motion: reduce) { .dots.wrong { animation: none; } }
</style>
