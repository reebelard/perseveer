<script lang="ts">
  /** Frame rate and frame time, live. Switched on in Settings for checking smoothness by hand. */
  import { onMount } from 'svelte';
  import { frameStats, renderPrefs, PRESETS } from '../world/render';
  let s = $state<ReturnType<typeof frameStats.read>>(null);
  onMount(() => { const t = setInterval(() => (s = frameStats.read()), 500); return () => clearInterval(t); });
</script>
<div class="perf" aria-hidden="true">
  {#if s}
    <b>{s.fps.toFixed(0)} fps</b> · {s.avg.toFixed(1)} ms avg · p95 {s.p95.toFixed(1)} · worst {s.worst.toFixed(0)} · {PRESETS[renderPrefs.preset].label} · {frameStats.lines} lines
  {:else}measuring…{/if}
</div>
<style>
  .perf { position: fixed; left: 8px; top: 8px; z-index: 60; padding: 4px 8px; border-radius: 4px; background: rgba(5,5,4,.78); color: var(--text-secondary); font: 11px/1.4 ui-monospace, monospace; pointer-events: none; font-variant-numeric: tabular-nums; }
  b { color: var(--text); font-weight: 500; }
</style>
