// A limp body for falls, tumbles and knock-downs: fifteen points joined by sticks (verlet), pulled down by gravity, stopped
// by the street and the walls, and kept near where the game says the person is. Each frame the skeleton is turned to lie
// along the sticks. Getting up blends from the limp pose back into the recorded "stand up from a crouch" movement.
// Looks only: the game's own rules never wait for it, and it uses no dice.
import * as THREE from 'three';
import { collide, groundAt } from '../core/city.js';

const NAMES = ['pelvis', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'hipL', 'knL', 'ftL', 'hipR', 'knR', 'ftR'];
const BONE = {
  pelvis: 'Pelvis',
  neck: 'Neck',
  head: 'Head',
  shL: 'L_UpperArm',
  elL: 'L_Forearm',
  haL: 'L_Hand',
  shR: 'R_UpperArm',
  elR: 'R_Forearm',
  haR: 'R_Hand',
  hipL: 'L_Thigh',
  knL: 'L_Calf',
  ftL: 'L_Foot',
  hipR: 'R_Thigh',
  knR: 'R_Calf',
  ftR: 'R_Foot',
};
const STICKS = [
  ['pelvis', 'neck'],
  ['neck', 'head'],
  ['neck', 'shL'],
  ['neck', 'shR'],
  ['shL', 'shR'],
  ['shL', 'elL'],
  ['elL', 'haL'],
  ['shR', 'elR'],
  ['elR', 'haR'],
  ['pelvis', 'hipL'],
  ['pelvis', 'hipR'],
  ['hipL', 'hipR'],
  ['hipL', 'knL'],
  ['knL', 'ftL'],
  ['hipR', 'knR'],
  ['knR', 'ftR'],
  ['shL', 'hipL'],
  ['shR', 'hipR'],
  ['shL', 'hipR'],
  ['shR', 'hipL'],
  ['head', 'shL'],
  ['head', 'shR'],
  ['neck', 'hipL'],
  ['neck', 'hipR'],
]; // the last eight keep the trunk a trunk
const SLACK = [
  ['shL', 'haL', .45],
  ['shR', 'haR', .45],
  ['hipL', 'ftL', .55],
  ['hipR', 'ftR', .55],
  ['head', 'pelvis', .8],
]; // elbows and knees fold, but not inside out
const RAD = { pelvis: .11, head: .1, neck: .09, shL: .07, shR: .07, hipL: .08, hipR: .08 };
const LIMBS = [
  ['shL', 'elL', 'L_UpperArm'],
  ['elL', 'haL', 'L_Forearm'],
  ['shR', 'elR', 'R_UpperArm'],
  ['elR', 'haR', 'R_Forearm'],
  ['hipL', 'knL', 'L_Thigh'],
  ['knL', 'ftL', 'L_Calf'],
  ['hipR', 'knR', 'R_Thigh'],
  ['knR', 'ftR', 'R_Calf'],
];
const DRIVEN = ['Pelvis', 'Spine2', 'Head', ...LIMBS.map((l) => l[2])];
const v1 = new THREE.Vector3(),
  v2 = new THREE.Vector3(),
  v3 = new THREE.Vector3(),
  q1 = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  m1 = new THREE.Matrix4();

/** A frame from three points: up along a to b, across along c to d. */
function frame(P, a, b, c, d, out) {
  const up = v1.copy(P[b]).sub(P[a]).normalize(),
    side = v2.copy(P[d]).sub(P[c]),
    fwd = v3.crossVectors(side, up).normalize();
  side.crossVectors(up, fwd).normalize();
  return out.setFromRotationMatrix(m1.makeBasis(side, up, fwd));
}

