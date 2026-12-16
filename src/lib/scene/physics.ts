/** Small physics tools: a damped spring (stable at any frame time) and smooth 1-D noise. */

/** Second-order spring toward a target: f is its natural frequency in Hz, z its damping ratio (1 = no overshoot). */
export class Spring {
  v = 0;
  constructor(public x: number, public f: number, public z: number) {}
  step(target: number, dt: number) {
    const w = 2 * Math.PI * this.f, n = Math.max(1, Math.ceil(dt * this.f * 24)), h = dt / n;
    for (let i = 0; i < n; i++) { const a = w * w * (target - this.x) - 2 * this.z * w * this.v; this.v += a * h; this.x += this.v * h; }
    return this.x;
  }
  /** for angles: chase the target the short way round */
  stepAngle(target: number, dt: number) { const d = ((target - this.x + 540) % 360) - 180; return this.step(this.x + d, dt); }
}

function hash(i: number) { let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967295; }
/** smooth value noise in -1..1, two octaves */
export function noise(t: number, seed = 0) {
  const o = (u: number, s: number) => { const i = Math.floor(u), f = u - i, e = f * f * (3 - 2 * f); return (hash(i + s * 7919) * (1 - e) + hash(i + 1 + s * 7919) * e) * 2 - 1; };
  return o(t, seed) * 0.7 + o(t * 2.3 + 11, seed + 1) * 0.3;
}

export const G = 9.81 * 84;   // gravity in body units per second squared (84 units to a metre)
