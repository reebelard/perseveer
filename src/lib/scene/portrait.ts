/**
 * A picture of one item, drawn by the same code that dresses him: him wearing it, cropped to where it sits, in dusk
 * light. Not used by the app itself: tools/items/render.py paints every item with it into public/items (run it again
 * after changing how an item looks), so the shop only loads small images.
 */
import { HeroView } from './heroview';
import { DUSK } from './palette';
import { LEDGE } from './paint';
import type { Scene } from './scene';
import type { Item, Slot } from '../econ/econ';

/** what each slot's picture frames: centre (his units, from the feet) and height */
const FRAME: Record<Slot, [number, number, number]> = { scarf: [-12, -118, 74], coat: [-5, -82, 156], hood: [-3, -134, 62], wraps: [6, -84, 66], band: [-3, -138, 58], shoes: [2, -14, 46], aura: [0, -84, 186], trail: [-16, -52, 128], prop: [-44, -52, 124] };
const OWN: Record<string, [number, number, number]> = { 'wraps-sigil': [0, -46, 112], 'scarf-bloodmoon': [-8, -116, 140], 'aura-inkborn': [-14, -84, 200], 'aura-voidwalker': [-14, -84, 200], 'coat-lastlight': [-8, -78, 166], 'band-halo': [0, -138, 78], 'hood-lion': [-4, -136, 80] };
export function portrait(it: Item, px = 264): string {
  const [cx, cy, h] = OWN[it.id] ?? FRAME[it.slot], K = px / (h * 1.18), W = 480, c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d')!;
  // the least of a scene the view needs: a still camera, dusk light, no city
  const big = document.createElement('canvas'); big.width = Math.ceil(W * K); big.height = Math.ceil((LEDGE + 40) * K); const b = big.getContext('2d')!;
  const sc = { reduced: false, view: { S: K, Wv: W, ox: 0 }, cam: { x: 0, y: 0, zoom: 0, focus: [0, 0], dim: 0, grain: [0, 0] }, heroX: 240, baseZoom: 0, hero: null, world: { P: DUSK, beat() {}, burst() {}, layerT: (q: CanvasRenderingContext2D) => q.setTransform(K, 0, 0, K, 0, 0) } } as unknown as Scene;
  const v = new HeroView(sc); v.look = { [it.slot]: it.slot === 'prop' ? it.id : it.color, worn: { [it.slot]: it } };
  if (it.slot === 'trail') v.mover.run(9);
  if (it.slot === 'aura') { v.dayWon = true; v.music = { bass: 0.8, mid: 0.4, high: 0.3, level: 0.7, beat: 0, downbeat: 0 } as typeof v.music; }
  // let the cloth settle and the light come up
  for (let i = 0; i < 160; i++) { b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, big.width, big.height); v.step(1 / 50); sc.cam.zoom = 0; v.draw(b, sc, 1 / 50); }
  const g = x.createLinearGradient(0, 0, 0, px); g.addColorStop(0, '#2c2348'); g.addColorStop(0.62, '#8a4a5e'); g.addColorStop(1, '#e08a58'); x.fillStyle = g; x.fillRect(0, 0, px, px);
  const s = 1.18 * K, ox = (v.heroX * K + cx * s) - px / 2, oy = LEDGE * K + cy * s - px / 2; x.drawImage(big, -ox, -oy); x.fillStyle = '#1a0f16'; x.fillRect(0, LEDGE * K - oy, px, px);
  return c.toDataURL('image/webp', 0.9);
}
