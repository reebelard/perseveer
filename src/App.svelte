<script lang="ts">
  import { onMount } from 'svelte';
  import { app, IDENTITIES, worldFor } from './lib/state.svelte';
  import { createWorld, type World } from './lib/world/world';
  import { Band } from './lib/audio/band';
  import { prettyDay, isEvening } from './lib/time';
  import TaskBand from './lib/ui/TaskBand.svelte';
  import AddTask from './lib/ui/AddTask.svelte';
  import Onboarding from './lib/ui/Onboarding.svelte';
  import SealSheet from './lib/ui/SealSheet.svelte';
  import FoodPanel from './lib/ui/FoodPanel.svelte';

  let canvas: HTMLCanvasElement;
  let world: World | null = null;
  const band = new Band();
  let tab = $state<'day' | 'food'>('day');
  let worldReady = $state(false), soundBlocked = $state(false), sealOpen = $state(false), verdict = $state(false), revealing = $state(false);
  const ident = $derived(IDENTITIES.find((i) => i.k === app.identity)!);
  const left = $derived(app.mustsTotalAll - app.mustsDoneAll);
  const statement = $derived(
    !app.mustsTotalAll ? 'Your day starts quiet. Add what has to happen.'
    : app.wonToday ? 'Won. Everything after this is extra.'
    : app.mustsDoneAll === 0 ? 'Your day starts in the dark.'
    : left === 1 ? 'One left. The last light is yours to switch on.'
    : `${left} left to win it.`);

  async function startSong() {
    const s = await app.latestSong(); if (!s) return;
    await band.load(s.blob); band.setSpeed(app.speed); band.setMuted(app.muted);
    soundBlocked = !(await band.play());
    pushDay(true);
  }
  function pushDay(instant = false) {
    const m = app.mustsTotalAll ? app.mustsDoneAll / app.mustsTotalAll : 0, e = app.extras.length ? app.extrasDone / app.extras.length : 0;
    const t = app.targets, fuel = t ? Math.min(1, (Math.min(1, app.totals.p / t.p) + Math.min(1, app.totals.kcal / t.kcal)) / 2) : 0;
    band.setProgress(m, e, app.wonToday, instant);
    world?.setDay({ musts: app.mustsDoneAll, mustsTotal: app.mustsTotalAll, extras: app.extrasDone, extrasTotal: app.extras.length, won: app.wonToday, fuel });
  }
  function after(wonNow: boolean) {
    pushDay();
    if (wonNow) { verdict = true; setTimeout(() => (verdict = false), 2600); }
  }
  function toggle(t: (typeof app.tasks)[number]) { after(app.toggle(t)); }
  async function onSong(f: File) { await app.saveSong(f); await startSong(); }
  function finishOnboarding() { app.finishOnboarding(); world?.setPhase('day'); pushDay(); }
  async function reveal() {
    revealing = true; world?.setPhase('day'); pushDay();
    setTimeout(async () => { await app.markRevealed(); revealing = false; }, 400 + app.tasks.length * 260 + 1400);
  }

  onMount(() => {
    world = createWorld(canvas, `world/${worldFor(app.identity)}/`, () => band.level());
    world.frame(1.1);
    world.onReady(() => (worldReady = true));
    app.load().then(async () => {
      await startSong();
      if (app.onboarded && !app.revealPending) { world?.setPhase('day'); pushDay(); }
    });
    const unlock = () => { if (soundBlocked) band.play().then((ok) => (soundBlocked = !ok)); };
    addEventListener('pointerdown', unlock);
    return () => { removeEventListener('pointerdown', unlock); world?.dispose(); };
  });
</script>

<canvas bind:this={canvas} class="world" aria-hidden="true"></canvas>
<div class="scrim"></div>

