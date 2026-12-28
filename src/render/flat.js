// The inside of the flat on Linden Court (its rooms and furniture are in core/rooms.js): a hall, a living room, a kitchen, a
// bathroom, a dressing room that leads to the bedroom, a study and a spare room. Built when you come near and let go again
// when you leave, with the walls, curtains and furniture of the houses uptown (homes.js) in colours of its own.
import * as THREE from 'three';
import { STOREY } from '../core/city.js';
import { ROOMS } from '../core/rooms.js';
import { dividers, outer, picture, Plan, screen, stand } from './homes.js';
import { Mesh, shade } from './mesh.js';
import { lightRoom } from './materials.js';
import { dim, FRONT } from './rooms.js';

const L = {
    floor: '#b0855c',
    trim: '#f6f2e8',
    sofa: '#3f5d63',
    quilt: '#8a4a3a',
    kitchen: '#dfe3d6',
    rug: '#a8653e',
    wood: '#6e4a32',
  },
  Y = .16,
  TOP = STOREY - .02,
  NEAR = 24,
  FAR = 34;
/** The colour of the walls, one for each of the cells in rooms.js, and where its lamps hang. */
const TINT = ['#e9dfca', '#dfe6dc', '#f0e6cc', '#e4eef0', '#e8dcd6', '#d9e0ea', '#e2dcc6', '#dfe8dd'];
const LAMPS = [
  [13.7, 2.7],
  [13.7, 7.9],
  [3.4, 2.9],
  [9.2, 2.9],
  [3.9, 8],
  [9.8, 8.2],
  [18.4, 2.7],
  [24.3, 2.8],
  [18.4, 8],
  [24.3, 8],
];

