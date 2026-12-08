// PS2 look test: the same character rebuilt the way a PS2-era game would ship it (low-poly, small painted textures,
// sculpted hair, lighting per vertex), in the phoenix's Ash world at dusk. The 3D draws at a fixed low resolution and is
// scaled up without smoothing; the interface stays sharp. Motion stays smooth: it runs at the display's own rate.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const A = 'a/', P = 'a/ps2/', $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search);
const LINES = { classic: 480, fine: 720 };           // the 3D's vertical resolution
let pix = Q.get('pix') === 'fine' ? 'fine' : 'classic';

// ---------- renderer and the PS2 output: low resolution, bloom, then a gentle ordered dither on a 16-bit-like palette
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 0.95;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const FOG = new THREE.Color(0.075, 0.045, 0.05);
scene.fog = new THREE.FogExp2(FOG, 0.028);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 600);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.4, 0.9); composer.addPass(bloom);
composer.addPass(new OutputPass());
const dither = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uLevels: { value: 64 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uLevels; varying vec2 vUv;
    float bayer(vec2 p){ vec2 i = mod(floor(p), 4.); float b = mod(i.x, 2.) * 2. + mod(i.y, 2.) * 3. - 4. * mod(i.x, 2.) * mod(i.y, 2.);
      vec2 j = floor(i / 2.); float a = mod(j.x, 2.) * 2. + mod(j.y, 2.) * 3. - 4. * mod(j.x, 2.) * mod(j.y, 2.); return (b * 4. + a) / 16.; }
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; c = floor(c * uLevels + bayer(gl_FragCoord.xy)) / uLevels; gl_FragColor = vec4(c, 1.); }`,
});
composer.addPass(dither);
function resize() {
  const pr = LINES[pix] / innerHeight;
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 50 : 34; camera.updateProjectionMatrix();
}
resize(); addEventListener('resize', resize);

// ---------- one material for everything: texture x light worked out per vertex (Gouraud), the way the PS2 lit scenes
const L = {
  uAmb: { value: new THREE.Color(0.16, 0.13, 0.17) }, uGround: { value: new THREE.Color(0.07, 0.045, 0.04) },
  uKeyDir: { value: new THREE.Vector3(0, 1, 0) }, uKeyCol: { value: new THREE.Color(0, 0, 0) },
  uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() },
  uFirePos: { value: new THREE.Vector3() }, uFireCol: { value: new THREE.Color() },
  uMarks: { value: 0 }, uTime: { value: 0 },
};
const VS = `#include <common>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
uniform vec3 uAmb, uGround, uKeyDir, uKeyCol, uSunDir, uSunCol, uFirePos, uFireCol; uniform float uRim, uLift;
attribute vec3 vcol; varying vec2 vUv; varying vec3 vLight; varying vec3 vObj;
void main(){
  vUv = uv; vObj = position;
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #include <fog_vertex>
  vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp4 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  #endif
  vec3 wp = wp4.xyz, N = normalize(mat3(modelMatrix) * objectNormal), V = normalize(cameraPosition - wp);
  vec3 l = mix(uGround, uAmb, N.y * 0.5 + 0.5) + uLift;
  l += uKeyCol * max(dot(N, uKeyDir), 0.0);
  l += uSunCol * max(dot(N, uSunDir), 0.0) * 0.6;
  vec3 fd = uFirePos - wp; float fl = length(fd); l += uFireCol * max(dot(N, fd / fl) * 0.8 + 0.2, 0.0) / (1.0 + fl * fl * 0.9);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5) * smoothstep(-0.2, 0.6, dot(N, uSunDir) * 0.5 + dot(-V, uSunDir) * 0.5);
  l += uSunCol * rim * uRim;
  #ifdef USE_VCOL
    l *= vcol;
  #endif
  vLight = l;
}`;
const FS = `#include <common>
#include <fog_pars_fragment>
uniform sampler2D map, emap; uniform vec3 tint, emit; uniform float alphaTest, uMarks, uTime; uniform bool marks, hasEmap;
varying vec2 vUv; varying vec3 vLight; varying vec3 vObj;
vec3 hash3(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
void main(){
  vec4 t = texture2D(map, vUv); if (t.a < alphaTest) discard;
  vec3 c = t.rgb * tint * vLight;
  if (hasEmap) c += texture2D(emap, vUv).rgb * emit;
  if (marks && uMarks > 0.001) {              // the marks: an unlockable layer of glowing cracks down the neck and cheek, and over the hands
    float region = smoothstep(0.012, 0.05, vObj.x) * smoothstep(1.40, 1.46, vObj.y) * (1.0 - smoothstep(1.70, 1.74, vObj.y));
    region = max(region, smoothstep(0.30, 0.36, abs(vObj.x)) * (1.0 - smoothstep(0.95, 1.0, vObj.y)));
    if (region > 0.0) {
      vec3 p = vObj * 30.0, ip = floor(p), fp = fract(p); float d1 = 8.0, d2 = 8.0;
      for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec3 g = vec3(float(i), float(j), float(k)), r = g + hash3(ip + g) - fp; float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      float crack = (1.0 - smoothstep(0.018, 0.075, sqrt(d2) - sqrt(d1))) * smoothstep(0.32, 0.5, hash3(floor(vObj * 9.0)).x);
      float spread = 1.0 - smoothstep(0.05, 0.3, distance(vObj, vec3(0.06, 1.47, 0.02)) - 0.04 * hash3(floor(vObj * 20.0)).y);
      float k = crack * region * uMarks * max(spread, 0.25 * step(vObj.y, 1.0));
      c = c * (1.0 - 0.5 * k) + vec3(4.6, 1.5, 0.3) * k * (0.8 + 0.2 * sin(uTime * 2.0 + vObj.y * 40.0));
    }
  }
  gl_FragColor = vec4(c, 1.0);
  #include <fog_fragment>
}`;
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); WHITE.needsUpdate = true;
function ps2({ map = WHITE, tint = 0xffffff, alphaTest = 0, side = THREE.FrontSide, emap = null, emit = 0x000000, marks = false, rim = 1, lift = 0, vcol = false, fog = true } = {}) {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { tint: { value: new THREE.Color(tint) }, emit: { value: new THREE.Color(emit) }, alphaTest: { value: alphaTest },
    marks: { value: marks }, hasEmap: { value: !!emap }, uRim: { value: rim }, uLift: { value: lift } }]);
  u.map = { value: map }; u.emap = { value: emap ?? WHITE };
  for (const k in L) u[k] = L[k];
  return new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, side, fog, defines: vcol ? { USE_VCOL: '' } : {} });
}

// ---------- textures: small, crisp when magnified
const manager = new THREE.LoadingManager(), tl = new THREE.TextureLoader(manager), gltf = new GLTFLoader(manager);
manager.onProgress = (_, n, t) => { $('state').textContent = `Loading… ${n} / ${t}`; };
function crisp(t, { flip = true, rep = false } = {}) {
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = flip; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const tex = (f, o) => crisp(tl.load(P + f), o);
function canvasTex(w, h, draw, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return crisp(new THREE.CanvasTexture(c), o); }

// ---------- the Ash world at dusk
let RING = null;
const SUN = new THREE.Vector3(-0.42, 0.10, -1).normalize(), FIRE = new THREE.Vector3(0.55, 0, 0.78);
const SKY = { uSun: { value: SUN }, uBreak: { value: 0 }, uTime: L.uTime };
scene.add(new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: SKY,
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform vec3 uSun; uniform float uBreak, uTime; varying vec3 vDir;
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float s = 0., a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }
    void main(){
      vec3 d = normalize(vDir); float h = d.y, sd = max(dot(d, uSun), 0.);
      vec3 c = mix(vec3(0.15, 0.06, 0.05), vec3(0.03, 0.02, 0.042), smoothstep(0.0, 0.2, h));
      c = mix(c, vec3(0.007, 0.009, 0.026), smoothstep(0.18, 0.75, h));
      c += vec3(1.0, 0.33, 0.08) * pow(sd, 7.) * (0.55 + 0.9 * uBreak) * (1. - smoothstep(0., 0.45, h));
      c += vec3(1.3, 0.62, 0.24) * pow(sd, 70.) * (0.5 + 1.2 * uBreak);
      c += vec3(9., 4.6, 1.8) * smoothstep(0.99935, 0.99965, sd) * (0.5 + 0.8 * uBreak);
      vec2 cp = d.xz / max(h + 0.06, 0.06) * 0.55 + vec2(uTime * 0.006, 0.);
      float n = fbm(cp * 1.4), band = smoothstep(0.01, 0.10, h) * (1. - smoothstep(0.30, 0.55, h));
      float cl = smoothstep(0.46, 0.68, n) * band * (1. - 0.75 * uBreak * pow(sd, 5.));
      vec3 cc = mix(vec3(0.028, 0.018, 0.03), vec3(0.95, 0.36, 0.12), pow(sd, 3.) * (0.55 + 0.9 * uBreak) * smoothstep(0.5, 0.75, n));
      c = mix(c, cc, cl * 0.9);
      c = mix(c, vec3(0.075, 0.045, 0.05), 1. - smoothstep(-0.04, 0.02, h));
      gl_FragColor = vec4(c, 1.);
    }`,
})));
// distant ridges: flat silhouettes against the glow, two layers
function h2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vn(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (h2(ix, iy) * (1 - sx) + h2(ix + 1, iy) * sx) * (1 - sy) + (h2(ix, iy + 1) * (1 - sx) + h2(ix + 1, iy + 1) * sx) * sy; }
const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1, y * 2.1) * 0.25 + vn(x * 4.3, y * 4.3) * 0.125;
function ridge(r, hMin, hMax, col, seed) {
  const n = 160, pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, h = hMin + (hMax - hMin) * Math.pow(fbm(i * 0.09 + seed, seed), 1.6) * 1.8;
    pos.push(Math.cos(a) * r, -2, Math.sin(a) * r, Math.cos(a) * r, h, Math.sin(a) * r); if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })));
}
ridge(230, 8, 36, new THREE.Color(0.06, 0.035, 0.05), 3.1); ridge(140, 3, 18, new THREE.Color(0.03, 0.018, 0.028), 7.7);

