<script lang="ts">
  /**
   * Goggins mode. The Cookie Jar: wins you've earned, written once, read on hard days. The Accountability Mirror:
   * the truths and goals you'd rather not look at. Both are pasted on the Wall between your pictures.
   */
  import { untrack } from 'svelte';
  import { app } from '../state.svelte';
  let { onclose, start = 'cookieJar' }: { onclose: () => void; start?: 'cookieJar' | 'mirror' } = $props();
  let kind = $state<'cookieJar' | 'mirror'>(untrack(() => start)), text = $state(''), confirm = $state<string | null>(null);
  const COPY = { cookieJar: { name: 'Cookie Jar', hint: 'A win you earned. When the day gets hard, read one.', ph: 'Ran 10 km in the rain at 5 am.' },
    mirror: { name: 'Mirror', hint: 'A hard truth, or a goal. Short and honest.', ph: "I skip runs when I'm tired, not when I'm hurt." } };
  async function add(e: Event) { e.preventDefault(); await app.addNote(kind, text); text = ''; }
  const list = $derived([...app[kind]].reverse());
</script>
<div class="sheet" role="dialog" aria-modal="true" aria-label="Cookie Jar and Mirror">
  <div class="seg" role="tablist">
    <button role="tab" aria-selected={kind === 'cookieJar'} onclick={() => (kind = 'cookieJar')}>Cookie Jar · {app.cookieJar.length}</button>
    <button role="tab" aria-selected={kind === 'mirror'} onclick={() => (kind = 'mirror')}>Mirror · {app.mirror.length}</button>
  </div>
  <p class="hint">{COPY[kind].hint}</p>
  <form onsubmit={add}><textarea bind:value={text} rows="2" maxlength="280" placeholder={COPY[kind].ph} aria-label={'Add to the ' + COPY[kind].name}></textarea><button class="go" disabled={!text.trim()}>Add</button></form>
  {#if list.length}
    <ul>
      {#each list as n (n.id)}
        <li><p>{n.text}</p><small>{new Date(n.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</small>
          {#if confirm === n.id}<button class="rm warn" onclick={() => { void app.removeNote(kind, n.id); confirm = null; }}>Remove it</button>{:else}<button class="rm" onclick={() => (confirm = n.id)} aria-label="Remove">×</button>{/if}</li>
      {/each}
    </ul>
  {:else}<p class="hint">Nothing here yet.</p>{/if}
  <button class="close" onclick={onclose}>Close</button>
</div>
<style>
  .sheet { position: fixed; right: max(3vw, 16px); bottom: max(3vh, 16px); width: min(440px, calc(100vw - 32px)); max-height: calc(100vh - 6vh - 32px); overflow: auto; padding: var(--space-6); border-radius: var(--radius-md);
    background: rgba(26,23,20,.97); border: 1px solid var(--line); display: flex; flex-direction: column; gap: var(--space-3); z-index: 55; animation: arrive 420ms var(--ease-attack) both; }
  @keyframes arrive { from { opacity: 0; transform: translateY(14px); } }
  .seg { display: grid; grid-template-columns: 1fr 1fr; border-bottom: 1px solid var(--line); }
  .seg button { min-height: 40px; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; background: none; color: var(--text-muted); cursor: pointer; font: 600 16px var(--display); }
  .seg button[aria-selected='true'] { color: var(--text); border-bottom-color: var(--id); }
  .hint { margin: 0; color: var(--text-muted); font-size: 13px; }
  form { display: flex; gap: 6px; }
  textarea { flex: 1; resize: vertical; padding: 8px var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; }
  .go { min-width: 64px; border-radius: var(--radius-sm); border: 1px solid var(--id); background: none; color: var(--text); cursor: pointer; }
  .go:disabled { opacity: .35; border-color: var(--line); cursor: default; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  li { position: relative; padding: 10px 40px 10px 12px; border: 1px solid var(--line); border-radius: var(--radius-sm); }
  li p { margin: 0 0 4px; overflow-wrap: anywhere; } li small { color: var(--text-muted); font-size: 11px; }
  .rm { position: absolute; right: 6px; top: 6px; min-width: 28px; height: 28px; border: 1px solid transparent; border-radius: var(--radius-sm); background: none; color: var(--text-muted); cursor: pointer; }
  .rm.warn { border-color: #b4553f; color: var(--text); padding: 0 8px; }
  .close { align-self: flex-end; min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  @media (hover: hover) { .go:not(:disabled):hover { background: var(--id); color: var(--on-light); } .rm:hover { border-color: var(--line); color: var(--text); } }
</style>
