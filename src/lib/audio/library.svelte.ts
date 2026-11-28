/**
 * The music library: every song the user adds stays in Aura (on this device, in IndexedDB).
 * Play modes: repeat one (the song loops with a crossfade into its own start), in order, or shuffle.
 * Previous goes back through what actually played. One song can be set to open Aura.
 */
import { db, getSetting, setSetting, type Song, type Mood, type Analysis } from '../db';
import { analyse, analyseMissing } from './analysis';
import { Band, DEFAULT_FADES, type Fades } from './band';
import { mirrorSong, unmirrorSong, healSong } from '../backup';

export type PlayMode = 'one' | 'order' | 'shuffle';
export interface Track { id: number; name: string; duration: number; order: number; mood?: Mood; auto?: Mood; bpm?: number }

function duration(blob: Blob): Promise<number> {
  return new Promise((res) => {
    const a = new Audio(), u = URL.createObjectURL(blob); let over = false;
    // stop the probe before letting go of its file, so it never tries to read a released URL
    const done = (d: number) => { if (over) return; over = true; a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); URL.revokeObjectURL(u); res(isFinite(d) ? d : 0); };
    a.preload = 'metadata'; a.onloadedmetadata = () => done(a.duration); a.onerror = () => done(0); a.src = u;
    setTimeout(() => done(0), 8000);
  });
}
export const clock = (s: number) => !s ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

class Library {
  readonly band = new Band();
  tracks = $state<Track[]>([]);
  current = $state<number | null>(null);
  mode = $state<PlayMode>('one');
  opener = $state<number | null>(null);
  fades = $state<Fades>({ ...DEFAULT_FADES });
  playing = $state(false);
  blocked = $state(false);
  private history: number[] = [];
  /** analysis and mood per song, for the world (kept out of reactive state: it's read every frame) */
  private meta = new Map<number, { analysis?: Analysis; mood?: Mood }>();
  private bag: number[] = [];

  constructor() {
    this.band.next = async () => {
      const id = this.pickNext(); if (id == null) return null;
      const s = await db.songs.get(id); if (!s) return null;
      if (id !== this.current) this.history.push(this.current!);
      return { id, blob: s.blob };
    };
    this.band.onchange = (id) => (this.current = id);
    this.band.info = (id) => this.meta.get(id);
  }

  async load() {
    this.mode = await getSetting<PlayMode>('playMode', 'one');
    this.opener = await getSetting<number | null>('openSong', null);
    this.fades = { ...DEFAULT_FADES, ...(await getSetting<Partial<Fades>>('fades', {})) };
    this.band.fades = { ...this.fades };
    await this.refresh();
    // a song whose stored audio can no longer be read comes back from its mirrored file (Windows app)
    for (const t of this.tracks) {
      const s = await db.songs.get(t.id);
      let ok = !!s?.blob?.size;
      if (ok) { try { await s!.blob.slice(0, 16).arrayBuffer(); } catch { ok = false; } }
      if (!ok) await healSong(t.id);
    }
    // songs added before analysis existed get analysed in the background, one at a time
    setTimeout(() => void analyseMissing(() => void this.refresh()), 8000);
    // fill in lengths for songs added before the library existed
    for (const t of this.tracks) if (!t.duration) { const s = await db.songs.get(t.id); if (s) { const d = await duration(s.blob); await db.songs.update(t.id, { duration: d }); t.duration = d; } }
  }
  async refresh() {
    const all = await db.songs.toArray();
    all.sort((a, b) => (a.order ?? a.addedAt) - (b.order ?? b.addedAt));
    this.tracks = all.map((s, i) => ({ id: s.id!, name: s.name, duration: s.duration ?? 0, order: s.order ?? i, mood: s.mood, auto: s.analysis?.mood, bpm: s.analysis?.bpm }));
    this.meta = new Map(all.map((s) => [s.id!, { analysis: s.analysis, mood: s.mood }]));
  }
  /** What opens Aura: the chosen opener, else the last song added. */
  openingTrack() {
    if (this.opener != null && this.tracks.some((t) => t.id === this.opener)) return this.opener;
    return this.tracks.length ? [...this.tracks].sort((a, b) => b.id - a.id)[0].id : null;
  }

