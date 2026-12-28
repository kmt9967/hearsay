// Street furniture, stalls, boats and everything else that stands about. Each prop draws itself into a Mesh at a place.
// Nothing here blocks anyone's way: props keep to the kerb or to the wall, off the line people walk.
import { blend, shade } from './mesh.js';

const IRON = '#1d2022',
  OLD = '#3a3f42',
  WOOD = '#8a6a4c',
  DARK = '#5a4332',
  ROPE = '#b09a70';
const ring = (n, f) => {
  for (let k = 0; k < n; k++) f((k / n) * Math.PI * 2, k);
};
/** A way to draw in a prop's own directions: r to its right, f towards its front. */
export const turn = (x, z, a) => {
  const s = Math.sin(a),
    c = Math.cos(a);
  return (r, y, f) => [x + r * c + f * s, y, z - r * s + f * c];
};
/** A box in a prop's own directions. */
export function slab(m, P, r0, y0, f0, r1, y1, f1, mat, tint, skip = 'b') {
  const q = (a, b, c, d) => m.quad(a, b, c, d, mat, tint),
    has = (f) => !skip.includes(f);
  if (has('f')) q(P(r0, y0, f1), P(r1, y0, f1), P(r1, y1, f1), P(r0, y1, f1));
  if (has('a')) q(P(r1, y0, f0), P(r0, y0, f0), P(r0, y1, f0), P(r1, y1, f0));
  if (has('r')) q(P(r1, y0, f1), P(r1, y0, f0), P(r1, y1, f0), P(r1, y1, f1));
  if (has('l')) q(P(r0, y0, f0), P(r0, y0, f1), P(r0, y1, f1), P(r0, y1, f0));
  if (has('t')) q(P(r0, y1, f1), P(r1, y1, f1), P(r1, y1, f0), P(r0, y1, f0));
  if (has('b')) q(P(r0, y0, f0), P(r1, y0, f0), P(r1, y0, f1), P(r0, y0, f1));
}

/** The town's lamp post. The lantern glass is a separate glowing mesh. */
export const LAMP_RINGS = [
  [.17, 0],
  [.17, .12],
  [.13, .16],
  [.13, .62],
  [.15, .66],
  [.15, .72],
  [.075, .8],
  [.062, 2.9],
  [.09, 2.94],
  [.09, 3],
  [.05, 3.06],
  [.045, 3.62],
  [.13, 3.7],
  [.15, 3.76],
];
export function lamp(m, x, z, y = .14, far) {
  m.turned(
    x,
    z,
    far
      ? [
          [.13, 0],
          [.07, .8],
          [.05, 3.7],
        ]
      : LAMP_RINGS,
    'iron',
    IRON,
    far ? 4 : 10,
    y,
  );
  if (far) return;
  m.bar([x - .34, y + 3.2, z], [x + .34, y + 3.2, z], .035, 'iron', IRON);
  m.turned(
    x,
    z,
    [
      [.24, 4.22],
      [.27, 4.25],
      [.16, 4.42],
      [.05, 4.48],
      [.05, 4.56],
      [0, 4.62],
    ],
    'iron',
    IRON,
    6,
    y,
  );
  ring(6, (a) =>
    m.bar(
      [x + Math.cos(a) * .14, y + 3.74, z + Math.sin(a) * .14],
      [x + Math.cos(a) * .235, y + 4.24, z + Math.sin(a) * .235],
      .02,
      'iron',
      IRON,
    ),
  );
}
export function pole(m, x, z) {
  // a utility pole with insulators
  m.turned(
    x,
    z,
    [
      [.15, 0],
      [.12, 4],
      [.09, 8.6],
    ],
    'planks',
    '#6a5646',
    8,
    .1,
  );
  for (const y of [7.4, 8.1]) {
    m.box(x - .95, y, z - .05, x + .95, y + .1, z + .05, 'planks', '#5a4a3c', '');
    for (const u of [-.85, -.45, .45, .85])
      m.turned(
        x + u,
        z,
        [
          [.04, y + .1],
          [.05, y + .16],
          [.03, y + .2],
          [.05, y + .24],
          [0, y + .28],
        ],
        'paint',
        '#b8c4b8',
        5,
      );
  }
}
export function wire(m, a, b, sag = .7) {
  const n = 8;
  for (let k = 0; k < n; k++) {
    const at = (t) => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag,
      a[2] + (b[2] - a[2]) * t,
    ];
    m.bar(at(k / n), at((k + 1) / n), .022, 'iron', '#0e0e10');
  }
}
export function bollard(m, x, z, y = 0) {
  m.turned(
    x,
    z,
    [
      [.2, 0],
      [.2, .06],
      [.13, .1],
      [.12, .5],
      [.2, .58],
      [.22, .66],
      [.18, .74],
      [0, .78],
    ],
    'iron',
    OLD,
    10,
    y,
  );
}

