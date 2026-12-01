<script lang="ts">
  /**
   * Day One: start a new run. A quiet control, deliberate by design: press and hold for 1.5 s. Nothing is
   * deleted; past runs and the best streak stay in Days.
   */
  import HoldRing from './HoldRing.svelte';
  import { app } from '../state.svelte';
  let { onstart, compact = false }: { onstart: () => void; compact?: boolean } = $props();
  let n = $state(0); // remount the ring after each use, so it can be held again
</script>

<div class="dayone" class:compact title="Press and hold to start a new run. Your history stays.">
  {#key n}<HoldRing label={app.dayOneName} done="Back." ms={1500} onhold={() => { onstart(); setTimeout(() => n++, 1600); }} />{/key}
</div>

<style>
  .dayone { pointer-events: auto; display: inline-flex; opacity: .62; transition: opacity var(--hover-t) var(--ease-attack); }
  .dayone:hover, .dayone:focus-within { opacity: 1; }
  .dayone :global(.hold) { padding: 2px 6px 2px 0; color: var(--text-secondary); font-size: 12px; letter-spacing: .06em; text-transform: uppercase; }
  .dayone :global(.hold svg) { width: 30px; height: 30px; }
  .compact :global(.hold) { font-size: 11px; }
</style>
