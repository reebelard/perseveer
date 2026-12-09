/**
 * The living world behind every screen. Ported from the phoenix world prototype (three r128, same look).
 * The day drives the light: musts switch on key, fill and rim; extras add atmosphere; a won day is the hero shot.
 *
 * Music: the world listens to the song (bass, beat, mids, highs) and answers with light, embers and air.
 * How strongly it answers grows with the day: barely at the start, fully alive when every task is done.
 * Marks: every finished task leaves a small lasting mark in the field (a lit cairn for a must, a lantern
 * for an extra, warmth on the ground for food). The field starts bare each new day.
 */
import './compat';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { loadCharacter, loadClip, characterFrom, type Character, type CharacterId } from './characters';
import { makeMe, type Me } from '../creator/me';
import type { Look } from '../creator/look';
import { type Reaction, REACTIONS, ReactionPicker } from './reactions';
import { Handheld } from './handheld';
import { createPipeline, renderPrefs, PRESETS } from './render';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { layout, viewAt, speedAt, endOf, CELEBRATIONS, type Script, type Timeline, type View } from './cinema';
import { attack, release } from '../motion';
import { buildEnv, timeOfDay, type Env, type Palette } from './envs';
import type { AudioFrame } from '../audio/band';
import type { Mood } from '../db';
import { perfMode } from '../perf';

