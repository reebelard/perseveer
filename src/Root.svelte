<script lang="ts">
  /**
   * Crash recovery: if any part of the interface fails, Aura shows a calm screen instead of breaking,
   * and reopening puts you back where you were (every change is saved the moment you make it).
   */
  import App from './App.svelte';
  function reopen() { location.reload(); }
</script>
<svelte:boundary onerror={(e) => console.error('Aura recovered from an error', e)}>
  <App />
  {#snippet failed()}
    <div class="crash" role="alert">
      <p class="label">Something went wrong</p>
      <h1>Your day is safe.</h1>
      <p>Everything you logged was saved the moment you did it. Reopen to carry on where you were.</p>
      <button onclick={reopen}>Reopen</button>
    </div>
  {/snippet}
</svelte:boundary>
<style>
  .crash { position: fixed; inset: 0; display: grid; place-content: center; gap: 12px; padding: 24px; text-align: center; background: #070706; }
  h1 { margin: 0; font: 600 44px/1 var(--display); color: var(--text-bright); }
  p { margin: 0; color: var(--text-secondary); max-width: 420px; }
  button { justify-self: center; margin-top: 8px; min-height: 44px; padding: 0 22px; border-radius: var(--radius-sm); border: 1px solid var(--id, #e8c48c); background: none; color: var(--text); cursor: pointer; }
</style>