export function interior(r = ROOMS.flat) {
  const m = new Mesh(),
    p = new Plan(m, { P: r.at, R: r.rect }),
    W = r.x1 - r.x0,
    D = r.z1 - r.z0;
  p.floor(0, 0, W, D, Y, 'planks', L.floor);
  p.ceil(0, 0, W, D, TOP);
  // The outer walls. Only the street side has windows; from in here they run left to right as the plan does.
  const holes = (FRONT.flat ?? []).map(([a, b, lo, hi]) => [a - r.x0, b - r.x0, lo < .5 ? Y - .02 : lo, hi]);
  outer(p, W, (s, y, o) => p.at(s, y, o), Y, TOP, holes, TINT[1], L.trim, L.rug);
  outer(p, W, (s, y, o) => p.at(s, y, D - o), Y, TOP, [], TINT[1], L.trim);
  outer(p, D, (s, y, o) => p.at(o, y, s), Y, TOP, [], TINT[1], L.trim);
  outer(p, D, (s, y, o) => p.at(W - o, y, s), Y, TOP, [], TINT[5], L.trim);
  dividers(p, r.plan, Y, TOP, TINT[0], L.trim);
  // Each room in its own colour: a skin of paint over its walls, left open at the doorways.
  r.cells.forEach((c, i) => {
    const u0 = c.x0 - r.x0,
      u1 = c.x1 - r.x0,
      v0 = r.z1 - c.z1,
      v1 = r.z1 - c.z0,
      wet = c.floor === 'tiles',
      bath = i === 3,
      cu = (u0 + u1) / 2,
      cv = (v0 + v1) / 2;
    const skin = (way, k, a, b, side) => {
      const on = r.plan.filter((w) => w[0] === way && Math.abs(w[1] - k) < .01),
        o = k + side * (on.length ? .052 : .004),
        gaps = on.flatMap((w) => w[4]).filter(([g0, g1]) => g0 < b && g1 > a),
        P = (s, y) => (way === 'h' ? p.at(s, y, o) : p.at(o, y, s)),
        eye = p.at(cu, 1.5, cv);
      const face = (s0, s1, lo, hi, tint) => {
          if (s1 > s0 + .01) p.face([P(s0, lo), P(s1, lo), P(s1, hi), P(s0, hi)], eye, 'paint', tint);
        },
        strip = (s0, s1) => {
          if (bath) {
            face(s0, s1, Y + .13, 1.5, '#cfe0e2');
            face(s0, s1, 1.5, 1.56, '#5f8a90');
            face(s0, s1, 1.56, TOP, TINT[i]);
          } else face(s0, s1, Y + .13, TOP, TINT[i]);
        };
      if (!on.length && k < .01 && way === 'h') return;
      let q = a;
      for (const [g0, g1] of [...gaps, [b, b]]) {
        strip(q, g0 - (g1 > g0 ? .08 : 0));
        if (g1 > g0) face(g0 - .08, g1 + .08, Y + 2.16, TOP, TINT[i]);
        q = g1 + .08;
      }
    };
    skin('v', u0, v0, v1, 1);
    skin('v', u1, v0, v1, -1);
    skin('h', v0, u0, u1, 1);
    skin('h', v1, u0, u1, -1);
    if (wet) {
      const q = .4,
        light = bath ? '#e2eaea' : '#e8e2d4',
        dark = bath ? '#8aa9ad' : '#a9785a';
      p.floor(u0, v0, u1, v1, Y + .006, 'paint', light);
      for (let a = 0, u = u0; u < u1 - .01; u += q, a++)
        for (let v = v0 + (a % 2) * q; v < v1 - .01; v += 2 * q)
          p.floor(u, v, Math.min(u1, u + q), Math.min(v1, v + q), Y + .009, 'paint', dark);
    }
  });
  const rug = (u0, v0, u1, v1, c) => {
    p.floor(u0, v0, u1, v1, Y + .012, 'plaster', c);
    p.floor(u0 + .16, v0 + .16, u1 - .16, v1 - .16, Y + .016, 'plaster', shade(c, 1.35));
  };
  rug(3.7, 1.3, 6.9, 3.6, L.rug);
  rug(13.1, .5, 14.3, 9.6, '#6a3a34');
  rug(22.4, 1.2, 25.4, 4.4, '#5b6f86');
  rug(17, 7, 19.8, 9, '#5f6b45');
  rug(8.6, 8.2, 10, 9.4, '#dfe9ea');
  stand(
    m,
    r.things.filter((t) => t.piece).map((t) => ({ kind: t.kind, ...t.piece })),
    L,
    3,
    () => Y,
  );
  // Cupboards on the kitchen wall, a hood over the hob, a plant's worth of pictures.
  for (const [a, b] of [
    [1.52, 2.7],
    [2.74, 3.9],
    [5.72, 6.44],
  ]) {
    p.box(a, 1.55, D - .34, b, 2.3, D - .01, 'paint', shade(L.kitchen, .94), '');
    const mid = (a + b) / 2;
    for (const [q, e] of [
      [a + .02, mid - .01],
      [mid + .01, b - .02],
    ])
      p.box(q, 1.58, D - .36, e, 2.27, D - .34, 'paint', shade(L.kitchen, 1.06), '');
  }
  p.box(4.52, 1.72, D - .5, 5.68, 1.86, D - .01, 'iron', '#a9aca8', '');
  p.box(4.92, 1.86, D - .3, 5.28, TOP, D - .01, 'iron', '#b8bbb6', '');
  for (const [u, v, way, w, k] of [
    [9.4, .03, 0, 1, 0],
    [1.7, 5.83, 0, .7, 1],
    [10.6, 5.83, 0, .7, 2],
    [15.12, 5.4, 1, .8, 3],
    [12.28, 9.4, 1, .6, 0],
    [27.37, 2.8, 1, .9, 2],
    [19.2, 5.67, 0, .8, 1],
    [23, 5.67, 0, .6, 3],
    [27.37, 7, 1, .6, 0],
  ])
    picture(p, L, u, v, Y + 1.4, way, w, k);
  for (const [u, v] of LAMPS) {
    const q = p.at(u, 0, v);
    m.turned(
      q[0],
      q[2],
      [
        [.012, TOP - .5],
        [.012, TOP],
        [0, TOP],
      ],
      'iron',
      '#2a2a2a',
      6,
    );
    m.turned(
      q[0],
      q[2],
      [
        [0, TOP - .6],
        [.22, TOP - .58],
        [.13, TOP - .4],
        [0, TOP - .38],
      ],
      'paint',
      '#fff0cf',
      12,
    );
  }
  return m;
}

