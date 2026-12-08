// Look test: one finished character in the world's light, its own hair and stubble, one real celebration,
// and the phoenix beside it for comparison. Runs at an even 60 on the Medium preset.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const A = 'a/', $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search);
const PR = Math.min(devicePixelRatio, 1.75);

// ---------- renderer, scene, light
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const HORIZON = new THREE.Color(0.30, 0.17, 0.10);
scene.fog = new THREE.FogExp2(HORIZON, 0.024);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.03, 400);
const fitFov = () => { camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 52 : 34; camera.updateProjectionMatrix(); };
fitFov();
scene.add(new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'varying vec3 v; void main(){ float h = clamp(v.y * 2.4, 0., 1.); vec3 c = mix(vec3(.30,.17,.10), vec3(.015,.02,.04), pow(h,.55)); gl_FragColor = vec4(c,1.); }',
})));
const sun = new THREE.DirectionalLight(0xffc08a, 1.4);
sun.position.set(-5, 3.2, 5.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 25 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0x5c6f99, 0x2a1c12, 0.35); scene.add(hemi);
const rim = new THREE.DirectionalLight(0x9fbaff, 2.4); rim.position.set(3, 3.5, -4); scene.add(rim);
const key = new THREE.SpotLight(0xffe2cc, 0, 0, Math.PI / 20, 0.9, 1.2); key.position.set(-1.6, 2.1, 1.9); scene.add(key, key.target);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.6, 0.86); composer.addPass(bloom);
const bokeh = new BokehPass(scene, camera, { focus: 3, aperture: 0.002, maxblur: 0.007 }); composer.addPass(bokeh);
composer.addPass(new OutputPass());
composer.setPixelRatio(PR); composer.setSize(innerWidth, innerHeight);
addEventListener('resize', () => { fitFov(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });

// ---------- loading
const manager = new THREE.LoadingManager(), tl = new THREE.TextureLoader(manager), gl = new GLTFLoader(manager);
manager.onProgress = (_, n, t) => { $('state').textContent = `Loading… ${n} / ${t}`; };
const tex = (f, srgb, rep = 1, flip = true) => { const t = tl.load(A + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = flip; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; return t; };

// ---------- the world (the grown stage, as measured in stage 0)
function terrainMat(rep, disp) {
  const m = new THREE.MeshStandardMaterial({ map: tex('terrain_col.jpg', true, rep), normalMap: tex('terrain_nrm.jpg', false, rep), roughnessMap: tex('terrain_rough.jpg', false, rep), color: 0xb8aa98 });
  if (disp) { m.displacementMap = tex('terrain_disp.jpg', false, rep); m.displacementScale = 0.16; m.displacementBias = -0.08; }
  return m;
}
const near = new THREE.Mesh(new THREE.PlaneGeometry(24, 24, 256, 256), terrainMat(8, true)); near.rotation.x = -Math.PI / 2; near.receiveShadow = true; scene.add(near);
const far = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), terrainMat(100, false)); far.rotation.x = -Math.PI / 2; far.position.y = -0.03; far.receiveShadow = true; scene.add(far);
const FIRE = new THREE.Vector3(0.9, 0, 1.6);
const fire = new THREE.Group(); fire.position.copy(FIRE);
const flame = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.48, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.5, 0.35) })); flame.position.y = 0.24; fire.add(flame);
for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09), new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 0.9 })); const a = i / 9 * Math.PI * 2; s.position.set(Math.cos(a) * 0.32, 0.04, Math.sin(a) * 0.32); s.castShadow = true; fire.add(s); }
const fireLight = new THREE.PointLight(0xff8a3a, 6, 0, 2); fireLight.position.y = 0.5; fire.add(fireLight); scene.add(fire);
gl.load(A + 'boulder.glb', (g) => {
  const src = g.scene; const b = new THREE.Box3().setFromObject(src); const k = 2.6 / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
  src.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  [[-3.2, -3.5, 1], [4.5, -6, 1.4], [-6.5, 2, 0.9], [5.5, 3.5, 0.7], [-2, -9, 1.6], [9, -3, 1.2], [0, -13, 2.2], [-9, -7, 1.3]].forEach(([x, z, s], i) => { const c = src.clone(); c.position.set(x, -0.08, z); c.scale.setScalar(k * s); c.rotation.y = i * 1.7; scene.add(c); });
});
gl.load(A + 'grass/grass_medium_01_2k.gltf', (g) => {
  const kinds = []; g.scene.traverse((o) => { if (o.isMesh && /tall_|small_/.test(o.name)) kinds.push(o); });
  const per = Math.ceil(1800 / kinds.length), m = new THREE.Matrix4(), p = new THREE.Vector3(), r = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const k of kinds) {
    const mat = k.material; mat.alphaTest = 0.4; mat.transparent = false; mat.side = THREE.DoubleSide;
    const im = new THREE.InstancedMesh(k.geometry, mat, per); im.receiveShadow = true; im.frustumCulled = false;
    for (let i = 0; i < per; i++) { const a = Math.random() * 6.283, d = 1.4 + Math.sqrt(Math.random()) * 11.5; p.set(Math.cos(a) * d, -0.03, Math.sin(a) * d); if (p.distanceTo(FIRE) < 0.6) p.x += 1.2; r.setFromAxisAngle(up, Math.random() * 6.283); s.setScalar(0.7 + Math.random() * 0.8); im.setMatrixAt(i, m.compose(p, r, s)); }
    scene.add(im);
  }
});
new HDRLoader(manager).load(A + 'sky.hdr', (t) => { t.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(t).texture; scene.environmentIntensity = 0.3; t.dispose(); pm.dispose(); });

