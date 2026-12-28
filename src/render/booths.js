// The curtains of the changing booths (core/booths.js): pleated cloth on a rail, gathered against one side when open. It is
// drawn by the state of the game (somebody changing, or you hiding), and by the SHOP's screen, which shuts it while you change.
import * as THREE from 'three';
import { ROOMS, STALL } from '../core/rooms.js';
import { drawn } from '../core/booths.js';
import { grounded } from './materials.js';

const Y = .14,
  LOW = .32,
  HIGH = 2.04,
  SPAN = STALL - .08,
  GATHER = .17,
  CLOTH = { tailor: '#552a2c', outfit: '#3d3358' };
const M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  S = new THREE.Vector3(),
  C = new THREE.Color();
/** The cloth, hanging from z = 0 to 1, with pleats that stand out more the closer it is gathered (its x is scaled). */
function cloth() {
  const N = 72,
    R = 5,
    g = new THREE.PlaneGeometry(1, 1, N, R),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getX(i) + .5,
      y = p.getY(i) + .5,
      low = 1 - y;
    p.setXYZ(
      i,
      Math.sin(z * Math.PI * 2 * 9 + Math.sin(z * 21) * .5) * (.024 + .016 * low) + Math.sin(z * 11) * .008 * low,
      LOW + y * (HIGH - LOW),
      z,
    );
  }
  g.computeVertexNormals();
  return g;
}
export class Booths {
  constructor(scene) {
    this.list = Object.values(ROOMS).flatMap((r) =>
      (r.booths ?? []).map((b) => ({ r, b, shut: 0, x: b.x + Math.sin(b.a) * .68, z: b.z - SPAN / 2 })),
    );
    this.mesh = new THREE.InstancedMesh(
      cloth(),
      grounded(new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide })),
      this.list.length,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.list.forEach((q, i) => {
      this.set(q, i);
      this.mesh.setColorAt(i, C.set(CLOTH[q.r.id] ?? '#6a5a4a'));
    });
    scene.add(this.mesh);
    this.pull = null;
  }
  set(q, i) {
    const e = q.shut * q.shut * (3 - 2 * q.shut),
      w = SPAN * (GATHER + (1 - GATHER) * e);
    this.mesh.setMatrixAt(i, M.compose(P.set(q.x, Y, q.z), Q.identity(), S.set(1 + (1 - e) * 1.3, 1, w)));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  /** Shuts the curtain of the booth you are in, does `then` behind it, and opens it again. A second change while it is shutting takes the place of the first. */
  change(then) {
    this.pull = { then, t: 0 };
  }
  /** What was waiting for the curtain is dropped (you have left the screen). */
  drop() {
    this.pull = null;
  }
  update(game, dt, camera) {
    const s = game.state,
      you = s.player.booth,
      e = camera.position;
    let near = false;
    this.list.forEach((q, i) => {
      const mine = you?.room === q.r.id && you.n === q.b.booth;
      let want = drawn(s, q.r, q.b.booth) ? 1 : 0;
      if (mine && this.pull) {
        want = 1;
        if (q.shut > .985) {
          const now = this.pull,
            then = now.then;
          now.t += dt;
          now.then = null;
          then?.();
          if (this.pull === now && now.t > .22) this.pull = null;
        } /* what it does may end the visit, and this with it */
      }
      if (Math.hypot(e.x - q.x, e.z - q.z) < 45) near = true;
      if (q.shut === want) return;
      q.shut = Math.max(0, Math.min(1, q.shut + Math.sign(want - q.shut) * dt * (mine && !you.hide ? 3.4 : 2)));
      this.set(q, i);
    });
    if (!you) this.pull = null;
    this.mesh.visible = near;
  }
}
