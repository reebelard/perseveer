/** Runs the song analysis (analysisCore.ts) off the main thread. */
import { analyseSamples } from './analysisCore';
self.onmessage = (e: MessageEvent<{ id: number; data: Float32Array; sr: number }>) => {
  (self as unknown as Worker).postMessage({ id: e.data.id, analysis: analyseSamples(e.data.data, e.data.sr) });
};
