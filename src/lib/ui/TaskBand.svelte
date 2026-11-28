<script lang="ts">
  import type { Task } from '../db';
  let { task, ontoggle, onremove, editable = true }: { task: Task; ontoggle?: () => void; onremove?: () => void; editable?: boolean } = $props();
</script>
<div class="row" class:done={task.done}>
  <button class="band" class:extra={task.kind === 'extra'} aria-pressed={task.done} onclick={ontoggle} disabled={!ontoggle}>
    <span class="t">{task.title}</span><small>{task.kind}</small>
  </button>
  {#if editable && onremove}
    <button class="x" aria-label={'Remove ' + task.title} onclick={onremove}>×</button>
  {/if}
</div>
<style>
  .row { display: flex; gap: 4px; align-items: stretch; }
  .band { flex: 1; display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); min-height: 46px; padding: 0 var(--space-3);
    border-radius: var(--radius-sm); border: 1px solid var(--line); color: var(--text-secondary); text-align: left; cursor: pointer;
    background: linear-gradient(100deg, var(--id) 0 48%, rgba(13,12,11,.62) 52% 100%) 100% 0 / 220% 100% no-repeat;
    transition: background-position 520ms var(--ease-attack), color 320ms var(--ease-attack), border-color 320ms var(--ease-attack); }
  .band:disabled { cursor: default; }
  .band.extra { border-style: dashed; }
  .band[aria-pressed='true'] { background-position: 0 0; color: var(--on-light); border-color: var(--id); }
  .band small { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); transition: color 320ms; }
  .band[aria-pressed='true'] small { color: var(--on-light); }
  .t { overflow-wrap: anywhere; }
  .x { width: 34px; border: 1px solid transparent; background: none; color: var(--text-muted); border-radius: var(--radius-sm); cursor: pointer; opacity: 0; transition: opacity 180ms; font-size: 18px; }
  .row:hover .x, .x:focus-visible { opacity: 1; }
  .x:hover { border-color: var(--line); color: var(--text); }
</style>
