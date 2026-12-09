/**
 * Your face's shape from photos: the creator's face sliders set so the character's face lands on the 478 points
 * MediaPipe finds in each photo. Runs on the device, in well under a second.
 *
 * Each landmark has a fixed place on the body (facemap.json: a triangle and barycentric weights), so its position is
 * linear in the sliders: M(w) = M0 + sum(w_k D_k). MediaPipe's points slide over a face as it turns (the outline
 * follows the silhouette), so the map has a place per head angle, and a photo uses the blend of the two angles nearest
 * its own. For each photo the pose (scale, rotation, shift) comes from the points' x and y; with the poses fixed, the
 * sliders are a bounded least squares in the photos' planes (each slider's two directions are separate non-negative
 * unknowns, held near zero by a small ridge); the two steps alternate a few times.
 */
import { shape, type Body, type Shape } from '../body';
import { GROUPS } from '../look';

type Place = [number, number, number, number, number, number] | null;
export interface FaceMap { n: number; yaws: number[]; maps: Place[][] }
/** One photo's landmarks, in pixels: x right, y down, z (MediaPipe's depth guess, smaller is nearer). */
export interface PhotoPoints { lm: number[][]; w: number; h: number }
/**
 * A photo's pose: model point m lands at s * R m + t (x right, y up, in pixels; the photo's y runs down, so flip it),
 * then, for the camera's perspective, moves away from the photo's middle by 1 / (1 - ((R m).z - zc) * s / f).
 */
export interface Pose { s: number; R: number[]; t: number[]; yaw: number; f?: number; zc?: number }
export interface Fit { s: Record<string, number>; poses: Pose[]; before: number; after: number }

const FACE = GROUPS.filter((g) => g.focus === 'face').flatMap((g) => g.sliders);
/** MediaPipe's face outline: it follows the silhouette and the hairline, so it counts for less */
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

/* ------------------------------------------------------------------ landmarks on the body */
/** landmark positions for one map on a body of welded positions v (x y z per landmark) */
export function landmarks(map: Place[], v: ArrayLike<number>, out = new Float64Array(map.length * 3)) {
  map.forEach((m, i) => {
    if (!m) return; const [a, b, c, u, w, x] = m;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = v[a * 3 + k] * u + v[b * 3 + k] * w + v[c * 3 + k] * x;
  });
  return out;
}
/** a target's move of each welded vertex it touches, as a dense array (zero elsewhere) */
function targetMove(b: Body, ti: number, nv: number) {
  const t = b.t[ti], d = new Float64Array(nv * 3);
  if (t.i) for (let n = 0; n < t.i.length; n++) for (let k = 0; k < 3; k++) d[t.i[n] * 3 + k] = t.d[n * 3 + k] * t.q;
  return d;
}
/** the two maps either side of a head angle, and how far between them */
function between(fm: FaceMap, yaw: number): [number, number, number] {
  const y = fm.yaws, c = Math.min(y[y.length - 1], Math.max(y[0], yaw));
  let a = 0; while (a < y.length - 2 && y[a + 1] < c) a++;
  return [a, a + 1, (c - y[a]) / (y[a + 1] - y[a])];
}

