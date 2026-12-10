/** Pose a MakeHuman-rigged character: reset to rest each frame, then rotate bones about hero-space axes. */
import * as THREE from 'three';
export function createRig(root: THREE.Object3D) {
  const bones: Record<string, THREE.Bone> = {}, rest: Record<string, THREE.Quaternion> = {};
  root.traverse((o) => { if ((o as THREE.Bone).isBone) { bones[o.name] = o as THREE.Bone; rest[o.name] = o.quaternion.clone(); } });
  const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _ax = new THREE.Vector3();
  const _tw = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0);
  return {
    bones,
    reset() { for (const k in rest) bones[k].quaternion.copy(rest[k]); root.updateMatrixWorld(true); },
    turn(name: string, ax: number, ay: number, az: number, ang: number) {
      const b = bones[name]; if (!b || !ang) return;
      root.getWorldQuaternion(_hq); _ax.set(ax, ay, az).normalize().applyQuaternion(_hq);
      b.parent!.getWorldQuaternion(_pq); b.getWorldQuaternion(_bq);
      _q.setFromAxisAngle(_ax, ang).multiply(_bq); b.quaternion.copy(_pq.invert().multiply(_q)); b.updateMatrixWorld(true);
    },
    twist(name: string, ang: number) { const b = bones[name]; if (!b || !ang) return; b.quaternion.multiply(_tw.setFromAxisAngle(_Y, ang)); b.updateMatrixWorld(true); }
  };
}
export type Rig = ReturnType<typeof createRig>;
