/**
 * Song analysis, off the main thread. Input: mono samples. Output: tempo, beat times, an energy curve,
 * sections (intro, build, drop, main, break, outro), brightness, and a mood with a confidence.
 *
 * Method (plain signal processing, no AI model):
 *  - three bands by simple filters (low < 150 Hz, mid 150 Hz–4 kHz, high > 4 kHz), energy every 23 ms
 *  - onset strength = rises in band energy, weighted toward the low end (kicks) and the high-mid (snares)
 *  - tempo = the strongest repeat in the onset curve between 70 and 180 BPM (autocorrelation), favouring
 *    common tempos; beats = the grid phase that lines up best with the onsets
 *  - energy per second, smoothed; sections where it steps up or down; a drop = a big step up after a build
 *  - mood from energy, tempo, brightness, punch and variation. It's a reading from simple features, not a
 *    trained model: when it's wrong it usually lands on a neighbouring mood (calm vs warm, aggressive vs
 *    euphoric), which is why every mood is designed to look good on any song, and the user can correct it.
 */
type Mood = 'aggressive' | 'calm' | 'warm' | 'dark' | 'euphoric';

function onePole(x: Float32Array, sr: number, fc: number, high: boolean) {
  const a = Math.exp((-2 * Math.PI * fc) / sr), y = new Float32Array(x.length); let lp = 0;
  for (let i = 0; i < x.length; i++) { lp = (1 - a) * x[i] + a * lp; y[i] = high ? x[i] - lp : lp; }
  return y;
}
function energyFrames(x: Float32Array, hop: number) {
  const n = Math.floor(x.length / hop), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop; j < (i + 1) * hop; j++) s += x[j] * x[j]; e[i] = Math.sqrt(s / hop); }
  return e;
}
const mean = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / Math.max(1, a.length); };
const std = (a: ArrayLike<number>) => { const m = mean(a); let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2; return Math.sqrt(s / Math.max(1, a.length)); };

