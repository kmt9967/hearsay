// The insides of the rooms in core/rooms.js: floor, ceiling and inner walls (with the shop windows and the door left open),
// and the furniture the rules make solid, drawn where the rules put it. Also the street doors, which swing open as somebody
// comes near, and one warm lamp that hangs in whichever room you are in.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROOMS, STALL } from '../core/rooms.js';
import { BUILDINGS, STOREY, WALL, PITCH, isOpen } from '../core/city.js';
import { HALLS } from '../core/halls.js';
import { SIGN, cellOf } from './houses.js';
import { grounded, lightRoom, shared } from './materials.js';
import { shade } from './mesh.js';

/** How each room looks: its floor (boards, or tiles of two colours and a size), its walls above and below (`dado`: boards or paint to
 *  the height of a chair's back), `low` the colour of its woodwork, `beams` across the ceiling, the carpets. */
const LOOK = {
  tailor: {
    floor: ['planks', '#b08a62'],
    wall: ['paint', '#e6dccb'],
    dado: ['planks', '#7a5638'],
    low: '#5e3b2a',
    lino: ['#ece6d8', '#6a2f2c'],
  },
  cafe: {
    floor: ['planks', '#c49a70'],
    wall: ['paint', '#f0e2c4'],
    dado: ['planks', '#8a4a38'],
    low: '#7b3a2c',
    beams: '#7a5236',
    rug: ['#7a3a2c', '#d8b878', '#a8583c'],
  },
  bar: {
    floor: ['planks', '#6e5038'],
    wall: ['paint', '#c2a47e'],
    dado: ['planks', '#4a2e1c'],
    low: '#3a2418',
    beams: '#3e2818',
    rug: ['#3a2a20', '#a8843e', '#6a2a26'],
    above: '#e4d6b8',
  },
  press: { floor: ['planks', '#9a8a74'], wall: ['paint', '#d9d6cc'], dado: ['paint', '#6f7c80'], low: '#3f4a52' },
  garage: { floor: ['concrete', '#a4a09a'], wall: ['brick', '#b8a294'], low: '#4a4a48', above: '#cfcac0' },
  clinic: { floor: ['tiles', '#e9eeea', '#a9c4c0', .8], wall: ['paint', '#eef0ec'], dado: ['paint', '#a8c8c2'], low: '#6a8a88' },
  home: {
    floor: ['planks', '#a07a56'],
    wall: ['paint', '#e8d9bc'],
    dado: ['paint', '#b8a27c'],
    low: '#5a4632',
    beams: '#6a4a30',
    rug: ['#4f3a2c', '#c9a86a', '#7a3f34'],
  },
  warden: { floor: ['tiles', '#cfc9ba', '#8f8f86', .8], wall: ['paint', '#dcdfd6'], dado: ['paint', '#5a7488'], low: '#1f3550' },
  diner: { floor: ['tiles', '#ece6da', '#8e4a40', .6], wall: ['paint', '#f2e4d4'], dado: ['paint', '#a05a50'], low: '#8e3634' },
  grocer: { floor: ['tiles', '#e6e6dc', '#c2d0c0', .9], wall: ['paint', '#eef0e6'], dado: ['paint', '#b8cfb8'], low: '#2f6a4a' },
  grand: {
    floor: ['tiles', '#ece2cc', '#7a5c4a', .9],
    wall: ['paint', '#ecdcb8'],
    dado: ['planks', '#6a4028'],
    low: '#5a2430',
    rug: ['#5a1c28', '#d8b05a', '#8c3440'],
  },
  outfit: {
    floor: ['planks', '#c0a078'],
    wall: ['paint', '#e4dcec'],
    dado: ['paint', '#b8a8cc'],
    low: '#4a3560',
    lino: ['#ece8f0', '#5a4a78'],
  },
  catch: { floor: ['planks', '#b8a488'], wall: ['planks', '#cfe0e6'], low: '#2a5a78', beams: '#8a765c' },
  chemist: {
    floor: ['tiles', '#edefe8', '#b8cfc2', .6],
    wall: ['paint', '#eef2ea'],
    dado: ['paint', '#a8c8b8'],
    low: '#2f7a5a',
  },
  electric: {
    floor: ['tiles', '#d8d4ca', '#a8a49a', .6],
    wall: ['paint', '#e6e4da'],
    dado: ['paint', '#9aaabf'],
    low: '#2f4a7a',
  },
  kiosk: { floor: ['tiles', '#e2dfd4', '#b8b4a8', .6], wall: ['paint', '#eeeade'], dado: ['paint', '#a87468'], low: '#a8322a' },
  flat: { floor: ['planks', '#b48a60'], wall: ['plaster', '#dfe6dc'], low: '#5a4a3a' },
};
const DADO = 1.02;
/** The ground-floor openings of a front that is not a shop front, as houses.js drew them outside, so the room's own wall
 *  has its windows and door in the same places: [x from, x to, bottom, top]. */
export const FRONT = {};
const Y = .14; // the floor stands on the pavement

/** A floor of tiles in two colours, `q` metres each: every tile is one face, so nothing lies on anything and flickers. */
function tiles(m, x0, z0, x1, z1, y, [a, b], q) {
  const nx = Math.max(1, Math.round((x1 - x0) / q)),
    nz = Math.max(1, Math.round((z1 - z0) / q)),
    w = (x1 - x0) / nx,
    d = (z1 - z0) / nz;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const X = x0 + i * w,
        Z = z0 + j * d;
      m.quad([X, y, Z + d], [X + w, y, Z + d], [X + w, y, Z], [X, y, Z], 'paint', (i + j) % 2 ? b : a);
    }
}
/** The boards and mouldings of a room's walls, drawn from `y0` to `y1`: the same holes, cut to that band. */
const band = (holes, y0, y1) =>
  holes.map(([a, e, lo, hi]) => [a, e, Math.min(y1, Math.max(y0, lo)), Math.max(y0, Math.min(y1, hi))]);
/** Every room, into one mesh. */
export function furnish(m, pick = () => true) {
  for (const r of Object.values(ROOMS)) if (!r.plan && pick(r)) room(m, r);
} /* one with several rooms is built when somebody comes near: flat.js */

/** A wall from A to B (the room on its right as you walk A to B), from y0 to y1, with holes [from, to, bottom, top] along it. */
function wall(m, ax, az, bx, bz, y0, y1, holes, mat, tint) {
  const len = Math.hypot(bx - ax, bz - az),
    ux = (bx - ax) / len,
    uz = (bz - az) / len,
    P = (u, y) => [ax + ux * u, y, az + uz * u];
  const strip = (u0, u1, lo, hi) => {
    if (u1 - u0 > .001 && hi - lo > .001) m.quad(P(u0, lo), P(u1, lo), P(u1, hi), P(u0, hi), mat, tint);
  };
  let u = 0;
  for (const [a, b, lo, hi] of holes.sort((p, q) => p[0] - q[0])) {
    strip(u, a, y0, y1);
    strip(a, b, y0, lo);
    strip(a, b, hi, y1);
    u = b;
  }
  strip(u, len, y0, y1);
}

