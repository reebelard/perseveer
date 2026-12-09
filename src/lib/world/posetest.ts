/** Dev only (?posetest=id&dark=1&open=0...): one character, fixed camera, for checking poses. */
import './compat';
import * as THREE from 'three';
import { loadCharacter, L, type CharacterId } from './characters';
import { REACTIONS, shape } from './reactions';
import { createPipeline } from './render';
export async function run() {
  const q = new URLSearchParams(location.search), id = (q.get('posetest') || 'hero') as CharacterId;
  const n = (k: string, d = 0) => +(q.get(k) ?? d);
  document.body.innerHTML = ''; const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'; document.body.appendChild(c);
  const R = new THREE.WebGLRenderer({ canvas: c }); const scene = new THREE.Scene(); scene.background = L(0x1a1816);
  const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 50); cam.position.set(n('cx', 0.4), 1.5, n('cz', 5.2)); cam.lookAt(0, 1.05, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 0.9)); const d = new THREE.DirectionalLight(0xffffff, 1.4); d.position.set(2, 4, 3); scene.add(d);
  const ch = await loadCharacter(id); scene.add(ch.root); ch.root.rotation.y = n('ry', 0);
  const pipe = createPipeline(R, scene, cam, { bloom: [0.2, 0.4, 0.9] }); pipe.resize(innerWidth, innerHeight); pipe.prepare();
  // &rv=N shows reaction N at &rt (0..1), or at its fullest with &rt=peak
  let reacts: { v: number; t: number; k: number; r?: import('./reactions').Reaction }[] | undefined;
  if (q.has('rv')) {
    const R = REACTIONS[id][n('rv')], at = (t: number) => R.moves.reduce((a, m) => a + Math.abs(shape(m.s, t)), 0);
    let t = n('rt', 0.3); if (q.get('rt') === 'peak') { let best = 0; for (let x = 0.02; x < 1; x += 0.01) if (at(x) > best) { best = at(x); t = x; } }
    reacts = [{ v: n('rv'), t, k: n('rk', 1) }];
  }
  // &mv=<json moves>: try a celebration's bone moves at full strength (shape 'keep', fully in)
  if (q.has('mv')) reacts = [...(reacts ?? []), { v: -1, t: 0.9, k: 1, r: { name: 'try', dur: 1, tier: 3, moves: JSON.parse(q.get('mv')!) } }];
  for (let i = 0; i <= 40; i++) ch.pose({ reacts, time: 3 + i / 60, dark: n('dark'), rise: n('rise'), open: n('open'), headUp: n('head'), wings: n('wings'), reduce: false, most: n('most'), slow: n('slow'), react: n('react'), wind: n('wind', 0.3), look: n('look'), lookY: n('looky') });
  pipe.render(performance.now(), new THREE.Vector3(0, 1, 0)); pipe.render(performance.now() + 16, new THREE.Vector3(0, 1, 0));
  (window as unknown as { __posed: boolean }).__posed = true;
}
