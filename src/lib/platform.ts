/**
 * What the app is running in: the Windows app (Tauri), the Android app (Capacitor) or a plain browser.
 * Access to the Windows app's own data folder, saving files, haptics. Everything here degrades gracefully
 * in a plain browser (tests, the perf page).
 */
export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
/** The Android app: Capacitor's bridge is injected before Aura's code runs. */
export const isNative = () => typeof window !== 'undefined' && !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

/** A light tap under the finger: the phone's haptics in the Android app, a short vibration where a browser allows it. */
export function haptic(kind: 'light' | 'medium' = 'light') {
  if (isNative()) { void import('@capacitor/haptics').then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: kind === 'light' ? ImpactStyle.Light : ImpactStyle.Medium })).catch(() => {}); return; }
  try { navigator.vibrate?.(kind === 'light' ? 8 : 16); } catch { /* no vibration */ }
}

/** Android app: dark system bars that match Aura, set once at start. */
export async function nativeSetup() {
  if (!isNative()) return;
  try { const { StatusBar, Style } = await import('@capacitor/status-bar'); await StatusBar.setStyle({ style: Style.Dark }); await StatusBar.setBackgroundColor({ color: '#08070a' }); } catch { /* defaults are fine */ }
}

/** Android app: the system back gesture or button. The handler returns true when it closed something. */
export async function onBack(handler: () => boolean) {
  if (!isNative()) return () => {};
  const { App } = await import('@capacitor/app');
  const sub = await App.addListener('backButton', () => { if (!handler()) void App.minimizeApp(); });
  return () => void sub.remove();
}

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

/** Base64 of a blob, without building one giant string for the whole file. */
async function base64(b: Blob) {
  const bytes = new Uint8Array(await b.arrayBuffer()); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
/** Save a file the user picked a place for (Windows: a save dialog; Android: the share sheet, so it can go to Files,
 *  Drive or a chat; browser: a download). Large files are written in pieces, so a big backup never sits in memory twice. */
export async function saveAs(name: string, blob: Blob) {
  if (isNative()) {
    try {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');
      const CHUNK = 3 * 1024 * 1024; // a multiple of 3, so the pieces' base64 joins cleanly
      await Filesystem.writeFile({ path: name, data: await base64(blob.slice(0, CHUNK)), directory: Directory.Cache });
      for (let at = CHUNK; at < blob.size; at += CHUNK) await Filesystem.appendFile({ path: name, data: await base64(blob.slice(at, at + CHUNK)), directory: Directory.Cache });
      const { uri } = await Filesystem.getUri({ path: name, directory: Directory.Cache });
      await Share.share({ title: name, files: [uri] });
      return true;
    } catch (e) { if (/cancel/i.test(String((e as Error)?.message ?? e))) return false; throw e; }
  }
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
