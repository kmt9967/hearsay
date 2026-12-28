// What fills the large rooms of the shops and offices (their places are `pieces` in core/rooms.js), and what hangs on the walls.
// The shell of a room and its counters are part of the town (rooms.js); these are built as you come near and let go again when
// you have left, as the rooms of the houses are.
import * as THREE from 'three';
import { STOREY } from '../core/city.js';
import { ROOMS } from '../core/rooms.js';
import { picture, Plan, stand } from './homes.js';
import { Mesh, shade } from './mesh.js';

const Y = .16,
  TOP = STOREY - .02,
  NEAR = 30,
  FAR = 42,
  BRASS = '#c9a050',
  DARK = '#2a2a2a';
const round = (m, at, x, z, rings, mat, tint, seg = 12) => {
  const p = at(x, 0, z);
  m.turned(
    p[0],
    p[2],
    rings.map(([r, y]) => [r, y + p[1]]),
    mat,
    tint,
    seg,
  );
};
const GREEN = ['#4a6a35', '#5f8a45', '#3f6a3a'];
const leaves = (m, at, x, y, z, n, r, h) => {
  for (let k = 0; k < n; k++) {
    const a = k * 2.4,
      q = r * (.45 + (k % 3) * .27);
    m.bar(
      at(x, y, z),
      at(x + Math.sin(a) * q, y + h * (.6 + (k % 4) * .13), z + Math.cos(a) * q),
      .045 + (k % 2) * .03,
      'grass',
      GREEN[k % 3],
    );
  }
};