// fireflies and embers (embers burst in the celebration)
function points(n, size, color) {
  const pos = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); p.frustumCulled = false; scene.add(p); return { p, pos, g };
}
const flies = points(450, 0.045, new THREE.Color(3, 2.2, 0.8)), flySeed = Float32Array.from({ length: 450 * 3 }, (_, i) => i % 3 === 1 ? 0.3 + Math.random() * 2.2 : (Math.random() - 0.5) * 24);
const EMB = 260, embers = points(EMB, 0.03, new THREE.Color(5, 1.8, 0.4)), emb = Array.from({ length: EMB }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
function burst() { for (const e of emb) { const a = Math.random() * 6.283, r = Math.random() * 0.5; Object.assign(e, { x: FIRE.x + Math.cos(a) * r, y: 0.3, z: FIRE.z + Math.sin(a) * r, vx: (Math.random() - 0.5) * 0.5 - 0.25, vy: 0.6 + Math.random() * 1.4, vz: (Math.random() - 0.5) * 0.5 - 0.35, life: 2 + Math.random() * 3 }); } }

// ---------- the character
const SHELL = `float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 hash3(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }`;
const MARKS = { value: 0, target: 0 }, TIME = { value: 0 };
function skinMaterial(old) {
  const ao = tex('skin_ao.png', false, 1, false);
  const pores = poreNormal();
  const m = new THREE.MeshPhysicalMaterial({ name: 'Skin', map: old.map, color: new THREE.Color(0.72, 0.52, 0.40), roughness: 0.56, aoMap: ao, aoMapIntensity: 1,
    sheen: 0.25, sheenRoughness: 0.65, sheenColor: new THREE.Color(0.9, 0.45, 0.35), normalMap: pores, normalScale: new THREE.Vector2(0.2, 0.2), specularIntensity: 0.6 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uMarks = MARKS; s.uniforms.uTime = TIME;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mask; attribute vec2 huv; varying vec4 vMask; varying vec2 vSkinUv; varying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = mask; vSkinUv = huv; vObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMask; varying vec2 vSkinUv; varying vec3 vObj; uniform float uMarks, uTime;\n${SHELL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float speck = hash2(floor(vSkinUv * 2600.0));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.45, 0.43) * mix(0.8, 1.1, speck), vMask.g * 0.85);  // stubble shadow
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.37, 0.35), vMask.b * 0.85);                        // scalp under the hair`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // the marks (an unlockable layer): glowing cracks down one side of the face and neck, and over the hands
        if (uMarks > 0.001) {
          float region = smoothstep(0.012, 0.05, vObj.x) * smoothstep(1.40, 1.46, vObj.y) * (1.0 - smoothstep(1.70, 1.74, vObj.y));
          region = max(region, smoothstep(0.30, 0.36, abs(vObj.x)) * (1.0 - smoothstep(0.95, 1.0, vObj.y)));
          if (region > 0.0) {
            vec3 p = vObj * 30.0, ip = floor(p), fp = fract(p); float d1 = 8.0, d2 = 8.0;
            for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec3 g = vec3(float(i), float(j), float(k)), r = g + hash3(ip + g) - fp; float d = dot(r, r);
              if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
            }
            float edge = sqrt(d2) - sqrt(d1);
            float crack = (1.0 - smoothstep(0.018, 0.075, edge)) * smoothstep(0.32, 0.5, hash3(floor(vObj * 9.0)).x);
            float spread = 1.0 - smoothstep(0.05, 0.3, distance(vObj, vec3(0.06, 1.47, 0.02)) - 0.04 * hash3(floor(vObj * 20.0)).y);   // strongest at the neck, fading up the cheek
            float k = crack * region * uMarks * max(spread, 0.25 * step(vObj.y, 1.0));
            totalEmissiveRadiance += vec3(4.6, 1.5, 0.3) * k * (0.8 + 0.2 * sin(uTime * 2.0 + vObj.y * 40.0));
            diffuseColor.rgb *= 1.0 - 0.4 * k;
          }
        }`);
  };
  return m;
}
function poreNormal(size = 256) {
  const h = new Float32Array(size * size).map(() => Math.random());
  for (let k = 0; k < 2; k++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x; h[i] = (h[i] * 2 + h[y * size + (x + 1) % size] + h[((y + 1) % size) * size + x]) / 4; }
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), im = g.createImageData(size, size), v = new THREE.Vector3();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x; v.set(-(h[y * size + (x + 1) % size] - h[y * size + (x - 1 + size) % size]) * 3, -(h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x]) * 3, 1).normalize();
    im.data.set([(v.x * .5 + .5) * 255, (v.y * .5 + .5) * 255, (v.z * .5 + .5) * 255, 255], i * 4);
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(28, 28); return t;
}
/** Hair and stubble grown in shells: copies of the scalp (or the beard area) pushed out along the skin, each drawing only
 *  the cross-sections of strands that reach that high. Short hair reads as real hair this way, at a phone's cost. */
function shells(body, channel, layers, length, cell, root, tip, comb) {
  const g0 = body.geometry, mask = g0.getAttribute('mask'), idx = g0.index.array, pos = g0.getAttribute('position'), uv = g0.getAttribute('uv');
  const keep = []; let wsum = 0, usum = 0; const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    const v = [idx[i], idx[i + 1], idx[i + 2]];
    if (Math.max(...v.map((k) => mask.getComponent(k, channel))) < 0.02) continue;
    keep.push(...v); a.fromBufferAttribute(pos, v[0]); b.fromBufferAttribute(pos, v[1]); wsum += a.distanceTo(b);
    usum += Math.hypot(uv.getX(v[0]) - uv.getX(v[1]), uv.getY(v[0]) - uv.getY(v[1]));
  }
  const dens = (wsum / usum) / cell; // strand cells per UV unit, so each cell is `cell` metres wide on the head
  const geo = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'huv', 'skinIndex', 'skinWeight', 'mask']) geo.setAttribute(n, g0.getAttribute(n)); geo.setIndex(keep);
  const out = [];
  for (let L = 1; L <= layers; L++) {
    const t = L / layers;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, envMapIntensity: 0.5 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = { value: t }; s.uniforms.uLen = { value: length }; s.uniforms.uDens = { value: dens };
      s.uniforms.uRoot = { value: new THREE.Color(root) }; s.uniforms.uTip = { value: new THREE.Color(tip) }; s.uniforms.uComb = { value: new THREE.Vector3(...comb) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mask; attribute vec2 huv; uniform float uT, uLen; uniform vec3 uComb; varying float vL, vC; varying vec2 vHuv;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vL = mask.${'rgb'[channel]}; vC = mask.${channel === 0 ? 'b' : 'g'}; vHuv = huv; float hh = uT * uLen * vL;
          transformed += normalize(objectNormal) * hh + uComb * hh * uT;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uT, uDens; uniform vec3 uRoot, uTip; varying float vL, vC; varying vec2 vHuv;\n${SHELL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          if (vL < 0.02) discard;
          vec2 gq = vHuv * uDens; vec2 id = floor(gq); vec2 f = fract(gq) - 0.5;
          if (vC < 0.12 + 0.75 * hash2(id + 2.2) * (1.0 - smoothstep(0.55, 0.95, vC))) discard;   // a ragged, natural edge
          float len = mix(0.55, 1.0, hash2(id + 4.1));
          if (uT > len) discard;
          vec2 off = (vec2(hash2(id), hash2(id + 17.3)) - 0.5) * 0.45;
          float rad = 0.46 * (1.0 - uT / len);
          float px = length(fwidth(gq));                 // when a strand is smaller than a pixel, keep its coverage, not its outline
          rad = mix(rad, 0.5 * sqrt(rad), clamp(px - 0.5, 0.0, 1.0));
          if (length(f - off) > rad) discard;
          diffuseColor.rgb = mix(uRoot, uTip, uT) * mix(0.45, 1.0, uT) * mix(0.85, 1.15, hash2(id + 9.7));`);
    };
    const sm = new THREE.SkinnedMesh(geo, m); sm.bind(body.skeleton, body.bindMatrix); sm.castShadow = L === 1; sm.receiveShadow = true; sm.frustumCulled = false;
    sm.position.copy(body.position); sm.quaternion.copy(body.quaternion); sm.scale.copy(body.scale); sm.renderOrder = 1 + L;
    body.parent.add(sm); out.push(sm);
  }
  return out;
}