/** What fishermen leave lying about. */
export const CATCH = {
  fishboxes(m, x, z, a, rng) {
    const P = turn(x, z, a);
    for (const [r, f, n] of [
      [-.42, 0, 1 + Math.floor(rng.next() * 4)],
      [.42, .05, 1 + Math.floor(rng.next() * 3)],
    ])
      for (let k = 0; k < n; k++) {
        const y = k * .2,
          t = shade(rng.pick(['#a58a66', '#8f9a94', '#b89a6a']), rng.range(.85, 1.1)),
          e = rng.range(-.03, .03);
        for (const [p, q, u, v] of [
          [-.37, -.25, .37, -.22],
          [-.37, .22, .37, .25],
          [-.37, -.22, -.34, .22],
          [.34, -.22, .37, .22],
        ])
          slab(m, P, r + p + e, y, f + q, r + u + e, y + .185, f + v, 'planks', t, '');
        slab(m, P, r - .34 + e, y + .02, f - .22, r + .34 + e, y + .04, f + .22, 'planks', t);
        if (k === n - 1)
          for (let j = 0; j < 9; j++) {
            const u = r - .28 + (j % 5) * .14 + e,
              w = f - .1 + (j > 4 ? .18 : 0);
            m.bar(
              P(u, y + .09 + (j % 2) * .03, w - .09),
              P(u + .04, y + .09 + (j % 2) * .03, w + .1),
              .06,
              'metal',
              j % 3 ? '#b8c4c8' : '#8a9aa2',
            );
          } // today's herring
      }
  },
  nets(m, x, z, a, rng) {
    const c = rng.pick(['#5a4a30', '#3c4a3a', '#6a4632']);
    for (let k = 0; k < 15; k++) {
      const r = rng.range(.2, .5),
        h = rng.range(.07, .26),
        p = x + rng.range(-.75, .75),
        q = z + rng.range(-.35, .35);
      m.turned(
        p,
        q,
        [
          [r, 0],
          [r * .8, h * .62],
          [r * .42, h * .93],
          [0, h],
        ],
        'grass',
        shade(c, rng.range(1.1, 2.1)),
        8,
      );
    }
    for (let k = 0; k < 9; k++)
      m.turned(
        x + rng.range(-.7, .7),
        z + rng.range(-.35, .35),
        [
          [0, 0],
          [.06, .03],
          [.065, .09],
          [0, .13],
        ],
        'paint',
        k % 3 ? '#b8743a' : '#d8cdb4',
        6,
        rng.range(.08, .17),
      );
  },
  coil(m, x, z, a, rng) {
    const r0 = rng.range(.24, .34);
    for (let k = 0; k < 4; k++)
      ring(11, (q, n) => {
        const b = ((n + 1) / 11) * Math.PI * 2,
          r = r0 + (k % 2) * .03,
          y = .04 + k * .07;
        m.bar(
          [x + Math.cos(q) * r, y, z + Math.sin(q) * r],
          [x + Math.cos(b) * r, y, z + Math.sin(b) * r],
          .075,
          'bark',
          shade(ROPE, .9 + (k % 2) * .15),
        );
      });
  },
  dinghy(m, x, z, a, rng) {
    // a rowing boat turned over to dry
    const P = turn(x, z, a),
      L = 3.5,
      N = 10,
      S = 8,
      c = rng.pick(['#3f6a78', '#8a4a38', '#d8cfb8', '#4a6a4c']),
      at = (i, j) => {
        const t = i / N,
          w =
            .68 *
            (t < .45
              ? .74 + .26 * Math.sin(((t / .45) * Math.PI) / 2)
              : Math.cos((((t - .45) / .55) * Math.PI) / 2) ** .7),
          q = (j / S) * Math.PI;
        return P(Math.cos(q) * w, .02 + Math.sin(q) ** .7 * (.5 - .1 * t * t), (t - .5) * L);
      };
    for (let j = 0; j < S; j++) m.tri(at(0, j + 1), at(0, j), P(0, .02, -L / 2), 'planks', c);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < S; j++)
        m.quad(at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1), 'planks', j < 2 || j > 5 ? c : shade(c, .62));
    m.bar(P(0, .54, -L / 2), P(0, .44, L / 2), .06, 'planks', DARK);
    for (const s of [-1, 1]) m.bar(P(s * .9, .05, -1.2), P(s * .95, .05, 1.3), .05, 'planks', '#b89a70');
  },
  cart(m, x, z, a, rng) {
    const P = turn(x, z, a);
    slab(m, P, -.5, .5, -.8, .5, .58, .7, 'planks', WOOD, '');
    for (const s of [-1, 1]) {
      slab(m, P, s * .5 - .02, .58, -.8, s * .5 + .02, .8, .7, 'planks', DARK, '');
      m.bar(P(s * .38, .54, .7), P(s * .36, .86, 1.5), .05, 'planks', DARK);
      m.bar(P(s * .42, .52, .5), P(s * .42, 0, .55), .06, 'planks', DARK);
      ring(12, (q, n) => {
        const b = ((n + 1) / 12) * Math.PI * 2;
        m.bar(
          P(s * .6, .42 + Math.sin(q) * .4, -.25 + Math.cos(q) * .4),
          P(s * .6, .42 + Math.sin(b) * .4, -.25 + Math.cos(b) * .4),
          .05,
          'iron',
          OLD,
        );
        if (n % 2)
          m.bar(P(s * .6, .42, -.25), P(s * .6, .42 + Math.sin(q) * .4, -.25 + Math.cos(q) * .4), .03, 'planks', WOOD);
      });
    }
    for (let k = 0; k < 3; k++)
      slab(
        m,
        P,
        -.4 + k * .28,
        .58,
        -.6 + k * .3,
        -.1 + k * .28,
        .86,
        -.2 + k * .3,
        'plaster',
        shade('#b8a27c', rng.range(.8, 1.1)),
      );
  },
};

