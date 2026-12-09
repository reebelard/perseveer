/**
 * Your character's body: one low-poly MakeHuman mesh (CC0) whose shape is worked out here from your sliders.
 *
 * The data (public/creator/body.*, built by the creator pipeline) is linear, so a look is exact and cheap:
 *   positions = base + sum(coefficient x delta), and the same for the skeleton's joints.
 * Macro sliders (gender, muscle, weight, height, proportions, ancestry) set 96 coefficients by MakeHuman's macro
 * weighting (linear blends between neighbouring macro targets; checked equal to MPFB's output in body.test.ts); face
 * and body sliders run -1..1 and are stored sparse.
 * The skeleton re-fits to every shape (bind matrices from the rest frames), so every clip plays on any body.
 */
import '../world/compat';
import * as THREE from 'three';

type DT = '<f4' | '<u2' | '|u1' | '<i2';
interface Meta {
  v: number; verts: number; split: number; tris: number;
  bones: { n: string; p: number; R: number[][] }[];
  layout: Record<string, [number, DT, number[]]>;
  targets: { n: string; q: number; s: boolean }[];
  macro: string[];
  sliders: { id: string; g: string; neg?: number; pos?: number }[];
}
export interface Body {
  meta: Meta;
  base: Float32Array; joints: Float32Array; weld: Uint16Array; uv: Float32Array; index: Uint16Array;
  skinIndex: Uint8Array; skinWeight: Uint8Array;
  /** per target: sparse vertex list (or null for dense), int16 deltas, scale; joint list and deltas */
  t: { i: Uint16Array | null; d: Int16Array; q: number; ji: Uint8Array; jd: Float32Array }[];
  macroIndex: Map<string, number>;
  slider: Map<string, { neg?: number; pos?: number; g: string }>;
}

export interface Macro { gender: number; muscle: number; weight: number; height: number; proportions: number; race: { african: number; asian: number; caucasian: number } }
/** A look's shape: the macros, and any face or body sliders (-1..1) that aren't zero. */
export interface Shape { macro: Macro; s: Record<string, number> }
export const DEFAULT_MACRO: Macro = { gender: 0.5, muscle: 0.5, weight: 0.5, height: 0.5, proportions: 0.5, race: { african: 1 / 3, asian: 1 / 3, caucasian: 1 / 3 } };

let loading: Promise<Body> | null = null;
export function loadBody(base = 'creator/'): Promise<Body> {
  return (loading ??= (async () => {
    const [meta, buf] = await Promise.all([fetch(base + 'body.json').then((r) => r.json() as Promise<Meta>), fetch(base + 'body.bin').then((r) => r.arrayBuffer())]);
    return unpack(meta, buf);
  })());
}
export function unpack(meta: Meta, buf: ArrayBuffer): Body {
  const view = (name: string) => {
    const [off, dt, shape] = meta.layout[name]; const n = shape.reduce((a, b) => a * b, 1);
    return dt === '<f4' ? new Float32Array(buf, off, n) : dt === '<u2' ? new Uint16Array(buf, off, n) : dt === '<i2' ? new Int16Array(buf, off, n) : new Uint8Array(buf, off, n);
  };
  const t = meta.targets.map((x, k) => ({ i: x.s ? (view(`t${k}i`) as Uint16Array) : null, d: view(`t${k}d`) as Int16Array, q: x.q, ji: view(`t${k}ji`) as Uint8Array, jd: view(`t${k}jd`) as Float32Array }));
  return {
    meta, t,
    base: view('base') as Float32Array, joints: view('joints') as Float32Array, weld: view('weld') as Uint16Array, uv: view('uv') as Float32Array,
    index: view('index') as Uint16Array, skinIndex: view('skinIndex') as Uint8Array, skinWeight: view('skinWeight') as Uint8Array,
    macroIndex: new Map(meta.macro.map((n, i) => [n, i])),
    slider: new Map(meta.sliders.map((s) => [s.id, { neg: s.neg, pos: s.pos, g: s.g }]))
  };
}

/* ------------------------------------------------------------------ MakeHuman's macro weighting: each macro value blends its two neighbouring
   target levels linearly, and a combined target's weight is the product of its parts' weights */
