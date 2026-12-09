import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';

/**
 * MediaPipe's face reader runs from local files (photos never leave the device, and it works offline): its WebAssembly
 * comes from the npm package and is copied into public/mediapipe/ for dev and build (kept out of git); the model,
 * face_landmarker.task, is committed there.
 */
function mediapipe(): Plugin {
  const copy = () => {
    const from = 'node_modules/@mediapipe/tasks-vision/wasm/', to = 'public/mediapipe/';
    mkdirSync(to, { recursive: true });
    // the runtime, and its licence and notices (Apache-2.0 asks that both travel with it)
    const files: [string, string][] = [[from + 'vision_wasm_internal.js', 'vision_wasm_internal.js'], [from + 'vision_wasm_internal.wasm', 'vision_wasm_internal.wasm'],
      [from + '../LICENSE', 'vision_wasm_LICENSE.txt'], [from + '../NOTICE', 'vision_wasm_NOTICE.txt']];
    for (const [src, name] of files)
      if (!existsSync(to + name) || statSync(to + name).size !== statSync(src).size) copyFileSync(src, to + name);
  };
  return { name: 'mediapipe-wasm', config: copy };
}

// Tauri expects a fixed port in dev and relative asset paths in the bundle.
export default defineConfig({
  plugins: [mediapipe(), svelte()],
  base: './',
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 }
});