export class Ragdoll {
  /** Starts limp from the pose `p` (a Person) has now, moving at (vx, vy, vz), with a turn about `spin` (a world axis, rad/s). */
  constructor(p, vx, vy, vz, spin = null) {
    this.p = p;
    this.bones = {};
    for (const n of [...DRIVEN, ...Object.values(BONE)]) this.bones[n] ??= p.root.getObjectByName(`Bip01_${n}`);
    p.root.updateMatrixWorld(true);
    this.P = {};
    this.O = {};
    const c = p.hips.getWorldPosition(new THREE.Vector3());
    for (const n of NAMES) {
      const at = this.bones[BONE[n]].getWorldPosition(new THREE.Vector3());
      if (n === 'head') at.y += .09;
      this.P[n] = at;
      const w = spin ? v1.crossVectors(spin, v2.copy(at).sub(c)) : v1.set(0, 0, 0);
      this.O[n] = at.clone().sub(v3.set(vx + w.x, vy + w.y, vz + w.z).multiplyScalar(1 / 60));
    }
    if (spin)
      for (const q of ['haL', 'haR'])
        this.O[q].sub(
          v1
            .set(vx, 0, vz)
            .normalize()
            .multiplyScalar(1.6 / 60),
        ); // hands go out to break the fall
    this.len = STICKS.map(([a, b]) => this.P[a].distanceTo(this.P[b]));
    this.slack = SLACK.map(([a, b, k]) => this.P[a].distanceTo(this.P[b]) * k);
    this.rest = {};
    frame(this.P, 'pelvis', 'neck', 'hipL', 'hipR', (this.rest.Pelvis = new THREE.Quaternion()));
    frame(this.P, 'pelvis', 'neck', 'shL', 'shR', (this.rest.Spine2 = new THREE.Quaternion()));
    frame(this.P, 'neck', 'head', 'shL', 'shR', (this.rest.Head = new THREE.Quaternion()));
    this.start = {};
    for (const n of ['Pelvis', 'Spine2', 'Head']) this.start[n] = this.bones[n].getWorldQuaternion(new THREE.Quaternion());
    this.still = 0;
    this.t = 0;
  }
  /** Moves the points on by dt, drifting towards where the game has the body (x, z). */
  step(dt, x, z) {
    const P = this.P,
      O = this.O,
      n = Math.max(1, Math.round(dt * 60)),
      h = dt / n;
    this.t += dt;
    const k = Math.min(1, dt * 3),
      dx = (x - P.pelvis.x) * k,
      dz = (z - P.pelvis.z) * k; // the game slides the body; the limbs follow
    for (const q of NAMES) {
      P[q].x += dx;
      P[q].z += dz;
      O[q].x += dx;
      O[q].z += dz;
    }
    let moved = 0;
    for (let s = 0; s < n; s++) {
      for (const q of NAMES) {
        const a = P[q],
          o = O[q],
          vx = (a.x - o.x) * .995,
          vy = (a.y - o.y) * .995,
          vz = (a.z - o.z) * .995;
        o.copy(a);
        a.x += vx;
        a.y += vy - 9.8 * h * h;
        a.z += vz;
        moved += Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
      }
      for (let it = 0; it < 6; it++) {
        STICKS.forEach(([a, b], i) => this.keep(P[a], P[b], this.len[i], this.len[i]));
        SLACK.forEach(([a, b], i) => this.keep(P[a], P[b], this.slack[i], 9));
        for (const q of NAMES) {
          const a = P[q],
            r = RAD[q] ?? .05,
            g = groundAt(a.x, a.z) + r;
          if (a.y < g) {
            a.y = g;
            const o = O[q];
            o.x = a.x - (a.x - o.x) * .55;
            o.z = a.z - (a.z - o.z) * .55;
            if (o.y < a.y - .002) o.y = a.y + (o.y - a.y) * -.15;
          } // the street: grips, and gives a little bounce back
          const w = { x: a.x, z: a.z };
          if (collide(w, r)) {
            O[q].x += w.x - a.x;
            O[q].z += w.z - a.z;
            a.x = w.x;
            a.z = w.z;
          }
        }
      }
    }
    this.still = moved / n < .004 ? this.still + dt : 0;
  }
  keep(a, b, lo, hi) {
    const d = a.distanceTo(b) || 1e-6,
      want = d < lo ? lo : d > hi ? hi : d;
    if (want === d) return;
    const f = ((d - want) / d) * .5;
    v1.copy(b).sub(a).multiplyScalar(f);
    a.add(v1);
    b.sub(v1);
  }
  /** Lays the skeleton along the points. */
  pose() {
    const P = this.P,
      B = this.bones,
      root = this.p.root;
    root.updateMatrixWorld(true);
    const set = (bone, world) => {
      bone.parent.getWorldQuaternion(q2);
      bone.quaternion.copy(q2.invert().multiply(world));
      bone.updateMatrixWorld(true);
    };
    const pel = B.Pelvis;
    pel.parent.updateMatrixWorld(true);
    pel.position.copy(pel.parent.worldToLocal(v3.copy(P.pelvis)));
    for (const [name, a, b, c, d] of [
      ['Pelvis', 'pelvis', 'neck', 'hipL', 'hipR'],
      ['Spine2', 'pelvis', 'neck', 'shL', 'shR'],
      ['Head', 'neck', 'head', 'shL', 'shR'],
    ]) {
      frame(P, a, b, c, d, q1);
      q1.multiply(q2.copy(this.rest[name]).invert()).multiply(this.start[name]);
      set(B[name], q1);
    }
    for (const [a, b, name] of LIMBS) {
      const bone = B[name],
        child = bone.children.find((o) => o.isBone) ?? bone.children[0];
      if (!child) continue;
      const from = child.getWorldPosition(v1).sub(bone.getWorldPosition(v2)).normalize(),
        to = v3.copy(P[b]).sub(P[a]).normalize();
      bone.getWorldQuaternion(q1);
      q1.premultiply(q2.setFromUnitVectors(from, to));
      set(bone, q1);
    }
  }
  /** Which way the body lies: a yaw, from the pelvis towards the head. */
  facing() {
    return Math.atan2(this.P.head.x - this.P.pelvis.x, this.P.head.z - this.P.pelvis.z);
  }
  /** The local turn of every bone now, to blend from when getting up. */
  snapshot() {
    this.all = [];
    this.p.root.traverse((o) => {
      if (o.isBone) this.all.push([o, o.quaternion.clone()]);
    });
    this.saved = Object.fromEntries(DRIVEN.map((n) => [n, this.bones[n].quaternion.clone()]));
    this.savedHip = this.bones.Pelvis.position.clone();
    const b = (this.base = this.p.root.getObjectByName('Bip01'));
    this.savedBase = [b.position.clone(), b.quaternion.clone()];
    return this;
  }
  /** After the movement has posed the body, pull it back towards the limp pose by w (1 = all limp). */
  blend(w) {
    if (!this.saved || w <= 0) return;
    for (const [bone, q] of this.all) bone.quaternion.slerp(q, w); // every bone, not just the ones the sticks drive: a spine left behind swings the legs through the street
    this.base.position.lerp(this.savedBase[0], w);
    this.base.quaternion.slerp(this.savedBase[1], w); // the skeleton's root too: the hips hang from it
    this.bones.Pelvis.position.copy(this.p.hipRest).lerp(this.savedHip, w);
    this.p.root.updateMatrixWorld(true); // from where the hips lay back to where they stand
  }
}
