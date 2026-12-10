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
  .add { display: flex; gap: 6px; }
  input { flex: 1; min-height: 44px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; }
  input::placeholder { color: var(--text-muted); }
  .kind { display: flex; border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden; }
  .kind button { border: 0; background: rgba(13,12,11,.62); color: var(--text-muted); padding: 0 12px; cursor: pointer; font-size: 13px; }
  .kind button[aria-pressed='true'] { background: var(--surface-raised); color: var(--text); }
  .go { min-width: 56px; border-radius: var(--radius-sm); border: 1px solid var(--id); background: transparent; color: var(--text); cursor: pointer; font-weight: 500; transition: background 180ms var(--ease-attack), opacity 180ms; }
  @media (hover: hover) {
    input { transition: border-color var(--hover-t) var(--ease-attack); } input:hover { border-color: var(--line-strong); }
    .kind button { transition: color var(--hover-t), background-color var(--hover-t); } .kind button:hover { color: var(--text); }
    .go:not(:disabled):hover { background: var(--id); color: var(--on-light); }
  }
  .go:not(:disabled):active, .kind button:active { transform: scale(.97); }
  .rep { width: 44px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text-muted); cursor: pointer; font-size: 17px; }
  @media (hover: hover) { .rep:hover { color: var(--text); border-color: var(--line-strong); } }
  .go:disabled { opacity: .35; border-color: var(--line); cursor: default; }
</style>
