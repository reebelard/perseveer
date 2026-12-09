/**
 * Your whole character: the shaped body (body.ts) plus the pieces it wears (eyes, brows, lashes, clothes, hair).
 * Every piece is tied to the body (built by the creator pipeline's bind.py): eyes ride their eye bones; everything
 * else sits on a body triangle (barycentric weights plus an offset in that triangle's frame) and takes that
 * triangle's skin weights. So any shape you make, the pieces follow, and they move with the same skeleton.
 * Clothes hide the body triangles they cover.
 */
import '../world/compat';
import * as THREE from 'three';
import { bodyMesh, type Body, type Shape, type BodyMesh } from './body';
import { L } from '../world/characters';

type DT = '<f4' | '<u2' | '|u1' | '<i2';
interface PieceMeta { id: string; kind: 'eyes' | 'eyebrows' | 'eyelashes' | 'hair' | 'clothes'; verts: number; tris: number; rigid?: boolean; hides?: number; tex?: string; alpha?: boolean; tint?: boolean; irises?: string[]; layout: Record<string, [number, DT, number[]]> }
export interface Piece {
  meta: PieceMeta; uv: Float32Array; index: Uint16Array;
  rel?: Float32Array; bone?: Uint8Array;
  tri?: Uint16Array; bary?: Float32Array; off?: Float32Array; skinIndex?: Uint8Array; skinWeight?: Uint8Array;
  hide?: Uint16Array; texture?: THREE.Texture;
}
const cache = new Map<string, Promise<Piece>>();
const texLoader = new THREE.TextureLoader();
export function loadPiece(id: string, base = 'creator/pieces/'): Promise<Piece> {
  let p = cache.get(id);
  if (!p) {
    p = (async () => {
      const [meta, buf] = await Promise.all([fetch(`${base}${id}.json`).then((r) => r.json() as Promise<PieceMeta>), fetch(`${base}${id}.bin`).then((r) => r.arrayBuffer())]);
      const view = (name: string) => {
        const l = meta.layout[name]; if (!l) return undefined;
        const [off, dt, shape] = l; const n = shape.reduce((a, b) => a * b, 1);
        return dt === '<f4' ? new Float32Array(buf, off, n) : dt === '<u2' ? new Uint16Array(buf, off, n) : dt === '<i2' ? new Int16Array(buf, off, n) : new Uint8Array(buf, off, n);
      };
      const piece: Piece = {
        meta, uv: view('uv') as Float32Array, index: view('index') as Uint16Array, rel: view('rel') as Float32Array | undefined, bone: view('bone') as Uint8Array | undefined,
        tri: view('tri') as Uint16Array | undefined, bary: view('bary') as Float32Array | undefined, off: view('off') as Float32Array | undefined,
        skinIndex: view('skinIndex') as Uint8Array | undefined, skinWeight: view('skinWeight') as Uint8Array | undefined, hide: view('hide') as Uint16Array | undefined
      };
      if (meta.tex) { piece.texture = await texLoader.loadAsync(base + meta.tex); piece.texture.colorSpace = THREE.SRGBColorSpace; }
      return piece;
    })();
    cache.set(id, p);
  }
  return p;
}

/** Where each of a piece's vertices sits on a body of welded positions `v` and joints `j`. */
export function fit(p: Piece, b: Body, v: Float32Array, j: Float32Array, out: Float32Array) {
  const n = p.meta.verts;
  if (p.rel && p.bone) { for (let k = 0; k < n; k++) { const o = p.bone[k] * 3; out[k * 3] = j[o] + p.rel[k * 3]; out[k * 3 + 1] = j[o + 1] + p.rel[k * 3 + 1]; out[k * 3 + 2] = j[o + 2] + p.rel[k * 3 + 2]; } return out; }
  const ix = b.index, wl = b.weld;
  for (let k = 0; k < n; k++) {
    const t = p.tri![k] * 3, a = wl[ix[t]] * 3, c = wl[ix[t + 1]] * 3, d = wl[ix[t + 2]] * 3;
    const ux = v[c] - v[a], uy = v[c + 1] - v[a + 1], uz = v[c + 2] - v[a + 2];
    const wx = v[d] - v[a], wy = v[d + 1] - v[a + 1], wz = v[d + 2] - v[a + 2];
    const s = p.bary![k * 2], r = p.bary![k * 2 + 1];
    // the triangle's frame: along its first edge, the normal, and the third axis
    let tl = Math.hypot(ux, uy, uz) || 1; const tx = ux / tl, ty = uy / tl, tz = uz / tl;
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; tl = Math.hypot(nx, ny, nz) || 1; nx /= tl; ny /= tl; nz /= tl;
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    const ox = p.off![k * 3], oy = p.off![k * 3 + 1], oz = p.off![k * 3 + 2];
    out[k * 3] = v[a] + s * ux + r * wx + ox * tx + oy * bx + oz * nx;
    out[k * 3 + 1] = v[a + 1] + s * uy + r * wy + ox * ty + oy * by + oz * ny;
    out[k * 3 + 2] = v[a + 2] + s * uz + r * wz + ox * tz + oy * bz + oz * nz;
  }
  return out;
}

