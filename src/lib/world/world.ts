/**
 * The living world behind every screen. Ported from the phoenix world prototype (three r128, same look).
 * The day drives the light: musts switch on key, fill and rim; extras add atmosphere; a won day is the hero shot.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GammaCorrectionShader } from 'three/examples/jsm/shaders/GammaCorrectionShader.js';

/** fuel: 0..1, how close today's eating is to target; it warms the colour grade. */
export interface DayLight { musts: number; mustsTotal: number; extras: number; extrasTotal: number; won: boolean; fuel?: number }
export type Phase = 'dark' | 'day';
type K = 'key' | 'fill' | 'rim' | 'atmo' | 'grade' | 'wings' | 'head' | 'flare' | 'push' | 'dolly';
const RATE: Record<K, number> = { key: 1.6, fill: 1.1, rim: 2.2, atmo: 0.8, grade: 0.7, wings: 1.1, head: 1.4, flare: 2.6, push: 0.9, dolly: 0.55 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const L = (h: number) => new THREE.Color(h).convertSRGBToLinear();

export function createWorld(canvas: HTMLCanvasElement, base: string, level: () => number = () => 0) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(L(0x151110).getHex(), 0.034);
  const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 300);

  const skyU = { top: { value: L(0x0b0a0a) }, hor: { value: L(0x1a1716) } };
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 hor;varying vec3 p;void main(){float t=clamp(p.y*2.2+.05,0.,1.);gl_FragColor=vec4(mix(hor,top,pow(t,.7)),1.);}'
  })));
  const hemi = new THREE.HemisphereLight(L(0x4a3a36), L(0x080606), 0.18); scene.add(hemi);
  const key = new THREE.SpotLight(L(0xff7a3a), 0, 34, 0.38, 0.55, 1); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; scene.add(key);
  const fill = new THREE.DirectionalLight(L(0x6a7a96), 0); fill.position.set(6, 3, 6); scene.add(fill);
  const rim = new THREE.SpotLight(L(0xf3e6cf), 0, 18, 0.45, 0.5, 1); rim.position.set(1.4, 4.2, -3.6); scene.add(rim);
  const keyTarget = new THREE.Object3D(); keyTarget.position.set(0, 1.6, 0); scene.add(keyTarget); key.target = keyTarget; rim.target = keyTarget;

  const composer = new EffectComposer(R);
  composer.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.7, 0.55, 0.6); composer.addPass(bloom);
  const heat = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, amt: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse;uniform float time;uniform float amt;varying vec2 vUv;void main(){float w=(1.-smoothstep(.0,.55,vUv.y))*amt;vec2 o=vec2(sin(vUv.y*90.+time*3.1)+sin(vUv.y*37.-time*1.7)*.6,0.)*.0016*w;gl_FragColor=texture2D(tDiffuse,vUv+o);}'
  });
  composer.addPass(heat);
  composer.addPass(new ShaderPass(GammaCorrectionShader));

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    R.setSize(w, h, false); composer.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 56 : 38; cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  function pointsLayer(n: number, col: number, add: boolean, size: string, move: string) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(Math.random()) * 11, t = Math.random() * 6.283;
      p[i * 3] = Math.cos(t) * r; p[i * 3 + 1] = Math.random() * 7; p[i * 3 + 2] = Math.sin(t) * r * 0.8 - 1;
      a[i * 3] = 0.4 + Math.random(); a[i * 3 + 1] = Math.random() * 6.283; a[i * 3 + 2] = 0.6 + Math.random() * 1.4;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aux', new THREE.BufferAttribute(a, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, b: { value: 0 }, col: { value: L(col) }, px: { value: R.getPixelRatio() } }, transparent: true, depthWrite: false,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec3 aux;uniform float t;uniform float px;varying float f;void main(){vec3 q=position;' + move + 'f=smoothstep(0.,.8,q.y)*(1.-smoothstep(5.,7.,q.y));vec4 mv=modelViewMatrix*vec4(q,1.);gl_PointSize=aux.z*px*' + size + '/-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform vec3 col;uniform float b;varying float f;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);gl_FragColor=vec4(col*' + (add ? '(1.+b)' : '1.') + ',a*f*b);}'
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
  }
  const embers = pointsLayer(900, 0xff7a33, true, '22.', 'q.y=mod(q.y+t*aux.x,7.);q.x+=sin(t*.7+aux.y+q.y)*.35;q.z+=cos(t*.5+aux.y)*.2;');
  const ash = pointsLayer(500, 0x8a8078, false, '16.', 'q.y=7.-mod(7.-q.y+t*aux.x*.25,7.);q.x+=sin(t*.3+aux.y)*.8;');
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { o: { value: 0 }, col: { value: L(0xffb27a) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float o;uniform vec3 col;varying vec2 vUv;void main(){float a=smoothstep(0.,.5,vUv.x)*smoothstep(1.,.5,vUv.x)*smoothstep(0.,.35,vUv.y)*o;gl_FragColor=vec4(col*a,a);}'
  });
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4 + i * 0.5, 26), shaftMat); s.position.set(-7 + i * 2.6, 9, -6 - i * 1.5); s.rotation.z = -0.42; scene.add(s); }
  const ringMat = new THREE.MeshBasicMaterial({ color: L(0xff6a2a), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 96), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; scene.add(ring);
  let ringT = -1;

  /* ---------- the phoenix ---------- */
  let hero: THREE.Object3D | null = null;
  const emberMats: THREE.MeshStandardMaterial[] = [], coalMats: THREE.MeshStandardMaterial[] = [];
  let skinMat: THREE.MeshStandardMaterial | null = null, irisMat: THREE.MeshStandardMaterial | null = null, wingMat: THREE.MeshStandardMaterial | null = null;
  const bones: Record<string, THREE.Bone> = {}, rest: Record<string, THREE.Quaternion> = {};
  const wings: { update: (s: number, t: number, beat: number) => void; mat: THREE.MeshStandardMaterial }[] = [];
  let loaded = 0, onReady: (() => void) | null = null;
  const done = () => { if (++loaded === 2 && onReady) onReady(); };
  const loader = new GLTFLoader();
  loader.load(base + 'ash-field.json', (g) => {
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = true; m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat?.name === 'Ember') { mat.emissive = L(0xff5a1f); emberMats.push(mat); }
      if (mat?.name === 'Coals') { mat.emissive = L(0xff4a14); coalMats.push(mat); m.castShadow = false; }
    });
    scene.add(g.scene); done();
  });
  loader.load(base + 'hero.json', (g) => {
    hero = g.scene; hero.scale.setScalar(1.3); hero.rotation.y = -0.32; scene.add(hero);
    hero.traverse((o) => {
      if ((o as THREE.Bone).isBone) { bones[o.name] = o as THREE.Bone; rest[o.name] = o.quaternion.clone(); }
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      const mat = m.material as THREE.MeshStandardMaterial; if (!mat) return;
      if (mat.name === 'Skin') { skinMat = mat; mat.emissive = L(0xffffff); mat.emissiveIntensity = 0.4; mat.roughness = 0.55; mat.metalness = 0; }
      if (mat.name === 'Feather') { mat.alphaTest = 0.5; mat.transparent = false; mat.side = THREE.DoubleSide; mat.emissive = L(0xffffff); mat.roughness = 0.75; mat.metalness = 0; wingMat = mat; }
      if (mat.name === 'Iris') { irisMat = mat; mat.emissive = L(0xff6a1a); }
      if (mat.name === 'Hair') { mat.roughness = 0.6; mat.metalness = 0; }
      if (['Cloth', 'Sash', 'Wrap'].includes(mat.name)) { mat.roughness = 0.92; mat.metalness = 0; mat.side = THREE.DoubleSide; }
    });
    hero.updateMatrixWorld(true);
    const anchor = bones['spine01'];
    if (anchor && wingMat) [1, -1].forEach((sg) => wings.push(makeWing(sg, anchor)));
    done();
  });

  const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _ax = new THREE.Vector3();
  const _tw = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0);
  function turn(name: string, ax: number, ay: number, az: number, ang: number) {
    const b = bones[name]; if (!b || !ang || !hero) return;
    hero.getWorldQuaternion(_hq); _ax.set(ax, ay, az).normalize().applyQuaternion(_hq);
    b.parent!.getWorldQuaternion(_pq); b.getWorldQuaternion(_bq);
    _q.setFromAxisAngle(_ax, ang).multiply(_bq); b.quaternion.copy(_pq.invert().multiply(_q)); b.updateMatrixWorld(true);
  }
  function twist(name: string, ang: number) { const b = bones[name]; if (!b || !ang) return; b.quaternion.multiply(_tw.setFromAxisAngle(_Y, ang)); b.updateMatrixWorld(true); }

  /* wing: three segments, ~80 feather cards rebuilt each frame from folded (0) to spread (1) */
  function makeWing(sg: number, anchor: THREE.Bone) {
    const O = new THREE.Vector3(sg, 0, 0), U = new THREE.Vector3(0, 1, 0), B = new THREE.Vector3(0, 0, -1);
    const V3 = (o: number, u: number, b: number) => new THREE.Vector3().addScaledVector(O, o).addScaledVector(U, u).addScaledVector(B, b).normalize();
    const seg = [{ S: V3(0.55, 1.3, 0.32), F: V3(0.22, 0.7, 0.8), len: 0.44 }, { S: V3(1, 0.78, 0.14), F: V3(0.06, -1, 0.3), len: 0.62 }, { S: V3(1, 0.12, 0.05), F: V3(0.02, -1, 0.16), len: 0.52 }];
    type Fe = { s: number; t: number; dS: THREE.Vector3; dF: THREE.Vector3; len: number; wid: number; kind: number; layer: number; delay: number; ph: number };
    const F: Fe[] = []; let r = 7 * (sg + 3); const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const add = (s: number, t: number, dS: THREE.Vector3, dF: THREE.Vector3, len: number, wid: number, kind: number, layer: number, delay: number) => F.push({ s, t, dS, dF, len, wid, kind, layer, delay, ph: rnd() * 6.28 });
    for (let k = 0; k < 11; k++) { const f = k / 10; add(2, 0.05 + 0.95 * f, V3(0.55, -1, 0.12).lerp(V3(1, 0.5, 0.04), Math.pow(f, 0.8)).normalize().add(V3(rnd() - 0.5, rnd() - 0.5, 0).multiplyScalar(0.06)).normalize(), V3(0.03 + 0.008 * k, -1, 0.16), (0.95 + 0.4 * Math.sin(f * 2.6)) * (0.94 + 0.12 * rnd()), 0.24, 0, 0, 0.16 + k * 0.022); }
    for (let k = 0; k < 14; k++) { const f = k / 13; add(1, f, V3(-0.12 + 0.6 * f + 0.08 * (rnd() - 0.5), -1, 0.16), V3(0.03, -1, 0.28), (0.74 + 0.12 * f) * (0.9 + 0.2 * rnd()), 0.26, 1, 0, 0.1); }
    for (let k = 0; k < 6; k++) { const f = k / 5; add(0, 0.25 + 0.75 * f, V3(-0.25 + 0.1 * f, -1, 0.22), V3(0.06, -1, 0.32), 0.62 + 0.1 * f, 0.24, 1, 0, 0.05); }
    F.slice().forEach((p) => add(p.s, p.t, p.dS, p.dF, p.len * (0.36 + 0.14 * rnd()), p.wid * 1.1, rnd() < 0.6 ? 3 : 2, 1, p.delay));
    for (let s = 0; s < 3; s++) for (let k = 0; k < 8; k++) { const f = (k + 0.5) / 8; const b = F.find((p) => p.s === s && p.layer === 0) || F[0]; add(s, f, b.dS, b.dF, 0.17 + 0.06 * rnd(), 0.11, rnd() < 0.5 ? 3 : 2, 2, b.delay); }
    for (let k = 0; k < 5; k++) add(0, (k / 5) * 0.4, V3(-0.3, -1, 0.3), V3(0.1, -1, 0.35), 0.3, 0.14, 3, 2, 0);
    const SEGS = 4, n = F.length, vpc = (SEGS + 1) * 2;
    const pos = new Float32Array(n * vpc * 3), uv = new Float32Array(n * vpc * 2), idx: number[] = [];
    F.forEach((p, i) => {
      for (let s = 0; s <= SEGS; s++) for (let e = 0; e < 2; e++) { const v = i * vpc + s * 2 + e; uv[v * 2] = (p.kind + e) / 4; uv[v * 2 + 1] = 1 - s / SEGS; }
      for (let s = 0; s < SEGS; s++) { const a = i * vpc + s * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mat = wingMat!.clone(); mat.name = 'Wing';
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.frustumCulled = false;
    const grp = new THREE.Group(); anchor.add(grp);
    grp.matrixAutoUpdate = false; grp.matrix.copy(anchor.matrixWorld.clone().invert().multiply(hero!.matrixWorld)); grp.add(mesh);
    const root = new THREE.Vector3(sg * 0.07, 1.46, -0.12);
    const J = [0, 1, 2, 3].map(() => new THREE.Vector3()), D = [0, 1, 2].map(() => new THREE.Vector3());
    const d = new THREE.Vector3(), nv = new THREE.Vector3(), wv = new THREE.Vector3(), c = new THREE.Vector3(), ref = new THREE.Vector3(), tmp = new THREE.Vector3();
    function update(s: number, time: number, beat: number) {
      const e = s * s * (3 - 2 * s);
      J[0].copy(root);
      for (let k = 0; k < 3; k++) { D[k].copy(seg[k].F).lerp(seg[k].S, e).normalize(); if (k === 0 && beat) D[k].addScaledVector(U, beat).normalize(); J[k + 1].copy(J[k]).addScaledVector(D[k], seg[k].len); }
      ref.copy(V3(0.35, 0, 1)).lerp(V3(0, 1, 0.3), e).normalize();
      F.forEach((p, i) => {
        const se = clamp((e - p.delay) / (1 - p.delay), 0, 1), ee = se * se * (3 - 2 * se);
        d.copy(p.dF).lerp(p.dS, ee).normalize();
        if (e > 0.05) d.addScaledVector(ref, 0.035 * Math.sin(time * 2.2 + p.ph) * e).normalize();
        nv.crossVectors(d, D[p.s]); if (nv.lengthSq() < 1e-6) nv.copy(ref); nv.normalize(); if (nv.dot(ref) < 0) nv.negate();
        wv.crossVectors(nv, d).normalize();
        c.copy(J[p.s]).lerp(J[p.s + 1], p.t).addScaledVector(nv, 0.012 * p.layer + (0.004 * i) / F.length);
        for (let s2 = 0; s2 <= SEGS; s2++) {
          const t = s2 / SEGS, bend = 0.04 * p.len * Math.sin(Math.PI * t) - 0.06 * p.len * t * t * (1 - ee * 0.6);
          tmp.copy(c).addScaledVector(d, p.len * t).addScaledVector(nv, bend);
          for (let k = 0; k < 2; k++) { const v = (i * vpc + s2 * 2 + k) * 3, w = (k ? 0.5 : -0.5) * p.wid * (t < 0.08 ? 0.6 : 1); pos[v] = tmp.x + wv.x * w; pos[v + 1] = tmp.y + wv.y * w; pos[v + 2] = tmp.z + wv.z * w; }
        }
      });
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true; geo.computeVertexNormals();
    }
    update(0, 0, 0);
    return { update, mat };
  }

  /* dark idle -> rising -> ascension */
  function poseHero(time: number, wv: number, headUp: number, open: number) {
    if (!hero) return;
    for (const k in rest) bones[k].quaternion.copy(rest[k]);
    hero.updateMatrixWorld(true);
    const br = reduce ? 0 : Math.sin(time * 1.55), sway = reduce ? 0 : Math.sin(time * 0.43);
    const dark = 1 - Math.max(headUp, open);
    turn('spine04', 1, 0, 0, 0.05 * dark - 0.04 * open);
    turn('spine02', 1, 0, 0, 0.07 * dark - 0.012 * br - 0.07 * open);
    turn('spine01', 1, 0, 0, 0.05 * dark - 0.015 * br - 0.08 * open);
    turn('spine01', 0, 0, 1, 0.012 * sway);
    const down = 0.42 * (1 - headUp) * (1 - open) - 0.38 * open;
    turn('neck01', 1, 0, 0, down * 0.45); turn('head', 1, 0, 0, down * 0.55); turn('head', 0, 1, 0, 0.04 * sway * (1 - open));
    for (const [s, sg] of [['L', 1], ['R', -1]] as [string, number][]) {
      turn('clavicle' + s, 0, 0, 1, -sg * 0.06 * dark + sg * 0.05 * open);
      turn('upperarm01' + s, 0, 0, 1, sg * (0.04 + 0.72 * open) + sg * 0.02 * br);
      turn('upperarm01' + s, 1, 0, 0, -0.32 * open);
      turn('lowerarm01' + s, 0, 0, 1, sg * 0.28 * open);
      twist('lowerarm01' + s, -sg * 1.25 * open);
      turn('wrist' + s, 0, 0, 1, sg * 0.3 * open);
    }
    const beat = wv > 0.6 && !reduce ? Math.sin(time * 1.3) * 0.07 * (wv - 0.6) / 0.4 : 0;
    wings.forEach((w) => w.update(wv, time, beat));
  }

  /* ---------- state ---------- */
  const T = { key: 0, fill: 0, rim: 0, atmo: 0, grade: 0, wings: 0, head: 0, flare: 0, push: 0, dolly: 0 } as Record<K, number>;
  const V = { ...T };
  let phase: Phase = 'dark', time = 0, emberClock = 0, ashClock = 0, last = performance.now(), raf = 0, frameX = 0;
  const cDead = { top: L(0x0b0a0a), hor: L(0x1a1716), fog: L(0x151110) }, cLive = { top: L(0x140807), hor: L(0x6a2410), fog: L(0x2a120c) };
  const camA = new THREE.Vector3(), camB = new THREE.Vector3(), lookA = new THREE.Vector3(), tmpC = new THREE.Color();

  function frame(now: number) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now; time += dt;
    (Object.keys(T) as K[]).forEach((k) => { V[k] += (T[k] - V[k]) * Math.min(1, dt * (reduce ? 20 : RATE[k])); });
    const lvl = level();
    key.position.set(-4.6 - (1 - V.key) * 9, 6, 4.4 + (1 - V.key) * 2); key.intensity = 5.2 * Math.pow(V.key, 1.2) * (1 + V.flare * 0.4);
    fill.intensity = 0.55 * V.fill; rim.intensity = 6 * Math.pow(V.rim, 2) * (1 + V.flare * 0.6); hemi.intensity = 0.14 + V.grade * 0.12;
    tmpC.copy(cDead.top).lerp(cLive.top, Math.max(V.grade, V.flare)); skyU.top.value.copy(tmpC);
    tmpC.copy(cDead.hor).lerp(cLive.hor, Math.max(V.grade * 0.8, V.flare)); skyU.hor.value.copy(tmpC);
    tmpC.copy(cDead.fog).lerp(cLive.fog, Math.max(V.grade * 0.7, V.flare * 0.8)); (scene.fog as THREE.FogExp2).color.copy(tmpC);
    emberClock += dt * (0.35 + V.key * 0.5 + V.flare * 1.2); ashClock += dt;
    embers.uniforms.t.value = emberClock; embers.uniforms.b.value = 0.12 + V.key * 0.5 + V.flare * 1.1 + lvl * 0.6;
    ash.uniforms.t.value = ashClock; ash.uniforms.b.value = 0.18 + V.atmo * 0.5;
    shaftMat.uniforms.o.value = 0.05 * V.key + 0.16 * V.atmo + 0.14 * V.flare;
    emberMats.forEach((m) => (m.emissiveIntensity = 0.6 + V.key * 0.6 + V.flare * 4 + lvl * 1.5));
    coalMats.forEach((m) => (m.emissiveIntensity = 0.35 + V.key * 0.5 + V.flare * 2.2 + Math.sin(time * 2.3) * 0.08));
    bloom.strength = 0.55 + V.flare * 0.6; heat.uniforms.time.value = time; heat.uniforms.amt.value = reduce ? 0 : 0.3 + V.key * 0.4 + V.flare * 0.6;
    if (ringT >= 0) { ringT += dt / 2.2; const s = 0.5 + ringT * 15; ring.scale.set(s, s, s); ringMat.opacity = Math.max(0, 0.9 * (1 - ringT)); if (ringT >= 1) ringT = -1; }
    if (hero) {
      poseHero(time, V.wings, V.head, V.flare);
      if (skinMat) skinMat.emissiveIntensity = 0.32 + V.key * 0.25 + V.flare * 1.7 + lvl * 0.8;
      wings.forEach((w) => (w.mat.emissiveIntensity = 0.5 + V.key * 0.3 + V.flare * 2.4 + lvl * 0.6));
      if (irisMat) irisMat.emissiveIntensity = 0.8 + V.flare * 3;
      hero.rotation.y = -0.32 + 0.32 * V.push;
    }
    const dly = 1 - V.dolly;
    camA.set(3.0, 2.0, 8.8); camB.set(1.1, 2.05, 5.6); camA.lerp(camB, V.push);
    camA.z += dly * 9; camA.y += dly * 1.6;
    if (!reduce) { camA.x += Math.sin(time * 0.23) * 0.08; camA.y += Math.sin(time * 0.31) * 0.05; }
    camA.x += frameX;
    cam.position.copy(camA); lookA.set(frameX, 1.55 + V.push * 0.45, 0); cam.lookAt(lookA);
    composer.render(); raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    onReady(cb: () => void) { onReady = cb; if (loaded === 2) cb(); },
    /** shift the character to the left third when UI sits on the right */
    frame(x: number) { frameX = x; },
    setPhase(p: Phase) { phase = p; T.dolly = p === 'dark' ? 0 : 1; if (p === 'dark') (['key', 'fill', 'rim', 'atmo', 'grade', 'wings', 'head', 'flare', 'push'] as K[]).forEach((k) => (T[k] = 0)); },
    setDay(d: DayLight) {
      if (phase !== 'day') return;
      const f = d.mustsTotal ? d.musts / d.mustsTotal : 0;
      T.key = d.mustsTotal ? clamp(f * 3, 0, 1) : 0.35; T.fill = clamp(f * 3 - 1, 0, 1); T.rim = clamp(f * 3 - 2, 0, 1);
      T.atmo = d.extrasTotal ? d.extras / d.extrasTotal : 0;
      T.head = d.musts > 0 ? 0.5 : 0.2;
      const was = T.flare > 0.5;
      T.wings = d.won ? 1 : 0; T.flare = d.won ? 1 : 0; T.push = d.won ? 1 : 0; T.grade = d.won ? 1 : Math.max(T.atmo * 0.6, (d.fuel ?? 0) * 0.5);
      if (d.won) { T.head = 1; if (!was) ringT = 0; }
    },
    dispose() { cancelAnimationFrame(raf); removeEventListener('resize', resize); R.dispose(); }
  };
}
export type World = ReturnType<typeof createWorld>;
