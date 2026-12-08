// Stage 0 phone proof. Renders the heaviest scene the new plan needs and measures every frame.
// Not part of the app: it exists to decide, on real devices, whether the web stack holds the bar.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const Q = new URLSearchParams(location.search);
const QUICK = Q.has('quick'); // headless check: short phases
const A = 'a/';
const $ = (id) => document.getElementById(id);

const PRESETS = {
  high: { pr: Math.min(devicePixelRatio, 2), shadow: 2048, dof: true, grass: 2400, flies: 600 },
  medium: { pr: Math.min(devicePixelRatio, 1.75), shadow: 2048, dof: true, grass: 1800, flies: 450 },
  balanced: { pr: Math.min(devicePixelRatio, 1.5), shadow: 1024, dof: false, grass: 1200, flies: 300 },
};
const PHASES = [
  { name: 'Display rate (empty)', preset: 'balanced', shot: 'empty', secs: 3 },
  { name: 'World · High', preset: 'high', shot: 'world', secs: 20 },
  { name: 'World · Medium', preset: 'medium', shot: 'world', secs: 20 },
  { name: 'World · Balanced', preset: 'balanced', shot: 'world', secs: 15 },
  { name: 'Creator · Medium, sliders on CPU', preset: 'medium', shot: 'creator', secs: 15 },
  { name: 'Celebration · Medium', preset: 'medium', shot: 'celebrate', secs: 12 },
];
const WARMUP = QUICK ? 0.5 : 3;

// ---------- renderer, scene
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.info.autoReset = false;
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const FOG = new THREE.Color(0.36, 0.2, 0.11);
scene.fog = new THREE.FogExp2(FOG, 0.022);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 400);

const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'varying vec3 v; void main(){ float h = clamp(v.y * 2.2, 0., 1.); vec3 c = mix(vec3(.36,.2,.11), vec3(.02,.025,.045), pow(h,.6)); gl_FragColor = vec4(c,1.); }',
}));
scene.add(sky);

const sun = new THREE.DirectionalLight(0xffc48a, 2.4);
sun.position.set(-6, 5, 4); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0x6a7da8, 0x2a1c12, 0.45); scene.add(hemi);
const studio = new THREE.SpotLight(0xffe8d6, 0, 0, Math.PI / 6, 0.6, 1.5); studio.position.set(1.2, 2.4, 2.2); scene.add(studio, studio.target);
const rim = new THREE.DirectionalLight(0x9db8ff, 1.2); rim.position.set(2, 3, -4); scene.add(rim);

// ---------- post
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.6, 0.85); composer.addPass(bloom);
const bokeh = new BokehPass(scene, camera, { focus: 5, aperture: 0.0025, maxblur: 0.008 }); composer.addPass(bokeh);
composer.addPass(new OutputPass());

// ---------- assets
const manager = new THREE.LoadingManager();
const tl = new THREE.TextureLoader(manager), gl = new GLTFLoader(manager);
const ready = { assets: false, clips: 0 };
const check = () => { if (ready.assets && ready.clips === 2) { $('loadstate').textContent = 'Ready.'; $('go').disabled = false; } };
const tick = () => { ready.clips++; check(); };
manager.onProgress = (_, n, total) => { if (!ready.assets) $('loadstate').textContent = `Loading… ${n} / ${total}`; };
manager.onLoad = () => { ready.assets = true; check(); };
const tex = (f, srgb, rep) => { const t = tl.load(A + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; return t; };

function terrainMat(rep, disp) {
  const m = new THREE.MeshStandardMaterial({
    map: tex('terrain_col.jpg', true, rep), normalMap: tex('terrain_nrm.jpg', false, rep), roughnessMap: tex('terrain_rough.jpg', false, rep),
  });
  if (disp) { m.displacementMap = tex('terrain_disp.jpg', false, rep); m.displacementScale = 0.16; m.displacementBias = -0.08; }
  return m;
}
const near = new THREE.Mesh(new THREE.PlaneGeometry(24, 24, 256, 256), terrainMat(8, true));
near.rotation.x = -Math.PI / 2; near.receiveShadow = true; scene.add(near);
const far = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), terrainMat(100, false));
far.rotation.x = -Math.PI / 2; far.position.y = -0.03; far.receiveShadow = true; scene.add(far);

