/**
 * Interface sounds: one theme, built from Romain Raynal's Open Sounds pack Modern UI Vol.1.
 * A theme is one .aurasound file, imported from a file or downloaded from the user's own storage link,
 * then kept whole on the device (works offline). Only the active theme is decoded and held in memory.
 * Sounds sit under the music: their own volume, a mute, and loudness matched by role when the packs were built.
 */
import { db, getSetting, setSetting, type SoundPack } from '../db';

export type SoundEvent = 'hover' | 'tap' | 'toggleOn' | 'toggleOff' | 'open' | 'close' | 'transition' | 'taskDone' | 'taskUndo' | 'foodLogged' | 'confirm' | 'delete' | 'error' | 'notify' | 'allDone' | 'milestone' | 'seal' | 'welcome' | 'songChange' | 'reset';
export const THEMES = [
  { id: 'modern', name: 'Modern', blurb: 'Clean, light UI sounds. Sits quietly under any song.' }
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
    // the themes ship inside the app: install any that aren't on this device yet, offline, before anything plays
    for (const t of THEMES) if (!this.installed[t.id]) { try { await this.importFile(await this.fetchPack(BUNDLED(t.id)), false); } catch (e) { console.warn('sound theme', t.id, (e as Error).message); } }
    // Modern is the only theme (2 Dec 2026). Anything else on the device goes, and sound is switched on once.
    for (const id of Object.keys(this.installed)) if (!THEMES.some((t) => t.id === id)) await db.soundpacks.delete(id);
    await this.refreshInstalled();
    let want = await getSetting<string | null>('soundTheme', null);
    if (!(await getSetting('soundModernOnly', false))) { want = null; await setSetting('soundModernOnly', true); }
    const t: ThemeId | 'off' = want === 'off' ? 'off' : this.installed.modern ? 'modern' : 'off';
    if (want !== t && t !== 'off') await setSetting('soundTheme', t);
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
  play(ev: SoundEvent, at?: number, tune?: { rate: number; lp: number }) {
    if (this.theme === 'off' || this.muted) return;
    if (ev === 'hover') { if (!this.hover) return; const n = performance.now(); if (n - this.lastHover < 90) return; this.lastHover = n; }
    const buf = this.buffers.get(ev); const ctx = this.ctx; if (!buf || !ctx || !this.out) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const src = ctx.createBufferSource(); src.buffer = buf;
    if (tune) { src.playbackRate.value = tune.rate; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = tune.lp; src.connect(lp).connect(this.out); }
    else src.connect(this.out);
    if (LOG) LOG.push(`${this.theme}:${ev}`);
    const delay = at ? Math.max(0, (at - performance.now()) / 1000) : 0;
    src.start(ctx.currentTime + delay);
  }
  /**
   * The default bed for a celebration when no song is playing: a low pad and a soft air riser that build toward the
   * climax (`inS` seconds away) and fall away after it, tuned to the world. Synthesised, so it needs no pack.
   */
  bed(inS: number, tune?: { rate: number; lp: number }) {
    if (this.theme === 'off' || this.muted) return;
    const ctx = this.ensureCtx(); if (!this.out) return; if (ctx.state === 'suspended') void ctx.resume();
    const t0 = ctx.currentTime, tc = t0 + Math.max(0.6, inS), end = tc + 3.2, root = 55 * (tune?.rate ?? 0.9);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(240, t0); lp.frequency.linearRampToValueAtTime(tune?.lp ?? 2400, tc); lp.frequency.exponentialRampToValueAtTime(300, end);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.16, tc - 0.05); g.gain.setValueAtTime(0.16, tc);
    g.gain.exponentialRampToValueAtTime(0.0001, end); lp.connect(g).connect(this.out);
    for (const [f, k] of [[root, 1], [root * 1.5, 0.55], [root * 2.01, 0.35]] as const) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = k * 0.5; o.connect(og).connect(lp); o.start(t0); o.stop(end + 0.05);
    }
    // air: filtered noise that rises into the beat and stops on it
    const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = ctx.createBufferSource(); ns.buffer = n; ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(400, t0); bp.frequency.exponentialRampToValueAtTime(3200, tc); const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(0.05, tc - 0.02); ng.gain.setValueAtTime(0.0001, tc);
    ns.connect(bp).connect(ng).connect(this.out); ns.start(t0); ns.stop(tc + 0.05);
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

  /** Fetch a theme file (bundled or from the cloud), reporting progress for `t` if given. */
  private async fetchPack(url: string, t?: ThemeId): Promise<Blob> {
    const res = await fetch(url); if (!res.ok || !res.body) throw new Error(`The download failed (${res.status}).`);
    const total = +(res.headers.get('content-length') ?? 0), reader = res.body.getReader(), parts: BlobPart[] = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value as BlobPart); got += value.length; if (t) this.progress = { ...this.progress, [t]: total ? got / total : -got }; }
    return new Blob(parts);
  }
  /** Install a theme from a file (plain or encrypted). */
  async importFile(file: Blob, switchTo = true) {
    file = await decrypt(file);
    const { header } = await parse(file);
    const pack: SoundPack = { id: header.id, name: header.name, version: header.version, blob: file, credit: header.credit, addedAt: Date.now() };
    await db.soundpacks.put(pack); await this.refreshInstalled();
    if (switchTo && (this.theme === 'off' || this.theme === header.id)) await this.use(header.id as ThemeId);
    return header.id;
  }
  /** Download a theme: from your own link if you set one, otherwise from Aura's own cloud copy. A failure leaves the current theme as it was. */
  async download(t: ThemeId) {
    const url = this.links[t] || CLOUD(t);
    if (!url) { this.error = { ...this.error, [t]: 'No cloud copy is set up for this build. Add a link or import the file.' }; return; }
    this.error = { ...this.error, [t]: '' }; this.progress = { ...this.progress, [t]: 0 };
    try {
      const id = await this.importFile(await this.fetchPack(url, t));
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
/**
 * Each world's victory impact: the same low hit, tuned to sit under that world's music and light
 * (slower and darker for the heavy worlds, a touch brighter for the dawn ones). Never a melody of its own.
 */
export const VICTORY: Record<string, { rate: number; lp: number }> = {
  phoenix: { rate: 0.86, lp: 2400 }, hero: { rate: 0.92, lp: 3200 }, warrior: { rate: 0.8, lp: 1800 },
  machine: { rate: 0.75, lp: 2600 }, underdog: { rate: 0.88, lp: 2200 }, monk: { rate: 0.95, lp: 4200 }, firstlight: { rate: 0.9, lp: 3600 }
};
/** Tests only (?debug): every sound that played, as theme:event. */
const LOG: string[] | null = typeof location !== 'undefined' && location.search.includes('debug') ? ((window as unknown as { __soundLog: string[] }).__soundLog = []) : null;
export const sounds = new Sounds();
if (LOG) Object.assign(window as unknown as Record<string, unknown>, { __sounds: sounds, __db: db });

/* Where the themes live: inside the app (offline), and a private cloud copy for re-downloading. Both are encrypted:
   the licence allows the sounds inside the app, not the files on their own, so they never go in the public repo.
   The build gets the key (VITE_SOUND_KEY) and the private location (VITE_SOUND_CLOUD) from repository secrets. */
const ENV = (import.meta as unknown as { env: Record<string, string | undefined> }).env;
const BUNDLED = (t: string) => `./sounds/${t}.aurasound.enc`;
const CLOUD = (t: string) => (ENV.VITE_SOUND_CLOUD ? `${ENV.VITE_SOUND_CLOUD.replace(/\/$/, '')}/${t}.aurasound.enc` : '');
const ENC = 'AURA-ENC-1\n';
async function decrypt(b: Blob): Promise<Blob> {
  const head = new TextDecoder().decode(await b.slice(0, ENC.length).arrayBuffer());
  if (head !== ENC) return b; // a plain theme file
  const k = ENV.VITE_SOUND_KEY;
  if (!k) throw new Error('This build of Aura has no sound key, so it cannot open its themes.');
  const raw = Uint8Array.from(atob(k), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const all = new Uint8Array(await b.arrayBuffer()), iv = all.slice(ENC.length, ENC.length + 12);
  try { return new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, all.slice(ENC.length + 12))]); }
  catch { throw new Error("This theme file doesn't match this build of Aura."); }
}