export const PROP = {
  bench(m, x, z, a) {
    const P = turn(x, z, a);
    for (const r of [-.78, .72]) {
      slab(m, P, r, .14, -.24, r + .06, .56, -.18, 'iron', IRON);
      slab(m, P, r, .14, .2, r + .06, .56, .26, 'iron', IRON);
      slab(m, P, r, .53, -.28, r + .06, .58, .3, 'iron', IRON);
      slab(m, P, r, .58, -.28, r + .06, 1.04, -.22, 'iron', IRON);
      slab(m, P, r, .76, -.22, r + .06, .8, .26, 'iron', IRON);
    }
    for (let k = 0; k < 4; k++) slab(m, P, -.86, .58, -.2 + k * .125, .86, .61, -.1 + k * .125, 'planks', '#a5754a');
    for (let k = 0; k < 3; k++) slab(m, P, -.86, .7 + k * .12, -.22, .86, .79 + k * .12, -.19, 'planks', '#a5754a');
  },
  crates(m, x, z, a, rng) {
    const one = (r, y, f, s, h, turnBy) => {
      const P = turn(x, z, a),
        Q = (p, q, t) => {
          const c = Math.cos(turnBy),
            n = Math.sin(turnBy);
          return P(r + p * c + t * n, y + q, f - p * n + t * c);
        },
        t = shade(rng.pick([WOOD, '#9a7a56', '#7a5c42']), rng.range(.85, 1.15)),
        e = .05,
        w = s / 2;
      slab(m, Q, -w, 0, -w, w, h, w, 'planks', shade(t, .8));
      for (const p of [-w - .012, w - e])
        for (const q of [-w - .012, w - e]) slab(m, Q, p, 0, q, p + e + .012, h + .01, q + e + .012, 'planks', t);
      for (const q of [0, h - e]) {
        slab(m, Q, -w, q, w, w, q + e, w + .014, 'planks', t, 'lra');
        slab(m, Q, -w, q, -w - .014, w, q + e, -w, 'planks', t, 'lrf');
        slab(m, Q, w, q, -w, w + .014, q + e, w, 'planks', t, 'fal');
        slab(m, Q, -w - .014, q, -w, -w, q + e, w, 'planks', t, 'far');
      }
    };
    one(-.32, .14, 0, .62, .58, rng.range(-.1, .1));
    one(.42, .14, .04, .55, .5, rng.range(-.2, .2));
    if (rng.chance(.65)) one(-.28, .73, .02, .5, .42, rng.range(-.4, .4));
  },
  barrel(m, x, z, a, rng) {
    const P = turn(x, z, a);
    for (const [r, f] of rng.chance(.5)
      ? [
          [-.33, 0],
          [.32, .05],
        ]
      : [[0, 0]]) {
      const c = P(r, 0, f),
        t = shade(rng.pick(['#8a6448', '#7a553c', '#96704e']), rng.range(.9, 1.1));
      m.turned(
        c[0],
        c[2],
        [
          [.235, 0],
          [.275, .18],
          [.295, .4],
          [.275, .62],
          [.235, .8],
          [.215, .8],
          [.205, .765],
          [0, .765],
        ],
        'planks',
        t,
        12,
        .14,
      );
      for (const [y, q] of [
        [.08, .258],
        [.24, .288],
        [.54, .288],
        [.7, .262],
      ])
        m.turned(
          c[0],
          c[2],
          [
            [q, y],
            [q + .006, y + .05],
          ],
          'iron',
          OLD,
          12,
          .14,
        );
    }
  },
  planter(m, x, z, a, rng) {
    const P = turn(x, z, a);
    slab(m, P, -.6, .14, -.25, .6, .56, .25, 'stone', '#cfc6b4');
    slab(m, P, -.64, .5, -.29, .64, .58, .29, 'stone', '#ddd4c2');
    slab(m, P, -.55, .58, -.2, .55, .6, .2, 'grass', '#4a3a2c');
    const bloom = 1 + Math.floor(rng.next() * 4);
    for (let k = 0; k < 30; k++)
      m.sprig(
        P(rng.range(-.48, .48), (k % 3 ? .66 : .78) + rng.range(0, .16), rng.range(-.15, .15)),
        k % 3 ? rng.range(.14, .22) : rng.range(.07, .11),
        k % 3 ? 0 : bloom,
      );
  },
  board(m, x, z, a, rng) {
    const P = turn(x, z, a),
      up = (f, s) => {
        const at = (r, y, d) => P(r, .14 + y, f * (1 - y / 1.05) + d);
        slab(m, at, -.34, 0, -.02, .34, 1.02, .02, 'planks', DARK);
        slab(m, at, -.28, .1, s * .022 - .004, .28, .94, s * .022 + .004, 'paint', '#1c2220');
        for (let k = 0; k < 4; k++)
          slab(
            m,
            at,
            -.2 + rng.range(0, .08),
            .78 - k * .15,
            s * .03 - .002,
            rng.range(.02, .22),
            .81 - k * .15,
            s * .03 + .002,
            'paint',
            '#c9c4b4',
          );
      };
    up(.24, 1);
    up(-.24, -1);
  },
  bin(m, x, z) {
    m.turned(
      x,
      z,
      [
        [.2, 0],
        [.25, .7],
        [.27, .72],
        [.27, .78],
        [.1, .86],
        [.04, .86],
        [.04, .92],
        [0, .93],
      ],
      'metal',
      '#7f868a',
      12,
      .14,
    );
  },
  postbox(m, x, z) {
    m.turned(
      x,
      z,
      [
        [.26, 0],
        [.26, .12],
        [.22, .16],
        [.22, 1.2],
        [.28, 1.24],
        [.28, 1.32],
        [.16, 1.42],
        [0, 1.46],
      ],
      'paint',
      '#8c1f1a',
      14,
      .14,
    );
    m.box(x - .12, 1.16, z - .235, x + .12, 1.2, z + .235, 'iron', '#080808', 'tew');
  },
  hydrant(m, x, z) {
    m.turned(
      x,
      z,
      [
        [.15, 0],
        [.15, .05],
        [.1, .08],
        [.1, .42],
        [.14, .46],
        [.14, .5],
        [.09, .6],
        [.03, .64],
        [.03, .69],
        [0, .7],
      ],
      'paint',
      '#a8321f',
      10,
      .14,
    );
    for (const s of [-1, 1]) m.bar([x, .5, z], [x + s * .17, .5, z], .09, 'paint', '#a8321f');
  },
  sacks(m, x, z, a, rng) {
    const P = turn(x, z, a);
    for (const [r, y, f] of [
      [-.3, .14, 0],
      [.3, .14, .05],
      [0, .46, .02],
    ]) {
      const t = shade('#b59c74', rng.range(.85, 1.1)),
        Q = (p, q, d) => {
          const s = 1 - .22 * Math.abs(p / .34) ** 2 - .12 * Math.abs(d / .22);
          return P(r + p, y + q * s, f + d * (1 - .2 * Math.abs(q / .3 - .5)));
        };
      slab(m, Q, -.34, 0, -.2, 0, .3, .2, 'plaster', t, 'br');
      slab(m, Q, 0, 0, -.2, .34, .3, .2, 'plaster', t, 'bl');
    }
  },
  pots(m, x, z, a, rng) {
    // crab pots and a coil of rope
    const P = turn(x, z, a),
      n = rng.chance(.6) ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const r = k === 2 ? 0 : (k - .5) * .8,
        y = k === 2 ? .6 : .14;
      slab(m, P, r - .36, y, -.25, r + .36, y + .05, .25, 'planks', DARK);
      for (const f of [-.25, -.08, .08, .23])
        slab(m, P, r - .36, y + .05, f, r + .36, y + .42, f + .015, 'metal', '#4f5a4c', 'lr');
      for (const q of [-.36, -.12, .12, .34]) slab(m, P, r + q, y, -.26, r + q + .025, y + .45, .26, 'planks', WOOD, '');
      slab(m, P, r - .36, y + .42, -.26, r + .36, y + .45, .26, 'planks', WOOD, '');
    }
    const c = P(1.1, 0, .05);
    for (let k = 0; k < 4; k++)
      m.turned(
        c[0],
        c[2],
        [
          [.18, k * .06],
          [.3, k * .06 + .01],
          [.31, k * .06 + .05],
          [.18, k * .06 + .06],
        ],
        'planks',
        ROPE,
        12,
        .14,
      );
  },
  ladder(m, x, z, a) {
    const P = turn(x, z, a),
      at = (r, y) => P(r, .14 + y, .5 - y * .16);
    for (const r of [-.22, .22]) m.bar(at(r, 0), at(r, 3.2), .055, 'planks', WOOD);
    for (let k = 1; k < 10; k++) m.bar(at(-.22, k * .32), at(.22, k * .32), .035, 'planks', WOOD);
  },
  bike(m, x, z, a) {
    const P = turn(x, z, a),
      wheel = (r) => {
        const n = 14,
          at = (k, q) =>
            P(r + Math.cos((k / n) * 6.283) * q, .48 + Math.sin((k / n) * 6.283) * q, .12 + .06 * Math.sin((k / n) * 6.283));
        for (let k = 0; k < n; k++) m.bar(at(k, .33), at(k + 1, .33), .035, 'iron', '#0c0c0d');
        for (let k = 0; k < 7; k++) m.bar(at(k, .32), at(k + 7, .32), .008, 'iron', '#a0a4a8');
      };
    wheel(-.52);
    wheel(.52);
    const q = (r, y) => P(r, y, .12 + (y - .48) * .14),
      c = '#274a3c';
    for (const [a1, b1] of [
      [q(-.52, .48), q(-.2, .95)],
      [q(-.2, .95), q(.36, .92)],
      [q(-.1, .45), q(.34, .9)],
      [q(-.1, .45), q(-.22, 1.02)],
      [q(-.52, .48), q(-.1, .45)],
      [q(.52, .48), q(.36, 1.08)],
    ])
      m.bar(a1, b1, .035, 'paint', c);
    m.bar(q(-.36, 1.04), q(-.12, 1.06), .1, 'planks', '#4a2c1c');
    m.bar(q(.22, 1.12), q(.42, 1.1), .03, 'iron', '#9a9ea2');
  },
};

