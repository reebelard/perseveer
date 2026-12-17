<script lang="ts">
  /**
   * Goals (package 6): your North Stars (who you're becoming, up to 5) and the Expeditions under each (dated pushes,
   * 1 to 3 active). Each North Star raises its landmark in the world; Momentum comes from the actions linked to it.
   * Nothing here is ever deleted outright: a North Star is archived and keeps its history.
   */
  import { goals, LANDMARKS, STAR_COLOURS, MAX_STARS } from '../goalsStore.svelte';
  import { stage } from '../measures';
  import { UNSORTED, MAX_ACTIVE, type Landmark, type ExpStatus } from '../goals';
  let { today, onchange }: { today: string; onchange?: () => void } = $props();

  let open = $state<string | null>(null), adding = $state(false), note = $state('');
  let nTitle = $state(''), nShape = $state<Landmark>('spire'), nColour = $state(STAR_COLOURS[0]);
  let eTitle = $state<Record<string, string>>({}), eEnds = $state<Record<string, string>>({}), msTitle = $state<Record<string, string>>({});
  const archived = $derived(goals.stars.filter((s) => s.archived));
  const sorted = $derived(goals.live.filter((s) => s.id !== UNSORTED || goals.expsOf(UNSORTED).length));
  const used = $derived(new Set(goals.live.map((s) => s.shape)));
  const said = (s: string) => { note = s; setTimeout(() => (note = ''), 3200); };
  const done = () => onchange?.();

  async function addStar(e: Event) {
    e.preventDefault(); const s = await goals.addStar(nTitle, nShape, nColour);
    if (s) { nTitle = ''; adding = false; open = s.id; done(); }
  }
  async function addExp(e: Event, star: string) {
    e.preventDefault(); const x = await goals.addExp(star, eTitle[star] ?? '', eEnds[star], undefined, today);
    if (x) { eTitle[star] = ''; eEnds[star] = ''; if (x.status === 'paused') said(`Three are active. This one waits, paused.`); done(); }
  }
  async function status(id: string, s: ExpStatus) { if (!(await goals.setStatus(id, s))) said(`Three Expeditions are active. Finish or pause one first.`); else done(); }
  const daysLeft = (ends?: string) => { if (!ends) return ''; const d = Math.round((Date.parse(ends) - Date.parse(today)) / 864e5); return d < 0 ? 'ended' : d === 0 ? 'ends today' : `${d} d left`; };
  const shapeName = (k: Landmark) => LANDMARKS.find((l) => l.k === k)?.name ?? k;
</script>