const CLIPS = {}, REST = {}; let me = null, phoenix = null, headY = 1.62;
function rig(root) {
  const bones = {}; root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const rest = {}; for (const n in bones) rest[n] = bones[n].quaternion.clone();
  const hips = bones.root, hipsRest = hips ? hips.position.clone() : null;
  return { root, bones, rest, hips, hipsRest };
}
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
/** The app's own clip playback: each clip slerped over the pose by its weight; hips height as captured. */
function pose(R, layers) {
  for (const n in R.bones) R.bones[n].quaternion.copy(R.rest[n]);
  if (R.hips) R.hips.position.copy(R.hipsRest);
  for (const { id, t, w } of layers) {
    const c = CLIPS[id]; if (!c || w <= 0) continue;
    const fr = Math.min(c.frames - 1.001, Math.max(0, t * c.fps)), i = Math.floor(fr), j = i + 1, a = fr - i;
    for (const n in c.bones) { const b = R.bones[n]; if (!b) continue; _q1.fromArray(c.bones[n], i * 4).slerp(_q2.fromArray(c.bones[n], j * 4), a); b.quaternion.slerp(_q1.premultiply(R.rest[n]), w); }
    if (R.hips && c.root.length) { _v.fromArray(c.root, i * 3).lerp(new THREE.Vector3().fromArray(c.root, j * 3), a); R.hips.position.y += _v.y * w; }
  }
}
for (const id of ['breathing', 'kneelup', 'nod']) fetch(A + id + '.json').then((r) => r.json()).then((c) => { CLIPS[id] = c; });

