/**
 * A person holding the camera (brief B3): a slow drift, a breathing sway, a small correction every second or two,
 * and a little roll. One rig for the home world, the character select and the celebrations, so they all move the
 * same way. `amp` is metres of drift at its largest; 0 is a steady camera (and reduced motion is always 0).
 */
import * as THREE from 'three';
export class Handheld {
  private t = 0;
  private next = 1.4;
  private off = new THREE.Vector3();
  private goal = new THREE.Vector3();
  /** degrees, for camera.rotateZ */
  roll = 0;
  constructor(private seed = 0) {}
  step(dt: number, time: number, amp: number, out: THREE.Vector3, rollK = 1): THREE.Vector3 {
    if (amp <= 0) { this.roll = 0; this.off.set(0, 0, 0); this.goal.set(0, 0, 0); return out.set(0, 0, 0); }
    const s = this.seed, T = time + s * 17.3;
    this.t += dt;
    if (this.t > this.next) { // a small correction, as if the operator re-framed
      this.t = 0; this.next = 1.1 + ((Math.sin(T * 12.9898) + 1) / 2) * 1.6;
      this.goal.set(Math.sin(T * 7.1), Math.sin(T * 5.3) * 0.6, 0).multiplyScalar(0.7);
    }
    this.off.lerp(this.goal, Math.min(1, dt * 7)); this.goal.multiplyScalar(Math.max(0, 1 - dt * 1.2));
    out.set(0.6 * Math.sin(T * 0.43 + 1.3) + 0.3 * Math.sin(T * 1.1 + 0.2) + 0.06 * Math.sin(T * 3.7),
      0.45 * Math.sin(T * 1.57) + 0.2 * Math.sin(T * 0.31 + 2) + 0.05 * Math.sin(T * 4.1 + 1),
      0.35 * Math.sin(T * 0.37 + 2)).add(this.off).multiplyScalar(amp);
    this.roll = (Math.sin(T * 0.61) * 0.5 + Math.sin(T * 1.9 + 1) * 0.15) * amp * 12 * rollK;
    return out;
  }
}
