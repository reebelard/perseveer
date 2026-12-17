/**
 * Paints a sky's layers off the main thread, so changing the sky (or the resolution) never stalls a frame: the city,
 * the sky, the floor and the grade are painted here on OffscreenCanvas and handed back as bitmaps.
 */
import { bakeLayers, type Img, type View } from './world';
import { paletteOf, type Mood } from './palette';

const bmp = (c: Img) => (c instanceof OffscreenCanvas ? c.transferToImageBitmap() : c) as ImageBitmap;
self.onmessage = (e: MessageEvent<{ id: number; v: View; mood: Mood }>) => {
  const { id, v, mood } = e.data;
  try {
    const L = bakeLayers(v, paletteOf(mood));
    const out = { bands: L.bands.map((b) => ({ TW: b.TW, base: bmp(b.base), rimL: b.rimL && bmp(b.rimL), rimR: b.rimR && bmp(b.rimR), glow: b.glow && bmp(b.glow) })),
      sky: bmp(L.sky), floor: bmp(L.floor), grade: bmp(L.grade), vignette: bmp(L.vignette), grain: bmp(L.grain) };
    const list: Transferable[] = [out.sky, out.floor, out.grade, out.vignette, out.grain]; for (const b of out.bands) for (const c of [b.base, b.rimL, b.rimR, b.glow]) if (c) list.push(c);
    (self as unknown as Worker).postMessage({ id, layers: out }, list);
  } catch (err) { (self as unknown as Worker).postMessage({ id, error: String(err) }); }
};
