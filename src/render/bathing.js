// Everything afloat at the beach: the raft you can climb onto, the line of buoys round the bay, and how a body swims.
import * as THREE from 'three';
import { BAY, RAFT, WATER, swellAt } from '../core/bay.js';
import { Mesh } from './mesh.js';
import { grounded } from './materials.js';

/** The state of the sea this picture, for whatever rides on it: seconds (as the shader has them) and how high it runs. */
export const now = { t: 0, sea: .2 };
export const heave = (x, z) => swellAt(x, z, now.t, now.sea);

const EVERY = 3.2;
/** The raft and the buoys. `walls` is the material of the town. Returns what moves them. */
export function bathing(scene, walls) {
  const m = new Mesh(),
    { w, d } = RAFT,
    deck = .42,
    plank = ['#c9a67c', '#bd9a70', '#d2b088'];
  for (let k = 0, x = -w; x < w - .05; x += .23, k++)
    m.box(x, deck - .06, -d, Math.min(w, x + .215), deck, d, 'planks', plank[k % 3]);
  for (const z of [-d + .1, 0, d - .1]) m.box(-w, deck - .19, z - .06, w, deck - .06, z + .06, 'planks', '#8f7452');
  for (const s of [-1, 1]) {
    m.box(-w - .01, deck - .2, s > 0 ? d : -d - .035, w + .01, deck - .012, s > 0 ? d + .035 : -d, 'paint', '#f3efe4');
    m.box(s > 0 ? w : -w - .035, deck - .2, -d, s > 0 ? w + .035 : -w, deck - .012, d, 'paint', '#f3efe4');
    for (const x of [-w + .7, 0, w - .7])
      for (const z of [s * (d - .55)]) {
        m.box(x - .55, -.32, z - .3, x + .55, deck - .19, z + .3, 'paint', '#d8584a');
      }
  }
  {
    const z = -d - .07;
    for (const x of [-.3, .3]) m.bar([x, -.8, z], [x, deck + .55, z], .025, 'iron', '#d9dcdf');
    for (const x of [-.3, .3]) m.bar([x, deck + .55, z], [x, deck + .02, z + .4], .025, 'iron', '#d9dcdf');
    for (const y of [-.55, -.25, .05, .3]) m.bar([-.3, y, z], [.3, y, z], .02, 'iron', '#d9dcdf');
  } // the ladder, on the side of the beach
  const raft = new THREE.Group(),
    hull = new THREE.Mesh(m.geometry(), walls);
  hull.castShadow = hull.receiveShadow = true;
  raft.add(hull);
  raft.position.set(RAFT.x, WATER, RAFT.z);
  scene.add(raft);
  const at = [];
  for (let z = BAY.z0 + 24; z < BAY.z1; z += EVERY) at.push([BAY.x0, z], [BAY.x1, z]);
  for (let x = BAY.x0; x <= BAY.x1; x += EVERY) at.push([x, BAY.z1]);
  const floats = new THREE.InstancedMesh(
      new THREE.SphereGeometry(.17, 12, 8),
      grounded(new THREE.MeshLambertMaterial({ color: '#ffffff' })),
      at.length,
    ),
    M = new THREE.Matrix4(),
    S = new THREE.Vector3(),
    Q = new THREE.Quaternion(),
    P = new THREE.Vector3(),
    E = new THREE.Euler();
  at.forEach((_, k) => floats.setColorAt(k, new THREE.Color(k % 5 ? '#e8e2d2' : '#e2562c')));
  floats.frustumCulled = false;
  scene.add(floats);
  return (eye) => {
    const near = eye.z > 150 && eye.x > BAY.x0 - 170;
    raft.visible = floats.visible = near;
    if (!near) return;
    const y = heave(RAFT.x, RAFT.z),
      tilt = (heave(RAFT.x, RAFT.z + 2) - heave(RAFT.x, RAFT.z - 2)) / 4,
      roll = (heave(RAFT.x + 2, RAFT.z) - heave(RAFT.x - 2, RAFT.z)) / 4;
    raft.position.y = WATER + y;
    raft.rotation.set(-tilt * .8, 0, roll * .8);
    at.forEach(([x, z], k) => {
      const big = k % 5 ? 1 : 1.7;
      floats.setMatrixAt(
        k,
        M.compose(
          P.set(x + Math.sin(now.t * .5 + z) * .12, WATER + heave(x, z) + .03 * big, z),
          Q.setFromEuler(E.set(Math.sin(now.t + k) * .2, k, 0)),
          S.setScalar(big),
        ),
      );
    });
    floats.instanceMatrix.needsUpdate = true;
  };
}