/** fuel: 0..1, how close today's eating is to target; it warms the colour grade. */
export interface DayLight { musts: number; mustsTotal: number; extras: number; extrasTotal: number; won: boolean; fuel?: number }
export interface Mark { key: string; kind: 'must' | 'extra' | 'food' }
export type Phase = 'dark' | 'day';
type K = 'key' | 'fill' | 'rim' | 'atmo' | 'grade' | 'wings' | 'head' | 'flare' | 'push' | 'dolly' | 'react' | 'most' | 'slow';
const RATE: Record<K, number> = { key: 1.6, fill: 1.1, rim: 2.2, atmo: 0.8, grade: 0.7, wings: 1.1, head: 1.4, flare: 2.6, push: 0.9, dolly: 0.55, react: 0.7, most: 0.8, slow: 0.4 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const L = (h: number | string) => new THREE.Color(h as number).convertSRGBToLinear();
const SILENT: AudioFrame = { bass: 0, mid: 0, high: 0, beat: 0, level: 0 };
/** deterministic 0..1 from a string, so a task's mark always lands in the same place */
function hash(s: string, salt = 0) { let h = 2166136261 ^ salt; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }

export interface WorldOptions { character: CharacterId; colour: string; music?: () => AudioFrame; manual?: boolean; /** your own character; none (or the phoenix preset) loads the identity's original model */ look?: Look | null }
export function createWorld(host: HTMLElement, opts: WorldOptions) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  host.appendChild(canvas);
  const music = opts.music ?? (() => SILENT);
  const base = 'world/phoenix/';
  const idCol = L(opts.colour);
  const reduce = renderPrefs.reduce;
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(L(0x151110).getHex(), 0.034);
  const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 300);

  const skyU = { top: { value: L(0x0b0a0a) }, hor: { value: L(0x1a1716) } };
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top;uniform vec3 hor;varying vec3 p;void main(){float t=clamp(p.y*2.2+.05,0.,1.);gl_FragColor=vec4(mix(hor,top,pow(t,.7)),1.);}'
  })); scene.add(skyMesh);
  // the character's own world (the phoenix keeps its ash field, loaded below)
  const envW: Env | null = opts.character === 'phoenix' ? null : buildEnv(opts.character);
  const pal: Palette | null = envW?.palette ?? null;
  if (envW) { scene.add(envW.group); (scene.fog as THREE.FogExp2).density = pal!.fogDensity; }
  /*
   * Environment direction tests (?look=ibl | hybrid), not shipped: a real sky (Poly Haven, CC0) lights every
   * material through image-based lighting with film tone mapping; "hybrid" also shows the photographed sky as
   * the backdrop and drops the distant hand-built set pieces.
   */
  const look = new URLSearchParams(location.search).get('look');
  if (look === 'ibl' || look === 'hybrid') {
    const HDR: Record<string, string> = { hero: 'quarry_01_1k', warrior: 'moonless_golf_1k', machine: 'pedestrian_overpass_1k', underdog: 'moonless_golf_1k', monk: 'blouberg_sunrise_2_1k', phoenix: 'venice_sunset_1k' };
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = look === 'hybrid' ? 0.9 : 1.1;
    new RGBELoader().load(`./hdri/${HDR[opts.character] ?? 'venice_sunset_1k'}.hdr`, (tex) => {
      const pm = new THREE.PMREMGenerator(R), envTex = pm.fromEquirectangular(tex).texture; pm.dispose();
      scene.environment = envTex;
      scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && 'envMapIntensity' in m) { m.envMapIntensity = look === 'hybrid' ? 0.8 : 1; m.needsUpdate = true; } });
      if (look === 'hybrid') {
        tex.mapping = THREE.EquirectangularReflectionMapping; scene.background = tex;
        skyMesh.visible = false;
        envW?.group.traverse((o) => { if (!(o as THREE.Mesh).isMesh) return; const g = (o as THREE.Mesh).geometry; g.computeBoundingSphere(); const c = g.boundingSphere!.center.clone().applyMatrix4(o.matrixWorld); if (c.length() > 14) o.visible = false; });
        (scene.fog as THREE.FogExp2).density *= 0.35;
      }
    });
  }
  const hemi = new THREE.HemisphereLight(pal?.hemiSky ?? L(0x4a3a36), pal?.hemiGround ?? L(0x080606), pal?.hemi ?? 0.18); scene.add(hemi);
  const key = new THREE.SpotLight(pal?.key ?? L(0xff7a3a), 0, 34, 0.38, 0.55, 1); key.castShadow = true; key.shadow.mapSize.set(PRESETS[renderPrefs.preset].shadow, PRESETS[renderPrefs.preset].shadow); key.shadow.bias = -0.0006; scene.add(key);
  const fill = new THREE.DirectionalLight(L(0x6a7a96), 0); fill.position.set(6, 3, 6); scene.add(fill);
  const rim = new THREE.SpotLight(opts.character === 'phoenix' ? L(0xf3e6cf) : (pal?.rim ?? idCol).clone().lerp(idCol, 0.3), 0, 18, 0.45, 0.5, 1); rim.position.set(1.4, 4.2, -3.6); scene.add(rim);
  const keyTarget = new THREE.Object3D(); keyTarget.position.set(0, 1.6, 0); scene.add(keyTarget); key.target = keyTarget; rim.target = keyTarget;

  const heat = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, amt: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse;uniform float time;uniform float amt;varying vec2 vUv;void main(){float w=(1.-smoothstep(.0,.55,vUv.y))*amt;vec2 o=vec2(sin(vUv.y*90.+time*3.1)+sin(vUv.y*37.-time*1.7)*.6,0.)*.0016*w;gl_FragColor=texture2D(tDiffuse,vUv+o);}'
  });
  const pipe = createPipeline(R, scene, cam, { bloom: [0.7, 0.55, 0.6], extra: [heat] });
  const bloom = pipe.bloom;

  let baseFov = 38, portrait = false;
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    portrait = w < h; baseFov = portrait ? 50 : 38;
    pipe.resize(w, h); cam.aspect = w / h; cam.fov = baseFov; cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const pxU = { value: pipe.pixelRatio }, wdU = { value: 0 }; // wdU: the gust, pushing the air's particles sideways
  function pointsLayer(n: number, col: number | THREE.Color, add: boolean, size: string, move: string, shape = 'float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);') {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(Math.random()) * 11, t = Math.random() * 6.283;
      p[i * 3] = Math.cos(t) * r; p[i * 3 + 1] = Math.random() * 7; p[i * 3 + 2] = Math.sin(t) * r * 0.8 - 1;
      a[i * 3] = 0.4 + Math.random(); a[i * 3 + 1] = Math.random() * 6.283; a[i * 3 + 2] = 0.6 + Math.random() * 1.4;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aux', new THREE.BufferAttribute(a, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, b: { value: 0 }, tw: { value: 0 }, col: { value: typeof col === 'number' ? L(col) : col }, px: pxU, wd: wdU }, transparent: true, depthWrite: false,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      // tw: high-end shimmer, each point twinkles on its own phase
      vertexShader: 'attribute vec3 aux;uniform float t;uniform float tw;uniform float px;uniform float wd;varying float f;void main(){vec3 q=position;' + move + 'q.x+=wd*(.25+.18*q.y)*aux.z;f=smoothstep(0.,.8,q.y)*(1.-smoothstep(5.,7.,q.y))*(1.+tw*(.5+.5*sin(t*9.+aux.y*7.)));vec4 mv=modelViewMatrix*vec4(q,1.);gl_PointSize=aux.z*px*' + size + '/-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform vec3 col;uniform float b;varying float f;void main(){' + shape + 'gl_FragColor=vec4(col*' + (add ? '(1.+b)' : '1.') + ',a*f*b);}'
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return m;
  }
  const PF = PRESETS[renderPrefs.preset].particles;
  /* dust kicked up around the feet on hard kicks (D2): one low puff at a time, only when the music hits hard */
  const puffU = { pt: { value: 9 }, k: { value: 0 }, c: { value: new THREE.Vector3() }, px: pxU, col: { value: L(0x9a8f84) } };
  {
    const n = 44, g = new THREE.BufferGeometry(), d = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { d[i * 3] = Math.random() * 6.283; d[i * 3 + 1] = 0.35 + Math.random() * 0.9; d[i * 3 + 2] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('d', new THREE.BufferAttribute(d, 3));
    const m = new THREE.ShaderMaterial({ uniforms: puffU, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 d;uniform float pt;uniform float k;uniform vec3 c;uniform float px;varying float f;void main(){float e=1.-exp(-pt*3.2);'
        + 'vec3 q=vec3(c.x+cos(d.x)*d.y*e*1.1,.04+d.z*e*.38-pt*pt*.05,c.z+sin(d.x)*d.y*e*.8);f=k*(1.-smoothstep(.15,1.5,pt))*(.4+.6*d.z);'
        + 'vec4 mv=modelViewMatrix*vec4(q,1.);gl_PointSize=(70.+170.*e)*(.6+d.z)*px/-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform vec3 col;varying float f;void main(){float r=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,r)*.2;gl_FragColor=vec4(col,a*f);}' });
    const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p);
  }
  // each world's air: embers and ash for the phoenix; rain, fireflies, sparks or petals for the others
  const MOVES = {
    rise: 'q.y=mod(q.y+t*aux.x,7.);q.x+=sin(t*.7+aux.y+q.y)*.35;q.z+=cos(t*.5+aux.y)*.2;',
    rain: 'q.y=7.-mod(7.-q.y+t*aux.x*9.,7.);q.x+=q.y*.06;',
    drift: 'q.y=7.-mod(7.-q.y+t*aux.x*.3,7.);q.x+=sin(t*.45+aux.y)*1.1;q.z+=cos(t*.3+aux.y)*.5;',
    firefly: 'q.y=.3+mod(q.y,2.6);q.x+=sin(t*.23+aux.y)*.9;q.z+=cos(t*.19+aux.y*1.3)*.7;q.y+=sin(t*.5+aux.y)*.2;',
    fall: 'q.y=7.-mod(7.-q.y+t*aux.x*.25,7.);q.x+=sin(t*.3+aux.y)*.8;'
  };
  const SHAPES = { rain: 'vec2 c=gl_PointCoord-.5;float a=smoothstep(.06,.0,abs(c.x))*(1.-abs(c.y)*2.)*.7;', dot: 'float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);', firefly: 'float d=length(gl_PointCoord-.5);float a=exp(-d*d*40.)*1.6;' };
  const dust = pal?.dust;
  const embers = dust
    ? pointsLayer(Math.round((dust.kind === 'rain' ? 1400 : 500) * PF), dust.col, dust.add, (dust.size * (dust.kind === 'rain' ? 2.2 : 1.6)).toFixed(1), MOVES[dust.kind], dust.kind === 'rain' ? SHAPES.rain : dust.kind === 'firefly' ? SHAPES.firefly : SHAPES.dot)
    : pointsLayer(Math.round(900 * PF), 0xff7a33, true, '22.', MOVES.rise);
  const ash = pointsLayer(Math.round((dust ? 160 : 500) * PF), dust ? pal!.fog.clone().multiplyScalar(3) : L(0x8a8078), false, '16.', MOVES.fall);
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { o: { value: 0 }, col: { value: pal ? pal.key.clone() : L(0xffb27a) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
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
    return { r, m, t: -1, k: 0 }; // k: a strength of its own (the Day One rings), else the day's progress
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
  if (envW) {
    // a rebuilt world waits for its set and backdrop; the backdrop replaces the generic sky dome.
    // (Lighting the set with the backdrop through PMREM blew the scene out on test; the lights do it instead.)
    if (envW.assets) envW.assets.then(() => { if (disposed) return; if (envW.sky) skyMesh.visible = false; done(); }); else done();
  } else loader.load(base + 'ash-field.json', (g) => {
    if (disposed) return;
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = true; m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat?.name === 'Ember') { mat.emissive = L(0xff5a1f); emberMats.push(mat); }
      if (mat?.name === 'Coals') { mat.emissive = L(0xff4a14); coalMats.push(mat); m.castShadow = false; }
    });
    scene.add(g.scene); done();
  });
  // your character (built from your look), or an original model: the phoenix preset, or no look yet
  let me: Me | null = null, heroIsMe = false;
  const wantsMe = (l: Look | null | undefined) => !!l && l.preset !== 'phoenix';
  async function loadHero(look: Look | null | undefined): Promise<Character> {
    if (wantsMe(look)) { me = await makeMe(look!); heroIsMe = true; return characterFrom(opts.character, me.fig.root, me.fig.hipsRest); }
    me = null; heroIsMe = false; return loadCharacter(look?.preset === 'phoenix' ? 'phoenix' : opts.character);
  }
  function place(c: Character) {
    hero = c; hero.root.scale.setScalar(1.3); hero.root.rotation.y = 0; hero.root.updateMatrixWorld(true);
    // where the body actually stands (models sit a little off their origin): the cinematic aims here
    const spine = hero.root.getObjectByName('spine01') ?? hero.root.getObjectByName('spine02'); if (spine) { spine.getWorldPosition(heroC); heroC.y = 0; }
    hero.root.rotation.y = -0.32; scene.add(hero.root);
  }
  loadHero(opts.look).then((c) => {
    if (disposed) { c.dispose(); return; }
    // the motion-captured clips its celebrations use, fetched while the day is still being lived
    for (const sc of CELEBRATIONS[opts.character] ?? []) for (const a of sc.acts ?? []) if (a.r.clip) loadClip(a.r.clip.id);
    place(c); done();
  });
  /* the creator: the camera on what you're editing, the character turning slowly; a studio light on request */
  let editOn = 0, editK = 0, editFocus: 'body' | 'face' = 'body', editSpin = 0, studioK = 0, studioOn = 0;
  const studio = new THREE.DirectionalLight(0xfff4ea, 0); scene.add(studio); scene.add(studio.target);
  const _ep = new THREE.Vector3(), _el = new THREE.Vector3(), _hd = new THREE.Vector3();

  /* ---------- state ---------- */
  const T = { key: 0, fill: 0, rim: 0, atmo: 0, grade: 0, wings: 0, head: 0, flare: 0, push: 0, dolly: 0, react: 0, most: 0, slow: 0 } as Record<K, number>;
  /* awareness: a glance toward the cursor (laptop) or a touch / tilt (phone); it drifts back when you stop */
  let lookX = 0, lookY = 0, gazeX = 0, gazeY = 0, lastMove = -10;
  /* reactions playing now (newest last); a new one fades the others out over a quarter second */
  const reacts: { v: number; t: number; k: number; dur: number; fade: number }[] = [];
  const picker = new ReactionPicker(REACTIONS[opts.character]);
  function startReaction(progress: number) {
    for (const r of reacts) r.fade = r.fade || 1;
    const { v, k } = picker.next(progress);
    ((window as unknown as { __world?: { picks: string[] } }).__world?.picks)?.push(`${REACTIONS[opts.character][v].name} @${k.toFixed(2)}`);
    reacts.push({ v, t: 0, k, dur: REACTIONS[opts.character][v].dur, fade: 0 });
  }
  const idleHand = new Handheld(1), idleOff = new THREE.Vector3();
  const _hp = new THREE.Vector3();
  const onMove = (e: PointerEvent) => { gazeX = e.clientX / innerWidth; gazeY = e.clientY / innerHeight; lastMove = time; };
  const onTilt = (e: DeviceOrientationEvent) => { if (e.gamma == null) return; gazeX = 0.5 + Math.max(-1, Math.min(1, e.gamma / 35)) * 0.3; gazeY = 0.45; lastMove = time; };
  addEventListener('pointermove', onMove); addEventListener('pointerdown', onMove); addEventListener('deviceorientation', onTilt);
  const V = { ...T };
  const KEYS = Object.keys(T) as K[];
  let paused = false, snapWant: ((b: Blob | null) => void) | null = null;
  let phase: Phase = 'dark', time = 0, emberClock = 0, ashClock = 0, last = performance.now(), raf = 0, frameX = 0;
  let bass = 0, mid = 0, high = 0, lvl = 0, lift = 0, breathe = 0, gust = 0, puffT = 9;
  /* the music's mood, eased so it changes gracefully (a song shifting, or the next song starting) */
  const MOODS: Mood[] = ['aggressive', 'calm', 'warm', 'dark', 'euphoric'];
  const mood: Record<Mood, number> = { aggressive: 0, calm: 0.2, warm: 0, dark: 0, euphoric: 0 };
  let snareP = 0, hatP = 0, dropP = 0, shakeA = 0; const shakeV = new THREE.Vector3();
  const cDead = pal ? { top: pal.skyTop, hor: pal.skyHor, fog: pal.fog } : { top: L(0x0b0a0a), hor: L(0x1a1716), fog: L(0x151110) };
  const cLive = pal ? { top: pal.skyTopLive, hor: pal.skyHorLive, fog: pal.fogLive } : { top: L(0x140807), hor: L(0x6a2410), fog: L(0x2a120c) };
  /* the real time of day, mixed gently over the world's own: checked once a minute, eased in */
  let tod = timeOfDay(new Date().getHours() + new Date().getMinutes() / 60), todAt = 0;
  const todTint = tod.tint.clone(); let todLight = tod.light;
  const warmTint = L(0x8a4020), coolTint = L(0x101c34), goldTint = L(0xc8902a), dawnTint = L(0x8a5a70);
  let gradeK = 0, gradeT = 0, gradeTint = goldTint; // a won day's own grade: gold (every target hit) or dawn (the first win after a Day One)
  const camA = new THREE.Vector3(), camB = new THREE.Vector3(), lookA = new THREE.Vector3(), tmpC = new THREE.Color();
  // envelope follower: quick to rise, slow to fall, so light breathes instead of flickering
  const env = (cur: number, target: number, dt: number, up: number, down: number) => cur + (target - cur) * Math.min(1, dt / (target > cur ? up : down));
  /* the all-done cinematic: it takes the camera, the pose and the light, then hands them back */
  let cine: { tl: Timeline; t: number; w: number; skip: number; climaxed: boolean; onEnd?: () => void } | null = null;
  let burst = 0, ring2 = -1, cineLit = 0, cineRoll = 0;
  /* deep work: the world calms and dims, the music moves it less */
  let focusT = 0, focusK = 0;
  /* Day One: the world drops to dark, then one light comes back on and the rest follows */
  let dropT = -1, dropK = 0;
  let handT = 0, handNext = 1.4, handInit = false, handRoll = 0;
  const handOff = new THREE.Vector3(), handGoal = new THREE.Vector3(), handPos = new THREE.Vector3(), handLook = new THREE.Vector3();
  const cv: View = [0, 0, 0, 0, 0], cPos = new THREE.Vector3(), cLook = new THREE.Vector3(), heroC = new THREE.Vector3();
  /* a celebration's own action (bone moves on the body), its hood and where it stands */
  let actsLive: { r: Reaction; t: number }[] = [], actsNext: { at: number; r: Reaction }[] = [], hooded = false;
  const heroHome = new THREE.Vector3(), heroAt = new THREE.Vector3();
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  function frame(now: number) {
    if (!opts.manual && !pipe.shouldRender(now)) { raf = requestAnimationFrame(frame); return; }
    // real time drives the cinematic's timeline (so it stays on the beat); the scene runs at the speed ramp's pace
    const rdt = Math.min(0.1, (now - last) / 1000); last = now;
    // a tap ends the slow motion too: the scene comes back to full speed as the camera goes home
    const speed = cine && !reduce ? lerp(speedAt(cine.tl, cine.t), 1, cine.skip >= 0 ? Math.min(1, cine.skip) : 0) : 1, dt = rdt * speed; time += dt;
    for (const k of KEYS) V[k] += (T[k] - V[k]) * Math.min(1, dt * (reduce ? 20 : RATE[k]));
    let cw = 0;
    if (cine) {
      const c = cine, tl = c.tl; c.t += rdt;
      if (c.skip >= 0) { c.skip += rdt / 0.6; c.w = Math.max(0, 1 - attack(Math.min(1, c.skip))); }
      else if (tl.script.freeze) { const e = endOf(tl); c.w = c.t < e ? 1 : Math.max(0, 1 - attack(Math.min(1, (c.t - e) / 1.1))); } // the slow-motion tail, then home
      else c.w = c.t < tl.length - 1.1 ? Math.min(1, c.t / 0.05) : Math.max(0, 1 - attack(Math.min(1, (c.t - (tl.length - 1.1)) / 1.1)));
      const pre = c.t < tl.climax, k = Math.min(1, c.t / tl.climax);
      cineLit = attack(clamp((c.t - tl.climax + 0.12) / 0.55, 0, 1));
      if (!c.climaxed && c.t >= tl.climax - 0.04) {
        c.climaxed = true; if (!reduce) { ringT = 0; burst = 1; if (tl.script.big) ring2 = 0; if (!tl.script.acts) startReaction(1); }
      }
      cw = c.w;
      // lead-in: gathered and low, lit from behind; at the climax: open, head up, fully lit
      V.flare = lerp(V.flare, cineLit, cw); V.wings = lerp(V.wings, cineLit, cw); V.push = lerp(V.push, 1, cw);
      V.head = lerp(V.head, pre ? 0.22 + 0.3 * k : 1, cw); V.slow = lerp(V.slow, pre ? 0.75 * (1 - k * k) : 0, cw); V.most = lerp(V.most, 0, cw);
      cineRoll = (tl.script.roll ?? 0) * cineLit;
      if (!reduce) {
        while (actsNext.length && c.t >= tl.climax + actsNext[0].at) actsLive.push({ r: actsNext.shift()!.r, t: 0 });
        if (tl.script.hood != null && !hooded && c.t >= tl.climax + tl.script.hood) { hooded = true; hero?.hood(true); }
      }
      envW?.celebrate?.(tl.script.wipe != null && !reduce ? c.t - (tl.climax + tl.script.wipe) : null, cw);
      if (c.w <= 0 && (c.skip >= 1 || c.t >= endOf(tl))) { cine = null; actsLive = []; actsNext = []; if (hooded) { hooded = false; hero?.hood(false); } envW?.celebrate?.(null, 0); c.onEnd?.(); }
    }
    const hush = cw ? lerp(1, cineLit ? lerp(1 - (cine?.tl.script.hush ?? 0) * 0.6, 1.12, cineLit) : 1 - (cine?.tl.script.hush ?? 0) * (1 - 0.4 * Math.min(1, (cine?.t ?? 0) / (cine?.tl.climax ?? 1))), cw) : 1;
    burst = Math.max(0, burst - dt / 1.8);
    // music, scaled by how much of the day is done
    focusK += (focusT - focusK) * Math.min(1, dt * 0.5);
    if (dropT >= 0) { dropT += rdt; dropK = dropT < 0.35 ? attack(dropT / 0.35) * 0.88 : Math.max(0, 0.88 * (1 - release(Math.min(1, (dropT - 0.35) / 2.2))));
      // getting back up: two thin rings from the feet as the light returns (the win's shockwave read like a game effect here)
      if (!reduce && dropT - rdt <= 0.55 && dropT > 0.55) { const rp = ripples[ripI++ % ripples.length]; rp.t = 0; rp.k = 0.9; }
      if (!reduce && dropT - rdt <= 1.05 && dropT > 1.05) { const rp = ripples[ripI++ % ripples.length]; rp.t = 0; rp.k = 0.6; }
      if (dropT > 2.6) { dropT = -1; dropK = 0; } }
    const a = phase === 'day' ? music() : SILENT, r = V.react * (1 - 0.7 * focusK);
    bass = env(bass, a.bass, dt, reduce ? 0.4 : 0.07, reduce ? 0.9 : 0.32);
    mid = env(mid, a.mid, dt, 0.15, 0.6); high = env(high, a.high, dt, 0.05, 0.25); lvl = env(lvl, a.level, dt, 0.5, 1.6);
    if (a.beat > 0 && !reduce && r > 0.15) {
      lift = Math.min(1, lift + a.beat * 0.8);
      // a ripple only on the first beat of a bar or a drop: on every beat it read like a rhythm game
      if (a.downbeat || a.drop) { const rp = ripples[ripI++ % ripples.length]; if (rp.t < 0 || rp.t > 0.5) { rp.t = 0; rp.k = 0; } }
    }
    lift = Math.max(0, lift - dt * 2.4);
    const B = bass * r, M = mid * r, H = high * r;
    // the gust (D1): a wind that follows the bass and jumps on the kick; hair, cloth, the air and the bamboo all feel it
    // the mood sets how hard it blows: aggressive pushes hard, euphoric lifts, calm and warm barely stir the air
    const gm = clamp(0.7 + 0.6 * mood.aggressive + 0.3 * mood.euphoric - 0.45 * mood.calm - 0.25 * mood.warm, 0.25, 1.4);
    if (reduce) gust = 0; else { gust += (clamp((B * 0.85 + lift * 0.25) * gm, 0, 1) - gust) * Math.min(1, dt * 2.2); if (a.kick) gust = Math.min(1, gust + a.kick * 0.22 * r * gm); }
    wdU.value = gust * 0.7;
    // only on the first beat of a bar or a drop, so it marks the big moments instead of becoming a tic
    puffT += dt; if (!reduce && (a.downbeat || a.drop) && puffT > 1.2 && a.bass * r > 0.45 && renderPrefs.preset !== 'battery') { puffT = 0; puffU.k.value = Math.min(1, Math.max(a.kick ?? 0, a.drop ?? 0) * a.bass * r * 1.3 + 0.2); puffU.c.value.copy(heroC); }
    puffU.pt.value = puffT;
    for (const m of MOODS) mood[m] += ((a.mood === m ? 1 : a.mood ? 0 : m === 'calm' ? 0.2 : 0) - mood[m]) * Math.min(1, dt * 0.35);
    const mA = mood.aggressive * r, mC = mood.calm * r, mW = mood.warm * r, mD = mood.dark * r, mE = mood.euphoric * r;
    // snares are sharp accents on the rim light, hats a fine shimmer, a drop lifts the whole scene (eased, never a flash)
    snareP = Math.max(snareP - dt / 0.22, (a.snare ?? 0) * r, 0); hatP = Math.max(hatP - dt / 0.12, (a.hat ?? 0) * r, 0);
    if (a.drop && !reduce) dropP = 1; dropP = Math.max(0, dropP - dt / 3);
    const dropLift = Math.sin(Math.min(1, (1 - dropP) * 3) * Math.PI / 2) * dropP * r;
    // camera shake: only on hits, only when the music is intense, capped, and off with reduced motion
    if (!reduce && renderPrefs.shake > 0) { const hit = Math.max(a.kick ?? 0, a.snare ?? 0); if (hit) shakeA = Math.max(shakeA, hit * (mA + 0.45 * mE) * renderPrefs.shake); }
    shakeA = Math.max(0, shakeA - dt / 0.28);
    breathe = reduce ? 0 : env(breathe, lvl * r, dt, 1.2, 2.4);

    // light: total brightness moves at most ~12% with the music, eased in and out (no flashes)
    key.position.set(-4.6 - (1 - V.key) * 9, 6, 4.4 + (1 - V.key) * 2);
    // from high or far, a glossy floor mirrors the key into a hot spot: the key eases down as the camera pulls away
    const camD = Math.hypot(cam.position.x - heroC.x, cam.position.z - heroC.z);
    const high2 = cw ? 1 - Math.max(0.4 * clamp((cam.position.y - 2.4) / 3, 0, 1), 0.5 * clamp((camD - 6.5) / 5, 0, 1)) * cw : 1;
    key.intensity = (1 - dropK) * (1 - 0.4 * focusK) * high2 * hush * 5.2 * Math.pow(V.key, 1.2) * (1 + V.flare * 0.4) * (1 + 0.12 * B) * (1 + 0.14 * mA + 0.1 * mE - 0.1 * mC - 0.12 * mD + 0.12 * dropLift);
    fill.intensity = (1 - dropK) * 0.55 * V.fill * (1 + 0.1 * M); rim.intensity = (1 - dropK * 0.7) * 6 * Math.pow(Math.max(V.rim, cw), 2) * (1 + V.flare * 0.6 + cw * (1 - cineLit) * 0.5) * (1 + 0.16 * B + 0.22 * snareP + 0.1 * mA);
    if (time - todAt > 60) { todAt = time; tod = timeOfDay(new Date().getHours() + new Date().getMinutes() / 60); }
    todTint.lerp(tod.tint, Math.min(1, dt * 0.2)); todLight += (tod.light - todLight) * Math.min(1, dt * 0.2);
    const tw = 0.28; // how much the real hour colours each world
    tmpC.copy(cDead.top).lerp(cLive.top, Math.max(V.grade, V.flare)).lerp(todTint.clone().multiplyScalar(tmpC.getHSL({ h: 0, s: 0, l: 0 }).l * 1.4 + 0.02), tw * 0.5).multiplyScalar(todLight); skyU.top.value.copy(tmpC);
    tmpC.copy(cDead.hor).lerp(cLive.hor, clamp(Math.max(V.grade * 0.8, V.flare) + M * 0.12, 0, 1)); tmpC.lerp(todTint.clone().multiplyScalar(tmpC.getHSL({ h: 0, s: 0, l: 0 }).l * 1.6 + 0.03), tw).multiplyScalar(todLight); skyU.hor.value.copy(tmpC);
    skyU.hor.value.lerp(warmTint, 0.22 * mW).lerp(coolTint, 0.22 * mD).multiplyScalar(1 + 0.15 * mE + 0.15 * dropLift);
    gradeK += (gradeT - gradeK) * Math.min(1, dt * 0.8); if (gradeK > 0.002) { skyU.hor.value.lerp(gradeTint, 0.35 * gradeK); key.color.lerp(gradeTint.clone().lerp(L(0xffffff), 0.55), 0.3 * gradeK * dt * 4); }
    tmpC.copy(cDead.fog).lerp(cLive.fog, Math.max(V.grade * 0.7, V.flare * 0.8)).multiplyScalar(todLight); (scene.fog as THREE.FogExp2).color.copy(tmpC);
    (scene.fog as THREE.FogExp2).density = (pal?.fogDensity ?? 0.034) * (1 + 0.35 * mD + 0.2 * mC - 0.15 * mE);
    hemi.intensity = ((pal?.hemi ?? 0.14) + V.grade * 0.12) * todLight;
    envW?.update(time, { B, M, H, beat: a.beat * r, day: V.key, kick: reduce ? 0 : (a.kick ?? 0) * r, snare: reduce ? 0 : (a.snare ?? 0) * r, down: reduce ? 0 : (a.downbeat ?? 0) * r, gust });
    // embers ride the kick upward; ash shimmers with the high end
    emberClock += dt * (1 - 0.6 * focusK) * (0.35 + V.key * 0.5 + V.flare * 1.2 + lift * 1.1 * r + burst * 2.4) * (1 + 0.8 * mA + 0.5 * mE + 0.6 * dropLift - 0.45 * mC - 0.4 * mD + 0.2 * mW); ashClock += dt * (1 + lift * 0.3 * r);
    embers.uniforms.t.value = emberClock; embers.uniforms.b.value = 0.12 + V.key * 0.5 + V.flare * 1.1 + B * 0.55 + burst * 0.9; embers.uniforms.tw.value = H * 0.8 + hatP * 0.6;
    ash.uniforms.t.value = ashClock; ash.uniforms.b.value = 0.18 + V.atmo * 0.5; ash.uniforms.tw.value = H * 0.5 + hatP * 0.4;
    shaftMat.uniforms.o.value = cw * cineLit * (cine?.tl.script.big ? 0.22 : 0.1) + 0.05 * V.key + 0.16 * V.atmo + 0.14 * V.flare + 0.08 * M + 0.08 * mE + 0.08 * dropLift;
    emberMats.forEach((m) => (m.emissiveIntensity = 0.6 + V.key * 0.6 + V.flare * 4 + B * 1.4));
    coalMats.forEach((m) => (m.emissiveIntensity = 0.35 + V.key * 0.5 + V.flare * 2.2 + Math.sin(time * 2.3) * 0.08 + B * 0.9));
    bloom.strength = (0.55 + cw * 0.18 * cineLit * (1 - burst * 0.3) + V.flare * 0.6 + breathe * 0.12 + 0.12 * mE + 0.08 * mW + 0.1 * dropLift) * (0.6 + 0.4 * high2) * (1 - 0.3 * focusK); bloom.radius = 0.55 + 0.25 * mC + 0.15 * mW; heat.uniforms.time.value = time; heat.uniforms.amt.value = reduce ? 0 : 0.3 + V.key * 0.4 + V.flare * 0.6;
    if (ring2 >= 0) { ring2 += dt; if (ring2 > 0.55) { ring2 = -1; const rp = ripples[ripI++ % ripples.length]; rp.t = 0; rp.k = 0; } }
    if (ringT >= 0) { ringT += dt / 2.2; const s = 0.5 + ringT * 15; ring.scale.set(s, s, s); ringMat.opacity = Math.max(0, 0.9 * (1 - ringT)); if (ringT >= 1) ringT = -1; }
    for (const rp of ripples) {
      if (rp.t < 0) continue; rp.t += dt / 2.2; const e = 1 - Math.pow(1 - rp.t, 2); rp.r.scale.setScalar(0.9 + e * 3.6);
      rp.m.opacity = 0.16 * Math.max(r, rp.k) * (1 - rp.t) * Math.min(1, rp.t * 6); if (rp.t >= 1) { rp.t = -1; rp.m.opacity = 0; }
    }
    // marks glow with the bass and sparkle with the highs
    glowMat.uniforms.t.value = time; glowMat.uniforms.high.value = H; pxU.value = pipe.pixelRatio;
    stoneMat.emissiveIntensity = 0.6 + B * 0.8; poolMat.uniforms.o.value = 0.28 + B * 0.18;
    if (hero) {
      const dark = 1 - Math.max(V.head, V.flare);
      // where the character's head is on screen, so the glance points at the cursor, not at the panel
      const active = !reduce && time - lastMove < 4 && phase === 'day';
      if (active) { _hp.set(0, 2.3, 0).project(cam); const hx = (_hp.x + 1) / 2, hy = (1 - _hp.y) / 2;
        lookX += (clamp((gazeX - hx) * 0.55, -0.28, 0.28) - lookX) * Math.min(1, dt * 2.2); lookY += (clamp((hy - gazeY) * 0.35, -0.12, 0.14) - lookY) * Math.min(1, dt * 2.2);
      } else { lookX += (0 - lookX) * Math.min(1, dt * 0.8); lookY += (0 - lookY) * Math.min(1, dt * 0.8); }
      for (const a of actsLive) a.t = Math.min(0.999, a.t + dt / a.r.dur);
      for (let i = reacts.length - 1; i >= 0; i--) { const r = reacts[i]; r.t += dt / r.dur; if (r.fade) r.fade = Math.max(0, r.fade - dt / 0.25); if (r.t >= 1 || (r.fade === 0 && i < reacts.length - 1 && r.t > 0)) reacts.splice(i, 1); }
      // a celebration can end with the character looking into the lens
      const gz = cine && cine.tl.script.gaze != null ? clamp((cine.t - cine.tl.climax - cine.tl.script.gaze) / 0.9, 0, 1) * cw : 0;
      if (gz > 0) { _hp.copy(cam.position).sub(heroC); const az = Math.atan2(_hp.x, _hp.z), el = Math.atan2(_hp.y - 2.2, Math.hypot(_hp.x, _hp.z));
        lookX += (clamp(az * 0.6, -0.28, 0.28) * gz - lookX) * Math.min(1, dt * 3); lookY += (clamp(el * 0.5, -0.14, 0.14) * gz - lookY) * Math.min(1, dt * 3); }
      const lk = gz > 0 ? 1 : 1 - V.flare;
      const own = !!(cine && cine.tl.script.acts && !reduce);
      hero.pose({ time, dark, rise: 0, open: own ? V.flare * (1 - cw) : V.flare, headUp: V.head, wings: V.wings, reduce, look: lookX * lk, lookY: lookY * lk,
        most: V.most, slow: V.slow, reacts: [...reacts.map((r) => ({ v: r.v, t: r.t, k: r.k * (r.fade ? r.fade : 1) })), ...actsLive.map((a) => ({ v: -1, t: a.t, k: cw, r: a.r }))], wind: 0.35 + V.atmo * 0.3 + gust * 0.55, bass: B, detail: pipe.pixelRatio >= 1 ? 1 : 0.4 });
      hero.glow(V.key * 0.4 + V.flare * 3 + B * 1.1);
      const pl = cine?.tl.script.place;
      hero.root.rotation.y = lerp(-0.32 + 0.32 * V.push, pl ? pl[2] : 0, cw);
      if (editK > 0) {
        // the creator: facing you, turning slowly either way, plus however far you've turned it
        hero.pose({ time, dark: 0, rise: 0, open: 0, headUp: 1, wings: 0, reduce, look: 0, lookY: 0, most: 0, slow: 0, reacts: [], wind: 0.3, bass: 0, detail: 1 });
        hero.root.rotation.y = lerp(hero.root.rotation.y, editSpin + (reduce ? 0 : Math.sin(time * 0.35) * 0.32), attack(editK));
      }
      if (me && me.step(rdt) && editK > 0) hero.root.updateMatrixWorld(true);
      if (pl) { heroAt.set(pl[0], 0, pl[1]); hero.root.position.lerpVectors(heroHome, heroAt, cw > 0.5 ? 1 : 0); } else hero.root.position.copy(heroHome);
    }
    const dly = 1 - V.dolly;
    // home framing: on a laptop the character stands left of the panel; on an upright phone, centred and close, in
    // the band between the day's header and the panel below
    if (portrait) { camA.set(0.6, 1.85, 6.2); camB.set(0.3, 1.62, 4.0); } else { camA.set(2.6, 1.95, 7.6); camB.set(1.0, 2.0, 4.8); }
    camA.lerp(camB, clamp(V.push + breathe * 0.025, 0, 1));
    camA.z += dly * 9; camA.y += dly * 1.6;
    // held by a person, even when nothing is happening (steady with reduced motion or the slider at 0)
    camA.add(idleHand.step(dt, time, reduce ? 0 : 0.12 * renderPrefs.hand, idleOff, 0.55));
    const fx = portrait ? 0 : frameX;
    camA.x += fx; lookA.set(fx, portrait ? 1.05 + V.push * 0.2 : 1.55 + V.push * 0.45, 0);
    let fov = baseFov;
    if (cine && cw > 0) {
      viewAt(cine.tl, cine.t, cv);
      // the slow-motion tail: the camera keeps drifting, a slow orbit and a creep in, so the shot stays alive
      const tail = cine.t - cine.tl.length; if (tail > 0) { cv[0] += tail * 1.6; cv[2] *= 1 - Math.min(0.1, tail * 0.016); }
      // a phone held upright gets the same shots, not wider ones: the character stays as large as on the laptop
      const az = cv[0] * Math.PI / 180, d = cv[2], hand = reduce ? 0 : (cine.tl.script.hand ?? 0) * renderPrefs.hand * 2;
      const pl = cine.tl.script.place, cx = pl ? pl[0] : heroC.x, cz = pl ? pl[1] : heroC.z, ry = pl ? pl[2] : 0;
      // views stay in world terms: azimuth 0 is the home camera's side (behind a character placed facing the city)
      const az2 = az + ry * 0;
      cPos.set(cx + Math.sin(az2) * d, cv[1], cz + Math.cos(az2) * d);
      cLook.set(cx, cv[3], cz);
      if (hand) {
        // a person holding the camera: slow drift, breathing sway, a small correction now and then, and a hand
        // that follows the action a touch late
        handT += dt; if (handT > handNext) { handT = 0; handNext = 1.1 + ((Math.sin(time * 12.9898) + 1) / 2) * 1.6; handGoal.set(Math.sin(time * 7.1), Math.sin(time * 5.3) * 0.6, 0).multiplyScalar(hand * 0.7); }
        handOff.lerp(handGoal, Math.min(1, dt * 7)); handGoal.multiplyScalar(Math.max(0, 1 - dt * 1.2));
        shakeV.set(0.6 * Math.sin(time * 0.43 + 1.3) + 0.3 * Math.sin(time * 1.1 + 0.2) + 0.06 * Math.sin(time * 3.7),
          0.45 * Math.sin(time * 1.57) + 0.2 * Math.sin(time * 0.31 + 2) + 0.05 * Math.sin(time * 4.1 + 1),
          0.35 * Math.sin(time * 0.37 + 2)).multiplyScalar(hand).add(handOff);
        cPos.add(shakeV);
        if (!handInit) { handPos.copy(cPos); handLook.copy(cLook); handInit = true; }
        handPos.lerp(cPos, Math.min(1, rdt * 9)); handLook.lerp(cLook, Math.min(1, rdt * 5)); cPos.copy(handPos); cLook.copy(handLook);
        handRoll = (Math.sin(time * 0.61) * 0.5 + Math.sin(time * 1.9 + 1) * 0.15) * hand * 12;
      } else { handInit = false; handRoll = 0; }
      const e = attack(cw); camA.lerp(cPos, e); lookA.lerp(cLook, e); fov = lerp(baseFov, Math.min(64, cv[4] * (portrait ? 1.18 : 1)), e);
    }
    editK += ((editOn) - editK) * Math.min(1, rdt * 4); if (Math.abs(editK - editOn) < 1e-3) editK = editOn;
    studioK += (studioOn - studioK) * Math.min(1, rdt * 4);
    if (editK > 0 && hero) {
      // body: the whole figure; face: the head close, a touch from above. The panel sits right on a laptop and
      // below on a phone, so the character is framed left, or high.
      const sc = hero.root.scale.x, head = hero.root.getObjectByName('head');
      if (head) head.getWorldPosition(_hd); else _hd.set(heroHome.x, 2.1, heroHome.z);
      const hx = hero.root.position.x, hz = hero.root.position.z;
      if (editFocus === 'face') {
        _el.set(_hd.x, _hd.y + 0.1 * sc, _hd.z); const d = (portrait ? 0.95 : 0.78) * sc;
        _ep.set(_el.x, _el.y + 0.02, _el.z + d);
        // on a phone the panel covers the lower half: the face sits in the upper half
        if (portrait) { _el.y -= 0.2 * sc; _ep.y -= 0.2 * sc; } else { _el.x += 0.1 * sc; _ep.x += 0.1 * sc; }
      } else {
        // the whole figure with a little room: on a phone it sits in the top half, above the panel
        const top = _hd.y + 0.22 * sc, d = top * (portrait ? 2.6 : 2.25);
        _el.set(hx, top * 0.5, hz); _ep.set(hx, top * 0.55, hz + d);
        if (portrait) { _el.y -= top * 0.42; _ep.y -= top * 0.3; } else { _el.x += top * 0.3; _ep.x += top * 0.3; }
      }
      const e = attack(editK); camA.lerp(_ep, e); lookA.lerp(_el, e); fov = lerp(fov, portrait ? 44 : 30, e);
    }
    studio.intensity = studioK * 1.6; if (studioK > 0.001) { studio.position.copy(cam.position).add(_hd.set(0.6, 1.2, 0)); studio.target.position.copy(lookA); }
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (shakeA > 0.001) { shakeV.set(Math.sin(time * 71) * 0.018, Math.sin(time * 53 + 1) * 0.012, 0).multiplyScalar(shakeA); camA.add(shakeV); }
    cam.position.copy(camA); cam.lookAt(lookA);
    const rollDeg = (cineRoll + handRoll) * cw + idleHand.roll * (1 - cw);
    if (rollDeg) cam.rotateZ(rollDeg * Math.PI / 180);
    pipe.render(now, lookA);
    if (snapWant) { const f = snapWant; snapWant = null; canvas.toBlob((b) => f(b), 'image/jpeg', 0.92); } // read in the same task as the render
    if (!opts.manual) raf = requestAnimationFrame(frame);
  }
  if (!opts.manual) raf = requestAnimationFrame(frame);
  if (perfMode || location.search.includes('debug') || location.search.includes('cinetest')) (window as unknown as Record<string, unknown>).__world = { R, scene, pipe, glowGeo, stones, cam, heroC, reacts, env: envW, picks: [] as string[] };

  return {
    onReady(cb: () => void) { onReady = cb; if (ready) cb(); },
    /** shift the character to the left third when UI sits on the right */
    frame(x: number) { frameX = x; },
    /** Show a look (from the creator, live). Switching to or from the phoenix's original model reloads it. */
    async setLook(look: Look | null) {
      const orig = (l: Look | null) => (l?.preset === 'phoenix' ? 'phoenix' : opts.character);
      if (wantsMe(look) === heroIsMe && (heroIsMe || orig(look) === hero?.id)) { if (look) me?.apply(look); return; }
      const c = await loadHero(look); if (disposed) { c.dispose(); return; }
      if (hero) { scene.remove(hero.root); hero.dispose(); }
      place(c);
    },
    /** The creator's camera: on what's being edited ('body' or 'face'); spin turns the character (radians). */
    creator(on: boolean, focus: 'body' | 'face' = 'body', spin = 0) { editOn = on ? 1 : 0; editFocus = focus; editSpin = spin; },
    /** A plain studio light over the world's own, one tap away in the creator. */
    studio(on: boolean) { studioOn = on ? 1 : 0; },
    setPhase(p: Phase) { phase = p; T.dolly = p === 'dark' ? 0 : 1; if (p === 'dark') (['key', 'fill', 'rim', 'atmo', 'grade', 'wings', 'head', 'flare', 'push', 'react', 'most', 'slow'] as K[]).forEach((k) => (T[k] = 0)); },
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
      // most done: a confident stance; late and low: grounded and dignified
      const frac = all ? (d.musts + d.extras) / all : 0, hour = new Date().getHours() + new Date().getMinutes() / 60;
      T.most = d.won ? 0 : clamp((frac - 0.55) / 0.3, 0, 1);
      T.slow = !d.won && hour >= 18 && frac < 0.34 && d.mustsTotal > 0 ? 1 : 0;
      T.wings = d.won ? 1 : 0; T.flare = d.won ? 1 : 0; T.push = d.won ? 1 : 0; T.grade = d.won ? 1 : Math.max(T.atmo * 0.6, (d.fuel ?? 0) * 0.5);
      if (d.won) { T.head = 1; if (!was) ringT = 0; }
    },
    setMarks(list: Mark[]) { marks = list; placeMarks(); },
    /** A task was just completed: the character reacts in its own way. */
    /** A task was just completed; `progress` is how much of the day is done now (0..1): reactions build with it. */
    react(progress = 0.5) { if (phase === 'day' && !reduce) startReaction(progress); },
    /**
     * Play the all-done cinematic. `landing`: seconds until the downbeat the climax should hit, and the beat
     * length, from the song (null without music). Calls onEnd once the camera is back.
     */
    cinematic(script: Script, landing: number | null, period: number | null, onEnd?: () => void) {
      if (phase !== 'day') { onEnd?.(); return; }
      cine = { tl: layout(script, landing, period), t: 0, w: 0, skip: -1, climaxed: false, onEnd }; ringT = -1; handInit = false;
      actsLive = []; actsNext = [...(script.acts ?? [])].sort((a, b) => a.at - b.at); hooded = false;
      for (const a of actsNext) if (a.r.clip) loadClip(a.r.clip.id);
      return cine.tl.climax;
    },
    /** Deep work: calm and dim the world (eased over a few seconds), or bring it back. */
    focus(on: boolean) { focusT = on ? 1 : 0; },
    /** A won day's own grade: 'gold' when every task and food target was hit, 'dawn' for a comeback, null for none. */
    grade(kind: 'gold' | 'dawn' | null) { gradeT = kind ? 1 : 0; if (kind) gradeTint = kind === 'gold' ? goldTint : dawnTint; },
    /** Day One: dark, then one light, then the world comes back. */
    dayOne() { if (phase === 'day') dropT = 0; },
    /** The day is sealed: a slow ring outward from the character, the embers settle. */
    seal() { if (phase === 'day' && !reduce) { ringT = 0; ring2 = 0; burst = 0.35; } },
    /** A tap: the camera glides home in 0.6 s and the day is back. */
    skipCinematic() { if (cine && cine.skip < 0) cine.skip = 0; },
    get playing() { return cine != null; },
    /** Seconds until the final frame freezes (for the result text), or null. */
    /** when the slow-motion tail begins (the day's still is taken there), or null */
    get lingerAt() { return cine?.tl.script.freeze ? cine.tl.length - cine.tl.script.freeze : null; },
    /** The next rendered frame as an image (for the share card). */
    snapshot(): Promise<Blob | null> { return new Promise((r) => { snapWant = r; if (paused) frame(performance.now()); }); },
    /** Recording only: advance one frame by hand. */
    step(now: number) { frame(now); },
    /** Stop drawing while something covers the whole screen (the wall), so the GPU rests. */
    pause(on: boolean) { if (on === paused) return; paused = on; if (on) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(frame); } },
    dispose() { disposed = true; cancelAnimationFrame(raf); envW?.dispose(); removeEventListener('resize', resize); removeEventListener('pointermove', onMove); removeEventListener('pointerdown', onMove); removeEventListener('deviceorientation', onTilt); hero?.dispose(); pipe.dispose(); R.dispose(); R.forceContextLoss(); canvas.remove(); }
  };
}
export type World = ReturnType<typeof createWorld>;