// fire, and its light
const fire = new THREE.Group(); fire.position.set(1.5, 0, 1.3);
const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.6, 0.4) }));
flame.position.y = 0.25; fire.add(flame);
for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09), new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 0.9 })); const a = i / 9 * Math.PI * 2; s.position.set(Math.cos(a) * 0.32, 0.04, Math.sin(a) * 0.32); s.castShadow = true; fire.add(s); }
const fireLight = new THREE.PointLight(0xff8a3a, 6, 0, 2); fireLight.position.y = 0.5; fire.add(fireLight);
scene.add(fire);

// fireflies
const FLY_MAX = 600, flyPos = new Float32Array(FLY_MAX * 3), flySeed = new Float32Array(FLY_MAX * 3);
for (let i = 0; i < FLY_MAX; i++) { const a = Math.random() * 6.283, r = 2 + Math.random() * 11; flySeed.set([Math.cos(a) * r, 0.3 + Math.random() * 2.2, Math.sin(a) * r], i * 3); }
const flyGeo = new THREE.BufferGeometry(); flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
const flies = new THREE.Points(flyGeo, new THREE.PointsMaterial({ color: new THREE.Color(3, 2.2, 0.8), size: 0.05, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
scene.add(flies);

// pores: a small tiling detail normal, made here (original, no licence)
function poreNormal(size = 256) {
  const h = new Float32Array(size * size); for (let i = 0; i < h.length; i++) h[i] = Math.random();
  for (let pass = 0; pass < 2; pass++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x; h[i] = (h[i] * 2 + h[y * size + (x + 1) % size] + h[((y + 1) % size) * size + x]) / 4;
  }
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const im = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, dx = h[y * size + (x + 1) % size] - h[y * size + (x - 1 + size) % size], dy = h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x];
    const v = new THREE.Vector3(-dx * 3, -dy * 3, 1).normalize();
    im.data.set([(v.x * .5 + .5) * 255, (v.y * .5 + .5) * 255, (v.z * .5 + .5) * 255, 255], i * 4);
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24, 24); return t;
}

let character, sliders = null, mixer, actions = {}, headY = 1.6; const REST = {};
gl.load(A + 'character.glb', (g) => {
  character = g.scene; const pores = poreNormal();
  character.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const m = o.material, n = m.name;
    if (n === 'Skin') {
      o.material = new THREE.MeshPhysicalMaterial({ name: 'Skin', map: m.map, color: new THREE.Color(0.74, 0.57, 0.46), roughness: 0.52,
        sheen: 0.25, sheenRoughness: 0.8, sheenColor: new THREE.Color(1, 0.6, 0.48), normalMap: pores, normalScale: new THREE.Vector2(0.22, 0.22) });
    } else if (['Hair', 'Brows', 'Lashes'].includes(n)) {
      m.alphaTest = 0.35; m.transparent = false; m.side = THREE.DoubleSide; if (n === 'Hair') m.color.setRGB(0.12, 0.09, 0.07);
    } else if (n === 'Iris') { o.material = new THREE.MeshPhysicalMaterial({ map: m.map, roughness: 0.06, clearcoat: 1, alphaTest: 0.5 }); }
    if (o.geometry.morphAttributes.position?.length) sliders = cpuSliders(o);
  });
  scene.add(character);
  const box = new THREE.Box3().setFromObject(character); headY = box.max.y - 0.13;
  character.traverse((o) => { if (o.isBone) REST[o.name] = o.quaternion.clone(); }); // rest pose, before any clip moves it
  mixer = new THREE.AnimationMixer(character);
  for (const id of ['breathing', 'fightidle']) fetch(A + id + '.json').then((r) => r.json()).then((c) => { actions[id] = mixer.clipAction(toClip(id, c)); actions[id].play(); actions[id].weight = id === 'breathing' ? 1 : 0; tick(); });
});
// The creator's sliders run on the CPU: when one moves, its shape is added straight into the mesh. The graphics
// chip only ever draws a plain skinned mesh (the v1 run showed 60 shapes blended on the chip cost ~80 ms a frame).
function cpuSliders(o) {
  const g = o.geometry, dP = g.morphAttributes.position.map((a) => a.array), dN = g.morphAttributes.normal?.map((a) => a.array);
  g.morphAttributes = {}; delete o.morphTargetInfluences; delete o.morphTargetDictionary;
  return { pos: g.attributes.position, nrm: g.attributes.normal, dP, dN, w: new Float32Array(dP.length) };
}
function moveSlider(k, v) {
  const S = sliders; if (!S) return; const dw = v - S.w[k]; if (!dw) return; S.w[k] = v;
  const p = S.pos.array, d = S.dP[k]; for (let i = 0; i < p.length; i++) p[i] += dw * d[i];
  if (S.dN) { const n = S.nrm.array, e = S.dN[k]; for (let i = 0; i < n.length; i++) n[i] += dw * e[i]; S.nrm.needsUpdate = true; }
  S.pos.needsUpdate = true;
}
function toClip(id, c) {
  const bones = {}; character.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const times = Array.from({ length: c.frames }, (_, i) => i / c.fps), tracks = [];
  const rq = new THREE.Quaternion(), q = new THREE.Quaternion();
  for (const [name, arr] of Object.entries(c.bones)) {
    const b = bones[name]; if (!b) continue; rq.copy(REST[name]); const v = new Float32Array(c.frames * 4);
    for (let f = 0; f < c.frames; f++) { q.fromArray(arr, f * 4); q.premultiply(rq); q.toArray(v, f * 4); }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, v));
  }
  return new THREE.AnimationClip(id, -1, tracks);
}