/* ------------------------------------------------------------------ pose */
type M3 = number[];   // row-major 3x3
const mulv = (R: M3, x: number, y: number, z: number): [number, number, number] => [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
/** the rotation nearest a 3x3 matrix (polar decomposition by Newton iteration) */
function nearestRotation(A: M3): M3 {
  let X = A.slice();
  for (let it = 0; it < 40; it++) {
    const [a, b, c, d, e, f, g, h, i] = X, det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    if (Math.abs(det) < 1e-12) break;
    const inv = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det];
    const next = X.map((x, k) => 0.5 * (x + inv[(k % 3) * 3 + Math.floor(k / 3)]));
    const diff = next.reduce((s, x, k) => s + Math.abs(x - X[k]), 0); X = next; if (diff < 1e-10) break;
  }
  return X;
}
/** similarity (s, R, t) taking model points M to photo points P, weighted (Umeyama) */
export function similarity(M: Float64Array, P: Float64Array, wt: ArrayLike<number>) {
  let W = 0; const cm = [0, 0, 0], cp = [0, 0, 0];
  for (let i = 0; i < wt.length; i++) { const w = wt[i]; if (!w) continue; W += w; for (let k = 0; k < 3; k++) { cm[k] += w * M[i * 3 + k]; cp[k] += w * P[i * 3 + k]; } }
  for (let k = 0; k < 3; k++) { cm[k] /= W; cp[k] /= W; }
  const C = new Array(9).fill(0); let vm = 0;
  for (let i = 0; i < wt.length; i++) {
    const w = wt[i]; if (!w) continue;
    const m = [M[i * 3] - cm[0], M[i * 3 + 1] - cm[1], M[i * 3 + 2] - cm[2]], p = [P[i * 3] - cp[0], P[i * 3 + 1] - cp[1], P[i * 3 + 2] - cp[2]];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r * 3 + c] += w * p[r] * m[c];
    vm += w * (m[0] * m[0] + m[1] * m[1] + m[2] * m[2]);
  }
  const R = nearestRotation(C);
  let tr = 0; for (let k = 0; k < 9; k++) tr += R[k] * C[k];
  const s = tr / vm, rc = mulv(R, cm[0], cm[1], cm[2]);
  return { s, R, t: [cp[0] - s * rc[0], cp[1] - s * rc[1], cp[2] - s * rc[2]] };
}
/**
 * The pose of the model in a photo, from the photo's x and y only. MediaPipe's depth is its own canonical face's, not
 * this person's, and trusting it skews the rotation; so the photo's depth is filled in from the model as posed and the
 * similarity solved again, until it settles (orthographic Procrustes by alternation).
 */
