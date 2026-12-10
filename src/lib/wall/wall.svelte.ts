/**
 * The motivation wall's pictures. Stored only on this device (IndexedDB), as a small copy for the wall
 * and a screen-size copy for when one is brought forward. Imports are resized in a worker.
 */
import { db, getSetting, setSetting, type Picture } from '../db';
import { dayKey } from '../time';
import { mirrorPicture, unmirrorPicture } from '../backup';

export interface Pic { id: number; name: string; w: number; h: number; order: number; pinned: boolean; thumb: string; }

let worker: Worker | null = null, seq = 0;
const pending = new Map<number, (r: { thumb?: Blob; full?: Blob; w?: number; h?: number; error?: string }) => void>();
function resize(file: Blob) {
  worker ??= new Worker(new URL('./resize.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => { const r = e.data; pending.get(r.id)?.(r); pending.delete(r.id); };
  const id = ++seq;
  return new Promise<{ thumb?: Blob; full?: Blob; w?: number; h?: number; error?: string }>((res) => { pending.set(id, res); worker!.postMessage({ id, file }); });
}

class Wall {
  pics = $state<Pic[]>([]);
  importing = $state(0);
  private urls = new Map<number, string>();

  async load() {
    const all = (await db.pictures.orderBy('order').toArray()).filter((p) => !p.lens);
    for (const [id, u] of this.urls) if (!all.some((p) => p.id === id)) { URL.revokeObjectURL(u); this.urls.delete(id); }
    this.pics = all.map((p) => ({ id: p.id!, name: p.name, w: p.w, h: p.h, order: p.order, pinned: p.pinned, thumb: this.url(p) }));
  }
  private url(p: Picture) { let u = this.urls.get(p.id!); if (!u) { u = URL.createObjectURL(p.thumb); this.urls.set(p.id!, u); } return u; }
  async full(id: number) { const p = await db.pictures.get(id); return p ? URL.createObjectURL(p.full) : null; }

  async add(files: File[]) {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    this.importing += imgs.length;
    let order = this.pics.length ? Math.max(...this.pics.map((p) => p.order)) + 1 : 0;
    for (const f of imgs) {
      const r = await resize(f);
      if (r.thumb && r.full) { const id = await db.pictures.add({ name: f.name, thumb: r.thumb, full: r.full, w: r.w!, h: r.h!, addedAt: Date.now(), order: order++, pinned: false }); void mirrorPicture(id, r.thumb, r.full); }
      this.importing--;
      await this.load();
    }
  }
  /** A Lens progress photo: resized like the Wall's, kept off the Wall, dated. */
  async addLens(file: Blob, date: string) {
    const r = await resize(file); if (!r.thumb || !r.full) throw new Error(r.error ?? 'That photo could not be read.');
    const id = await db.pictures.add({ name: `Lens ${date}`, thumb: r.thumb, full: r.full, w: r.w!, h: r.h!, addedAt: Date.now(), order: -1, pinned: false, lens: date });
    void mirrorPicture(id, r.thumb, r.full); return id;
  }
  async lensPhotos() { return (await db.pictures.filter((p) => !!p.lens).toArray()).sort((a, b) => (a.lens! < b.lens! ? -1 : a.lens! > b.lens! ? 1 : a.addedAt - b.addedAt)); }
  async caption(id: number, text: string) { const c = text.trim().slice(0, 120); await db.pictures.update(id, { caption: c || undefined }); }
  async remove(id: number) { await db.pictures.delete(id); void unmirrorPicture(id); await this.load(); }
  async pin(id: number, v: boolean) { await db.pictures.update(id, { pinned: v }); const p = this.pics.find((x) => x.id === id); if (p) p.pinned = v; }
  async reorder(ids: number[]) {
    this.pics = ids.map((id, k) => ({ ...this.pics.find((p) => p.id === id)!, order: k }));
    await db.transaction('rw', db.pictures, async () => { for (const p of this.pics) await db.pictures.update(p.id, { order: p.order }); });
  }

  /**
   * One picture for a meaningful moment (the end of a won day), at most once a day.
   * Pinned pictures come up three times as often; nothing repeats until the rest have had a turn.
   */
  async moment(): Promise<{ id: number; url: string } | null> {
    if (!this.pics.length) return null;
    const today = dayKey();
    if ((await getSetting<string | null>('wallMomentOn', null)) === today) return null;
    const all = (await db.pictures.toArray()).filter((p) => !p.lens);
    const unseen = all.filter((p) => !p.shownOn); const pool = unseen.length ? unseen : all;
    if (!unseen.length) await db.pictures.toCollection().modify((p: Picture) => { delete p.shownOn; });
    const weighted = pool.flatMap((p) => (p.pinned ? [p, p, p] : [p]));
    const p = weighted[Math.floor(Math.random() * weighted.length)];
    await db.pictures.update(p.id!, { shownOn: today }); await setSetting('wallMomentOn', today);
    return { id: p.id!, url: URL.createObjectURL(p.full) };
  }
}
export const wall = new Wall();
