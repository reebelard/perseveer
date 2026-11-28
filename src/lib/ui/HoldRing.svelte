<script lang="ts">
  /** Press and hold to commit. Releasing early lets the ring fall back. */
  let { label, done = 'Done', ms = 1500, onhold }: { label: string; done?: string; ms?: number; onhold: () => void } = $props();
  let p = $state(0), committed = $state(false), t0 = 0, raf = 0;
  const C = 2 * Math.PI * 26;
  function start(e: Event) {
    e.preventDefault(); if (committed) return;
    t0 = performance.now(); cancelAnimationFrame(raf);
    const tick = (now: number) => { p = Math.min(1, (now - t0) / ms); if (p >= 1) { committed = true; onhold(); } else raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  }
  function stop() { if (committed) return; cancelAnimationFrame(raf); const from = p, s = performance.now();
    const back = (now: number) => { p = Math.max(0, from * (1 - (now - s) / 240)); if (p > 0) raf = requestAnimationFrame(back); }; raf = requestAnimationFrame(back); }
</script>
<button class="hold" aria-label={committed ? done : label}
  onpointerdown={start} onpointerup={stop} onpointerleave={stop} onpointercancel={stop}
  onkeydown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); }}
  onkeyup={(e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }}>
  <svg viewBox="0 0 60 60" aria-hidden="true"><circle class="track" cx="30" cy="30" r="26" /><circle class="arc" cx="30" cy="30" r="26" style:stroke-dashoffset={C * (1 - p)} style:stroke-dasharray={C} /></svg>
  <span>{committed ? done : label}</span>
</button>
<style>
  .hold { display: flex; align-items: center; gap: var(--space-3); background: none; border: 0; padding: 6px; cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: none; font-weight: 500; }
  svg { width: 56px; height: 56px; transform: rotate(-90deg); }
  .track { fill: none; stroke: var(--line); stroke-width: 2; }
  .arc { fill: none; stroke: var(--id); stroke-width: 2.5; stroke-linecap: round; }
</style>
