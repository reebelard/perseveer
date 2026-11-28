<script lang="ts">
  import type { Kind } from '../db';
  let { onadd, placeholder = 'Add a task' }: { onadd: (title: string, kind: Kind) => void; placeholder?: string } = $props();
  let title = $state(''), kind = $state<Kind>('must');
  function submit(e: Event) { e.preventDefault(); if (!title.trim()) return; onadd(title, kind); title = ''; }
</script>
<form class="add" onsubmit={submit}>
  <input bind:value={title} {placeholder} aria-label="Task name" maxlength="80" />
  <div class="kind" role="group" aria-label="Task type">
    <button type="button" aria-pressed={kind === 'must'} onclick={() => (kind = 'must')}>Must</button>
    <button type="button" aria-pressed={kind === 'extra'} onclick={() => (kind = 'extra')}>Extra</button>
  </div>
</form>
<style>
  .add { display: flex; gap: 6px; }
  input { flex: 1; min-height: 44px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; }
  input::placeholder { color: var(--text-muted); }
  .kind { display: flex; border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden; }
  .kind button { border: 0; background: rgba(13,12,11,.62); color: var(--text-muted); padding: 0 12px; cursor: pointer; font-size: 13px; }
  .kind button[aria-pressed='true'] { background: var(--surface-raised); color: var(--text); }
</style>