/** A market stall: trestle, sloping trays of goods and a striped canopy. */
const GOODS = [
  ['#a83a26', '#c25a2a'],
  ['#c99a34', '#b4762c'],
  ['#5f7f38', '#86994a'],
  ['#7a8a92', '#a8b2b4'],
  ['#8a4a6a', '#5a3a5a'],
  ['#c9b48a', '#a88450'],
];
export function stall(m, x, z, w, d, cloth, rng, n, far) {
  const y = .14,
    x1 = x + w,
    z1 = z + d;
  if (!far)
    for (const px of [x, x1 - .09])
      for (const pz of [z, z1 - .09]) m.box(px, y, pz, px + .09, 2.75, pz + .09, 'planks', DARK);
  m.box(x + .1, y + .1, z + .2, x1 - .1, .95, z1 - .25, 'planks', '#a5825c');
  m.box(x - .02, .95, z + .12, x1 + .02, 1.02, z1 - .15, 'planks', WOOD, '');
  const k1 = Math.round(w / .95),
    wide = w / k1;
  for (let k = 0; k < k1; k++)
    for (const row of far ? [0] : [0, 1]) {
      const a = x + wide * k + .05,
        b = a + wide - .1,
        f0 = z + .2 + row * .72,
        g = GOODS[(k * 2 + row + n) % GOODS.length];
      m.box(a, 1.02, f0, b, 1.16, f0 + .66, 'planks', '#9a7a56');
      if (far) {
        m.box(a, 1.16, f0, b, 1.24, f0 + 1.3, 'grass', g[0]);
        continue;
      }
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++) {
          const px = a + .08 + (i * (b - a - .16)) / 4,
            pz = f0 + .09 + j * .16,
            r = .062 + rng.range(0, .016);
          m.turned(
            px,
            pz,
            [
              [.6 * r, 0],
              [r, .5 * r],
              [.8 * r, 1.4 * r],
              [0, 1.75 * r],
            ],
            'paint',
            shade(blend(g[0], g[1], rng.next()), rng.range(.8, 1.15)),
            5,
            1.13 + rng.range(0, .05),
          );
        }
    }
  const mid = (z + z1) / 2,
    top = 3.15,
    low = 2.5,
    s = far ? 2 : Math.round(w / .45),
    o = .45;
  for (let k = 0; k < s; k++) {
    const a = x - .25 + ((w + .5) * k) / s,
      b = x - .25 + ((w + .5) * (k + 1)) / s,
      c = k % 2 ? [.8, .75, .62] : cloth,
      q = (p0, p1, p2, p3, t) => m.quad(p0, p1, p2, p3, 'plaster', t);
    q([a, low, z1 + o], [b, low, z1 + o], [b, top, mid], [a, top, mid], c);
    q([b, low, z - o], [a, low, z - o], [a, top, mid], [b, top, mid], c);
    q([b, low - .02, z1 + o], [a, low - .02, z1 + o], [a, top - .02, mid], [b, top - .02, mid], shade(c, .5));
    q([a, low - .02, z - o], [b, low - .02, z - o], [b, top - .02, mid], [a, top - .02, mid], shade(c, .5));
    q([a, low - .24, z1 + o], [b, low - .24, z1 + o], [b, low, z1 + o], [a, low, z1 + o], shade(c, .92));
    q([b, low - .24, z - o], [a, low - .24, z - o], [a, low, z - o], [b, low, z - o], shade(c, .92));
    q(
      [b, low - .24, z1 + o - .01],
      [a, low - .24, z1 + o - .01],
      [a, low, z1 + o - .01],
      [b, low, z1 + o - .01],
      shade(c, .5),
    );
  }
}

