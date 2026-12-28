// The multi-storey car park on the Strip, as drawn. Its floors, ramps, stairs and walls are where core/decks.js has them, so
// what you stand on and what stops you is what you see.
import * as THREE from 'three';
import {
  ARMS,
  BAY,
  COLUMNS,
  FLIGHT,
  GAPS,
  ISLAND,
  LEVELS,
  PARAPET,
  RAMP,
  RISE,
  rise,
  ROWS,
  SPLAY,
  STAIR,
  STRIP,
  STRIPS,
  TOP,
  X0,
  X1,
  Z0,
  Z1,
} from '../core/decks.js';
import { LABEL } from './lettering.js';
import { shade } from './mesh.js';

const C = '#cfcac0',
  SLAB = '#a9a69e',
  LINE = '#ecebe4',
  T = .25,
  D = .25,
  B = STAIR.box,
  UP = [0, 1, 0];
const flat = (m, x0, z0, x1, z1, y, mat, tint) =>
  m.ground(
    [
      [x0, y, z1],
      [x1, y, z1],
      [x1, y, z0],
      [x0, y, z0],
    ],
    [UP, UP, UP, UP],
    [tint, tint, tint, tint].map((c) => shade(c, 1)),
    mat,
  );
/** A stretch of parapet or low wall with a coping. */
const wall = (m, x0, z0, x1, z1, y, h, tint = shade(C, .95)) => {
  m.box(x0, y, z0, x1, y + h - .06, z1, 'concrete', tint);
  m.box(x0 - .03, y + h - .06, z0 - .03, x1 + .03, y + h, z1 + .03, 'concrete', shade(C, 1.06));
};
/** An arrow painted on the floor, pointing along a. */
function arrow(m, x, z, a, y) {
  const s = Math.sin(a),
    c = Math.cos(a),
    P = (u, f) => [x + c * u + s * f, y, z - s * u + c * f];
  m.quad(P(-.09, -1.1), P(-.09, .3), P(.09, .3), P(.09, -1.1), 'paint', LINE);
  m.quad(P(-.09, -1.1), P(.09, -1.1), P(.09, .3), P(-.09, .3), 'paint', LINE);
  m.tri(P(-.36, .3), P(0, 1.1), P(.36, .3), 'paint', LINE);
  m.tri(P(-.36, .3), P(.36, .3), P(0, 1.1), 'paint', LINE);
}
/** Slab, ramp and guard along the climb from one floor to the next, in short lengths so the eased ends are smooth. */
function ramp(m, y0, far, lowest) {
  const n = far ? 4 : 12,
    L = RAMP.x1 - RAMP.x0,
    E = RAMP.ease / L,
    { z0, z1 } = RAMP;
  for (let k = 0; k < n; k++) {
    const u0 = k / n,
      u1 = (k + 1) / n,
      x0 = RAMP.x0 + L * u0,
      x1 = RAMP.x0 + L * u1,
      a = y0 + RISE * rise(u0, E),
      b = y0 + RISE * rise(u1, E),
      l = Math.hypot(x1 - x0, b - a),
      N = [-(b - a) / l, (x1 - x0) / l, 0],
      G = shade('#8f8d86', k % 2 ? 1 : .96);
    m.ground(
      [
        [x0, a, z1],
        [x1, b, z1],
        [x1, b, z0],
        [x0, a, z0],
      ],
      [N, N, N, N],
      [G, G, G, G],
      'concrete',
    );
    if (!lowest) {
      m.quad([x0, a - D, z0], [x1, b - D, z0], [x1, b - D, z1], [x0, a - D, z1], 'concrete', shade(C, .8));
    }
    m.quad([x1, b - D, z0], [x0, a - D, z0], [x0, a, z0], [x1, b, z0], 'concrete', shade(C, .9));
    for (const [za, zb] of [[z1, z1 + T]]) {
      // the guard on the street side climbs with it
      const h = PARAPET,
        lo = lowest ? Math.min(0, a - y0) - a + .02 : -D;
      m.quad([x0, a + lo, zb], [x1, lowest ? .02 : b - D, zb], [x1, b + h, zb], [x0, a + h, zb], 'concrete', shade(C, .95));
      m.quad([x1, b, za], [x0, a, za], [x0, a + h, za], [x1, b + h, za], 'concrete', shade(C, .92));
      m.quad([x0, a + h, zb], [x1, b + h, zb], [x1, b + h, za], [x0, a + h, za], 'concrete', shade(C, 1.06));
    }
    if (lowest)
      m.quad(
        [x1, .1, z0 - .02],
        [x0, .1, z0 - .02],
        [x0, a - D, z0 - .02],
        [x1, b - D, z0 - .02],
        'concrete',
        shade(C, .8),
      );
  }
  if (!far)
    for (const x of [RAMP.x0 + 3.2, RAMP.x0 + 9.5])
      for (const [z, a] of [
        [z1 - 1.5, Math.PI / 2],
        [z0 + 1.6, -Math.PI / 2],
      ]) {
        // one lane up, one down
        const at = (q) => y0 + RISE * rise((q - RAMP.x0) / L, E) + .02,
          s = Math.sin(a),
          P = (u, f) => {
            const q = x + s * f;
            return [q, at(q), z - s * u];
          };
        m.quad(P(-.09, -1.1), P(.09, -1.1), P(.09, .3), P(-.09, .3), 'paint', LINE);
        m.tri(P(-.36, .3), P(.36, .3), P(0, 1.1), 'paint', LINE);
      }
}
/** One flight of the stairs, a rail on its open side, and the lintels over the doors at that floor. */
function stairs(m, y, far, flight) {
  const { x0, x1, z0, z1, door } = STAIR,
    n = FLIGHT,
    c = '#bdb8ad';
  for (const z of [B.z0, B.z1 - .15]) {
    // the end walls: beside the doorway, and over it
    const top = flight ? RISE : 2.6;
    m.box(B.x0, y, z, door[0], y + top, z + .15, 'concrete', C);
    m.box(door[1], y, z, B.x1, y + top, z + .15, 'concrete', C);
    m.box(door[0], y + 2.1, z, door[1], y + top, z + .15, 'concrete', C, '');
    if (!far) {
      const out = z === B.z0 ? z - .02 : z + .17,
        k = LEVELS.indexOf(y),
        l = door[1] + .25,
        q = [
          [l, y + 1.4, out],
          [l + .7, y + 1.4, out],
          [l + .7, y + 2.1, out],
          [l, y + 2.1, out],
        ];
      m.quad(...(z === B.z0 ? [q[1], q[0], q[3], q[2]] : q), 'paint', '#1f4f9a');
      const e = z === B.z0 ? -.01 : .01,
        g = q.map(([a, h, d]) => [a + (a > l ? -.14 : .14), h + (h > y + 1.7 ? -.08 : .08), d + e]);
      m.label(...(z === B.z0 ? [g[1], g[0], g[3], g[2]] : g), LABEL.digit(k));
    }
  }
  if (!flight) return;
  const s = (z1 - z0) / n,
    h = RISE / n;
  if (far) {
    m.quad([x0, y, z1], [x1, y, z1], [x1, y + RISE, z0], [x0, y + RISE, z0], 'concrete', c);
    return;
  }
  for (let k = 0; k < n; k++)
    m.box(
      x0,
      y + k * h - (k ? .12 : 0),
      z1 - (k + 1) * s,
      x1,
      y + (k + 1) * h,
      z1 - k * s,
      'concrete',
      shade(c, k % 2 ? .97 : 1),
      '',
    );
  m.quad(
    [x0 - .1, y, z1],
    [x0 - .1, y + 1, z1],
    [x0 - .1, y + RISE + 1, z0],
    [x0 - .1, y + RISE, z0],
    'concrete',
    shade(C, .9),
  );
  m.quad([x0, y, z1], [x0, y + RISE, z0], [x0, y + RISE + 1, z0], [x0, y + 1, z1], 'concrete', shade(C, .9));
  m.bar([x0 - .05, y + 1.02, z1], [x0 - .05, y + RISE + 1.02, z0], .09, 'iron', '#3a4148');
}

