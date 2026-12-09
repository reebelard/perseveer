/**
 * Dev only (?bodytest[&clip=fightidle&t=1.2][&face=1]): the creator's body on six bodies side by side (the default and the five
 * extremes), each re-fitted and playing the same captured clip, plus numbers for the check: how far each body's feet
 * are from the floor. Sets window.__body when done.
 */
import '../world/compat';
import * as THREE from 'three';
import { L, loadClip, characterFrom } from '../world/characters';
import { createPipeline } from '../world/render';
import { loadBody, DEFAULT_MACRO, type Shape } from './body';
import { figure, loadPiece } from './figure';
import { skinMaterial, SKIN_BASES } from './skin';

export const EXTREMES: Record<string, Shape> = {
  default: { macro: DEFAULT_MACRO, s: {} },
  smallest: { macro: { ...DEFAULT_MACRO, height: 0, weight: 0.15, muscle: 0.3, gender: 0.35 }, s: {} },
  tallest: { macro: { ...DEFAULT_MACRO, height: 1, gender: 1, proportions: 1 }, s: {} },
  heaviest: { macro: { ...DEFAULT_MACRO, weight: 1, muscle: 0.35 }, s: {} },
  muscular: { macro: { ...DEFAULT_MACRO, muscle: 1, weight: 0.65, gender: 1 }, s: {} },
  female: { macro: { ...DEFAULT_MACRO, gender: 0, height: 0.45, weight: 0.4 }, s: {} }
};

export async function run() {
  const q = new URLSearchParams(location.search), clipId = q.get('clip') ?? 'fightidle', at = +(q.get('t') ?? 1.2), face = q.has('face');
  document.body.innerHTML = ''; const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'; document.body.appendChild(c);
  const R = new THREE.WebGLRenderer({ canvas: c }); const scene = new THREE.Scene(); scene.background = L(0x1a1816);
  const cam = new THREE.PerspectiveCamera(face ? 22 : 30, innerWidth / innerHeight, 0.1, 50);
  if (face) { cam.position.set(0, 1.62, 3.2); cam.lookAt(0, 1.55, 0); } else { cam.position.set(0, 1.25, 8.6); cam.lookAt(0, 0.95, 0); }
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 0.9)); const d = new THREE.DirectionalLight(0xffffff, 1.5); d.position.set(2, 4, 3); scene.add(d);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 6), new THREE.MeshStandardMaterial({ color: L(0x2a2622) })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const body = await loadBody(); await loadClip(clipId);
  const clip = (await fetch(`motion/${clipId}.json`).then((r) => r.json())) as { fps: number; frames: number; bones: Record<string, number[]>; root: number[] };
  const out: Record<string, { feet: number; height: number }> = {};
  // &faces=1: six random faces (every face slider at up to +-0.7), seeded so they're the same each run
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const FACE_G = new Set(['head', 'forehead', 'eyebrows', 'eyes', 'nose', 'mouth', 'cheek', 'chin', 'ears']);
  const looks: Record<string, Shape> = q.has('faces')
    ? Object.fromEntries([0, 1, 2, 3, 4, 5].map((k) => [`face${k}`, { macro: { ...DEFAULT_MACRO, gender: k % 2 ? 1 : 0.1 },
        s: Object.fromEntries([...body.slider].filter(([, v]) => FACE_G.has(v.g)).map(([id]) => [id, (rnd() * 2 - 1) * 0.7])) }]))
    : EXTREMES;
  const names = Object.keys(looks), gap = face ? 0.55 : 0.95; let refHips: number | undefined;
  // &wear=eyes,brows,lashes,tunic,boots,short02
  const wearing = await Promise.all((q.get('wear') ?? '').split(',').filter(Boolean).map((id) => loadPiece(id)));
  for (const [k, name] of names.entries()) {
    // six different skins: base, tone and undertone, hair colour, iris
    const HAIR = ['#1c1410', '#3b2a1e', '#0e0c0b', '#6b4a2e', '#8a6a4a', '#2a1d16'], IRIS = ['brown', 'green', 'brownlight', 'grey', 'blue', 'bluegreen'];
    const sk = await skinMaterial({ base: SKIN_BASES[k % 6], tone: [0.15, 0.4, 0.85, 0.1, 0.55, 0.95][k], under: [0, 0.6, 0.2, -0.6, 0.4, -0.2][k], hair: HAIR[k], scalp: q.has('scalp') ? 1 : 0, stubble: k % 2 ? 0.8 : 0 });
    const bm = figure(body, looks[name], sk.material);
    if (wearing.length) bm.wear(wearing);
    bm.colour({ hair: HAIR[k], iris: IRIS[k] });
    const ch = characterFrom('hero', bm.root, bm.hipsRest);
    bm.root.position.x = (k - (names.length - 1) / 2) * gap; scene.add(bm.root);
    ch.pose({ time: 3, dark: 0, rise: 0, open: 0, headUp: 1, wings: 0, reduce: true });
    // the clip at `at` seconds, full weight, on top of the rest pose (as the app's playClip does)
    const fr = Math.min(clip.frames - 1, Math.round(at * clip.fps)), byName: Record<string, THREE.Bone> = {};
    bm.root.traverse((o) => { if ((o as THREE.Bone).isBone) byName[o.name] = o as THREE.Bone; });
    if (!q.has('rest')) for (const b in clip.bones) { const bn = byName[b]; if (!bn) continue; bn.quaternion.multiply(new THREE.Quaternion().fromArray(clip.bones[b], fr * 4)); }
    // the clip's hips movement, scaled by leg length (clips were captured for the default body's hips height)
    if (!q.has('rest') && clip.root.length) {
      const ref = refHips ??= bm.hipsRest.y, k = bm.hipsRest.y / ref, hips = byName['root'];
      hips.position.y += clip.root[fr * 3 + 1] * k;
    }
    bm.root.updateMatrixWorld(true);
    // measure: the skinned body's lowest point (feet on the floor) and its height
    const v = new THREE.Vector3(); let lo = Infinity, hi = -Infinity;
    const n = bm.mesh.geometry.attributes.position.count;
    for (let i = 0; i < n; i++) { bm.mesh.getVertexPosition(i, v); v.applyMatrix4(bm.mesh.matrixWorld); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
    out[name] = { feet: Math.round(lo * 1000) / 1000, height: Math.round(hi * 1000) / 1000 };
  }
  const pipe = createPipeline(R, scene, cam, { bloom: [0.2, 0.4, 0.95] }); pipe.resize(innerWidth, innerHeight); pipe.prepare();
  pipe.render(performance.now(), new THREE.Vector3(0, 1, 0)); pipe.render(performance.now() + 16, new THREE.Vector3(0, 1, 0));
  (window as unknown as { __body: unknown }).__body = out;
}