function room(m, r) {
  const L = LOOK[r.id],
    { x0, x1, z0, z1 } = r,
    top = STOREY - .02,
    b = BUILDINGS.find((q) => (q.place ?? q.venue) === r.id),
    front = r.side === 's';
  if (L.floor[0] === 'tiles') tiles(m, x0, z0, x1, z1, Y + .02, L.floor.slice(1), L.floor[3] ?? .8);
  else
    m.quad(
      [x0, Y + .02, z1],
      [x1, Y + .02, z1],
      [x1, Y + .02, z0],
      [x0, Y + .02, z0],
      L.floor[0],
      L.floor[1],
    ); /* over any path of the yard that runs under the building */
  m.quad([x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1], 'paint', L.above ?? '#f2ede2');
  // The shop front, seen from inside: two windows and the door, exactly where the street side has them.
  const mid = (b.x0 + b.x1) / 2,
    glass = STOREY - .75,
    holes = FRONT[r.id] ?? [
      [b.x0 + .7, mid - 1.35, Y, glass],
      [mid - .75, mid + .75, Y, 2.95],
      [mid + 1.35, b.x1 - .7, Y, glass],
    ];
  const along = (x) => (front ? x1 - x : x - x0),
    inFront = holes.map(([a, e, lo, hi]) => {
      const p = along(a),
        q = along(e);
      return [Math.min(p, q), Math.max(p, q), lo, hi];
    });
  const [wm, wt] = L.wall;
  /* boards or paint to the height of a chair's back, then the colour of the wall */
  for (const [y0, y1, mat, tint] of L.dado
    ? [
        [Y, DADO, ...L.dado],
        [DADO, top, wm, wt],
      ]
    : [[Y, top, wm, wt]]) {
    const open = band(inFront, y0, y1);
    if (front) {
      wall(m, x1, z1, x0, z1, y0, y1, open, mat, tint);
      wall(m, x0, z0, x1, z0, y0, y1, [], mat, tint);
    } else {
      wall(m, x0, z0, x1, z0, y0, y1, open, mat, tint);
      wall(m, x1, z1, x0, z1, y0, y1, [], mat, tint);
    }
    wall(m, x0, z1, x0, z0, y0, y1, [], mat, tint);
    wall(m, x1, z0, x1, z1, y0, y1, [], mat, tint);
  }
  // Skirting, a picture rail, and lamps on the ceiling.
  for (const [ax, az, bx, bz] of [
    [x0, z0, x0 + .02, z1],
    [x1 - .02, z0, x1, z1],
    front ? [x0, z0, x1, z0 + .02] : [x0, z1 - .02, x1, z1],
  ]) {
    m.box(ax, Y, az, bx, Y + .16, bz, 'paint', L.low);
    if (L.dado) m.box(ax, DADO - .03, az, bx, DADO + .03, bz, 'paint', shade(L.low, 1.2));
    m.box(ax, top - .14, az, bx, top, bz, 'paint', '#fbf8f0', '');
  } /* boards with a thickness: flat on the wall they flickered with it */
  if (L.beams)
    for (let n = Math.round((x1 - x0) / 4.4), k = 1; k < n; k++) {
      const x = x0 + ((x1 - x0) * k) / n;
      m.box(x - .1, top - .24, z0, x + .1, top, z1, 'planks', L.beams, 't');
    }
  const across = Math.max(2, Math.round((x1 - x0) / 6.6)),
    deep = z1 - z0 > 12 ? 2 : 1;
  for (let k = 0; k < across; k++)
    for (let j = 0; j < deep; j++) {
      const x = x0 + ((x1 - x0) * (k + .5)) / across,
        z = z0 + ((z1 - z0) * (j + .5)) / deep;
      if (r.id === 'grand' && Math.abs(x - r.door.x) < 4 && j === 1) continue;
      m.turned(
        x,
        z,
        [
          [.02, top - .6],
          [.02, top],
          [0, top],
        ],
        'iron',
        '#2a2a2a',
        6,
      );
      m.turned(
        x,
        z,
        [
          [0, top - .62],
          [.34, top - .6],
          [.22, top - .42],
          [0, top - .4],
        ],
        'paint',
        '#efe2c0',
        12,
      );
    }
  for (const t of r.things)
    if (!t.piece) (THING[t.kind] ?? THING.box)(m, t, r); /* the rest comes when you are near: furniture.js */
  for (const b of r.booths ?? []) booth(m, b);
  for (const s of r.seats) if (s.chair) chair(m, s.x - Math.sin(s.a) * .05, s.z - Math.cos(s.a) * .05, s.a);
  if (['cafe', 'bar', 'diner', 'catch'].includes(r.id))
    for (const t of r.things)
      if (t.kind === 'table')
        for (const k of [0, 1]) {
          const a = k * Math.PI + (r.side === 's' ? 0 : Math.PI);
          chair(m, t.x + Math.sin(a) * .9, t.z + Math.cos(a) * .9, a + Math.PI);
        }
}

const STOCK = {
  chemist: ['#eef2ee', '#7ab09a', '#f0e6d0', '#c8dce4', '#ffffff', '#d8a0a0', '#5a8a7a'],
  electric: ['#3a3632', '#8a5a32', '#d8cdb0', '#2c4a5a', '#a8a296', '#5a2a22', '#e0d8c4'],
}; /* what stands on the shelves, where it is not groceries */
const box = (m, t, y0, y1, mat, tint, inset = 0) =>
  m.box(t.x0 + inset, y0, t.z0 + inset, t.x1 - inset, y1, t.z1 - inset, mat, tint);
function chair(m, x, z, a) {
  const s = Math.sin(a),
    c = Math.cos(a),
    P = (u, v) => [x + c * u + s * v, z - s * u + c * v];
  for (const [u, v] of [
    [-.2, -.2],
    [.2, -.2],
    [-.2, .2],
    [.2, .2],
  ]) {
    const [px, pz] = P(u, v);
    m.box(px - .02, Y, pz - .02, px + .02, Y + .45, pz + .02, 'planks', '#5a3c26');
  }
  m.box(x - .24, Y + .45, z - .24, x + .24, Y + .5, z + .24, 'planks', '#6a4a30');
  const [bx, bz] = P(0, -.22);
  m.box(
    bx - .22 * Math.abs(c) - .02,
    Y + .5,
    bz - .22 * Math.abs(s) - .02,
    bx + .22 * Math.abs(c) + .02,
    Y + .95,
    bz + .22 * Math.abs(s) + .02,
    'planks',
    '#6a4a30',
  );
}
/** What a changing booth has besides its sides and its curtain (render/booths.js): the rail and its rings' board, a mirror on the
 *  back wall, two hooks with a coat hanger on one, a strip of mat. It opens towards -x. */