// the ground: dense near the fire (light is worked out per vertex), sparse far away
{
  const g = new THREE.PlaneGeometry(1, 1, 110, 110); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv, vc = [];
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, w = p.getZ(i) * 2, x = Math.sign(u) * u * u * 90, z = Math.sign(w) * w * w * 90, r = Math.hypot(x, z);
    const y = (fbm(x * 0.05, z * 0.05) - 0.45) * 3.2 * THREE.MathUtils.smoothstep(r, 6, 30) + (fbm(x * 0.6, z * 0.6) - 0.5) * 0.12;
    p.setXYZ(i, x, y, z); uv.setXY(i, x / 1.6, z / 1.6);
    const k = 0.75 + 0.5 * fbm(x * 0.21 + 9, z * 0.21), scorch = Math.exp(-((x - FIRE.x) ** 2 + (z - FIRE.z) ** 2) / 1.2);
    vc.push(k * (1 - 0.55 * scorch), k * (1 - 0.6 * scorch), k * (1 - 0.62 * scorch));
  }
  g.setAttribute('vcol', new THREE.Float32BufferAttribute(vc, 3)); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, ps2({ map: tex('ground.png', { rep: true }), tint: 0x9a918c, vcol: true, rim: 0 })));
}
const stoneTex = tex('stone.png', { rep: true }), barkTex = tex('bark.png', { rep: true });
const stoneMat = ps2({ map: stoneTex, tint: 0xb8aea4, rim: 0.6 }), barkMat = ps2({ map: barkTex, tint: 0xffffff, rim: 0.8 });
function scaleUV(g, su, sv) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; }
function pillar(h, r = 0.34, broken = true) {
  const g = scaleUV(new THREE.CylinderGeometry(r * 0.92, r, h, 8, 4), 2, h / 1.1); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (broken && p.getY(i) > h / 2 - 0.01) p.setY(i, p.getY(i) - h2(i, 3) * 0.5);
  g.translate(0, h / 2, 0); g.computeVertexNormals(); return g;
}
function place(g, mat, x, z, ry = 0, s = 1, y = 0) { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(s); scene.add(m); return m; }
// a broken arch behind him, framing the sun
{
  const arch = new THREE.Group(); arch.position.set(-4.2, 0, -10.5); arch.rotation.y = 0.25; scene.add(arch);
  for (const x of [-1.55, 1.55]) { const m = new THREE.Mesh(pillar(2.9, 0.36, false), stoneMat); m.position.x = x; arch.add(m); }
  const t = scaleUV(new THREE.TorusGeometry(1.55, 0.33, 6, 9, Math.PI * 0.72), 6, 1); const a = new THREE.Mesh(t, stoneMat); a.position.y = 2.9; arch.add(a);
}
for (const [x, z, h, s] of [[4.6, -8.5, 2.2, 1], [7.4, -13, 3.4, 1.1], [-9, -6.5, 1.4, 0.9], [11, -5, 1.0, 1], [-14, -16, 3.0, 1.2]]) place(pillar(h), stoneMat, x, z, x, s);
{ const g = pillar(2.6, 0.34, false); g.rotateZ(Math.PI / 2); place(g, stoneMat, -2.4, -6.2, 0.4, 1, 0.3); }
// the standing stone with the ring: Perseveer's mark, faintly lit from inside
{
  const g = scaleUV(new THREE.BoxGeometry(1.05, 3.3, 0.38, 1, 4, 1), 1, 2.6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 - (p.getY(i) + 1.65) / 3.3 * 0.22; p.setX(i, p.getX(i) * k); }
  g.translate(0, 1.6, 0); g.computeVertexNormals(); const ms = place(g, ps2({ map: tex('ground.png', { rep: true }), tint: 0x7d746e, rim: 0.7 }), 2.3, -5.4, -0.3);
  const ringTex = canvasTex(32, 32, (c, w, h) => { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(16, 16, 10, 0, Math.PI * 2); c.stroke(); });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(0.85, 0.26, 0.07) }));
  ring.position.set(0, 2.25, 0.195); ms.add(ring); RING = ring;
}
// dead trees, charred
function tree(seed) {
  const parts = [], up = new THREE.Vector3(0, 1, 0);
  function branch(start, dir, len, r, depth) {
    const g = new THREE.CylinderGeometry(r * 0.62, r, len, 5, 1); g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)); g.translate(start.x, start.y, start.z); parts.push(scaleUV(g, 1, len * 1.5));
    if (depth === 0) return; const end = start.clone().addScaledVector(dir, len);
    const a0 = h2(seed, depth) * Math.PI * 2;
    for (let i = 0; i < 2; i++) { const a = a0 + i * (2.2 + h2(seed + i, depth)), tilt = 0.55 + 0.6 * h2(i + 3, seed + depth * 3);
      const d = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).lerp(dir, 0.25).normalize();
      const at = i === 0 ? end : start.clone().addScaledVector(dir, len * (0.55 + 0.25 * h2(seed, i)));
      branch(at, d, len * (0.5 + 0.25 * h2(seed, i + depth)), r * 0.55, depth - 1); }
  }
  branch(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.08, 1, 0.03).normalize(), 1.7, 0.16, 3);
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed())); g.computeVertexNormals(); return g;
}
place(tree(1), barkMat, -8.2, -6.4, 0.3, 1.4); place(tree(5), barkMat, 8.5, -2.4, 1.2, 1.6); place(tree(9), barkMat, -12, -11, 2.0, 2.0);
// rocks
function rock(seed) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new THREE.Vector3();
  const key = (x, y, z) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`, off = {};
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = key(v.x, v.y, v.z); off[k] ??= 0.75 + 0.45 * h2(seed + v.x * 3, v.z * 5 + v.y); v.multiplyScalar(off[k]); v.y *= 0.62; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
const rockMat = ps2({ map: tex('ground.png', { rep: true }), tint: 0xb2a69c, rim: 0.5 });
[[-3.4, -3.2, 0.8], [4.4, -3.4, 0.55], [-5.6, 1.6, 0.6], [5.6, 3.2, 0.42], [-1.8, -9.5, 1.2], [9.5, -8, 1.1], [0.8, -15, 1.8], [-8.5, -2.5, 0.5], [3.1, 6.5, 0.5]]
  .forEach(([x, z, s], i) => place(rock(i * 7.3), rockMat, x, z, i * 1.9, s, s * 0.12));

// ---------- the fire: stones, charred logs, a sprite flame drawn in pixels, its light, embers; ash falling
const fire = new THREE.Group(); fire.position.copy(FIRE); scene.add(fire);
for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1), rockMat); m.position.set(Math.cos(a) * 0.33, 0.04, Math.sin(a) * 0.33); m.rotation.set(i, i * 2, 0); fire.add(m); }
const logMat = ps2({ map: barkTex, emit: 0xff6a1a, emap: canvasTex(8, 32, (c) => { const g = c.createLinearGradient(0, 32, 0, 0); g.addColorStop(0, '#ff9a40'); g.addColorStop(0.3, '#401000'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, 8, 32); }, { rep: true }), rim: 0 });
for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.62, 6), logMat); const a = i / 3 * Math.PI * 2; m.position.set(Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12); m.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65); fire.add(m); }
const FR = 8, flameTex = canvasTex(16 * FR, 32, (c) => {
  const img = c.createImageData(16 * FR, 32);
  for (let f = 0; f < FR; f++) for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) {
    const u = (x - 7.5) / 8, v = 1 - y / 31, wob = Math.sin(v * 7 + f * 0.8) * 0.18 * v, n = vn(x * 0.5 + f * 3.1, y * 0.35 - f * 1.7);
    const w = (1 - v) * 0.95 + 0.05, d = Math.abs(u - wob) / w, k = (1 - d) * (1 - v * 0.75) + (n - 0.5) * 0.7;
    const i = (y * 16 * FR + f * 16 + x) * 4, t = Math.max(0, Math.min(1, k * 1.5));
    if (k > 0.12) img.data.set([255, Math.round(70 + 170 * t), Math.round(20 + 140 * t * t), 255], i); else img.data.set([0, 0, 0, 0], i);
  }
  c.putImageData(img, 0, 0);
});
flameTex.repeat.set(1 / FR, 1);
const flames = [];
for (let i = 0; i < 3; i++) {
  const t = flameTex.clone(); t.needsUpdate = true;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: new THREE.Color(1.5, 0.95, 0.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.position.set((i - 1) * 0.08, 0.32 + (i === 1 ? 0.05 : 0), (i - 1) * 0.03); s.scale.set(0.34 + (i === 1 ? 0.08 : 0), 0.62 + (i === 1 ? 0.12 : 0), 1); fire.add(s); flames.push({ s, t, ph: i * 2.7 });
}
const glowTex = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,150,60,1)'); g.addColorStop(0.4, 'rgba(255,110,40,0.35)'); g.addColorStop(1, 'rgba(255,80,20,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
glowTex.magFilter = THREE.LinearFilter; glowTex.minFilter = THREE.LinearFilter; glowTex.generateMipmaps = false;
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(0.9, 0.45, 0.18), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
glow.position.y = 0.3; glow.scale.setScalar(1.3); fire.add(glow);
function points(n, size, color, additive) {
  const pos = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: additive ? 1 : 0.7 }));
  p.frustumCulled = false; scene.add(p); return { p, pos, g };
}
const EMB = 220, embers = points(EMB, 0.02, new THREE.Color(5, 1.7, 0.35), true), emb = Array.from({ length: EMB }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
function spawn(e, strong) { const a = Math.random() * 6.283, r = Math.random() * 0.2; Object.assign(e, { x: FIRE.x + Math.cos(a) * r, y: 0.35, z: FIRE.z + Math.sin(a) * r,
  vx: (Math.random() - 0.5) * (strong ? 0.7 : 0.15) - (strong ? 0.25 : 0), vy: strong ? 0.7 + Math.random() * 1.5 : 0.3 + Math.random() * 0.5, vz: (Math.random() - 0.5) * (strong ? 0.7 : 0.15) - (strong ? 0.35 : 0), life: strong ? 2 + Math.random() * 3 : 0.8 + Math.random() * 1.6 }); }
function burst() { for (const e of emb) spawn(e, true); }
const ASH = 380, ash = points(ASH, 0.028, new THREE.Color(0.55, 0.52, 0.5), false), ashS = Float32Array.from({ length: ASH * 4 }, () => Math.random());

// ---------- the character
const CLIPS = {}, MARK = { target: 0 }; let me = null, phoenix = null, headY = 1.62;
for (const id of ['breathing', 'kneelup']) fetch(A + id + '.json').then((r) => r.json()).then((c) => { CLIPS[id] = c; });
function rig(root) {
  const bones = {}; root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const rest = {}; for (const n in bones) rest[n] = bones[n].quaternion.clone();
  const hips = bones.root, hipsRest = hips ? hips.position.clone() : null; return { root, bones, rest, hips, hipsRest };
}
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
function pose(R, layers) {      // the app's clip playback: each clip slerped over the pose by its weight, hips height as captured
  for (const n in R.bones) R.bones[n].quaternion.copy(R.rest[n]);
  if (R.hips) R.hips.position.copy(R.hipsRest);
  for (const { id, t, w } of layers) {
    const c = CLIPS[id]; if (!c || w <= 0) continue;
    const fr = Math.min(c.frames - 1.001, Math.max(0, t * c.fps)), i = Math.floor(fr), j = i + 1, a = fr - i;
    for (const n in c.bones) { const b = R.bones[n]; if (!b) continue; _q1.fromArray(c.bones[n], i * 4).slerp(_q2.fromArray(c.bones[n], j * 4), a); b.quaternion.slerp(_q1.premultiply(R.rest[n]), w); }
    if (R.hips && c.root.length) { _v.fromArray(c.root, i * 3).lerp(_v2.fromArray(c.root, j * 3), a); R.hips.position.y += _v.y * w; }
  }
}
const shadowTex = canvasTex(32, 32, (c) => { const g = c.createRadialGradient(16, 16, 2, 16, 16, 16); g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); });
function blob(s) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; scene.add(m); return m; }
const meShadow = blob(0.95), phxShadow = blob(0.95); phxShadow.visible = false;
const MATS = {
  Skin: () => ps2({ map: tex('skin.png', { flip: false }), marks: true, rim: 1.1 }),
  Outfit: () => ps2({ map: tex('outfit.png', { flip: false }), rim: 1.0 }),
  Boots: () => ps2({ map: tex('boots.png', { flip: false }), rim: 0.8 }),
  Hair: () => ps2({ map: tex('hair.png', { flip: false }), rim: 1.3, side: THREE.DoubleSide }),
  Iris: () => ps2({ map: tex('iris.png', { flip: false }), alphaTest: 0.5, rim: 0, lift: 0.04 }),
  Brows: () => ps2({ map: tex('brows.png', { flip: false }), tint: 0x262019, alphaTest: 0.45, side: THREE.DoubleSide, rim: 0 }),
  Lashes: () => ps2({ map: tex('lashes.png', { flip: false }), tint: 0x1a1512, alphaTest: 0.5, side: THREE.DoubleSide, rim: 0 }),
};
gltf.load(P + 'ps2.glb', (g) => {
  const root = g.scene;
  root.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; const f = MATS[o.material.name]; if (f) o.material = f(); else console.warn('no material', o.material.name); });
  scene.add(root); me = rig(root);
  const box = new THREE.Box3().setFromObject(root); headY = box.max.y - 0.13;
});
// the phoenix, from the app, through the same PS2 treatment: its textures shrunk to the same size class, lit the same way
function shrink(t, size) {
  if (!t?.image) return null; const im = t.image, k = Math.min(1, size / Math.max(im.width, im.height));
  const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return crisp(new THREE.CanvasTexture(c), { flip: t.flipY });
}
gltf.load(A + 'phoenix/phoenix.json', (g) => {
  g.scene.traverse((o) => {
    if (!o.isMesh) return; o.frustumCulled = false; const m = o.material;
    const map = shrink(m.map, 512) ?? WHITE, emap = shrink(m.emissiveMap, 512);
    o.material = ps2({ map, tint: m.map ? 0xffffff : m.color, emap, emit: emap ? m.emissive.clone().multiplyScalar(1.6) : 0, alphaTest: m.transparent || m.alphaTest ? 0.4 : 0, side: m.side, rim: 1.0 });
  });
  phoenix = rig(g.scene); g.scene.position.set(-1.15, 0, -0.15); g.scene.visible = false; scene.add(g.scene);
});
manager.onLoad = () => { $('state').textContent = ''; };

// ---------- light: the dusk, the fire, and the hero light the day earns
const K = { sun: new THREE.Color(), key: new THREE.Color(), fire: new THREE.Color() };
function light(br, faceKey, t) {
  L.uSunDir.value.copy(SUN); K.sun.setRGB(1.0, 0.42, 0.16).multiplyScalar(0.55 + 1.5 * br); L.uSunCol.value.copy(K.sun);
  const fl = 1 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3) * 0.09 + Math.sin(t * 23.1) * 0.05;
  L.uFirePos.value.set(FIRE.x, 0.55, FIRE.z); L.uFireCol.value.setRGB(2.6, 1.05, 0.34).multiplyScalar(fl * (1.25 - 0.3 * br));
  L.uKeyDir.value.set(0.6, 0.38, 0.7).normalize(); L.uKeyCol.value.setRGB(1.0, 0.78, 0.6).multiplyScalar(faceKey);
  L.uAmb.value.setRGB(0.12, 0.10, 0.14).multiplyScalar(1 + 0.5 * br); L.uGround.value.setRGB(0.075, 0.045, 0.04);
  SKY.uBreak.value = br; bloom.strength = 0.32 + 0.38 * br;
}

// ---------- shots and the celebration (the same timeline as the look test)
let mode = Q.get('mode') === 'full' ? 'full' : 'close', yaw = -0.32, pitch = 0, cele = -1, celeStart = 0, wonShown = false, burstDone = false, phx = false;
const look = new THREE.Vector3(), camPos = new THREE.Vector3();
const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3), smooth = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), lerp = (a, b, k) => a + (b - a) * k;
const fitDist = (half) => half / Math.tan(Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
function orbit(dist, h, lookY, t) { const a = yaw + Math.sin(t * 0.12) * 0.12, mid = phx ? -0.55 : 0; camPos.set(mid + Math.sin(a) * dist, h + pitch, Math.cos(a) * dist); look.set(mid, lookY, 0); }
const hipsY = () => (me.hips.getWorldPosition(_v), _v.y);
// A: low and behind as he kneels by the fire · B: beside him as he rises · C: his face as the light breaks, Won.
const SHOTS = [
  { end: 2.4, cam: (k) => [lerp(-0.95, -0.8, k), lerp(0.45, 0.5, k), lerp(3.0, 2.7, k)], look: () => [0.15, 0.72, 0.2] },
  { end: 5.2, cam: (k) => [lerp(2.3, 1.9, k), lerp(0.75, 1.3, ease(k)), lerp(1.55, 1.35, k)], look: () => [0, hipsY() + 0.42, 0] },
  { end: 10.5, cam: (k) => [lerp(-0.42, -0.32, k), headY + 0.02, lerp(1.0, 0.78, ease(k))], look: () => [0, headY - 0.02, 0] },
];
function celebration(T, t) {
  const rise = T < 2.4 ? 2.6 + T * 0.9 : Math.min(6.9, 4.8 + (T - 2.4) * 0.75), toIdle = smooth((T - 5.1) / 0.8);
  pose(me, [{ id: 'kneelup', t: rise, w: 1 - toIdle }, { id: 'breathing', t: T, w: toIdle }]);
  const neck = me.bones.neck01 || me.bones.neck02; if (neck) neck.rotateX(-0.12 * smooth((T - 5.6) / 1.2));
  let s = 0; while (s < SHOTS.length - 1 && T > SHOTS[s].end) s++;
  const S = SHOTS[s], k = (T - (s ? SHOTS[s - 1].end : 0)) / (S.end - (s ? SHOTS[s - 1].end : 0));
  camPos.set(...S.cam(k)); look.set(...S.look(k));
  const br = smooth((T - 5.2) / 1.6); light(br, 1.15 * br, t);
  if (T > 5.2 && !burstDone) { burst(); burstDone = true; }
  if (T > 7.0 && !wonShown) { $('won').classList.add('show'); wonShown = true; }
  if (T > 9.6) $('won').classList.remove('show');
  if (T > 10.5) end();
}
function end() { cele = -1; $('bar').classList.remove('away'); $('lbt').classList.remove('on'); $('lbb').classList.remove('on'); $('won').classList.remove('show'); }

// ---------- sound: the app's victory bed, its beat landing as the light breaks
let actx;
function bed(inS) {
  try {
    actx ??= new AudioContext(); const ctx = actx, t0 = ctx.currentTime, tc = t0 + inS, endT = tc + 3.6, root = 55 * 0.9, out = ctx.destination;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(240, t0); lp.frequency.linearRampToValueAtTime(2400, tc); lp.frequency.exponentialRampToValueAtTime(300, endT);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, tc - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, endT); lp.connect(g).connect(out);
    for (const [f, k] of [[root, 1], [root * 1.5, 0.55], [root * 2.01, 0.35]]) { const o = ctx.createOscillator(); o.frequency.value = f; const og = ctx.createGain(); og.gain.value = k * 0.5; o.connect(og).connect(lp); o.start(t0); o.stop(endT + 0.05); }
    const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = ctx.createBufferSource(); ns.buffer = n; ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(400, t0); bp.frequency.exponentialRampToValueAtTime(3200, tc); const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(0.05, tc - 0.02); ng.gain.setValueAtTime(0.0001, tc);
    ns.connect(bp).connect(ng).connect(out); ns.start(t0); ns.stop(tc + 0.05);
  } catch {}
}

// ---------- controls
function setMode(m) { mode = m; $('close').classList.toggle('on', m === 'close'); $('full').classList.toggle('on', m === 'full'); }
$('close').onclick = () => { yaw = -0.32; pitch = 0; setMode('close'); };
$('full').onclick = () => { yaw = 0; pitch = 0; setMode('full'); };
$('mk').onclick = () => { MARK.target = MARK.target ? 0 : 1; $('mk').classList.toggle('on', !!MARK.target); };
$('phx').onclick = () => { phx = !phx; if (phoenix) phoenix.root.visible = phx; phxShadow.visible = phx; $('phx').classList.toggle('on', phx); };
$('px').onclick = () => { pix = pix === 'classic' ? 'fine' : 'classic'; $('px').textContent = `Pixels · ${pix === 'classic' ? 'Classic' : 'Fine'}`; resize(); };
$('cele').onclick = () => { if (!me || !CLIPS.kneelup) return; cele = 0; celeStart = performance.now(); burstDone = false; wonShown = false;
  $('bar').classList.add('away'); $('lbt').classList.add('on'); $('lbb').classList.add('on'); bed(5.2); };
renderer.domElement.addEventListener('pointerdown', (e) => { if (cele >= 0) { end(); return; } drag = { x: e.clientX, y: e.clientY, yaw, pitch }; });   // a tap skips the celebration
let drag = null;
addEventListener('pointermove', (e) => { if (!drag || cele >= 0) return; yaw = drag.yaw - (e.clientX - drag.x) * 0.008; pitch = Math.max(-0.4, Math.min(0.6, drag.pitch + (e.clientY - drag.y) * 0.003)); });
addEventListener('pointerup', () => { drag = null; });

// ---------- the loop, at the display's own rate
const timer = new THREE.Timer(); let frames = 0, fpsT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  timer.update(now); const dt = Math.min(timer.getDelta(), 0.05), t = timer.getElapsed();
  L.uTime.value = t;
  frames++; fpsT += dt; if (fpsT > 1) { $('note').textContent = `PS2 look test · ${Math.round(frames / fpsT)} fps · ${LINES[pix]} lines`; frames = 0; fpsT = 0; }
  const flare = cele >= 0 ? 1 + 0.8 * Math.max(0, 1 - Math.abs(cele - 5.6) / 1.2) : 1;
  L.uMarks.value += (MARK.target * flare - L.uMarks.value) * Math.min(1, dt * 3);
  for (const f of flames) { const fr = Math.floor(t * 12 + f.ph) % FR; f.t.offset.x = fr / FR; }
  glow.material.opacity = 0.26 + Math.sin(t * 9) * 0.04;
  if (RING) RING.material.opacity = 0.75 + 0.25 * Math.sin(t * 1.3);
  for (let i = 0; i < EMB; i++) { const e = emb[i]; if (e.life > 0) { e.life -= dt; e.vy -= 0.04 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; } else if (i < 40) spawn(e, false); else e.y = -9; embers.pos.set([e.x, e.y, e.z], i * 3); }
  embers.g.attributes.position.needsUpdate = true;
  for (let i = 0; i < ASH; i++) { const j = i * 4, y = ((ashS[j + 1] * 7 - t * (0.18 + 0.2 * ashS[j + 3])) % 7 + 7) % 7;
    ash.pos.set([(ashS[j] - 0.5) * 22 + Math.sin(t * 0.5 + i) * 0.4, y, (ashS[j + 2] - 0.5) * 22 + Math.cos(t * 0.4 + i) * 0.4], i * 3); }
  ash.g.attributes.position.needsUpdate = true;
  if (me) {
    if (cele >= 0) { cele = Math.max(0, (now - celeStart) / 1000); celebration(cele, t); }
    else {
      pose(me, [{ id: 'breathing', t, w: 1 }]);
      if (mode === 'close') { orbit(phx ? fitDist(0.85) : 0.9, headY + 0.03, headY - 0.03, t); light(0.25, 0.55, t); }
      else { orbit(phx ? 4.6 : 3.8, 1.25, 0.95, t); light(0.25, 0.25, t); }
    }
    if (phoenix) pose(phoenix, [{ id: 'breathing', t: t + 1.7, w: 1 }]);
    me.hips.getWorldPosition(_v); meShadow.position.set(_v.x, 0.02, _v.z);
    if (phoenix) { phoenix.hips.getWorldPosition(_v); phxShadow.position.set(_v.x, 0.02, _v.z); }
    camera.position.copy(camPos); camera.lookAt(look);
  }
  composer.render();
}
if (Q.has('celebrate')) { const w = setInterval(() => { if (me && CLIPS.kneelup && CLIPS.breathing) { clearInterval(w); $('cele').onclick(); } }, 200); }
if (Q.has('phoenix')) { const w = setInterval(() => { if (phoenix) { clearInterval(w); $('phx').onclick(); } }, 200); }
setMode(mode); if (Q.has('marks')) $('mk').onclick();
requestAnimationFrame(loop);
window.__ps2 = { get cele() { return cele; }, me: () => !!me, phoenix: () => !!phoenix, cam: () => camera.position.toArray() };