<div class="root" style:--id={app.colour}>
  {#if !app.ready || !worldReady}
    <p class="loading">Lighting the set…</p>
  {:else if !app.onboarded}
    <Onboarding onsong={onSong} ondone={finishOnboarding} />
  {:else if app.revealPending}
    <section class="reveal">
      <div class="label">{prettyDay(app.today)}</div>
      <h1 class="display-1">{revealing ? 'Here it is.' : 'You sealed this last night.'}</h1>
      <div class="list">
        {#each app.tasks as t, i (t.id)}
          <div class="in" class:on={revealing} style:transition-delay={revealing ? 400 + i * 260 + 'ms' : '0ms'}><TaskBand task={t} editable={false} /></div>
        {/each}
      </div>
      {#if !revealing}<button class="primary" onclick={reveal}>Reveal today</button>{/if}
    </section>
  {:else}
    <header class="head">
      <div class="label" class:won={app.wonToday}>Day {app.dayNumber} · {app.wonToday ? 'won' : app.mustsTotalAll ? left + ' to win it' : 'not planned yet'}{app.streak > 1 ? ' · ' + app.streak + ' won' : ''}</div>
      <h1 class="title">{statement}</h1>
      <p class="ident"><i style:background={ident.colour}></i>{ident.name}{#if !ident.world} · world in progress{/if}</p>
    </header>

    <section class="day" aria-label="Today">
      {#if app.pendingMiss}
        <div class="miss" role="alert">
          <p><strong>Yesterday slipped.</strong> Your streak, your call.</p>
          <div class="row"><button onclick={() => app.decideMiss('kept')}>Keep it going</button><button onclick={() => app.decideMiss('reset')}>Start fresh</button></div>
        </div>
      {/if}
      <div class="tabs" role="tablist" aria-label="Today">
        <button role="tab" aria-selected={tab === 'day'} onclick={() => (tab = 'day')}>Day</button>
        <button role="tab" aria-selected={tab === 'food'} onclick={() => (tab = 'food')}>Food{#if app.targets}<small> · {Math.round(app.totals.p)}/{app.targets.p} g</small>{/if}</button>
      </div>
      {#if tab === 'day'}
        <div class="list">
          {#each app.musts as t (t.id)}<TaskBand task={t} ontoggle={() => toggle(t)} onremove={() => app.removeTask(t.id!)} />{/each}
          {#if app.foodCounts && app.targets}
            <button class="foodband" aria-pressed={app.foodDone} onclick={() => (tab = 'food')}>
              <span>Eat to target</span><small>{Math.round(app.totals.p)} / {app.targets.p} g protein · {Math.round(app.totals.kcal)} / {app.targets.kcal} kcal</small>
            </button>
          {/if}
          {#each app.extras as t (t.id)}<TaskBand task={t} ontoggle={() => toggle(t)} onremove={() => app.removeTask(t.id!)} />{/each}
          <AddTask onadd={(title, kind) => app.addTask(app.today, title, kind).then(() => pushDay())} />
        </div>
      {:else}
        <FoodPanel onlogged={after} />
      {/if}
      <div class="tools">
        <button class:glow={isEvening() && !app.tomorrowSealed} onclick={() => (sealOpen = true)}>{app.tomorrowSealed ? 'Tomorrow sealed' : 'Set tomorrow'}</button>
        <label class="song">{app.songName ? '♪ ' + app.songName : '♪ Add your song'}<input type="file" accept="audio/*" onchange={(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) onSong(f); }} /></label>
        {#if app.songName}
          <select aria-label="Song speed" value={app.speed} onchange={(e) => { const v = +(e.target as HTMLSelectElement).value; app.setSpeed(v); band.setSpeed(v); }}>
            {#each [0.8, 0.9, 1, 1.1, 1.2] as s}<option value={s}>{s}×</option>{/each}
          </select>
          <button aria-pressed={app.muted} onclick={() => { app.setMuted(!app.muted); band.setMuted(app.muted); }}>{app.muted ? 'Sound off' : 'Sound on'}</button>
        {/if}
      </div>
      {#if soundBlocked}<p class="hint">Click anywhere to start your song.</p>{/if}
    </section>
    {#if sealOpen}<SealSheet onclose={() => (sealOpen = false)} />{/if}
  {/if}
  <p class="verdict" class:on={verdict} aria-live="polite">{verdict ? 'Won.' : ''}<small>{verdict ? `${app.mustsDoneAll} of ${app.mustsTotalAll} · day ${app.dayNumber}` : ''}</small></p>
</div>

<style>
  .world { position: fixed; inset: 0; width: 100%; height: 100%; display: block; }
  .scrim { position: fixed; inset: 0; pointer-events: none; background: linear-gradient(270deg, rgba(7,7,6,.82) 0 24%, rgba(7,7,6,0) 52%), linear-gradient(0deg, rgba(7,7,6,.7), rgba(7,7,6,0) 40%); }
  .root { position: fixed; inset: 0; pointer-events: none; }
  .root > :global(*) { pointer-events: auto; }
  .loading { position: fixed; inset: 0; display: grid; place-items: center; margin: 0; color: var(--text-muted); }
  .head { position: fixed; left: max(4vw, 24px); bottom: max(5vh, 24px); max-width: 520px; display: flex; flex-direction: column; gap: 6px; }
  .head .title { margin: 0; font-size: clamp(26px, 3vw, 38px); line-height: 1.05; font-weight: 600; text-wrap: balance; }
  .label.won { color: var(--won-text); }
  .ident { margin: 0; display: flex; align-items: center; gap: 8px; color: var(--text-muted); font-size: 13px; }
  .ident i { width: 8px; height: 8px; border-radius: 50%; }
  .day { position: fixed; right: max(3vw, 20px); top: 50%; transform: translateY(-50%); width: min(420px, 44vw); max-height: 92vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-4); padding: 2px; }
  .list { display: flex; flex-direction: column; gap: var(--space-2); }
  .tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--line); }
  .tabs button { min-height: 38px; padding: 0 var(--space-3); border: 0; border-bottom: 2px solid transparent; background: none; color: var(--text-muted); cursor: pointer; font: 600 17px var(--display); margin-bottom: -1px; }
  .tabs button[aria-selected='true'] { color: var(--text); border-bottom-color: var(--id); }
  .tabs small { font: 400 12px var(--body); color: var(--text-muted); }
  .foodband { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-height: 46px; padding: 6px var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); color: var(--text-secondary); text-align: left; cursor: pointer;
    background: linear-gradient(100deg, var(--id) 0 48%, rgba(13,12,11,.62) 52% 100%) 100% 0 / 220% 100% no-repeat; transition: background-position 520ms var(--ease-attack), color 320ms; }
  .foodband small { font-size: 12px; color: var(--text-muted); }
  .foodband[aria-pressed='true'] { background-position: 0 0; color: var(--on-light); border-color: var(--id); }
  .foodband[aria-pressed='true'] small { color: var(--on-light); }
  .tools { display: flex; flex-wrap: wrap; gap: 6px; }
  .tools button, .tools select, .song { min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text-secondary); font-size: 13px; cursor: pointer; display: inline-flex; align-items: center; }
  .tools .glow { border-color: var(--id); color: var(--text); }
  .song input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .song:focus-within { outline: 2px solid var(--text); outline-offset: 3px; }
  .hint { margin: 0; font-size: 13px; color: var(--text-muted); }
  .miss { padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: rgba(26,23,20,.9); border: 1px solid var(--line); }
  .miss p { margin: 0 0 var(--space-2); }
  .miss .row { display: flex; gap: 6px; }
  .miss button { min-height: 38px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; cursor: pointer; }
  .reveal { position: fixed; left: max(6vw, 24px); top: 50%; transform: translateY(-50%); width: min(460px, 86vw); display: flex; flex-direction: column; gap: var(--space-4); }
  .reveal .display-1 { margin: 0; }
  .in { opacity: 0; transform: translateX(-12px); clip-path: inset(0 100% 0 0); transition: opacity 600ms var(--ease-attack), transform 700ms var(--ease-attack), clip-path 900ms var(--ease-release); }
  .in.on { opacity: 1; transform: none; clip-path: inset(0 0 0 0); }
  .primary { align-self: flex-start; min-height: 46px; padding: 0 var(--space-6); border-radius: var(--radius-sm); border: 1px solid var(--id); background: var(--id); color: var(--on-light); font-weight: 500; cursor: pointer; }
  .verdict { position: fixed; left: max(4vw, 24px); top: 16vh; margin: 0; font: 600 clamp(72px, 11vw, 112px)/.9 var(--display); color: var(--text-bright); opacity: 0; transform: translateY(10px);
    transition: opacity 900ms var(--ease-release), transform 1200ms var(--ease-attack); pointer-events: none; }
  .verdict.on { opacity: 1; transform: none; }
  .verdict small { display: block; font: 400 15px var(--body); color: var(--text-secondary); margin-top: 12px; }
  @media (max-width: 760px) { .day { top: auto; bottom: 150px; transform: none; width: calc(100vw - 40px); } .scrim { background: linear-gradient(0deg, rgba(7,7,6,.9) 0 55%, rgba(7,7,6,0)); } }
</style>