gl.load(A + 'look.glb', (g) => {
  const root = g.scene; let body;
  const suitAo = tex('suit_ao.png', false, 1, false);
  root.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; const m = o.material, n = m.name;
    if (n === 'Skin') { body = o; const gm = o.geometry; gm.setAttribute('mask', gm.getAttribute('color') ?? gm.getAttribute('color_0')); gm.deleteAttribute('color'); gm.setAttribute('huv', gm.getAttribute('uv')); o.material = skinMaterial(m); }
    else if (n === 'Iris') o.material = new THREE.MeshPhysicalMaterial({ map: m.map, roughness: 0.05, clearcoat: 1, alphaTest: 0.5 });
    else if (n === 'Brows' || n === 'Lashes') { m.alphaTest = 0.4; m.transparent = false; m.side = THREE.DoubleSide; m.color.setRGB(0.07, 0.055, 0.05); }
    else if (n === 'Top' || n === 'Trousers') o.material = new THREE.MeshPhysicalMaterial({ color: n === 'Top' ? m.color : new THREE.Color(0.03, 0.03, 0.034), normalMap: m.normalMap, roughness: 0.9, aoMap: suitAo, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.35, 0.35, 0.38) });
    else if (n === 'Shoes') m.roughness = 0.6;
  });
  scene.add(root);
  me = rig(root);
  const box = new THREE.Box3().setFromObject(root); headY = box.max.y - 0.12;
  me.hair = shells(body, 0, 22, 0.032, 0.0011, 0x0c0907, 0x3a2a20, [0, -0.25, 0.35]);
  me.stubble = shells(body, 1, 6, 0.0035, 0.0005, 0x090706, 0x221a16, [0, -0.4, 0]);
});
gl.load(A + 'phoenix/phoenix.json', (g) => {
  phoenix = rig(g.scene); g.scene.position.set(1.15, 0, -0.15); g.scene.visible = false;
  g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  scene.add(g.scene);
});
manager.onLoad = () => { $('state').textContent = ''; };