export function analyseSamples(data: Float32Array, sr0: number) {
  // downsample to ~11 kHz: enough for rhythm and band balance
  const k = Math.max(1, Math.floor(sr0 / 11025)), sr = sr0 / k, x = new Float32Array(Math.floor(data.length / k));
  for (let i = 0; i < x.length; i++) x[i] = data[i * k];
  const hop = Math.round(sr * 0.0232), fps = sr / hop;
  const low = energyFrames(onePole(x, sr, 150, false), hop), high = energyFrames(onePole(x, sr, 4000, true), hop);
  const all = energyFrames(x, hop), mid = new Float32Array(all.length);
  for (let i = 0; i < all.length; i++) mid[i] = Math.max(0, all[i] - low[i] * 0.7 - high[i] * 0.7);
  // onset strength
  const n = all.length, on = new Float32Array(n);
  for (let i = 1; i < n; i++) on[i] = 1.4 * Math.max(0, low[i] - low[i - 1]) + 1.0 * Math.max(0, mid[i] - mid[i - 1]) + 0.6 * Math.max(0, high[i] - high[i - 1]);
  const om = mean(on); for (let i = 0; i < n; i++) on[i] = Math.max(0, on[i] - om);
  // tempo by autocorrelation, weighted toward 90-140 BPM
  let best = 0, bestLag = Math.round(fps * 0.5);
  for (let bpm = 70; bpm <= 180; bpm += 0.5) {
    const lag = (60 / bpm) * fps, L = Math.floor(lag); const f = lag - L; let s = 0;
    for (let i = 0; i + L + 1 < n; i++) s += on[i] * ((1 - f) * on[i + L] + f * on[i + L + 1]);
    s *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    if (s > best) { best = s; bestLag = lag; }
  }
  // refine tempo and phase together: the grid that lands on the most onset strength, beat after beat
  const coarse = 60 / (bestLag / fps), peak = (i: number) => Math.max(on[i - 1] ?? 0, on[i] ?? 0, on[i + 1] ?? 0);
  let bpm = coarse, bestPh = 0, bestS = -1;
  for (let b = coarse - 3; b <= coarse + 3; b += 0.05) {
    const per = (60 / b) * fps;
    for (let ph = 0; ph < per; ph += 0.25) { let sc = 0; for (let t = ph; t < n; t += per) sc += peak(Math.round(t)); if (sc > bestS) { bestS = sc; bestPh = ph; bpm = b; } }
  }
  bpm = Math.round(bpm * 10) / 10; const period = (60 / bpm) * fps;
  const beats: number[] = []; for (let t = bestPh; t < n; t += period) beats.push(Math.round((t / fps) * 1000) / 1000);
  // energy per second, normalised
  const secs = Math.floor(n / fps), energy: number[] = [];
  for (let s = 0; s < secs; s++) energy.push(mean(all.subarray(Math.floor(s * fps), Math.floor((s + 1) * fps))));
  const eMax = Math.max(1e-6, ...energy); for (let i = 0; i < energy.length; i++) energy[i] = Math.round((energy[i] / eMax) * 1000) / 1000;
  const sm = energy.map((_, i) => mean(energy.slice(Math.max(0, i - 3), i + 4)));
  // sections: steps in the smoothed energy, at least 8 s apart
  const cuts = [0];
  for (let i = 4; i < sm.length - 4; i++) { const d = sm[i + 3] - sm[i - 3]; if (Math.abs(d) > 0.22 && i - cuts[cuts.length - 1] >= 8) cuts.push(i); }
  cuts.push(sm.length);
  const sections = [] as { start: number; end: number; kind: 'intro' | 'build' | 'drop' | 'main' | 'break' | 'outro'; energy: number }[];
  for (let i = 0; i < cuts.length - 1; i++) {
    const seg = sm.slice(cuts[i], cuts[i + 1]), e0 = mean(seg), rise = seg[seg.length - 1] - seg[0];
    const prev = sections[sections.length - 1];
    const kind = i === 0 && e0 < 0.55 ? 'intro' : i === cuts.length - 2 && e0 < 0.5 ? 'outro'
      : prev && e0 - prev.energy > 0.2 && e0 > 0.6 ? 'drop' : rise > 0.18 ? 'build' : e0 < 0.4 ? 'break' : 'main';
    sections.push({ start: cuts[i], end: cuts[i + 1], kind, energy: Math.round(e0 * 1000) / 1000 });
  }
  // mood: two readings that hold up across mixes, intensity (loudness, punch, pace) and brightness,
  // then a mood for the song and one per 4 s from that stretch's energy, so a calm intro and a heavy drop differ
  const rmsDb = 20 * Math.log10(Math.sqrt(mean(Array.from(all, (v) => v * v))) + 1e-9);
  const cl = (v: number) => Math.max(0, Math.min(1, v));
  const punch = mean(on) / Math.max(1e-6, mean(all)), bright = mean(high) / Math.max(1e-6, mean(all));
  const intensity = 0.5 * cl((rmsDb + 26) / 14) + 0.5 * cl((punch - 0.03) / 0.08) + 0.2 * cl((bpm - 90) / 60);
  const br = cl((bright - 0.025) / 0.03), E = mean(energy);
  const moodOf = (i: number): { mood: Mood; margin: number } => {
    if (i >= 0.55) return { mood: br >= 0.5 ? 'euphoric' : 'aggressive', margin: Math.min(i - 0.55, Math.abs(br - 0.5)) };
    if (i >= 0.35) return { mood: br >= 0.55 ? 'euphoric' : br <= 0.3 ? 'dark' : 'warm', margin: Math.min(i - 0.35, 0.55 - i, Math.abs(br - 0.55), Math.abs(br - 0.3)) };
    return { mood: br <= 0.3 ? 'dark' : 'calm', margin: Math.min(0.35 - i, Math.abs(br - 0.3)) };
  };
  const overall = moodOf(intensity);
  const moods: Mood[] = [];
  for (let s = 0; s < secs; s += 4) moods.push(moodOf(intensity + (mean(energy.slice(s, s + 4)) - E) * 0.8).mood);
  const confidence = Math.round(cl(0.3 + overall.margin * 3) * 100) / 100;
  return { v: 1, bpm, beats, energy, sections, brightness: Math.round(br * 1000) / 1000, mood: overall.mood, confidence, moods };
}
