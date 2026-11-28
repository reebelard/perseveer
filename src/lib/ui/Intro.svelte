<script lang="ts">
  /**
   * The way in. A line of light, a greeting with the real day in it, then the dark splits like a door
   * and the world is already there. Full version once a day (about 2.4 s); after that a short one (about 1.1 s).
   * Any tap, click or key skips straight to the door. If the platform blocks sound until a tap,
   * the intro waits for that tap ("Tap to enter"), so the music fades in as the door opens.
   */
  import { onMount } from 'svelte';
  import { reduced } from '../motion';

  let { name = '', label, colour, short = false, ready, needsTap = false, onopen, ondone }: {
    name?: string; label: string; colour: string; short?: boolean; ready: Promise<void>; needsTap?: boolean;
    onopen: () => void; ondone: () => void;
  } = $props();

  type Stage = 'in' | 'hold' | 'open' | 'gone';
  let stage = $state<Stage>('in');
  let waitTap = $state(false);
  const greeting = $derived(name ? `Welcome, ${name}.` : 'Welcome.');
  const rm = reduced();
  const T = $derived(rm ? { hold: 10, open: 10 } : short ? { hold: 1000, open: 700 } : { hold: 1750, open: 950 });

  let opened = false;
  function open(fast = false) {
    if (opened) return; opened = true;
    stage = 'open'; onopen();
    setTimeout(() => { stage = 'gone'; ondone(); }, rm ? 10 : fast ? 520 : T.open);
  }
  async function proceed() {
    await ready;
    if (needsTap) { waitTap = true; return; }
    open();
  }
  function skip() {
    if (stage === 'open' || stage === 'gone') return;
    // a tap is also the gesture that lets the music start
    if (waitTap || needsTap) { waitTap = false; needsTap = false; }
    ready.then(() => open(true));
  }
  onMount(() => {
    const t = setTimeout(() => { stage = 'hold'; void proceed(); }, T.hold);
    const key = (e: KeyboardEvent) => { if (e.key !== 'Tab') skip(); };
    addEventListener('keydown', key);
    return () => { clearTimeout(t); removeEventListener('keydown', key); };
  });
</script>

{#if stage !== 'gone'}
  <div class="intro" class:short class:open={stage === 'open'} style:--c={colour} role="button" tabindex="-1" aria-label="Enter Perseveer" onpointerdown={skip}>
    <div class="door top"></div>
    <div class="door bottom"></div>
    <div class="line"></div>
    <div class="copy">
      <p class="label">{label}</p>
      <h1>{greeting}</h1>
      <p class="tap" class:on={waitTap}>Tap to enter</p>
    </div>
  </div>
{/if}

<style>
  .intro { position: fixed; inset: 0; z-index: 50; cursor: pointer; overflow: hidden; --open: 950ms; }
  .intro.short { --open: 700ms; }
  .door { position: absolute; left: 0; right: 0; height: 50.5%; background: #050504; transition: transform var(--open) var(--ease-camera); }
  .door.top { top: 0; } .door.bottom { bottom: 0; }
  .open .door.top { transform: translateY(-101%); } .open .door.bottom { transform: translateY(101%); }
  /* the seam of light the door opens along */
  .line { position: absolute; left: 50%; top: 50%; height: 1px; width: 0; transform: translateX(-50%); z-index: 1;
    background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--c) 55%, #f3e6cf), transparent);
    box-shadow: 0 0 22px 2px color-mix(in srgb, var(--c) 45%, transparent);
    animation: grow 900ms var(--ease-attack) 80ms forwards; }
  .short .line { animation-duration: 500ms; animation-delay: 0ms; }
  .open .line { transition: opacity 500ms var(--ease-release), width 600ms var(--ease-attack); opacity: 0; }
  @keyframes grow { to { width: min(760px, 92vw); } }
  .copy { position: absolute; left: 50%; top: 50%; transform: translate(-50%, calc(-100% - 22px)); z-index: 2; text-align: center; width: max-content; max-width: 92vw;
    transition: opacity 420ms var(--ease-release), transform var(--open) var(--ease-camera), filter 500ms var(--ease-release); }
  .open .copy { opacity: 0; transform: translate(-50%, calc(-100% - 60px)) scale(1.03); filter: blur(6px); }
  .label { margin: 0 0 10px; opacity: 0; transform: translateY(6px); animation: rise 700ms var(--ease-attack) 260ms forwards; color: var(--text-secondary); }
  .short .label { animation-duration: 400ms; animation-delay: 60ms; }
  h1 { margin: 0; padding: .08em .15em .16em; font: 600 clamp(44px, 7vw, 92px)/1 var(--display); color: var(--text-bright); letter-spacing: .01em;
    clip-path: inset(0 100% 0 0); animation: reveal 1100ms var(--ease-release) 420ms forwards; }
  .short h1 { animation-duration: 600ms; animation-delay: 120ms; }
  .tap { margin: 18px 0 0; font-size: 13px; color: var(--text-muted); opacity: 0; transition: opacity 600ms var(--ease-release); }
  .tap.on { opacity: 1; animation: breathe 2.4s ease-in-out 600ms infinite; }
  @keyframes rise { to { opacity: 1; transform: none; } }
  @keyframes reveal { to { clip-path: inset(0 0 0 0); } }
  @keyframes breathe { 50% { opacity: .55; } }
</style>
