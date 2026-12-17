<script lang="ts">
  import type { Task } from '../db';
  import { haptic } from '../platform';
  import { share, fmtAmount } from '../routines';
  let { task, ontoggle, onremove, onamount, oninfo, streak, editable = true }: { task: Task; ontoggle?: () => void; onremove?: () => void; onamount?: () => void; oninfo?: () => void;
    streak?: { current: number; unit: 'days' | 'weeks' }; editable?: boolean } = $props();
  const part = $derived(task.target != null && !task.done ? share(task) : 0);
  /* touch: a long press reveals remove (the phone's answer to hover) */
  let reveal = $state(false), timer = 0, long = false;
  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' || !onremove || !editable) return;
    long = false; clearTimeout(timer);
    timer = window.setTimeout(() => { long = true; reveal = true; haptic(); setTimeout(() => (reveal = false), 3500); }, 450);
  }
  const up = () => clearTimeout(timer);
  function click() { if (long) { long = false; return; } ontoggle?.(); }
</script>
<div class="row" class:done={task.done} class:reveal>
  <button class="band" class:extra={task.kind === 'extra'} aria-pressed={task.done} onclick={click} disabled={!ontoggle}
    onpointerdown={down} onpointerup={up} onpointerleave={up} onpointercancel={up} oncontextmenu={(e) => { if (long) e.preventDefault(); }}>
    <span class="tick" aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16"><path class="box" d="M2.2 3.1 13.6 2.4 13.1 13.7 2.6 13.2Z"/><path class="ck" d="M4.4 8.6 7 11.1 12.2 4.6"/></svg></span><span class="t">{task.title}{#if task.at}<small class="at" title={'Reminder at ' + task.at}>{task.at}</small>{/if}{#if task.routine}<small class="rt" title={streak ? `${streak.current} ${streak.unit} in a row` : 'Repeats'}>↻{streak && streak.current ? ' ' + streak.current : ''}</small>{/if}</span>{#if task.note}<span class="nt">{task.note}</span>{/if}{#if task.kind === 'extra'}<small>extra</small>{/if}
    {#if part > 0}<i class="amt" style:width={part * 100 + '%'} aria-hidden="true"></i>{/if}
  </button>
  {#if task.target != null && onamount}
    <button class="chip" onclick={onamount} aria-label={`Log part of ${task.title}: ${fmtAmount(task.got ?? 0)} of ${fmtAmount(task.target)} ${task.unit ?? ''}`}>{fmtAmount(task.got ?? 0)}<span>/{fmtAmount(task.target)} {task.unit}</span></button>
  {/if}
  {#if editable && oninfo}
    <button class="x" aria-label={'Note and reminder for ' + task.title} onclick={oninfo}>⋯</button>
  {/if}
  {#if editable && onremove}
    <button class="x" aria-label={'Remove ' + task.title} onclick={onremove}>×</button>
  {/if}
</div>
<style>
  .row { display: flex; gap: 4px; align-items: stretch; }
  /* Ledge and Light: a row on a hairline, not a box; an ink tick on the strong left edge that the sky's light fills */
  .band { position: relative; overflow: hidden; flex: 1; display: flex; justify-content: flex-start; align-items: center; gap: 12px; min-height: 46px; padding: 0 2px; font-size: 16px;
    border: 0; border-bottom: 1px solid rgba(255,236,210,.07); border-radius: 0; color: var(--text-secondary); text-align: left; cursor: pointer; -webkit-touch-callout: none; user-select: none; background: none;
    transition: color 320ms var(--ease-attack); }
  .band > small { margin-left: auto; }
  .tick { flex: none; width: 18px; height: 18px; display: grid; place-items: center; }
  .tick .box { fill: none; stroke: var(--text-muted); stroke-width: 1.3; stroke-linejoin: round; transition: stroke 320ms, fill 420ms var(--ease-attack); }
  .tick .ck { fill: none; stroke: var(--ink); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 14; stroke-dashoffset: 14; transition: stroke-dashoffset 360ms var(--ease-attack) 80ms; }
  .band.extra .tick .box { stroke-dasharray: 2.2 2.2; }
  .band[aria-pressed='true'] .tick .box { stroke: var(--sky); fill: var(--sky); filter: drop-shadow(0 0 5px var(--sky-dim)); }
  .band[aria-pressed='true'] .tick .ck { stroke-dashoffset: 0; }
  .band[aria-pressed='true'] .t { color: var(--text-muted); text-decoration: line-through; text-decoration-color: var(--sky-dim); text-decoration-thickness: 1px; }
  .band::after { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0;
    background: linear-gradient(100deg, transparent 30%, rgba(243,230,207,.07) 50%, transparent 70%) -120% 0 / 60% 100% no-repeat;
    transition: opacity 200ms; }
  .band:disabled { cursor: default; }
  .band.extra { border-style: dashed; }
  .band small { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); transition: color 320ms; }
  .t { overflow-wrap: anywhere; }
  .band { flex-wrap: wrap; row-gap: 0; }
  .nt { order: 3; flex-basis: 100%; margin: -8px 0 8px 30px; font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .at { margin-left: 8px; font-size: 11px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .rt { margin-left: 8px; font-size: 11px; letter-spacing: .04em; color: var(--text-muted); white-space: nowrap; }
  /* part of an amount: a line along the bottom that fills, the band itself fills only when it's done */
  .amt { position: absolute; left: 0; bottom: -1px; height: 1px; background: var(--sky); box-shadow: 0 0 6px var(--sky-dim); border-radius: 0; transition: width 420ms var(--ease-attack); }
  .chip { min-width: 64px; padding: 0 10px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font-size: 13px; font-variant-numeric: tabular-nums; cursor: pointer; white-space: nowrap; }
  .chip span { color: var(--text-muted); font-size: 11px; }
  @media (hover: hover) { .chip:hover { border-color: var(--line-strong); } }
  .chip:active { transform: scale(.97); }
  /* a finger needs a little more height than a pointer */
  @media (pointer: coarse) { .band { min-height: 48px; } .x { display: none; } .reveal .x { display: block; } }
  .x { width: 34px; border: 1px solid transparent; background: none; color: var(--text-muted); border-radius: var(--radius-sm); cursor: pointer; opacity: 0; transition: opacity 180ms; font-size: 18px; }
  .x:focus-visible, .reveal .x { opacity: 1; }
  @media (hover: hover) {
    .row:hover .x { opacity: 1; }
    .x:hover { border-color: var(--line); color: var(--text); }
    .band:not(:disabled):hover { color: var(--text); }
    .band:not(:disabled):hover .tick .box { stroke: var(--sky); }
    .band:not(:disabled):hover::after { opacity: 1; animation: sweep 900ms var(--ease-release) forwards; }
  }
  @keyframes sweep { to { background-position: 220% 0; } }
  .band:not(:disabled):active { transform: scale(.985); transition-duration: 80ms; }
</style>