export class Flat {
  /** `lamp`: the one lamp that lights rooms, shared with the shops and the houses. */
  constructor(scene, walls, lamp) {
    this.scene = scene;
    this.walls = walls;
    this.light = lamp;
    this.was = { color: lamp.color.clone(), distance: lamp.distance, decay: lamp.decay };
    this.warm = new THREE.Color('#ffdfb0');
    this.to = new THREE.Vector3();
    this.at = new THREE.Vector3();
    this.on = false;
  }
  update(game, dt, now, camera) {
    const r = ROOMS.flat,
      p = game.state.player,
      e = camera.position,
      far = (q) => Math.hypot(q.x - r.door.x, q.z - r.door.z),
      d = Math.min(far(e), far(p));
    if (!this.mesh && d < NEAR) {
      this.mesh = new THREE.Mesh(interior(r).geometry(), this.walls);
      this.mesh.receiveShadow = true;
      this.mesh.matrixAutoUpdate = false;
      const t = r.things.find((q) => q.kind === 'tv');
      this.tube = screen({ things: [{ kind: 'tv', ...t.piece }] }, Y);
      this.scene.add(this.mesh, this.tube.mesh);
    } else if (this.mesh && d > FAR && p.room !== 'flat') {
      this.mesh.geometry.dispose();
      this.mesh.removeFromParent();
      this.tube.mesh.removeFromParent();
      this.tube.free();
      this.mesh = this.tube = null;
    }
    if (this.mesh) {
      const near = p.room === 'flat';
      this.mesh.castShadow = near;
      this.mesh.renderOrder = near ? -1 : 1;
    } /* its ceiling keeps the sun out, which only matters in here; from the street it is drawn last, so what the front wall hides costs nothing */
    this.tube?.update(p.watching?.id === 'flat', now);
    const here = p.room === 'flat',
      hour = game.hour() % 24,
      day = Math.max(0, Math.min(1, (hour - 6) / 2, (19.5 - hour) / 2)),
      K = this.light;
    if (here) {
      const u = p.x - r.x0,
        v = r.z1 - p.z,
        cell = r.cells.find((c) => p.x >= c.x0 && p.x <= c.x1 && p.z >= c.z0 && p.z <= c.z1),
        own = LAMPS.filter(([a, b]) => {
          const q = r.at(a, b);
          return !cell || (q.x > cell.x0 && q.x < cell.x1 && q.z > cell.z0 && q.z < cell.z1);
        });
      const [a, b] = own.sort((q, w) => Math.hypot(q[0] - u, q[1] - v) - Math.hypot(w[0] - u, w[1] - v))[0],
        q = r.at(a, b);
      this.to.set(q.x, TOP - .85, q.z);
      if (!this.on) this.at.copy(this.to);
      else this.at.lerp(this.to, 1 - Math.exp(-dt * 5));
      K.position.copy(this.at);
      K.color.copy(this.warm);
      K.distance = 12;
      K.decay = 1.1;
      K.intensity = 15 - day * 5;
      lightRoom(r, 0, STOREY, dim(hour));
    } else if (this.on) {
      K.color.copy(this.was.color);
      K.distance = this.was.distance;
      K.decay = this.was.decay;
      K.position.set((r.x0 + r.x1) / 2, STOREY - .9, (r.z0 + r.z1) / 2);
    }
    this.on = here;
  }
}