/** A boat's hull with rounded sides, a raked bow, planks, rails and a deck. Stern at z, bow at z + l. */
export function hull(m, x, z, l, w, h, paint, deck, rail = '#e0d8c4', mat = 'planks') {
  const N = 14,
    S = 5,
    at = (i, j) => {
      // i along, j from keel to rail
      const t = i / N,
        full =
          t < .42 ? .78 + .22 * Math.sin(((t / .42) * Math.PI) / 2) : Math.cos((((t - .42) / .58) * Math.PI) / 2) ** .72,
        top = h + w * (.12 * (1 - t) ** 3 + .42 * t ** 3),
        v = j / S,
        y = -1.5 + (top + 1.5) * v,
        girth = Math.sin((Math.min(1, .28 + v * .8) * Math.PI) / 2);
      return { half: i === N ? 0 : w * full * girth, y, z: z + l * t + (1 - v) * -l * .07 * t ** 3 };
    };
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < S; j++) {
      const a = at(i, j),
        b = at(i + 1, j),
        c = at(i + 1, j + 1),
        d = at(i, j + 1),
        t = c.y < .15 ? '#5a2620' : j === S - 1 ? shade(paint, 1.08) : paint;
      m.quad([x + b.half, b.y, b.z], [x + a.half, a.y, a.z], [x + d.half, d.y, d.z], [x + c.half, c.y, c.z], mat, t);
      m.quad([x - a.half, a.y, a.z], [x - b.half, b.y, b.z], [x - c.half, c.y, c.z], [x - d.half, d.y, d.z], mat, t);
    }
    const a = at(i, S),
      b = at(i + 1, S),
      e = .09;
    for (const s of [1, -1]) {
      const p = [x + s * a.half, a.y, a.z],
        q = [x + s * b.half, b.y, b.z];
      m.bar(p, q, e * 1.6, 'paint', rail);
    }
    m.quad(
      [x - a.half, a.y - .26, a.z],
      [x + a.half, a.y - .26, a.z],
      [x + b.half, b.y - .26, b.z],
      [x - b.half, b.y - .26, b.z],
      'planks',
      deck,
    );
    m.quad(
      [x + a.half * .985, a.y - .26, a.z],
      [x + b.half * .985, b.y - .26, b.z],
      [x + b.half * .985, b.y, b.z],
      [x + a.half * .985, a.y, a.z],
      'planks',
      shade(deck, .8),
    );
    m.quad(
      [x - b.half * .985, b.y - .26, b.z],
      [x - a.half * .985, a.y - .26, a.z],
      [x - a.half * .985, a.y, a.z],
      [x - b.half * .985, b.y, b.z],
      'planks',
      shade(deck, .8),
    );
  }
  for (let j = 0; j < S; j++) {
    const a = at(0, j),
      d = at(0, j + 1);
    m.quad(
      [x + a.half, a.y, a.z],
      [x - a.half, a.y, a.z],
      [x - d.half, d.y, d.z],
      [x + d.half, d.y, d.z],
      mat,
      d.y < .15 ? '#5a2620' : shade(paint, .92),
    );
  }
  m.bar([x - at(0, S).half, at(0, S).y, z], [x + at(0, S).half, at(0, S).y, z], .14, 'paint', rail);
  return at;
}

