/**
 * Interface sounds: themes built from Romain Raynal's Open Sounds packs (Modern, Orchestral).
 * A theme is one .aurasound file, imported from a file or downloaded from the user's own storage link,
 * then kept whole on the device (works offline). Only the active theme is decoded and held in memory.
 * Sounds sit under the music: their own volume, a mute, and loudness matched by role when the packs were built.
 */
import { db, getSetting, setSetting, type SoundPack } from '../db';

export type SoundEvent = 'hover' | 'tap' | 'toggleOn' | 'toggleOff' | 'open' | 'close' | 'transition' | 'taskDone' | 'taskUndo' | 'foodLogged' | 'confirm' | 'delete' | 'error' | 'notify' | 'allDone' | 'milestone' | 'seal' | 'welcome' | 'songChange';
export const THEMES = [
  { id: 'modern', name: 'Modern', blurb: 'Clean, light UI sounds. Sits quietly under any song.' },
  { id: 'orchestral', name: 'Orchestral', blurb: 'The same quiet taps, with orchestral hits and swells for the big moments.' }
] as const;
export type ThemeId = (typeof THEMES)[number]['id'];
interface Header { magic: string; id: string; name: string; version: number; credit: string; licence: string; events: Record<string, { file: string; role: string }>; files: { name: string; offset: number; size: number; type: string; seconds: number }[] }
const MAGIC = 'AURA-SOUNDS-1\n';

async function parse(blob: Blob) {
  const head = new TextDecoder().decode(await blob.slice(0, MAGIC.length).arrayBuffer());
  if (head !== MAGIC) throw new Error('That file is not an Aura sound theme.');
  const len = new DataView(await blob.slice(MAGIC.length, MAGIC.length + 4).arrayBuffer()).getUint32(0, true);
  const start = MAGIC.length + 4, header = JSON.parse(new TextDecoder().decode(await blob.slice(start, start + len).arrayBuffer())) as Header;
  return { header, file: (name: string) => { const f = header.files.find((x) => x.name === name)!; return blob.slice(start + len + f.offset, start + len + f.offset + f.size, f.type); } };
}

class Sounds {
  theme = $state<ThemeId | 'off'>('off');
  volume = $state(0.55);
  muted = $state(false);
  hover = $state(true);
  installed = $state<Record<string, { name: string; size: number; credit: string }>>({});
  links = $state<Record<string, string>>({});
  progress = $state<Record<string, number>>({}); // download progress 0..1, per theme
  error = $state<Record<string, string>>({});
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private lastHover = 0;

  async load() {
    this.volume = await getSetting('uiVolume', 0.55); this.muted = await getSetting('uiMuted', false); this.hover = await getSetting('uiHover', true);
    this.links = await getSetting('soundLinks', {});
    await this.refreshInstalled();
    const want = await getSetting<ThemeId | 'off' | null>('soundTheme', null);
    // default: Modern once it's on the device (see the recommendation in the concept doc)
    const t = want ?? (this.installed.modern ? 'modern' : 'off');
    await this.use(t, false);
  }
  private async refreshInstalled() {
    const all = await db.soundpacks.toArray();
    this.installed = Object.fromEntries(all.map((p) => [p.id, { name: p.name, size: p.blob.size, credit: p.credit }]));
  }
  private ensureCtx() {
    if (this.ctx) return this.ctx;
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.out = this.ctx.createGain(); this.out.gain.value = this.muted ? 0 : this.volume; this.out.connect(this.ctx.destination);
    return this.ctx;
  }
  /** Switch theme: decode its sounds now so every one plays instantly. */
  async use(t: ThemeId | 'off', save = true) {
    this.theme = t; if (save) await setSetting('soundTheme', t);
    this.buffers.clear();
    if (t === 'off') return;
    const pack = await db.soundpacks.get(t); if (!pack) { this.theme = 'off'; return; }
    const { header, file } = await parse(pack.blob); const ctx = this.ensureCtx();
    await Promise.all(Object.entries(header.events).map(async ([ev, e]) => {
      try { this.buffers.set(ev, await ctx.decodeAudioData(await file(e.file).arrayBuffer())); } catch { /* a sound that won't decode stays silent */ }
    }));
  }
  /** Play an interface sound now, or at `at` (performance.now() ms) to land on the beat. */
  play(ev: SoundEvent, at?: number) {
    if (this.theme === 'off' || this.muted) return;
    if (ev === 'hover') { if (!this.hover) return; const n = performance.now(); if (n - this.lastHover < 90) return; this.lastHover = n; }
    const buf = this.buffers.get(ev); const ctx = this.ctx; if (!buf || !ctx || !this.out) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(this.out);
    const delay = at ? Math.max(0, (at - performance.now()) / 1000) : 0;
    src.start(ctx.currentTime + delay);
  }
  /** Four sounds in a row, so a theme can be heard before it's picked. */
  async preview(t: ThemeId) {
    const prev = this.theme; await this.use(t, false); this.ensureCtx(); void this.ctx!.resume();
    const seq: SoundEvent[] = ['tap', 'taskDone', 'foodLogged', 'allDone'];
    seq.forEach((e, i) => setTimeout(() => this.play(e), i * 700));
    setTimeout(() => { if (this.theme === t && prev !== t) void this.use(prev, false); }, seq.length * 700 + 2600);
  }
  async setVolume(v: number) { this.volume = v; if (this.out && !this.muted) this.out.gain.value = v; await setSetting('uiVolume', v); }
  async setMuted(m: boolean) { this.muted = m; if (this.out) this.out.gain.value = m ? 0 : this.volume; await setSetting('uiMuted', m); }
  async setHover(h: boolean) { this.hover = h; await setSetting('uiHover', h); }
  async setLink(t: ThemeId, url: string) { this.links = { ...this.links, [t]: url.trim() }; await setSetting('soundLinks', $state.snapshot(this.links)); }

  /** Install a theme from a file the user picked. */
  async importFile(file: Blob) {
    const { header } = await parse(file);
    const pack: SoundPack = { id: header.id, name: header.name, version: header.version, blob: file, credit: header.credit, addedAt: Date.now() };
    await db.soundpacks.put(pack); await this.refreshInstalled();
    if (this.theme === 'off' || this.theme === header.id) await this.use(header.id as ThemeId);
    return header.id;
  }
  /** Download a theme from the user's own storage link, with progress. A failure leaves the current theme as it was. */
  async download(t: ThemeId) {
    const url = this.links[t]; if (!url) { this.error = { ...this.error, [t]: 'Add the link to this theme first.' }; return; }
    this.error = { ...this.error, [t]: '' }; this.progress = { ...this.progress, [t]: 0 };
    try {
      const res = await fetch(url); if (!res.ok || !res.body) throw new Error(`The download failed (${res.status}).`);
      const total = +(res.headers.get('content-length') ?? 0), reader = res.body.getReader(), parts: BlobPart[] = []; let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value as BlobPart); got += value.length; this.progress = { ...this.progress, [t]: total ? got / total : -got }; }
      const id = await this.importFile(new Blob(parts));
      if (id !== t) throw new Error('That link holds a different theme.');
    } catch (e) {
      this.error = { ...this.error, [t]: (e as Error).message || 'The download failed.' };
    } finally { const p = { ...this.progress }; delete p[t]; this.progress = p; }
  }
  async remove(t: ThemeId) {
    await db.soundpacks.delete(t); await this.refreshInstalled();
    if (this.theme === t) { const other = THEMES.find((x) => x.id !== t && this.installed[x.id]); await this.use(other ? other.id : 'off'); }
  }
}
export const sounds = new Sounds();