/** As in homes.js: drawn facing south from (0, 0), then stood where it goes. `m` and `at` are there for what is not a box. */
const PIECE = {
  /** A low wall of boards with a trough of green along the top. */
  planter: (b, w, d, L, k, { m, at }) => {
    b(-w / 2, 0, -d / 2, w / 2, .82, d / 2, 'planks', L.wood);
    b(-w / 2 - .02, 0, -d / 2 - .02, w / 2 + .02, .1, d / 2 + .02, 'planks', shade(L.wood, .7));
    b(-w / 2 - .02, .82, -d / 2 - .02, w / 2 + .02, .87, d / 2 + .02, 'planks', shade(L.wood, 1.25));
    for (let x = -w / 2 + .15; x < w / 2; x += .24) leaves(m, at, x, .84, 0, 7, .2, .42);
  },
  coats: (b, w, d, L, k, { m, at }) => {
    round(
      m,
      at,
      0,
      0,
      [
        [.24, 0],
        [.2, .05],
        [.03, .1],
        [.03, 1.72],
        [.045, 1.76],
        [0, 1.8],
      ],
      'planks',
      L.wood,
    );
    for (let n = 0; n < 4; n++) {
      const a = n * 1.57 + .4,
        s = Math.sin(a),
        c = Math.cos(a);
      m.bar(at(s * .03, 1.56, c * .03), at(s * .2, 1.68, c * .2), .025, 'planks', L.wood);
    }
    b(-.15, .72, .1, .19, 1.62, .22, 'paint', ['#4a4238', '#33475f', '#6a3a30'][k % 3]);
    b(-.24, .8, -.2, .02, 1.6, -.1, 'paint', '#6f6a5c');
    round(
      m,
      at,
      .17,
      .07,
      [
        [.15, 1.72],
        [.15, 1.735],
        [.085, 1.74],
        [.08, 1.83],
        [0, 1.84],
      ],
      'paint',
      '#3a342c',
    );
  },
  pool: (b, w, d, L, k, { m, at }) => {
    b(-w / 2, .62, -d / 2, w / 2, .8, d / 2, 'planks', L.wood);
    b(-w / 2 + .1, .8, -d / 2 + .1, w / 2 - .1, .815, d / 2 - .1, 'paint', '#2f6a4a');
    for (const z of [-1, 1])
      b(-w / 2, .8, z < 0 ? -d / 2 : d / 2 - .11, w / 2, .86, z < 0 ? -d / 2 + .11 : d / 2, 'planks', shade(L.wood, 1.25));
    for (const x of [-1, 1])
      b(x < 0 ? -w / 2 : w / 2 - .11, .8, -d / 2, x < 0 ? -w / 2 + .11 : w / 2, .86, d / 2, 'planks', shade(L.wood, 1.25));
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        round(
          m,
          at,
          x * (w / 2 - .2),
          z * (d / 2 - .2),
          [
            [.08, 0],
            [.05, .1],
            [.09, .42],
            [.06, .5],
            [.1, .62],
          ],
          'planks',
          shade(L.wood, .85),
        );
    for (const x of [-1, 0, 1])
      for (const z of [-1, 1])
        round(
          m,
          at,
          x * (w / 2 - .11),
          z * (d / 2 - .1),
          [
            [.06, .861],
            [0, .862],
          ],
          'paint',
          '#141210',
          10,
        );
    /* the balls and the cues are drawn by render/pool.js */ const lamp = 2.05;
    b(-.8, lamp, -.16, .8, lamp + .05, .16, 'paint', '#fff0cf', '');
    b(-.86, lamp + .04, -.22, .86, lamp + .2, .22, 'paint', '#2f5a42', '');
    for (const x of [-.6, .6]) m.bar(at(x, lamp + .2, 0), at(x, TOP - Y, 0), .015, 'iron', DARK);
  },
  juke: (b, w, d) => {
    b(-w / 2, 0, -d / 2, w / 2, 1.1, d / 2 - .06, 'planks', '#5a2f1e');
    b(-w / 2 + .06, 1.1, -d / 2, w / 2 - .06, 1.42, d / 2 - .08, 'planks', '#5a2f1e');
    b(-w / 2 + .16, 1.42, -d / 2, w / 2 - .16, 1.5, d / 2 - .1, 'planks', '#5a2f1e');
    b(-w / 2 + .09, .12, d / 2 - .06, w / 2 - .09, .62, d / 2 - .03, 'iron', '#8a7a52');
    for (let k = 0; k < 7; k++)
      b(-w / 2 + .13 + k * .1, .15, d / 2 - .03, -w / 2 + .16 + k * .1, .59, d / 2 - .015, 'planks', '#3a2014');
    for (const x of [-1, 1])
      b(x * (w / 2 - .045) - .035, .1, d / 2 - .06, x * (w / 2 - .045) + .035, 1.1, d / 2, 'paint', '#ffb04a');
    b(-w / 2 + .1, .95, d / 2 - .08, w / 2 - .1, 1.38, d / 2 - .05, 'paint', '#ffdf9a');
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 6; c++)
        b(
          -w / 2 + .15 + c * .1,
          1 + r * .09,
          d / 2 - .05,
          -w / 2 + .23 + c * .1,
          1.05 + r * .09,
          d / 2 - .04,
          'paint',
          c % 2 ? '#f4efe0' : '#c8483a',
        );
    b(-w / 2 + .12, .68, d / 2 - .06, w / 2 - .12, .88, d / 2 + .02, 'iron', '#c8c4b8');
    for (let c = 0; c < 8; c++)
      b(-w / 2 + .17 + c * .075, .8, d / 2 + .02, -w / 2 + .22 + c * .075, .84, d / 2 + .035, 'paint', '#f4efe0');
  },
  /** A brick chimney breast to the ceiling, a mantel, a grate with logs. */
  hearth: (b, w, d, L, k, { m, at }) => {
    const h = 1.12,
      o = w * .27,
      B = '#e0ccbc',
      H = TOP - Y;
    b(-w / 2, 0, -d / 2, -o, h, d / 2, 'brick', B);
    b(o, 0, -d / 2, w / 2, h, d / 2, 'brick', B);
    b(-o, .84, -d / 2, o, h, d / 2, 'brick', B, '');
    b(-o, 0, -d / 2, o, .84, -d / 2 + .06, 'paint', '#1a1614');
    b(-w / 2 - .1, h, -d / 2, w / 2 + .1, h + .09, d / 2 + .08, 'planks', L.wood, '');
    b(-w / 2 + .18, h + .09, -d / 2, w / 2 - .18, H, d / 2 - .1, 'brick', B);
    b(-o - .1, 0, d / 2, o + .1, .05, d / 2 + .3, 'stone', '#8a857c');
    for (const z of [-.06, .1]) b(-o + .1, .13, z - .01, o - .1, .16, z + .01, 'iron', DARK);
    for (const [x, y, z, e, t] of [
      [-.2, .2, 0, .24, '#4a3222'],
      [.12, .21, .1, .26, '#5a3c28'],
      [-.02, .3, .04, .22, '#3a2618'],
    ])
      m.bar(at(x - e, y, z), at(x + e, y + .03, z + .03), .1, 'planks', t);
    for (let n = 0; n < 7; n++) {
      const x = -.24 + n * .08;
      m.bar(
        at(x, .24, .05),
        at(x + .02 * ((n % 3) - 1), .42 + ((n * 5) % 4) * .06, .04),
        .06,
        'paint',
        ['#ff9a2e', '#ffc04a', '#e8641e'][n % 3],
      );
    }
    for (const [x, t] of [
      [-w / 2 + .2, BRASS],
      [w / 2 - .2, BRASS],
    ]) {
      round(
        m,
        at,
        x,
        0,
        [
          [.06, h + .09],
          [.02, h + .13],
          [.02, h + .3],
          [.03, h + .31],
          [0, h + .31],
        ],
        'iron',
        t,
      );
      round(
        m,
        at,
        x,
        0,
        [
          [.013, h + .31],
          [.013, h + .46],
          [0, h + .47],
        ],
        'paint',
        '#f4efe0',
        6,
      );
    }
    b(-.17, h + .09, -.08, .17, h + .13, .08, 'planks', shade(L.wood, .8));
    round(
      m,
      at,
      0,
      0,
      [
        [.1, h + .13],
        [.12, h + .2],
        [.08, h + .32],
        [0, h + .34],
      ],
      'planks',
      shade(L.wood, .8),
    );
  },
  papers: (b, w, d) => {
    b(-w / 2, 0, -d / 2, w / 2, 1.25, -d / 2 + .04, 'planks', '#4a3626');
    for (const x of [-1, 1]) b(x * (w / 2) - .02, 0, -d / 2, x * (w / 2) + .02, 1.1, d / 2, 'planks', '#4a3626');
    for (let r = 0; r < 3; r++) {
      const y = .16 + r * .34,
        z = d / 2 - r * .13;
      b(-w / 2, y, -d / 2, w / 2, y + .03, z, 'planks', '#6a4a32');
      for (let c = 0; c < 3; c++) {
        const x = -w / 2 + .1 + c * .37;
        b(x, y + .03, z - .26, x + .3, y + .09 + ((c + r) % 3) * .03, z - .02, 'paint', '#e9e4d6');
        b(
          x + .03,
          y + .091 + ((c + r) % 3) * .03,
          z - .11,
          x + .27,
          y + .094 + ((c + r) % 3) * .03,
          z - .06,
          'paint',
          '#2a2826',
        );
      }
    }
  },
  /** The table where the pages are laid out: type in its frames under a lamp. */
  slab: (b, w, d) => {
    b(-w / 2, .84, -d / 2, w / 2, .92, d / 2, 'stone', '#b8b4aa');
    b(-w / 2 + .08, 0, -d / 2 + .08, w / 2 - .08, .84, d / 2 - .08, 'planks', '#5a4632');
    for (let k = 0; k < 6; k++)
      for (const y of [.14, .38, .62]) {
        const x = -w / 2 + .14 + (k * (w - .28)) / 6;
        b(x + .02, y, d / 2 - .08, x + (w - .28) / 6 - .02, y + .2, d / 2 - .06, 'planks', '#7a6044');
        b(x + .22, y + .09, d / 2 - .06, x + .32, y + .11, d / 2 - .035, 'iron', BRASS);
      }
    for (let k = 0; k < 4; k++) {
      const x = -w / 2 + .18 + k * .8;
      b(x, .92, -.42, x + .62, .95, .42, 'iron', '#4a4e50');
      for (let c = 0; c < 4; c++)
        for (let r = 0; r < 5; r++)
          if ((k + c * 2 + r) % 5)
            b(
              x + .035 + c * .142,
              .95,
              -.38 + r * .155,
              x + .155 + c * .142,
              .956,
              -.25 + r * .155,
              'paint',
              (c + r + k) % 4 ? '#8a8a84' : '#2c2c2a',
            );
    }
  },
  reel: (b, w, d, L, k, { m, at }) => {
    round(
      m,
      at,
      0,
      0,
      [
        [w / 2, .04],
        [w / 2, 1.12],
        [.07, 1.13],
        [.07, 1.1],
        [0, 1.1],
      ],
      'paint',
      '#ece6d6',
      24,
    );
    b(-.5, 0, -.5, .5, .04, .5, 'planks', '#8a6a44');
  },
  files: (b, w, d, L, k) => {
    const n = Math.round(w / .5),
      q = w / n,
      c = ['#6a7268', '#7a7466', '#5c666c'][k % 3];
    b(-w / 2, 0, -d / 2, w / 2, 1.38, d / 2 - .02, 'iron', c);
    for (let e = 0; e < n; e++)
      for (let r = 0; r < 4; r++) {
        const x = -w / 2 + e * q,
          y = .05 + r * .33;
        b(x + .015, y, d / 2 - .02, x + q - .015, y + .31, d / 2, 'iron', shade(c, 1.18));
        b(x + q / 2 - .06, y + .13, d / 2, x + q / 2 + .06, y + .15, d / 2 + .03, 'iron', '#c8c4b8');
        b(x + q / 2 - .05, y + .2, d / 2, x + q / 2 + .05, y + .25, d / 2 + .006, 'paint', '#efe9d8');
      }
    b(-w / 2 + .1, 1.38, -.16, -w / 2 + .42, 1.5, .14, 'planks', '#a8845a');
    b(-w / 2 + .52, 1.38, -.14, -w / 2 + .82, 1.43, .1, 'paint', '#e6dfcc');
  },
  bundles: (b, w, d) => {
    for (let r = 0; r < 2; r++)
      for (let c = 0; c < 4 - r; c++) {
        const x = -w / 2 + .04 + c * .48 + r * .22,
          y = r * .34;
        b(x, y, -.32, x + .42, y + .32, .32, 'paint', (c + r) % 2 ? '#e4decd' : '#dcd5c2');
        b(x + .19, y - .002, -.325, x + .22, y + .325, .325, 'planks', '#a88a5a');
        b(x + .05, y + .32, -.2, x + .37, y + .323, -.1, 'paint', '#2c2a28');
      }
  },
  toolchest: (b, w, d) => {
    const c = '#a8322a';
    b(-w / 2, .12, -d / 2, w / 2, 1.05, d / 2 - .02, 'metal', c);
    for (const [k, y] of [.16, .4, .58, .76, .9].entries()) {
      b(-w / 2 + .03, y, d / 2 - .02, w / 2 - .03, y + (k ? .12 : .21), d / 2, 'metal', shade(c, 1.25));
      b(-w / 2 + .1, y + (k ? .07 : .14), d / 2, w / 2 - .1, y + (k ? .09 : .16), d / 2 + .025, 'iron', '#c8c8c4');
    }
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b(
          x * (w / 2 - .09) - .03,
          0,
          z * (d / 2 - .09) - .05,
          x * (w / 2 - .09) + .03,
          .12,
          z * (d / 2 - .09) + .05,
          'iron',
          '#1c1c1c',
        );
    b(-w / 2 + .1, 1.05, -.1, -w / 2 + .5, 1.09, -.05, 'iron', '#b8b8b4');
    b(.08, 1.05, -.18, .34, 1.15, .02, 'iron', '#3a5a7a');
  },
  compressor: (b, w, d, L, k, { m, at }) => {
    for (let e = 0; e < 8; e++) {
      const a = (e / 8) * 6.283,
        q = ((e + 1) / 8) * 6.283,
        P = (x, t) => at(x, .42 + Math.cos(t) * .25, Math.sin(t) * .25);
      m.quad(P(-w / 2 + .05, a), P(w / 2 - .05, a), P(w / 2 - .05, q), P(-w / 2 + .05, q), 'metal', '#2f5a7a');
      m.quad(P(-w / 2 + .05, q), P(w / 2 - .05, q), P(w / 2 - .05, a), P(-w / 2 + .05, a), 'metal', '#2f5a7a');
      for (const x of [-w / 2 + .05, w / 2 - .05]) {
        m.tri(at(x, .42, 0), P(x, a), P(x, q), 'metal', '#264a64');
        m.tri(at(x, .42, 0), P(x, q), P(x, a), 'metal', '#264a64');
      }
    }
    for (const x of [-.45, .45]) b(x - .03, 0, -.2, x + .03, .2, .2, 'iron', DARK);
    b(-.32, .66, -.16, .08, .98, .16, 'iron', '#4a4e50');
    for (let e = 0; e < 5; e++) b(-.34, .7 + e * .055, -.18, .1, .72 + e * .055, .18, 'iron', '#5c6062');
    b(.18, .66, -.13, .5, .9, .13, 'paint', '#7a7e7c');
    round(
      m,
      at,
      .13,
      .2,
      [
        [.02, .8],
        [.02, 1.16],
        [0, 1.16],
      ],
      'iron',
      '#8a8a86',
      6,
    );
  },
  /** A car somebody has left with him, under a dust sheet. */
  sheeted: (b, w, d, L, k, { m, at }) => {
    const nx = 12,
      nz = 26,
      low = .16,
      side = (v) => {
        const t = (v + 1) / 2,
          bump = (a, e, s) => Math.min(1, Math.max(0, (t - a) / s)) * Math.min(1, Math.max(0, (e - t) / s));
        return .86 + .5 * Math.sqrt(bump(.17, .72, .17)) + .05 * Math.sin(t * 40) * .3;
      };
    const P = (i, j) => {
      const u = (i / nx) * 2 - 1,
        v = (j / nz) * 2 - 1,
        top = side(v),
        end = Math.min(1, (1 - Math.abs(v)) / .07),
        edge = Math.min(1, (1 - Math.abs(u)) / .2),
        fall = Math.sqrt(Math.max(0, Math.min(end, 1))) * Math.sqrt(Math.max(0, edge)),
        y = low + (top - low) * fall,
        skirt = 1 + .035 * (1 - fall) * Math.sin(j * 1.9 + i * 2.3);
      const lean = 1 - (.13 * Math.max(0, y - .85)) / .5;
      return at(((u * w) / 2) * lean * skirt, y, ((v * d) / 2) * skirt);
    };
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++)
        m.quad(P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j), 'plaster', shade('#cfc8b6', .94 + ((i * 3 + j) % 4) * .03));
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        for (let e = 0; e < 14; e++) {
          const a = e * .449,
            q = a + .449,
            X = x * (w / 2 - .12),
            Z = z * d * .3;
          m.quad(
            at(X - .09, .3 + Math.cos(a) * .3, Z + Math.sin(a) * .3),
            at(X + .09, .3 + Math.cos(a) * .3, Z + Math.sin(a) * .3),
            at(X + .09, .3 + Math.cos(q) * .3, Z + Math.sin(q) * .3),
            at(X - .09, .3 + Math.cos(q) * .3, Z + Math.sin(q) * .3),
            'iron',
            '#1c1c1c',
          );
        }
  },
  /** An engine out of its car, on a stand. */
  engine: (b, w, d, L, k, { m, at }) => {
    for (const x of [-1, 1]) {
      b(x * .36 - .035, 0, -.38, x * .36 + .035, .07, .38, 'iron', '#a8322a');
      b(x * .36 - .035, .07, -.04, x * .36 + .035, .62, .04, 'iron', '#a8322a');
    }
    b(-.36, .04, -.035, .36, .09, .035, 'iron', '#a8322a');
    b(-.32, .5, -.2, .32, .86, .2, 'iron', '#5a5e5c');
    b(-.24, .38, -.16, .24, .5, .16, 'iron', '#2c2e2e');
    for (const z of [-1, 1]) {
      b(-.34, .84, z * .17 - .09, .34, .97, z * .17 + .09, 'iron', '#7a4a2a');
      for (let e = 0; e < 4; e++)
        b(-.28 + e * .16, .7, z * .24 - .03, -.2 + e * .16, .8, z * .24 + .03, 'iron', '#8a6a52');
    }
    round(
      m,
      at,
      0,
      0,
      [
        [.14, .95],
        [.17, 1.02],
        [.17, 1.1],
        [0, 1.12],
      ],
      'iron',
      '#c8c4b8',
      14,
    );
    for (const [y, r] of [
      [.62, .1],
      [.84, .06],
    ])
      for (let e = 0; e < 8; e++) {
        const a = e * .785,
          q = a + .785;
        m.quad(
          at(.38, y + Math.cos(a) * r, Math.sin(a) * r),
          at(.33, y + Math.cos(a) * r, Math.sin(a) * r),
          at(.33, y + Math.cos(q) * r, Math.sin(q) * r),
          at(.38, y + Math.cos(q) * r, Math.sin(q) * r),
          'iron',
          '#1c1c1c',
        );
        m.tri(
          at(.38, y, 0),
          at(.38, y + Math.cos(a) * r, Math.sin(a) * r),
          at(.38, y + Math.cos(q) * r, Math.sin(q) * r),
          'iron',
          '#3a3c3c',
        );
      }
  },
  tyrerack: (b, w, d, L, k, { m, at }) => {
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b(
          x * (w / 2 - .03) - .025,
          0,
          z * (d / 2 - .06) - .025,
          x * (w / 2 - .03) + .025,
          2.05,
          z * (d / 2 - .06) + .025,
          'iron',
          '#5a6068',
        );
    for (const y of [.16, 1.1]) {
      for (const z of [-.16, .16]) m.bar(at(-w / 2, y, z), at(w / 2, y, z), .045, 'iron', '#5a6068');
      for (let e = 0; e < 10; e++) {
        const x = -w / 2 + .18 + (e * (w - .36)) / 9,
          r = .33,
          c = y + r - .02,
          n = 14;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283,
            q = ((i + 1) / n) * 6.283,
            P = (o, R, t) => at(x + o, c + Math.cos(t) * R, Math.sin(t) * R);
          m.quad(P(-.085, r, a), P(-.085, r, q), P(.085, r, q), P(.085, r, a), 'iron', '#1c1c1c');
          if (e === 9) m.quad(P(.085, .19, a), P(.085, r, a), P(.085, r, q), P(.085, .19, q), 'iron', '#242424');
          if (e === 0) m.quad(P(-.085, r, a), P(-.085, .19, a), P(-.085, .19, q), P(-.085, r, q), 'iron', '#242424');
        }
      }
    }
  },
  welder: (b, w, d, L, k, { m, at }) => {
    for (const [x, c] of [
      [-.17, '#7a2a24'],
      [.17, '#2c2e30'],
    ])
      round(
        m,
        at,
        x,
        -.05,
        [
          [.13, .12],
          [.13, 1.02],
          [.05, 1.16],
          [.05, 1.24],
          [0, 1.24],
        ],
        'metal',
        c,
      );
    b(-.36, .06, -.26, .36, .12, .18, 'iron', '#5a6068');
    b(-.36, .5, -.21, .36, .54, -.18, 'iron', '#5a6068');
    b(-.32, .06, .16, -.3, 1.1, .2, 'iron', '#5a6068');
    b(.3, .06, .16, .32, 1.1, .2, 'iron', '#5a6068');
    for (const x of [-.12, .22])
      round(
        m,
        at,
        x,
        .1,
        [
          [.05, 1.1],
          [.05, 1.13],
          [0, 1.13],
        ],
        'iron',
        BRASS,
        10,
      );
  },
  stove: (b, w, d, L, k, { m, at }) => {
    round(
      m,
      at,
      0,
      0,
      [
        [.36, .16],
        [.36, .22],
        [.29, .26],
        [.33, .6],
        [.29, .94],
        [.36, .98],
        [.36, 1.02],
        [0, 1.03],
      ],
      'iron',
      '#26272a',
      18,
    );
    for (let e = 0; e < 4; e++) {
      const a = e * 1.57 + .78;
      m.bar(
        at(Math.sin(a) * .3, .2, Math.cos(a) * .3),
        at(Math.sin(a) * .36, 0, Math.cos(a) * .36),
        .05,
        'iron',
        '#26272a',
      );
    }
    round(
      m,
      at,
      0,
      -.14,
      [
        [.075, 1.02],
        [.075, TOP - Y],
      ],
      'iron',
      '#2c2e30',
      10,
    );
    b(-.13, .42, .28, .13, .7, .35, 'iron', '#34363a');
    b(-.09, .5, .35, .09, .64, .356, 'paint', '#ff8a2a');
    b(-.5, 0, -.42, .5, .025, .52, 'stone', '#8a857c');
    round(
      m,
      at,
      .06,
      .1,
      [
        [.1, 1.03],
        [.12, 1.08],
        [.09, 1.18],
        [0, 1.2],
      ],
      'iron',
      '#5a7a8a',
      12,
    );
    m.bar(at(.17, 1.09, .1), at(.24, 1.17, .1), .03, 'iron', '#5a7a8a');
  },
  /** A folding screen: four leaves of cloth in wooden frames, set zigzag. */
  folding: (b, w, d, L, k, { m, at }) => {
    const n = 4,
      q = w / n;
    for (let e = 0; e < n; e++) {
      const x0 = -w / 2 + e * q,
        z0 = e % 2 ? .12 : -.12,
        x1 = x0 + q,
        z1 = -z0,
        P = (t, y) => at(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t),
        c = shade(L.sofa, 1.35);
      for (const t of [.02, .98]) m.bar(P(t, 0), P(t, 1.75), .04, 'planks', L.wood);
      for (const y of [.12, 1.73]) m.bar(P(0, y), P(1, y), .04, 'planks', L.wood);
      m.quad(P(.04, .13), P(.96, .13), P(.96, 1.72), P(.04, 1.72), 'plaster', c);
      m.quad(P(.96, .13), P(.04, .13), P(.04, 1.72), P(.96, 1.72), 'plaster', c);
    }
  },
  /** A low rail with a cap, between those who wait and those who work. */
  rail: (b, w, d, L) => {
    b(-w / 2, .94, -.06, w / 2, 1, .06, 'planks', L.wood);
    b(-w / 2, .08, -.025, w / 2, .14, .025, 'planks', L.wood);
    const n = Math.round(w / .16);
    for (let k = 0; k <= n; k++) {
      const x = -w / 2 + (w * k) / n,
        e = k % 12 === 0 || k === n ? .045 : .016;
      b(x - e, 0, -e, x + e, .94, e, 'planks', shade(L.wood, k % 12 ? 1.2 : 1), 'bt');
    }
  },
  bunk: (b, w, d, L, k, { soft }) => {
    b(-w / 2, .3, -d / 2, w / 2, .36, d / 2, 'iron', '#5a6068');
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b(
          x * (w / 2 - .03) - .025,
          0,
          z * (d / 2 - .03) - .025,
          x * (w / 2 - .03) + .025,
          .3,
          z * (d / 2 - .03) + .025,
          'iron',
          '#5a6068',
        );
    soft(-w / 2 + .02, .35, -d / 2 + .02, w / 2 - .02, .48, d / 2 - .02, .05, 0, '#c8c2b0');
    soft(-w / 2 + .5, .4, -d / 2, w / 2, .52, d / 2, .05, .006, '#6a7078');
    soft(-w / 2 + .04, .46, -d / 2 + .08, -w / 2 + .42, .56, d / 2 - .08, .05, .02, '#e4e0d2');
  },
  cooler: (b, w, d, L, k, { m, at }) => {
    b(-.17, 0, -.17, .17, .92, .17, 'paint', '#dfe3e0');
    b(-.12, .7, .17, .12, .86, .175, 'paint', '#8a9296');
    b(-.03, .76, .17, .03, .8, .22, 'iron', '#3a6a9a');
    round(
      m,
      at,
      0,
      0,
      [
        [.06, .92],
        [.14, .98],
        [.15, 1.28],
        [.1, 1.32],
        [0, 1.33],
      ],
      'paint',
      '#a9cbd8',
      14,
    );
  },
  /** A curtain on a rail, for between two beds. */
  drape: (b, w, d, L, k, { m, at }) => {
    m.bar(at(-w / 2, 2.2, 0), at(w / 2, 2.2, 0), .03, 'iron', '#c8c8c4');
    for (const x of [-w / 2 + .02, w / 2 - .02]) m.bar(at(x, 0, 0), at(x, 2.2, 0), .04, 'iron', '#c8c8c4');
    const n = Math.round(w / .11);
    for (let e = 0; e < n; e++) {
      const x0 = -w / 2 + (w * e) / n,
        x1 = -w / 2 + (w * (e + 1)) / n,
        z0 = e % 2 ? .045 : -.045,
        z1 = -z0,
        c = shade(L.sofa, e % 2 ? 1 : .9);
      m.quad(at(x0, .3, z0), at(x1, .3, z1), at(x1, 2.17, z1), at(x0, 2.17, z0), 'paint', c);
      m.quad(at(x1, .3, z1), at(x0, .3, z0), at(x0, 2.17, z0), at(x1, 2.17, z1), 'paint', c);
    }
  },
  drip: (b, w, d, L, k, { m, at }) => {
    for (let e = 0; e < 4; e++)
      m.bar(at(0, .1, 0), at(Math.sin(e * 1.57) * .2, .03, Math.cos(e * 1.57) * .2), .025, 'iron', '#c8c8c4');
    m.bar(at(0, .08, 0), at(0, 1.9, 0), .024, 'iron', '#d0d0cc');
    m.bar(at(-.14, 1.88, 0), at(.14, 1.88, 0), .02, 'iron', '#d0d0cc');
    b(.07, 1.52, -.03, .19, 1.8, .03, 'paint', '#d4e4e6', '');
    m.bar(at(.13, 1.52, 0), at(.05, .9, .05), .01, 'paint', '#d4e4e6');
  },
  scales: (b, w, d) => {
    b(-.22, 0, -.28, .22, .09, .28, 'iron', '#d8dad6');
    b(-.18, .09, -.12, .18, .1, .26, 'iron', '#3a3c3c');
    b(-.035, .09, -.24, .035, 1.42, -.18, 'iron', '#d8dad6');
    b(-.26, 1.36, -.23, .26, 1.4, -.17, 'iron', '#c8c8c4');
    b(-.05, 1.33, -.17, .02, 1.43, -.15, 'iron', DARK);
  },
  /** A white cabinet with glass doors, and bottles behind them. */
  medic: (b, w, d) => {
    b(-w / 2, 0, -d / 2, w / 2, .8, d / 2 - .02, 'paint', '#e8ecea');
    b(-w / 2, .8, -d / 2, w / 2, 1.9, -d / 2 + .03, 'paint', '#dfe4e2');
    for (const x of [-1, 0, 1])
      b(x * (w / 2 - .02) - .02, .8, -d / 2, x * (w / 2 - .02) + .02, 1.9, d / 2 - .06, 'paint', '#e8ecea');
    b(-w / 2, 1.86, -d / 2, w / 2, 1.9, d / 2 - .04, 'paint', '#e8ecea', '');
    for (const x of [-1, 1]) {
      b(x < 0 ? -w / 2 + .02 : .01, .06, d / 2 - .02, x < 0 ? -.01 : w / 2 - .02, .76, d / 2, 'paint', '#f4f6f4');
      b(x * .06 - .01, .36, d / 2, x * .06 + .01, .48, d / 2 + .025, 'iron', '#a8acaa');
    }
    const C = ['#8a5a2a', '#d8e4e4', '#5a7a6a', '#c8a058', '#eef0ec', '#a84a3a'];
    for (const y of [.82, 1.18, 1.52]) {
      b(-w / 2 + .03, y - .015, -d / 2, w / 2 - .03, y, d / 2 - .1, 'paint', '#cfd8d8');
      for (let e = 0; e < 11; e++) {
        const x = -w / 2 + .1 + (e * (w - .2)) / 10,
          h = .12 + ((e * 7) % 4) * .035;
        if (Math.abs(x) > .05 && (e + Math.round(y * 5)) % 6)
          b(x - .035, y, -.03, x + .035, y + h, .06, 'paint', C[(e * 3 + Math.round(y * 9)) % 6]);
      }
    }
  },
  /** A tailor's dummy, dressed: a stand, a stuffed body, a coat or a dress. */
  dummy: (b, w, d, L, k, { m, at }) => {
    const kind = Math.floor(k / 5) % 3,
      hue = [
        ['#6a3a30', '#2f4561', '#4a5a42'],
        ['#b5483f', '#3f5f7a', '#8a4a6a'],
        ['#c9b48a', '#8fa8c8', '#e9e6dc'],
      ][kind][Math.floor(k / 3) % 3];
    round(
      m,
      at,
      0,
      0,
      [
        [.3, 0],
        [.3, .06],
        [.05, .09],
        [.03, .14],
        [.03, .7],
      ],
      'planks',
      '#4a3020',
      16,
    );
    round(
      m,
      at,
      0,
      0,
      [
        [.05, 1.5],
        [.05, 1.6],
        [.07, 1.62],
        [.04, 1.7],
        [0, 1.72],
      ],
      'planks',
      '#5a3a26',
      10,
    );
    const body = (rows, tint) => {
      const n = 14;
      for (let r = 0; r + 1 < rows.length; r++) {
        const [w0, d0, y0] = rows[r],
          [w1, d1, y1] = rows[r + 1];
        for (let e = 0; e < n; e++) {
          const a = (e / n) * 6.283,
            q = ((e + 1) / n) * 6.283;
          m.quad(
            at(Math.sin(a) * w0, y0, Math.cos(a) * d0),
            at(Math.sin(q) * w0, y0, Math.cos(q) * d0),
            at(Math.sin(q) * w1, y1, Math.cos(q) * d1),
            at(Math.sin(a) * w1, y1, Math.cos(a) * d1),
            'paint',
            shade(tint, .94 + (e % 3) * .04),
          );
        }
      }
    };
    body(
      kind === 0
        ? [
            [.25, .19, .66],
            [.21, .16, 1.06],
            [.23, .17, 1.3],
            [.22, .13, 1.44],
            [.07, .07, 1.52],
          ]
        : kind === 1
          ? [
              [.34, .28, .5],
              [.26, .2, .82],
              [.15, .12, 1.08],
              [.18, .15, 1.28],
              [.19, .11, 1.43],
              [.07, .07, 1.5],
            ]
          : [
              [.2, .15, .78],
              [.18, .14, 1.05],
              [.21, .15, 1.28],
              [.21, .12, 1.44],
              [.07, .07, 1.52],
            ],
      hue,
    );
    if (kind === 2)
      body(
        [
          [.19, .14, .5],
          [.18, .135, .8],
        ],
        '#4a4a50',
      );
    if (kind !== 1)
      for (const x of [-1, 1]) m.bar(at(x * .21, 1.4, 0), at(x * .29, kind ? 1.12 : .82, .04), .1, 'paint', shade(hue, .9));
    if (!kind) {
      for (const x of [-1, 1])
        m.quad(
          ...[
            [x * .015, 1.05, .185],
            [x * .09, 1.44, .15],
            [x * .02, 1.47, .15],
            [x * .015, 1.3, .185],
          ]
            [x < 0 ? 'slice' : 'reverse']()
            .map((p) => at(...p)),
          'paint',
          shade(hue, .65),
        );
      for (const y of [.8, .92, 1.03]) b(-.012, y, .175, .012, y + .024, .2, 'iron', BRASS);
    }
  },
  /** A table of folded clothes in piles. */
  folded: (b, w, d, L, k) => {
    b(-w / 2, .72, -d / 2, w / 2, .77, d / 2, 'planks', L.wood);
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b(
          x * (w / 2 - .08) - .04,
          0,
          z * (d / 2 - .08) - .04,
          x * (w / 2 - .08) + .04,
          .72,
          z * (d / 2 - .08) + .04,
          'planks',
          shade(L.wood, .85),
        );
    b(-w / 2 + .08, .22, -d / 2 + .08, w / 2 - .08, .25, d / 2 - .08, 'planks', shade(L.wood, .9));
    const C = ['#9c3a32', '#e9e6dc', '#283a5c', '#b8922e', '#3f5f45', '#8fa8c8', '#7a6248', '#c9b48a'];
    for (const [y, big] of [
      [.77, 0],
      [.25, 1],
    ])
      for (let c = 0; c < 5; c++)
        for (const z of [-1, 1]) {
          const x = -w / 2 + .24 + (c * (w - .48)) / 4,
            n = 2 + ((c * 3 + (z > 0 ? 1 : 0) + k + big) % 4);
          for (let e = 0; e < n; e++)
            b(
              x - .16 + (e % 2) * .008,
              y + e * .045,
              z * d * .23 - .19,
              x + .16 - (e % 3) * .006,
              y + .042 + e * .045,
              z * d * .23 + .19,
              'paint',
              shade(C[(c * 3 + (z > 0 ? 4 : 0) + big + k) % 8], .92 + (e % 2) * .12),
            );
        }
  },
  shoes: (b, w, d) => {
    b(-w / 2, 0, -d / 2, w / 2, 1.5, -d / 2 + .03, 'planks', '#5a3a26');
    for (const x of [-1, 1])
      b(x * (w / 2 - .015) - .015, 0, -d / 2, x * (w / 2 - .015) + .015, 1.5, d / 2, 'planks', '#5a3a26');
    const C = ['#2a2220', '#6a3f28', '#8a5a34', '#1c1c1e', '#c8b08a', '#7a2a2a'];
    for (let r = 0; r < 5; r++) {
      const y = .08 + r * .3;
      b(-w / 2, y, -d / 2, w / 2, y + .025, d / 2, 'planks', '#7a5638', '');
      for (let e = 0; e < Math.floor(w / .32); e++) {
        const x = -w / 2 + .18 + e * .32,
          c = C[(e * 5 + r * 3) % 6];
        for (const s of [-.055, .055]) {
          b(x + s - .042, y + .025, -.1, x + s + .042, y + .07, .16, 'paint', c);
          b(x + s - .04, y + .07, -.1, x + s + .04, y + .12, .03, 'paint', c);
        }
      }
    }
  },
  buckets: (b, w, d, L, k, { m, at }) => {
    for (let e = 0; e < 5; e++) {
      const x = -w / 2 + .24 + (e * (w - .48)) / 4,
        z = e % 2 ? .13 : -.13,
        c = ['#d8a53c', '#c9503f', '#efe6cf', '#b84a7a', '#e6803a'][e];
      round(
        m,
        at,
        x,
        z,
        [
          [.13, 0],
          [.18, .34],
          [.16, .34],
          [0, .3],
        ],
        'iron',
        '#8a9296',
        14,
      );
      for (let n = 0; n < 9; n++) {
        const a = n * 2.4,
          r = .06 + (n % 3) * .055,
          X = x + Math.sin(a) * r,
          Z = z + Math.cos(a) * r,
          y = .52 + ((n * 5) % 4) * .045;
        m.bar(at(x, .3, z), at(X, y, Z), .012, 'grass', '#5f7f3f');
        round(
          m,
          at,
          X,
          Z,
          [
            [.01, y - .02],
            [.05, y + .005],
            [.04, y + .03],
            [0, y + .035],
          ],
          'paint',
          shade(c, .9 + (n % 3) * .1),
          7,
        );
      }
    }
  },
  /** A stand of rolled umbrellas: a tub, and handles up at a slant. */
  brollies: (b, w, d) => {
    const C = ['#23272b', '#6f2c2a', '#27405a', '#2f4a3a', '#8a7a4c', '#3a3346'];
    b(-w / 2, 0, -d / 2, w / 2, .05, d / 2, 'iron', DARK);
    for (const y of [.3, .52])
      for (const [x0, z0, x1, z1] of [
        [-w / 2, -d / 2, w / 2, -d / 2 + .02],
        [-w / 2, d / 2 - .02, w / 2, d / 2],
        [-w / 2, -d / 2, -w / 2 + .02, d / 2],
        [w / 2 - .02, -d / 2, w / 2, d / 2],
      ])
        b(x0, y, z0, x1, y + .025, z1, 'iron', DARK);
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b(
          x * (w / 2 - .011) - .011,
          0,
          z * (d / 2 - .011) - .011,
          x * (w / 2 - .011) + .011,
          .55,
          z * (d / 2 - .011) + .011,
          'iron',
          DARK,
        );
    for (let k = 0; k < 10; k++) {
      const x = -w / 2 + .1 + ((k % 5) * (w - .2)) / 4,
        z = k < 5 ? -d * .22 : d * .2,
        h = .66 + ((k * 7) % 5) * .012;
      b(x - .026, .05, z - .026, x + .026, h, z + .026, 'plaster', C[k % C.length], '');
      b(x - .012, h, z - .012, x + .012, h + .13, z + .012, 'planks', '#5a3f2a', '');
      b(x - .012, h + .11, z - .012, x + .012, h + .135, z + .06, 'planks', '#5a3f2a', '');
    }
  },
  baskets: (b, w, d) => {
    for (let e = 0; e < 7; e++) {
      const y = e * .09,
        i = .02 * (e % 2);
      b(-w / 2 + i, y, -d / 2, w / 2 - i, y + .07, d / 2, 'paint', shade('#c8483a', .9 + (e % 2) * .15));
    }
    for (const x of [-1, 1]) b(x * .2 - .015, .62, -.02, x * .2 + .015, .84, .02, 'iron', DARK);
    b(-.215, .84, -.02, .215, .87, .02, 'iron', DARK);
    b(-w / 2 + .04, .605, -d / 2 + .04, w / 2 - .04, .61, d / 2 - .04, 'paint', '#7a2a22');
  },
  freezer: (b, w, d) => {
    b(-w / 2, .08, -d / 2, w / 2, .7, d / 2, 'paint', '#eef1ee');
    b(-w / 2 + .05, 0, -d / 2 + .05, w / 2 - .05, .08, d / 2 - .05, 'iron', DARK);
    b(-w / 2, .3, d / 2, w / 2, .42, d / 2 + .008, 'paint', '#3a7a9a');
    b(-w / 2, .3, -d / 2 - .008, w / 2, .42, -d / 2, 'paint', '#3a7a9a');
    for (const z of [-1, 1])
      b(-w / 2, .7, z < 0 ? -d / 2 : d / 2 - .07, w / 2, .9, z < 0 ? -d / 2 + .07 : d / 2, 'paint', '#eef1ee');
    for (const x of [-1, 0, 1])
      b(x * (w / 2 - .035) - .035, .7, -d / 2, x * (w / 2 - .035) + .035, .9, d / 2, 'paint', '#eef1ee');
    const C = ['#d8e4ec', '#e0a03a', '#c8483a', '#5a8ab0', '#f2efe6', '#6a9a5a'];
    for (let c = 0; c < 12; c++)
      for (let r = 0; r < 4; r++) {
        const x = -w / 2 + .11 + (c * (w - .2)) / 12,
          z = -d / 2 + .1 + r * .19;
        if (Math.abs(x + .1) < .16 && c === 5 && r === 9) continue;
        b(x, .7, z, x + .2, .78 + ((c + r) % 3) * .02, z + .165, 'paint', C[(Math.floor(c / 2) + r * 2) % 6]);
      }
  },
  sacks: (b, w, d, L, k, { soft }) => {
    for (let e = 0; e < 5; e++) {
      const x = -w / 2 + .02 + (e * (w - .04)) / 5;
      soft(
        x + .01,
        0,
        -.4 + (e % 2) * .06,
        x + (w - .04) / 5 - .01,
        .62 + (e % 3) * .05,
        .3 + (e % 2) * .06,
        .14,
        .03,
        ['#c8ac7c', '#b89a68', '#d4bd92'][e % 3],
      );
    }
    soft(-w / 2 + .5, .6, -.34, -w / 2 + 1.35, .86, .22, .12, .03, '#c0a270');
  },
  piano: (b, w, d, L, k, { m, at }) => {
    const c = '#1a1614';
    b(-w / 2, .7, d / 2 - .55, w / 2, .98, d / 2 - .3, 'planks', c);
    b(-w / 2, .62, d / 2 - .55, w / 2, .72, d / 2 - .02, 'planks', c);
    for (const x of [-1, 1])
      b(x < 0 ? -w / 2 : w / 2 - .07, .7, d / 2 - .4, x < 0 ? -w / 2 + .07 : w / 2, .82, d / 2 - .02, 'planks', c);
    b(-w / 2 + .08, .72, d / 2 - .26, w / 2 - .08, .742, d / 2 - .05, 'paint', '#f4f0e4');
    for (let e = 0; e < 36; e++)
      if (![2, 6].includes(e % 7))
        b(
          -w / 2 + .11 + (e * (w - .2)) / 36,
          .742,
          d / 2 - .26,
          -w / 2 + .13 + (e * (w - .2)) / 36,
          .756,
          d / 2 - .14,
          'paint',
          '#141210',
        );
    /* the body curves in along one side towards the tail */ const rim = [
      [-w / 2, d / 2 - .5],
      [-w / 2, -d / 2 + .3],
      [-w / 2 + .12, -d / 2 + .08],
      [-w / 2 + .4, -d / 2],
      [-w / 2 + .7, -d / 2 + .1],
      [-w / 2 + .85, -d / 2 + .4],
      [.12, -.1],
      [.42, .16],
      [w / 2 - .06, .34],
      [w / 2, d / 2 - .5],
    ];
    for (let e = 0; e + 1 < rim.length; e++) {
      const [x0, z0] = rim[e],
        [x1, z1] = rim[e + 1];
      m.quad(at(x1, .66, z1), at(x0, .66, z0), at(x0, .98, z0), at(x1, .98, z1), 'planks', c);
      m.quad(at(x0, .66, z0), at(x1, .66, z1), at(x1, .98, z1), at(x0, .98, z0), 'planks', c);
      m.quad(at(-.3, .95, .1), at(x0, .95, z0), at(x1, .95, z1), at(x1, .95, z1), 'paint', '#a8742e');
      m.quad(at(-.3, .95, .1), at(x1, .95, z1), at(x0, .95, z0), at(x0, .95, z0), 'paint', '#a8742e');
      const lift = (x) => 1 + (x + w / 2) * .62;
      m.quad(at(-.3, lift(-.3), .1), at(x0, lift(x0), z0), at(x1, lift(x1), z1), at(x1, lift(x1), z1), 'planks', c);
      m.quad(at(-.3, lift(-.3), .1), at(x1, lift(x1), z1), at(x0, lift(x0), z0), at(x0, lift(x0), z0), 'planks', c);
    }
    m.bar(at(.4, .98, .2), at(.44, 1.72, .22), .025, 'planks', c);
    for (const [x, z] of [
      [-w / 2 + .16, d / 2 - .36],
      [w / 2 - .16, d / 2 - .36],
      [-w / 2 + .42, -d / 2 + .3],
    ])
      round(
        m,
        at,
        x,
        z,
        [
          [.04, 0],
          [.05, .06],
          [.05, .4],
          [.075, .64],
        ],
        'planks',
        c,
      );
    b(-.4, 1, d / 2 - .5, .4, 1.24, d / 2 - .48, 'planks', c);
    b(-.2, 1.02, d / 2 - .48, .2, 1.22, d / 2 - .47, 'paint', '#f4f0e4');
  },
  /** The stool at the piano: a buttoned seat on four legs. */
  stool4: (b, w, d, L, k, { m, at, soft }) => {
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        m.bar(
          at(x * (w / 2 - .05), 0, z * (d / 2 - .05)),
          at(x * (w / 2 - .07), .38, z * (d / 2 - .06)),
          .035,
          'planks',
          '#1a1614',
        );
    b(-w / 2, .36, -d / 2, w / 2, .41, d / 2, 'planks', '#1a1614');
    soft(-w / 2 + .01, .41, -d / 2 + .01, w / 2 - .01, .465, d / 2 - .01, .03, .02, '#5a1f26');
  },
  clock: (b, w, d, L, k, { m, at }) => {
    const c = shade(L.wood, .9);
    b(-.26, 0, -.2, .26, .5, .2, 'planks', c);
    b(-.18, .5, -.16, .18, 1.6, .14, 'planks', c);
    b(-.27, 1.6, -.2, .27, 2.16, .19, 'planks', c);
    b(-.3, 2.16, -.21, .3, 2.24, .22, 'planks', shade(c, .8));
    b(-.12, .6, .14, .12, 1.52, .15, 'paint', '#2c2018');
    b(-.012, .74, .15, .012, 1.5, .156, 'iron', BRASS);
    for (let e = 0; e < 14; e++) {
      const a = e * .449,
        q = a + .449;
      m.tri(
        at(0, 1.88, .196),
        at(Math.sin(q) * .2, 1.88 + Math.cos(q) * .2, .196),
        at(Math.sin(a) * .2, 1.88 + Math.cos(a) * .2, .196),
        'paint',
        '#f4efe0',
      );
      m.tri(
        at(0, 1.88, .196),
        at(Math.sin(a) * .2, 1.88 + Math.cos(a) * .2, .196),
        at(Math.sin(q) * .2, 1.88 + Math.cos(q) * .2, .196),
        'paint',
        '#f4efe0',
      );
      m.tri(
        at(0, .74, .158),
        at(Math.sin(q) * .07, .74 + Math.cos(q) * .07, .158),
        at(Math.sin(a) * .07, .74 + Math.cos(a) * .07, .158),
        'iron',
        BRASS,
      );
      m.tri(
        at(0, .74, .158),
        at(Math.sin(a) * .07, .74 + Math.cos(a) * .07, .158),
        at(Math.sin(q) * .07, .74 + Math.cos(q) * .07, .158),
        'iron',
        BRASS,
      );
    }
    m.bar(at(0, 1.88, .205), at(.08, 1.98, .205), .014, 'iron', '#141414');
    m.bar(at(0, 1.88, .205), at(-.05, 2.03, .205), .01, 'iron', '#141414');
  },
  /** Somebody's luggage, on the porter's trolley. */
  cases: (b, w, d, L, k, { m, at }) => {
    b(-w / 2, .14, -d / 2, w / 2, .19, d / 2, 'iron', BRASS);
    b(-w / 2 + .05, .19, -d / 2 + .05, w / 2 - .05, .2, d / 2 - .05, 'paint', '#7a2430');
    for (const x of [-1, 1]) {
      for (const z of [-1, 1])
        round(
          m,
          at,
          x * (w / 2 - .12),
          z * (d / 2 - .12),
          [
            [.02, 0],
            [.07, .02],
            [.07, .12],
            [.02, .14],
          ],
          'iron',
          DARK,
          10,
        );
      m.bar(at(x * (w / 2 - .03), .16, 0), at(x * (w / 2 - .03), 1.75, 0), .035, 'iron', BRASS);
    }
    m.bar(at(-w / 2 + .03, 1.75, 0), at(w / 2 - .03, 1.75, 0), .035, 'iron', BRASS);
    const box = (x0, y0, x1, y1, z, c) => {
      b(x0, y0, -z, x1, y1, z, 'paint', c);
      for (const x of [x0 + .08, x1 - .11])
        b(x, y0 - .001, -z - .004, x + .03, y1 + .004, z + .004, 'paint', shade(c, .6));
      b((x0 + x1) / 2 - .06, y1, -.012, (x0 + x1) / 2 + .06, y1 + .03, .012, 'paint', shade(c, .5));
    };
    box(-.62, .2, .1, .48, .24, '#7a5230');
    box(.14, .2, .6, .62, .2, '#3f4a42');
    box(-.56, .49, .02, .72, .2, '#a8845a');
  },
};