/** The materials pieces start with (the creator recolours them: skin tone, hair colour, iris). */
function pieceMaterial(p: Piece): THREE.MeshStandardMaterial {
  const k = p.meta.kind, m = new THREE.MeshStandardMaterial({ map: p.texture ?? null, roughness: k === 'eyes' ? 0.3 : 0.8, metalness: 0 });
  m.name = k === 'eyes' ? 'Iris' : k === 'eyebrows' ? 'Brows' : k === 'eyelashes' ? 'Lashes' : k === 'hair' ? 'Hair' : 'Cloth';
  if (p.meta.alpha) { m.alphaTest = 0.4; m.side = THREE.DoubleSide; m.transparent = false; }
  if (k === 'clothes') m.side = THREE.DoubleSide;
  return m;
}

export interface Figure extends BodyMesh {
  /** put these pieces on (loaded already); anything worn before and not listed comes off */
  wear: (pieces: Piece[]) => void;
  worn: Map<string, THREE.SkinnedMesh>;
  skin: THREE.Material;
  /** hair colour (hair, brows, lashes) and iris colour */
  colour: (c: { hair: string; iris: string }) => void;
}
export function figure(b: Body, s: Shape, skin: THREE.Material = new THREE.MeshStandardMaterial({ color: L(0xb98a6c), roughness: 0.55 })): Figure {
  skin.name = 'Skin';
  const bm = bodyMesh(b, s, skin);
  const worn = new Map<string, THREE.SkinnedMesh>(), pieces = new Map<string, Piece>();
  const fullIndex = b.index;
  function refit() {
    for (const [id, mesh] of worn) {
      const p = pieces.get(id)!, pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      fit(p, b, bm.welded, bm.joints, pos.array as Float32Array); pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals(); mesh.geometry.computeBoundingSphere();
    }
  }
  function hideCovered() {
    const hidden = new Uint8Array(fullIndex.length / 3);
    for (const id of worn.keys()) { const h = pieces.get(id)!.hide; if (h) for (const t of h) hidden[t] = 1; }
    const keep: number[] = [];
    for (let t = 0; t < hidden.length; t++) if (!hidden[t]) keep.push(fullIndex[t * 3], fullIndex[t * 3 + 1], fullIndex[t * 3 + 2]);
    bm.mesh.geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1));
  }
  function wear(list: Piece[]) {
    const want = new Set(list.map((p) => p.meta.id));
    for (const [id, mesh] of worn) if (!want.has(id)) { mesh.removeFromParent(); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); worn.delete(id); }
    for (const p of list) {
      if (worn.has(p.meta.id)) continue;
      pieces.set(p.meta.id, p);
      const n = p.meta.verts, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(p.index, 1));
      let si: Uint16Array, sw: Uint8Array;
      if (p.bone) { si = new Uint16Array(n * 4); sw = new Uint8Array(n * 4); for (let k = 0; k < n; k++) { si[k * 4] = p.bone[k]; sw[k * 4] = 255; } }
      else { si = Uint16Array.from(p.skinIndex!); sw = p.skinWeight!; }
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(sw, 4, true));
      const mesh = new THREE.SkinnedMesh(geo, pieceMaterial(p)); mesh.name = p.meta.kind === 'eyes' ? 'EyeL' : p.meta.kind === 'hair' ? 'Hair' : p.meta.id; mesh.frustumCulled = false;
      mesh.castShadow = p.meta.kind !== 'eyelashes' && p.meta.kind !== 'eyebrows';
      bm.root.add(mesh); mesh.bind(bm.mesh.skeleton, new THREE.Matrix4());
      worn.set(p.meta.id, mesh);
    }
    hideCovered(); refit();
  }
  const reshape = (sh: Shape) => { bm.reshape(sh); refit(); };
  let cur = { hair: '#2a1d16', iris: 'brown' };
  function colour(c: { hair: string; iris: string }) {
    cur = c;
    for (const [id, mesh] of worn) {
      const p = pieces.get(id)!, m = mesh.material as THREE.MeshStandardMaterial;
      // tinted pieces are grey with an average of 0.6 (bind.py), so the colour is divided back up
      if (p.meta.tint) m.color.set(c.hair).convertSRGBToLinear().multiplyScalar(p.meta.kind === 'eyelashes' ? 0.5 / 0.6 : 1 / 0.6);
      if (p.meta.kind === 'eyes' && p.meta.irises?.includes(c.iris)) void texLoader.loadAsync(`creator/pieces/eyes_${c.iris}.webp`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; m.map = t; m.needsUpdate = true; });
    }
  }
  const wear0 = wear;
  return { ...bm, reshape, wear: (l: Piece[]) => { wear0(l); colour(cur); }, worn, skin, colour };
}
