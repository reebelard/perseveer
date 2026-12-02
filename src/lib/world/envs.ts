/**
 * The characters' own worlds, built from light geometry so they stay smooth on a phone:
 * instanced props, vertex-coloured ground (lighting painted in, so it costs nothing per frame),
 * fogged distant silhouettes, and one particle layer each. The phoenix keeps its Blender ash field.
 *
 *   hero      stormbound coastal ruins at night: broken columns, a dark sea, rain, a gold shaft through cloud
 *   warrior   moonlit bamboo temple courtyard: stone tiles, bamboo groves, a gate, the moon, fireflies
 *   machine   neon forge hangar: concrete, violet light strips, ribbed walls, a gantry, sparks
 *   underdog  rain-soaked rooftop gym: wet slab, railings, a heavy bag, a city skyline, rain
 *   monk      sunrise bell temple: stone steps, pillars and roof, a bronze bell, misty peaks, petals
 *
 * Every world answers the same inputs (the day's light, the music, the time of day) through `update`.
 * `lite` builds a smaller set for the character select, where six worlds share one stage.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CharacterId } from './characters';

const L = (h: number) => new THREE.Color(h).convertSRGBToLinear();
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export interface Palette {
  skyTop: THREE.Color; skyHor: THREE.Color; skyTopLive: THREE.Color; skyHorLive: THREE.Color;
  fog: THREE.Color; fogLive: THREE.Color; fogDensity: number;
  key: THREE.Color; rim: THREE.Color; hemiSky: THREE.Color; hemiGround: THREE.Color; hemi: number;
  /** particles: colour, additive or not, size, and how they move */
  dust: { col: THREE.Color; add: boolean; size: number; kind: 'rise' | 'fall' | 'rain' | 'drift' | 'firefly' };
  /** this world's own hour, before the real time of day is mixed in (0..24) */
  hour: number;
}
/** What the world hears each frame: bass, mids, highs, the beat, how far the day is, hits (kick, snare,
 * downbeat: 0..1 on the frame they land) and the gust (a bass-driven wind, smoothed, 0..1). */
export interface EnvAudio { B: number; M: number; H: number; beat: number; day: number; kick?: number; snare?: number; down?: number; gust?: number }
export interface Env { group: THREE.Group; palette: Palette; update: (t: number, a: EnvAudio) => void; dispose: () => void;
  /** a rebuilt world (direction C): its set and backdrop load from files; the world waits for them */
  assets?: Promise<void>;
  /** a pre-rendered backdrop that replaces the generic sky dome */
  sky?: THREE.Mesh;
  /** a celebration's world beat: seconds from it (negative before), and how much the celebration is on screen; null when none */
  celebrate?: (t: number | null, w: number) => void }

/**
 * A pre-rendered backdrop (rendered in Blender, see tools/world): a wide panorama slice of `lon` x `lat` degrees,
 * in two light states (night, dusk), each with its emission pass (the city's windows) so the music can brighten
 * them. Sampled by direction on a big sphere, so it sits at infinity like a real sky.
 */