function booth(m, b) {
  const h = STALL / 2 - .03,
    x0 = b.x - .68,
    x1 = b.x + .66,
    z = b.z;
  m.bar([x0, Y + 2.06, z - h], [x0, Y + 2.06, z + h], .016, 'iron', '#b8954a');
  m.box(x0 - .05, Y + 2.1, z - h, x0 - .02, Y + 2.24, z + h, 'planks', '#7a5638');
  m.box(x0 + .12, Y + .02, z - .5, x1 - .1, Y + .035, z + .5, 'plaster', '#8a5a4a');
  m.box(x1 - .03, Y + .42, z - .3, x1 - .004, Y + 1.94, z + .3, 'planks', '#5a3a26');
  m.quad(
    [x1 - .034, Y + .47, z - .25],
    [x1 - .034, Y + .47, z + .25],
    [x1 - .034, Y + 1.89, z + .25],
    [x1 - .034, Y + 1.89, z - .25],
    'iron',
    '#c8d4dc',
  );
  for (const x of [b.x + .1, b.x + .4]) {
    m.box(x - .03, Y + 1.66, z + h - .02, x + .03, Y + 1.76, z + h, 'planks', '#5a3a26');
    m.bar([x, Y + 1.7, z + h - .02], [x, Y + 1.72, z + h - .1], .01, 'iron', '#b8954a');
  }
  const x = b.x + .1,
    w = z + h - .09;
  m.bar([x, Y + 1.72, w], [x, Y + 1.64, w], .005, 'iron', '#9a9a92');
  m.bar([x - .2, Y + 1.56, w], [x, Y + 1.64, w], .012, 'planks', '#c49a6a');
  m.bar([x, Y + 1.64, w], [x + .2, Y + 1.56, w], .012, 'planks', '#c49a6a');
  m.bar([x - .2, Y + 1.56, w], [x + .2, Y + 1.56, w], .008, 'planks', '#c49a6a');
}
/** What hangs on the rails: how wide each is at each height, from the neck down, and how thick; with sleeves to where. */
const CLOTHS = {
  coat: ['#6f7378', '#9c3a32', '#283a5c', '#b8922e', '#3f5f45', '#5a4232'],
  shirt: ['#e9e6dc', '#8fa8c8', '#c9b48a', '#a4483e', '#7d9a86'],
  dress: ['#b5483f', '#3f5f7a', '#d9b46a', '#6a8f6c', '#8a4a6a'],
  trousers: ['#3a3d44', '#7a6248', '#2f4561', '#55584c'],
};
const CUT = {
  coat: {
    rows: [
      [1.49, .07, .03],
      [1.445, .19, .035],
      [1.2, .185, .05],
      [.68, .225, .055],
    ],
    cuff: .86,
  },
  shirt: {
    rows: [
      [1.49, .06, .02],
      [1.45, .185, .024],
      [1.2, .18, .034],
      [.86, .19, .034],
    ],
    cuff: 1.2,
  },
  dress: {
    rows: [
      [1.47, .1, .018],
      [1.4, .15, .026],
      [1.12, .125, .03],
      [.56, .24, .05],
    ],
  },
  trousers: {
    rows: [
      [1.43, .17, .022],
      [1.38, .175, .026],
      [.82, .165, .024],
    ],
  },
};
/** One garment on its hanger. `at(u, w, y)` places a point: along the rail, across it, and up; `turn` twists it a little on its hook. */
function garment(m, at, u, kind, tint, turn) {
  const { rows, cuff } = CUT[kind],
    P = (w, y, t) => at(u + t + w * turn, w, y),
    dim = shade(tint, .72);
  const face = (a, b, c, d, n, hue = tint, low = hue) => {
    const [A, B, C, D] = [a, b, c, d].map((q) => P(...q)),
      e = B.map((v, k) => v - A[k]),
      f = D.map((v, k) => v - A[k]),
      o = at(...n),
      z = at(0, 0, 0),
      g = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    g[0] * (o[0] - z[0]) + g[1] * (o[1] - z[1]) + g[2] * (o[2] - z[2]) >= 0
      ? m.quad(A, B, C, D, 'paint', low, hue)
      : m.quad(B, A, D, C, 'paint', low, hue);
  }; /* whichever way round faces outwards */
  m.bar(at(u, 0, 1.6), at(u, 0, rows[0][0] - .01), .008, 'iron', '#b0b0aa');
  if (kind === 'trousers') for (const s of [-1, 1]) m.bar(at(u, 0, 1.5), at(u, s * .19, 1.425), .012, 'planks', '#c49a6a');
  for (let k = 0; k + 1 < rows.length; k++) {
    const [y1, w1, t1] = rows[k],
      [y0, w0, t0] = rows[k + 1],
      low = k + 2 === rows.length ? shade(tint, .84) : tint;
    for (const s of [-1, 1]) {
      for (const f of [-1, 1])
        face([0, y0, f * t0], [s * w0, y0, f * t0 * .45], [s * w1, y1, f * t1 * .45], [0, y1, f * t1], [f, 0, 0], tint, low);
      face(
        [s * w0, y0, -t0 * .45],
        [s * w0, y0, t0 * .45],
        [s * w1, y1, t1 * .45],
        [s * w1, y1, -t1 * .45],
        [0, s, k ? 0 : 1],
        tint,
        low,
      );
    }
  }
  if (cuff)
    for (const s of [-1, 1]) {
      const o = .19,
        w = .255,
        y = 1.44,
        t = rows[1][2] * .8;
      for (const f of [-1, 1])
        face(
          [s * (w - .085), cuff, f * t],
          [s * w, cuff, f * t * .7],
          [s * (o + .015), y - .02, f * t * .7],
          [s * (o - .06), y - .02, f * t],
          [f, 0, 0],
          shade(tint, .95),
          dim,
        );
      face(
        [s * w, cuff, -t * .7],
        [s * w, cuff, t * .7],
        [s * (o + .015), y - .02, t * .7],
        [s * (o + .015), y - .02, -t * .7],
        [0, s, 0],
        tint,
        dim,
      );
    }
  if (kind === 'coat' || kind === 'shirt') {
    for (const f of [-1, 1])
      face(
        [-.065, 1.45, f * .036],
        [.065, 1.45, f * .036],
        [.055, 1.515, f * .026],
        [-.055, 1.515, f * .026],
        [f, 0, 0],
        shade(tint, .82),
      );
    face(
      [-.006, rows.at(-1)[0] + .02, rows.at(-1)[2] + .003],
      [.006, rows.at(-1)[0] + .02, rows.at(-1)[2] + .003],
      [.006, 1.45, rows[1][2] + .004],
      [-.006, 1.45, rows[1][2] + .004],
      [1, 0, 0],
      shade(tint, .5),
    );
  } /* a collar, and where it buttons */
}
const THING = {
  box: (m, t) =>
    t.round
      ? m.turned(
          t.x,
          t.z,
          [
            [t.r, Y],
            [t.r, Y + t.top],
            [0, Y + t.top],
          ],
          'planks',
          '#7a5a3a',
          12,
        )
      : box(m, t, Y, Y + t.top, 'planks', '#7a5a3a'),
  counter: (m, t, r) => {
    const wood = r.id === 'bar' ? '#4a2c1a' : r.id === 'clinic' ? '#dcdcd4' : '#6e4a30';
    box(m, t, Y, Y + t.top - .05, 'planks', wood);
    m.box(
      t.x0 - .06,
      Y + t.top - .05,
      t.z0 - .06,
      t.x1 + .06,
      Y + t.top,
      t.z1 + .06,
      r.id === 'clinic' ? 'paint' : 'stone',
      r.id === 'bar' ? '#2a1a12' : '#d8d2c4',
    );
    box(m, t, Y, Y + .12, 'paint', '#2a1e16', -.02);
  },
  case: (m, t) => {
    box(m, t, Y + 1.05, Y + 1.08, 'iron', '#9a9a92');
    m.box(t.x0 + .05, Y + 1.08, t.z0 + .05, t.x1 - .05, Y + 1.36, t.z1 - .05, 'paint', '#cfe0e4');
    for (let k = 0; k < 6; k++) {
      const x = t.x0 + .4 + (k * (t.x1 - t.x0 - .8)) / 5;
      m.turned(
        x,
        (t.z0 + t.z1) / 2,
        [
          [.12, Y + 1.1],
          [.13, Y + 1.16],
          [0, Y + 1.19],
        ],
        'paint',
        ['#c08a4a', '#e0b070', '#8a4a2a'][k % 3],
        8,
      );
    }
  },
  shelf: (m, t, r) => {
    box(m, t, Y, Y + t.top, 'planks', '#5a3a26');
    const n = 5,
      items =
        r.id === 'bar'
          ? ['#3a6a3a', '#8a5a2a', '#c8c0a0', '#5a2a2a']
          : r.id === 'tailor' || r.id === 'outfit'
            ? ['#2f2a26', '#4a4a46', '#7a2e2e', '#26425e']
            : r.id === 'diner'
              ? ['#f2efe6', '#c8d8d4', '#d8483a', '#e8c860']
              : r.id === 'catch'
                ? ['#e8f0f0', '#3a7a9a', '#c8a050', '#5a8a6a']
                : r.id === 'grocer'
                  ? ['#c8483a', '#e0b040', '#4a8a5a', '#e8e0d0']
                  : r.id === 'grand'
                    ? ['#4a2c1a', '#54341f', '#3e2415', '#c8a048']
                    : ['#c8b08a', '#8a6a4a', '#e8e0d0', '#6a8aa0'];
    const zf = Math.abs(t.z0 - r.z0) < Math.abs(t.z1 - r.z1) ? t.z1 : t.z0,
      dz = zf === t.z1 ? 1 : -1;
    for (let k = 1; k <= n; k++) {
      const y = Y + (t.top * k) / (n + 1);
      m.box(t.x0, y, Math.min(zf, zf + dz * .32), t.x1, y + .03, Math.max(zf, zf + dz * .32), 'planks', '#6a4a30');
      for (let x = t.x0 + .15; x < t.x1 - .15; x += .28) {
        const h = .16 + ((x * 13 + k) % 3) * .05,
          z = zf + dz * .16;
        r.id === 'diner' || (r.id === 'catch' && k < 3)
          ? m.turned(
              x,
              z,
              [
                [.04, y + .03],
                [.075, y + .06],
                [.075, y + .15],
                [.065, y + .15],
                [0, y + .06],
              ],
              'paint',
              items[Math.floor(x * 7 + k) % 4],
              8,
            )
          : r.id === 'bar' || r.id === 'catch'
            ? m.turned(
                x,
                z,
                [
                  [.045, y + .03],
                  [.045, y + h + .06],
                  [.015, y + h + .14],
                  [0, y + h + .14],
                ],
                'paint',
                items[Math.floor(x * 7 + k) % 4],
                6,
              )
            : m.box(x - .1, y + .03, z - .1, x + .1, y + .03 + h, z + .1, 'paint', items[Math.floor(x * 7 + k) % 4]);
      }
    }
  },
  rack: (m, t) => {
    const long = t.x1 - t.x0 > t.z1 - t.z0,
      a0 = long ? t.x0 : t.z0,
      a1 = long ? t.x1 : t.z1,
      c = long ? (t.z0 + t.z1) / 2 : (t.x0 + t.x1) / 2,
      P = (u, y) => (long ? [u, y, c] : [c, y, u]);
    for (const u of [a0 + .05, a1 - .05]) m.bar(P(u, Y), P(u, Y + 1.6), .03, 'iron', '#3a3a3a');
    m.bar(P(a0, Y + 1.58), P(a1, Y + 1.58), .025, 'iron', '#8a8a86');
    const G = ['coat', 'shirt', 'dress', 'coat', 'trousers', 'shirt'],
      first = Math.floor(a0 + c) % G.length,
      Q = (u, w, y) => (long ? [u, Y + y, c + w] : [c + w, Y + y, u]); /* half a dozen of a kind together, as a shop hangs them */
    for (let u = a0 + .22, k = 0; u < a1 - .2; k++) {
      const kind = G[(first + Math.floor(k / 7)) % G.length],
        hue = CLOTHS[kind][(Math.floor(k / 7) * 2 + (k % 7 > 3 ? 1 : 0) + first) % CLOTHS[kind].length];
      garment(m, Q, u, kind, shade(hue, .92 + ((k * 5) % 4) * .05), (((k * 7) % 5) - 2) * .05);
      u += kind === 'coat' ? .155 : .125;
      if (k % 7 === 6) u += .09;
    }
  },
  pillar: (m, t) => {
    m.turned(
      t.x,
      t.z,
      [
        [t.r * 1.25, Y],
        [t.r * 1.25, Y + .3],
        [t.r * .85, Y + .4],
        [t.r * .75, STOREY - .5],
        [t.r * 1.2, STOREY - .3],
        [t.r * 1.2, STOREY - .02],
      ],
      'paint',
      '#efe6d4',
      20,
    );
    m.turned(
      t.x,
      t.z,
      [
        [t.r * .92, Y + .4],
        [t.r * .95, Y + .46],
        [t.r * .88, Y + .5],
      ],
      'iron',
      '#c9a050',
      20,
    );
    m.turned(
      t.x,
      t.z,
      [
        [t.r * .8, STOREY - .56],
        [t.r * .86, STOREY - .52],
        [t.r * .8, STOREY - .48],
      ],
      'iron',
      '#c9a050',
      20,
    );
  },
  lifted: () => {}, // the car on the lift: furniture.js
  liftpost: (m, t) => {
    box(m, t, Y, Y + t.top, 'metal', '#c4a43a');
    box(m, t, Y, Y + .06, 'iron', '#4a4e50', -.08);
  },
  bars: (m, t) => {
    const wide = t.x1 - t.x0 > t.z1 - t.z0,
      a = wide ? t.x0 : t.z0,
      e = wide ? t.x1 : t.z1,
      c = wide ? (t.z0 + t.z1) / 2 : (t.x0 + t.x1) / 2,
      n = Math.round((e - a) / .13),
      P = (u, y) => (wide ? [u, y, c] : [c, y, u]);
    for (let k = 0; k <= n; k++)
      m.bar(
        P(a + ((e - a) * k) / n, Y),
        P(a + ((e - a) * k) / n, Y + t.top),
        k % 16 && k !== n ? .026 : .06,
        'iron',
        '#3a3e42',
      );
    for (const y of [.06, 1.1, t.top]) m.bar(P(a, Y + y), P(e, Y + y), .05, 'iron', '#3a3e42');
  },
  lino: (m, t, r) => {
    tiles(m, t.x0, t.z0, t.x1, t.z1, Y + .03, LOOK[r.id].lino ?? ['#e8e4da', '#5a6a72'], .6);
  },
  /** A carpet: a border, a line of another colour, the field and a row of lozenges, each its own strip of floor. */
  rug: (m, t, r) => {
    const [a, b, c] = LOOK[r.id].rug ?? ['#7a2430', '#c9a86a', '#8c3440'],
      S = Math.min(t.x1 - t.x0, t.z1 - t.z0),
      e = Math.min(.3, S * .12),
      y = Y + .032,
      flat = (x0, z0, x1, z1, tint) => m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], 'plaster', tint);
    const ring = (i, o, tint) => {
      flat(t.x0 + i, t.z0 + i, t.x1 - i, t.z0 + o, tint);
      flat(t.x0 + i, t.z1 - o, t.x1 - i, t.z1 - i, tint);
      flat(t.x0 + i, t.z0 + o, t.x0 + o, t.z1 - o, tint);
      flat(t.x1 - o, t.z0 + o, t.x1 - i, t.z1 - o, tint);
    };
    ring(0, e, a);
    ring(e, e + .07, b);
    flat(t.x0 + e + .07, t.z0 + e + .07, t.x1 - e - .07, t.z1 - e - .07, c);
    m.box(t.x0, Y + .02, t.z0, t.x1, y - .001, t.z1, 'plaster', a, 'bt');
    const long = t.x1 - t.x0 > t.z1 - t.z0,
      L = long ? t.x1 - t.x0 : t.z1 - t.z0,
      n = Math.max(1, Math.round((L - e * 2) / (S * .55))),
      h = S * .2,
      cx = (t.x0 + t.x1) / 2,
      cz = (t.z0 + t.z1) / 2;
    for (let k = 0; k < n; k++) {
      const o = ((k - (n - 1) / 2) * (L - e * 2 - .14)) / n,
        x = long ? cx + o : cx,
        z = long ? cz : cz + o;
      for (const [q, up, tint] of [
        [h, .005, b],
        [h * .6, .01, a],
      ])
        m.quad([x - q, y + up, z], [x, y + up, z + q], [x + q, y + up, z], [x, y + up, z - q], 'plaster', tint);
    }
  },
  aisle: (m, t, r) => {
    const mid = (t.z0 + t.z1) / 2,
      hue = STOCK[r.id] ?? ['#c8483a', '#e0b040', '#4a8a5a', '#3a6a9a', '#e8e0d0', '#8a5a9a', '#d87a3a'];
    box(m, t, Y, Y + .16, 'iron', '#c8ccc6');
    m.box(t.x0, Y + .16, mid - .03, t.x1, Y + t.top, mid + .03, 'iron', '#e2e4de');
    m.box(t.x0 - .03, Y, t.z0, t.x0 + .03, Y + t.top, t.z1, 'iron', '#d4d8d2');
    m.box(t.x1 - .03, Y, t.z0, t.x1 + .03, Y + t.top, t.z1, 'iron', '#d4d8d2');
    for (let k = 0; k < 4; k++) {
      const y = Y + .16 + k * .4;
      if (k) m.box(t.x0, y - .03, t.z0 + .04, t.x1, y, t.z1 - .04, 'iron', '#dde0da');
      for (const side of [-1, 1])
        for (let x = t.x0 + .12, n = 0; x < t.x1 - .3; n++) {
          const g = Math.floor((x - t.x0) / 1.3) + k * 3 + (side > 0 ? 2 : 0),
            w = .14 + (g % 3) * .05,
            h = .17 + (g % 4) * .035,
            z = mid + side * .27;
          if ((n * 7 + g) % 11) m.box(x, y, z - .12, x + w, y + h, z + .12, 'paint', shade(hue[g % 7], .9 + (n % 3) * .08));
          x += w + .03;
        }
    }
  },
  fridge: (m, t, r) => {
    // tall cabinets with glass fronts, bottles on lit shelves
    const f = r.side === 's' ? 1 : -1,
      back = f > 0 ? t.z0 : t.z1,
      face = f > 0 ? t.z1 : t.z0,
      n = Math.round((t.x1 - t.x0) / 1.3),
      w = (t.x1 - t.x0) / n,
      zs = (a, b) => [Math.min(a, b), Math.max(a, b)],
      inner = back + f * .06,
      [i0, i1] = zs(inner, face - f * .05);
    m.box(t.x0, Y, Math.min(back, back + f * .06), t.x1, Y + t.top, Math.max(back, back + f * .06), 'paint', '#f4f6f4');
    box(m, t, Y, Y + .2, 'paint', '#3a4044');
    box(m, t, Y + t.top - .2, Y + t.top, 'paint', '#2f6a8a');
    for (let k = 0; k <= n; k++)
      m.box(t.x0 + k * w - .03, Y + .2, t.z0, t.x0 + k * w + .03, Y + t.top - .2, t.z1, 'paint', '#e8ecea');
    for (let j = 0; j < 4; j++) {
      const y = Y + .22 + j * .41;
      m.box(t.x0 + .03, y, i0, t.x1 - .03, y + .02, i1, 'iron', '#cfd6d6');
      for (let x = t.x0 + .12, q = 0; x < t.x1 - .08; x += .125, q++) {
        if ((x - t.x0) % w < .08 || (x - t.x0) % w > w - .07 || (q * 5 + j) % 13 === 4) continue;
        const g = Math.floor((x - t.x0) / .65) + j,
          z = face - f * .15;
        m.turned(
          x,
          z,
          j < 2 && g % 3
            ? [
                [.036, y + .02],
                [.036, y + .17],
                [.014, y + .24],
                [.014, y + .27],
                [0, y + .27],
              ]
            : [
                [.04, y + .02],
                [.04, y + .2],
                [.02, y + .25],
                [0, y + .25],
              ],
          'paint',
          ['#f6f6f0', '#d8b03a', '#6aa05a', '#b84a34', '#e8e4d0'][g % 5],
          7,
        );
      }
    }
    for (let k = 0; k < n; k++) {
      const [a, b] = zs(face, face + f * .035);
      m.box(t.x0 + (k + 1) * w - .12, Y + .8, a, t.x0 + (k + 1) * w - .09, Y + 1.3, b, 'iron', '#c8ccca');
    }
  },
  sets: (m, t) => {
    m.box(t.x0, Y, t.z0, t.x1, Y + .4, t.z1, 'planks', '#5a3c28');
    m.box(t.x0, Y + 1.08, t.z0, t.x1, Y + 1.12, t.z1, 'planks', '#6a4a32');
    m.box(t.x0, Y + .4, t.z0, t.x0 + .04, Y + t.top, t.z1, 'planks', '#4a3020');
    const w =
      (t.z1 - t.z0) /
      4; /* two shelves of televisions: a case, a dark surround, knobs and a grille; render/shops.js lights the tubes */
    for (let k = 0; k < 4; k++)
      for (const j of [0, 1]) {
        const z = t.z0 + (k + .5) * w,
          y = Y + .4 + j * .72,
          wood = ['#6a4028', '#d8d2c4', '#8a5a34', '#3a3634'][(k + j * 2) % 4];
        m.box(t.x0 + .08, y, z - .45, t.x1, y + .66, z + .45, 'planks', wood);
        m.box(t.x1, y + .05, z - .3, t.x1 + .006, y + .6, z + .3, 'paint', '#1c1e1f');
        for (const h of [.18, .32]) m.box(t.x1, y + h, z + .345, t.x1 + .03, y + h + .06, z + .405, 'iron', '#c8c0a8');
        m.box(t.x1, y + .42, z + .335, t.x1 + .008, y + .58, z + .415, 'iron', '#8a8272');
      }
  },
  crates: (m, t) => {
    const fruit = ['#c83a2e', '#e08a2a', '#7aa83a', '#d8c03a'];
    box(m, t, Y, Y + t.top - .22, 'planks', '#8a6a44');
    const n = 4,
      w = (t.x1 - t.x0) / n;
    for (let k = 0; k < n; k++) {
      const a = t.x0 + k * w;
      m.box(a + .03, Y + t.top - .22, t.z0, a + w - .03, Y + t.top - .08, t.z1, 'planks', '#a8845a');
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 8; j++) {
          const x = a + .11 + (i * (w - .2)) / 3.2,
            z = t.z0 + .12 + (j * (t.z1 - t.z0 - .22)) / 7,
            y = Y + t.top - .08;
          m.turned(
            x,
            z,
            [
              [.03, y],
              [.075, y + .05],
              [.05, y + .11],
              [0, y + .12],
            ],
            'paint',
            shade(fruit[(k + Math.floor(t.x0)) % 4], .85 + ((i * 3 + j) % 4) * .08),
            6,
          );
        }
    }
  },
  stall: (m, t) => {
    m.box(t.x0, Y + .16, t.z0, t.x1, Y + t.top, t.z1, 'planks', '#b9966c');
    m.box(t.x0 - .02, Y, t.z0 - .02, t.x0 + .06, Y + t.top + .06, t.z1 + .02, 'planks', '#7a5638');
    m.box(t.x0, Y + t.top, t.z0 - .015, t.x1, Y + t.top + .05, t.z1 + .015, 'planks', '#7a5638');
    m.box(t.x1 - .06, Y, t.z0 - .01, t.x1, Y + .2, t.z1 + .01, 'planks', '#7a5638');
  },
  mirror: (m, t) => {
    const x = t.x0 > t.x1 ? t.x1 : t.x1 - .02;
    m.box(x - .02, Y + .3, t.z0, x + .02, Y + t.top, t.z1, 'paint', '#3a2a1e');
    m.quad(
      [x + .03, Y + .38, t.z1 - .08],
      [x + .03, Y + .38, t.z0 + .08],
      [x + .03, Y + t.top - .08, t.z0 + .08],
      [x + .03, Y + t.top - .08, t.z1 - .08],
      'iron',
      '#c8d4dc',
    );
  },
  bchair: (m, t, r) => {
    const a = r.out + Math.PI,
      s = Math.sin(a),
      c = Math.cos(a);
    m.turned(
      t.x,
      t.z,
      [
        [.3, Y],
        [.3, Y + .05],
        [.08, Y + .1],
        [.08, Y + .5],
        [0, Y + .5],
      ],
      'iron',
      '#c0c0bc',
      12,
    );
    m.box(t.x - .3, Y + .5, t.z - .3, t.x + .3, Y + .62, t.z + .3, 'paint', '#7a1e1e');
    m.box(
      t.x - s * .28 - .26 * Math.abs(c) - .03,
      Y + .62,
      t.z - c * .28 - .26 * Math.abs(s) - .03,
      t.x - s * .28 + .26 * Math.abs(c) + .03,
      Y + 1.25,
      t.z - c * .28 + .26 * Math.abs(s) + .03,
      'paint',
      '#7a1e1e',
    );
    // the mirror on the wall it faces, and a shelf of bottles under it
    const wz = r.side === 's' ? r.z0 + .03 : r.z1 - .03;
    m.quad(
      [t.x - .45, Y + 1.1, wz],
      [t.x + .45, Y + 1.1, wz],
      [t.x + .45, Y + 2.1, wz],
      [t.x - .45, Y + 2.1, wz].map((v, i) => v),
      'iron',
      '#c8d4dc',
    );
    m.box(
      t.x - .5,
      Y + .95,
      Math.min(wz, wz + (r.side === 's' ? .2 : -.2)),
      t.x + .5,
      Y + 1,
      Math.max(wz, wz + (r.side === 's' ? .2 : -.2)),
      'planks',
      '#4a3020',
    );
  },
  bench: (m, t) => {
    box(m, t, Y + t.top - .06, Y + t.top, 'planks', '#7a5a3a');
    for (const x of [t.x0 + .1, t.x1 - .14])
      m.box(x, Y, t.z0 + .05, x + .04, Y + t.top - .06, t.z1 - .05, 'iron', '#2a2a2a');
  },
  plant: (m, t) => {
    m.turned(
      t.x,
      t.z,
      [
        [.2, Y],
        [.26, Y + .42],
        [0, Y + .42],
      ],
      'paint',
      '#a0583a',
      10,
    );
    for (let k = 0; k < 7; k++) {
      const a = k * .9,
        h = .7 + (k % 3) * .14;
      m.bar([t.x, Y + .4, t.z], [t.x + Math.sin(a) * .28, Y + h, t.z + Math.cos(a) * .28], .07, 'paint', '#3f6a3a');
    }
  },
  table: (m, t) => {
    m.turned(
      t.x,
      t.z,
      [
        [.25, Y],
        [.25, Y + .03],
        [.04, Y + .05],
        [.04, Y + t.top - .04],
        [t.r, Y + t.top - .04],
        [t.r, Y + t.top],
        [0, Y + t.top],
      ],
      'planks',
      '#5a3a24',
      14,
    );
  },
  stool: (m, t) => {
    m.turned(
      t.x,
      t.z,
      [
        [.16, Y],
        [.05, Y + .05],
        [.05, Y + t.top - .05],
        [t.r, Y + t.top - .05],
        [t.r, Y + t.top],
        [0, Y + t.top],
      ],
      'iron',
      '#3a2a1e',
      10,
    );
  },
  barrel: (m, t) => {
    m.turned(
      t.x,
      t.z,
      [
        [t.r * .85, Y],
        [t.r, Y + t.top * .5],
        [t.r * .85, Y + t.top],
        [0, Y + t.top],
      ],
      'planks',
      '#6a4a2a',
      12,
    );
  },
  drums: (m, t) => {
    m.turned(
      t.x,
      t.z,
      [
        [t.r, Y],
        [t.r, Y + t.top],
        [0, Y + t.top],
      ],
      'metal',
      '#3a5a7a',
      12,
    );
  },
  tyres: (m, t) => {
    for (let k = 0; k < 3; k++)
      m.turned(
        t.x,
        t.z,
        [
          [.18, Y + k * .27],
          [t.r, Y + k * .27 + .02],
          [t.r, Y + k * .27 + .25],
          [.18, Y + k * .27 + .27],
        ],
        'iron',
        '#1c1c1c',
        14,
      );
  },
  desk: (m, t) => {
    box(m, t, Y + t.top - .05, Y + t.top, 'planks', '#6a4a30');
    box(m, t, Y, Y + t.top - .05, 'planks', '#5a3c26', .08);
    const x = (t.x0 + t.x1) / 2,
      z = (t.z0 + t.z1) / 2;
    m.box(x - .25, Y + t.top, z - .18, x + .25, Y + t.top + .22, z + .18, 'iron', '#2a2a28');
    m.box(x + .4, Y + t.top, z - .2, x + .8, Y + t.top + .04, z + .1, 'paint', '#f2efe6');
  },
  press: (m, t) => {
    box(m, t, Y, Y + .5, 'iron', '#2a2c2e');
    box(m, t, Y + .5, Y + 1.7, 'iron', '#3a3e42', .5);
    for (let k = 0; k < 4; k++) {
      const x = t.x0 + 1 + (k * (t.x1 - t.x0 - 2)) / 3;
      m.box(x - .12, Y + .5, t.z0 + .3, x + .12, Y + t.top, t.z1 - .3, 'iron', '#4a4e52');
    }
    m.box(t.x0 + .4, Y + 1.7, t.z0 + .8, t.x1 - .4, Y + 1.9, t.z1 - .8, 'paint', '#f0ece2');
  },
  paper: (m, t) => {
    for (let y = Y, k = 0; y < Y + t.top; y += .2, k++)
      m.box(t.x0 + (k % 2) * .05, y, t.z0, t.x1 - ((k + 1) % 2) * .05, y + .19, t.z1, 'paint', k % 2 ? '#ece6d8' : '#e2dccc');
  },
  /** Two arms under the car, and the yellow lines of this bay and the next. */
  lift: (m, t, r) => {
    const inner = r.side === 's' ? t.z0 : t.z1 - .1,
      cx = (t.x0 + t.x1) / 2,
      cz = (t.z0 + t.z1) / 2,
      y = Y + .025,
      line = (x0, z0, x1, z1) => m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], 'paint', '#c4a43a');
    for (const x of [t.x0 - .7, t.x1 + .6, t.x0 - 4.4]) line(x, t.z0, x + .1, t.z1);
    line(t.x0 - 4.3, inner, t.x0 - .7, inner + .1);
    line(t.x0 - .6, inner, t.x1 + .6, inner + .1);
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) {
        m.bar([cx + s * 1.42, Y + .6, cz + q * .1], [cx + s * .62, Y + .6, cz + q * 1.25], .1, 'metal', '#b0943a');
        m.turned(
          cx + s * .62,
          cz + q * 1.25,
          [
            [.09, Y + .6],
            [.09, Y + .7],
            [0, Y + .7],
          ],
          'iron',
          '#2a2a2a',
          10,
        );
      }
      m.box(cx + s * 1.42 - .14, Y + .5, cz - .22, cx + s * 1.42 + .14, Y + .95, cz + .22, 'metal', '#b0943a');
    }
    for (const [x, z, r] of [
      [cx + .2, cz + .6, .34],
      [cx - 3, cz - 1, .5],
      [cx - 2.6, cz + 1.2, .22],
    ])
      for (let k = 0; k < 9; k++) {
        const a = k * .698,
          q = a + .698,
          o = (n) => r * (.8 + (((n % 9) * 5) % 4) * .1);
        m.tri(
          [x, y + .002, z],
          [x + Math.sin(a) * o(k), y + .002, z + Math.cos(a) * o(k)],
          [x + Math.sin(q) * o(k + 1), y + .002, z + Math.cos(q) * o(k + 1)],
          'paint',
          '#4a4844',
        );
      } /* oil */
  },
  bed: (m, t, r) => {
    if (r.id === 'home') {
      // a wooden bed: a headboard, a quilt, a pillow
      const wide = t.x1 - t.x0 > t.z1 - t.z0,
        head = wide ? [t.x1 - .12, t.z0, t.x1, t.z1] : [t.x0, t.z1 - .12, t.x1, t.z1];
      box(m, t, Y, Y + .38, 'planks', '#6a4630');
      box(m, t, Y + .38, Y + t.top, 'paint', '#e9e2d0', .04);
      m.box(head[0], Y, head[1], head[2], Y + 1.1, head[3], 'planks', '#5a3a26');
      const q = wide
        ? [t.x0 + .05, t.z0 - .01, t.x1 - .75, t.z1 + .01]
        : [t.x0 - .01, t.z0 + .05, t.x1 + .01, t.z1 - .75];
      m.box(q[0], Y + t.top - .02, q[1], q[2], Y + t.top + .06, q[3], 'plaster', '#7a3a34');
      const pw = wide ? [t.x1 - .7, t.z0 + .3, t.x1 - .18, t.z1 - .3] : [t.x0 + .3, t.z1 - .7, t.x1 - .3, t.z1 - .18];
      m.box(pw[0], Y + t.top, pw[1], pw[2], Y + t.top + .14, pw[3], 'paint', '#f6f2e8');
      return;
    }
    box(m, t, Y + .2, Y + .45, 'iron', '#d8d8d2');
    box(m, t, Y + .45, Y + t.top, 'paint', '#f4f4f0', .05);
    const back = t.z1 - t.z0 > t.x1 - t.x0;
    for (const [x, z] of [
      [t.x0, t.z0],
      [t.x1 - .05, t.z0],
      [t.x0, t.z1 - .05],
      [t.x1 - .05, t.z1 - .05],
    ])
      m.box(x, Y, z, x + .05, Y + .2, z + .05, 'iron', '#a0a09a');
    if (back) m.box(t.x0 + .2, Y + t.top, t.z0 + .1, t.x1 - .2, Y + t.top + .1, t.z0 + .5, 'paint', '#ffffff');
  },
  cabinet: (m, t, r) => {
    if (r.id === 'clinic') {
      box(m, t, Y, Y + t.top, 'paint', '#e8ece8');
      return;
    }
    const wood = r.id === 'warden' ? '#4a4e52' : '#6a4630';
    box(m, t, Y, Y + t.top, r.id === 'warden' ? 'iron' : 'planks', wood); // a wardrobe or a chest of drawers at home; steel files at the Warden Post
    const fz = t.z1 - t.z0 < t.x1 - t.x0,
      n = Math.max(1, Math.round((fz ? t.x1 - t.x0 : t.z1 - t.z0) / .9)),
      front = r.side === 's' ? (fz ? t.z0 - .01 : t.x0) : fz ? t.z1 + .01 : t.x1;
    for (let k = 0; k < n; k++) {
      const a = (fz ? t.x0 : t.z0) + (k + .5) * ((fz ? t.x1 - t.x0 : t.z1 - t.z0) / n);
      for (const y of t.top > 1.2 ? [Y + t.top * .5] : [Y + .25, Y + .6]) {
        if (fz)
          m.box(
            a - .08,
            y - .02,
            Math.min(front, front + (r.side === 's' ? -.04 : .04)),
            a + .08,
            y + .02,
            Math.max(front, front + (r.side === 's' ? -.04 : .04)),
            'iron',
            '#c9a050',
          );
      }
    }
    for (let k = 1; k < n; k++) {
      const a = (fz ? t.x0 : t.z0) + k * ((fz ? t.x1 - t.x0 : t.z1 - t.z0) / n);
      if (fz) m.box(a - .01, Y + .05, front - .006, a + .01, Y + t.top - .05, front + .006, 'paint', shade(wood, .6));
    }
  },
};