/** What hangs on a wall, or from the ceiling. Drawn as the furniture is: +z is into the room. `w`: how wide. */
const HANG = {
  menu: (b, w) => {
    b(-w / 2, 0, 0, w / 2, .95, .04, 'planks', '#5a3a26', '');
    b(-w / 2 + .05, .05, .04, w / 2 - .05, .9, .046, 'paint', '#26302c');
    const n = Math.floor((w - .2) / 1.15);
    for (let c = 0; c < n; c++) {
      const x = -w / 2 + .15 + (c * (w - .2)) / n;
      b(x + .1, .76, .046, x + .62, .82, .05, 'paint', '#f0d890');
      for (let r = 0; r < 5; r++) {
        const y = .16 + r * .11;
        b(x, y, .046, x + .5 + ((c * 3 + r * 5) % 4) * .07, y + .028, .05, 'paint', '#dfe2d8');
        b(x + .84, y, .046, x + .94, y + .028, .05, 'paint', '#dfe2d8');
      }
    }
  },
  darts: (b, w, L, m, at) => {
    b(-.5, -.5, 0, .5, .5, .03, 'planks', '#3a2418', '');
    const n = 20,
      ring = (r0, r1, z, f) => {
        for (let e = 0; e < n; e++) {
          const a = ((e - .5) / n) * 6.283,
            q = ((e + .5) / n) * 6.283,
            P = (r, t) => at(Math.sin(t) * r, Math.cos(t) * r, z);
          const v = [P(r0, a), P(r0, q), P(r1, q), P(r1, a)];
          m.quad(...v, 'paint', f(e));
          m.quad(...v.reverse(), 'paint', f(e));
        }
      };
    ring(0, .225, .05, () => '#141210');
    ring(.02, .17, .053, (e) => (e % 2 ? '#e8dfc4' : '#1c1a18'));
    ring(.1, .11, .055, (e) => (e % 2 ? '#3a7a4a' : '#b03028'));
    ring(.162, .172, .055, (e) => (e % 2 ? '#3a7a4a' : '#b03028'));
    ring(0, .016, .055, () => '#b03028');
  },
  /** Papers pinned to a cork board. */
  cork: (b, w) => {
    b(-w / 2, 0, 0, w / 2, 1.1, .03, 'planks', '#5a3a26', '');
    b(-w / 2 + .05, .05, .03, w / 2 - .05, 1.05, .035, 'plaster', '#b08a5a');
    const C = ['#f2ecdc', '#e6dcc0', '#dfe6e8', '#f0e0a8', '#ead0c4'];
    for (let k = 0; k < Math.floor(w * 5); k++) {
      const pw = .17 + ((k * 7) % 3) * .03,
        ph = .2 + ((k * 5) % 4) * .035,
        x = -w / 2 + .1 + (k >> 1) * .38 + (k % 2) * .05,
        y = k % 2 ? .1 + ((k * 3) % 4) * .02 : .58 + ((k * 5) % 4) * .03;
      if (x + pw > w / 2 - .07) continue;
      b(x, y, .035, x + pw, y + ph, .04 + (k % 3) * .002, 'paint', C[(k * 3) % 5]);
      if (k % 4 === 1) b(x + .04, y + .08, .044, x + pw - .04, y + ph - .04, .047, 'paint', '#8a7a68');
      else
        for (let r = 0; r < 4; r++)
          b(
            x + .025,
            y + ph - .05 - r * .04,
            .044,
            x + pw - .03 - (r % 2) * .03,
            y + ph - .04 - r * .04,
            .046,
            'paint',
            '#6a665e',
          );
      b(x + pw / 2 - .008, y + ph - .02, .04, x + pw / 2 + .008, y + ph - .004, .055, 'paint', '#b03028');
    }
  },
  /** The town, drawn as the wardens have it: blocks, the river, pins. */
  map: (b, w) => {
    const h = w * .62;
    b(-w / 2, 0, 0, w / 2, h, .03, 'planks', '#4a3626', '');
    b(-w / 2 + .05, .05, .03, w / 2 - .05, h - .05, .035, 'paint', '#e6dcc0');
    b(-w / 2 + .05, .05, .035, w / 2 - .05, .19, .037, 'paint', '#8fb0bd');
    const n = 11,
      r = 5,
      q = (w - .22) / n,
      t = (h - .38) / r;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < r; j++)
        b(
          -w / 2 + .11 + i * q + .012,
          .25 + j * t + .012,
          .035,
          -w / 2 + .11 + (i + 1) * q - .012,
          .25 + (j + 1) * t - .012,
          .038,
          'paint',
          (i * 3 + j * 5) % 9 === 0 ? '#a8bd8a' : (i + j) % 3 ? '#cdbb94' : '#c0a87c',
        );
    for (const [i, j, c] of [
      [2, 1, '#b03028'],
      [4, 3, '#b03028'],
      [7, 2, '#2a5a8a'],
      [8, 4, '#b03028'],
      [1, 3, '#2a5a8a'],
    ])
      b(
        -w / 2 + .11 + i * q - .015,
        .25 + j * t - .015,
        .035,
        -w / 2 + .11 + i * q + .015,
        .25 + j * t + .015,
        .065,
        'paint',
        c,
      );
  },
  clock: (b, w, L, m, at) => {
    const face = (r, z, c) => {
      for (let e = 0; e < 18; e++) {
        const a = e * .349,
          q = a + .349,
          P = (t) => at(Math.sin(t) * r, Math.cos(t) * r, z);
        m.tri(at(0, 0, z), P(a), P(q), 'paint', c);
        m.tri(at(0, 0, z), P(q), P(a), 'paint', c);
      }
    };
    face(.22, .03, '#3a2a1e');
    face(.19, .035, '#f4efe0');
    for (let e = 0; e < 12; e++) {
      const a = e * .5236;
      m.bar(
        at(Math.sin(a) * .15, Math.cos(a) * .15, .04),
        at(Math.sin(a) * .175, Math.cos(a) * .175, .04),
        .01,
        'iron',
        '#141414',
      );
    }
    m.bar(at(0, 0, .045), at(.07, .07, .045), .013, 'iron', '#141414');
    m.bar(at(0, 0, .045), at(-.04, .15, .045), .009, 'iron', '#141414');
  },
  chart: (b, w) => {
    b(-.3, 0, 0, .3, .9, .015, 'paint', '#f8f8f4', '');
    for (let r = 0; r < 7; r++) {
      const s = .12 - r * .014,
        n = r + 1,
        y = .76 - r * .108;
      for (let c = 0; c < n; c++) {
        const x = (c - (n - 1) / 2) * s * 1.25;
        b(x - s * .32, y, .015, x + s * .32, y + s * .2, .018, 'paint', '#1a1a1a');
        b(x - s * .32, y, .015, x - s * .12, y + s * .75, .018, 'paint', '#1a1a1a');
        if ((c + r) % 2) b(x - s * .32, y + s * .58, .015, x + s * .32, y + s * .75, .018, 'paint', '#1a1a1a');
      }
    }
  },
  /** Tools on a board, each with its place. */
  tools: (b, w, L, m, at) => {
    b(-w / 2, 0, 0, w / 2, 1.1, .03, 'planks', '#c8a878', '');
    for (let k = 0; k < Math.floor(w / .3); k++) {
      const x = -w / 2 + .2 + k * .3,
        t = k % 5,
        y = .55 + (k % 2) * .06;
      if (t === 0) {
        b(x - .02, y - .3, .03, x + .02, y + .15, .06, 'planks', '#a8743a');
        b(x - .1, y + .15, .03, x + .1, y + .23, .075, 'iron', '#4a4e50');
      } else if (t === 1) {
        b(x - .018, y - .28, .03, x + .018, y + .2, .05, 'iron', '#b8bab8');
        b(x - .05, y + .18, .03, x - .015, y + .28, .05, 'iron', '#b8bab8');
        b(x + .015, y + .18, .03, x + .05, y + .28, .05, 'iron', '#b8bab8');
      } else if (t === 2) {
        m.bar(at(x - .07, y - .25, .05), at(x, y + .06, .05), .03, 'iron', '#a8322a');
        m.bar(at(x + .07, y - .25, .05), at(x, y + .06, .05), .03, 'iron', '#a8322a');
        m.bar(at(x, y + .04, .05), at(x, y + .2, .05), .045, 'iron', '#8a8e8c');
      } else if (t === 3)
        for (let e = 0; e < 4; e++) {
          b(x - .1 + e * .06, y - .12 - e * .03, .03, x - .07 + e * .06, y + .06, .055, 'paint', '#c87a2a');
          b(x - .09 + e * .06, y - .3 + e * .01, .035, x - .08 + e * .06, y - .12 - e * .03, .05, 'iron', '#c8cac8');
        }
      else {
        m.bar(at(x - .12, y - .2, .045), at(x + .12, y + .16, .045), .014, 'iron', '#c8cac8');
        m.bar(at(x - .1, y - .26, .05), at(x - .16, y - .12, .05), .045, 'planks', '#a8743a');
      }
    }
  },
  /** The hotel's lifts: brass doors, and a dial over them. */
  elevator: (b, w, L, m, at) => {
    const h = 2.3;
    b(-w / 2 - .2, 0, 0, -w / 2, h + .25, .1, 'stone', '#e6dcc4');
    b(w / 2, 0, 0, w / 2 + .2, h + .25, .1, 'stone', '#e6dcc4');
    b(-w / 2 - .2, h, 0, w / 2 + .2, h + .25, .1, 'stone', '#e6dcc4', '');
    for (const x of [-1, 1]) {
      b(x < 0 ? -w / 2 : .008, 0, 0, x < 0 ? -.008 : w / 2, h, .03, 'iron', '#a8843e');
      for (const [y0, y1] of [
        [.15, 1],
        [1.12, 2.15],
      ])
        b(x < 0 ? -w / 2 + .1 : .1, y0, .03, x < 0 ? -.1 : w / 2 - .1, y1, .04, 'iron', '#c8a458');
    }
    b(w / 2 + .3, 1.05, 0, w / 2 + .42, 1.3, .03, 'iron', BRASS);
    b(w / 2 + .34, 1.15, .03, w / 2 + .38, 1.19, .045, 'paint', '#fff0cf');
    for (let e = 0; e < 9; e++) {
      const a = -1.57 + e * .3925,
        P = (r) => at(Math.sin(a) * r, h + .42 + Math.cos(a) * r, .04);
      m.bar(P(.24), P(.32), .025, 'iron', BRASS);
    }
    m.bar(at(0, h + .42, .05), at(-.16, h + .6, .05), .02, 'iron', BRASS);
    b(-.36, h + .36, 0, .36, h + .42, .06, 'iron', BRASS);
  },
  chandelier: (b, w, L, m, at) => {
    m.bar(at(0, 0, 0), at(0, -.7, 0), .03, 'iron', BRASS);
    round(
      m,
      at,
      0,
      0,
      [
        [0, -1.3],
        [.07, -1.22],
        [.11, -1.08],
        [.05, -.94],
        [.09, -.8],
        [0, -.7],
      ],
      'iron',
      BRASS,
    );
    for (let ring = 0; ring < 2; ring++)
      for (let e = 0, n = ring ? 6 : 12; e < n; e++) {
        const a = (e / n) * 6.283 + ring * .3,
          r = ring ? .45 : .85,
          y = ring ? -.82 : -1.08,
          s = Math.sin(a),
          c = Math.cos(a);
        m.bar(at(s * .06, y - .08, c * .06), at(s * r * .6, y - .14, c * r * .6), .025, 'iron', BRASS);
        m.bar(at(s * r * .6, y - .14, c * r * .6), at(s * r, y, c * r), .025, 'iron', BRASS);
        round(
          m,
          at,
          s * r,
          c * r,
          [
            [.05, y],
            [.05, y + .02],
            [.014, y + .02],
            [.014, y + .11],
            [0, y + .11],
          ],
          'paint',
          '#f4efe0',
          8,
        );
        round(
          m,
          at,
          s * r,
          c * r,
          [
            [0, y + .11],
            [.022, y + .14],
            [0, y + .21],
          ],
          'paint',
          '#ffd88a',
          6,
        );
        round(
          m,
          at,
          s * r,
          c * r,
          [
            [0, y - .14],
            [.02, y - .09],
            [0, y - .01],
          ],
          'paint',
          '#e8f0f2',
          5,
        );
      }
  },
  hats: (b, w) => {
    b(-w / 2, 0, 0, w / 2, .06, .24, 'planks', '#5a3a26', '');
    const C = ['#4a4238', '#8a7a62', '#2a2c34', '#6a3a30', '#c9b48a'];
    for (let k = 0; k < Math.floor(w / .42); k++) {
      const x = -w / 2 + .22 + k * .42;
      b(x - .15, .06, .0, x + .15, .075, .28, 'paint', C[k % 5]);
      b(x - .09, .075, .05, x + .09, .19, .23, 'paint', C[k % 5]);
      b(x - .092, .08, .048, x + .092, .105, .232, 'paint', shade(C[k % 5], .5));
    }
  },
  /** The flash of a fish on a board, for the restaurant by the beach. */
  fish: (b, w, L, m, at) => {
    b(-.55, -.2, 0, .55, .2, .03, 'planks', '#5a3a26', '');
    const rim = [
      [-.4, 0],
      [-.25, .1],
      [0, .13],
      [.2, .09],
      [.32, .02],
      [.45, .12],
      [.42, 0],
      [.45, -.1],
      [.32, -.02],
      [.2, -.08],
      [0, -.11],
      [-.25, -.07],
    ];
    for (let e = 0; e < rim.length; e++) {
      const p = rim[e],
        q = rim[(e + 1) % rim.length];
      for (const v of [
        [p, q],
        [q, p],
      ])
        m.tri(at(0, 0, .1), at(v[0][0], v[0][1], .035), at(v[1][0], v[1][1], .035), 'paint', p[1] > 0 ? '#4a7a8a' : '#c8d4d0');
    }
    b(-.31, .02, .05, -.285, .045, .075, 'paint', '#141414');
  },
};
/** [what, across, in, the way it faces, how high its foot is above the floor, how wide]; a picture has also which one. */
const WALLS = {
  tailor: [
    ['picture', 9, 15.39, 2, 2.5, .9, 3],
    ['hats', 1.4, 15.38, 2, 1.7, 2],
    ['picture', .012, 13.2, 1, 1.5, .7, 1],
  ],
  cafe: [
    ['menu', 5.8, 15.38, 2, 2.42, 7],
    ['picture', .012, 3.4, 1, 1.4, 1, 2],
    ['picture', .012, 7.2, 1, 1.4, .8, 3],
    ['picture', 27.38, 8, 3, 1.45, 1.1, 0],
    ['picture', 14.4, 15.38, 2, 1.45, .9, 1],
    ['picture', 18, 15.38, 2, 1.45, .9, 3],
    ['clock', 12, 15.38, 2, 2.2, 0],
  ],
  bar: [
    ['darts', .02, 4.4, 1, 1.75, 0],
    ['picture', .012, 7.4, 1, 1.4, .8, 0],
    ['picture', .012, 12.6, 1, 1.5, .7, 2],
    ['picture', 27.38, 9.2, 3, 1.45, .9, 0],
    ['picture', 22, 15.38, 2, 1.45, 1, 1],
    ['picture', 27.38, 12, 3, 1.45, .7, 2],
    ['clock', 20, 15.38, 2, 2.1, 0],
  ],
  press: [
    ['cork', .02, 11.4, 1, 1.15, 3],
    ['clock', 7.4, 15.38, 2, 2.4, 0],
    ['cork', 4.8, 15.38, 2, 1.2, 2.2],
    ['map', 9.8, 15.38, 2, 1.2, 1.9],
    ['picture', 27.38, 6, 3, 1.45, .9, 0],
  ],
  garage: [
    ['tools', 5, 15.38, 2, 1.25, 4.6],
    ['tools', 10.6, 15.38, 2, 1.25, 4],
    ['clock', 17, 15.38, 2, 2.3, 0],
    ['cork', .02, 11.4, 1, 1.2, 1.2],
  ],
  home: [
    ['picture', .012, 9.2, 1, 1.45, .8, 1],
    ['picture', 11, 15.38, 2, 1.45, .9, 0],
    ['picture', 21, 15.38, 2, 1.5, .8, 2],
    ['picture', 27.38, 12.1, 3, 1.6, 1, 3],
    ['clock', 14, 15.38, 2, 2.2, 0],
  ],
  warden: [
    ['cork', .02, 3.4, 1, 1.15, 3.2],
    ['map', 27.38, 4.6, 3, 1.1, 2.6],
    ['clock', 18.4, 15.38, 2, 2.4, 0],
    ['map', 18.4, 15.38, 2, 1, 1.6],
    ['cork', .02, 7, 1, 1.15, 1.4],
  ],
  clinic: [
    ['chart', 27.38, 6.4, 3, 1.3, 0],
    ['clock', 12.4, 15.38, 2, 2.3, 0],
    ['chart', 10.3, 15.38, 2, 1.35, 0],
    ['picture', .012, 3.4, 1, 1.45, .9, 0],
    ['cork', .02, 5.8, 1, 1.2, 1.2],
    ['picture', 27.38, 2.4, 3, 1.45, .8, 2],
  ],
  diner: [
    ['menu', 6.7, 8.38, 2, 2.4, 6],
    ['picture', .012, 3.6, 1, 1.45, .7, 1],
    ['picture', 13.38, 3.6, 3, 1.45, .7, 2],
    ['clock', 12.2, 8.38, 2, 2.2, 0],
  ],
  grocer: [
    ['menu', 20, 14.38, 2, 2.5, 5],
    ['cork', 27.38, 4.6, 3, 1.2, 1.6],
    ['clock', 27.38, 7, 3, 2.3, 0],
  ],
  grand: [
    ['elevator', 3.4, 22.38, 2, 0, 1.3],
    ['elevator', 21.4, 22.38, 2, 0, 1.3],
    ['chandelier', 12.7, 8.7, 0, TOP - Y, 0],
    ['picture', .012, 6.9, 1, 1.5, 1.4, 0],
    ['picture', 25.38, 6.9, 3, 1.5, 1.4, 1],
    ['picture', .012, 12.6, 1, 1.55, 1, 3],
    ['picture', 25.38, 16.4, 3, 1.5, 1, 2],
    ['clock', 12.7, 22.38, 2, 2.6, 0],
  ],
  outfit: [
    ['hats', 5.4, 11.38, 2, 1.8, 4],
    ['picture', .012, 7.4, 1, 1.5, .7, 1],
    ['picture', 9.2, 11.38, 2, 2.5, .7, 3],
  ],
  catch: [
    ['menu', 3.7, 9.38, 2, 2.4, 4],
    ['fish', 8.6, 9.38, 2, 2, 0],
    ['picture', 12.38, 5.2, 3, 1.45, .8, 0],
    ['picture', .012, 3.4, 1, 1.45, .8, 0],
  ],
  chemist: [
    ['chart', 9.7, 8.38, 2, 1.4, 0],
    ['clock', .02, 5.2, 1, 2.2, 0],
    ['picture', 10.38, 5.4, 3, 1.45, .7, 3],
  ],
  electric: [
    ['clock', 3, 11.28, 2, 2.2, 0],
    ['cork', 11.38, 5, 3, 1.2, 1.4],
  ],
  kiosk: [
    ['map', .02, 3.4, 1, 1.2, 1.4],
    ['clock', 6.6, 7.38, 2, 2.4, 0],
  ],
};
/** Colours of the furniture: the wood, the stuffing, a cushion. */
const WOOD = {
  tailor: ['#6a4630', '#4a5a68', '#c9a86a'],
  cafe: ['#5e3d28', '#8a4a34', '#d8b878'],
  bar: ['#4a2c1a', '#5a2a22', '#a8843e'],
  press: ['#5a4632', '#4a5460', '#a8845a'],
  garage: ['#5a4632', '#6a5a44', '#8a3a2a'],
  home: ['#6a4630', '#4f6b5c', '#c29a52'],
  warden: ['#5a3c26', '#3f5a72', '#a8845a'],
  clinic: ['#a8886a', '#9fc4bd', '#e8e2d0'],
  grand: ['#4a2c1a', '#7a2a34', '#d8b05a'],
  outfit: ['#7a5a3e', '#6a5a80', '#d8c8a0'],
};

