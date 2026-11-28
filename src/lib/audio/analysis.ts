/** Analyse a song once, when it's added: decode it here, measure it in a worker, store it with the song. */
import { db, type Analysis } from '../db';

let worker: Worker | null = null, seq = 0;
const pending = new Map<number, (a: Analysis | null) => void>();

export async function analyse(blob: Blob): Promise<Analysis | null> {
  try {
    const ctx = new OfflineAudioContext(1, 1, 44100);
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const n = buf.length, mono = new Float32Array(n);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
    worker ??= new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { pending.get(e.data.id)?.(e.data.analysis); pending.delete(e.data.id); };
    const id = ++seq;
    return await new Promise<Analysis | null>((res) => { pending.set(id, res); worker!.postMessage({ id, data: mono, sr: buf.sampleRate }, [mono.buffer]); setTimeout(() => { if (pending.has(id)) { pending.delete(id); res(null); } }, 60000); });
  } catch { return null; }
}

/** Analyse every song that doesn't have it yet, one at a time, in the background. */
export async function analyseMissing(onDone?: (id: number) => void) {
  const songs = await db.songs.toArray();
  for (const s of songs) {
    if (s.analysis || !s.blob?.size) continue;
    const a = await analyse(s.blob); if (a) { await db.songs.update(s.id!, { analysis: a }); onDone?.(s.id!); }
  }
}