export function pose2d(M: Float64Array, P: Float64Array, wt: ArrayLike<number>, iters = 12): Pose {
  let ps = similarity(M, P, wt);
  const Q = new Float64Array(P);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < wt.length; i++) Q[i * 3 + 2] = ps.s * mulv(ps.R, M[i * 3], M[i * 3 + 1], M[i * 3 + 2])[2] + ps.t[2];
    ps = similarity(M, Q, wt);
  }
  return { ...ps, yaw: Math.atan2(ps.R[2], ps.R[8]) };
}
/** how squarely each landmark faces the camera in a pose (0 at a grazing angle or turned away, 1 facing it) */
export function facing(map: Place[], v: ArrayLike<number>, R: M3, out = new Float64Array(map.length)) {
  map.forEach((m, i) => {
    if (!m) { out[i] = 0; return; }
    const [a, b, c] = m;
    const ux = v[b * 3] - v[a * 3], uy = v[b * 3 + 1] - v[a * 3 + 1], uz = v[b * 3 + 2] - v[a * 3 + 2];
    const wx = v[c * 3] - v[a * 3], wy = v[c * 3 + 1] - v[a * 3 + 1], wz = v[c * 3 + 2] - v[a * 3 + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
    // the camera looks down -z (the photo's depth axis points at the viewer)
    const z = (R[6] * nx + R[7] * ny + R[8] * nz) / l;
    out[i] = Math.min(1, Math.max(0, (z - 0.2) / 0.4));
  });
  return out;
}

/* ------------------------------------------------------------------ the fit */
/**
 * Fit the face sliders to photos. `base` is the look's shape: its macros and body sliders are kept, its face sliders
 * are replaced. Returns the face sliders (merged into the base's others), each photo's pose, and the mean landmark
 * error in the photos' planes before and after, in metres on the model.
 */
export function fitFace(b: Body, fm: FaceMap, base: Shape, photos: PhotoPoints[], opts: { iterations?: number; lambda?: number; start?: Record<string, number>; weights?: ArrayLike<number>; focal?: number } = {}): Fit {
  const n = fm.n, iters = opts.iterations ?? 6;
  const weights = opts.weights ?? (() => { const w = new Float64Array(n).fill(1); OVAL.forEach((i) => (w[i] = 0.3)); return w; })();
  const faceIds = new Set(FACE.map((d) => d.id)), keep: Record<string, number> = {};
  for (const k in base.s) if (!faceIds.has(k)) keep[k] = base.s[k];
  const v0 = shape(b, { macro: base.macro, s: keep }).v, nv = v0.length / 3;
  const M0 = fm.maps.map((m) => landmarks(m, v0));
  // the unknowns: each face slider's two directions, with their moves of the body and of every map's landmarks
  const vars: { id: string; sign: 1 | -1; ub: number; dv: Float64Array; D: Float64Array[] }[] = [];
  for (const d of FACE) {
    const sl = b.slider.get(d.id); if (!sl) continue;
    for (const [sign, ti, ub] of [[1, sl.pos, d.max], [-1, sl.neg, -d.min]] as [1 | -1, number | undefined, number][]) {
      if (ti == null || ub <= 0) continue;
      const dv = targetMove(b, ti, nv), D = fm.maps.map((m) => landmarks(m, dv));
      if (D.some((x) => x.some((y) => y !== 0))) vars.push({ id: d.id, sign, ub, dv, D });
    }
  }
  const V = vars.length, x = new Float64Array(V);
  if (opts.start) vars.forEach((vr, j) => { const w = (opts.start![vr.id] ?? 0) * vr.sign; if (w > 0) x[j] = Math.min(vr.ub, w); });
  // photo points in a y-up frame with depth toward the viewer (MediaPipe: y down, z smaller nearer)
  const P0 = photos.map((ph) => { const a = new Float64Array(n * 3); ph.lm.forEach((p, i) => { a[i * 3] = p[0]; a[i * 3 + 1] = -p[1]; a[i * 3 + 2] = -(p[2] ?? 0); }); return a; });
  const P = P0.map((a) => new Float64Array(a));
  /**
   * A photo is a perspective view: what's nearer the camera is bigger. Each point is moved to where a distant camera
   * would have seen it, given the model's depth there and the camera's focal length in pixels (0 turns this off).
   * Repeated as the pose and shape settle. The focal length isn't in the photo: a phone's is about 0.8 x the long
   * side, but MediaPipe's points already undo some of the perspective (on test renders, the best setting was 1.36 x
   * the true focal length), so 1.1.
   */
  const focal = opts.focal ?? 1.1;
  const flatten = (pi: number, pose: Pose, M: Float64Array, valid: Float64Array) => {
    const ph = photos[pi], f = focal * Math.max(ph.w, ph.h), cx = ph.w / 2, cy = -ph.h / 2, src = P0[pi], dst = P[pi];
    if (!f) return;
    const { s, R } = pose; let zc = 0, wn = 0;
    for (let i = 0; i < n; i++) if (valid[i]) { zc += R[6] * M[i * 3] + R[7] * M[i * 3 + 1] + R[8] * M[i * 3 + 2]; wn++; }
    zc /= wn || 1; pose.f = f; pose.zc = zc;
    for (let i = 0; i < n; i++) {
      // depth toward the camera from the face's middle, in pixels at the face's distance, over the focal length
      const k = 1 - ((R[6] * M[i * 3] + R[7] * M[i * 3 + 1] + R[8] * M[i * 3 + 2] - zc) * s) / f;
      dst[i * 3] = cx + (src[i * 3] - cx) * k; dst[i * 3 + 1] = cy + (src[i * 3 + 1] - cy) * k;
    }
  };
  const body = () => { const v = new Float64Array(v0); for (let j = 0; j < V; j++) if (x[j]) { const d = vars[j].dv, k = x[j]; for (let i = 0; i < v.length; i++) v[i] += k * d[i]; } return v; };
  // a view: the photo's blend of maps, its base landmarks and slider moves, its pose and each landmark's weight
  type View = { M0: Float64Array; D: Float64Array[]; pose: Pose; wt: Float64Array };
  const blend = (A: Float64Array, B: Float64Array, t: number) => { const o = new Float64Array(A.length); for (let i = 0; i < o.length; i++) o[i] = A[i] + (B[i] - A[i]) * t; return o; };
  const view = (pi: number, yaw: number, v: Float64Array, Rprev?: M3): View => {
    const [a, c, t] = between(fm, yaw), near = t < 0.5 ? a : c;
    const m0 = blend(M0[a], M0[c], t), D = vars.map((vr) => blend(vr.D[a], vr.D[c], t));
    const M = new Float64Array(m0); for (let j = 0; j < V; j++) if (x[j]) { const d = D[j], k = x[j]; for (let i = 0; i < M.length; i++) M[i] += k * d[i]; }
    const valid = new Float64Array(n); for (let i = 0; i < n; i++) valid[i] = fm.maps[a][i] && fm.maps[c][i] ? 1 : 0;
    let pose = pose2d(M, P[pi], valid);
    flatten(pi, pose, M, valid); pose = pose2d(M, P[pi], valid);
    const wt = facing(fm.maps[near], v, Rprev ?? pose.R); for (let i = 0; i < n; i++) wt[i] *= valid[i] * weights[i];
    pose = pose2d(M, P[pi], wt); flatten(pi, pose, M, valid);
    const zc = pose.zc, f = pose.f; pose = pose2d(M, P[pi], wt); pose.zc = zc; pose.f = f;
    return { M0: m0, D, pose, wt };
  };
  const residual = (vw: View, pi: number) => {
    const { s, R, t } = vw.pose; let e = 0, w = 0;
    for (let i = 0; i < n; i++) {
      if (!vw.wt[i]) continue;
      let mx = vw.M0[i * 3], my = vw.M0[i * 3 + 1], mz = vw.M0[i * 3 + 2];
      for (let j = 0; j < V; j++) if (x[j]) { mx += x[j] * vw.D[j][i * 3]; my += x[j] * vw.D[j][i * 3 + 1]; mz += x[j] * vw.D[j][i * 3 + 2]; }
      const q = mulv(R, mx, my, mz);
      e += vw.wt[i] * Math.hypot(P[pi][i * 3] - s * q[0] - t[0], P[pi][i * 3 + 1] - s * q[1] - t[1]) / s; w += vw.wt[i];
    }
    return e / w;
  };
  // first poses from the front map, then each photo settles on its own angle
  let v = body();
  let views = P.map((_, pi) => view(pi, 0, v));
  views = views.map((vw, pi) => view(pi, vw.pose.yaw, v));
  const before = views.reduce((s, vw, pi) => s + residual(vw, pi), 0) / views.length;
  for (let it = 0; it < iters; it++) {
    // normal equations in the photos' planes: (J^T W J + lambda I) x = J^T W r, with 0 <= x <= ub
    const G = new Float64Array(V * V), g = new Float64Array(V), J = new Float64Array(V * 2);
    views.forEach((vw, pi) => {
      const { s, R, t } = vw.pose;
      for (let i = 0; i < n; i++) {
        const w = vw.wt[i]; if (!w) continue;
        const q = mulv(R, vw.M0[i * 3], vw.M0[i * 3 + 1], vw.M0[i * 3 + 2]);
        const rx = (P[pi][i * 3] - t[0]) / s - q[0], ry = (P[pi][i * 3 + 1] - t[1]) / s - q[1];
        for (let j = 0; j < V; j++) {
          const D = vw.D[j], dx = D[i * 3], dy = D[i * 3 + 1], dz = D[i * 3 + 2];
          J[j * 2] = R[0] * dx + R[1] * dy + R[2] * dz; J[j * 2 + 1] = R[3] * dx + R[4] * dy + R[5] * dz;
        }
        for (let a = 0; a < V; a++) {
          const ja = J[a * 2], jb = J[a * 2 + 1]; if (!ja && !jb) continue;
          g[a] += w * (ja * rx + jb * ry);
          for (let c = a; c < V; c++) G[a * V + c] += w * (ja * J[c * 2] + jb * J[c * 2 + 1]);
        }
      }
    });
    for (let a = 0; a < V; a++) for (let c = 0; c < a; c++) G[a * V + c] = G[c * V + a];
    let diag = 0; for (let a = 0; a < V; a++) diag += G[a * V + a];
    // MediaPipe's points sit a millimetre or two off the true face (tested on rendered faces), so a firm ridge keeps the
    // sliders from chasing that noise; 0.5 recovered the most of the true shape on the test faces
    const lam = (opts.lambda ?? 0.5) * diag / V;
    for (let a = 0; a < V; a++) G[a * V + a] += lam;
    // projected Gauss-Seidel, from the last answer
    for (let sweep = 0; sweep < 400; sweep++) {
      let moved = 0;
      for (let a = 0; a < V; a++) {
        let r = g[a]; for (let c = 0; c < V; c++) if (c !== a) r -= G[a * V + c] * x[c];
        const nx = Math.min(vars[a].ub, Math.max(0, r / G[a * V + a])); moved += Math.abs(nx - x[a]); x[a] = nx;
      }
      if (moved < 1e-7) break;
    }
    v = body();
    views = views.map((vw, pi) => view(pi, vw.pose.yaw, v, vw.pose.R));
  }
  const after = views.reduce((s, vw, pi) => s + residual(vw, pi), 0) / views.length;
  const s: Record<string, number> = { ...keep };
  vars.forEach((vr, j) => { if (x[j] > 1e-4) s[vr.id] = (s[vr.id] ?? 0) + vr.sign * x[j]; });
  for (const k in s) if (faceIds.has(k) && Math.abs(s[k]) < 0.01) delete s[k];
  return { s, poses: views.map((vw) => vw.pose), before, after };
}
