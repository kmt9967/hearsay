// Petrol pumps: the pump itself, a nozzle and hose hung on each face, and the hose that runs to whoever has the nozzle in hand.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PUMPS } from '../core/fuel.js';
import { groundAt } from '../core/city.js';

const HOOK = { x: .3, y: 1.12, z: .36 },
  OUTLET = { x: .4, y: 1.62, z: .3 },
  SEG = 26,
  HOSES = 3;
/** Where the nozzle hangs on one face of a pump (side 1 the +z face), and where its hose comes out. */
const onFace = (o, side, q) => new THREE.Vector3(o.x + q.x * side, groundAt(o.x, o.z) + q.y, o.z + q.z * side);
export const hookOf = (k, side) => onFace(PUMPS[k], side, HOOK);

/** The pump, drawn into the town's meshes. `m` solid things, `g` lit glass. */
export function drawPump(m, g, x, y, z, color, far) {
  const b = (w0, y0, d0, w1, y1, d1, mat, c) => m.box(x + w0, y + y0, z + d0, x + w1, y + y1, z + d1, mat, c);
  if (far) {
    b(-.45, .02, -.3, .45, 1.8, .3, 'paint', color);
    b(-.48, 1.8, -.33, .48, 2.1, .33, 'paint', '#f2efe8');
    return;
  }
  b(-.48, .02, -.33, .48, .12, .33, 'iron', '#33363a');
  b(-.44, .12, -.27, .44, 1.2, .27, 'paint', color);
  b(-.45, 1.2, -.28, .45, 1.25, .28, 'metal', '#c9ccce'); // skirt, cabinet, a chrome strip
  b(-.44, 1.25, -.25, .44, 1.82, .25, 'paint', '#ece8de');
  b(-.48, 1.82, -.33, .48, 2.1, .33, 'paint', color);
  b(-.485, 1.9, -.335, .485, 2.02, .335, 'paint', '#f2efe8'); // the head with its dials, and the lamp box on top
  for (const s of [-1, 1]) {
    const f = z + s * .255,
      q = (x0, y0, x1, y1, d, mat, c) => {
        const a = s > 0 ? [x0, x1] : [x1, x0];
        m.quad(
          [x + a[0], y + y0, f + s * d],
          [x + a[1], y + y0, f + s * d],
          [x + a[1], y + y1, f + s * d],
          [x + a[0], y + y1, f + s * d],
          mat,
          c,
        );
      };
    q(-.36, 1.32, .2, 1.76, .004, 'iron', '#1d2022');
    const G = s > 0 ? [x - .33, x + .17] : [x + .17, x - .33];
    g.quad(
      [G[0], y + 1.52, f + s * .008],
      [G[1], y + 1.52, f + s * .008],
      [G[1], y + 1.72, f + s * .008],
      [G[0], y + 1.72, f + s * .008],
      0,
      s,
      1,
      x * 7 + z,
    );
    for (const [k, c] of [
      [-.3, '#f2efe8'],
      [-.13, '#f2d24a'],
      [.04, '#f2efe8'],
    ])
      q(k, 1.36, k + .12, 1.46, .008, 'paint', c); // price cards
    q(-.34, .3, .12, 1.08, .02, 'paint', '#ece8de');
    q(-.26, .55, .04, .85, .024, 'paint', color); // a panel on the cabinet
    b(HOOK.x * s - .07, .98, s > 0 ? .27 : -.35, HOOK.x * s + .07, 1.02, s > 0 ? .35 : -.27, 'metal', '#8f9396'); // the hook
  }
}
/** The nozzle as it sits in a hand: x along the fingers, z up the grip, the spout ahead. */
export function nozzleParts(add) {
  add(new THREE.CylinderGeometry(.017, .019, .13, 8).rotateX(Math.PI / 2), '#23262a', .085, .035, -.01);
  add(new THREE.BoxGeometry(.15, .042, .05), '#a3342a', .1, .035, .07);
  add(new THREE.CylinderGeometry(.011, .013, .17, 8).rotateZ(Math.PI / 2), '#b9bdc0', .25, .035, .068);
  add(new THREE.BoxGeometry(.1, .01, .012), '#2b2e31', .13, .035, -.045);
}
export const SPOUT = .33; // from the palm to the spout's tip
/** The can: x down from the handle, z along it. */
export function canParts(add) {
  add(new THREE.CylinderGeometry(.013, .013, .16, 8).rotateX(Math.PI / 2), '#7e2018', .085, .03, 0);
  for (const z of [-.075, .075]) add(new THREE.BoxGeometry(.06, .02, .02), '#7e2018', .11, .03, z);
  add(new THREE.BoxGeometry(.3, .13, .25), '#b3271c', .28, .03, 0);
  add(new THREE.BoxGeometry(.012, .134, .254), '#d8d2c4', .3, .03, 0);
  add(new THREE.CylinderGeometry(.018, .022, .07, 8).rotateZ(Math.PI / 2), '#2b2e31', .1, .03, .115);
}
const paint = (geo, hex, x, y, z) => {
  const c = new THREE.Color(hex);
  geo = geo.index ? geo.toNonIndexed() : geo;
  const m = geo.attributes.position.count,
    b = new Float32Array(m * 3);
  for (let k = 0; k < m; k++) c.toArray(b, k * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(b, 3));
  geo.deleteAttribute('uv');
  return geo.translate(x, y, z);
};

