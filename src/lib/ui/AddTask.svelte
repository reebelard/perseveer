<script lang="ts">
  import type { Kind } from '../db';
  let { onadd, onrepeat, placeholder = 'Add a task', title = $bindable('') }: { onadd: (title: string, kind: Kind) => void; onrepeat?: (title: string, kind: Kind) => void; placeholder?: string; title?: string } = $props();
  let kind = $state<Kind>('must');
  function submit(e: Event) { e.preventDefault(); if (!title.trim()) return; onadd(title, kind); title = ''; }
</script>
<form class="add" onsubmit={submit}>
  <input bind:value={title} {placeholder} aria-label="Task name" maxlength="80" />
  <div class="kind" role="group" aria-label="Task type">
    <button type="button" aria-pressed={kind === 'must'} onclick={() => (kind = 'must')}>Must</button>
    <button type="button" aria-pressed={kind === 'extra'} onclick={() => (kind = 'extra')}>Extra</button>
  </div>
  {#if onrepeat}<button class="rep" type="button" onclick={() => { onrepeat(title.trim(), kind); title = ''; }} aria-label="Make it repeat, or a habit" title="Repeat or habit">↻</button>{/if}
  <button class="go" type="submit" disabled={!title.trim()} aria-label="Add task">Add</button>
</form>
<style>
  /* Ledge and Light: writing on a line, not in a box; the kind is a word you tap, lit by the sky */
  .add { display: flex; gap: 4px; align-items: stretch; border-bottom: 1px solid var(--line); }
  input { flex: 1; min-width: 0; min-height: 48px; padding: 0 2px; border: 0; border-radius: 0; background: none; color: var(--text); font: inherit; font-size: 16px; }
  input::placeholder { color: var(--text-muted); }
  input:focus { outline: none; } .add:focus-within { border-bottom-color: var(--sky); }
  .kind { display: flex; gap: 2px; }
  .kind button { border: 0; background: none; color: var(--text-muted); padding: 0 8px; cursor: pointer; font: 500 11px var(--body); letter-spacing: .12em; text-transform: uppercase; }
  .kind button[aria-pressed='true'] { color: var(--sky); }
  .go { min-width: 48px; border: 0; border-radius: 0; background: transparent; color: var(--sky); cursor: pointer; font: 600 16px var(--display); letter-spacing: .04em; transition: opacity 180ms; }
  .go:disabled { opacity: .35; }
  @media (hover: hover) {
    .kind button { transition: color var(--hover-t), background-color var(--hover-t); } .kind button:hover { color: var(--text); }
    .go:not(:disabled):hover { color: var(--text-bright); }
  }
  .go:not(:disabled):active, .kind button:active { transform: scale(.97); }
  .rep { width: 40px; border: 0; border-radius: 0; background: none; color: var(--text-muted); cursor: pointer; font-size: 17px; }
  @media (hover: hover) { .rep:hover { color: var(--text); border-color: var(--line-strong); } }
  .go:disabled { opacity: .35; border-color: var(--line); cursor: default; }
</style>