<div class="goals">
  <p class="sum"><span>North Stars <b>{goals.live.filter((s) => s.id !== UNSORTED).length}</b>/{MAX_STARS}</span><span>Active Expeditions <b>{goals.activeCount}</b>/{MAX_ACTIVE}</span></p>
  {#if note}<p class="note" role="status">{note}</p>{/if}

  {#if !sorted.length && !adding}
    <p class="empty">Who are you becoming? A North Star is that, in a few words: "Elite runner", "Calm mind". Each one raises a landmark in your world.</p>
  {/if}

  {#each sorted as s (s.id)}
    {@const m = goals.momentum[s.id] ?? 0}
    {@const st = stage(m)}
    <section class="star" style:--c={s.colour}>
      <button class="head" aria-expanded={open === s.id} onclick={() => (open = open === s.id ? null : s.id)}>
        <span class="t">{s.title}</span>
        <span class="m">{s.id === UNSORTED ? 'From your monthly goals' : `${shapeName(s.shape)} · stage ${st.stage} · momentum ${m}`}</span>
        {#if s.id !== UNSORTED}<span class="bar" aria-hidden="true"><i style:width="{Math.round(st.into * 100)}%"></i></span>{/if}
      </button>
      {#if open === s.id}
        <div class="body">
          {#if s.id !== UNSORTED}
            <label class="f">Name <input value={s.title} maxlength="40" onchange={(e) => { void goals.updateStar(s.id, { title: e.currentTarget.value }); done(); }} /></label>
            <label class="f">Why <input value={s.why ?? ''} maxlength="120" placeholder="One line, for the hard days" onchange={(e) => goals.updateStar(s.id, { why: e.currentTarget.value })} /></label>
            <div class="f"><span>Landmark</span><div class="opts">{#each LANDMARKS as l}<button type="button" aria-pressed={s.shape === l.k} onclick={() => { void goals.updateStar(s.id, { shape: l.k }); done(); }}>{l.name}</button>{/each}</div></div>
            <div class="f"><span>Colour</span><div class="opts">{#each STAR_COLOURS as c}<button type="button" class="sw" style:background={c} aria-label={'Colour ' + c} aria-pressed={s.colour === c} onclick={() => { void goals.updateStar(s.id, { colour: c }); done(); }}></button>{/each}</div></div>
          {/if}

          <h4>Expeditions</h4>
          {#each goals.expsOf(s.id) as x (x.id)}
            <div class="exp" class:off={x.status !== 'active'}>
              <div class="xr"><span class="xt">{x.title}</span><span class="xs">{x.status === 'active' ? daysLeft(x.ends) || 'active' : x.status}</span></div>
              {#if x.milestones.length}<ul>{#each x.milestones as ms (ms.id)}<li><label><input type="checkbox" checked={!!ms.done} onchange={() => goals.toggleMilestone(x.id, ms.id)} /> {ms.title}</label><button class="x" aria-label={'Remove ' + ms.title} onclick={() => goals.removeMilestone(x.id, ms.id)}>×</button></li>{/each}</ul>{/if}
              {#if x.status === 'active' || x.status === 'paused'}
                <form class="row" onsubmit={(e) => { e.preventDefault(); void goals.addMilestone(x.id, msTitle[x.id] ?? ''); msTitle[x.id] = ''; }}><input bind:value={msTitle[x.id]} maxlength="60" placeholder="A milestone" aria-label={'Milestone for ' + x.title} /></form>
              {/if}
              <div class="row acts">
                {#if x.status === 'active'}<button onclick={() => status(x.id, 'paused')}>Pause</button><button onclick={() => status(x.id, 'done')}>Done</button>
                {:else if x.status === 'paused'}<button onclick={() => status(x.id, 'active')}>Resume</button><button onclick={() => status(x.id, 'ended')}>End</button>
                {:else}<button onclick={() => status(x.id, 'active')}>Start again</button>{/if}
                {#if s.id === UNSORTED && goals.live.length > 1}
                  <select aria-label={'Move ' + x.title + ' to a North Star'} onchange={(e) => { if (e.currentTarget.value) { void goals.updateExp(x.id, { star: e.currentTarget.value }); done(); } }}>
                    <option value="">Move to…</option>{#each goals.live.filter((o) => o.id !== UNSORTED) as o}<option value={o.id}>{o.title}</option>{/each}
                  </select>
                {/if}
              </div>
            </div>
          {/each}
          {#if s.id !== UNSORTED}
            <form class="row add" onsubmit={(e) => addExp(e, s.id)}>
              <input bind:value={eTitle[s.id]} maxlength="60" placeholder="New Expedition: 10 km under 50 min" aria-label={'New Expedition for ' + s.title} />
              <input type="date" bind:value={eEnds[s.id]} aria-label="Ends on" />
              <button disabled={!(eTitle[s.id] ?? '').trim()}>Add</button>
            </form>
            <button class="arch" onclick={() => { void goals.archiveStar(s.id); open = null; done(); }}>Archive this North Star</button>
          {/if}
        </div>
      {/if}
    </section>
  {/each}

  {#if adding}
    <form class="new" onsubmit={addStar}>
      <input bind:value={nTitle} maxlength="40" placeholder="Who you're becoming" aria-label="North Star name" />
      <div class="f"><span>Landmark</span><div class="opts">{#each LANDMARKS as l}<button type="button" aria-pressed={nShape === l.k} class:used={used.has(l.k)} onclick={() => (nShape = l.k)}>{l.name}</button>{/each}</div></div>
      <div class="f"><span>Colour</span><div class="opts">{#each STAR_COLOURS as c}<button type="button" class="sw" style:background={c} aria-label={'Colour ' + c} aria-pressed={nColour === c} onclick={() => (nColour = c)}></button>{/each}</div></div>
      <div class="row"><button class="ok" disabled={!nTitle.trim()}>Add North Star</button><button type="button" onclick={() => (adding = false)}>Cancel</button></div>
    </form>
  {:else if goals.canAdd}
    <button class="plus" onclick={() => { adding = true; nShape = LANDMARKS.find((l) => !used.has(l.k))?.k ?? 'spire'; nColour = STAR_COLOURS.find((c) => !goals.live.some((s) => s.colour === c)) ?? STAR_COLOURS[0]; }}>Add a North Star</button>
  {/if}

  {#if archived.length}
    <details class="old"><summary>Archived · {archived.length}</summary>
      {#each archived as s (s.id)}<div class="row"><span>{s.title}</span>{#if goals.canAdd}<button onclick={() => { void goals.restoreStar(s.id); done(); }}>Restore</button>{/if}</div>{/each}
    </details>
  {/if}
</div>

<style>
  .goals { display: flex; flex-direction: column; gap: 10px; padding-bottom: 12px; }
  .sum { display: flex; justify-content: space-between; margin: 0; font-size: 12px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .sum b { color: var(--text); font-weight: 600; }
  .note { margin: 0; font-size: 13px; color: var(--text-secondary); }
  .empty { margin: 4px 0; font-size: 14px; line-height: 1.5; color: var(--text-secondary); }
  .star { border-left: 2px solid var(--c); background: rgba(13,12,11,.55); border-radius: 0 var(--radius-sm) var(--radius-sm) 0; }
  .head { display: grid; grid-template-columns: 1fr; gap: 3px; width: 100%; padding: 10px 12px; border: 0; background: none; color: var(--text); text-align: left; cursor: pointer; }
  .t { font-size: 16px; font-weight: 600; }
  .m { font-size: 12px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .bar { height: 2px; margin-top: 4px; background: var(--line); }
  .bar i { display: block; height: 100%; background: var(--c); }
  .body { display: flex; flex-direction: column; gap: 8px; padding: 0 12px 12px; }
  h4 { margin: 6px 0 0; font-size: 12px; font-weight: 600; letter-spacing: .04em; color: var(--text-muted); text-transform: uppercase; }
  .f { display: flex; flex-direction: column; gap: 5px; font-size: 12px; color: var(--text-muted); }
  .opts { display: flex; flex-wrap: wrap; gap: 6px; }
  .opts button { min-height: 34px; padding: 0 10px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); font-size: 13px; cursor: pointer; }
  .opts button[aria-pressed='true'] { border-color: var(--c, var(--id)); color: var(--text); }
  .opts button.used:not([aria-pressed='true']) { opacity: .55; }
  .opts .sw { width: 30px; min-height: 30px; padding: 0; border-color: transparent; }
  .opts .sw[aria-pressed='true'] { outline: 2px solid var(--text); outline-offset: 2px; }
  .exp { display: flex; flex-direction: column; gap: 6px; padding: 8px 0; border-top: 1px solid var(--line); }
  .exp.off .xt { color: var(--text-muted); }
  .xr { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
  .xt { font-size: 14px; color: var(--text); }
  .xs { font-size: 12px; color: var(--text-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
  ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
  li { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: var(--text-secondary); }
  li label { display: flex; gap: 8px; align-items: center; min-height: 32px; }
  input[type='checkbox'] { accent-color: var(--c); width: 18px; height: 18px; }
  .x { border: 0; background: none; color: var(--text-muted); font-size: 18px; min-width: 32px; min-height: 32px; cursor: pointer; }
  .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .row span { flex: 1; font-size: 14px; color: var(--text-secondary); }
  input:not([type='checkbox']), select { flex: 1; min-width: 0; min-height: 38px; padding: 0 10px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text); font: inherit; font-size: 14px; color-scheme: dark; }
  .add input[type='date'] { flex: 0 0 auto; width: 9.5em; }
  button { min-height: 36px; padding: 0 12px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); font: inherit; font-size: 13px; cursor: pointer; }
  button:disabled { opacity: .45; cursor: default; }
  .acts button { min-height: 32px; }
  .ok { border-color: var(--id); color: var(--text); }
  .plus { min-height: 44px; border-style: dashed; color: var(--text); }
  .arch { align-self: flex-start; border: 0; padding: 0; min-height: 32px; color: var(--text-muted); text-decoration: underline; text-underline-offset: 3px; }
  .new { display: flex; flex-direction: column; gap: 10px; padding: 12px; background: rgba(13,12,11,.55); border-radius: var(--radius-sm); }
  .old summary { font-size: 13px; color: var(--text-muted); cursor: pointer; min-height: 32px; }
</style>