const PARTS: Record<string, { lowest: number; highest: number; low: string; high: string }[]> = {
  gender: [{ lowest: -0.01, highest: 1.01, low: 'female', high: 'male' }],
  muscle: [{ lowest: -0.01, highest: 0.49998, low: 'minmuscle', high: 'averagemuscle' }, { lowest: 0.49999, highest: 1.01, low: 'averagemuscle', high: 'maxmuscle' }],
  weight: [{ lowest: -0.01, highest: 0.49998, low: 'minweight', high: 'averageweight' }, { lowest: 0.49999, highest: 1.01, low: 'averageweight', high: 'maxweight' }],
  proportions: [{ lowest: -0.01, highest: 0.4999, low: 'uncommonproportions', high: '' }, { lowest: 0.5, highest: 1.01, low: '', high: 'idealproportions' }],
  height: [{ lowest: -0.01, highest: 0.49, low: 'minheight', high: '' }, { lowest: 0.51, highest: 1.01, low: '', high: 'maxheight' }]
};
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
function interp(name: keyof typeof PARTS, v: number): [string, number][] {
  const out: [string, number][] = [];
  for (const p of PARTS[name]) if (v > p.lowest && v < p.highest) {
    const pct = (v - p.lowest) / (p.highest - p.lowest);
    if (p.low) out.push([p.low, r4(1 - pct)]);
    if (p.high) out.push([p.high, r4(pct)]);
  }
  return out;
}
/** The macro targets and their weights for a body (always age 25), exactly as MakeHuman computes them. */
export function macroCoeffs(m: Macro): [string, number][] {
  const c: [string, number][] = [], g = interp('gender', m.gender), mu = interp('muscle', m.muscle), w = interp('weight', m.weight);
  const h = interp('height', m.height), p = interp('proportions', m.proportions), a = 'young';
  for (const [race, rv] of Object.entries(m.race)) if (rv > 0.0001) for (const [gn, gw] of g) c.push([`macrodetails/${race}-${gn}-${a}`, rv * gw]);
  for (const [gn, gw] of g) for (const [mn, mw] of mu) for (const [wn, ww] of w) {
    c.push([`macrodetails/universal-${gn}-${a}-${mn}-${wn}`, gw * mw * ww]);
    for (const [hn, hw] of h) c.push([`macrodetails/height/${gn}-${a}-${mn}-${wn}-${hn}`, gw * mw * ww * hw]);
    for (const [pn, pw] of p) c.push([`macrodetails/proportions/${gn}-${a}-${mn}-${wn}-${pn}`, gw * mw * ww * pw]);
  }
  return c.filter(([, x]) => x > 0.01);
}

/** Positions (welded, x y z per vertex) and joints (x y z per bone) for a shape. Feet rest on y = 0. */
export function shape(b: Body, s: Shape, v = new Float32Array(b.base.length), j = new Float32Array(b.joints.length)) {
  v.set(b.base); j.set(b.joints);
  const add = (ti: number, k: number) => {
    const t = b.t[ti], q = t.q * k;
    if (t.i) for (let n = 0; n < t.i.length; n++) { const o = t.i[n] * 3, e = n * 3; v[o] += t.d[e] * q; v[o + 1] += t.d[e + 1] * q; v[o + 2] += t.d[e + 2] * q; }
    else for (let n = 0; n < t.d.length; n++) v[n] += t.d[n] * q;
    for (let n = 0; n < t.ji.length; n++) { const o = t.ji[n] * 3, e = n * 3; j[o] += t.jd[e] * k; j[o + 1] += t.jd[e + 1] * k; j[o + 2] += t.jd[e + 2] * k; }
  };
  for (const [name, k] of macroCoeffs(s.macro)) { const ti = b.macroIndex.get(name); if (ti != null) add(ti, k); }
  for (const id in s.s) {
    const x = Math.max(-1, Math.min(1, s.s[id])), sl = b.slider.get(id); if (!sl || !x) continue;
    const ti = x > 0 ? sl.pos : sl.neg; if (ti != null) add(ti, Math.abs(x));
  }
  // stand on the floor: the lowest point of the body at y = 0
  let lo = Infinity; for (let n = 1; n < v.length; n += 3) lo = Math.min(lo, v[n]);
  for (let n = 1; n < v.length; n += 3) v[n] -= lo;
  for (let n = 1; n < j.length; n += 3) j[n] -= lo;
  return { v, j };
}