// ---- How a body swims. ----
const v = () => new THREE.Vector3(),
  F = v(),
  L = v(),
  B = v(),
  N = v(),
  T = v(),
  U = v(),
  O = v(),
  A = v(),
  K = v(),
  Y = v().set(0, 1, 0),
  X = v().set(1, 0, 0),
  Q1 = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  Z = v().set(0, 0, 1);
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n)),
  ease = (a, b, t) => {
    const k = clamp((t - a) / (b - a));
    return k * k * (3 - 2 * k);
  },
  mix = (a, b, k) => a + (b - a) * k;
/** The arms and legs of one stroke, in metres from the shoulder or the hip: ahead, out to its own side, up; `ph` runs from 0 to 1. */
const BREAST = [
  [0, [.52, .04, -.02]],
  [.22, [.54, .06, -.02]],
  [.45, [.3, .44, -.12]],
  [.62, [.06, .3, -.3]],
  [.76, [.16, .02, -.2]],
  [1, [.52, .04, -.02]],
];
const along = (keys, u, to) => {
  let k = 0;
  while (keys[k + 1][0] < u) k++;
  const [a, p] = keys[k],
    [b, q] = keys[k + 1],
    w = ease(a, b, u);
  return to.set(mix(p[0], q[0], w), mix(p[1], q[1], w), mix(p[2], q[2], w));
};
const world = (o, side, to) =>
  to
    .set(0, 0, 0)
    .addScaledVector(F, o.x)
    .addScaledVector(L, o.y * side)
    .addScaledVector(U, o.z);

/** Puts person p, drawn at l, in the water: upright and treading it when still, on the chest when under way, and with `o.stroke` a
 *  crawl. Returns where a hand has just gone in, for the splash. */
