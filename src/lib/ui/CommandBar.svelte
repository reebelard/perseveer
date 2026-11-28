<script lang="ts">
  /**
   * The command bar (Ctrl/⌘ K or /). Type what you want in plain words; it says what it understood before
   * you press Enter, then does it and says what happened.
   */
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { interpret, EXAMPLES, type Intent } from '../commands';
  import { attack, dur } from '../motion';

  let { run, describe, onclose }: { run: (i: Intent) => Promise<string>; describe: (i: Intent) => string; onclose: () => void } = $props();
  let q = $state(''), out = $state(''), busy = $state(false), input: HTMLInputElement;
  const intent = $derived(interpret(q));
  const hint = $derived(q.trim() ? (intent.kind === 'none' ? 'Not sure what that means yet.' : describe(intent)) : '');
  const ideas = $derived(q.trim() ? EXAMPLES.filter((e) => e.startsWith(q.toLowerCase()) && e !== q.toLowerCase()).slice(0, 4) : EXAMPLES.slice(0, 6));
  async function go(e: Event) {
    e.preventDefault(); if (busy || intent.kind === 'none') return;
    busy = true; out = await run(intent); busy = false; q = '';
    if (!out) onclose();
  }
  onMount(() => input.focus());
  const SHORTCUTS = [['Ctrl K', 'this bar'], ['1 2 3', 'Day, Food, Days'], ['N', 'new task'], ['F', 'log food'], ['T', 'set tomorrow'], ['W', 'wall'], ['M', 'music'], ['[ ]', 'previous, next song']];
</script>

<div class="cmd" role="dialog" aria-modal="true" aria-label="Command bar" transition:fade={{ duration: dur(160) }}>
  <button class="scrim" aria-label="Close" onclick={onclose}></button>
  <form class="box" onsubmit={go} in:fly={{ y: -10, duration: dur(320), easing: attack }}>
    <input bind:this={input} bind:value={q} placeholder="log 2 roti and dal · complete reading · next song · focus 90" aria-label="Command" autocomplete="off" spellcheck="false"
      onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onclose(); } if (e.key === 'Tab' && ideas[0]) { e.preventDefault(); q = ideas[0]; } }} />
    {#if hint}<p class="hint" class:none={intent.kind === 'none'}>{hint}{#if intent.kind !== 'none'}<kbd>Enter</kbd>{/if}</p>{/if}
    {#if out}<p class="out" aria-live="polite">{out}</p>{/if}
    {#if ideas.length}
      <div class="ideas">{#each ideas as i (i)}<button type="button" onclick={() => { q = i; input.focus(); }}>{i}</button>{/each}</div>
    {/if}
    {#if !q.trim()}
      <dl class="keys">{#each SHORTCUTS as [k, v] (k)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl>
    {/if}
  </form>
</div>

<style>
  .cmd { position: fixed; inset: 0; z-index: 50; display: flex; justify-content: center; align-items: flex-start; padding-top: 16vh; }
  .scrim { position: absolute; inset: 0; border: 0; background: rgba(5,5,4,.55); cursor: default; }
  .box { position: relative; width: min(600px, calc(100vw - 32px)); display: flex; flex-direction: column; gap: 10px; padding: var(--space-4); border-radius: var(--radius-md); background: rgba(22,20,17,.97); border: 1px solid var(--line-strong); box-shadow: 0 30px 80px -20px #000; }
  input { min-height: 48px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(10,9,8,.9); color: var(--text); font: 400 17px var(--body); width: 100%; }
  input:focus { outline: none; border-color: var(--id); }
  .hint { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--text); }
  .hint.none { color: var(--text-muted); }
  kbd { margin-left: auto; font: 11px var(--body); color: var(--text-muted); border: 1px solid var(--line); border-radius: 4px; padding: 1px 6px; }
  .out { margin: 0; font-size: 14px; color: var(--won-text); }
  .ideas { display: flex; flex-wrap: wrap; gap: 6px; }
  .ideas button { min-height: 30px; padding: 0 10px; border-radius: var(--radius-full); border: 1px solid var(--line); background: none; color: var(--text-secondary); font-size: 12px; cursor: pointer; }
  .keys { margin: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px 12px; border-top: 1px solid var(--line); padding-top: 10px; }
  .keys div { display: flex; flex-direction: column; gap: 2px; }
  dt { font-size: 11px; color: var(--text); letter-spacing: .04em; }
  dd { margin: 0; font-size: 11px; color: var(--text-muted); }
  @media (hover: hover) { .ideas button:hover { border-color: var(--id); color: var(--text); } }
  @media (max-width: 560px) { .keys { grid-template-columns: repeat(2, 1fr); } .cmd { padding-top: 8vh; } }
</style>
