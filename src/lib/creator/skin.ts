/**
 * Skin, eye and hair colour for your character. Skin bases are detail only (built by the creator pipeline's
 * skinpaint.py: each CC0 MakeHuman skin divided by its own average colour, with soft light and occlusion painted in),
 * so the colour comes from two continuous sliders: tone (light to deep) and undertone (cool to warm).
 * The skin shader also paints a short scalp of hair and stubble from a mask, in the hair colour.
 */
import '../world/compat';
import * as THREE from 'three';
import type { FacePatch } from './look';

export const SKIN_BASES = ['fine', 'even', 'deep', 'freckled', 'weathered', 'rugged'] as const;
export type SkinBase = (typeof SKIN_BASES)[number];
/** detail maps sit at about 1/K, so the tone is multiplied by K (skinpaint.py) */
const K = 1.7;

/** Real skin colours from light to deep (sRGB), evenly spaced along the tone slider. */
const RAMP = [[244, 214, 192], [232, 190, 160], [214, 166, 130], [192, 140, 104], [165, 114, 80], [128, 84, 58], [92, 60, 42], [66, 44, 32]];
/** tone 0..1 (light to deep), undertone -1..1 (cool, pink, to warm, golden): a linear colour */
export function toneColor(tone: number, under: number, out = new THREE.Color()) {
  const x = Math.max(0, Math.min(1, tone)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(x)), f = x - i;
  const c = [0, 1, 2].map((k) => RAMP[i][k] + (RAMP[i + 1][k] - RAMP[i][k]) * f);
  const u = Math.max(-1, Math.min(1, under));
  if (u > 0) { c[0] *= 1 + 0.02 * u; c[1] *= 1 + 0.015 * u; c[2] *= 1 - 0.12 * u; }
  else { c[0] *= 1 + 0.03 * -u; c[1] *= 1 - 0.035 * -u; c[2] *= 1 + 0.05 * -u; }
  // colour management is off in the app (compat.ts): set the sRGB values, then convert to linear by hand
  return out.setRGB(Math.min(255, c[0]) / 255, Math.min(255, c[1]) / 255, Math.min(255, c[2]) / 255).convertSRGBToLinear();
}

export interface SkinParams { base: SkinBase; tone: number; under: number; hair: string; scalp: number; stubble: number; face?: FacePatch | null }
const loader = new THREE.TextureLoader(), textures = new Map<string, Promise<THREE.Texture>>();
function tex(path: string, srgb: boolean) {
  let t = textures.get(path);
  if (!t) { t = loader.loadAsync(path).then((x) => { if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 1; return x; }); textures.set(path, t); }
  return t;
}
const image = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
/** a skin base with your face patch drawn over it */
async function withFace(base: THREE.Texture, face: FacePatch) {
  const c = document.createElement('canvas'); c.width = c.height = face.size;
  const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high';
  x.drawImage(base.image as CanvasImageSource, 0, 0, face.size, face.size);
  x.drawImage(await image(face.tex), face.rect[0], face.rect[1], face.rect[2], face.rect[3]);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 1;
  return t;
}
/** The skin material: base detail map (with your face patch, if any), tone, and the scalp and stubble in the hair colour. */
export async function skinMaterial(p: SkinParams, base = 'creator/skins/') {
  const [plain, masks] = await Promise.all([tex(`${base}skin_${p.base}.webp`, true), tex(`${base}masks.webp`, false)]);
  const map = p.face ? await withFace(plain, p.face) : plain;
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.58, metalness: 0 }); m.name = 'Skin';
  let cur = { base: p.base, face: p.face?.tex ?? '' }, made = p.face ? map : null;
  /** the map for a base and face; a composite is replaced (and freed) when either changes */
  async function remap(b: SkinBase, face: FacePatch | null | undefined) {
    const key = { base: b, face: face?.tex ?? '' }; if (key.base === cur.base && key.face === cur.face) return;
    cur = key;
    const t = await tex(`${base}skin_${b}.webp`, true), next = face ? await withFace(t, face) : t;
    if (cur !== key) { if (face) next.dispose(); return; }
    made?.dispose(); made = face ? next : null; m.map = next; m.needsUpdate = true;
  }
  const u = { uMasks: { value: masks }, uHair: { value: new THREE.Color() }, uScalp: { value: 0 }, uStubble: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = 'uniform sampler2D uMasks;\nuniform vec3 uHair;\nuniform float uScalp;\nuniform float uStubble;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>
  vec4 mk = texture2D(uMasks, vMapUv);
  float speck = fract(sin(dot(floor(vMapUv * 512.0), vec2(12.9898, 78.233))) * 43758.5453);
  diffuseColor.rgb = mix(diffuseColor.rgb, uHair * (0.75 + 0.5 * speck), clamp(mk.r * uScalp, 0.0, 1.0) * 0.94);
  diffuseColor.rgb *= 1.0 - 0.34 * mk.g * uStubble * (0.7 + 0.5 * speck);`);
  };
  m.customProgramCacheKey = () => 'skin-masks';
  const apply = (q: SkinParams) => {
    // a skin colour as you'd name it is brighter than the skin's albedo: 0.8 keeps light skin out of the bloom
    toneColor(q.tone, q.under, m.color).multiplyScalar(K * 0.8);
    u.uHair.value.set(q.hair).convertSRGBToLinear(); u.uScalp.value = q.scalp; u.uStubble.value = q.stubble;
    void remap(q.base, q.face);
  };
  apply(p);
  return { material: m, apply };
}
