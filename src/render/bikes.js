// Motorcycles, a moped and bicycles (models credited in docs/ASSETS.md). Each kind is three parts, the body and two wheels, drawn
// in a few calls however many there are. The body leans into turns (or on its stand when parked, or lies on its side when it has
// fallen), the front wheel steers, both wheels turn with the road.
import * as THREE from 'three';
import { grounded } from './materials.js';

export class Bikes {
  constructor(group, assets, room) {
    this.sets = {};
    this.M = new THREE.Matrix4();
    this.W = new THREE.Matrix4();
    this.E = new THREE.Euler();
    this.Q = new THREE.Quaternion();
    this.P = new THREE.Vector3();
    this.S = new THREE.Vector3(1, 1, 1);
    for (const [k, a] of Object.entries(assets.bikes ?? {})) {
      const parts = {};
      a.scene.updateMatrixWorld(true);
      for (const name of ['body', 'front', 'rear']) {
        const node = a.scene.getObjectByName(name);
        if (!node) continue;
        parts[name] = [];
        node.traverse((o) => {
          if (!o.isMesh) return;
          const m = o.material;
          m.side = THREE.DoubleSide;
          const mat = grounded(m, () => {});
          const mesh = new THREE.InstancedMesh(o.geometry, mat, room);
          mesh.count = 0;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          mesh.fix = new THREE.Matrix4().copy(node.matrixWorld).invert().multiply(o.matrixWorld);
          group.add(mesh);
          parts[name].push(mesh);
        });
      }
      this.sets[k] = { parts, facts: a };
    }
  }
  begin() {
    for (const s of Object.values(this.sets)) for (const list of Object.values(s.parts)) for (const m of list) m.count = 0;
  }
  end() {
    for (const s of Object.values(this.sets))
      for (const list of Object.values(s.parts)) for (const m of list) m.instanceMatrix.needsUpdate = true;
  }
  has(kind) {
    return !!this.sets[kind];
  }
  /** Draws one: l is the drawn pose (x, y, z, a), lean (+ to the left), steer and spin of the wheels. Sets l.M, the body's frame. */
  draw(kind, l, lean, steer, spin) {
    const set = this.sets[kind],
      f = set.facts,
      put = (list, M) => {
        for (const m of list) m.setMatrixAt(m.count++, this.W.multiplyMatrices(M, m.fix));
      };
    l.F.compose(this.P.set(l.x, l.y, l.z), this.Q.setFromEuler(this.E.set(l.pitch ?? 0, l.a, 0, 'YXZ')), this.S);
    l.M.copy(l.F).multiply(this.W.makeRotationZ(-lean)); // leaning about the line where the tyres touch the road
    put(set.parts.body ?? [], l.M);
    const [fx, fy, fz] = f.hubs[0],
      [rx, ry, rz] = f.hubs[1];
    this.M.copy(l.M)
      .multiply(this.W.makeTranslation(fx, fy, fz))
      .multiply(this.W.makeRotationFromEuler(this.E.set(spin, steer, 0, 'YXZ')));
    put(set.parts.front ?? [], this.M);
    this.M.copy(l.M)
      .multiply(this.W.makeTranslation(rx, ry, rz))
      .multiply(this.W.makeRotationX(spin));
    put(set.parts.rear ?? [], this.M);
  }
}
/** Where a rider's hips, hands and feet go, in the shape the car seats use (motors.js KIND), with what bicycles add. */
export function bikeKind(f) {
  const [bx, by, bz] = f.bars,
    [, sy, sz] = f.seat;
  return {
    bike: f,
    head: [0, Math.max(.7, by - .25), f.hubs[0][2] + .15],
    tail: [0, sy - .1, f.hubs[1][2] - .25],
    seat: [0, sy + .1, sz + .04],
    wheel: [0, by, bz, Math.min(.32, Math.max(.2, bx))],
    floor: f.feet[1] - .1,
    shade: .3,
    room: 0,
  };
}
