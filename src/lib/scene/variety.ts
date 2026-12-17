/**
 * Dev page (?variety): 14 days in a row, side by side, drawn by the real scene, to check the director keeps them from
 * looking alike. Each tile is one day at a different hour, so every sky shows up. Not part of the app.
 */
import { Scene } from './scene';
import { HeroView } from './heroview';
import { dayLook } from './director';
import type { Mood } from './palette';

export async function run() {
  document.body.replaceChildren(); document.body.style.cssText = 'margin:0;background:#070706;display:grid;grid-template-columns:repeat(7,1fr);gap:4px;padding:4px;font:12px system-ui;color:#ccc';
  const start = new URLSearchParams(location.search).get('from') ?? new Date().toISOString().slice(0, 10);
  const skies: Mood[] = ['golden', 'dusk', 'blue', 'night', 'golden', 'dawn', 'dusk'];
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.parse(start + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), look = dayLook(d);
    const box = document.createElement('div'); box.style.cssText = 'position:relative;aspect-ratio:393/700;overflow:hidden';
    const cv = document.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%;display:block'; box.appendChild(cv);
    const tag = document.createElement('div'); tag.style.cssText = 'position:absolute;left:4px;top:3px;text-shadow:0 1px 3px #000'; box.appendChild(tag);
    document.body.appendChild(box);
    const sc = new Scene(cv, { dpr: 1 }); new HeroView(sc); sc.layout(); sc.setDay(look, i % 3 === 0);
    const w = look.weather === 'rain' || look.weather === 'fog' ? 'overcast' : skies[i % 7]; sc.setMood(w); await sc.ready(); sc.fade = null;
    for (let f = 0; f < 90; f++) sc.frame(1 / 30);
    tag.textContent = `${d.slice(5)} · ${look.season} · ${look.weather} · ${look.framing} · ${sc.mood}`;
  }
  (window as unknown as { __done: boolean }).__done = true;
}
