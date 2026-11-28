/** Makes the two copies of an imported picture off the main thread, so importing never stutters the app. */
const fit = (w: number, h: number, max: number) => { const s = Math.min(1, max / Math.max(w, h)); return [Math.round(w * s), Math.round(h * s)]; };
async function copy(bmp: ImageBitmap, max: number, q: number) {
  const [w, h] = fit(bmp.width, bmp.height, max);
  const c = new OffscreenCanvas(w, h); const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h);
  return c.convertToBlob({ type: 'image/webp', quality: q });
}
self.onmessage = async (e: MessageEvent<{ id: number; file: Blob }>) => {
  const { id, file } = e.data;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    const [thumb, full] = await Promise.all([copy(bmp, 480, 0.82), copy(bmp, 2048, 0.86)]);
    (self as unknown as Worker).postMessage({ id, thumb, full, w: bmp.width, h: bmp.height });
    bmp.close();
  } catch (err) { (self as unknown as Worker).postMessage({ id, error: String(err) }); }
};