/** A small working boat: wheelhouse or mast, nets, floats and a line to the quay. */
export function fishingBoat(m, g, x, z, paint, rng, glassSide) {
  const w = 1.75,
    l = 8.2,
    at = hull(m, x, z, l, w, .85, paint, '#9a7a56'),
    d = .62;
  if (rng.chance(.6)) {
    const z0 = z + l * .2,
      z1 = z + l * .42,
      t = d + 1.95;
    m.box(x - .85, d, z0, x + .85, d + .95, z1, 'planks', '#d8d0bc');
    for (const [a, b] of [
      [x - .85, z0],
      [x + .77, z0],
      [x - .85, z1 - .08],
      [x + .77, z1 - .08],
    ])
      m.box(a, d + .95, b, a + .08, t, b + .08, 'planks', '#d8d0bc');
    m.box(x - 1, t, z0 - .15, x + 1, t + .09, z1 + .22, 'paint', shade(paint, .9), '');
    m.bar([x, t, z0 + .3], [x, t + 1.7, z0 + .3], .06, 'planks', WOOD);
    glassSide?.(x - .8, d + .95, z0 + .04, x + .8, t, z1 - .04);
  } else {
    m.turned(
      x,
      z + l * .62,
      [
        [.085, d],
        [.07, 4],
        [.045, 7.4],
      ],
      'planks',
      '#a5835a',
      7,
    );
    m.bar([x, 1.7, z + l * .62], [x, 1.9, z + l * .08], .09, 'planks', '#a5835a');
    m.bar([x, 1.9, z + l * .62], [x, 2.06, z + l * .1], .22, 'plaster', '#b9a684');
    for (const s of [-1, 1]) m.bar([x, 7.2, z + l * .62], [x + s * w * .8, 1, z + l * .5], .02, 'iron', '#191919');
    m.bar([x, 7.2, z + l * .62], [x, 1.5, z + l * .98], .02, 'iron', '#191919');
  }
  for (let k = 0; k < 4; k++)
    m.turned(
      x + rng.range(-.9, .9),
      z + l * rng.range(.46, .58),
      [
        [0, 0],
        [.14, .08],
        [.15, .18],
        [0, .3],
      ],
      'paint',
      rng.pick(['#c9662a', '#d8cbb0']),
      7,
      d,
    );
  m.box(x - .7, d, z + l * .05, x + .4, d + .32, z + l * .14, 'plaster', '#4f6a5c');
  const b = at(13, 5);
  wire(m, [x, b.y, b.z - .4], [x + 1.6, .4, z - 2.4], .5);
}