export function carPark(m, far) {
  flat(m, X0, Z0, X1, Z1, LEVELS[0] + .01, 'concrete', '#908d86');
  flat(m, X0 - 3.1, RAMP.z0, X0, RAMP.z1, LEVELS[0] + .012, 'asphalt', '#9a9890');
  for (const y of LEVELS.slice(1)) {
    // the decks: whole, but for the hole over the ramp and the one over the stairs
    for (const [a, b, c, d] of [
      [X0, Z0, STAIR.x0, RAMP.z0],
      [B.x1, Z0, X1, RAMP.z0],
      [STAIR.x0, Z0, B.x1, STAIR.z0],
      [STAIR.x0, STAIR.z1, B.x1, RAMP.z0],
      [X0, RAMP.z0, RAMP.x0, Z1],
      [RAMP.x1, RAMP.z0, X1, Z1],
    ]) {
      m.box(a, y - D, b, c, y - .001, d, 'concrete', shade(C, .86), 't');
      m.quad([a, y - D, b], [c, y - D, b], [c, y - D, d], [a, y - D, d], 'concrete', shade(C, .86));
      flat(m, a, b, c, d, y, 'concrete', SLAB);
    }
    for (const [a, b, c, d] of [
      [X0, Z0, X1, Z0 + T],
      [X0, Z0 + T, X0 + T, Z1],
      [X1 - T, Z0 + T, X1, Z1],
      [X0 + T, Z1 - T, RAMP.x0, Z1],
      [RAMP.x1, Z1 - T, X1 - T, Z1],
    ]) {
      wall(m, a, b, c, d, y, PARAPET);
      m.box(a, y - D - .02, b, c, y, d, 'concrete', shade(C, .92), '');
    }
    if (y < TOP) wall(m, RAMP.x0 + SPLAY, RAMP.z0 - .15, RAMP.x1, RAMP.z0 + .05, y, PARAPET);
  }
  for (let k = 0; k < 3; k++) ramp(m, LEVELS[k], far, k === 0);
  wall(m, RAMP.x0, RAMP.z0 - .15, RAMP.x1, RAMP.z0 + .05, TOP, PARAPET);
  wall(m, RAMP.x0 - .1, RAMP.z0, RAMP.x0 + .1, RAMP.z1, TOP, PARAPET);
  m.box(RAMP.x1 - .1, .1, RAMP.z0, RAMP.x1 + .1, LEVELS[1] - D, RAMP.z1, 'concrete', shade(C, .85));
  // Low walls round the ground floor, with the ways in left open: low enough to vault.
  const G = LEVELS[0],
    low = (x0, z0, x1, z1) => m.hold('lowwall', (x0 + x1) / 2, (z0 + z1) / 2, 0, () => wall(m, x0, z0, x1, z1, G, .95));
  low(X0, Z0, GAPS.n[0], Z0 + T);
  low(GAPS.n[1], Z0, X1, Z0 + T);
  low(X0, Z0 + T, X0 + T, GAPS.w[0]);
  low(X1 - T, Z0 + T, X1, Z1);
  low(RAMP.x0 + SPLAY, RAMP.z0 - .15, RAMP.x1, RAMP.z0 + .05);
  low(X0, Z1 - T, X1 - T, Z1);
  // Columns: between the bays, and slender ones along the faces.
  for (const c of COLUMNS) {
    m.box(c.x0, G, c.z0, c.x1, TOP - D, c.z1, 'concrete', shade(C, .94));
    if (!far)
      LEVELS.slice(0, 3).forEach((y, k) => {
        for (const [y0, y1, col] of [
          [.02, .55, '#1a1a1a'],
          [.55, .95, '#e6b822'],
        ])
          m.box(c.x0 - .01, y + y0, c.z0 - .01, c.x1 + .01, y + y1, c.z1 + .01, 'paint', col);
        const x = c.x0 - .015,
          z = (c.z0 + c.z1) / 2;
        m.label([x, y + 1.5, z - .19], [x, y + 1.5, z + .19], [x, y + 2, z + .19], [x, y + 2, z - .19], LABEL.digit(k));
      });
  }
  const post = (x0, z0, x1, z1) => m.box(x0, G, z0, x1, TOP + .3, z1, 'concrete', shade(C, 1.02));
  for (const x of [X0, 414.1, 419.4, 426.4, 432.4, X1 - .45]) post(x, Z0 - .06, x + .45, Z0 + .2);
  for (const x of [X0, 416.7, 421.6, 426.5, 431, X1 - .45]) post(x, Z1 - .2, x + .45, Z1 + .06);
  for (const z of [150.6, 156.6, 162.4, 168.5]) post(X0 - .06, z, X0 + .2, z + .4);
  for (const z of [150.6, 156.6, 162.4, 168.7]) post(X1 - .2, z, X1 + .06, z + .4);
  // The stairs, in their own tower with a roof over the top.
  for (const x of [B.x0, B.x1 - .15]) m.box(x, G, B.z0, x + .15, TOP + 2.6, B.z1, 'concrete', C);
  LEVELS.forEach((y, k) => stairs(m, y, far, k < 3));
  m.box(B.x0 - .2, TOP + 2.6, B.z0 - .2, B.x1 + .2, TOP + 2.8, B.z1 + .2, 'concrete', shade(C, 1.05), '');
  wall(m, STAIR.x0, STAIR.z1 - .05, B.x1 - .15, STAIR.z1 + .05, TOP, 1);
  // Bays, arrows, and the walkway.
  if (!far)
    LEVELS.forEach((y, k) => {
      const h = y + (k ? .012 : .024);
      for (const r of ROWS)
        for (let n = 0; n <= r.n; n++) flat(m, r.x0 + n * BAY - .05, r.z0, r.x0 + n * BAY + .05, r.z1, h, 'paint', LINE);
      flat(m, ROWS[0].x0, ROWS[0].z1 - .05, ROWS[0].x0 + 4 * BAY, ROWS[0].z1 + .05, h, 'paint', LINE);
      for (const [x, z, a] of [
        [437, 160, Math.PI],
        [424, 147, -Math.PI / 2],
        [411.4, 158, 0],
      ])
        arrow(m, x, z, a, h);
      if (k)
        for (const [x, z, a] of [
          [434.6, 156, 0],
          [424, 165.6, Math.PI / 2],
          [414.4, 162, Math.PI],
        ])
          arrow(m, x, z, a, h);
    });
  // The way in: an island with a ticket machine, a post for each barrier, a bar at the height that will go in, and the board.
  const I = ISLAND;
  m.box(I.x0, G, I.z0, I.x1, G + .16, I.z1, 'concrete', '#d8b23a');
  m.hold('machine', 410.6, 172.07, 0, () => {
    m.box(410.42, G + .16, 171.92, 410.78, G + 1.5, 172.22, 'paint', '#1f4f9a');
    m.box(410.44, G + .95, 172.215, 410.76, G + 1.35, 172.235, 'iron', '#20242a');
    m.box(410.44, G + .95, 171.905, 410.76, G + 1.35, 171.925, 'iron', '#20242a');
  });
  for (const [k, z] of [
    ['in', I.z1 - .16],
    ['out', I.z0 + .16],
  ])
    m.box(ARMS[k].x0 - .14, G + .16, z - .13, ARMS[k].x1 + .14, G + 1.12, z + .13, 'paint', '#e6e3da');
  if (!far) {
    for (const z of [169.4, 172.07, 174.8]) m.box(X0 - .32, 2.68, z - .02, X0 - .28, 2.8, z + .02, 'iron', '#333');
    m.box(X0 - .36, 2.5, RAMP.z0 + .1, X0 - .24, 2.7, RAMP.z1 - .1, 'paint', '#f2c21a', '');
    m.label([X0 - .37, 2.5, 171], [X0 - .37, 2.5, 173.2], [X0 - .37, 2.7, 173.2], [X0 - .37, 2.7, 171], LABEL.sign(15));
  }
  const y = TOP + PARAPET - 1.35;
  for (const [a, b, along] of [
    [(X0 + X1) / 2, Z1 + .07, true],
    [X0 - .07, 172, false],
  ]) {
    const L = along ? 4.2 : 2.9,
      H = along ? 1.05 : .72,
      P = (u, v, o) => (along ? [a + u, y + v, b + o] : [a - o, y + v, b + u]);
    if (along) m.box(a - L - .2, y - .1, b - .06, a + L + .2, y + H + .1, b + .1, 'paint', '#1f4f9a', '');
    else m.box(a - .1, y - .1, b - L - .2, a + .06, y + H + .1, b + L + .2, 'paint', '#1f4f9a', '');
    m.label(P(-L, 0, .12), P(L, 0, .12), P(L, H, .12), P(-L, H, .12), LABEL.sign(9));
  }
}

