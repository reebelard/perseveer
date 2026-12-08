import { defineConfig } from 'vite';
// Relative base so the same build runs inside the Android app, from a file, or from any folder on a web host.
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, rollupOptions: { input: { index: 'index.html', look: 'look.html', ps2: 'ps2.html', speed: 'speed.html' } } },
});
