// The insides of the rooms in core/rooms.js: floor, ceiling and inner walls (with the shop windows and the door left open),
// and the furniture the rules make solid, drawn where the rules put it. Also the street doors, which swing open as somebody
// comes near, and one warm lamp that hangs in whichever room you are in.
import * as THREE from 'three';
import { ROOMS } from '../core/rooms.js';
import { BUILDINGS, STOREY, WALL } from '../core/city.js';
import { shade } from './mesh.js';

const LOOK = {
  tailor: { floor: ['planks', '#b08a62'], wall: ['plaster', '#e6dccb'], low: '#5e3b2a' },
  cafe: { floor: ['planks', '#c49a70'], wall: ['plaster', '#f0e2c4'], low: '#7b3a2c' },
  bar: { floor: ['planks', '#6e5038'], wall: ['plaster', '#b89a7a'], low: '#3a2418' },
  press: { floor: ['planks', '#9a8a74'], wall: ['plaster', '#d9d6cc'], low: '#3f4a52' },
  garage: { floor: ['concrete', '#a4a09a'], wall: ['brick', '#b8a294'], low: '#4a4a48' },
  clinic: { floor: ['paving', '#e8ece8'], wall: ['plaster', '#eef0ec'], low: '#6a8a88' },
  home: { floor: ['planks', '#a07a56'], wall: ['plaster', '#e8d9bc'], low: '#5a4632' },
  warden: { floor: ['paving', '#c9c4b8'], wall: ['plaster', '#d8dcd6'], low: '#1f3550' },
  diner: { floor: ['paving', '#e8dcd0'], wall: ['plaster', '#f2e4d4'], low: '#b8383a' },
  grocer: { floor: ['paving', '#e4e6e0'], wall: ['plaster', '#eef0e6'], low: '#2f6a4a' },
  grand: { floor: ['paving', '#d8c8a8'], wall: ['plaster', '#ecdcb8'], low: '#5a2430' },
  outfit: { floor: ['planks', '#c0a078'], wall: ['plaster', '#e4dcec'], low: '#4a3560' },
  catch: { floor: ['planks', '#b8a488'], wall: ['planks', '#cfe0e6'], low: '#2a5a78' },
  flat: { floor: ['planks', '#b48a60'], wall: ['plaster', '#dfe6dc'], low: '#5a4a3a' },
};
/** The ground-floor openings of a front that is not a shop front, as houses.js drew them outside, so the room's own wall
 *  has its windows and door in the same places: [x from, x to, bottom, top]. */
export const FRONT = {};
const Y = .14; // the floor stands on the pavement

