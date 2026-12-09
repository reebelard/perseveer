/**
 * The six characters: loading, materials, procedural posing (all share the same CC0 MakeHuman skeleton)
 * and the phoenix's live wings. Used by the character select and by the home world.
 */
import './compat';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { REACTIONS, shape, type ClipRef, type Reaction } from './reactions';

export const L = (h: number | string) => new THREE.Color(h as number).convertSRGBToLinear();
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const CURL_SIGN = 1; // measured: + curls the rebuilt hands into fists
export const CHARACTER_IDS = ['hero', 'warrior', 'machine', 'underdog', 'monk', 'phoenix'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

/**
 * dark: start of the day (slumped, in the dark) · rise: the 3 s hold · open: won (the signature pose)
 * most: most tasks done (a confident stance) · slow: a late, low day (grounded and dignified, never defeated)
 * react / reacts: a task just completed (see reactions.ts) · look / lookY: where the character glances (cursor, tilt)
 * wind and music move hair and cloth (see sway below)
 */
export interface Pose { time: number; dark: number; rise: number; open: number; headUp: number; wings: number; look?: number; lookY?: number; reduce?: boolean;
  most?: number; slow?: number; react?: number; wind?: number; bass?: number; detail?: number;
  /** reactions playing now: which one (index into REACTIONS), how far through (0..1), how strong (0..1) */
  reacts?: { v: number; t: number; k: number; r?: Reaction }[] }

export interface Character {
  id: CharacterId;
  root: THREE.Object3D;
  glow: (v: number) => void;   // ember / seam / eye glow
  pose: (p: Pose) => void;
  /** characters with a hood: pull it back (true) or put it up (false) */
  hood: (down: boolean) => void;
  dispose: () => void;
}

/* motion-captured clips: per-bone local rotations against the rest pose (x, y, z, w per frame) and a root offset */
export interface Clip { fps: number; frames: number; bones: Record<string, number[]>; root: number[] }
const CLIPS: Record<string, Clip> = {}, CLIP_LOADS: Record<string, Promise<void>> = {};
export function loadClip(id: string, base = 'motion/'): Promise<void> {
  return (CLIP_LOADS[id] ??= fetch(`${base}${id}.json`).then((r) => (r.ok ? r.json() : null)).then((c) => { if (c) CLIPS[id] = c; }).catch(() => {}));
}

const loader = new GLTFLoader();
export function loadCharacter(id: CharacterId, base = 'characters/'): Promise<Character> {
  return new Promise((resolve, reject) => {
    loader.load(`${base}${id}/${id}.json`, (g) => resolve(build(id, g.scene)), undefined, reject);
  });
}

/** Your own character (the creator's body) moving like a chosen identity: its persona, poses and reactions.
 * `hipsRest` is the body's live rest position for the hips, which moves when the body is reshaped. */
export function characterFrom(id: CharacterId, root: THREE.Object3D, hipsRest: THREE.Vector3): Character { return build(id, root, hipsRest); }

function build(id: CharacterId, root: THREE.Object3D, hipsRestLive?: THREE.Vector3): Character {
  const bones: Record<string, THREE.Bone> = {}, rest: Record<string, THREE.Quaternion> = {};
  const glowMats: { m: THREE.MeshStandardMaterial; base: number }[] = [];
  let wingMat: THREE.MeshStandardMaterial | null = null;
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) { bones[o.name] = o as THREE.Bone; rest[o.name] = o.quaternion.clone(); }
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const m = mesh.material as THREE.MeshStandardMaterial; if (!m) return;
    m.metalness = Math.min(m.metalness || 0, m.name === 'Bronze' || m.name === 'Plate' ? 0.85 : 0.05);
    // the phoenix's own model glows through its skin; your character keeps its skin, whatever world it stands in
    if (m.name === 'Skin') { m.roughness = 0.55; if (id === 'phoenix' && !hipsRestLive) { m.emissive = L(0xffffff); glowMats.push({ m, base: 0.35 }); } else m.emissiveIntensity = 0; }
    if (m.name === 'Feather') { m.alphaTest = 0.5; m.transparent = false; m.side = THREE.DoubleSide; m.emissive = L(0xffffff); m.roughness = 0.75; wingMat = m; glowMats.push({ m, base: 0.5 }); }
    if (m.name === 'Plate') { m.emissive = L(0xffffff); glowMats.push({ m, base: 1.2 }); }
    // the rebuilt characters (MPFB2 base): a real eye texture, and alpha-cut brows, lashes and hair cards
    // (the sclera bloomed white under the rim light at full brightness)
    if (m.name === 'Iris' && m.map) { m.roughness = 0.3; m.color.setScalar(0.42); if (id === 'machine') { m.emissive = L(0x8a6cff); glowMats.push({ m, base: 0.3 }); } }
    else if (m.name === 'Iris') {
      if (id === 'phoenix') { m.emissive = L(0xff6a1a); glowMats.push({ m, base: 0.9 }); }
      else if (id === 'machine') { m.color = L(0x2a2433); m.emissive = L(0x8a6cff); glowMats.push({ m, base: 0.3 }); }
      else { m.color = L(0x3a2616); m.emissive = L(0x000000); }
    }
    if (m.name === 'Hair') { m.roughness = 0.6; m.metalness = 0; }
    if ((m.name === 'Hair' || m.name === 'Brows' || m.name === 'Lashes') && m.map) { m.transparent = false; m.alphaTest = 0.4; m.depthWrite = true; mesh.castShadow = m.name === 'Hair'; }
    if (m.name === 'Teeth') { m.roughness = 0.35; }
    // the rebuilt underdog's grey joggers and teal wraps caught the key light and bloomed: a stop darker
    if (m.map && (m.name === 'Pants' || m.name === 'Wraps')) m.color.setScalar(m.name === 'Pants' ? 0.3 : 0.5);
    if (/Cloth|Cape|Tunic|Trousers|Robe|Pants|Hoodie|Shorts|Towel|Orange|Wraps|Wrap|Sash|Leather/.test(m.name)) { m.side = THREE.DoubleSide; m.roughness = Math.max(m.roughness, 0.8); }
    if (/Towel/.test(m.name)) m.color.multiplyScalar(0.7); // near-white cloth bloomed into a glowing bar under the rim light
  });
  root.updateMatrixWorld(true);
  const hips = bones['root'], hipsRest = hipsRestLive ?? (hips ? hips.position.clone() : new THREE.Vector3());

  const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _ax = new THREE.Vector3();
  const _tw = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0);
  function turn(name: string, ax: number, ay: number, az: number, ang: number) {
    const b = bones[name]; if (!b || !ang) return;
    root.getWorldQuaternion(_hq); _ax.set(ax, ay, az).normalize().applyQuaternion(_hq);
    b.parent!.getWorldQuaternion(_pq); b.getWorldQuaternion(_bq);
    _q.setFromAxisAngle(_ax, ang).multiply(_bq); b.quaternion.copy(_pq.invert().multiply(_q));
  }
  function twist(name: string, ang: number) { const b = bones[name]; if (!b || !ang) return; b.quaternion.multiply(_tw.setFromAxisAngle(_Y, ang)); }
  const _X = new THREE.Vector3(1, 0, 0), _Z = new THREE.Vector3(0, 0, 1);
  /** close the hands into fists (0..1): each finger joint bends about its own axis */
  // The rebuilt characters (MPFB2 rig, which has face bones such as 'oris01') hold their hands differently, so their
  // curl axis is measured from the hand itself: the line across the knuckles, in each finger bone's own frame.
  const rebuilt = !!bones['oris01'], curl: Record<string, THREE.Vector3> = {};
  if (rebuilt) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
    for (const s of ['L', 'R']) {
      const i = bones['finger2-1' + s], k = bones['finger5-1' + s]; if (!i || !k) continue;
      i.getWorldPosition(a); k.getWorldPosition(b); const line = b.sub(a).normalize().multiplyScalar(CURL_SIGN * (s === 'L' ? 1 : -1));
      for (let f = 2; f <= 5; f++) for (let j = 1; j <= 3; j++) { const bn = bones[`finger${f}-${j}${s}`]; if (!bn) continue; bn.getWorldQuaternion(q); curl[bn.name] = line.clone().applyQuaternion(q.invert()).normalize(); }
    }
  }
  function fist(k: number, s: string) {
    if (!k) return;
    for (let f = 2; f <= 5; f++) [1.1, 1.4, 0.9].forEach((a, j) => { const b = bones[`finger${f}-${j + 1}${s}`]; if (b) b.quaternion.multiply(_tw.setFromAxisAngle(curl[b.name] ?? _X, a * k)); });
    const t = bones[`finger1-2${s}`]; if (t) t.quaternion.multiply(_tw.setFromAxisAngle(_Z, (s === 'L' ? -0.6 : 0.6) * k * (rebuilt ? 0.5 : 1)));
  }


  const wings: ReturnType<typeof makeWing>[] = [];
  if (id === 'phoenix' && bones['spine01'] && wingMat) [1, -1].forEach((sg) => wings.push(makeWing(root, bones['spine01'], wingMat!, sg)));

  /*
   * Signature poses from the reference sheets, blended in by `open` (the won day and the chosen moment)
   * and by `dark` (the start of the day). Generic for anyone without one.
   *   monk: palms together at the chest in the dark; arms open low, palms up, when it's won
   *   hero: victory stance, chest up, fists at the sides
   *   machine: power stance, arms out, elbows bent, fists
   *   underdog: both fists up over the head
   *   silent warrior: stays with the staff, chest open, gaze to the horizon
   *   phoenix: arms open and the wings rise (unchanged)
   */
  /* personality in motion: how each one breathes, how much it shifts its weight, how it reacts to a win */
  const PERSONA: Record<CharacterId, { breath: number; depth: number; shift: number; chest: number }> = {
    hero: { breath: 1.35, depth: 1.2, shift: 1, chest: 0.04 },
    warrior: { breath: 0.95, depth: 0.8, shift: 0.3, chest: 0.02 },
    machine: { breath: 1.75, depth: 0.7, shift: 0.5, chest: 0.03 },
    underdog: { breath: 2.05, depth: 1, shift: 1.8, chest: 0 },
    monk: { breath: 0.75, depth: 1.4, shift: 0.15, chest: 0.01 },
    phoenix: { breath: 1.55, depth: 1, shift: 0.6, chest: 0.03 }
  };
  const PS = PERSONA[id];

  /*
   * Hair and cloth secondary motion. The models have no hair or cloth bones, so loose parts bend in the
   * vertex shader: each vertex gets a weight (how free it is to move: the far end of a cape, the tips of
   * hair) and one spring-driven offset per character moves them, with a ripple along their length.
   */
  const swayU = { uSway: { value: new THREE.Vector3() }, uTime: { value: 0 } };
  const LOOSE: Record<string, { from: 'top' | 'head'; amp: number }> = {
    Cape: { from: 'top', amp: 1.2 }, TunicSkirt: { from: 'top', amp: 0.5 }, RobeSkirt: { from: 'top', amp: 0.55 }, LowerRobe: { from: 'top', amp: 0.4 },
    RopeEnd0: { from: 'top', amp: 1 }, RopeEnd1: { from: 'top', amp: 1 }, TowelF: { from: 'top', amp: 0.7 }, TowelB: { from: 'top', amp: 0.7 },
    SashFlap: { from: 'top', amp: 0.9 }, Flap: { from: 'top', amp: 0.8 }, Skirt: { from: 'top', amp: 0.6 }, Drape: { from: 'top', amp: 0.25 },
    Hair: { from: 'head', amp: 0.55 }, Bun: { from: 'head', amp: 0.3 }, BunTail: { from: 'head', amp: 1.1 }
  };
  const headPos = new THREE.Vector3(); bones['head']?.getWorldPosition(headPos); root.worldToLocal(headPos);
  const patched = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh; if (!mesh.isMesh) return;
    const spec = LOOSE[mesh.name.replace(/\./g, '')] ?? LOOSE[mesh.name]; if (!spec) return;
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute; const n = pos.count;
    mesh.geometry.computeBoundingBox(); const bb = mesh.geometry.boundingBox!;
    const w = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const y = pos.getY(i);
      w[i] = spec.from === 'top'
        ? spec.amp * Math.pow(Math.max(0, (bb.max.y - y) / Math.max(1e-3, bb.max.y - bb.min.y)), 1.6)
        : spec.amp * Math.min(1, Math.pow(Math.hypot(pos.getX(i) - headPos.x, (y - headPos.y) * 0.6, pos.getZ(i) - headPos.z) / 0.16, 2) * 0.35);
    }
    mesh.geometry.setAttribute('swayW', new THREE.BufferAttribute(w, 1));
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (patched.has(mat)) return; patched.add(mat);
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, swayU);
      sh.vertexShader = 'attribute float swayW;\nuniform vec3 uSway;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n  transformed += uSway * swayW * (1.0 + 0.35 * sin(uTime * 2.7 + position.y * 9.0 + position.x * 5.0));');
    };
    mat.customProgramCacheKey = () => 'sway';
  });
  // a damped spring: pushed by wind, music and the body's own movement, so loose parts lag and settle
  const sw = { x: 0, z: 0, vx: 0, vz: 0 }; let lastT = 0, lastOpen = 0, lastReact = 0, lastBass = 0;
  function swayStep(p: Pose) {
    const dt = Math.min(0.05, Math.max(0, p.time - lastT)); lastT = p.time;
    if (p.reduce || (p.detail ?? 1) < 0.5) { swayU.uSway.value.set(0, 0, 0); return; }
    const wind = (p.wind ?? 0.3) * (0.6 + 0.4 * Math.sin(p.time * 0.37) * Math.sin(p.time * 0.91 + 1));
    const rv = (p.reacts ?? []).reduce((a, r) => Math.max(a, shape('hit', r.t) * r.k), p.react ?? 0);
    // bass rising pushes loose parts like a gust (D1)
    const kick = (p.open - lastOpen) * 18 + (rv - lastReact) * 6 + Math.max(0, (p.bass ?? 0) - lastBass) * 9; lastOpen = p.open; lastReact = rv; lastBass = p.bass ?? 0;
    const tx = 0.05 * wind + 0.045 * (p.bass ?? 0), tz = -0.035 * wind - 0.028 * (p.bass ?? 0);
    const k = 38, c = 7;
    sw.vx += ((tx - sw.x) * k - sw.vx * c) * dt + kick * dt * 0.4; sw.vz += ((tz - sw.z) * k - sw.vz * c) * dt - kick * dt * 0.6;
    sw.x += sw.vx * dt; sw.z += sw.vz * dt;
    swayU.uSway.value.set(sw.x, 0.25 * Math.abs(sw.z), sw.z); swayU.uTime.value = p.time;
  }

  /* blinking: the eyes close for a beat every few seconds, at irregular intervals */
  const eyes: THREE.Object3D[] = []; root.traverse((o) => { if (/^Eye[LR.]/.test(o.name)) eyes.push(o); });
  let nextBlink = 2 + Math.random() * 3;
  function blink(t: number) {
    if (!eyes.length) return;
    const closed = t > nextBlink && t < nextBlink + 0.11;
    eyes.forEach((e) => (e.visible = !closed));
    if (t > nextBlink + 0.11) nextBlink = t + 2.2 + Math.random() * 4.5 * (id === 'monk' ? 1.6 : 1);
  }

  const SIG = id;
  function pose(p: Pose) {
    for (const k in rest) bones[k].quaternion.copy(rest[k]);
    if (hips) hips.position.copy(hipsRest);
    const br = p.reduce ? 0 : Math.sin(p.time * PS.breath) * PS.depth, sway = p.reduce ? 0 : Math.sin(p.time * 0.43);
    const shift = p.reduce ? 0 : Math.sin(p.time * 0.19) * Math.sin(p.time * 0.07 + 2) * PS.shift; // slow weight shifts
    const { dark, rise, open, headUp } = p;
    const most = (p.most ?? 0) * (1 - open), slow = (p.slow ?? 0) * (1 - open) * (1 - most);
    // reactions are added on top of the pose at the end (see react below); the old single reaction is the first of the six
    const reacts = p.reduce ? [] : p.reacts ?? ((p.react ?? 0) > 0 ? [{ v: 0, t: p.react!, k: 1 }] : []);
    const chin = 0, nod = 0, bow = 0, roll = 0, pump = 0, flare = 0;
    turn('spine05', 0, 0, 1, 0.018 * shift); turn('spine04', 0, 0, 1, -0.012 * shift);
    turn('spine04', 1, 0, 0, 0.05 * dark - 0.04 * open - 0.03 * most + 0.02 * slow + bow * 0.5);
    turn('spine02', 1, 0, 0, 0.07 * dark - 0.012 * br - 0.07 * open - (PS.chest + 0.03) * most - chin * 0.25 - flare * 0.06);
    turn('spine01', 1, 0, 0, 0.05 * dark - 0.015 * br - 0.08 * open - 0.03 * most + 0.01 * slow);
    turn('spine01', 0, 0, 1, 0.012 * sway);
    const down = 0.42 * (1 - headUp) * (1 - open) * (1 - 0.7 * most) * (1 - 0.6 * slow) - (SIG === 'warrior' ? 0.12 : 0.38) * open - chin + nod + bow + 0.04 * slow;
    turn('neck01', 1, 0, 0, down * 0.45 - (p.lookY ?? 0) * 0.4); turn('head', 1, 0, 0, down * 0.55 - (p.lookY ?? 0) * 0.6);
    turn('head', 0, 1, 0, 0.04 * sway * (1 - open) + (p.look ?? 0) + (SIG === 'warrior' ? 0.38 * open : 0));
    swayStep(p); if (!p.reduce) blink(p.time);
    const pray = SIG === 'monk' ? dark * (1 - open) : 0;
    for (const [s, sg] of [['L', 1], ['R', -1]] as [string, number][]) {
      turn('clavicle' + s, 0, 0, 1, -sg * 0.06 * dark + sg * 0.05 * open);
      // how far each arm lifts out to the side, forward, and how much the elbow bends, when the day is won
      const [out, fwd, elbow, palm, fistK] =
        SIG === 'hero' ? [0.22, -0.05, 0.25, 0, 1]
        : SIG === 'machine' ? [0.42, -0.12, 0.7, 0.4, 1]
        : SIG === 'underdog' ? [2.35, -0.25, 0.55, 0.3, 1]
        : SIG === 'warrior' ? [0.06, 0, 0, 0, 0]
        : SIG === 'monk' ? [0.5, -0.3, 0.2, 1.25, 0]
        : [0.72, -0.32, 0.28, 1.25, 0];
      turn('clavicle' + s, 0, 0, 1, sg * (SIG === 'underdog' ? 0.25 : 0) * open + sg * 0.05 * most - sg * 0.03 * slow);
      turn('clavicle' + s, 1, 0, 0, 0.12 * roll * (s === 'L' ? 1 : 0.6));
      // underdog's quick fist pump on the right
      if (s === 'R' && pump) { turn('upperarm01R', 0, 0, 1, -0.55 * pump); turn('upperarm01R', 1, 0, 0, -0.55 * pump); turn('lowerarm01R', 1, 0, 0, -1.75 * pump); fist(pump, 'R'); }
      turn('upperarm01' + s, 0, 0, 1, sg * (0.04 + 0.16 * rise * (1 - open) + out * open + 0.09 * most) + sg * 0.02 * br);
      turn('upperarm01' + s, 1, 0, 0, -0.12 * rise + fwd * open - 0.32 * pray);
      turn('upperarm01' + s, 0, 0, 1, sg * 0.12 * pray);
      turn('lowerarm01' + s, 0, 0, 1, sg * (0.1 * rise + elbow * open));
      turn('lowerarm01' + s, 1, 0, 0, -1.45 * pray);
      turn('lowerarm01' + s, 0, 1, 0, -sg * 1.0 * pray);
      twist('lowerarm01' + s, -sg * (0.5 * rise + palm * open + 0.9 * pray));
      turn('wrist' + s, 0, 0, 1, sg * (0.1 * rise + 0.3 * open * (fistK ? 0 : 1)));
      fist(Math.max(fistK * open, (SIG === 'machine' || SIG === 'hero') ? most * 0.6 : 0, roll * 0.8), s);
    }
    const beat = (p.wings > 0.6 && !p.reduce ? Math.sin(p.time * 1.3) * 0.07 * (p.wings - 0.6) / 0.4 : 0) + flare * 0.06 + react(reacts);
    wings.forEach((w) => w.update(p.wings, p.time, beat));
    if (shut) eyes.forEach((e) => (e.visible = false));
  }
  /* the reactions playing now, added on top of the pose; returns how much they beat the phoenix's wings */
  const AX: Record<string, [number, number, number]> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  let shut = false;
  function react(list: { v: number; t: number; k: number; r?: Reaction }[]): number {
    let wing = 0; shut = false;
    for (const r of list) {
      const R = r.r ?? REACTIONS[id][r.v]; if (!R) continue;
      if (R.clip) playClip(R.clip, r.t * R.dur, R.dur, r.k);
      for (const mv of R.moves) {
        const amt = mv.a * shape(mv.s, r.t) * r.k; if (!amt) continue;
        if (mv.ax === 'wing') { wing += amt; continue; }
        if (mv.ax === 'shut') { if (Math.abs(amt) > 0.5) shut = true; continue; }
        if (mv.ax === 'fist') { for (const s of mv.b === '*' ? ['L', 'R'] : [mv.b]) fist(Math.min(1, Math.abs(amt)), s); continue; }
        const sides: [string, number][] = mv.b.includes('*') ? [[mv.b.replace('*', 'L'), 1], [mv.b.replace('*', 'R'), -1]] : [[mv.b, 1]];
        for (const [name, sg] of sides) {
          const ang = amt * (mv.m ? sg : 1);
          if (mv.ax === 'tw') twist(name, ang); else { const [x, y, z] = AX[mv.ax]; turn(name, x, y, z, ang); }
        }
      }
    }
    return wing;
  }
  /* a clip at `el` seconds into a reaction of `dur` seconds: slerped over the pose by its fade envelope */
  const _c1 = new THREE.Quaternion(), _c2 = new THREE.Quaternion(), _cv = new THREE.Vector3(), _cv2 = new THREE.Vector3();
  function playClip(ref: ClipRef, el: number, dur: number, k: number) {
    const c = CLIPS[ref.id]; if (!c) return;
    const len = (c.frames - 1) / c.fps, from = ref.from ?? 0, to = Math.min(len, ref.to ?? len), span = Math.max(1e-3, to - from);
    let sec = el * (ref.rate ?? 1); sec = ref.loop ? from + (sec % span) : Math.min(to, from + sec);
    const fade = ref.fade ?? 0.25, env = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    const w = k * (ref.k ?? 1) * env(el / fade) * (ref.hold ? 1 : env((dur - el) / fade)); if (w <= 0) return;
    const fr = sec * c.fps, i = Math.min(c.frames - 1, Math.floor(fr)), j = Math.min(c.frames - 1, i + 1), a = fr - i;
    const ref0 = Math.min(c.frames - 1, Math.round((ref.anchor === 'end' ? to : from) * c.fps));
    for (const name in c.bones) {
      const b = bones[name]; if (!b) continue; const v = c.bones[name];
      _c1.fromArray(v, i * 4).slerp(_c2.fromArray(v, j * 4), a);
      b.quaternion.slerp(_c1.premultiply(rest[name]), w);
    }
    if (hips && c.root.length) {
      // height as captured; across the floor only relative to where the clip starts, so it never jumps
      _cv.fromArray(c.root, i * 3).lerp(_cv2.fromArray(c.root, j * 3), a); _cv2.fromArray(c.root, ref0 * 3);
      hips.position.x += (_cv.x - _cv2.x) * w; hips.position.y += _cv.y * w; hips.position.z += (_cv.z - _cv2.z) * w;
    }
  }
  function glow(v: number) {
    glowMats.forEach(({ m, base }) => (m.emissiveIntensity = base * (0.6 + v)));
    wings.forEach((w) => (w.mat.emissiveIntensity = 0.5 * (0.6 + v)));
  }
  function dispose() {
    root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } });
  }
  pose({ time: 0, dark: 1, rise: 0, open: 0, headUp: 0, wings: 0 });
  // a hood up, and the same hood pulled back (swapped on the beat, under the arms that pull it)
  const hoodUp = root.getObjectByName('Hood'), hoodDown = root.getObjectByName('HoodDown');
  if (hoodDown) hoodDown.visible = false;
  function hood(down: boolean) { if (hoodUp && hoodDown) { hoodUp.visible = !down; hoodDown.visible = down; } }
  return { id, root, glow, pose, hood, dispose };
}

/* phoenix wings: three segments, ~80 feather cards rebuilt each frame from folded (0) to spread (1) */
function makeWing(root: THREE.Object3D, anchor: THREE.Bone, wingMat: THREE.MeshStandardMaterial, sg: number) {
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
  const mat = wingMat.clone(); mat.name = 'Wing';
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.frustumCulled = false;
  const grp = new THREE.Group(); anchor.add(grp);
  root.updateMatrixWorld(true);
  grp.matrixAutoUpdate = false; grp.matrix.copy(anchor.matrixWorld.clone().invert().multiply(root.matrixWorld)); grp.add(mesh);
  const rootP = new THREE.Vector3(sg * 0.07, 1.46, -0.12);
  const J = [0, 1, 2, 3].map(() => new THREE.Vector3()), D = [0, 1, 2].map(() => new THREE.Vector3());
  const d = new THREE.Vector3(), nv = new THREE.Vector3(), wv = new THREE.Vector3(), c = new THREE.Vector3(), ref = new THREE.Vector3(), tmp = new THREE.Vector3();
  function update(s: number, time: number, beat: number) {
    const e = s * s * (3 - 2 * s);
    J[0].copy(rootP);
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
