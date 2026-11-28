/**
 * What the app is running in, and access to the Windows app's own data folder.
 * Everything here degrades gracefully in a plain browser (the phone build later, tests, the perf page).
 */
export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

type FS = typeof import('@tauri-apps/plugin-fs');
let fsP: Promise<FS | null> | null = null;
/** The Tauri file system, or null outside the Windows app. */
export function fs(): Promise<FS | null> {
  fsP ??= isTauri() ? import('@tauri-apps/plugin-fs').catch(() => null) : Promise.resolve(null);
  return fsP;
}

/** Write a file under Aura's app-data folder (creating folders as needed). */
export async function writeData(path: string, data: Blob | Uint8Array | string) {
  const f = await fs(); if (!f) return false;
  const base = { baseDir: f.BaseDirectory.AppData };
  const dir = path.split('/').slice(0, -1).join('/');
  if (dir && !(await f.exists(dir, base))) await f.mkdir(dir, { ...base, recursive: true });
  if (typeof data === 'string') await f.writeTextFile(path, data, base);
  else await f.writeFile(path, data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data, base);
  return true;
}
export async function readData(path: string): Promise<Uint8Array | null> {
  const f = await fs(); if (!f) return null;
  try { return await f.readFile(path, { baseDir: f.BaseDirectory.AppData }); } catch { return null; }
}
export async function readDataText(path: string): Promise<string | null> {
  const f = await fs(); if (!f) return null;
  try { return await f.readTextFile(path, { baseDir: f.BaseDirectory.AppData }); } catch { return null; }
}
export async function listData(dir: string): Promise<string[]> {
  const f = await fs(); if (!f) return [];
  try { return (await f.readDir(dir, { baseDir: f.BaseDirectory.AppData })).filter((e) => e.isFile).map((e) => e.name); } catch { return []; }
}
export async function removeData(path: string) {
  const f = await fs(); if (!f) return;
  try { await f.remove(path, { baseDir: f.BaseDirectory.AppData }); } catch { /* already gone */ }
}

/** Ask the browser engine to never clear Aura's database to free space (it is "best effort" otherwise). */
export async function persistStorage() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist(); return true; } catch { return false; }
}

/** Save a file the user picked a place for (Windows: a save dialog; browser: a download). */
export async function saveAs(name: string, blob: Blob) {
  if (isTauri()) {
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const path = await save({ defaultPath: name, filters: [{ name: 'Aura backup', extensions: ['aura'] }] });
      if (!path) return false;
      const f = (await fs())!; await f.writeFile(path, new Uint8Array(await blob.arrayBuffer()));
      return true;
    } catch { /* fall through to a download */ }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