const boulders = [];
gl.load(A + 'boulder.glb', (g) => { // decimated to about 6,400 triangles, as a phone level of detail would be
  const src = g.scene; const box = new THREE.Box3().setFromObject(src); const k = 2.6 / Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  src.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  [[-3, -4, 1], [4.5, -6, 1.4], [-6.5, 2, 0.9], [6, 3, 0.7], [-2, -9, 1.6], [9, -3, 1.2], [0, -13, 2.2], [-9, -7, 1.3]].forEach(([x, z, s], i) => {
    const b = src.clone(); b.position.set(x, -0.08, z); b.scale.setScalar(k * s); b.rotation.y = i * 1.7; scene.add(b); boulders.push(b);
  });
});
let grass = [];
gl.load(A + 'grass/grass_medium_01_2k.gltf', (g) => {
  // the light variants only (about 300 triangles a tuft), as a phone grass set would use
  const kinds = []; g.scene.traverse((o) => { if (o.isMesh && /tall_|small_/.test(o.name)) kinds.push(o); });
  const per = Math.ceil(PRESETS.high.grass / kinds.length);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), r = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const k of kinds) {
    const mat = k.material; mat.alphaTest = 0.4; mat.transparent = false; mat.side = THREE.DoubleSide;
    const im = new THREE.InstancedMesh(k.geometry, mat, per); im.receiveShadow = true; im.frustumCulled = false;
    for (let i = 0; i < per; i++) {
      const a = Math.random() * 6.283, d = 1.6 + Math.sqrt(Math.random()) * 11.5; p.set(Math.cos(a) * d, -0.03, Math.sin(a) * d);
      r.setFromAxisAngle(up, Math.random() * 6.283); s.setScalar(0.7 + Math.random() * 0.8); im.setMatrixAt(i, m.compose(p, r, s));
    }
    scene.add(im); grass.push(im);
  }
});
new HDRLoader(manager).load(A + 'sky.hdr', (t) => {
  t.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(t).texture; scene.environmentIntensity = 0.35; t.dispose(); pm.dispose();
});
manager.onError = (u) => { $('loadstate').textContent = 'Could not load ' + u; };