/** Every room, into one mesh. */
export function furnish(m, pick = () => true) {
  for (const r of Object.values(ROOMS)) if (pick(r)) room(m, r);
}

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
  m.quad(
    [x0, Y + .02, z1],
    [x1, Y + .02, z1],
    [x1, Y + .02, z0],
    [x0, Y + .02, z0],
    L.floor[0],
    L.floor[1],
  ); /* over any path of the yard that runs under the building */
  m.quad([x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1], 'plaster', '#f4efe6');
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
  if (front) {
    wall(m, x1, z1, x0, z1, Y, top, inFront, wm, wt);
    wall(m, x0, z0, x1, z0, Y, top, [], wm, wt);
  } else {
    wall(m, x0, z0, x1, z0, Y, top, inFront, wm, wt);
    wall(m, x1, z1, x0, z1, Y, top, [], wm, wt);
  }
  wall(m, x0, z1, x0, z0, Y, top, [], wm, wt);
  wall(m, x1, z0, x1, z1, Y, top, [], wm, wt);
  // Skirting, a picture rail, and lamps on the ceiling.
  for (const [ax, az, bx, bz] of [[x0, z1, x0, z0], [x1, z0, x1, z1], front ? [x0, z0, x1, z0] : [x1, z1, x0, z1]]) {
    wall(m, ax, az, bx, bz, Y, Y + .16, [], 'paint', L.low);
    wall(m, ax, az, bx, bz, 2.6, 2.66, [], 'paint', shade(L.low, 1.2));
  }
  for (let k = 0; k < 3; k++) {
    const x = x0 + ((x1 - x0) * (k + .5)) / 3,
      z = (z0 + z1) / 2;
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
  for (const t of r.things) (THING[t.kind] ?? THING.box)(m, t, r);
  for (const s of r.seats) if (s.chair) chair(m, s.x - Math.sin(s.a) * .05, s.z - Math.cos(s.a) * .05, s.a);
  if (['cafe', 'bar', 'diner', 'catch', 'flat'].includes(r.id))
    for (const t of r.things)
      if (t.kind === 'table')
        for (const k of [0, 1]) {
          const a = k * Math.PI + (r.side === 's' ? 0 : Math.PI);
          chair(m, t.x + Math.sin(a) * .9, t.z + Math.cos(a) * .9, a + Math.PI);
        }
}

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
    const hues = ['#6f7378', '#9c3a32', '#283a5c', '#b8922e', '#3f5f45', '#a4483e', '#8fa8c8', '#2f4561'];
    for (let u = a0 + .3, k = 0; u < a1 - .25; u += .16, k++) {
      const q = P(u, 0),
        w = .26;
      long
        ? m.box(q[0] - .03, Y + .62, c - w, q[0] + .03, Y + 1.5, c + w, 'paint', hues[(k + Math.floor(a0)) % 8])
        : m.box(c - w, Y + .62, q[2] - .03, c + w, Y + 1.5, q[2] + .03, 'paint', hues[(k + Math.floor(a0)) % 8]);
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
      'stone',
      '#efe6d4',
      16,
    );
  },
  rug: (m, t) => {
    m.quad([t.x0, Y + .03, t.z1], [t.x1, Y + .03, t.z1], [t.x1, Y + .03, t.z0], [t.x0, Y + .03, t.z0], 'paint', '#7a2430');
    m.quad(
      [t.x0 + .4, Y + .034, t.z1 - .4],
      [t.x1 - .4, Y + .034, t.z1 - .4],
      [t.x1 - .4, Y + .034, t.z0 + .4],
      [t.x0 + .4, Y + .034, t.z0 + .4],
      'paint',
      '#8c3440',
    );
  },
  aisle: (m, t) => {
    const mid = (t.z0 + t.z1) / 2,
      hue = ['#c8483a', '#e0b040', '#4a8a5a', '#3a6a9a', '#e8e0d0', '#8a5a9a', '#d87a3a'];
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
  lift: (m, t) => {
    box(m, t, Y, Y + t.top, 'metal', '#9a8a3a');
    for (const x of [t.x0 - .3, t.x1 + .05])
      m.box(x, Y, (t.z0 + t.z1) / 2 - .2, x + .25, Y + 2.6, (t.z0 + t.z1) / 2 + .2, 'metal', '#c4a43a');
  },
  bed: (m, t, r) => {
    if (r.id === 'home' || r.id === 'flat') {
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

/** The street doors of the rooms: two leaves that swing in as anyone comes within a few steps, and shut behind them. */
export class Doors {
  constructor(scene) {
    this.list = [];
    const leaf = new THREE.BoxGeometry(.73, 2.4, .06);
    leaf.translate(.365, 1.2, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#5a2e22', roughness: .6 }),
      glass = new THREE.MeshStandardMaterial({ color: '#9fb6c0', roughness: .1, metalness: .2 });
    const pane = new THREE.BoxGeometry(.5, 1.1, .07);
    pane.translate(.365, 1.6, 0);
    for (const r of Object.values(ROOMS)) {
      const z = r.door.z - r.door.out * (WALL - .05);
      for (const k of [-1, 1]) {
        const hinge = new THREE.Group();
        hinge.position.set(r.door.x + k * .75, Y, z);
        const a = new THREE.Mesh(leaf, mat),
          b = new THREE.Mesh(pane, glass);
        a.castShadow = true;
        const turn = new THREE.Group();
        turn.add(a, b);
        turn.scale.x = -k;
        hinge.add(turn);
        scene.add(hinge);
        this.list.push({ hinge, r, k, open: 0 });
      }
    }
    this.light = new THREE.PointLight('#ffe2b8', 0, 22, 1.2);
    this.light.castShadow = false;
    scene.add(this.light);
  }
  update(game, dt) {
    const s = game.state,
      near = [s.player, ...Object.values(s.npcs).filter((n) => !n.inside), ...(s.walkers ?? []).filter((w) => !w.inside)];
    for (const d of this.list) {
      const want = near.some((p) => Math.abs(p.x - d.r.door.x) < 1.6 && Math.abs(p.z - d.r.door.z) < 2.2) ? 1 : 0;
      d.open += (want - d.open) * Math.min(1, dt * (want ? 5 : 2.5));
      d.hinge.rotation.y = -d.k * d.r.door.out * d.open * 1.45; // inwards, away from the street
    }
    const r = s.player.room && ROOMS[s.player.room];
    this.light.intensity = r ? 46 : 0;
    if (r) this.light.position.set((r.x0 + r.x1) / 2, STOREY - .9, (r.z0 + r.z1) / 2);
  }
}
