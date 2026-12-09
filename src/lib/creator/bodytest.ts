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
import { skinMaterial, SKIN_BASES, type SkinBase } from './skin';

export const EXTREMES: Record<string, Shape> = {
  default: { macro: DEFAULT_MACRO, s: {} },
  smallest: { macro: { ...DEFAULT_MACRO, height: 0, weight: 0.15, muscle: 0.3, gender: 0.35 }, s: {} },
  tallest: { macro: { ...DEFAULT_MACRO, height: 1, gender: 1, proportions: 1 }, s: {} },
  heaviest: { macro: { ...DEFAULT_MACRO, weight: 1, muscle: 0.35 }, s: {} },
  muscular: { macro: { ...DEFAULT_MACRO, muscle: 1, weight: 0.65, gender: 1 }, s: {} },
  female: { macro: { ...DEFAULT_MACRO, gender: 0, height: 0.45, weight: 0.4 }, s: {} }
};

/**
 * ?facemap: the default face, front on and orthographic, for building the photo landmarks' places on the body
 * (tools/creator/facemap.py runs MediaPipe on this render and asks raycast() where each landmark lands).
 */
async function facemap(q: URLSearchParams) {
  document.body.innerHTML = ''; const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'; document.body.appendChild(c);
  const R = new THREE.WebGLRenderer({ canvas: c, antialias: true }); R.setPixelRatio(1); R.setSize(innerWidth, innerHeight, false);
  const scene = new THREE.Scene(); scene.background = L(0x8a8a8a);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.6)); const d = new THREE.DirectionalLight(0xffffff, 0.8); d.position.set(0.3, 0.6, 2); scene.add(d);
  // &light=side: a warm key light from one side, like a window (for testing that the photo's shading is evened out)
  if (q.get('light') === 'side') { d.position.set(-2, 0.8, 1); d.intensity = 2.2; d.color.set(0xffe2c0); }
  const body = await loadBody();
  const yaw = +(q.get('yaw') ?? 0);
  // &s=<json sliders> &g=<gender> renders a known face (for testing the photo fit against it)
  const look = { macro: { ...DEFAULT_MACRO, gender: +(q.get('g') ?? 0.5) }, s: JSON.parse(q.get('s') ?? '{}') as Record<string, number> };
  // &skin=<base>&tone=&under=&stubble=: another skin (test photos with a skin the fit has to find)
  const sk = await skinMaterial({ base: (q.get('skin') ?? 'even') as SkinBase, tone: +(q.get('tone') ?? 0.35), under: +(q.get('under') ?? 0.2), hair: '#2a1d16', scalp: 0, stubble: +(q.get('stubble') ?? 0) });
  const f = figure(body, look, sk.material); f.wear(await Promise.all(['eyes', 'brows'].map((id) => loadPiece(id)))); f.colour({ hair: '#2a1d16', iris: 'brown' });
  scene.add(f.root); f.root.rotation.y = yaw; f.root.updateMatrixWorld(true);
  const head = f.root.getObjectByName('head')!; const hp = new THREE.Vector3(); head.getWorldPosition(hp);
  const half = 0.17, aspect = innerWidth / innerHeight;
  // &persp=<metres>: a phone's camera at that distance instead of the orthographic one (photos are perspective)
  const dist = +(q.get('persp') ?? 0);
  const cam = dist ? new THREE.PerspectiveCamera((2 * Math.atan(half / (dist - 0.1)) * 180) / Math.PI, aspect, 0.01, 10) : new THREE.OrthographicCamera(-half * aspect, half * aspect, half, -half, 0.01, 10);
  if (dist) { cam.position.set(hp.x, hp.y + 0.07, hp.z + dist); cam.lookAt(hp.x, hp.y + 0.07, hp.z); }
  else { cam.position.set(hp.x, hp.y + 0.09, 2); cam.lookAt(hp.x, hp.y + 0.09, 0); }
  cam.updateProjectionMatrix();
  R.render(scene, cam);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  (window as unknown as Record<string, unknown>).__facemap = {
    /** pixels (x, y from the top left) -> [welded a, b, c, bary u, v, w] on the body, or null where nothing is hit */
    raycast(pts: [number, number][]) {
      return pts.map(([x, y]) => {
        ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
        const hit = ray.intersectObject(f.mesh, false)[0]; if (!hit || !hit.face || !hit.barycoord) return null;
        const w = body.weld; return [w[hit.face.a], w[hit.face.b], w[hit.face.c], hit.barycoord.x, hit.barycoord.y, hit.barycoord.z];
      });
    }
  };
}

export async function run() {
  const q0 = new URLSearchParams(location.search); if (q0.has('facemap')) return facemap(q0);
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
