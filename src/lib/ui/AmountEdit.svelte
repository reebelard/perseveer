<script lang="ts">
  /** Log part of an amount in a couple of taps: − and + step by a sensible unit, or type the number. */
  import type { Task } from '../db';
  import { stepOf, fmtAmount } from '../routines';
  let { task, onset, onclose }: { task: Task; onset: (got: number) => void; onclose: () => void } = $props();
  const step = $derived(stepOf(task.unit, task.target ?? 1));
  let typed = $state('');
  $effect(() => { typed = fmtAmount(task.got ?? 0); });
  const bump = (d: number) => onset(Math.max(0, (task.got ?? 0) + d));
  function apply(e?: Event) { e?.preventDefault(); const n = parseFloat(typed.replace(',', '.')); if (Number.isFinite(n) && n !== (task.got ?? 0)) onset(Math.max(0, n)); }
</script>
<form class="amount" onsubmit={(e) => { apply(e); onclose(); }}>
  <button type="button" onclick={() => bump(-step)} aria-label={`Less ${fmtAmount(step)} ${task.unit ?? ''}`} disabled={(task.got ?? 0) <= 0}>−</button>
  <input bind:value={typed} inputmode="decimal" aria-label={`Amount of ${task.title}`} onblur={() => apply()} />
  <button type="button" onclick={() => bump(step)} aria-label={`More ${fmtAmount(step)} ${task.unit ?? ''}`}>+{fmtAmount(step)}</button>
  <span class="of">of {fmtAmount(task.target ?? 0)} {task.unit}</span>
  <button type="submit" class="ok">OK</button>
</form>
<style>
  .amount { display: flex; align-items: center; gap: 6px; padding: 6px 0 2px; }
  button { min-width: 44px; min-height: 40px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font-size: 15px; cursor: pointer; font-variant-numeric: tabular-nums; }
  button:disabled { opacity: .35; cursor: default; }
  input { width: 72px; min-height: 40px; text-align: center; border-radius: var(--radius-sm); border: 1px solid var(--line-strong); background: rgba(13,12,11,.62); color: var(--text); font: inherit; font-variant-numeric: tabular-nums; }
  .of { flex: 1; color: var(--text-muted); font-size: 13px; }
  .ok { border-color: var(--id); }
  @media (hover: hover) { button:not(:disabled):hover { border-color: var(--line-strong); } .ok:hover { background: var(--id); color: var(--on-light); } }
  button:not(:disabled):active { transform: scale(.97); }
</style>
