/**
 * Your skin from photos: each photo projected onto the fitted face and drawn into the skin texture's layout, then
 * evened out so the game's own light does the shading. Runs on the device (WebGL to draw, a few blurs on the CPU).
 *
 * Each body vertex lands somewhere in each photo (its pose from the fit). The body is drawn flat in its texture layout,
 * sampling the photo there, weighted by how squarely the skin faces that photo's camera and by being inside the face
 * outline MediaPipe found (feathered). The photos are blended, the broad shading of the room is divided out (keeping
 * brows, lips, eyes, freckles and stubble), and the skin's own baked shade is put back. The result is a patch with a
 * soft alpha edge, drawn over whichever skin base the look uses.
 */
import '../../world/compat';
import * as THREE from 'three';
import { shape, type Body, type Shape } from '../body';
import { toneColor } from '../skin';
import type { Pose } from './fit';
import type { FacePatch } from '../look';

export interface Photo { img: HTMLCanvasElement; lm: number[][] }
/** the skin texture's size with a face patch (the bases are 512; the face gets twice the detail) */
export const SIZE = 1024;

/** MediaPipe's face outline, in order around the face */
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
/** points in the middle of each cheek, for the skin's colour */
const CHEEKS = [50, 280, 205, 425, 123, 352];

const lin = (c: number) => Math.pow(c / 255, 2.2), srgb = (c: number) => 255 * Math.pow(Math.max(0, Math.min(1, c)), 1 / 2.2);
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** signed distance from a point to a polygon (positive inside), in the polygon's units */
function inside(poly: number[][], x: number, y: number) {
  let inn = false, d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inn = !inn;
    const ex = xj - xi, ey = yj - yi, t = Math.max(0, Math.min(1, ((x - xi) * ex + (y - yi) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(x - xi - t * ex, y - yi - t * ey));
  }
  return inn ? d : -d;
}

/** a separable box blur, three times (close to a Gaussian of the given sigma), on a planar float image */
function blur(src: Float32Array, w: number, h: number, sigma: number) {
  const r = Math.max(1, Math.round(sigma * 0.9)), out = new Float32Array(src), tmp = new Float32Array(src.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {            // rows
      let acc = 0; const row = y * w;
      for (let x = -r; x <= r; x++) acc += out[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) { tmp[row + x] = acc / (2 * r + 1); acc += out[row + Math.min(w - 1, x + r + 1)] - out[row + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < w; x++) {            // columns
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) { out[y * w + x] = acc / (2 * r + 1); acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
    }
  }
  return out;
}

/** the skin tone and undertone nearest a colour (sRGB 0..255), on the creator's own sliders */
export function nearestTone(rgb: number[]) {
  let best = { tone: 0.4, under: 0, d: Infinity }; const c = new THREE.Color();
  for (let t = 0; t <= 1.0001; t += 0.02) for (let u = -1; u <= 1.0001; u += 0.1) {
    toneColor(t, u, c).convertLinearToSRGB();
    const d = (c.r * 255 - rgb[0]) ** 2 * 0.3 + (c.g * 255 - rgb[1]) ** 2 * 0.59 + (c.b * 255 - rgb[2]) ** 2 * 0.11;
    if (d < best.d) best = { tone: +t.toFixed(2), under: +u.toFixed(1), d };
  }
  return { tone: best.tone, under: best.under };
}

/** mean colour of a photo around some landmarks (sRGB 0..255), within r pixels */
function sample(img: HTMLCanvasElement, lm: number[][], ids: number[], r: number) {
  const ctx = img.getContext('2d', { willReadFrequently: true })!; const sum = [0, 0, 0]; let n = 0;
  for (const i of ids) {
    const x0 = Math.round(lm[i][0] - r), y0 = Math.round(lm[i][1] - r), s = Math.max(1, Math.round(2 * r));
    const d = ctx.getImageData(Math.max(0, x0), Math.max(0, y0), s, s).data;
    for (let k = 0; k < d.length; k += 4) { sum[0] += d[k]; sum[1] += d[k + 1]; sum[2] += d[k + 2]; n++; }
  }
  return sum.map((v) => v / Math.max(1, n));
}

/** iris colours (sRGB): each iris texture's median iris pixel */
const IRISES: Record<string, number[]> = {
  brown: [80, 33, 28], brownlight: [122, 95, 56], green: [71, 100, 65], bluegreen: [109, 131, 123], blue: [61, 96, 105],
  lightblue: [101, 127, 127], deepblue: [70, 69, 97], grey: [126, 128, 120], ice: [119, 131, 119]
};
/** the iris colour nearest what the front photo shows (MediaPipe's iris points: 468 and 473 are the centres) */
export function irisFrom(photo: Photo) {
  const lm = photo.lm; if (lm.length < 478) return null;
  const r = Math.hypot(lm[469][0] - lm[471][0], lm[469][1] - lm[471][1]) / 2;
  if (!(r > 2)) return null;
  // the ring between pupil and edge: skip the darkest (pupil, lashes) and brightest (highlights) pixels
  const ctx = photo.img.getContext('2d', { willReadFrequently: true })!, px: number[][] = [];
  for (const c of [468, 473]) {
    const x0 = Math.round(lm[c][0] - r), y0 = Math.round(lm[c][1] - r), s = Math.max(2, Math.round(2 * r)), d = ctx.getImageData(x0, y0, s, s).data;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const q = Math.hypot(x - s / 2, y - s / 2) / (s / 2); if (q > 0.45 && q < 0.9) { const k = (y * s + x) * 4; px.push([d[k], d[k + 1], d[k + 2]]); } }
  }
  if (px.length < 8) return null;
  px.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const mid = px.slice(Math.floor(px.length * 0.25), Math.ceil(px.length * 0.8)), m = [0, 1, 2].map((k) => mid.reduce((s, p) => s + p[k], 0) / mid.length);
  // compare hue and lightness separately: a photo's eyes are darker than the textures
  const norm = (c: number[]) => { const l = (c[0] + c[1] + c[2]) / 3 || 1; return [c[0] / l, c[1] / l, c[2] / l, l / 128]; };
  const q = norm(m); let best = 'brown', bd = Infinity;
  for (const [id, c] of Object.entries(IRISES)) { const p = norm(c), d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 + 0.15 * (p[3] - q[3]) ** 2; if (d < bd) { bd = d; best = id; } }
  return best;
}

/**
 * Bake a face patch. `fitted` is the shape the photos were fitted to, `poses` the fit's pose for each photo (in the same
 * order), `baseSkin` the URL of the look's skin base (its broad shade is kept under the photo's detail).
 */
export async function bakeFace(b: Body, fitted: Shape, photos: Photo[], poses: Pose[], baseSkin: string): Promise<{ patch: FacePatch; tone: number; under: number }> {
  const v = shape(b, fitted).v, nv = v.length / 3, ns = b.weld.length;
  // welded vertex normals, from the triangles
  const nrm = new Float32Array(nv * 3), I = b.index;
  for (let t = 0; t < I.length; t += 3) {
    const a = b.weld[I[t]], c = b.weld[I[t + 1]], d = b.weld[I[t + 2]];
    const ux = v[c * 3] - v[a * 3], uy = v[c * 3 + 1] - v[a * 3 + 1], uz = v[c * 3 + 2] - v[a * 3 + 2], wx = v[d * 3] - v[a * 3], wy = v[d * 3 + 1] - v[a * 3 + 1], wz = v[d * 3 + 2] - v[a * 3 + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    for (const k of [a, c, d]) { nrm[k * 3] += nx; nrm[k * 3 + 1] += ny; nrm[k * 3 + 2] += nz; }
  }
  // per photo: where each vertex lands, and how much that photo is trusted there
  const views = photos.map((ph, k) => {
    const { s, R, t, f, zc = 0 } = poses[k], W = ph.img.width, H = ph.img.height;
    const oval = OVAL.map((i) => [ph.lm[i][0], ph.lm[i][1]]);
    const xs = oval.map((p) => p[0]), faceW = Math.max(...xs) - Math.min(...xs), feather = faceW * 0.12;
    const at = new Float32Array(nv * 2), wt = new Float32Array(nv);
    // the front photo leads; a turned photo fills the cheek facing it
    const lead = Math.abs(poses[k].yaw) < 0.25 ? 1 : 0.6;
    for (let i = 0; i < nv; i++) {
      const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
      // where a distant camera would see it, then the camera's own perspective (see Pose)
      let px = s * (R[0] * x + R[1] * y + R[2] * z) + t[0], py = -(s * (R[3] * x + R[4] * y + R[5] * z) + t[1]);
      if (f) { const k = 1 - ((R[6] * x + R[7] * y + R[8] * z - zc) * s) / f; px = W / 2 + (px - W / 2) / k; py = H / 2 + (py - H / 2) / k; }
      at[i * 2] = px / W; at[i * 2 + 1] = 1 - py / H;
      const l = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1;
      const face = (R[6] * nrm[i * 3] + R[7] * nrm[i * 3 + 1] + R[8] * nrm[i * 3 + 2]) / l;
      wt[i] = lead * smooth(0.3, 0.75, face) ** 1.5 * smooth(0, feather, inside(oval, px, py));
    }
    return { at, wt };
  });

  // only the face's own piece of the texture layout: the inside of the mouth and nostrils sit in other pieces, and they
  // face the camera too. The pieces are the texture layout's connected parts; the face's is the one holding the vertex
  // the photos trust most.
  const parent = new Int32Array(ns).map((_, i) => i), root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let t = 0; t < I.length; t += 3) for (const [a, c] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]]]) { const ra = root(a), rc = root(c); if (ra !== rc) parent[ra] = rc; }
  let seed = 0, best = -1;
  for (let s = 0; s < ns; s++) { const i = b.weld[s], w = views.reduce((acc, vw) => acc + vw.wt[i], 0); if (w > best) { best = w; seed = s; } }
  const island = root(seed), onFace = (s: number) => root(s) === island;

  // draw each photo into the texture layout
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: false });
  renderer.setPixelRatio(1); renderer.setSize(8, 8, false);
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.UnsignedByteType, depthBuffer: false });
  const geo = new THREE.BufferGeometry(), uvPos = new Float32Array(ns * 3);
  for (let s = 0; s < ns; s++) { uvPos[s * 3] = b.uv[s * 2] * 2 - 1; uvPos[s * 3 + 1] = b.uv[s * 2 + 1] * 2 - 1; }
  geo.setAttribute('position', new THREE.BufferAttribute(uvPos, 3)); geo.setIndex(new THREE.BufferAttribute(b.index, 1));
  const at = new THREE.BufferAttribute(new Float32Array(ns * 2), 2), wa = new THREE.BufferAttribute(new Float32Array(ns), 1);
  geo.setAttribute('at', at); geo.setAttribute('w', wa);
  const mat = new THREE.ShaderMaterial({
    uniforms: { photo: { value: null } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'attribute vec2 at; attribute float w; varying vec2 vAt; varying float vW; void main() { vAt = at; vW = w; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D photo; varying vec2 vAt; varying float vW; void main() { gl_FragColor = vec4(texture2D(photo, vAt).rgb, vW); }'
  });
  const scene = new THREE.Scene(), cam = new THREE.Camera(), mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
  // the patch's extent: every texture pixel any photo reaches, with a margin
  let x0 = SIZE, y0 = SIZE, x1 = 0, y1 = 0;
  for (let s = 0; s < ns; s++) {
    if (!onFace(s) || !views.some((vw) => vw.wt[b.weld[s]] > 0)) continue;
    const px = b.uv[s * 2] * SIZE, py = (1 - b.uv[s * 2 + 1]) * SIZE;
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
  }
  x0 = Math.max(0, Math.floor(x0) - 8); y0 = Math.max(0, Math.floor(y0) - 8); x1 = Math.min(SIZE, Math.ceil(x1) + 8); y1 = Math.min(SIZE, Math.ceil(y1) + 8);
  const w = x1 - x0, h = y1 - y0, np = w * h;
  const reads: Uint8Array[] = [];
  for (let k = 0; k < photos.length; k++) {
    for (let s = 0; s < ns; s++) { const i = b.weld[s]; at.array[s * 2] = views[k].at[i * 2]; at.array[s * 2 + 1] = views[k].at[i * 2 + 1]; wa.array[s] = onFace(s) ? views[k].wt[i] : 0; }
    at.needsUpdate = true; wa.needsUpdate = true;
    const tex = new THREE.CanvasTexture(photos[k].img); tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    mat.uniforms.photo.value = tex;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    // the render target's rows run bottom up; the patch's run top down
    const buf = new Uint8Array(np * 4); renderer.readRenderTargetPixels(rt, x0, SIZE - y1, w, h, buf); reads.push(buf);
    tex.dispose();
  }
  renderer.setRenderTarget(null); rt.dispose(); geo.dispose(); mat.dispose(); renderer.dispose(); renderer.forceContextLoss();

  // blend the photos (linear light), and the patch's alpha
  const C = [new Float32Array(np), new Float32Array(np), new Float32Array(np)], A = new Float32Array(np);
  for (let p = 0; p < np; p++) {
    const row = h - 1 - Math.floor(p / w), src = (row * w + (p % w)) * 4; let ws = 0; const c = [0, 0, 0];
    for (const r of reads) { const a = r[src + 3] / 255; if (!a) continue; ws += a; for (let k = 0; k < 3; k++) c[k] += a * lin(r[src + k]); }
    A[p] = Math.min(1, ws); if (ws) for (let k = 0; k < 3; k++) C[k][p] = c[k] / ws;
  }
  // the skin base under the patch, for its broad shade
  const base = await new Promise<HTMLImageElement>((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = baseSkin; });
  const bc = document.createElement('canvas'); bc.width = w; bc.height = h;
  const bx = bc.getContext('2d', { willReadFrequently: true })!; bx.imageSmoothingQuality = 'high';
  bx.drawImage(base, (x0 / SIZE) * base.width, (y0 / SIZE) * base.height, (w / SIZE) * base.width, (h / SIZE) * base.height, 0, 0, w, h);
  const bd = bx.getImageData(0, 0, w, h).data;
  // the face's size in the texture sets the blur: a tenth of its width keeps features and drops the room's shading
  const sigma = Math.max(4, Math.min(w, h) * 0.08);
  const Ab = blur(A, w, h, sigma), aS = blur(A, w, h, 1.5);
  const front = photos[poses.reduce((bi, p, i) => (Math.abs(p.yaw) < Math.abs(poses[bi].yaw) ? i : bi), 0)];
  const faceW = (() => { const xs = OVAL.map((i) => front.lm[i][0]); return Math.max(...xs) - Math.min(...xs); })();
  const cheek = sample(front.img, front.lm, CHEEKS, faceW * 0.025), toneUnder = nearestTone(cheek);
  // the hue the tone can't give (the tone slider sets lightness and warmth; the rest stays in the patch)
  const tc = toneColor(toneUnder.tone, toneUnder.under), cl = cheek.map(lin), cLum = (cl[0] + cl[1] + cl[2]) / 3, tLum = (tc.r + tc.g + tc.b) / 3;
  const hue = [cl[0] / cLum / (tc.r / tLum), cl[1] / cLum / (tc.g / tLum), cl[2] / cLum / (tc.b / tLum)].map((x) => Math.max(0.85, Math.min(1.18, x)));
  const out = new ImageData(w, h);
  const B = [0, 1, 2].map((k) => { const a = new Float32Array(np); for (let p = 0; p < np; p++) a[p] = lin(bd[p * 4 + k]); return blur(a, w, h, sigma); });
  for (let k = 0; k < 3; k++) {
    const ca = new Float32Array(np); for (let p = 0; p < np; p++) ca[p] = C[k][p] * A[p];
    const L = blur(ca, w, h, sigma);
    for (let p = 0; p < np; p++) {
      const low = Ab[p] > 1e-3 ? L[p] / Ab[p] : 0, detail = low > 1e-4 ? C[k][p] / low : 1;
      out.data[p * 4 + k] = srgb(Math.min(2.2, detail) * B[k][p] * hue[k]);
    }
  }
  for (let p = 0; p < np; p++) out.data[p * 4 + 3] = Math.round(255 * smooth(0.02, 0.9, aS[p]));
  const oc = document.createElement('canvas'); oc.width = w; oc.height = h; oc.getContext('2d')!.putImageData(out, 0, 0);
  const blob = await new Promise<Blob>((ok, no) => oc.toBlob((x) => (x ? ok(x) : no(new Error('encode'))), 'image/webp', 0.9));
  const tex = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(blob); });
  return { patch: { tex, rect: [x0, y0, w, h], size: SIZE }, ...toneUnder };
}
