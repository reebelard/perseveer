/** Live feathered wings: ~80 feather cards per wing rebuilt each frame from folded (0) to spread (1). */
import * as THREE from 'three';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export type Wing = { update: (s: number, t: number, beat: number) => void; mat: THREE.MeshStandardMaterial };
/* wing: three segments, ~80 feather cards rebuilt each frame from folded (0) to spread (1) */
export function makeWing(sg: number, anchor: THREE.Bone, owner: THREE.Object3D, baseMat: THREE.MeshStandardMaterial): Wing {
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
  const mat = baseMat.clone(); mat.name = 'Wing';
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.frustumCulled = false;
  const grp = new THREE.Group(); anchor.add(grp);
  grp.matrixAutoUpdate = false; grp.matrix.copy(anchor.matrixWorld.clone().invert().multiply(owner.matrixWorld)); grp.add(mesh);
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

