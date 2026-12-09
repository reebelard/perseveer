import { describe, it, expect } from 'vitest';
import { unpack, shape, DEFAULT_MACRO } from '../body';
import { fitFace, landmarks, type FaceMap, type PhotoPoints } from './fit';
import facemap from '../../../../public/creator/facemap.json';
import fixture from '../photo.fixture.json';

// node's fs, reached without node's type definitions (as coverage.test.ts does)
const nodeFs = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync: (p: string, e?: string) => Uint8Array & string };
const buf = readFileSync('public/creator/body.bin'), meta = JSON.parse(readFileSync('public/creator/body.json', 'utf8'));
const body = unpack(meta, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
const fm = facemap as unknown as FaceMap;
// test faces: known sliders, rendered by the app at 0 and about ±31 degrees with a phone's perspective (35 cm) and a
// window's side light, then read by MediaPipe (tools/creator/facesynth.py ... 'persp=0.45&light=side')
type Case = { s: Record<string, number>; g: number; views: PhotoPoints[] };
const cases = fixture as unknown as Case[];

describe('face from photos', () => {
  // the front of the face: body vertices within 8 mm of a landmark on the default face
  const v0 = shape(body, { macro: DEFAULT_MACRO, s: {} }).v, L = landmarks(fm.maps[fm.yaws.indexOf(0)], v0), front: number[] = [];
  for (let i = 0; i < v0.length / 3; i++) for (let j = 0; j < fm.n; j++) if (Math.hypot(v0[i * 3] - L[j * 3], v0[i * 3 + 1] - L[j * 3 + 1], v0[i * 3 + 2] - L[j * 3 + 2]) < 0.008) { front.push(i); break; }
  const rms = (a: Float32Array, b: Float32Array) => { let s = 0; for (const i of front) for (let k = 0; k < 3; k++) s += (a[i * 3 + k] - b[i * 3 + k]) ** 2; return Math.sqrt(s / front.length); };

  it.each([['three photos', [0, 1, 2]], ['one front photo', [0]]] as const)('%s: the fitted face is closer to the true face than the average one', (_, pick) => {
    let mean = 0, fitted = 0;
    for (const c of cases) {
      const macro = { ...DEFAULT_MACRO, gender: c.g };
      const f = fitFace(body, fm, { macro, s: {} }, pick.map((k) => c.views[k]));
      expect(f.after).toBeLessThan(f.before);
      // each photo's angle is found, roughly (the renders were turned 0 and ±0.55 rad; MediaPipe reads turned faces as
      // turned less)
      f.poses.forEach((p, k) => expect(Math.abs(p.yaw - [0, 0.55, -0.55][pick[k]])).toBeLessThan(0.2));
      console.log('angles', f.poses.map((p) => p.yaw.toFixed(2)).join(' '));
      const truth = shape(body, { macro, s: c.s }).v;
      mean += rms(truth, shape(body, { macro, s: {} }).v); fitted += rms(truth, shape(body, { macro, s: f.s }).v);
    }
    // measured: 0.72 with three photos, 0.73 with one (MediaPipe's own error is the floor)
    console.log('shape error left', (fitted / mean).toFixed(2));
    expect(fitted / mean).toBeLessThan(0.8);
  }, 60000);

  it('keeps the body: sliders outside the face are left as they were', () => {
    const c = cases[0], base = { macro: { ...DEFAULT_MACRO, gender: c.g }, s: { 'measure-waist-circ-decr-incr': 0.4 } };
    const f = fitFace(body, fm, base, [c.views[0]]);
    expect(f.s['measure-waist-circ-decr-incr']).toBe(0.4);
  }, 60000);
});