/** What moves or shines in it: the two barrier arms, and the strip lights under the decks. */
export class CarPark {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const M = new THREE.Matrix4(),
      lines = [];
    LEVELS.slice(0, 3).forEach((y) =>
      STRIPS.forEach((z, j) => {
        for (let x = X0 + 3; x < X1 - 2; x += 4.6) if (!(j === 1 && x > B.x0 - 1 && x < B.x1 + 1)) lines.push([x, y + STRIP, z]);
      }),
    );
    this.strips = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.9, .05, .16),
      new THREE.MeshBasicMaterial({ color: '#f4fff2' }),
      lines.length,
    );
    lines.forEach((p, k) => this.strips.setMatrixAt(k, M.makeTranslation(...p)));
    this.strips.computeBoundingSphere();
    this.group.add(this.strips);
    this.lamps = new THREE.InstancedMesh(
      new THREE.BoxGeometry(.1, .16, .5),
      new THREE.MeshBasicMaterial({ color: '#fff3d6' }),
      4,
    );
    LEVELS.forEach((y, k) => this.lamps.setMatrixAt(k, M.makeTranslation(STAIR.box.x0 + .2, y + STRIP - .3, 157.1)));
    this.lamps.computeBoundingSphere();
    this.group.add(this.lamps); // on the wall of the stairs, one a floor
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 16;
    const x = c.getContext('2d');
    for (let k = 0; k < 8; k++) {
      x.fillStyle = k % 2 ? '#d8d6d0' : '#b8261c';
      x.fillRect(k * 16, 0, 16, 16);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    this.arms = ['in', 'out'].map((k) => {
      const a = ARMS[k],
        L = a.z1 - a.z0 - .15,
        g = new THREE.BoxGeometry(L, .1, .05);
      g.translate(L / 2, 0, 0);
      const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map }));
      const pivot = new THREE.Group();
      pivot.position.set((a.x0 + a.x1) / 2, LEVELS[0] + 1.02, k === 'in' ? a.z0 : a.z1);
      pivot.rotation.y = k === 'in' ? -Math.PI / 2 : Math.PI / 2;
      mesh.castShadow = true;
      pivot.add(mesh);
      this.group.add(pivot);
      return { k, mesh, lift: 0 };
    });
  }
  update(game, dt, camera) {
    this.group.visible = Math.hypot(camera.position.x - (X0 + X1) / 2, camera.position.z - (Z0 + Z1) / 2) < 140;
    if (!this.group.visible) return;
    for (const a of this.arms) {
      const s = game.state.park?.[a.k],
        broken = s?.broken > game.state.t;
      a.mesh.visible = !broken;
      a.lift += ((ARMS[a.k].up ? 1 : 0) - a.lift) * Math.min(1, dt * 5);
      a.mesh.rotation.z = a.lift * 1.45;
    }
  }
}
