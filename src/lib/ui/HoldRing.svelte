<script lang="ts">
  /** Press and hold to commit. Releasing early lets the ring fall back. */
  let { label, done = 'Done', ms = 1500, onhold, onprogress, big = false }: { label: string; done?: string; ms?: number; onhold: () => void; onprogress?: (p: number) => void; big?: boolean } = $props();
  let p = $state(0), committed = $state(false), t0 = 0, raf = 0, timer = 0;
  const C = 2 * Math.PI * 26;
  function start(e: Event) {
    e.preventDefault(); if (committed) return;
    t0 = performance.now(); cancelAnimationFrame(raf); clearTimeout(timer);
    // the commit is time-based so a slow frame rate can never make a full hold fall short
    timer = window.setTimeout(commit, ms);
    const tick = (now: number) => { if (committed) return; p = Math.min(0.999, (now - t0) / ms); onprogress?.(p); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  }
  function commit() { if (committed) return; committed = true; clearTimeout(timer); cancelAnimationFrame(raf); p = 1; onprogress?.(1); onhold(); }
  function stop() {
    if (committed) return;
    if (t0 && performance.now() - t0 >= ms) { commit(); return; } // held the full time even if a timer ran late
    t0 = 0; clearTimeout(timer); cancelAnimationFrame(raf); const from = p, s = performance.now();
    const back = (now: number) => { p = Math.max(0, from * (1 - (now - s) / 240)); onprogress?.(p); if (p > 0) raf = requestAnimationFrame(back); }; raf = requestAnimationFrame(back); }
</script>
<button class="hold" class:big aria-label={committed ? done : label}
  onpointerdown={start} onpointerup={stop} onpointerleave={stop} onpointercancel={stop}
  onkeydown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); }}
  onkeyup={(e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }}>
  <svg viewBox="0 0 60 60" aria-hidden="true"><circle class="track" cx="30" cy="30" r="26" /><circle class="arc" cx="30" cy="30" r="26" style:stroke-dashoffset={C * (1 - p)} style:stroke-dasharray={C} /></svg>
  <span>{committed ? done : label}</span>
</button>
<style>
  .hold { display: flex; align-items: center; gap: var(--space-3); background: none; border: 0; padding: 6px; cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: none; font-weight: 500; }
  svg { width: 56px; height: 56px; transform: rotate(-90deg); }
  .big svg { width: 76px; height: 76px; }
  .big span { font: 600 20px var(--display); letter-spacing: .01em; }
  .track { fill: none; stroke: var(--line); stroke-width: 2; }
  .arc { fill: none; stroke: var(--id); stroke-width: 2.5; stroke-linecap: round; }
</style>
