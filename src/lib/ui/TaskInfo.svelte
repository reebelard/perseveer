<script lang="ts">
  /** A task's note and its reminder time. */
  import { untrack } from 'svelte';
  import type { Task } from '../db';
  import { canNotify } from '../reminders';
  let { task, onsave, onclose }: { task: Task; onsave: (info: { note?: string; at?: string }) => void; onclose: () => void } = $props();
  let note = $state(untrack(() => task.note ?? '')), at = $state(untrack(() => task.at ?? ''));
  async function save(e: Event) { e.preventDefault(); if (at) await canNotify(true); onsave({ note, at }); onclose(); }
</script>
<form class="info" onsubmit={save}>
  <textarea bind:value={note} rows="2" maxlength="280" placeholder="A note" aria-label={'Note for ' + task.title}></textarea>
  <div class="row">
    <label>Remind me at <input type="time" bind:value={at} /></label>
    {#if at}<button type="button" class="clear" onclick={() => (at = '')}>No reminder</button>{/if}
    <button class="ok">Save</button>
  </div>
</form>
<style>
  .info { display: flex; flex-direction: column; gap: 6px; padding: 6px 0 2px; }
  textarea { resize: vertical; min-height: 44px; padding: 8px var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; font-size: 14px; }
  .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  label { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); flex: 1; }
  input { min-height: 38px; padding: 0 8px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; color-scheme: dark; }
  button { min-height: 38px; padding: 0 14px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  .ok { border-color: var(--id); color: var(--text); }
  @media (hover: hover) { .ok:hover { background: var(--id); color: var(--on-light); } .clear:hover { color: var(--text); } }
</style>
