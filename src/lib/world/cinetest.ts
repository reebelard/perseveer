/**
 * Dev only (?cinetest=hero&v=0): one world, a won day, and the cinematic stepped frame by frame for
 * recording. A steady 120 BPM pulse stands in for a song so the beat-landing and the music reaction show.
 */
import { createWorld } from './world';
import { scriptOf } from './cinema';
import { IDENTITIES } from '../state.svelte';
import type { CharacterId } from './characters';
import { renderPrefs } from './render';
import { SILENT_FRAME, type AudioFrame } from '../audio/band';
export async function run() {
  const q = new URLSearchParams(location.search), id = (q.get('cinetest') || 'hero') as CharacterId, v = +(q.get('v') ?? 0);
  renderPrefs.preset = (q.get('preset') as typeof renderPrefs.preset) ?? 'high'; renderPrefs.motionBlur = false;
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
  world.setDay({ musts: 3, mustsTotal: 3, extras: 2, extrasTotal: 2, won: true, fuel: 1 });
  world.setMarks(['a', 'b', 'c', 'd', 'e'].map((k, i) => ({ key: 'rec-' + k, kind: i < 3 ? 'must' : 'extra' })));
  const FPS = +(q.get('fps') ?? 30);
  let now = performance.now(); const step = () => { now += 1000 / FPS; clock += 1 / FPS; world.step(now); };
  for (let i = 0; i < FPS * 4; i++) step();
  (window as unknown as Record<string, unknown>).__cine = {
    start() {
      const s = scriptOf(id, v), min = s.climax * 0.8, max = s.climax * 1.35;
      // the same rule as the band: first downbeat in the window, else the first beat after it
      let at: number | null = null; for (let k = Math.ceil((clock + min) / P); k * P <= clock + max; k++) if (k % 4 === 0) { at = k * P - clock; break; }
      if (at == null) at = Math.ceil((clock + min) / P) * P - clock;
      let ended = false; world.cinematic(s, at, P, () => (ended = true));
      return { name: s.name, landing: at, ended: () => ended };
    },
    step
  };
}
