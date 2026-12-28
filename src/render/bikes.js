// Motorcycles, a moped and bicycles (models credited in docs/ASSETS.md). Each kind is three parts, the body and two wheels, drawn
// in a few calls however many there are. The body leans into turns (or on its stand when parked, or lies on its side when it has
// fallen), the front wheel steers, both wheels turn with the road.
import { send } from './send.js';
import * as THREE from 'three';
import { grounded } from './materials.js';

/** Every surface of every model asks for the same things, with a blank picture where it has none of its own: then they share one
 *  shader, or a second one if they are lacquered, or a third if you can see through them. The seven models brought 16 between them,
 *  over a quarter of the work of starting the game. (One for all, lacquered or not, cost 2 ms a frame beside a row of them.) */
const blank = (r, g, b) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};
let plainPictures;
export function alike(m) {
  if (!m.isMeshStandardMaterial || m.vertexColors) return m;
  const { white, flat } = (plainPictures ??= { white: blank(255, 255, 255), flat: blank(128, 128, 255) });
  const coat = m.clearcoat > 0 || m.transparent;
  let o = m;
  if (coat !== !!m.isMeshPhysicalMaterial) {
    if (!coat) {
      o = new THREE.MeshStandardMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(o, m);
    } else {
      o = new THREE.MeshPhysicalMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(o, m);
      o.defines = { STANDARD: '', PHYSICAL: '' };
    }
  }
  o.map ??= white;
  o.roughnessMap ??= white;
  o.metalnessMap ??= white;
  o.emissiveMap ??= white;
  o.aoMap ??= white;
  o.normalMap ??= flat;
  if (coat && !(o.clearcoat > 0)) o.clearcoat = 1e-4;
  if (o.transparent) o.forceSinglePass = true;
  return o;
}

export class Bikes {
  constructor(group, assets, room) {
    const far = assets.bikesFar;
    let plain;
    far?.scene.updateMatrixWorld(true);
    this.sets = {};
    this.M = new THREE.Matrix4();
    this.W = new THREE.Matrix4();
    this.E = new THREE.Euler();
    this.Q = new THREE.Quaternion();
    this.P = new THREE.Vector3();
    this.S = new THREE.Vector3(1, 1, 1);
    for (const [k, a] of Object.entries(assets.bikes ?? {})) {
      const parts = {},
        light = {};
      a.scene.updateMatrixWorld(true);
      for (const name of ['body', 'front', 'rear']) {
        const node = a.scene.getObjectByName(name);
        if (!node) continue;
        parts[name] = [];
        node.traverse((o) => {
          if (!o.isMesh) return;
          const m = alike(o.material);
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
        const o = far?.scene.getObjectByName(`${k}_${name}`);
        if (o) {
          const mesh = new THREE.InstancedMesh(o.geometry, (plain ??= grounded(o.material, () => {})), room);
          mesh.count = 0;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          mesh.fix = new THREE.Matrix4().copy(node.matrixWorld).invert().multiply(o.matrixWorld);
          group.add(mesh);
          light[name] = [mesh];
        } // the light version, for when it is some way off (tools/bikes-far.mjs)
      }
      this.sets[k] = { parts, light, facts: a };
    }
  }
  *all() {
    for (const s of Object.values(this.sets))
      for (const list of [...Object.values(s.parts), ...Object.values(s.light)]) yield* list;
  }
  begin() {
    for (const m of this.all()) m.count = 0;
  }
  end() {
    for (const m of this.all()) {
      m.visible = m.count > 0;
      send(m);
    }
  }
  has(kind) {
    return !!this.sets[kind];
  }
  /** Draws one: l is the drawn pose (x, y, z, a), lean (+ to the left), steer and spin of the wheels. Sets l.M, the body's frame. */
  draw(kind, l, lean, steer, spin, far = false) {
    const set = this.sets[kind],
      f = set.facts,
      parts = far && set.light.body ? set.light : set.parts,
      put = (list, M) => {
        for (const m of list) m.setMatrixAt(m.count++, this.W.multiplyMatrices(M, m.fix));
      };
    l.F.compose(this.P.set(l.x, l.y, l.z), this.Q.setFromEuler(this.E.set(l.pitch ?? 0, l.a, 0, 'YXZ')), this.S);
    l.M.copy(l.F).multiply(this.W.makeRotationZ(-lean)); // leaning about the line where the tyres touch the road
    put(parts.body ?? [], l.M);
    const [fx, fy, fz] = f.hubs[0],
      [rx, ry, rz] = f.hubs[1];
    this.M.copy(l.M)
      .multiply(this.W.makeTranslation(fx, fy, fz))
      .multiply(this.W.makeRotationFromEuler(this.E.set(spin, steer, 0, 'YXZ')));
    put(parts.front ?? [], this.M);
    this.M.copy(l.M)
      .multiply(this.W.makeTranslation(rx, ry, rz))
      .multiply(this.W.makeRotationX(spin));
    put(parts.rear ?? [], this.M);
  }
}
/** Saddle, grips and pedals (or pegs), measured on each model, and how far the rider leans to the bars. (The packer's own guesses,
 *  the highest points near the middle, took the tank for the saddle and the mirrors for the grips.) */
const FIT = {
  roadbike: { seat: [0, .69, -.33], bars: [.29, .91, .18], feet: [.2, .3, -.02], lean: .16 },
  scooter: { seat: [0, .82, -.33], bars: [.23, 1.065, .18], feet: [.17, .3, -.04], lean: .06 },
  chopper: { seat: [0, .69, -.3], bars: [.43, 1.1, .12], feet: [.22, .3, .08], lean: 0 },
  sport: { seat: [0, .87, -.33], bars: [.3, .97, .15], feet: [.2, .34, -.12], lean: .34 },
  bicycle: { seat: [0, .9, -.3], bars: [.28, 1.13, .2], feet: [.14, .31, .01], lean: .1 },
  mountain: { seat: [0, .97, -.32], bars: [.27, .985, .2], feet: [.14, .33, -.12], lean: .4 },
};
/** Where a rider's hips, hands and feet go, in the shape the car seats use (motors.js KIND), with what bicycles add. */
export function bikeKind(g, name) {
  const f = { ...g, ...FIT[name] };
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
