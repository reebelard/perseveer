/**
 * The Android home-screen widget: today's musts. The app writes them to a small file the widget reads, then asks it
 * to redraw (a tiny native plugin, added in CI by tools/android). Elsewhere this does nothing.
 */
import { registerPlugin } from '@capacitor/core';
import { isNative } from './platform';

const Widget = registerPlugin<{ refresh(): Promise<void> }>('Widget');
let timer = 0;
export interface WidgetDay { day: number; done: number; total: number; won: boolean; streak: number; musts: { t: string; d: boolean }[] }
export function updateWidget(d: WidgetDay) {
  if (!isNative()) return;
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    try {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
      await Filesystem.writeFile({ path: 'widget.json', data: JSON.stringify({ ...d, at: Date.now() }), directory: Directory.Data, encoding: Encoding.UTF8 });
      await Widget.refresh();
    } catch { /* no widget is fine */ }
  }, 800);
}
