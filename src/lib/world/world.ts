/**
 * The living world behind every screen. Ported from the phoenix world prototype (three r128, same look).
 * The day drives the light: musts switch on key, fill and rim; extras add atmosphere; a won day is the hero shot.
 *
 * Music: the world listens to the song (bass, beat, mids, highs) and answers with light, embers and air.
 * How strongly it answers grows with the day: barely at the start, fully alive when every task is done.
 * Marks: every finished task leaves a small lasting mark in the field (a lit cairn for a must, a lantern
 * for an extra, warmth on the ground for food). The field starts bare each new day.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { loadCharacter, type Character, type CharacterId } from './characters';
import { createPipeline, renderPrefs, PRESETS } from './render';
import type { AudioFrame } from '../audio/band';
import { perfMode } from '../perf';

/** fuel: 0..1, how close today's eating is to target; it warms the colour grade. */
export interface DayLight { musts: number; mustsTotal: number; extras: number; extrasTotal: number; won: boolean; fuel?: number }
export interface Mark { key: string; kind: 'must' | 'extra' | 'food' }
export type Phase = 'dark' | 'day';
type K = 'key' | 'fill' | 'rim' | 'atmo' | 'grade' | 'wings' | 'head' | 'flare' | 'push' | 'dolly' | 'react';
const RATE: Record<K, number> = { key: 1.6, fill: 1.1, rim: 2.2, atmo: 0.8, grade: 0.7, wings: 1.1, head: 1.4, flare: 2.6, push: 0.9, dolly: 0.55, react: 0.7 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const L = (h: number | string) => new THREE.Color(h as number).convertSRGBToLinear();
const SILENT: AudioFrame = { bass: 0, mid: 0, high: 0, beat: 0, level: 0 };
/** deterministic 0..1 from a string, so a task's mark always lands in the same place */
function hash(s: string, salt = 0) { let h = 2166136261 ^ salt; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }

export interface WorldOptions { character: CharacterId; colour: string; music?: () => AudioFrame }
export function createWorld(host: HTMLElement, opts: WorldOptions) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  host.appendChild(canvas);
  const music = opts.music ?? (() => SILENT);
  const base = 'world/phoenix/';
  const idCol = L(opts.colour);
  const reduce = renderPrefs.reduce;
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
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
  const key = new THREE.SpotLight(L(0xff7a3a), 0, 34, 0.38, 0.55, 1); key.castShadow = true; key.shadow.mapSize.set(PRESETS[renderPrefs.preset].shadow, PRESETS[renderPrefs.preset].shadow); key.shadow.bias = -0.0006; scene.add(key);
  const fill = new THREE.DirectionalLight(L(0x6a7a96), 0); fill.position.set(6, 3, 6); scene.add(fill);
  const rim = new THREE.SpotLight(opts.character === 'phoenix' ? L(0xf3e6cf) : idCol.clone().lerp(L(0xf3e6cf), 0.35), 0, 18, 0.45, 0.5, 1); rim.position.set(1.4, 4.2, -3.6); scene.add(rim);
  const keyTarget = new THREE.Object3D(); keyTarget.position.set(0, 1.6, 0); scene.add(keyTarget); key.target = keyTarget; rim.target = keyTarget;

  const heat = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, amt: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse;uniform float time;uniform float amt;varying vec2 vUv;void main(){float w=(1.-smoothstep(.0,.55,vUv.y))*amt;vec2 o=vec2(sin(vUv.y*90.+time*3.1)+sin(vUv.y*37.-time*1.7)*.6,0.)*.0016*w;gl_FragColor=texture2D(tDiffuse,vUv+o);}'
  });
  const pipe = createPipeline(R, scene, cam, { bloom: [0.7, 0.55, 0.6], extra: [heat] });
  const bloom = pipe.bloom;

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    pipe.resize(w, h); cam.aspect = w / h; cam.fov = w < h ? 56 : 38; cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const pxU = { value: pipe.pixelRatio };
  function pointsLayer(n: number, col: number, add: boolean, size: string, move: string) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(Math.random()) * 11, t = Math.random() * 6.283;
      p[i * 3] = Math.cos(t) * r; p[i * 3 + 1] = Math.random() * 7; p[i * 3 + 2] = Math.sin(t) * r * 0.8 - 1;
      a[i * 3] = 0.4 + Math.random(); a[i * 3 + 1] = Math.random() * 6.283; a[i * 3 + 2] = 0.6 + Math.random() * 1.4;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aux', new THREE.BufferAttribute(a, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, b: { value: 0 }, tw: { value: 0 }, col: { value: L(col) }, px: pxU }, transparent: true, depthWrite: false,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      // tw: high-end shimmer, each point twinkles on its own phase
      vertexShader: 'attribute vec3 aux;uniform float t;uniform float tw;uniform float px;varying float f;void main(){vec3 q=position;' + move + 'f=smoothstep(0.,.8,q.y)*(1.-smoothstep(5.,7.,q.y))*(1.+tw*(.5+.5*sin(t*9.+aux.y*7.)));vec4 mv=modelViewMatrix*vec4(q,1.);gl_PointSize=aux.z*px*' + size + '/-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform vec3 col;uniform float b;varying float f;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);gl_FragColor=vec4(col*' + (add ? '(1.+b)' : '1.') + ',a*f*b);}'
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
  }
  const PF = PRESETS[renderPrefs.preset].particles;
  const embers = pointsLayer(Math.round(900 * PF), 0xff7a33, true, '22.', 'q.y=mod(q.y+t*aux.x,7.);q.x+=sin(t*.7+aux.y+q.y)*.35;q.z+=cos(t*.5+aux.y)*.2;');
  const ash = pointsLayer(Math.round(500 * PF), 0x8a8078, false, '16.', 'q.y=7.-mod(7.-q.y+t*aux.x*.25,7.);q.x+=sin(t*.3+aux.y)*.8;');
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { o: { value: 0 }, col: { value: L(0xffb27a) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float o;uniform vec3 col;varying vec2 vUv;void main(){float a=smoothstep(0.,.5,vUv.x)*smoothstep(1.,.5,vUv.x)*smoothstep(0.,.35,vUv.y)*o;gl_FragColor=vec4(col*a,a);}'
  });
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4 + i * 0.5, 26), shaftMat); s.position.set(-7 + i * 2.6, 9, -6 - i * 1.5); s.rotation.z = -0.42; scene.add(s); }
  const ringMat = new THREE.MeshBasicMaterial({ color: L(0xff6a2a), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 96), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; scene.add(ring);
  let ringT = -1;
  // beat ripples: thin rings that travel out from the character's feet on the kick, never a flash
  const ripples = [0, 1, 2].map(() => {
    const m = new THREE.MeshBasicMaterial({ color: idCol.clone().lerp(L(0xffb27a), 0.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const r = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 96), m); r.rotation.x = -Math.PI / 2; r.position.y = 0.03; scene.add(r);
    return { r, m, t: -1 };
  });
  let ripI = 0;

  /* ---------- marks: one per finished task, placed by the task's id ---------- */
  const MAX = 24;
  const stoneGeo = new THREE.DodecahedronGeometry(0.16, 0); stoneGeo.scale(1.3, 0.55, 1.1);
  const stoneMat = new THREE.MeshStandardMaterial({ color: L(0x1c1916), roughness: 0.92, emissive: idCol.clone().lerp(L(0xff6a2a), 0.4).multiplyScalar(0.18), emissiveIntensity: 0 });
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, MAX * 3); stones.castShadow = true; stones.receiveShadow = true; stones.count = 0; scene.add(stones);
  const glowGeo = new THREE.BufferGeometry(), gp = new Float32Array(MAX * 3), ga = new Float32Array(MAX * 4);
  glowGeo.setAttribute('position', new THREE.BufferAttribute(gp, 3)); glowGeo.setAttribute('info', new THREE.BufferAttribute(ga, 4));
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, px: pxU, high: { value: 0 }, mustCol: { value: idCol.clone().lerp(L(0xffa060), 0.45) }, extraCol: { value: L(0xffd9a0) }, foodCol: { value: L(0xff8a4a) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    // info: kind (0 must, 1 extra, 2 food), birth time, phase, size
    vertexShader: `attribute vec4 info;uniform float t;uniform float px;uniform float high;varying float a;varying float k;
      void main(){vec3 q=position;float age=clamp((t-info.y)/1.6,0.,1.);float e=1.-pow(1.-age,3.);k=info.x;
      if(info.x>.5&&info.x<1.5){q.y+=sin(t*.7+info.z*6.28)*.12;q.x+=sin(t*.31+info.z*9.)*.08;}
      q.y-=(1.-e)*.4;a=e*(1.+.6*max(0.,1.-abs(age*1.6-.6)*2.))*(.85+.15*sin(t*1.3+info.z*6.28))*(1.+high*.35);
      vec4 mv=modelViewMatrix*vec4(q,1.);gl_PointSize=info.w*px*(1.+high*.2)/-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 mustCol;uniform vec3 extraCol;uniform vec3 foodCol;varying float a;varying float k;
      void main(){float d=length(gl_PointCoord-.5)*2.;float halo=exp(-d*d*9.)*.55;float core=exp(-d*d*90.)*1.6;float c=(halo+core)*step(d,1.);
      vec3 col=k<.5?mustCol:(k<1.5?extraCol:foodCol);gl_FragColor=vec4(col*c*a*1.6,c*a);}`
  });
  const glow = new THREE.Points(glowGeo, glowMat); glow.frustumCulled = false; glowGeo.setDrawRange(0, 0); scene.add(glow);
  // warm pools on the ground under each mark
  const poolMat = new THREE.ShaderMaterial({
    uniforms: { col: { value: idCol.clone().lerp(L(0xff7a33), 0.5) }, o: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 col;uniform float o;varying vec2 vUv;void main(){float d=length(vUv-.5)*2.;float a=pow(max(0.,1.-d),2.2)*o;gl_FragColor=vec4(col*a,a);}'
  });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), poolMat, MAX); pools.count = 0; pools.frustumCulled = false; scene.add(pools);
  const markState = new Map<string, { born: number }>();
  let marks: Mark[] = [];
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _pos = new THREE.Vector3();
  function placeMarks() {
    let si = 0, mi = 0, pi = 0;
    marks.slice(0, MAX).forEach((mk) => {
      const st = markState.get(mk.key) ?? { born: time }; markState.set(mk.key, st);
      const a = hash(mk.key), b = hash(mk.key, 7), c = hash(mk.key, 13);
      // an arc around and behind the character, kept out of the right side where the day panel sits
      const ang = mk.kind === 'food' ? -1.2 + a * 0.6 : -2.6 + a * 2.6, rad = mk.kind === 'extra' ? 2.2 + b * 2.4 : 1.9 + b * 3.2;
      const x = Math.cos(ang) * rad - 0.4, z = Math.sin(ang) * rad * 0.75 - 0.6;
      if (mk.kind === 'must') {
        const h = [0, 0.13, 0.24];
        for (let k = 0; k < 3; k++) {
          _q.setFromEuler(_e.set(0, c * 6 + k * 1.9, (k - 1) * 0.12)); _s.setScalar(1 - k * 0.22);
          _m.compose(_pos.set(x + (k - 1) * 0.02, 0.06 + h[k], z), _q, _s); stones.setMatrixAt(si++, _m);
        }
      }
      const y = mk.kind === 'must' ? 0.42 : mk.kind === 'extra' ? 1.4 + c * 1.4 : 0.12;
      gp[mi * 3] = x; gp[mi * 3 + 1] = y; gp[mi * 3 + 2] = z;
      ga[mi * 4] = mk.kind === 'must' ? 0 : mk.kind === 'extra' ? 1 : 2; ga[mi * 4 + 1] = st.born; ga[mi * 4 + 2] = c; ga[mi * 4 + 3] = mk.kind === 'must' ? 300 : mk.kind === 'extra' ? 200 : 420;
      mi++;
      if (mk.kind !== 'extra') { _m.compose(_pos.set(x, 0.035, z), _q.identity(), _s.setScalar(mk.kind === 'food' ? 2.2 : 1)); pools.setMatrixAt(pi++, _m); }
    });
    stones.count = si; stones.instanceMatrix.needsUpdate = true;
    pools.count = pi; pools.instanceMatrix.needsUpdate = true;
    glowGeo.setDrawRange(0, mi); (glowGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true; (glowGeo.attributes.info as THREE.BufferAttribute).needsUpdate = true;
    for (const k of [...markState.keys()]) if (!marks.some((m) => m.key === k)) markState.delete(k);
  }

  /* ---------- the chosen character in the field ---------- */
  let hero: Character | null = null;
  const emberMats: THREE.MeshStandardMaterial[] = [], coalMats: THREE.MeshStandardMaterial[] = [];
  let loaded = 0, onReady: (() => void) | null = null, ready = false, disposed = false;
  const done = () => {
    if (++loaded < 2) return;
    try { pipe.prepare(); } catch (e) { console.warn('prepare', e); } // compile shaders and upload textures now, before anything is shown
    let n = 0; const settle = () => { if (disposed) return; if (++n < 3) requestAnimationFrame(settle); else { ready = true; onReady?.(); } }; requestAnimationFrame(settle);
  };
  const loader = new GLTFLoader();
  loader.load(base + 'ash-field.json', (g) => {
    if (disposed) return;
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = true; m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat?.name === 'Ember') { mat.emissive = L(0xff5a1f); emberMats.push(mat); }
      if (mat?.name === 'Coals') { mat.emissive = L(0xff4a14); coalMats.push(mat); m.castShadow = false; }
    });
    scene.add(g.scene); done();
  });
  loadCharacter(opts.character).then((c) => {
    if (disposed) { c.dispose(); return; }
    hero = c; hero.root.scale.setScalar(1.3); hero.root.rotation.y = -0.32; scene.add(hero.root); done();
  });

  /* ---------- state ---------- */
  const T = { key: 0, fill: 0, rim: 0, atmo: 0, grade: 0, wings: 0, head: 0, flare: 0, push: 0, dolly: 0, react: 0 } as Record<K, number>;
  const V = { ...T };
  const KEYS = Object.keys(T) as K[];
  let paused = false;
  let phase: Phase = 'dark', time = 0, emberClock = 0, ashClock = 0, last = performance.now(), raf = 0, frameX = 0;
  let bass = 0, mid = 0, high = 0, lvl = 0, lift = 0, breathe = 0;
  const cDead = { top: L(0x0b0a0a), hor: L(0x1a1716), fog: L(0x151110) }, cLive = { top: L(0x140807), hor: L(0x6a2410), fog: L(0x2a120c) };
  const camA = new THREE.Vector3(), camB = new THREE.Vector3(), lookA = new THREE.Vector3(), tmpC = new THREE.Color();
  // envelope follower: quick to rise, slow to fall, so light breathes instead of flickering
  const env = (cur: number, target: number, dt: number, up: number, down: number) => cur + (target - cur) * Math.min(1, dt / (target > cur ? up : down));

  function frame(now: number) {
    if (!pipe.shouldRender(now)) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(0.1, (now - last) / 1000); last = now; time += dt;
    for (const k of KEYS) V[k] += (T[k] - V[k]) * Math.min(1, dt * (reduce ? 20 : RATE[k]));
    // music, scaled by how much of the day is done
    const a = phase === 'day' ? music() : SILENT, r = V.react;
    bass = env(bass, a.bass, dt, reduce ? 0.4 : 0.07, reduce ? 0.9 : 0.32);
    mid = env(mid, a.mid, dt, 0.15, 0.6); high = env(high, a.high, dt, 0.05, 0.25); lvl = env(lvl, a.level, dt, 0.5, 1.6);
    if (a.beat > 0 && !reduce && r > 0.15) {
      lift = Math.min(1, lift + a.beat * 0.8);
      const rp = ripples[ripI++ % ripples.length]; if (rp.t < 0 || rp.t > 0.5) rp.t = 0;
    }
    lift = Math.max(0, lift - dt * 2.4);
    const B = bass * r, M = mid * r, H = high * r;
    breathe = reduce ? 0 : env(breathe, lvl * r, dt, 1.2, 2.4);

    // light: total brightness moves at most ~12% with the music, eased in and out (no flashes)
    key.position.set(-4.6 - (1 - V.key) * 9, 6, 4.4 + (1 - V.key) * 2);
    key.intensity = 5.2 * Math.pow(V.key, 1.2) * (1 + V.flare * 0.4) * (1 + 0.12 * B);
    fill.intensity = 0.55 * V.fill * (1 + 0.1 * M); rim.intensity = 6 * Math.pow(V.rim, 2) * (1 + V.flare * 0.6) * (1 + 0.16 * B); hemi.intensity = 0.14 + V.grade * 0.12;
    tmpC.copy(cDead.top).lerp(cLive.top, Math.max(V.grade, V.flare)); skyU.top.value.copy(tmpC);
    tmpC.copy(cDead.hor).lerp(cLive.hor, clamp(Math.max(V.grade * 0.8, V.flare) + M * 0.12, 0, 1)); skyU.hor.value.copy(tmpC);
    tmpC.copy(cDead.fog).lerp(cLive.fog, Math.max(V.grade * 0.7, V.flare * 0.8)); (scene.fog as THREE.FogExp2).color.copy(tmpC);
    // embers ride the kick upward; ash shimmers with the high end
    emberClock += dt * (0.35 + V.key * 0.5 + V.flare * 1.2 + lift * 1.1 * r); ashClock += dt * (1 + lift * 0.3 * r);
    embers.uniforms.t.value = emberClock; embers.uniforms.b.value = 0.12 + V.key * 0.5 + V.flare * 1.1 + B * 0.55; embers.uniforms.tw.value = H * 0.8;
    ash.uniforms.t.value = ashClock; ash.uniforms.b.value = 0.18 + V.atmo * 0.5; ash.uniforms.tw.value = H * 0.5;
    shaftMat.uniforms.o.value = 0.05 * V.key + 0.16 * V.atmo + 0.14 * V.flare + 0.08 * M;
    emberMats.forEach((m) => (m.emissiveIntensity = 0.6 + V.key * 0.6 + V.flare * 4 + B * 1.4));
    coalMats.forEach((m) => (m.emissiveIntensity = 0.35 + V.key * 0.5 + V.flare * 2.2 + Math.sin(time * 2.3) * 0.08 + B * 0.9));
    bloom.strength = 0.55 + V.flare * 0.6 + breathe * 0.12; heat.uniforms.time.value = time; heat.uniforms.amt.value = reduce ? 0 : 0.3 + V.key * 0.4 + V.flare * 0.6;
    if (ringT >= 0) { ringT += dt / 2.2; const s = 0.5 + ringT * 15; ring.scale.set(s, s, s); ringMat.opacity = Math.max(0, 0.9 * (1 - ringT)); if (ringT >= 1) ringT = -1; }
    for (const rp of ripples) {
      if (rp.t < 0) continue; rp.t += dt / 1.8; const e = 1 - Math.pow(1 - rp.t, 2); rp.r.scale.setScalar(0.8 + e * 7);
      rp.m.opacity = 0.22 * r * (1 - rp.t) * Math.min(1, rp.t * 8); if (rp.t >= 1) { rp.t = -1; rp.m.opacity = 0; }
    }
    // marks glow with the bass and sparkle with the highs
    glowMat.uniforms.t.value = time; glowMat.uniforms.high.value = H; pxU.value = pipe.pixelRatio;
    stoneMat.emissiveIntensity = 0.6 + B * 0.8; poolMat.uniforms.o.value = 0.28 + B * 0.18;
    if (hero) {
      const dark = 1 - Math.max(V.head, V.flare);
      hero.pose({ time, dark, rise: 0, open: V.flare, headUp: V.head, wings: V.wings, reduce });
      hero.glow(V.key * 0.4 + V.flare * 3 + B * 1.1);
      hero.root.rotation.y = -0.32 + 0.32 * V.push;
    }
    const dly = 1 - V.dolly;
    camA.set(3.0, 2.0, 8.8); camB.set(1.1, 2.05, 5.6); camA.lerp(camB, clamp(V.push + breathe * 0.025, 0, 1));
    camA.z += dly * 9; camA.y += dly * 1.6;
    if (!reduce) { camA.x += Math.sin(time * 0.23) * 0.08; camA.y += Math.sin(time * 0.31) * 0.05; }
    camA.x += frameX;
    cam.position.copy(camA); lookA.set(frameX, 1.55 + V.push * 0.45, 0); cam.lookAt(lookA);
    pipe.render(now, lookA); raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  if (perfMode || location.search.includes('debug')) (window as unknown as Record<string, unknown>).__world = { R, scene, pipe, glowGeo, stones, cam };

  return {
    onReady(cb: () => void) { onReady = cb; if (ready) cb(); },
    /** shift the character to the left third when UI sits on the right */
    frame(x: number) { frameX = x; },
    setPhase(p: Phase) { phase = p; T.dolly = p === 'dark' ? 0 : 1; if (p === 'dark') (['key', 'fill', 'rim', 'atmo', 'grade', 'wings', 'head', 'flare', 'push', 'react'] as K[]).forEach((k) => (T[k] = 0)); },
    setDay(d: DayLight) {
      if (phase !== 'day') return;
      const f = d.mustsTotal ? d.musts / d.mustsTotal : 0;
      T.key = d.mustsTotal ? clamp(f * 3, 0, 1) : 0.35; T.fill = clamp(f * 3 - 1, 0, 1); T.rim = clamp(f * 3 - 2, 0, 1);
      T.atmo = d.extrasTotal ? d.extras / d.extrasTotal : 0;
      T.head = d.musts > 0 ? 0.5 : 0.2;
      // how alive the world is with the music: barely at the start of the day, fully when every task is done
      const all = d.mustsTotal + d.extrasTotal;
      T.react = 0.06 + 0.94 * (all ? (d.musts + d.extras) / all : 0);
      const was = T.flare > 0.5;
      T.wings = d.won ? 1 : 0; T.flare = d.won ? 1 : 0; T.push = d.won ? 1 : 0; T.grade = d.won ? 1 : Math.max(T.atmo * 0.6, (d.fuel ?? 0) * 0.5);
      if (d.won) { T.head = 1; if (!was) ringT = 0; }
    },
    setMarks(list: Mark[]) { marks = list; placeMarks(); },
    /** Stop drawing while something covers the whole screen (the wall), so the GPU rests. */
    pause(on: boolean) { if (on === paused) return; paused = on; if (on) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(frame); } },
    dispose() { disposed = true; cancelAnimationFrame(raf); removeEventListener('resize', resize); hero?.dispose(); pipe.dispose(); R.dispose(); R.forceContextLoss(); canvas.remove(); }
  };
}
export type World = ReturnType<typeof createWorld>;
