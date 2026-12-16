import './lib/world/compat';
import './app.css';
import { mount } from 'svelte';
import { beforeUpgrade } from './lib/premigrate';
import { perfMode, table } from './lib/perf';

if (perfMode) void (async () => {
  const tour = await import('./lib/perfTour');
  (window as unknown as { __aura: unknown }).__aura = { done: false, results: null as unknown, table };
  const out = await tour.run();
  if (!out) return;
  const a = (window as unknown as { __aura: { done: boolean; results: unknown } }).__aura;
  a.results = out; a.done = true;
  const pre = document.createElement('pre');
  pre.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99;margin:0;padding:10px;background:rgba(0,0,0,.85);color:#f3e6cf;font:12px/1.4 monospace;white-space:pre;pointer-events:auto';
  pre.textContent = (out as { label: string; fps: number; p95: number; p99: number; worst: number; dropped: number; frames: number; longTasks: number }[])
    .map((r) => `${r.label.padEnd(24)} ${r.fps.toFixed(1).padStart(5)} fps  p95 ${r.p95.toFixed(1)}  p99 ${r.p99.toFixed(1)}  worst ${r.worst.toFixed(0)}ms  dropped ${r.dropped}/${r.frames}  long ${r.longTasks}`).join('\n');
  document.body.appendChild(pre);
  // the way back from the test (in the Windows app there's no address bar)
  const back = document.createElement('a'); back.href = location.pathname; back.textContent = 'Back to Aura';
  back.style.cssText = 'position:fixed;right:12px;top:12px;z-index:99;padding:8px 12px;background:#f3e6cf;color:#111;font:13px Inter,sans-serif;border-radius:6px;text-decoration:none';
  document.body.appendChild(back);
})();

if (location.search.includes('scene')) import('./lib/scene/preview').then((m) => m.run());
else if (location.search.includes('posetest')) import('./lib/world/posetest').then((m) => m.run());
else if (location.search.includes('cinetest')) import('./lib/world/cinetest').then((m) => m.run());
else {
  // a copy of every table is kept before the database upgrades; the app (and the database) load after it
  await beforeUpgrade();
  const { default: App } = await import('./Root.svelte');
  mount(App, { target: document.getElementById('app')! });
}
