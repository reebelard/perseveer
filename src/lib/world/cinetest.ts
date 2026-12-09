/**
 * Dev only (?cinetest=hero&v=0): one world, a won day, and the cinematic stepped frame by frame for
 * recording. A steady 120 BPM pulse stands in for a song so the beat-landing and the music reaction show.
 */
import { createWorld } from './world';
import { scriptOf, CELEBRATIONS } from './cinema';
import { IDENTITIES } from '../state.svelte';
import type { CharacterId } from './characters';
import { renderPrefs } from './render';
import { SILENT_FRAME, type AudioFrame } from '../audio/band';
export async function run() {
  const q = new URLSearchParams(location.search), id = (q.get('cinetest') || 'hero') as CharacterId, v = +(q.get('v') ?? 0);
  renderPrefs.preset = (q.get('preset') as typeof renderPrefs.preset) ?? 'high'; renderPrefs.motionBlur = false; renderPrefs.pixels = q.get('pixels') === 'classic' ? 'classic' : 'fine';
  document.body.innerHTML = ''; const host = document.createElement('div'); host.style.cssText = 'position:fixed;inset:0;background:#000'; document.body.appendChild(host);
  let clock = 0, lastK = -1; const BPM = 120, P = 60 / BPM;
  const music = (): AudioFrame => {
    const k = Math.floor(clock / P), ph = (clock % P) / P, hit = k !== lastK; lastK = k;
    return { ...SILENT_FRAME, level: 0.7, bass: Math.exp(-ph * 5) * 0.9, mid: 0.45, high: 0.3 + 0.2 * Math.exp(-((ph * 2) % 1) * 8), beat: hit ? 0.9 : 0,
      kick: hit ? 0.9 : 0, downbeat: hit && k % 4 === 0 ? 1 : 0, mood: 'euphoric', bpm: BPM };
  };
  const colour = IDENTITIES.find((i) => i.k === id)?.colour ?? '#e0503a';
  const world = createWorld(host, { character: id, colour, music, manual: true });
  await new Promise<void>((r) => world.onReady(r));
  world.setPhase('day');
  // &won=0: a day still in progress (the wide home camera), for recording how the world answers the music
  world.setDay(q.get('won') === '0' ? { musts: 2, mustsTotal: 3, extras: 2, extrasTotal: 2, won: false, fuel: 0.6 } : { musts: 3, mustsTotal: 3, extras: 2, extrasTotal: 2, won: true, fuel: 1 });
  world.setMarks(['a', 'b', 'c', 'd', 'e'].map((k, i) => ({ key: 'rec-' + k, kind: i < 3 ? 'must' : 'extra' })));
  const FPS = +(q.get('fps') ?? 30);
  let now = performance.now(), ct = 0; const step = () => { now += 1000 / FPS; clock += 1 / FPS; world.step(now); ct += 1 / FPS; (window as unknown as { __cineT: number }).__cineT = ct; };
  for (let i = 0; i < FPS * 4; i++) step();
  (window as unknown as Record<string, unknown>).__cine = {
    start() {
      const cel = q.get('cel'), s = cel != null ? CELEBRATIONS[id]![+cel] : scriptOf(id, v), min = s.climax * 0.8, max = s.climax * 1.35;
      // the same rule as the band: first downbeat in the window, else the first beat after it
      let at: number | null = null; for (let k = Math.ceil((clock + min) / P); k * P <= clock + max; k++) if (k % 4 === 0) { at = k * P - clock; break; }
      if (at == null) at = Math.ceil((clock + min) / P) * P - clock;
      ct = 0; (window as unknown as { __cineT: number }).__cineT = 0; let ended = false; world.cinematic(s, at, P, () => (ended = true));
      if (cel != null) overlay(s.freeze ? () => world.freezeAt : null, at, (IDENTITIES.find((i) => i.k === id) as { name?: string } | undefined)?.name ?? id);
      return { name: s.name, landing: at, ended: () => ended };
    },
    /** a task completed, `p` of the day done: for recording the task reactions in their world */
    react(p: number) { world.react(p); },
    /** the Day One moment, world side (the light drops, then comes back with a ring) */
    dayOne() { world.dayOne(); },
    step
  };
}

/** The celebration overlay for recordings: letterbox, film grain, and the result on the held frame (same as the app). */
function overlay(freezeAt: (() => number | null) | null, climax: number, who: string) {
  const n = document.createElement('canvas'); n.width = n.height = 160; const g = n.getContext('2d')!, d = g.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  const css = document.createElement('style'); css.textContent = `
    .bar{position:fixed;left:0;right:0;height:9vh;background:#000;z-index:5;transform-origin:top;animation:bar .7s cubic-bezier(.2,.9,.1,1) both}
    .bar.b{bottom:0;transform-origin:bottom} .bar.t{top:0} @keyframes bar{from{transform:scaleY(0)}}
    .grain{position:fixed;inset:-50%;z-index:4;pointer-events:none;opacity:.075;mix-blend-mode:overlay;background:url(${n.toDataURL()});animation:gr .5s steps(5) infinite}
    @keyframes gr{0%{transform:translate(0,0)}20%{transform:translate(-7%,4%)}40%{transform:translate(5%,-6%)}60%{transform:translate(-3%,7%)}80%{transform:translate(6%,2%)}}
    .res{position:fixed;left:6vw;bottom:calc(9vh + 26px);z-index:6;font:600 54px/1 "Barlow Condensed",sans-serif;color:#f3e6cf;letter-spacing:.01em;opacity:0;transform:translateY(8px);transition:opacity .5s cubic-bezier(.3,0,.1,1),transform .7s cubic-bezier(.2,.9,.1,1)}
    .res.on{opacity:1;transform:none} .res small{display:block;font:500 13px Inter,sans-serif;letter-spacing:.14em;color:#a89f92;margin-bottom:10px}`;
  document.head.appendChild(css);
  for (const k of ['t', 'b']) { const b = document.createElement('i'); b.className = 'bar ' + k; document.body.appendChild(b); }
  const gr = document.createElement('div'); gr.className = 'grain'; document.body.appendChild(gr);
  const r = document.createElement('div'); r.className = 'res'; r.innerHTML = `<small>${who.toUpperCase()}</small>Day 47. Won.`; document.body.appendChild(r);
  // shown in step with the frame clock: poll each frame
  const t0 = performance.now(); void climax;
  const tick = () => { const f = freezeAt?.(); if (f != null && (window as unknown as { __cineT?: number }).__cineT! >= f) r.classList.add('on'); else requestAnimationFrame(tick); };
  requestAnimationFrame(tick); void t0;
}