/** The night ferry, and the one that burned. */
export function steamer(m, g, x, z, burnt, pane) {
  const l = 27,
    w = 4.6,
    deck = 1.6,
    iron = burnt ? '#2a2320' : '#23445a',
    white = '#e0d8c6';
  hull(m, x, z, l, w, deck + .28, iron, burnt ? '#1a1513' : '#94714e', burnt ? '#332a26' : white, 'paint');
  if (burnt) {
    // ribs, half a wall, a bent funnel and charred timber
    for (let n = 0; n < 10; n++)
      for (const s of [-1, 1])
        m.bar(
          [x + s * w * .66, deck, z + l * (.15 + n * .055)],
          [x + s * w * (.62 - (n % 3) * .05), deck + 1.1 + ((n * 7 + s + 1) % 5) * .5, z + l * (.15 + n * .055) + .2],
          .16,
          'metal',
          '#3a2a22',
        );
    m.box(x - w * .62, deck, z + l * .13, x + w * .3, deck + 2.2, z + l * .14, 'metal', '#2f2320', '');
    m.box(x - w * .62, deck, z + l * .13, x - w * .6, deck + 1.5, z + l * .36, 'metal', '#2a201d', '');
    m.turned(
      x + .3,
      z + l * .37,
      [
        [.85, deck],
        [.8, deck + 2.3],
        [.95, deck + 2.5],
      ],
      'metal',
      '#2b201c',
      12,
    );
    m.bar([x + .5, deck + 2.4, z + l * .37], [x + 2.6, deck + 3.9, z + l * .4], 1.15, 'metal', '#241b18');
    for (let k = 0; k < 14; k++) {
      const a = ((k * 37) % 10) / 10 - .5,
        b = .2 + ((k * 13) % 10) / 22;
      m.bar(
        [x + a * w, deck + .1, z + l * b],
        [x + a * w + (((k * 7) % 5) - 2) * .5, deck + .3 + (k % 4) * .3, z + l * b + 1.4],
        .15,
        'planks',
        '#1a1411',
      );
    }
    return;
  }
  const z0 = z + l * .14,
    z1 = z + l * .6,
    t = deck + 2.6;
  m.box(x - w * .68, deck, z0, x + w * .68, t, z1, 'paint', white);
  m.box(x - w * .8, t, z0 - .5, x + w * .8, t + .1, z1 + .7, 'planks', '#a88a64', '');
  for (const s of [-1, 1])
    for (let n = 0; n < 6; n++) {
      const a = z0 + 1 + n * 1.95;
      pane(x + s * (w * .68 + .02), deck + 1.1, a, 1.1, .95, s);
      m.box(x + s * w * .68 - .03, deck + 1, a - .06, x + s * w * .68 + .03, deck + 1.1, a + 1.16, 'paint', '#8a6a44', '');
    }
  const b0 = z + l * .44,
    b1 = z + l * .57;
  m.box(x - w * .5, t + .1, b0, x + w * .5, t + 2.4, b1, 'paint', white);
  m.box(x - w * .58, t + 2.4, b0 - .2, x + w * .58, t + 2.52, b1 + .4, 'paint', '#7a2c22', '');
  for (let k = 0; k < 4; k++) pane(x - w * .44 + k * 1.02, t + 1.2, b1 + .02, .86, .9, 0);
  m.turned(
    x,
    z + l * .29,
    [
      [.95, t],
      [.95, t + .3],
      [.82, t + .34],
      [.78, t + 3.1],
      [.8, t + 3.1],
      [.8, t + 3.9],
      [.86, t + 3.92],
      [.86, t + 4],
      [.7, t + 4],
    ],
    'metal',
    '#a8392a',
    18,
  );
  m.turned(
    x,
    z + l * .29,
    [
      [.81, t + 3.15],
      [.82, t + 3.9],
    ],
    'metal',
    '#15171a',
    18,
  );
  for (const s of [-1, 1]) {
    for (let n = 0; n <= 17; n++)
      m.bar(
        [x + s * w * .78, t + .1, z0 - .3 + n * .8],
        [x + s * w * .78, t + 1.05, z0 - .3 + n * .8],
        .04,
        'paint',
        white,
      );
    for (const y of [.55, 1.05])
      m.bar([x + s * w * .78, t + y, z0 - .3], [x + s * w * .78, t + y, z1 + .5], .045, 'paint', white);
    m.bar([x + s * w * .72, t + 1.3, z + l * .2], [x + s * w * .72, t + 1.3, z + l * .34], .7, 'planks', '#d8d0bc');
    m.bar([x + s * w * .72, t + 1.6, z + l * .2], [x + s * w * .72, t + 1.6, z + l * .34], .5, 'plaster', '#8a7f6a');
    for (const q of [.21, .33])
      m.bar([x + s * w * .5, t + .1, z + l * q], [x + s * w * .74, t + 2.5, z + l * q], .09, 'paint', white);
    for (const n of [.18, .5])
      m.turned(
        x + s * w * .7,
        z + l * n,
        [
          [.1, 0],
          [.28, .02],
          [.28, .1],
          [.1, .12],
        ],
        'paint',
        '#c9532c',
        12,
        t + .2,
      );
  }
  m.turned(
    x,
    z + l * .78,
    [
      [.12, deck],
      [.08, deck + 7.4],
    ],
    'planks',
    '#a5835a',
    8,
  );
  for (const s of [-1, 1]) m.bar([x, deck + 7.2, z + l * .78], [x + s * 2.4, deck + .4, z + l * .72], .03, 'iron', '#161616');
  m.bar([x, deck + 7.2, z + l * .78], [x, t + 3.9, z + l * .29], .03, 'iron', '#161616');
}