function backdrop(dir: string, lon: [number, number], lat: [number, number]) {
  const tl = new THREE.TextureLoader(), U = {
    tN: { value: null as THREE.Texture | null }, tNW: { value: null as THREE.Texture | null }, tD: { value: null as THREE.Texture | null }, tDW: { value: null as THREE.Texture | null },
    dusk: { value: 0 }, lit: { value: 0.7 }, gain: { value: 0.55 }, wipe: { value: -1 }, lon: { value: new THREE.Vector2(...lon) }, lat: { value: new THREE.Vector2(...lat) } };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(120, 64, 32), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD;void main(){vec4 w=modelMatrix*vec4(position,1.);vD=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform sampler2D tN,tNW,tD,tDW;uniform float dusk,lit,gain,wipe;uniform vec2 lon,lat;varying vec3 vD;
      vec3 lin(vec3 c){return pow(c,vec3(2.2));}
      void main(){vec3 d=normalize(vD);float lo=degrees(atan(d.x,-d.z)),la=degrees(asin(clamp(d.y,-1.,1.)));
        vec2 uv=vec2((lo-lon.x)/(lon.y-lon.x),(la-lat.x)/(lat.y-lat.x)),c=clamp(uv,vec2(.001),vec2(.999));
        float dx=abs(uv.x-.5)*2.,L=wipe<0.?lit:mix(0.,2.4,smoothstep(dx-.05,dx,wipe));
        vec3 n=lin(texture2D(tN,c).rgb)+(L-1.)*lin(texture2D(tNW,c).rgb),k=lin(texture2D(tD,c).rgb)+(L-1.)*lin(texture2D(tDW,c).rgb);
        vec3 col=max(mix(n,k,dusk),0.);col*=1.-.65*smoothstep(0.,.5,uv.y-1.);col*=smoothstep(-.06,0.,uv.y);
        gl_FragColor=vec4(col*gain,1.);}` }));
  mesh.renderOrder = -1; mesh.frustumCulled = false;
  const load = (k: 'tN' | 'tNW' | 'tD' | 'tDW', f: string) => new Promise<void>((res) => tl.load(dir + f, (t) => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; U[k].value = t; res(); }, undefined, () => res()));
  const ready = Promise.all([load('tN', 'night.jpg'), load('tNW', 'night-win.jpg'), load('tD', 'dusk.jpg'), load('tDW', 'dusk-win.jpg')]).then(() => {});
  return { mesh, U, ready };
}
const TL = new THREE.TextureLoader();
/** A CC0 surface (ambientCG, shrunk to 512 px) on a material: colour and normal, tiled `rep` times. */
function surface<M extends THREE.MeshStandardMaterial>(m: M, name: string, rep: number, normal = 0.8): M {
  const load = (f: string, srgb: boolean) => { const t = TL.load('world/tex/' + f + '.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
  m.map = load(name + '_col', true); m.normalMap = load(name + '_nrm', false); m.normalScale.set(normal, normal); m.needsUpdate = true; return m;
}
/** The character select's cheap view of a rebuilt world: the middle of its pre-rendered backdrop on a card behind the set. */
function farCard(dir: string, w: number, h: number, z: number, y = 0, ry = 0.44, oy = 0.2) {
  const tex = new THREE.TextureLoader().load(dir + 'night.jpg'); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  // the panorama spans 200 degrees across and 50 up: the card shows the middle 60 x 22, from just below the horizon
  tex.repeat.set(0.3, ry); tex.offset.set(0.35, oy);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, fog: false, depthWrite: false }));
  m.position.set(0, y + h / 2, z); m.renderOrder = -1; return m;
}
/** How far the real hour is into dusk or dawn (0 night .. 1 dusk light), for backdrops with two states. */
function duskOf(h: number) {
  const ramp = (a: number, b: number) => Math.max(0, Math.min(1, (h - a) / (b - a)));
  return h < 12 ? ramp(4.5, 6) * (1 - ramp(8, 10) * 0.35) : (1 - ramp(19.2, 20.4)) * Math.max(0.65, ramp(16, 18));
}

/** A damped spring for things that swing: a heavy bag, a bell, a crane hook. A hit adds speed (rad/s); it settles on
 * its own. Peak swing is about push / sqrt(k) radians: the bag ~8°, the bell ~4°, the hook ~5°. */
class Swing {
  x = 0; v = 0; private last = -1;
  constructor(private k: number, private c: number) {}
  step(t: number, push: number) {
    const dt = this.last < 0 ? 0 : Math.min(0.05, t - this.last); this.last = t;
    this.v += push - (this.k * this.x + this.c * this.v) * dt; this.x += this.v * dt; return this.x;
  }
}

/* ---------- shared pieces ---------- */
function ground(size: number, seg: number, a: number, b: number, opts: { rough?: number; metal?: number; pattern?: (x: number, z: number) => number; light?: (x: number, z: number) => number } = {}) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(pos.count * 3);
  const A = L(a), Bc = L(b), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const n = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 2) * Math.cos(z * 0.6 + Math.sin(x * 0.4));
    const pat = opts.pattern ? opts.pattern(x, z) : 0;
    const lit = opts.light ? opts.light(x, z) : 1; // painted-in light: a pool under the character, darker far away
    c.copy(A).lerp(Bc, Math.min(1, n * 0.8 + pat)).multiplyScalar(lit); col.set([c.r, c.g, c.b], i * 3);
    if (opts.pattern) pos.setY(i, -pat * 0.02);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: opts.rough ?? 0.95, metalness: opts.metal ?? 0 }));
  m.receiveShadow = true; return m;
}
const pool = (r: number) => (x: number, z: number) => 0.45 + 0.75 * Math.exp(-(x * x + (z - 0.5) * (z - 0.5)) / (r * r));

function ridge(width: number, height: number, z: number, col: number, jag = 1, y0 = 0) {
  const sh = new THREE.Shape(); sh.moveTo(-width / 2, y0 - 2);
  const n = 40; for (let i = 0; i <= n; i++) { const x = -width / 2 + (width * i) / n; const h = height * (0.45 + 0.35 * Math.sin(i * 0.55 * jag + z) + 0.2 * Math.sin(i * 1.7 * jag + z * 2) * rnd()); sh.lineTo(x, y0 + h); }
  sh.lineTo(width / 2, y0 - 2);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: L(col), fog: true }));
  m.position.z = z; return m;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: { p: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] }[], shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  const o = new THREE.Object3D();
  items.forEach((it, i) => { o.position.set(...it.p); o.rotation.set(...(it.r ?? [0, 0, 0])); o.scale.set(...(it.s ?? [1, 1, 1])); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = shadow; m.receiveShadow = true; return m;
}

/** Emissive strips and signs that breathe with the music. */
function glowMat(col: number, base: number) { return new THREE.MeshStandardMaterial({ color: L(0x050505), emissive: L(col), emissiveIntensity: base, roughness: 0.6 }); }

/* ---------- the worlds ---------- */
export function buildEnv(id: Exclude<CharacterId, 'phoenix'>, lite = false): Env {
  seed = { hero: 11, warrior: 23, machine: 37, underdog: 51, monk: 67, firstlight: 79 }[id];
  const g = new THREE.Group(); const glows: { m: THREE.MeshStandardMaterial; base: number; k: 'B' | 'M' | 'H' }[] = [];
  const disposeList: (THREE.BufferGeometry | THREE.Material)[] = [];
  const add = <T extends THREE.Object3D>(o: T) => { g.add(o); o.traverse((x) => { const m = x as THREE.Mesh; if (m.geometry) disposeList.push(m.geometry); if (m.material) disposeList.push(...([] as THREE.Material[]).concat(m.material)); }); return o; };
  const far = lite ? 0 : 1, N = (k: number) => Math.max(1, Math.round(k * (lite ? 0.35 : 1)));
  let update: Env['update'] = () => {};
  let hookSwing: Env['update'] = () => {};
  let palette: Palette;
  let assets: Promise<void> | undefined, sky: THREE.Mesh | undefined, celebrate: Env['celebrate'];

  if (id === 'hero') {
    palette = { skyTop: L(0x05070c), skyHor: L(0x141b26), skyTopLive: L(0x0a0f1a), skyHorLive: L(0x4a3a28), fog: L(0x0f141c), fogLive: L(0x1c1812), fogDensity: 0.04,
      key: L(0xffc27a), rim: L(0x9fb6d6), hemiSky: L(0x3a4658), hemiGround: L(0x0a0b0d), hemi: 0.22, dust: { col: L(0x9fb6d6), add: false, size: 14, kind: 'rain' }, hour: 23 };
    const gr = add(ground(lite ? 14 : 70, lite ? 24 : 80, 0x1a1d22, 0x2c3036, { rough: 0.9, light: pool(5) }));
    // broken columns of a coastal ruin, some standing, some fallen
    const col = new THREE.CylinderGeometry(0.32, 0.36, 1, 10); const stone = new THREE.MeshStandardMaterial({ color: L(0x4a4d52), roughness: 0.92 });
    if (!lite) { surface(gr.material as THREE.MeshStandardMaterial, 'ground', 18); (gr.material as THREE.MeshStandardMaterial).color.setScalar(2.4); surface(stone, 'rock', 1); stone.color.setScalar(0.75); }
    else add(farCard('world/hero/', 30, 11, -12, -2.2));
    const cols: Parameters<typeof instanced>[2] = [];
    for (let i = 0; i < N(9); i++) { const a = -2.95 + i * 0.3 + rnd() * 0.15, r = 4.5 + rnd() * 3.5; const h = 1 + rnd() * 3.2; cols.push({ p: [Math.cos(a) * r - 1, h / 2, Math.sin(a) * r * 0.8 - 2], s: [1, h, 1], r: [0, rnd() * 3, (rnd() - 0.5) * 0.08] }); }
    for (let i = 0; i < N(3); i++) cols.push({ p: [-4 + i * 3.2, 0.3, -3.5 - rnd() * 2], r: [0, rnd() * 3, Math.PI / 2], s: [1, 2.2 + rnd(), 1] });
    add(instanced(col, stone, cols));
    const rock = new THREE.DodecahedronGeometry(0.6, 0); const rocks: Parameters<typeof instanced>[2] = [];
    for (let i = 0; i < N(14); i++) { const a = rnd() * 6.28, r = 3 + rnd() * 8; rocks.push({ p: [Math.cos(a) * r, 0.1, Math.sin(a) * r - 2], s: [0.6 + rnd() * 1.4, 0.4 + rnd() * 0.8, 0.6 + rnd()], r: [rnd(), rnd() * 6, rnd()] }); }
    add(instanced(rock, stone, rocks));
    if (far) {
      // the sea, the cliffs and the ruins beyond: rendered once in Cycles (direction C); the storm breaks to gold as the day fills
      const bd = backdrop('world/hero/', [-100, 100], [-14, 36]); sky = bd.mesh; add(sky); assets = bd.ready;
      // a shaft of gold through the cloud, the hero's light
      const shaftM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { o: { value: 0.1 } },
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform float o;varying vec2 vUv;void main(){float a=pow(sin(vUv.x*3.1416),3.)*smoothstep(0.,.6,vUv.y)*o;gl_FragColor=vec4(vec3(1.,.76,.45)*a,a);}' });
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(7, 44), shaftM); shaft.position.set(-9, 18, -22); shaft.rotation.z = 0.32; add(shaft);
      update = (t, a) => { shaftM.uniforms.o.value = 0.05 + 0.1 * a.day + 0.04 * a.M + 0.05 * a.B; bd.U.dusk.value += (0.08 + 0.8 * a.day - bd.U.dusk.value) * 0.015; bd.U.gain.value = 0.5 + 0.2 * a.day + 0.08 * a.M; };
    }
  } else if (id === 'warrior') {
    palette = { skyTop: L(0x04060d), skyHor: L(0x131c2c), skyTopLive: L(0x070c1a), skyHorLive: L(0x2a3b58), fog: L(0x0c1220), fogLive: L(0x152034), fogDensity: 0.045,
      key: L(0xb8c8ff), rim: L(0x8fb8e8), hemiSky: L(0x4a5a80), hemiGround: L(0x0a0c12), hemi: 0.42, dust: { col: L(0xd6f0a0), add: true, size: 12, kind: 'firefly' }, hour: 1 };
    // stone tiles: a grid painted into the ground
    const wg = add(ground(lite ? 14 : 60, lite ? 28 : 96, 0x2a2e38, 0x3e424c, { rough: 0.85, light: pool(4.5), pattern: (x, z) => { const fx = Math.abs(((x / 1.4) % 1 + 1) % 1 - 0.5), fz = Math.abs(((z / 1.4) % 1 + 1) % 1 - 0.5); return Math.max(fx, fz) > 0.47 ? -0.35 : 0; } }));
    // bamboo groves: tall thin stalks with a slight lean, in clumps behind and to the left
    const stalk = new THREE.CylinderGeometry(0.06, 0.07, 1, 6); const bam = new THREE.MeshStandardMaterial({ color: L(0x3c6a40), roughness: 0.6, emissive: L(0x0c1a10), emissiveIntensity: 1 });
    const st: Parameters<typeof instanced>[2] = [];
    for (let c = 0; c < N(7); c++) {
      const cx = -9 + c * 2.6 + rnd(), cz = -6 - rnd() * 6;
      for (let k = 0; k < 9; k++) { const h = 5 + rnd() * 5; st.push({ p: [cx + (rnd() - 0.5) * 1.6, h / 2, cz + (rnd() - 0.5) * 1.6], s: [1, h, 1], r: [(rnd() - 0.5) * 0.08, 0, (rnd() - 0.5) * 0.1] }); }
    }
    const bamboo = add(instanced(stalk, bam, st));
    if (!lite) { surface(wg.material as THREE.MeshStandardMaterial, 'paving', 22); (wg.material as THREE.MeshStandardMaterial).color.setScalar(1.8); surface(bam, 'bamboo', 1, 0.6); bam.color.setScalar(0.55); bam.emissiveIntensity = 0.4; }
    else add(farCard('world/warrior/', 30, 11, -12, -2.2));
    // a gate: two posts and two beams, the courtyard's frame
    const wood = new THREE.MeshStandardMaterial({ color: L(0x2a1612), roughness: 0.8 });
    const box = new THREE.BoxGeometry(1, 1, 1);
    add(instanced(box, wood, [{ p: [-4.2, 2.2, -5], s: [0.32, 4.4, 0.32] }, { p: [0.4, 2.2, -5], s: [0.32, 4.4, 0.32] }, { p: [-1.9, 4.45, -5], s: [6.2, 0.32, 0.4] }, { p: [-1.9, 3.7, -5], s: [5.2, 0.2, 0.3] }]));
    if (far) {
      // the groves on the hills and the moon: rendered once in Cycles (direction C); night, then blue hour toward dawn
      const bd = backdrop('world/warrior/', [-100, 100], [-14, 36]); sky = bd.mesh; add(sky); assets = bd.ready;
      let dusk = duskOf(new Date().getHours() + new Date().getMinutes() / 60), duskAt = 0;
      update = (t, a) => {
        if (t - duskAt > 60) { duskAt = t; dusk = duskOf(new Date().getHours() + new Date().getMinutes() / 60); }
        bd.U.dusk.value += (dusk - bd.U.dusk.value) * 0.01; bd.U.gain.value = 0.55 + 0.15 * a.day + 0.1 * a.M;
        bamboo.rotation.z = Math.sin(t * 0.4) * 0.004 - (a.gust ?? 0) * 0.022;
      };
    }
  } else if (id === 'machine') {
    palette = { skyTop: L(0x06050b), skyHor: L(0x120e20), skyTopLive: L(0x0c0818), skyHorLive: L(0x2a1a4a), fog: L(0x0b0916), fogLive: L(0x160f2a), fogDensity: 0.05,
      key: L(0xd6c8ff), rim: L(0x6fe3ff), hemiSky: L(0x3a3058), hemiGround: L(0x08070c), hemi: 0.22, dust: { col: L(0xffb070), add: true, size: 10, kind: 'rise' }, hour: 22 };
    const mg = add(ground(lite ? 14 : 50, lite ? 24 : 80, 0x1e1d22, 0x2a292f, { rough: 0.55, metal: 0.2, light: pool(5), pattern: (x, z) => (Math.abs(((x / 3) % 1 + 1) % 1 - 0.5) > 0.49 || Math.abs(((z / 3) % 1 + 1) % 1 - 0.5) > 0.49 ? -0.3 : 0) }));
    // light strips in the floor, violet and cyan
    const strip = new THREE.BoxGeometry(1, 0.02, 0.06);
    const v = glowMat(0x8a6cff, 2.2), c = glowMat(0x58d6ff, 1.6); glows.push({ m: v, base: 2.2, k: 'B' }, { m: c, base: 1.6, k: 'H' });
    // behind the character, the full width of the hangar: never through the ring or ending mid-floor (that read as leftover geometry)
    add(instanced(strip, v, [{ p: [0, 0.01, -2.6], s: [18, 1, 1] }, { p: [0, 0.01, -4.1], s: [18, 1, 1] }], false));
    add(instanced(strip, c, [{ p: [0, 0.01, -5.6], s: [18, 1, 1] }], false));
    // hangar walls: ribbed bays behind, with lit seams
    const beam = new THREE.BoxGeometry(1, 1, 1); const steel = new THREE.MeshStandardMaterial({ color: L(0x26252c), roughness: 0.5, metalness: 0.6 });
    let hall: ReturnType<typeof backdrop> | null = null;
    const ribs: Parameters<typeof instanced>[2] = [];
    for (let i = 0; i < N(11); i++) ribs.push({ p: [-14 + i * 2.8, 5, -9], s: [0.4, 10, 0.6] });
    ribs.push({ p: [-2, 10, -9], s: [32, 0.5, 0.8] }, { p: [-2, 6.5, -6], s: [24, 0.35, 0.35] });
    add(instanced(beam, steel, ribs));
    if (!lite) { surface(mg.material as THREE.MeshStandardMaterial, 'metal', 14, 0.6); (mg.material as THREE.MeshStandardMaterial).color.setScalar(1.6); surface(steel, 'metal', 1, 0.5); }
    else add(farCard('world/machine/', 30, 11, -12, -2.2));
    const seam = new THREE.BoxGeometry(0.05, 9, 0.05); const seams: Parameters<typeof instanced>[2] = [];
    for (let i = 0; i < N(10); i++) seams.push({ p: [-12.6 + i * 2.8, 5, -8.7] });
    add(instanced(seam, v, seams, false));
    if (far) {
      // the back wall and a gantry crane in silhouette
      // the hall beyond the bays, rendered once in Cycles (direction C): its work lights come up as the day fills
      const bd = backdrop('world/machine/', [-100, 100], [-14, 36]); sky = bd.mesh; add(sky); assets = bd.ready; hall = bd;
      add(instanced(beam, steel, [{ p: [-9, 4, -5], s: [0.3, 8, 0.3] }, { p: [5, 4, -5], s: [0.3, 8, 0.3] }, { p: [-2, 8, -5], s: [14.5, 0.5, 0.5] }, { p: [-1, 6.4, -5], s: [0.08, 3.2, 0.08] }]));
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 6, 16, Math.PI * 1.4), steel); hook.position.set(-1, 4.7, -5); add(hook);
      // the hook hangs from a pivot at the trolley, so it swings like it has weight
      const pivot = new THREE.Group(); pivot.position.set(-1, 8, -5); g.add(pivot); hook.position.set(0, -3.3, 0); pivot.add(hook);
      const sw = new Swing(4.2, 0.7);
      hookSwing = (t, a) => { pivot.rotation.z = sw.step(t, (a.kick ?? 0) * 0.18 * (0.4 + a.B)); };
    }
    update = (t, a) => {
      for (const gl of glows) gl.m.emissiveIntensity = gl.base * (0.55 + 0.45 * a.day) * (1 + 0.45 * (gl.k === 'B' ? a.B : a.H)); hookSwing(t, a);
      if (hall) { hall.U.dusk.value += (0.15 + 0.85 * a.day - hall.U.dusk.value) * 0.015; hall.U.lit.value = 0.7 + 0.35 * a.B + 0.2 * a.H; hall.U.gain.value = 0.6 + 0.15 * a.day; }
    };
  } else if (id === 'underdog') {
    palette = { skyTop: L(0x070912), skyHor: L(0x1a1f2e), skyTopLive: L(0x0c0f1e), skyHorLive: L(0x3a2440), fog: L(0x10141d), fogLive: L(0x1a1424), fogDensity: 0.038,
      key: L(0xcfe8ff), rim: L(0x4fe0d0), hemiSky: L(0x3a4258), hemiGround: L(0x0a0b10), hemi: 0.22, dust: { col: L(0xa8c4e0), add: false, size: 14, kind: 'rain' }, hour: 21 };
    const box = new THREE.BoxGeometry(1, 1, 1);
    const neon = glowMat(0xff4fa8, 2.4), teal = glowMat(0x3ff0d8, 2); glows.push({ m: neon, base: 2.4, k: 'B' }, { m: teal, base: 2, k: 'H' });
    add(instanced(box, neon, [{ p: [3.6, 2.4 + (lite ? 0 : 0.85), -6.4 - (lite ? 0 : 0.6)], s: [2.4, 0.1, 0.05] }, { p: [3.6, 2.9 + (lite ? 0 : 0.85), -6.4 - (lite ? 0 : 0.6)], s: [1.6, 0.1, 0.05] }], false));
    // the neon is a sign: a dark board on two posts behind it, so it doesn't float in the sky like a loading bar
    const signBoard = new THREE.MeshStandardMaterial({ color: L(0x121014), roughness: 0.85, metalness: 0.2 });
    // the bag and chain hang from one point, so a kick in the music swings them together, like a punched bag
    const hang = new THREE.Group(); hang.position.set(-3.4, 3.4, -2.2); add(hang);
    const bagSw = new Swing(3.1, 0.55), bagTw = new Swing(2.2, 0.5);
    const swingBag: Env['update'] = (t, a) => { hang.rotation.z = Math.sin(t * 0.9) * 0.012 + bagSw.step(t, (a.kick ?? 0) * 0.3 * (0.3 + a.B)); hang.rotation.y = bagTw.step(t, (a.snare ?? 0) * 0.25); };
    if (lite) {
      // the character select keeps the light set (six worlds share one stage there), with the city behind it
      add(farCard('world/underdog/', 30, 11, -12, -2.2));
      add(ground(14, 20, 0x15171c, 0x22252c, { rough: 0.28, metal: 0.15, light: pool(5.5) }));
      const metal = new THREE.MeshStandardMaterial({ color: L(0x3a3e46), roughness: 0.45, metalness: 0.7 });
      const rail: Parameters<typeof instanced>[2] = [];
      for (let i = 0; i < N(14); i++) rail.push({ p: [-10 + i * 1.5, 0.55, -6.5], s: [0.06, 1.1, 0.06] });
      rail.push({ p: [-0.25, 1.1, -6.5], s: [21, 0.07, 0.07] }, { p: [-0.25, 0.6, -6.5], s: [21, 0.05, 0.05] });
      add(instanced(box, metal, rail));
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.25, 16), new THREE.MeshStandardMaterial({ color: L(0x5a1a1a), roughness: 0.55 }));
      bag.castShadow = true; const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4), metal);
      bag.position.set(0, -2, 0); chain.position.set(0, -0.7, 0); hang.add(bag, chain);
      add(instanced(box, signBoard, [{ p: [3.6, 2.65, -6.48], s: [2.9, 0.95, 0.06] }, { p: [2.4, 1.1, -6.5], s: [0.08, 2.2, 0.08] }, { p: [4.8, 1.1, -6.5], s: [0.08, 2.2, 0.08] }], false));
      update = (t, a) => { for (const gl of glows) gl.m.emissiveIntensity = gl.base * (1 + 0.3 * (gl.k === 'B' ? a.B : a.H)); swingBag(t, a); };
    } else {
      /*
       * Direction C: the rooftop is a textured set built in Blender from CC0 assets (ambientCG, Poly Haven) with
       * ambient occlusion baked into the roof; the city is a pre-rendered panorama (Cycles) in two light states.
       * The sign stands on the parapet; the bag and chain come from the set and still swing with the music.
       */
      add(instanced(box, signBoard, [{ p: [3.6, 3.5, -7.08], s: [2.9, 0.95, 0.06] }, { p: [2.4, 2.2, -7.1], s: [0.08, 2.2, 0.08] }, { p: [4.8, 2.2, -7.1], s: [0.08, 2.2, 0.08] }], false));
      const SET = 'world/underdog/', bd = backdrop(SET, [-100, 100], [-14, 36]);
      sky = bd.mesh; add(sky);
      const set = new Promise<void>((res) => new GLTFLoader().load(SET + 'set.gltf', (gl) => {
        gl.scene.traverse((o) => {
          const m = o as THREE.Mesh; if (!m.isMesh) return;
          m.castShadow = !/^(Roof|Parapet|Coping|ParapetL)$/.test(m.name); m.receiveShadow = true;
          const mat = m.material as THREE.MeshStandardMaterial; mat.envMapIntensity = 0.55;
          if (m.name === 'Roof') { mat.aoMapIntensity = 1; mat.envMapIntensity = 0.9; } // wet: the city reflects in it
          // weathered, not bright: the parapet and its coping stay in the night, the crate and frame lose their colour
          if (/^(Parapet|Coping|ParapetL)$/.test(m.name)) mat.color.setScalar(0.42);
          if (/crate/i.test(mat.name)) mat.color.setRGB(0.32, 0.3, 0.28);
          if (/^Frame|^Post|^Rail/.test(m.name)) mat.color.setRGB(0.42, 0.45, 0.44);
        });
        const bag = gl.scene.getObjectByName('Bag'), chain = gl.scene.getObjectByName('Chain');
        for (const o of [bag, chain]) if (o) { o.parent?.remove(o); o.position.set(0, 0, 0); hang.add(o); }
        add(gl.scene); res();
      }, undefined, () => res()));
      assets = Promise.all([set, bd.ready]).then(() => {});
      // the rare celebration: the city is dark behind him, then comes on block by block from the middle out, on the drop
      celebrate = (t, w) => { bd.U.wipe.value = t == null || w < 0.5 ? -1 : t < 0 ? 0 : Math.min(1.05, t / 1.4); };
      let dusk = duskOf(new Date().getHours() + new Date().getMinutes() / 60), duskAt = 0;
      update = (t, a) => {
        if (t - duskAt > 60) { duskAt = t; dusk = duskOf(new Date().getHours() + new Date().getMinutes() / 60); }
        bd.U.dusk.value += (dusk - bd.U.dusk.value) * 0.01;
        // the skyline answers the music: more windows burn with the mids and highs, eased
        const wp = bd.U.wipe.value; bd.U.lit.value = 0.55 + 0.25 * a.day + 0.18 * a.M + 0.14 * a.H; bd.U.gain.value = (0.5 + 0.15 * a.day) * (wp < 0 ? 1 : 0.7 + 0.55 * Math.min(1, wp));
        for (const gl of glows) gl.m.emissiveIntensity = gl.base * (0.6 + 0.4 * a.day) * (1 + 0.3 * (gl.k === 'B' ? a.B : a.H)); swingBag(t, a);
      };
    }
  } else if (id === 'firstlight') {
    /*
     * First Light: a Bengaluru terrace before dawn (direction C, like the underdog's roof). The sky goes from indigo
     * to sunrise as the day fills: the backdrop's two states are pre-dawn and sunrise, mixed by how much is done.
     * On the rare celebration the sun breaks over the skyline on the drop.
     */
    palette = { skyTop: L(0x070a1c), skyHor: L(0x2a2440), skyTopLive: L(0x14204a), skyHorLive: L(0xb0644a), fog: L(0x161830), fogLive: L(0x5a3e48), fogDensity: 0.03,
      key: L(0xd6dcff), rim: L(0xffa866), hemiSky: L(0x4a4c7a), hemiGround: L(0x120f14), hemi: 0.3, dust: { col: L(0xffd8c0), add: false, size: 10, kind: 'drift' }, hour: 5.5 };
    const box = new THREE.BoxGeometry(1, 1, 1);
    if (lite) {
      // the character select keeps a light set: the terrace, the parapet, the black tank and his bar, Bengaluru behind
      add(farCard('world/firstlight/', 30, 11, -12, -2.2, 0.24, 0.235)); // low houses: a tighter, lower crop
      add(ground(14, 20, 0x2a2826, 0x3a3734, { rough: 0.9, light: pool(5.5) }));
      const plaster = new THREE.MeshStandardMaterial({ color: L(0x6a6058), roughness: 0.95 }), steel = new THREE.MeshStandardMaterial({ color: L(0x4a4e54), roughness: 0.5, metalness: 0.6 });
      add(instanced(box, plaster, [{ p: [0, 0.48, -6.5], s: [16, 0.96, 0.23] }, { p: [-5.4, 1.35, -4.3], s: [2.7, 2.7, 2.7] }]));
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.25, 24), new THREE.MeshStandardMaterial({ color: L(0x0c0c0e), roughness: 0.55 })); tank.position.set(-5.6, 3.42, -4.5); add(tank);
      add(instanced(new THREE.CylinderGeometry(0.03, 0.03, 1, 8), steel, [{ p: [2.45, 1.27, -1.6], s: [1, 2.55, 1] }, { p: [3.95, 1.27, -1.6], s: [1, 2.55, 1] }, { p: [3.2, 2.3, -1.6], r: [0, 0, Math.PI / 2], s: [0.6, 1.6, 0.6] }]));
    } else {
      const SET = 'world/firstlight/', bd = backdrop(SET, [-100, 100], [-14, 36]);
      sky = bd.mesh; add(sky);
      const set = new Promise<void>((res) => new GLTFLoader().load(SET + 'set.gltf', (gl) => {
        gl.scene.traverse((o) => {
          const m = o as THREE.Mesh; if (!m.isMesh) return;
          m.castShadow = !/^(Roof|Parapet|Coping|ParapetL|ParapetR)$/.test(m.name) && !/^Wire/.test(m.name); m.receiveShadow = true;
          const mat = m.material as THREE.MeshStandardMaterial; mat.envMapIntensity = 0.5;
          if (m.name === 'Roof') { mat.aoMapIntensity = 1; mat.color.setScalar(0.42); } // pale concrete went white under the key light
          if (/^(Bar|BarPost|BarFoot|Pole|Mast|Yagi|Pipe)/.test(m.name)) { mat.color.setScalar(0.3); mat.metalness = 0.3; mat.roughness = Math.max(mat.roughness, 0.55); }
          // old plaster and concrete, not bright: they stay in the half-light before the sun
          if (/^(Parapet|Coping|ParapetL|ParapetR|Mumty|MumtyCap)$/.test(m.name)) mat.color.setRGB(0.5, 0.46, 0.42);
          if (/crate/i.test(mat.name)) mat.color.setRGB(0.3, 0.32, 0.36);
        });
        add(gl.scene); res();
      }, undefined, () => res()));
      assets = Promise.all([set, bd.ready]).then(() => {});
      // the rare celebration: still before the sun, then it breaks over the skyline on the drop
      let rise = -1;
      celebrate = (t, w) => { rise = t == null || w < 0.5 ? -1 : t < 0 ? 0 : Math.min(1, t / 1.3); };
      update = (t, a) => {
        const want = rise >= 0 ? rise : 0.1 + 0.75 * a.day;
        bd.U.dusk.value += (want - bd.U.dusk.value) * (rise >= 0 ? 0.25 : 0.015);
        bd.U.lit.value = 0.6 + 0.15 * a.day + 0.18 * a.M + 0.14 * a.H; bd.U.gain.value = 0.52 + 0.18 * a.day + (rise > 0 ? 0.3 * rise : 0);
      };
    }
  } else {
    palette = { skyTop: L(0x2b3a5c), skyHor: L(0xc98a64), skyTopLive: L(0x3a4a70), skyHorLive: L(0xffb070), fog: L(0x8a6a5a), fogLive: L(0xc98a64), fogDensity: 0.032,
      key: L(0xffb27a), rim: L(0xffd9a0), hemiSky: L(0xe0b090), hemiGround: L(0x2a1c16), hemi: 0.35, dust: { col: L(0xffc8c0), add: false, size: 12, kind: 'drift' }, hour: 6.5 };
    // a stone platform with steps down toward the camera
    const tg = add(ground(lite ? 14 : 60, lite ? 24 : 80, 0x6a5a4e, 0x8a7868, { rough: 0.9, light: pool(6) }));
    const stoneM = new THREE.MeshStandardMaterial({ color: L(0x8a7a6a), roughness: 0.92 }), box = new THREE.BoxGeometry(1, 1, 1);
    if (!lite) { surface(tg.material as THREE.MeshStandardMaterial, 'paving', 20); surface(stoneM, 'rock', 1); }
    else add(farCard('world/monk/', 30, 11, -12, -2.2));
    let peaks: ReturnType<typeof backdrop> | null = null;
    add(instanced(box, stoneM, [{ p: [-1.5, -0.12, 3.6], s: [14, 0.24, 1.2] }, { p: [-1.5, -0.36, 4.8], s: [16, 0.24, 1.2] }]));
    // temple pillars and a roof beam behind, a bronze bell hanging under it
    const pillar = new THREE.CylinderGeometry(0.28, 0.3, 1, 12), lacq = new THREE.MeshStandardMaterial({ color: L(0x6a1c12), roughness: 0.6 });
    add(instanced(pillar, lacq, [{ p: [-7, 2.6, -8], s: [1, 5.2, 1] }, { p: [-3, 2.6, -8], s: [1, 5.2, 1] }, { p: [1, 2.6, -8], s: [1, 5.2, 1] }, { p: [-7, 2.6, -11], s: [1, 5.2, 1] }, { p: [1, 2.6, -11], s: [1, 5.2, 1] }]));
    const roofM = new THREE.MeshStandardMaterial({ color: L(0x2a2420), roughness: 0.8 });
    add(instanced(box, roofM, [{ p: [-3, 5.35, -9.5], s: [10, 0.4, 4.4] }]));
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 7.4, 1.6, 4, 1), roofM); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.62); roof.position.set(-3, 6.3, -9.5); add(roof);
    const pts: THREE.Vector2[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.15 + 0.55 * Math.pow(t, 1.6) + (t > 0.9 ? 0.06 : 0), -t * 1.3)); }
    const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), new THREE.MeshStandardMaterial({ color: L(0x7a5a2a), roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide }));
    bell.position.set(-5, 4.9, -9.5); bell.castShadow = true; add(bell);
    if (far) {
      // the mountains in mist, rendered once in Cycles (direction C): blue before dawn, and the sun comes up as the day fills
      peaks = backdrop('world/monk/', [-100, 100], [-14, 36]); sky = peaks.mesh; add(sky); assets = peaks.ready;
    }
    // the bell hangs from the beam: strong downbeats set it swinging, slowly, and it takes its time to settle
    const bellPivot = new THREE.Group(); bellPivot.position.set(-5, 5.15, -9.5); g.add(bellPivot); bell.position.set(0, -0.25, 0); g.remove(bell); bellPivot.add(bell);
    const bellSw = new Swing(1.6, 0.22);
    update = (t, a) => {
      bellPivot.rotation.z = Math.sin(t * 0.6) * 0.01 + bellSw.step(t, (a.down ?? 0) * 0.11 * (0.3 + a.B)) - (a.gust ?? 0) * 0.01;
      if (peaks) { peaks.U.dusk.value += (0.1 + 0.85 * a.day - peaks.U.dusk.value) * 0.015; peaks.U.gain.value = 0.55 + 0.2 * a.day + 0.06 * a.M; }
    };
  }
  return { group: g, palette, update, assets, sky, celebrate, dispose: () => disposeList.forEach((d) => d.dispose()) };
}

/**
 * Real time of day, gently mixed over each world's own hour: dawn warms the horizon, midday lifts the
 * light, golden hour and dusk warm and deepen it, night cools and darkens it. Returns a tint and a light level.
 */
export function timeOfDay(hour: number) {
  const keys: [number, number, number][] = [ // hour, colour, brightness
    [0, 0x1a2440, 0.7], [5, 0x2a2440, 0.75], [6.5, 0xff9a70, 0.9], [9, 0xfff0e0, 1.05], [13, 0xffffff, 1.1], [16.5, 0xffe0b0, 1.05],
    [18, 0xff9a50, 0.95], [19.3, 0x7a4a80, 0.85], [21, 0x2a3060, 0.75], [24, 0x1a2440, 0.7]];
  let i = 0; while (i < keys.length - 2 && hour >= keys[i + 1][0]) i++;
  const [h0, c0, b0] = keys[i], [h1, c1, b1] = keys[i + 1]; const f = (hour - h0) / (h1 - h0);
  return { tint: L(c0).lerp(L(c1), f), light: b0 + (b1 - b0) * f };
}