/* ------------------------------------------------------------------ the skinned mesh */
export interface BodyMesh {
  root: THREE.Group; mesh: THREE.SkinnedMesh; bones: THREE.Bone[];
  /** change the body's shape (and refit the skeleton) in place; the rest of the scene keeps its references */
  reshape: (s: Shape) => void;
  /** the root bone's rest position (the app's posing resets the hips to it each frame) */
  hipsRest: THREE.Vector3;
  /** the current shape: welded vertex positions and joints (pieces are fitted from these) */
  welded: Float32Array; joints: Float32Array;
}
export function bodyMesh(b: Body, s: Shape, material: THREE.Material): BodyMesh {
  const n = b.meta.split, B = b.meta.bones.length;
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), nrm = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  const si = new Uint16Array(n * 4), sw = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) { const w = b.weld[k]; for (let c = 0; c < 4; c++) { si[k * 4 + c] = b.skinIndex[w * 4 + c]; sw[k * 4 + c] = b.skinWeight[w * 4 + c]; } }
  geo.setAttribute('position', pos); geo.setAttribute('normal', nrm);
  geo.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(sw, 4, true));
  geo.setIndex(new THREE.BufferAttribute(b.index, 1));
  // bones: rest frames are fixed (Aura's orientations), positions follow the body
  const Rw = b.meta.bones.map((x) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(
    x.R[0][0], x.R[0][1], x.R[0][2], 0, x.R[1][0], x.R[1][1], x.R[1][2], 0, x.R[2][0], x.R[2][1], x.R[2][2], 0, 0, 0, 0, 1)));
  const bones = b.meta.bones.map((x) => { const bn = new THREE.Bone(); bn.name = x.n; return bn; });
  const root = new THREE.Group(); root.name = 'Me';
  b.meta.bones.forEach((x, i) => {
    const p = x.p; (p >= 0 ? bones[p] : root).add(bones[i]);
    bones[i].quaternion.copy(p >= 0 ? Rw[p].clone().invert().multiply(Rw[i]) : Rw[i]);
  });
  const inverses = bones.map(() => new THREE.Matrix4());
  const skel = new THREE.Skeleton(bones, inverses);
  const mesh = new THREE.SkinnedMesh(geo, material); mesh.name = 'Body'; mesh.frustumCulled = false;
  root.add(mesh);
  const welded = new Float32Array(b.base.length), joints = new Float32Array(b.joints.length), wn = new Float32Array(b.base.length);
  const hipsRest = new THREE.Vector3();
  const _p = new THREE.Vector3(), _pp = new THREE.Vector3(), _iq = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1);
  function reshape(sh: Shape) {
    shape(b, sh, welded, joints);
    // normals on the welded mesh, so seams don't show
    wn.fill(0); const ix = b.index, wl = b.weld;
    for (let f = 0; f < ix.length; f += 3) {
      const a = wl[ix[f]] * 3, c = wl[ix[f + 1]] * 3, d = wl[ix[f + 2]] * 3;
      const ux = welded[c] - welded[a], uy = welded[c + 1] - welded[a + 1], uz = welded[c + 2] - welded[a + 2];
      const vx = welded[d] - welded[a], vy = welded[d + 1] - welded[a + 1], vz = welded[d + 2] - welded[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const o of [a, c, d]) { wn[o] += nx; wn[o + 1] += ny; wn[o + 2] += nz; }
    }
    const P = pos.array as Float32Array, N = nrm.array as Float32Array;
    for (let k = 0; k < n; k++) {
      const o = wl[k] * 3, e = k * 3; P[e] = welded[o]; P[e + 1] = welded[o + 1]; P[e + 2] = welded[o + 2];
      const l = Math.hypot(wn[o], wn[o + 1], wn[o + 2]) || 1; N[e] = wn[o] / l; N[e + 1] = wn[o + 1] / l; N[e + 2] = wn[o + 2] / l;
    }
    pos.needsUpdate = true; nrm.needsUpdate = true; geo.computeBoundingSphere();
    // the skeleton re-fitted: local positions from the new joints, bind matrices from the rest frames
    for (let i = 0; i < B; i++) {
      const p = b.meta.bones[i].p; _p.fromArray(joints, i * 3);
      if (p >= 0) { _pp.fromArray(joints, p * 3); bones[i].position.copy(_p.sub(_pp).applyQuaternion(_iq.copy(Rw[p]).invert())); }
      else bones[i].position.copy(_p);
      inverses[i].compose(_pp.fromArray(joints, i * 3), Rw[i], _one).invert();
    }
    hipsRest.copy(bones[0].position);
  }
  reshape(s);
  mesh.bind(skel, new THREE.Matrix4());
  return { root, mesh, bones, reshape, hipsRest, welded, joints };
}