export function swimming(p, l, o, dt) {
  const on = o.swim ? 1 : 0;
  l.afloat = clamp((l.afloat ?? on) + (on ? dt : -dt) * 2.4);
  if (l.afloat <= 0) {
    l.prone = 0;
    return null;
  }
  const w = l.afloat * l.afloat * (3 - 2 * l.afloat),
    soft = (r) => 1 - Math.exp(-dt * r);
  l.prone = (l.prone ?? 0) + (clamp((l.s - .3) / .5) * on - (l.prone ?? 0)) * soft(2.6);
  l.crawl = (l.crawl ?? 0) + ((o.stroke && l.s > 1.1 ? 1 : 0) - (l.crawl ?? 0)) * soft(3);
  const go = l.prone * w,
    cr = l.crawl,
    was = l.ph ?? 0;
  l.ph = was + dt * mix(mix(.62, .56, go), .84, cr);
  const u = l.ph % 1,
    hip = p.facts.hip,
    top = WATER + heave(l.x, l.z);
  const pitch = mix(.1 * w, mix(1.18 - .16 * ease(.4, .7, u) * (1 - ease(.8, 1, u)), 1.42, cr), go),
    roll = Math.sin(l.ph * Math.PI * 2) * .42 * cr * go;
  F.set(Math.sin(l.a), 0, Math.cos(l.a));
  L.set(F.z, 0, -F.x);
  U.set(0, 1, 0);
  const bob = (heave(l.x, l.z) + (1 - go) * Math.sin(l.ph * Math.PI * 4) * .03) * w,
    hy = mix(l.y + hip + bob, top - mix(.24, .13, cr) + .04 * Math.sin(u * Math.PI * 2) * (1 - cr), go);
  p.root.quaternion.setFromAxisAngle(Y, l.a).multiply(Q1.setFromAxisAngle(X, pitch)).multiply(Q2.setFromAxisAngle(Y, roll));
  p.root.position.set(
    l.x - F.x * hip * Math.sin(pitch) * .55,
    hy - hip * Math.cos(pitch),
    l.z - F.z * hip * Math.sin(pitch) * .55,
  );
  const back = mix(0, mix(.42, .3, cr), go);
  for (const b of [p.neck, p.head]) b?.quaternion.multiply(Q1.setFromAxisAngle(Z, -back));
  p.root.updateMatrixWorld(true);
  B.set(0, 1, 0).applyQuaternion(p.root.quaternion);
  N.set(0, 0, 1).applyQuaternion(p.root.quaternion); // along the body to the head, and out of its chest
  let dip = null;
  for (const [arm, side] of [
    ['armL', 1],
    ['armR', -1],
  ]) {
    const S = p.limbs[arm][0].getWorldPosition(A),
      f = (l.ph + (side > 0 ? 0 : .5)) % 1,
      a = f * Math.PI * 2,
      over = Math.max(0, -Math.sin(a));
    world(O.set(.34 + .05 * Math.sin(l.ph * 9), .26 + .15 * Math.sin(l.ph * Math.PI * 4), -.2), side, T);
    K.copy(L)
      .multiplyScalar(side * .8)
      .addScaledVector(U, -.7);
    if (go > .01) {
      along(BREAST, u, O);
      world(O, side, V1);
      V2.copy(L).multiplyScalar(side).addScaledVector(U, -.25);
      if (cr > .01) {
        world(O.set(.54 * Math.cos(a), .08 + .2 * over, over > 0 ? .3 * over : -.46 * Math.sin(a)), side, V3);
        V1.lerp(V3, cr);
        V2.lerp(
          V3.copy(L)
            .multiplyScalar(side * (over > 0 ? .5 : 1))
            .addScaledVector(U, over > 0 ? 1 : .1),
          cr,
        );
        if (
          cr > .6 &&
          go > .7 &&
          Math.floor(was + (side > 0 ? 0 : .5) + .04) !== Math.floor(l.ph + (side > 0 ? 0 : .5) + .04)
        )
          dip = (dip ??= v()).copy(S).addScaledVector(F, .56).setY(top);
      }
      T.lerp(V1, go);
      K.lerp(V2, go);
    }
    p.reach(arm, T.add(S), K, w);
  }
  for (const [leg, side] of [
    ['legL', 1],
    ['legR', -1],
  ]) {
    const H = p.limbs[leg][0].getWorldPosition(A),
      long = hip * .93,
      a = l.ph * Math.PI * 2 * 2 + (side > 0 ? 0 : Math.PI);
    T.copy(B)
      .multiplyScalar(-long * .8)
      .addScaledVector(N, .16 * Math.sin(a))
      .addScaledVector(L, side * .12);
    K.copy(N).addScaledVector(L, side * .3); // treading water
    if (go > .01) {
      const draw = ease(.38, .7, u) * (1 - ease(.74, .9, u)),
        wide = ease(.55, .78, u) * (1 - ease(.84, 1, u));
      V1.copy(B)
        .multiplyScalar(-long * (1 - .52 * draw))
        .addScaledVector(L, side * (.07 + .3 * wide))
        .addScaledVector(N, -.06 * draw);
      V2.copy(N).addScaledVector(L, side * (.2 + 1.2 * draw));
      if (cr > .01) {
        V3.copy(B)
          .multiplyScalar(-long * .97)
          .addScaledVector(N, .15 * Math.sin(l.ph * Math.PI * 2 * 3 + (side > 0 ? 0 : Math.PI)))
          .addScaledVector(L, side * .06);
        V1.lerp(V3, cr);
        V2.lerp(N, cr);
      }
      T.lerp(V1, go);
      K.lerp(V2, go);
    }
    p.reach(leg, T.add(H), K, w);
  }
  return dip;
}
const V1 = v(),
  V2 = v(),
  V3 = v();