/** Everything in one room that comes and goes with you, as one mesh. */
export function fittings(r) {
  const m = new Mesh(),
    [wood, sofa, rug] = WOOD[r.id] ?? ['#6a4a30', '#5a6a72', '#c9a86a'],
    L = { wood, sofa, rug, quilt: '#7a3a34', kitchen: '#dfe3d6', trim: '#f4efe4', floor: '#a87c54' },
    p = new Plan(m, { P: r.at, R: r.rect });
  stand(
    m,
    r.things.filter((t) => t.piece).map((t) => ({ kind: t.kind, ...t.piece })),
    L,
    3,
    () => Y,
    PIECE,
  );
  for (const [kind, u, v, w, y, wide, k = 0] of WALLS[r.id] ?? []) {
    if (kind === 'picture') {
      picture(p, L, u, v, Y + y, w % 2, wide, k);
      continue;
    }
    stand(m, [{ kind, ...r.at(u, v), a: r.turn(w), wide, deep: 0 }], L, k, () => Y + y, {
      [kind]: (b, wd, d, l, n, t) => HANG[kind](b, wd, l, m, t.at),
    });
  }
  return m;
}

export class Fittings {
  constructor(scene, walls, cars) {
    this.scene = scene;
    this.walls = walls;
    this.cars = cars;
    this.built = new Map();
    this.list = Object.values(ROOMS).filter((r) => !r.plan);
  }
  /** One room a picture at most: the nearest that is wanted and not there yet. */
  update(game, camera) {
    const p = game.state.player,
      e = camera.position,
      far = (r) => Math.min(Math.hypot(e.x - r.door.x, e.z - r.door.z), Math.hypot(p.x - r.door.x, p.z - r.door.z));
    let next = null,
      near = NEAR;
    for (const r of this.list) {
      const d = far(r),
        have = this.built.get(r.id);
      if (!have && d < near) {
        near = d;
        next = r;
      }
      if (have) {
        const inside = p.room === r.id;
        have.mesh.renderOrder = inside ? 0 : 1;
        if (d > FAR && !inside) {
          have.mesh.geometry.dispose();
          have.mesh.removeFromParent();
          have.free?.();
          this.built.delete(r.id);
        }
      }
    }
    if (!next) return;
    const mesh = new THREE.Mesh(fittings(next).geometry(), this.walls);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
    this.built.set(next.id, { mesh, free: next.id === 'garage' ? lifted(this.scene, this.cars(), next) : null });
  }
}
/** The car up on Bram's lift: one of the town's own saloons, waiting for its wheels. Returns what takes it away again. */
function lifted(scene, cars, r) {
  const t = r.things.find((q) => q.kind === 'lifted'),
    set = cars.sets.saloon;
  if (!t || !set) return null;
  const M = new THREE.Matrix4().makeRotationY(r.out).setPosition((t.x0 + t.x1) / 2, Y + .52, (t.z0 + t.z1) / 2),
    all = [];
  for (const name of ['body', 'glass']) {
    const from = set.part[name];
    if (!from) continue;
    const g = new THREE.BufferGeometry();
    g.setIndex(from.geometry.index);
    for (const [n, a] of Object.entries(from.geometry.attributes)) if (n !== 'aDent') g.setAttribute(n, a);
    g.setAttribute('aDent', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    const o = new THREE.InstancedMesh(g, from.material, 1);
    o.setMatrixAt(0, M.clone().multiply(from.fix));
    if (name === 'body') o.setColorAt(0, new THREE.Color('#5f7a4a'));
    o.frustumCulled = false;
    o.receiveShadow = true;
    scene.add(o);
    all.push(o);
  }
  return () => {
    for (const o of all) {
      o.removeFromParent();
      o.dispose();
    }
  };
}