/** A quayside crane on rails. */
export function crane(m, x, z) {
  const c = '#8a7a3a',
    k = 1.7;
  for (const a of [-k, k])
    for (const b of [-k, k]) {
      m.bar([x + a, .1, z + b], [x + a * .55, 5.4, z + b * .55], .26, 'paint', c);
      m.box(x + a - .3, 0, z + b - .22, x + a + .3, .45, z + b + .22, 'iron', OLD);
    }
  for (const [p, q] of [
    [
      [-k, -k],
      [k, -k],
    ],
    [
      [k, -k],
      [k, k],
    ],
    [
      [k, k],
      [-k, k],
    ],
    [
      [-k, k],
      [-k, -k],
    ],
  ]) {
    m.bar([x + p[0], .5, z + p[1]], [x + q[0] * .62, 4.6, z + q[1] * .62], .1, 'paint', c);
    m.bar([x + p[0] * .8, 2.6, z + p[1] * .8], [x + q[0] * .8, 2.6, z + q[1] * .8], .14, 'paint', c);
  }
  m.box(x - 1.5, 5.4, z - 1.9, x + 1.5, 5.6, z + 1.6, 'metal', OLD, '');
  m.box(x - 1.2, 5.6, z - 1.7, x + 1.2, 7.9, z + .7, 'paint', c);
  m.box(x - 1.35, 7.9, z - 1.85, x + 1.35, 8.05, z + .9, 'metal', '#5a5a52', '');
  m.box(x - 1, 6.5, z + .7, x + 1, 7.5, z + .72, 'iron', '#10161a');
  for (const a of [-.55, .55]) {
    m.bar([x + a, 5.8, z + .8], [x + a * .3, 14.5, z + 11], .2, 'paint', c);
    m.bar([x + a, 8, z - .6], [x + a * .3, 14.5, z + 11], .05, 'iron', '#161616');
  }
  for (let n = 1; n < 9; n++) {
    const t = n / 9,
      u = (n - 1) / 9,
      P = (a, q) => [x + a * .55 * (1 - .7 * q), 5.8 + 8.7 * q, z + .8 + 10.2 * q];
    m.bar(P(-1, u), P(1, t), .07, 'paint', c);
    m.bar(P(1, t), P(-1, t), .07, 'paint', c);
  }
  m.bar([x, 14.4, z + 11], [x, 4.6, z + 11], .04, 'iron', '#161616');
  m.box(x - .16, 4, z + 10.86, x + .16, 4.6, z + 11.14, 'iron', OLD, '');
}
