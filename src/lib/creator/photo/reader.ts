/**
 * MediaPipe's face reader, from the app's own files (public/mediapipe/), loaded the first time it's needed.
 * A photo is read here and never sent anywhere.
 */
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { Photo } from './bake';

let reader: Promise<FaceLandmarker> | null = null;
function faceReader() {
  return (reader ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
    const here = (p: string) => new URL(p, document.baseURI).href;
    const files = await FilesetResolver.forVisionTasks(here('mediapipe'));
    return FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: here('mediapipe/face_landmarker.task'), delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1 });
  })().catch((e) => { reader = null; throw e; }));
}
/** start loading the reader early (while the person reads the first screen) */
export function warmReader() { void faceReader().catch(() => {}); }

/** a photo file as a canvas, upright and at most `max` pixels on its long side */
export async function photoCanvas(file: Blob, max = 1280) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d', { willReadFrequently: true })!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return c;
}

/** the 478 landmarks of the face in a photo (pixels), or null when there's no clear face */
export async function readFace(img: HTMLCanvasElement): Promise<Photo | null> {
  const r = (await faceReader()).detect(img);
  const lm = r.faceLandmarks?.[0]; if (!lm || lm.length < 468) return null;
  return { img, lm: lm.map((p) => [p.x * img.width, p.y * img.height, p.z * img.width]) };
}

/** forget a photo: blank its pixels so nothing of it lingers in memory longer than the canvas does */
export function forget(p: { img: HTMLCanvasElement } | null | undefined) {
  if (!p) return; p.img.width = 1; p.img.height = 1;
}
