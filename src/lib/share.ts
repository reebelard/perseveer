/**
 * The share card: a 9:16 image of today, made on this device and saved only where you choose. The world as
 * it is right now, the day's real numbers, the song you finished it to. Nothing is uploaded.
 */
export interface CardData { snapshot: Blob | null; colour: string; day: number; won: boolean; musts: [number, number]; streak: number;
  kcal?: [number, number]; protein?: [number, number]; song?: string | null; mood?: string | null; character: string }
export async function makeCard(d: CardData): Promise<Blob> {
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = '#070706'; g.fillRect(0, 0, W, H);
  if (d.snapshot) {
    const img = await createImageBitmap(d.snapshot);
    // the left of the frame is where the character stands; crop a 9:16 window from there
    const sh = img.height, sw = Math.min(img.width, sh * (W / H)), sx = Math.max(0, Math.min(img.width - sw, img.width * 0.36 - sw / 2));
    g.drawImage(img, sx, 0, sw, sh, 0, 0, W, H * 0.78);
  }
  const fade = g.createLinearGradient(0, H * 0.45, 0, H * 0.8); fade.addColorStop(0, 'rgba(7,7,6,0)'); fade.addColorStop(1, 'rgba(7,7,6,1)');
  g.fillStyle = fade; g.fillRect(0, H * 0.45, W, H * 0.35); g.fillStyle = '#070706'; g.fillRect(0, H * 0.78, W, H * 0.22);
  await document.fonts.ready;
  const x = 84; let y = H * 0.66;
  g.fillStyle = '#8d8478'; g.font = '500 30px Inter, sans-serif'; g.fillText(`DAY ${d.day}${d.streak > 1 ? ` · ${d.streak} WON IN A ROW` : ''}`.split('').join(String.fromCharCode(8202)), x, y);
  y += 150; g.fillStyle = '#f3e6cf'; g.font = '600 170px "Barlow Condensed", sans-serif'; g.fillText(d.won ? 'Won.' : `${d.musts[0]} of ${d.musts[1]}`, x - 6, y);
  y += 90; g.font = '400 38px Inter, sans-serif'; g.fillStyle = '#e9e2d6'; g.fillText(`${d.musts[0]} of ${d.musts[1]} musts`, x, y);
  const stat = (label: string, v: [number, number], col: string, yy: number) => {
    g.fillStyle = col; g.font = '600 44px "Barlow Condensed", sans-serif'; g.fillText(`${Math.round(v[0]).toLocaleString()}`, x, yy);
    const w = g.measureText(`${Math.round(v[0]).toLocaleString()}`).width; g.fillStyle = '#8d8478'; g.font = '400 30px Inter, sans-serif'; g.fillText(` / ${v[1].toLocaleString()} ${label}`, x + w, yy);
  };
  y += 90; if (d.kcal) { stat('kcal', d.kcal, '#e6b061', y); y += 64; } if (d.protein) { stat('g protein', d.protein, '#6fc2b0', y); y += 64; }
  if (d.song) { y += 20; g.fillStyle = '#a89f92'; g.font = '400 30px Inter, sans-serif'; g.fillText(`♪ ${d.song}${d.mood ? ` · ${d.mood}` : ''}`, x, y); }
  g.fillStyle = d.colour; g.fillRect(x, H - 120, 10, 10); g.fillStyle = '#5a5248'; g.font = '500 26px Inter, sans-serif'; g.fillText(`Aura · ${d.character}`, x + 24, H - 110);
  return new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
}
