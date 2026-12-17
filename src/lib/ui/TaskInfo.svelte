<script lang="ts">
  /** A task's note and its reminder time. */
  import { untrack } from 'svelte';
  import type { Task } from '../db';
  import { canNotify } from '../reminders';
  import { goals } from '../goalsStore.svelte';
  let { task, onsave, onclose }: { task: Task; onsave: (info: { note?: string; at?: string; exp?: string }) => void; onclose: () => void } = $props();
  let note = $state(untrack(() => task.note ?? '')), at = $state(untrack(() => task.at ?? '')), exp = $state(untrack(() => task.exp ?? ''));
  async function save(e: Event) { e.preventDefault(); if (at) await canNotify(true); onsave({ note, at, exp }); onclose(); }
</script>
<form class="info" onsubmit={save}>
  <textarea bind:value={note} rows="2" maxlength="280" placeholder="A note" aria-label={'Note for ' + task.title}></textarea>
  <div class="row">
    <label>Remind me at <input type="time" bind:value={at} /></label>
    {#if at}<button type="button" class="clear" onclick={() => (at = '')}>No reminder</button>{/if}
    <button class="ok">Save</button>
  </div>
  {#if !task.routine && (goals.linkable.length || task.exp)}<label>Serves <select bind:value={exp} aria-label={'Expedition ' + task.title + ' serves'}><option value="">No Expedition</option>{#each goals.linkable as x}<option value={x.id}>{x.title}</option>{/each}{#if task.exp && !goals.linkable.some((x) => x.id === task.exp)}<option value={task.exp}>{goals.expOf(task.exp)?.title ?? 'An ended Expedition'}</option>{/if}</select></label>{/if}
</form>
<style>
  .info { display: flex; flex-direction: column; gap: 6px; padding: 6px 0 2px; }
  textarea { resize: vertical; min-height: 44px; padding: 8px var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; font-size: 14px; }
  .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  label { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); flex: 1; }
  select { flex: 1; min-height: 38px; padding: 0 8px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; font-size: 14px; color-scheme: dark; }
  input { min-height: 38px; padding: 0 8px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; color-scheme: dark; }
  button { min-height: 38px; padding: 0 14px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  .ok { border-color: var(--id); color: var(--text); }
  @media (hover: hover) { .ok:hover { background: var(--id); color: var(--on-light); } .clear:hover { color: var(--text); } }
</style>