export class Hoses {
  constructor(scene) {
    const parts = [],
      N = new THREE.Matrix4()
        .makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0))
        .setPosition(HOOK.x, HOOK.y, HOOK.z); // hung up: spout down, grip out to the side
    nozzleParts((geo, c, x, y, z) => parts.push(paint(geo, c, x, y, z).applyMatrix4(N)));
    const loop = new THREE.CatmullRomCurve3(
      [
        [OUTLET.x, OUTLET.y, OUTLET.z - .04],
        [.5, 1.5, .4],
        [.53, .9, .42],
        [.44, .42, .42],
        [.33, .5, .41],
        [.36, .85, .4],
        [HOOK.x + .06, HOOK.y - .06, HOOK.z + .035],
      ].map((v) => new THREE.Vector3(...v)),
    );
    parts.push(paint(new THREE.TubeGeometry(loop, 28, .017, 6), '#17181a', 0, 0, 0));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .1 });
    this.hung = new THREE.InstancedMesh(mergeGeometries(parts), mat, PUMPS.length * 2);
    this.hung.frustumCulled = false;
    this.hung.castShadow = true;
    this.M = new THREE.Matrix4();
    this.key = null;
    this.hose = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(.017, .017, 1, 6),
      new THREE.MeshStandardMaterial({ color: '#17181a', roughness: .6 }),
      SEG * HOSES,
    );
    this.hose.frustumCulled = false;
    this.hose.castShadow = true;
    this.hose.count = 0;
    scene.add(this.hung, this.hose);
    this.A = new THREE.Vector3();
    this.B = new THREE.Vector3();
    this.D = new THREE.Vector3();
    this.Q = new THREE.Quaternion();
    this.S = new THREE.Vector3(1, 1, 1);
    this.Y = new THREE.Vector3(0, 1, 0);
  }
  /** `held`: who has a nozzle in hand: { pump, side, hand: the thing in it }. */
  update(held) {
    const key = held.map((h) => `${h.pump}${h.side}`).join();
    if (key !== this.key) {
      this.key = key;
      PUMPS.forEach((o, k) =>
        [1, -1].forEach((s, j) => {
          const off = held.some((h) => h.pump === k && h.side === s) ? 0 : 1;
          this.M.makeRotationY(s > 0 ? 0 : Math.PI)
            .scale(this.S.setScalar(off))
            .setPosition(o.x, groundAt(o.x, o.z), o.z);
          this.hung.setMatrixAt(k * 2 + j, this.M);
        }),
      );
      this.S.set(1, 1, 1);
      this.hung.instanceMatrix.needsUpdate = true;
    }
    let n = 0;
    for (const h of held.slice(0, HOSES)) {
      // as a rope hangs, lying on the ground where it is long enough to
      const a = onFace(PUMPS[h.pump], h.side, OUTLET),
        b = new THREE.Vector3(.09, .035, -.08);
      h.hand.updateWorldMatrix(true, false);
      h.hand.localToWorld(b);
      const far = Math.hypot(b.x - a.x, b.z - a.z),
        sag = Math.max(.35, 2 - far * .36);
      this.A.copy(a);
      for (let k = 1; k <= SEG; k++) {
        const t = k / SEG,
          x = a.x + (b.x - a.x) * t,
          z = a.z + (b.z - a.z) * t;
        this.B.set(x, Math.max(groundAt(x, z) + .02, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t)), z);
        this.D.copy(this.B).sub(this.A);
        const L = this.D.length() || .001;
        this.Q.setFromUnitVectors(this.Y, this.D.divideScalar(L));
        this.M.compose(this.A.clone().lerp(this.B, .5), this.Q, this.S.set(1, L * 1.06, 1));
        this.hose.setMatrixAt(n++, this.M);
        this.A.copy(this.B);
      }
    }
    this.S.set(1, 1, 1);
    if (n || this.hose.count) {
      this.hose.count = n;
      this.hose.instanceMatrix.needsUpdate = true;
    }
  }
}