// ---------- presets
function applyPreset(name) {
  const p = PRESETS[name];
  renderer.setPixelRatio(p.pr); composer.setPixelRatio(p.pr); composer.setSize(innerWidth, innerHeight);
  if (sun.shadow.mapSize.x !== p.shadow) { sun.shadow.mapSize.set(p.shadow, p.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  bokeh.enabled = p.dof; for (const g of grass) g.count = Math.ceil(p.grass / grass.length); flyGeo.setDrawRange(0, p.flies);
}
const fitFov = () => { camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 56 : 38; camera.updateProjectionMatrix(); };
fitFov();
addEventListener('resize', () => { fitFov(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });

// ---------- shots
const look = new THREE.Vector3();
function shot(kind, t, phaseT, secs) {
  const studioOn = kind === 'creator';
  studio.intensity = studioOn ? 30 : 0; studio.target.position.set(0, headY, 0);
  if (kind === 'world') {
    const a = 0.6 + t * 0.12; camera.position.set(Math.sin(a) * 5.6, 1.75, Math.cos(a) * 5.6); look.set(0, 1.05, 0);
  } else if (kind === 'creator') {
    const a = Math.sin(t * 0.35) * 0.7; camera.position.set(Math.sin(a) * 0.95, headY + 0.03, Math.cos(a) * 0.95); look.set(0, headY - 0.02, 0);
  } else if (kind === 'celebrate') {
    const k = Math.min(1, phaseT / secs), e = 1 - Math.pow(1 - k, 3), a = -0.5 + e * 0.9, r = 7.5 - e * 4.4;
    camera.position.set(Math.sin(a) * r, 0.6 + e * 1.0, Math.cos(a) * r); look.set(0, 0.9 + e * 0.55, 0);
  } else { camera.position.set(0, 2, 6); look.set(0, 1, 0); }
  camera.lookAt(look);
  bokeh.uniforms.focus.value = camera.position.distanceTo(look);
  if (actions.fightidle) { const fight = kind === 'celebrate' ? 1 : 0; actions.fightidle.weight = fight; actions.breathing.weight = 1 - fight; }
  // as a person drags: one slider at a time, a new one every second
  if (kind === 'creator' && sliders) moveSlider(Math.floor(t) % sliders.w.length, 0.5 + 0.5 * Math.sin(t * 3.1));
}

// ---------- the run
let phase = -1, phaseStart = 0, last = 0, frames = [], results = [], running = false;
const timer = new THREE.Timer();
function startPhase(i, now) {
  phase = i; phaseStart = now; frames = []; const P = PHASES[i];
  applyPreset(P.preset); $('phase').textContent = P.name; $('phase').classList.remove('hidden');
}
function pct(a, p) { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] || 0; }
function endPhase() {
  const P = PHASES[phase], secs = QUICK ? 2 : P.secs, n = frames.length;
  const over = (ms) => frames.filter((d) => d > ms).length;
  results.push({ name: P.name, frames: n, fps: +(n / secs).toFixed(1), p50: +pct(frames, 0.5).toFixed(1), p95: +pct(frames, 0.95).toFixed(1), p99: +pct(frames, 0.99).toFixed(1),
    max: +Math.max(0, ...frames).toFixed(1), over17: over(17.5), over33: over(33.4), over33pct: n ? +(100 * over(33.4) / n).toFixed(2) : 0, calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
}
function loop(now) {
  requestAnimationFrame(loop);
  timer.update(now); const dt = Math.min(timer.getDelta(), 0.1), t = timer.getElapsed();
  if (!running) { if (character) { const v = Q.get('view') || 'world'; shot(v, t, v === 'celebrate' ? 12 : 0, 12); mixer?.update(dt); renderer.info.reset(); composer.render(); } return; }
  const P = PHASES[phase], secs = QUICK ? 2 : P.secs, pt = (now - phaseStart) / 1000;
  if (pt > WARMUP && last) frames.push(now - last);
  last = now;
  if (pt > WARMUP + secs) { endPhase(); if (phase + 1 < PHASES.length) startPhase(phase + 1, now); else return finish(); }
  // fire and flies
  fireLight.intensity = 5 + Math.sin(t * 13) * 0.8 + Math.sin(t * 7.3) * 0.6; flame.scale.y = 1 + Math.sin(t * 11) * 0.12;
  const nf = flyGeo.drawRange.count === Infinity ? FLY_MAX : flyGeo.drawRange.count;
  for (let i = 0; i < nf; i++) { const j = i * 3; flyPos[j] = flySeed[j] + Math.sin(t * 0.4 + i) * 0.4; flyPos[j + 1] = flySeed[j + 1] + Math.sin(t * 0.9 + i * 1.3) * 0.25; flyPos[j + 2] = flySeed[j + 2] + Math.cos(t * 0.37 + i) * 0.4; }
  flyGeo.attributes.position.needsUpdate = true;
  mixer?.update(dt);
  if (P.shot === 'empty') { renderer.info.reset(); renderer.setRenderTarget(null); renderer.clear(); return; }
  shot(P.shot, t, pt, secs); renderer.info.reset(); composer.render();
}

async function deviceInfo() {
  const g = renderer.getContext(), dbg = g.getExtension('WEBGL_debug_renderer_info');
  let webgpu = 'not available';
  try { if (navigator.gpu) { const ad = await navigator.gpu.requestAdapter(); webgpu = ad ? `available (${[ad.info?.vendor, ad.info?.architecture, ad.info?.description].filter(Boolean).join(', ') || 'adapter found'})` : 'API present, no adapter'; } } catch (e) { webgpu = 'error: ' + e.message; }
  return {
    userAgent: navigator.userAgent, webView: /; wv\)/.test(navigator.userAgent),
    gpu: dbg ? g.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER), webgl2: renderer.capabilities.isWebGL2 !== false,
    maxTexture: renderer.capabilities.maxTextureSize, screen: `${screen.width}x${screen.height} @${devicePixelRatio}`, canvas: `${innerWidth}x${innerHeight}`,
    cores: navigator.hardwareConcurrency, memoryGB: navigator.deviceMemory ?? 'n/a', webgpu, three: THREE.REVISION,
  };
}
let wake;
async function finish() {
  running = false; $('phase').classList.add('hidden'); try { await wake?.release(); } catch {}
  const dev = await deviceInfo();
  const rate = results[0] ? Math.round(1000 / Math.max(1, results[0].p50)) : 0;
  for (const r of results) r.holds = r.p95 <= 8.8 && r.over17 / Math.max(1, r.frames) <= 0.01 ? '120' : r.p95 <= 17.5 && r.over33pct <= 0.5 ? '60' : 'no';
  const pass = results.some((r) => r.name.startsWith('World') && r.holds !== 'no') && results.every((r) => !r.name.startsWith('Creator') || r.holds !== 'no');
  $('verdict').innerHTML = `Display runs at about <b>${rate} Hz</b> here. "Holds" means 95% of frames within budget and almost none over twice it.`;
  $('table').innerHTML = '<tr><th>Phase</th><th>fps</th><th>p50</th><th>p95</th><th>max</th><th>&gt;33ms</th><th>Holds</th></tr>' +
    results.map((r) => `<tr><td>${r.name}</td><td>${r.fps}</td><td>${r.p50}</td><td>${r.p95}</td><td>${r.max}</td><td>${r.over33pct}%</td><td class="${r.holds === 'no' ? 'fail' : 'pass'}">${r.holds === 'no' ? '\u2014' : r.holds}</td></tr>`).join('');
  $('device').textContent = `${dev.gpu} · ${dev.screen} · ${dev.webView ? 'Android WebView' : 'browser'} · WebGPU ${dev.webgpu} · three r${dev.three}`;
  window.__proof = { results, device: dev, pass };
  $('done').classList.remove('hidden');
}
$('go').onclick = async () => {
  $('start').classList.add('hidden'); try { wake = await navigator.wakeLock?.request('screen'); } catch {}
  results = []; last = 0; running = true; startPhase(0, performance.now());
};
$('again').onclick = () => { $('done').classList.add('hidden'); $('go').onclick(); };
$('copy').onclick = async () => {
  const text = 'Aura phone proof\n' + JSON.stringify(window.__proof, null, 1);
  try { await navigator.clipboard.writeText(text); $('copied').textContent = 'Copied. Paste it into the chat.'; }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); $('copied').textContent = 'Copied. Paste it into the chat.'; }
};
if (Q.has('auto')) { const w = setInterval(() => { if (!$('go').disabled) { clearInterval(w); $('go').onclick(); } }, 200); }
requestAnimationFrame(loop);