// ---------- shots and the celebration
let mode = 'close', yaw = 0, pitch = 0, cele = -1, wonShown = false, phx = false;
const look = new THREE.Vector3(), camPos = new THREE.Vector3();
const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3), smooth = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const lerp = (a, b, k) => a + (b - a) * k;
const fitDist = (half) => half / Math.tan(Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
function orbit(dist, h, lookY, t) {
  const a = yaw + Math.sin(t * 0.12) * 0.12, mid = phx ? 0.55 : 0;
  camPos.set(mid + Math.sin(a) * dist, h + pitch, Math.cos(a) * dist); look.set(mid, lookY, 0);
}
// A: low and behind as he kneels by the fire · B: beside him as he rises · C: his face, the light breaks, Won.
const SHOTS = [
  { end: 2.4, cam: (k) => [lerp(-2.4, -2.1, k), 0.55, lerp(1.0, 0.85, k)], look: () => [0.1, 0.62, 0.35], focus: null },
  { end: 5.2, cam: (k) => [lerp(1.6, 1.35, k), lerp(0.8, 1.3, ease(k)), lerp(2.5, 2.2, k)], look: () => [0, hipsY() + 0.42, 0], focus: null },
  { end: 10.5, cam: (k) => [lerp(-0.42, -0.32, k), headY + 0.02, lerp(1.0, 0.78, ease(k))], look: () => [0, headY - 0.02, 0], focus: 'pull' },
];
const _h = new THREE.Vector3(); const hipsY = () => (me.hips.getWorldPosition(_h), _h.y);
function celebration(T) {
  // the body: kneeling, rising, then breathing; the head lifts as the light arrives
  const rise = T < 2.4 ? 2.6 + T * 0.9 : Math.min(6.9, 4.8 + (T - 2.4) * 0.75), toIdle = smooth((T - 5.1) / 0.8);
  const layers = [{ id: 'kneelup', t: rise, w: 1 - toIdle }, { id: 'breathing', t: T, w: toIdle }];
  pose(me, layers);
  const neck = me.bones.neck01 || me.bones.neck02; if (neck) neck.rotateX(-0.12 * smooth((T - 5.6) / 1.2));
  // the shot
  let s = 0; while (s < SHOTS.length - 1 && T > SHOTS[s].end) s++;
  const S = SHOTS[s], k = (T - (s ? SHOTS[s - 1].end : 0)) / (S.end - (s ? SHOTS[s - 1].end : 0));
  camPos.set(...S.cam(k)); look.set(...S.look(k));
  const dFace = camPos.distanceTo(look);
  bokeh.uniforms.focus.value = S.focus === 'pull' ? lerp(camPos.distanceTo(FIRE), dFace, smooth((T - 5.4) / 1.3)) : S.focus ?? dFace;
  // the light: cold and dim, then the sun breaks warm on the cut to his face
  const br = smooth((T - 5.2) / 1.6);
  sun.intensity = lerp(0.5, 2.1, br); sun.color.setRGB(1, lerp(0.62, 0.76, br), lerp(0.42, 0.52, br)); bloom.strength = lerp(0.45, 0.68, br);
  hemi.intensity = lerp(0.22, 0.4, br); fireLight.intensity *= lerp(1.4, 1, br);
  if (T > 5.2 && !celeBurst) { burst(); celeBurst = true; }
  if (T > 7.0 && !wonShown) { $('won').classList.add('show'); wonShown = true; }
  if (T > 9.6) $('won').classList.remove('show');
  if (T > 10.5) { cele = -1; $('bar').classList.remove('away'); setMode(mode); }
}
let celeBurst = false;

// ---------- sound: the app's victory bed, timed so its beat lands as the light breaks
let actx;
function bed(inS) {
  try {
    actx ??= new AudioContext(); const ctx = actx, t0 = ctx.currentTime, tc = t0 + inS, end = tc + 3.6, root = 55 * 0.9, out = ctx.destination;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(240, t0); lp.frequency.linearRampToValueAtTime(2400, tc); lp.frequency.exponentialRampToValueAtTime(300, end);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, tc - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, end); lp.connect(g).connect(out);
    for (const [f, k] of [[root, 1], [root * 1.5, 0.55], [root * 2.01, 0.35]]) { const o = ctx.createOscillator(); o.frequency.value = f; const og = ctx.createGain(); og.gain.value = k * 0.5; o.connect(og).connect(lp); o.start(t0); o.stop(end + 0.05); }
    const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = ctx.createBufferSource(); ns.buffer = n; ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(400, t0); bp.frequency.exponentialRampToValueAtTime(3200, tc); const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(0.05, tc - 0.02); ng.gain.setValueAtTime(0.0001, tc);
    ns.connect(bp).connect(ng).connect(out); ns.start(t0); ns.stop(tc + 0.05);
  } catch {}
}

