/**
 * ?scene — a preview of the painted world on its own, with made-up North Stars, for checking the look and speed on a
 * phone before it's wired into the home screen. Drag sideways to move along the skyline.
 */
import { Scene } from './scene';
import { HeroView } from './heroview';
import { stage } from '../measures';
import type { WorldState } from '../measures';
import type { Landmark } from '../goals';

export function run() {
  document.body.style.cssText = 'margin:0;background:#070706;overflow:hidden;font:13px Inter,system-ui,sans-serif;color:#e9e2d6';
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;touch-action:none'; document.body.appendChild(cv);
  const mood = new URLSearchParams(location.search).get('mood');
  const scene = new Scene(cv, { mood: mood === 'night' || mood === 'dusk' ? mood : undefined });
  const stars: [string, string, string, Landmark, number][] = [['st-run', 'Elite runner', '#c98a3a', 'spire', 52], ['st-cal', 'Calisthenics', '#6fc2b0', 'tower', 22], ['st-read', 'Reader', '#8fa8e8', 'bridge', 14], ['st-mind', 'Calm mind', '#d98fb8', 'dome', 120], ['st-dis', 'Discipline', '#e8d27a', 'mast', 310]];
  const state = (): WorldState => ({ consistency7: 81, consistency28: 73, drift: 2, momentum: 0, away: 0, back: false,
    stars: stars.map(([id, title, colour, shape, m]) => { const s = stage(m); return { id, title, colour, shape, momentum: m, stage: s.stage, into: s.into }; }) });
  scene.setState(state(), true);
  const hero = new HeroView(scene), m = hero.mover;
  const bar = document.createElement('div'); bar.style.cssText = 'position:fixed;left:12px;right:12px;top:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center';
  const btn = (label: string, f: () => void) => { const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'min-height:36px;padding:0 12px;border:1px solid #5a5248;border-radius:9999px;background:rgba(13,12,11,.7);color:#e9e2d6;font:500 12px Inter,sans-serif'; b.onclick = f; bar.appendChild(b); return b; };
  btn('Dusk', () => scene.setMood('dusk')); btn('Night', () => scene.setMood('night'));
  // the real moments the home will send (here as buttons, for checking)
  const stageUp = () => { const before = stage(stars[0][4]).stage; stars[0][4] += 8; scene.setState(state()); if (stage(stars[0][4]).stage > before) m.lookUp(); };
  btn('Action → run', () => { m.run(3); setTimeout(stageUp, 2600); });
  btn('Hard run logged', () => m.exert(0.8));
  btn('Won day', () => m.celebrate('day')); btn('Kept week', () => m.celebrate('week'));
  let focus = false; btn('Focus', () => { focus = !focus; m.focus(focus); });
  btn('Away 2 days', () => m.fall()); btn('Easy action', () => m.rise());
  const info = document.createElement('span'); info.style.cssText = 'margin-left:auto;color:#a89f92;font-size:12px'; bar.appendChild(info); document.body.appendChild(bar);
  let drag: number | null = null, vx = 0;
  cv.addEventListener('pointerdown', (e) => { drag = e.clientX; });
  addEventListener('pointermove', (e) => { if (drag == null) return; const d = (e.clientX - drag) / scene.sc; hero.camX.x -= d; vx = -d * 60; drag = e.clientX; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('resize', () => scene.layout());
  const tick = (dt: number) => { if (drag == null) { hero.camX.x += vx * dt; vx *= Math.exp(-dt * 3); } info.textContent = `${Math.round(scene.stats.fps)} fps · ${scene.stats.ms.toFixed(1)} ms · ${scene.dpr.toFixed(2)}× · ${scene.mood}`; };
  if (location.hash === '#test') (window as unknown as { __scene: unknown }).__scene = { scene, step: (n: number, dt = 1 / 60) => { for (let i = 0; i < n; i++) { tick(dt); scene.frame(dt); } }, bump: () => { stars[0][4] += 8; scene.setState(state()); }, m, hero };
  else scene.start(tick);
}