/** How near somebody on the inside gets before a door gives (it opens towards them, so it must be out of the way in time). */
export const opensAt = (p) => 1 + Math.min(.8, pace(p) * .13),
  pace = (p) => p.s ?? Math.hypot(p.vx ?? 1.3, p.vz ?? 0);
/** The light off the walls of a lit room: little of it shows by day. */
export const dim = (h) => .34 - .2 * Math.max(0, Math.min(1, (h - 6) / 2, (20 - h) / 2));
const ARM = .74;
/** A leaf pushed from the street turns just as far as a hand held out before the body has carried it. `leaf` is the way from
 *  the hinge to the hand, `out` the side the street is on. Returns the angle, or null when nobody is about to push. */
export function pushed(l, x, plane, out, leaf) {
  const d = (l.z - plane) * out;
  if (Math.abs(l.x - x) > .7 || d > 1.15 || d < -.3 || !(l.s > .2) || Math.cos(l.a) * -out < .5) return null;
  return Math.asin(Math.max(0, Math.min(1, (ARM - d) / leaf)));
}
/** Somebody who keeps to one side of a double door leaves the other leaf shut: their shoulder does not reach it. */
export const clears = (l, d) => (l.x - d.r.door.x) * d.k < -.27;
/** The square of the map a house is drawn with, near or far (world.js). */
const squareOf = (x, z) => {
  const [i, j] = cellOf(x, z);
  return { x0: i * PITCH, x1: i * PITCH + PITCH, z0: j * PITCH, z1: j * PITCH + PITCH };
};
/** The street doors of the rooms: two leaves that swing in as anyone comes within a few steps, and shut behind them. */
export class Doors {
  constructor(scene) {
    this.list = [];
    const box = (x0, y0, x1, y1, t) => new THREE.BoxGeometry(x1 - x0, y1 - y0, t).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
    const leaf = mergeGeometries([
      box(0, 0, .11, 2.4, .06),
      box(.62, 0, .73, 2.4, .06),
      box(.11, 2.24, .62, 2.4, .06),
      box(.11, .9, .62, 1.03, .06),
      box(.11, 0, .62, .2, .06),
      box(.11, .2, .62, .9, .03),
      box(.17, .27, .56, .83, .045),
    ]); /* two stiles, three rails, a raised panel */
    const bar = mergeGeometries([
        box(.66, .9, .69, 1.3, .17),
        box(.655, .93, .695, .96, .06),
        box(.655, 1.24, .695, 1.27, .06),
        box(.02, .02, .71, .17, .08),
      ]),
      pane = box(.11, 1.03, .62, 2.24, .012); /* a pull on both sides, and a kick plate */
    const brass = new THREE.MeshStandardMaterial({ color: '#b8944a', roughness: .35, metalness: .75 }),
      glass = grounded(
        new THREE.MeshStandardMaterial({
          color: '#8fa3a8',
          roughness: .06,
          metalness: .1,
          transparent: true,
          opacity: .26,
          depthWrite: false,
        }),
      );
    for (const r of [...Object.values(ROOMS), ...Object.values(HALLS)]) {
      const z = r.door.z - r.door.out * (WALL - .05),
        mat = grounded(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(LOOK[r.id]?.low ?? SIGN[r.id] ?? '#5a2e22').multiplyScalar(.62),
            roughness: .6,
          }),
        );
      for (const k of [-1, 1]) {
        const hinge = new THREE.Group();
        hinge.position.set(r.door.x + k * .75, Y, z);
        const a = new THREE.Mesh(leaf, mat),
          b = new THREE.Mesh(pane, glass),
          c = new THREE.Mesh(bar, brass);
        a.castShadow = true;
        const turn = new THREE.Group();
        turn.add(a, b, c);
        turn.scale.x = -k * 1.022;
        hinge.add(turn);
        scene.add(hinge);
        this.list.push({ hinge, turn, r, k, open: 0, hall: !!HALLS[r.id], block: squareOf(r.door.x, r.door.z - r.door.out * 2) });
      }
    }
    this.light = new THREE.PointLight('#ffe2b8', 0, 22, 1.2);
    this.light.castShadow = false;
    scene.add(this.light);
  }
  /** `people`: everybody as drawn, so the door meets the hand that is seen and not the place the rules have it. */
  update(game, dt, people = [], you = null, eye = null, detail = 34) {
    const s = game.state,
      all = people.filter((l) => l && !l.off && l.y < 1),
      others = all.filter((l) => l !== you);
    for (const d of this.list) {
      if (eye) {
        const b = d.block;
        if (
          !(d.hinge.visible =
            Math.hypot(Math.max(b.x0 - eye.x, 0, eye.x - b.x1), Math.max(b.z0 - eye.z, 0, eye.z - b.z1)) < detail + 6.5)
        ) {
          d.open = 0;
          d.hand = false;
          continue;
        }
      } /* further off the plain picture of the house has its door shut (world.js), and these stood behind it unseen */
      const D = d.r.door,
        plane = d.hinge.position.z,
        near = d.hall ? others : all;
      /* a hall is for those who belong there: its door does not open for you */ let by = null,
        push = null;
      for (const l of near) {
        const x = Math.abs(l.x - D.x),
          z = (l.z - plane) * D.out;
        if (x > 1.6 || Math.abs(z) > 2 || clears(l, d)) continue;
        const a = pushed(l, D.x, plane, D.out, .62);
        if (a !== null) push = Math.max(push ?? 0, a);
        if (z < 0 && -z < opensAt(l) + WALL) by = l;
      }
      const hold = near.some((l) => !clears(l, d) && Math.abs(l.x - D.x) < .9 && Math.abs(l.z - plane) < .9);
      d.hand = push !== null;
      if (by) d.open += (1 - d.open) * Math.min(1, dt * (4.5 + pace(by) * 2.2));
      else if (!hold) d.open -= d.open * Math.min(1, dt * 2.5);
      if (push) d.open = Math.max(d.open, Math.min(1, push / 1.45));
      d.hinge.rotation.y = -d.k * D.out * d.open * 1.45; // inwards, away from the street
    }
    this.grips = this.list
      .filter((d) => d.hand && d.open < .97)
      .map((d) => {
        d.hinge.updateMatrixWorld();
        return d.turn.localToWorld(new THREE.Vector3(.62, 1.02, 0));
      }); /* where a hand meets a leaf */
    this.shine(s, dt, game.hour());
  }
  /** The lamp: lit in the room you are in, or in the open shop whose door is nearest, before you get to it. */
  shine(s, dt, hour) {
    const p = s.player,
      far = (r) => Math.hypot(r.door.x - p.x, r.door.z - p.z);
    let r = p.room ? ROOMS[p.room] : null;
    if (!r) for (const q of Object.values(ROOMS)) if (far(q) < 24 && isOpen(q.id, hour) && (!r || far(q) < far(r))) r = q;
    if (r !== this.lit && this.glow > .02 && !p.room && this.lit) {
      this.glow = Math.max(0, this.glow - dt * 4);
      if (this.glow > .02) r = this.lit;
    } /* out in one before it is lit in the next */
    if (r !== this.lit) {
      this.lit = r;
      this.glow = p.room ? (this.glow ?? 0) : 0;
      if (r) {
        this.light.position.set((r.x0 + r.x1) / 2, STOREY - .9, (r.z0 + r.z1) / 2);
      }
    } else if (r) this.glow = Math.min(1, (this.glow ?? 0) + dt * (p.room ? 8 : 2));
    this.light.intensity = 46 * (this.glow ?? 0);
    const h = hour % 24;
    if (r) lightRoom(r, 0, STOREY, (this.glow ?? 0) * dim(h));
    else shared.uFill.value.set(0, 0, 0);
  }
}