// ---------- controls
function setMode(m) { mode = m; for (const [id, k] of [['close', 'close'], ['full', 'full']]) $(id).classList.toggle('on', mode === k); }
$('close').onclick = () => { yaw = 0; pitch = 0; setMode('close'); };
$('full').onclick = () => { yaw = 0; pitch = 0; setMode('full'); };
$('mk').onclick = () => { MARKS.target = MARKS.target ? 0 : 1; $('mk').classList.toggle('on', !!MARKS.target); };
$('phx').onclick = () => { phx = !phx; if (phoenix) phoenix.root.visible = phx; $('phx').classList.toggle('on', phx); };
$('cele').onclick = () => { if (!me || !CLIPS.kneelup) return; cele = 0; celeStart = performance.now(); celeBurst = false; wonShown = false; $('bar').classList.add('away'); bed(5.2); };
let celeStart = 0, drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; });
addEventListener('pointermove', (e) => { if (!drag || cele >= 0) return; yaw = drag.yaw - (e.clientX - drag.x) * 0.008; pitch = Math.max(-0.4, Math.min(0.6, drag.pitch + (e.clientY - drag.y) * 0.003)); });
addEventListener('pointerup', () => { drag = null; });

// ---------- the loop, at an even 60
const timer = new THREE.Timer(); let lastDraw = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (now - lastDraw < 14) return; lastDraw = now;              // every other refresh on a 120 Hz screen
  timer.update(now); const dt = Math.min(timer.getDelta(), 0.05), t = timer.getElapsed();
  TIME.value = t; const flare = cele >= 0 ? 1 + 0.8 * Math.max(0, 1 - Math.abs(cele - 5.6) / 1.2) : 1;
  MARKS.value += (MARKS.target * flare - MARKS.value) * Math.min(1, dt * 3);
  fireLight.intensity = 5 + Math.sin(t * 13) * 0.8 + Math.sin(t * 7.3) * 0.6; flame.scale.y = 1 + Math.sin(t * 11) * 0.12;
  for (let i = 0; i < 450; i++) { const j = i * 3; flies.pos[j] = flySeed[j] + Math.sin(t * 0.4 + i) * 0.4; flies.pos[j + 1] = flySeed[j + 1] + Math.sin(t * 0.9 + i * 1.3) * 0.25; flies.pos[j + 2] = flySeed[j + 2] + Math.cos(t * 0.37 + i) * 0.4; }
  flies.g.attributes.position.needsUpdate = true;
  for (let i = 0; i < EMB; i++) { const e = emb[i]; if (e.life > 0) { e.life -= dt; e.vy -= 0.05 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; } else e.y = -9; embers.pos.set([e.x, e.y, e.z], i * 3); }
  embers.g.attributes.position.needsUpdate = true;
  if (me) {
    if (cele >= 0) { cele = Math.max(0, (now - celeStart) / 1000); celebration(cele); }
    else {
      pose(me, [{ id: 'breathing', t, w: 1 }]);
      sun.intensity = 2.2; sun.color.setRGB(1, 0.75, 0.54); bloom.strength = 0.5; hemi.intensity = 0.35;
      if (mode === 'close') { orbit(phx ? fitDist(0.85) : 0.9, headY + 0.03, headY - 0.03, t); key.intensity = 26; } else { orbit(phx ? 4.6 : 3.8, 1.25, 0.95, t); key.intensity = 0; }
      key.target.position.set(0, headY, 0);
      bokeh.uniforms.focus.value = camPos.distanceTo(look);
    }
    if (phoenix) pose(phoenix, [{ id: 'breathing', t: t + 1.7, w: 1 }]);
    camera.position.copy(camPos); camera.lookAt(look);
  }
  composer.render();
}
if (Q.has('celebrate')) { const w = setInterval(() => { if (me && CLIPS.kneelup && CLIPS.breathing) { clearInterval(w); $('cele').onclick(); } }, 200); }
if (Q.has('phoenix')) { const w = setInterval(() => { if (phoenix) { clearInterval(w); $('phx').onclick(); } }, 200); }
if (Q.get('mode') === 'full') setMode('full');
if (Q.has('marks')) $('mk').onclick();
requestAnimationFrame(loop);
window.__look = { get cele() { return cele; }, hips: () => { const v = new THREE.Vector3(); me.hips.getWorldPosition(v); return [v.toArray(), me.hips.position.toArray(), me.hipsRest.toArray()]; }, cam: () => camera.position.toArray(), clips: () => Object.keys(CLIPS), me: () => !!me };