  /** New songs appear at once; their length is measured right after, in the background. */
  async add(files: File[]) {
    let order = this.tracks.length ? Math.max(...this.tracks.map((t) => t.order)) + 1 : 0;
    let last: number | null = null; const added: [number, File][] = [];
    for (const f of files) {
      if (!f.type.startsWith('audio/') && !/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name)) continue;
      const song: Song = { name: f.name.replace(/\.[^.]+$/, ''), blob: f, addedAt: Date.now(), order: order++, duration: 0 };
      last = await db.songs.add(song); added.push([last, f]);
      void mirrorSong(last, f);
    }
    await this.refresh();
    void (async () => { for (const [id, f] of added) { const d = await duration(f); await db.songs.update(id, { duration: d }); const t = this.tracks.find((x) => x.id === id); if (t) t.duration = d; this.onadded?.(id, f); } for (const [id, f] of added) { const a = await analyse(f); if (a) { await db.songs.update(id, { analysis: a }); await this.refresh(); } } })();
    return last;
  }
  /** Called for each new song once it's stored (the music analysis hooks in here). */
  onadded: ((id: number, blob: Blob) => void) | null = null;
  async remove(id: number) {
    await db.songs.delete(id); void unmirrorSong(id);
    if (this.opener === id) await this.setOpener(null);
    this.history = this.history.filter((h) => h !== id); this.bag = this.bag.filter((h) => h !== id);
    await this.refresh();
    if (this.current === id) { const n = this.tracks[0]; if (n) await this.play(n.id); else { await this.band.pause(); this.current = null; } }
  }
  async rename(id: number, name: string) { const n = name.trim(); if (!n) return; await db.songs.update(id, { name: n }); await this.refresh(); }
  /** Move a track up (-1) or down (+1) in the list. */
  async move(id: number, dir: -1 | 1) {
    const i = this.tracks.findIndex((t) => t.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= this.tracks.length) return;
    const list = [...this.tracks]; [list[i], list[j]] = [list[j], list[i]];
    this.tracks = list.map((t, k) => ({ ...t, order: k }));
    await db.transaction('rw', db.songs, async () => { for (const t of this.tracks) await db.songs.update(t.id, { order: t.order }); });
  }
  async reorder(ids: number[]) {
    this.tracks = ids.map((id, k) => ({ ...this.tracks.find((t) => t.id === id)!, order: k }));
    await db.transaction('rw', db.songs, async () => { for (const t of this.tracks) await db.songs.update(t.id, { order: t.order }); });
  }
  /** The user's own mood for a song (null = use the automatic reading). */
  async setMood(id: number, m: Mood | null) { await db.songs.update(id, { mood: m ?? undefined }); await this.refresh(); }
  async setOpener(id: number | null) { this.opener = id; await setSetting('openSong', id); }
  async setMode(m: PlayMode) { this.mode = m; this.bag = []; await setSetting('playMode', m); }
  async setFades(f: Partial<Fades>) { this.fades = { ...this.fades, ...f }; this.band.fades = { ...this.fades }; await setSetting('fades', $state.snapshot(this.fades)); }

  private pickNext(): number | null {
    if (!this.tracks.length) return null;
    const cur = this.current;
    if (this.mode === 'one' && cur != null) return cur;
    if (this.mode === 'order') { const i = this.tracks.findIndex((t) => t.id === cur); return this.tracks[(i + 1) % this.tracks.length].id; }
    // shuffle bag: every song once before any repeats, never the same song twice in a row
    if (!this.bag.length) this.bag = this.tracks.map((t) => t.id).filter((id) => id !== cur).sort(() => Math.random() - 0.5);
    return this.bag.shift() ?? cur;
  }

  /** Whether sound can start without a tap on this platform (the Windows app: yes; a browser: usually not). */
  async canAutoplay() { return this.band.canAutoplay(); }
  /** Start or resume with the opening fade. False when the platform wants a tap first. */
  async start(fade?: number) { const ok = await this.band.play(fade); this.playing = ok; this.blocked = !ok && this.current != null; return ok; }
  async pause(fade?: number) { this.playing = false; await this.band.pause(fade); }

  /** First song of the session, on the active deck, without a crossfade. */
  async cue(id: number) { const s = await db.songs.get(id); if (!s) return; await this.band.load(id, s.blob); this.current = id; }
  async play(id: number) {
    const s = await db.songs.get(id); if (!s) return;
    if (this.current == null) { await this.band.load(id, s.blob); this.current = id; return; }
    if (id !== this.current) this.history.push(this.current);
    await this.band.switchTo(id, s.blob);
  }
  async next() {
    const keep = this.mode; if (keep === 'one') { const i = this.tracks.findIndex((t) => t.id === this.current); const n = this.tracks[(i + 1) % this.tracks.length]; if (n) await this.play(n.id); return; }
    const id = this.pickNext(); if (id != null) await this.play(id);
  }
  async prev() {
    const id = this.history.pop();
    if (id != null && this.tracks.some((t) => t.id === id)) { const s = await db.songs.get(id); if (s) await this.band.switchTo(id, s.blob); return; }
    const i = this.tracks.findIndex((t) => t.id === this.current); const p = this.tracks[(i - 1 + this.tracks.length) % this.tracks.length]; if (p) await this.band.switchTo(p.id, (await db.songs.get(p.id))!.blob);
  }
}

export const library = new Library();
