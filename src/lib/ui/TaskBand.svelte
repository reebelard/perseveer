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
    <span class="t">{task.title}{#if task.at}<small class="at" title={'Reminder at ' + task.at}>{task.at}</small>{/if}{#if task.routine}<small class="rt" title={streak ? `${streak.current} ${streak.unit} in a row` : 'Repeats'}>↻{streak && streak.current ? ' ' + streak.current : ''}</small>{/if}</span>{#if task.note}<span class="nt">{task.note}</span>{/if}{#if task.kind === 'extra'}<small>extra</small>{/if}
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
  .band { position: relative; overflow: hidden; flex: 1; display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); min-height: 40px; padding: 0 var(--space-3); font-size: 15px;
    border-radius: var(--radius-sm); border: 1px solid var(--line); color: var(--text-secondary); text-align: left; cursor: pointer; -webkit-touch-callout: none; user-select: none;
    background: linear-gradient(100deg, var(--id) 0 48%, rgba(13,12,11,.62) 52% 100%) 100% 0 / 220% 100% no-repeat;
    transition: background-position 520ms var(--ease-attack), color 320ms var(--ease-attack), border-color var(--hover-t) var(--ease-attack), transform var(--hover-t) var(--ease-attack), box-shadow var(--hover-t) var(--ease-attack); }
  /* a sweep of light across the band on hover */
  .band::after { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0;
    background: linear-gradient(100deg, transparent 30%, rgba(243,230,207,.07) 50%, transparent 70%) -120% 0 / 60% 100% no-repeat;
    transition: opacity 200ms; }
  .band:disabled { cursor: default; }
  .band.extra { border-style: dashed; }
  .band[aria-pressed='true'] { background-position: 0 0; color: var(--on-light); border-color: var(--id); }
  .band small { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); transition: color 320ms; }
  .band[aria-pressed='true'] small { color: var(--on-light); }
  .t { overflow-wrap: anywhere; }
  .band { flex-wrap: wrap; row-gap: 0; }
  .nt { order: 3; flex-basis: 100%; margin: -6px 0 8px; font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .band[aria-pressed='true'] .nt { color: var(--on-light); opacity: .7; }
  .at { margin-left: 8px; font-size: 11px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .band[aria-pressed='true'] .at { color: var(--on-light); opacity: .75; }
  .rt { margin-left: 8px; font-size: 11px; letter-spacing: .04em; color: var(--text-muted); white-space: nowrap; }
  .band[aria-pressed='true'] .rt { color: var(--on-light); opacity: .75; }
  /* part of an amount: a line along the bottom that fills, the band itself fills only when it's done */
  .amt { position: absolute; left: 0; bottom: 0; height: 3px; background: var(--id); border-radius: 0 2px 2px 0; transition: width 420ms var(--ease-attack); }
  .chip { min-width: 64px; padding: 0 10px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font-size: 13px; font-variant-numeric: tabular-nums; cursor: pointer; white-space: nowrap; }
  .chip span { color: var(--text-muted); font-size: 11px; }
  @media (hover: hover) { .chip:hover { border-color: var(--line-strong); } }
  .chip:active { transform: scale(.97); }
  /* a finger needs a little more height than a pointer */
  @media (pointer: coarse) { .band { min-height: 44px; } .x { display: none; } .reveal .x { display: block; } }
  .x { width: 34px; border: 1px solid transparent; background: none; color: var(--text-muted); border-radius: var(--radius-sm); cursor: pointer; opacity: 0; transition: opacity 180ms; font-size: 18px; }
  .x:focus-visible, .reveal .x { opacity: 1; }
  @media (hover: hover) {
    .row:hover .x { opacity: 1; }
    .x:hover { border-color: var(--line); color: var(--text); }
    .band:not(:disabled):hover { border-color: var(--line-strong); color: var(--text); transform: translateY(-1px); box-shadow: 0 6px 18px -10px rgba(0,0,0,.8); }
    .band[aria-pressed='true']:not(:disabled):hover { color: var(--on-light); border-color: var(--id); box-shadow: 0 6px 22px -10px var(--id); }
    .band:not(:disabled):hover::after { opacity: 1; animation: sweep 900ms var(--ease-release) forwards; }
  }
  @keyframes sweep { to { background-position: 220% 0; } }
  .band:not(:disabled):active { transform: scale(.985); transition-duration: 80ms; }
</style>
