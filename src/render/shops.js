// What a working shop shows that its furniture does not: the plates on the tables and in your hands, with the food going down
// as it is eaten, and the sets in the window of the electrical shop, all tuned to the Bell's news.
import * as THREE from 'three';
import { ROOMS } from '../core/rooms.js';
import { grounded, shared } from './materials.js';

const FOOD = { meal: '#c8a058', stew: '#7a4a2a', burger: '#a8682e', chowder: '#e0cfa0', fishplate: '#d8b070' },
  MOST = 20;
const M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  S = new THREE.Vector3(),
  C = new THREE.Color();
/** A helping: a low uneven heap. */
const heap = () => {
  const g = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    p.setY(i, p.getY(i) * (.92 + .07 * Math.sin(x * 5 + z * 3) + .05 * Math.cos(z * 6)));
  }
  g.computeVertexNormals();
  return g;
};

export class Shops {
  constructor(scene, screen) {
    this.scene = scene;
    const mat = (o) => grounded(new THREE.MeshLambertMaterial(o)),
      prof = [
        [0, .006],
        [.07, .006],
        [.095, .014],
        [.118, .024],
        [.12, .02],
        [.075, 0],
        [0, 0],
      ].map(([x, y]) => new THREE.Vector2(x, y));
    this.plate = new THREE.InstancedMesh(
      new THREE.LatheGeometry(prof, 22),
      mat({ color: '#efece4', side: THREE.DoubleSide }),
      MOST,
    );
    this.food = new THREE.InstancedMesh(heap(), mat({ color: '#ffffff' }), MOST);
    for (const m of [this.plate, this.food]) {
      m.frustumCulled = false;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
    }
    this.food.setColorAt(0, C.set('#fff'));
    this.plate.castShadow = true;
    const r = ROOMS.electric,
      t = r?.things.find((q) => q.kind === 'sets');
    if (t && screen) {
      this.tube = screen;
      this.sets = new THREE.InstancedMesh(screen.mesh.geometry, screen.mesh.material, 8);
      Q.setFromAxisAngle(P.set(0, 1, 0), Math.PI / 2);
      for (let i = 0; i < 8; i++)
        this.sets.setMatrixAt(
          i,
          M.compose(
            P.set(t.x1 + .012, .14 + .72 + (i % 2) * .72, t.z0 + ((t.z1 - t.z0) * ((i >> 1) + .5)) / 4),
            Q,
            S.setScalar(.92),
          ),
        );
      this.sets.computeBoundingSphere();
      scene.add(this.sets);
      this.at = t;
    }
  }
  /** One plate: where it stands, what is on it, and how much is left (0 to 1). */
  put(x, y, z, k, left) {
    const i = this.plate.count;
    if (i >= MOST) return;
    this.plate.count = this.food.count = i + 1;
    this.plate.setMatrixAt(i, M.makeTranslation(x, y, z));
    const e = Math.max(0, left),
      round = k === 'burger',
      w = (round ? .058 : .083) * (.35 + .65 * Math.sqrt(e));
    this.food.setMatrixAt(
      i,
      e > .02
        ? M.compose(P.set(x, y + .008, z), Q.identity(), S.set(w, .036 * (.4 + .6 * e) * (round ? 1.9 : 1), w))
        : M.makeScale(0, 0, 0),
    );
    this.food.setColorAt(i, C.set(FOOD[k] ?? '#b08050'));
  }
  update(game, now, camera, people) {
    this.plate.count = this.food.count = 0;
    const s = game.state,
      you = s.player,
      T = you.tray;
    if (T) {
      if (T.at) this.put(T.at.x, T.at.y, T.at.z, T.k, 1 - T.t / 9);
      else if (people.plateAt) this.put(people.plateAt.x, people.plateAt.y, people.plateAt.z, T.k, 1);
    }
    if (you.empty) this.put(you.empty.x, you.empty.y, you.empty.z, you.empty.k, 0);
    for (const w of s.walkers ?? []) {
      const A = w.shop,
        q = A && !A.hid && A.phase === 'at' && A.to?.plate;
      if (q) this.put(q.x, q.y, q.z, ['burger', 'stew', 'meal', 'fishplate'][+w.id.slice(1) % 4], 1 - A.t / 24);
    }
    if (you.light && you.keeps?.torch && !you.car) {
      const a = people.last[people.list.length - 1]?.a ?? you.a,
        y = you.lv ?? 0;
      shared.uBeam.value.set(you.x + Math.sin(a) * .3, y + 1.15, you.z + Math.cos(a) * .3, shared.uNight.value * 6.5);
      shared.uAim.value.set(Math.sin(a), Math.cos(a));
    }
    const any = this.plate.count > 0;
    this.plate.visible = this.food.visible = any;
    if (any) {
      for (const m of [this.plate, this.food]) m.instanceMatrix.needsUpdate = true;
      this.food.instanceColor.needsUpdate = true;
    }
    if (this.at) {
      const c = camera.position,
        near = Math.hypot(c.x - this.at.x1, c.z - this.at.z1) < 40;
      this.sets.visible = near;
      if (near) this.tube.update(true, now);
    }
  }
}
