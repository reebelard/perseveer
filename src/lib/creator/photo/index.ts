/**
 * Your face from photos, start to finish: read the photos, fit the face's shape, paint the skin, guess the iris.
 * Everything here runs on the device; the photos are only ever in memory.
 */
import { loadBody } from '../body';
import type { Look } from '../look';
import { fitFace, type FaceMap } from './fit';
import { bakeFace, irisFrom, type Photo } from './bake';

let map: Promise<FaceMap> | null = null;
const faceMap = () => (map ??= fetch('creator/facemap.json').then((r) => r.json() as Promise<FaceMap>));

/**
 * A new look with your face: shape from the photos' landmarks, skin painted from them, tone and iris from the front
 * photo. `photos` in any order; the straightest one leads. `quality` is the fit's landmark error (mm, lower is better).
 */
export async function faceFromPhotos(look: Look, photos: Photo[]): Promise<{ look: Look; quality: number }> {
  const [b, fm] = await Promise.all([loadBody(), faceMap()]);
  const f = fitFace(b, fm, look.shape, photos.map((p) => ({ lm: p.lm, w: p.img.width, h: p.img.height })));
  const fitted = { macro: look.shape.macro, s: f.s };
  const { patch, tone, under } = await bakeFace(b, fitted, photos, f.poses, `creator/skins/skin_${look.skin.base}.webp`);
  const lead = photos[f.poses.reduce((bi, p, i) => (Math.abs(p.yaw) < Math.abs(f.poses[bi].yaw) ? i : bi), 0)];
  return {
    look: { ...look, preset: undefined, shape: fitted, skin: { ...look.skin, tone, under }, iris: irisFrom(lead) ?? look.iris, stubble: 0, face: patch },
    quality: f.after * 1000
  };
}
