// The insides of the houses in core/homes.js: two storeys of rooms, the stairs, and the furniture where the rules have it. A
// house's rooms are built as you come near and let go again when you have left, so at most two or three are in memory at once.
// Also their street doors, the boards on the ones to let, one warm lamp for the storey you are on, and the television.
import { guestIn } from '../core/calls.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DEEP, HEAD, HIGH, IN, LIST, LOW, STEPS, T, WINDOW, windows } from '../core/homes.js';
import { residentOf, yours } from '../core/living.js';
import { blend, Mesh, shade } from './mesh.js';
import { dim, opensAt, pace, pushed } from './rooms.js';
import { lightRoom } from './materials.js';

const UNDER = HIGH - .22,
  TOP = HIGH + HEAD,
  DOOR_TOP = 2.66,
  HALF = .55;
/** Colours, a set for each house: floor, walls down and up, the paintwork, the sofa, the quilt, the kitchen, the rug. */
const LOOKS = [
  {
    floor: '#a87c54',
    down: '#e9dcc0',
    up: '#dfe4da',
    trim: '#f4efe4',
    sofa: '#4f6b5c',
    quilt: '#7a3a34',
    kitchen: '#e8e2d0',
    rug: '#8a4a3a',
    wood: '#6a4630',
  },
  {
    floor: '#8a6242',
    down: '#d9e2de',
    up: '#ecdccb',
    trim: '#f6f2ea',
    sofa: '#a5532f',
    quilt: '#3f5f7a',
    kitchen: '#b9cdbd',
    rug: '#c29a52',
    wood: '#54382a',
  },
  {
    floor: '#c09a6c',
    down: '#efe6d6',
    up: '#d8dfe8',
    trim: '#ffffff',
    sofa: '#33475f',
    quilt: '#d8c9a4',
    kitchen: '#f0ede4',
    rug: '#5c7a86',
    wood: '#8a6644',
  },
  {
    floor: '#94694a',
    down: '#e3d2a8',
    up: '#efe2cf',
    trim: '#efe6d2',
    sofa: '#7a5a3c',
    quilt: '#5f7a4a',
    kitchen: '#d9b36a',
    rug: '#7a2f2a',
    wood: '#5e3d28',
  },
  {
    floor: '#b58a60',
    down: '#cfdccc',
    up: '#eadfd6',
    trim: '#f7f4ec',
    sofa: '#8c3b3b',
    quilt: '#e0d2bd',
    kitchen: '#8fb0a8',
    rug: '#d6c08a',
    wood: '#7a5236',
  },
  {
    floor: '#7d583c',
    down: '#ead5cb',
    up: '#dbe2cf',
    trim: '#f2ece0',
    sofa: '#5a4a6e',
    quilt: '#a86a7a',
    kitchen: '#e6d6c0',
    rug: '#4a5a78',
    wood: '#4a3226',
  },
  {
    floor: '#a37a56',
    down: '#dde0ea',
    up: '#f0e6cc',
    trim: '#ffffff',
    sofa: '#c08a3e',
    quilt: '#4a6a72',
    kitchen: '#c9d6e2',
    rug: '#6a7a4a',
    wood: '#6e4c34',
  },
  {
    floor: '#9a7250',
    down: '#f0e3cf',
    up: '#d3dfe0',
    trim: '#f4efe4',
    sofa: '#6a7a52',
    quilt: '#b8743c',
    kitchen: '#d2c2a8',
    rug: '#8a5a6a',
    wood: '#5a3e2c',
  },
];

/** Draws in a house's own terms: u across, y up, v in from the front wall. Faces are given with the side they are seen from. */
export class Plan {
  constructor(m, h) {
    this.m = m;
    this.h = h;
  }
  at(u, y, v) {
    const p = this.h.P(u, v);
    return [p.x, y, p.z];
  }
  /** A flat face through four points in order, seen from the side `eye` is on. */
  face(q, eye, mat, tint) {
    const [a, b, , d] = q,
      ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      wx = d[0] - a[0],
      wy = d[1] - a[1],
      wz = d[2] - a[2],
      n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    const see = n[0] * (eye[0] - a[0]) + n[1] * (eye[1] - a[1]) + n[2] * (eye[2] - a[2]) > 0;
    if (see) this.m.quad(...q, mat, tint);
    else this.m.quad(q[1], q[0], q[3], q[2], mat, tint);
  }
  box(u0, y0, v0, u1, y1, v1, mat, tint, skip) {
    const r = this.h.R(u0, v0, u1, v1);
    this.m.box(r.x0, y0, r.z0, r.x1, y1, r.z1, mat, tint, skip);
  }
  floor(u0, v0, u1, v1, y, mat, tint) {
    if (u1 > u0 + .01 && v1 > v0 + .01)
      this.face(
        [this.at(u0, y, v0), this.at(u1, y, v0), this.at(u1, y, v1), this.at(u0, y, v1)],
        this.at((u0 + u1) / 2, y + 1, (v0 + v1) / 2),
        mat,
        tint,
      );
  }
  ceil(u0, v0, u1, v1, y) {
    if (u1 > u0 + .01 && v1 > v0 + .01)
      this.face(
        [this.at(u0, y, v0), this.at(u1, y, v0), this.at(u1, y, v1), this.at(u0, y, v1)],
        this.at((u0 + u1) / 2, y - 1, (v0 + v1) / 2),
        'paint',
        '#f6f1e8',
      );
  }
}

/** One outer wall from inside, with its windows: `P(s, y, o)` gives a point s along it, o in from it. */
export function outer(p, len, P, y0, y1, holes, tint, trim, cloth) {
  const eye = P(len / 2, (y0 + y1) / 2, 2),
    strip = (a, b, lo, hi) => {
      if (b > a + .001 && hi > lo + .001) p.face([P(a, lo, 0), P(b, lo, 0), P(b, hi, 0), P(a, hi, 0)], eye, 'paint', tint);
    };
  let s = 0;
  for (const [a, b, lo, hi] of [...holes].sort((e, f) => e[0] - f[0])) {
    strip(s, a, y0, y1);
    strip(a, b, y0, lo);
    strip(a, b, hi, y1);
    s = b;
    const bar = (a0, b0, a1, b1, o = .035) => {
      const q = [P(a0, b0, o), P(a1, b0, o), P(a1, b1, o), P(a0, b1, o)];
      p.face(q, eye, 'paint', trim);
    }; /* a painted frame round it */
    bar(a - .09, lo, a, hi + .09);
    bar(b, lo, b + .09, hi + .09);
    bar(a - .09, hi, b + .09, hi + .1);
    if (lo > y0 + .3) bar(a - .13, lo - .07, b + .13, lo, .07);
    const slab = (a0, b0, a1, b1, o0, o1) => {
        const p0 = P(a0, b0, o0),
          p1 = P(a1, b1, o1);
        p.m.box(
          Math.min(p0[0], p1[0]),
          b0,
          Math.min(p0[2], p1[2]),
          Math.max(p0[0], p1[0]),
          b1,
          Math.max(p0[2], p1[2]),
          'paint',
          trim,
          '',
        );
      },
      door = lo < y0; /* the lining of the opening, the sashes, and curtains drawn back */
    slab(a - .02, lo, a + .004, hi, -.3, .01);
    slab(b - .004, lo, b + .02, hi, -.3, .01);
    slab(a, hi - .004, b, hi + .02, -.3, .01);
    if (door) continue;
    slab(a - .13, lo - .02, b + .13, lo, -.3, .1);
    const mid = (lo + hi) / 2,
      c = (a + b) / 2;
    for (const [q, w, e, r] of [
      [a, lo, a + .06, hi],
      [b - .06, lo, b, hi],
      [a, lo, b, lo + .07],
      [a, hi - .06, b, hi],
      [a, mid - .03, b, mid + .03],
      [c - .015, lo, c + .015, mid],
    ])
      slab(q, w, e, r, -.14, -.1);
    if (cloth) {
      p.m.bar(P(a - .22, hi + .16, .09), P(b + .22, hi + .16, .09), .03, 'iron', '#c9a050');
      for (const [q, e] of [
        [a - .2, a + .06],
        [b - .06, b + .2],
      ])
        for (let n = 0; n < 5; n++) {
          const u0 = q + ((e - q) * n) / 5,
            u1 = q + ((e - q) * (n + 1)) / 5,
            o = .07 + (n % 2) * .04,
            w = .07 + ((n + 1) % 2) * .04;
          p.face(
            [P(u0, y0 + .08, o), P(u1, y0 + .08, w), P(u1, hi + .15, w), P(u0, hi + .15, o)],
            eye,
            'plaster',
            shade(cloth, n % 2 ? 1 : .82),
          );
        }
    }
  }
  strip(s, len, y0, y1);
  p.face([P(0, y0, .02), P(len, y0, .02), P(len, y0 + .13, .02), P(0, y0 + .13, .02)], eye, 'paint', trim);
}

/** The walls between rooms, `[way, where, from, to, doorways]`, with a frame round every doorway and a skirting board. */
export function dividers(p, list, y0, y1, tint, trim) {
  for (const [way, c, a, e, gaps] of list) {
    const put = (s0, s1, lo, hi, t, mat, col) =>
      way === 'h' ? p.box(s0, lo, c - t, s1, hi, c + t, mat, col, '') : p.box(c - t, lo, s0, c + t, hi, s1, mat, col, '');
    let q = a;
    for (const [g0, g1] of [...gaps, [e, e]]) {
      if (g0 > q + .01) {
        put(q, g0, y0, y1, .05, 'paint', tint);
        put(q, g0, y0, y0 + .13, .068, 'paint', trim);
      }
      if (g1 > g0) {
        put(g0, g1, y0 + 2.08, y1, .05, 'paint', tint);
        put(g0 - .08, g0 + .015, y0, y0 + 2.16, .075, 'paint', trim);
        put(g1 - .015, g1 + .08, y0, y0 + 2.16, .075, 'paint', trim);
        put(g0, g1, y0 + 2.065, y0 + 2.16, .075, 'paint', trim);
      }
      q = g1;
    }
  }
}
/** A picture on a wall that runs across (`way` 0) or in (1). */
export function picture(p, L, u, v, y, way, w, k) {
  const h = w * .75;
  if (way) p.box(u - .012, y, v - w / 2, u + .012, y + h, v + w / 2, 'planks', L.wood, '');
  else p.box(u - w / 2, y, v - .012, u + w / 2, y + h, v + .012, 'planks', L.wood, '');
  const W = w - .1,
    H = h - .1;
  for (const o of [-1, 1]) {
    let n = 0;
    const at = (s, t, e) => {
        const a = (s - .5) * W * o,
          b = y + .05 + t * H,
          c = (.0135 + e * .0007) * o;
        return way ? p.at(u + c, b, v + a) : p.at(u + a, b, v + c);
      },
      eye = way ? p.at(u + o, y + h / 2, v) : p.at(u, y + h / 2, v + o);
    paint(
      k % 4,
      (pts, tint) => {
        const e = ++n;
        p.face(
          pts.map(([s, t]) => at(s, t, e)),
          eye,
          'paint',
          tint,
        );
      },
      W / H,
    );
  } /* both sides: only one of them is out of the wall */
}
/** What is painted there: the bay with a sail, hills at sunset, a lane with trees, a jug of flowers. `put` takes four points, 0 to 1 across and up. */
function paint(k, put, wide) {
  const band = (a, b, c0, c1, n = 6) => {
      for (let i = 0; i < n; i++)
        put(
          [
            [0, a + ((b - a) * i) / n],
            [1, a + ((b - a) * i) / n],
            [1, a + ((b - a) * (i + 1)) / n],
            [0, a + ((b - a) * (i + 1)) / n],
          ],
          blend(c0, c1, i / (n - 1)),
        );
    },
    disc = (x, y, r, tint, n = 10, sx = 1) => {
      for (let i = 0; i < n; i += 2) {
        const q = (j) => [x + Math.cos((j / n) * Math.PI * 2) * r * sx, y + Math.sin((j / n) * Math.PI * 2) * r * wide];
        put([[x, y], q(i), q(i + 1), q(i + 2)], tint);
      }
    },
    ridge = (pts, tint) => {
      for (let i = 0; i + 1 < pts.length; i++) put([[pts[i][0], 0], [pts[i + 1][0], 0], pts[i + 1], pts[i]], tint);
    };
  if (k === 0) {
    band(.42, 1, '#d9e2df', '#7fa6bd');
    disc(.24, .83, .1, '#eef0ea', 10, 1.6);
    disc(.36, .8, .07, '#f4f4ee', 10, 1.6);
    band(0, .42, '#2f5f78', '#6f9fae');
    ridge(
      [
        [.6, .42],
        [.7, .5],
        [.82, .47],
        [.92, .56],
        [1, .53],
      ],
      '#6c8088',
    );
    band(0, .42, '#2f5f78', '#6f9fae');
    put(
      [
        [.3, .3],
        [.48, .3],
        [.45, .24],
        [.33, .24],
      ],
      '#6a3b28',
    );
    put(
      [
        [.38, .32],
        [.25, .33],
        [.38, .72],
        [.38, .72],
      ],
      '#f4efe2',
    );
    put(
      [
        [.4, .32],
        [.52, .34],
        [.4, .66],
        [.4, .66],
      ],
      '#e2d6bd',
    );
    for (const [x, y, l] of [
      [.1, .16, .12],
      [.58, .12, .16],
      [.3, .06, .1],
      [.74, .26, .1],
    ])
      put(
        [
          [x, y],
          [x + l, y],
          [x + l, y + .012],
          [x, y + .012],
        ],
        '#a9c6cc',
      );
  } else if (k === 1) {
    band(.3, 1, '#f0b866', '#8a5a78');
    disc(.62, .56, .1, '#fbe3a4', 12);
    ridge(
      [
        [0, .5],
        [.18, .62],
        [.34, .5],
        [.52, .58],
        [.72, .46],
        [.88, .55],
        [1, .5],
      ],
      '#8a5a62',
    );
    ridge(
      [
        [0, .34],
        [.2, .42],
        [.45, .32],
        [.7, .42],
        [1, .3],
      ],
      '#5f4550',
    );
    ridge(
      [
        [0, .2],
        [.3, .14],
        [.6, .24],
        [1, .16],
      ],
      '#38303a',
    );
  } else if (k === 2) {
    band(.45, 1, '#e6ecd8', '#9cc0cf');
    ridge(
      [
        [0, .52],
        [.3, .58],
        [.6, .5],
        [1, .56],
      ],
      '#8fa88a',
    );
    band(0, .46, '#5f7d3c', '#93a85c');
    put(
      [
        [.34, 0],
        [.62, 0],
        [.53, .46],
        [.5, .46],
      ],
      '#d6bf94',
    );
    for (const [x, y, r] of [
      [.16, .62, .17],
      [.86, .6, .15],
      [.68, .52, .08],
      [.36, .53, .07],
    ]) {
      put(
        [
          [x - .012, y - r * 1.9],
          [x + .012, y - r * 1.9],
          [x + .008, y],
          [x - .008, y],
        ],
        '#5a4330',
      );
      disc(x, y, r, '#3f5f33');
      disc(x - r * .2, y + r * .3, r * .62, '#64874a');
    }
  } else {
    band(0, 1, '#6f5a48', '#a48a68');
    put(
      [
        [0, 0],
        [1, 0],
        [1, .24],
        [0, .24],
      ],
      '#7c3f30',
    );
    disc(.5, .28, .13, '#cfd6d2', 12);
    put(
      [
        [.44, .36],
        [.56, .36],
        [.58, .5],
        [.42, .5],
      ],
      '#cfd6d2',
    );
    for (const [x, y, r, c] of [
      [.36, .6, .08, '#c9503f'],
      [.5, .68, .1, '#e9c25a'],
      [.64, .6, .08, '#e8ded0'],
      [.42, .8, .08, '#e39a4a'],
      [.6, .8, .075, '#b84a5a'],
      [.27, .74, .055, '#e8ded0'],
      [.74, .73, .055, '#e9c25a'],
    ]) {
      put(
        [
          [x - .006, y],
          [.5, .48],
          [.51, .48],
          [x + .006, y],
        ],
        '#4f6a3c',
      );
      disc(x, y, r, c);
      disc(x, y, r * .36, shade(c, .55));
    }
  }
}

function rooms(p, L) {
  const h = p.h,
    S = h.stair,
    spec = h.spec,
    m = p.m,
    wide = h.b.x1 - h.b.x0,
    deep = h.b.z1 - h.b.z0,
    g = WINDOW / 2,
    tones = [
      [LOW, HIGH, L.down],
      [HIGH, TOP, L.up],
    ];
  // The outer walls: the same openings the street side has. Seen from outside, columns count from the left, so the front and one side run the other way in here.
  for (const [k, [y0, y1, tint]] of tones.entries()) {
    const holes = (len, inner, off, door) => {
      const w = windows(len, h.b.h, k, door).map(([c, lo, hi]) => [c - off - g, c - off + g, lo, hi]);
      if (door && !k) w.push([len / 2 - off - HALF, len / 2 - off + HALF, y0 - .01, DOOR_TOP]);
      return w.filter(([a, b]) => a > 0 && b < inner);
    };
    outer(p, IN, (s, y, o) => p.at(s, y, o), y0, y1, holes(wide, IN, T, true), tint, L.trim, k ? L.quilt : L.rug);
    outer(p, IN, (s, y, o) => p.at(s, y, DEEP - o), y0, y1, holes(wide, IN, T), tint, L.trim);
    outer(p, DEEP, (s, y, o) => p.at(o, y, s), y0, y1, holes(deep, DEEP, T), tint, L.trim);
    outer(p, DEEP, (s, y, o) => p.at(IN - o, y, s), y0, y1, holes(deep, DEEP, T), tint, L.trim);
    if (!k) p.box(IN / 2 - HALF, LOW - .3, -T, IN / 2 + HALF, LOW, .02, 'planks', shade(L.floor, .8)); // the doorstep
  }
  p.floor(0, 0, IN, DEEP, LOW, 'planks', L.floor);
  p.ceil(0, 0, IN, DEEP, TOP);
  for (const [a, b, c, d] of [
    [0, 0, IN, S.v0],
    [0, S.v1, IN, DEEP],
    [0, S.v0, S.u0, S.v1],
    [S.u1, S.v0, IN, S.v1],
  ]) {
    p.floor(a, b, c, d, HIGH, 'planks', shade(L.floor, .94));
    p.ceil(a, b, c, d, UNDER);
  }
  {
    const e = .03,
      trim = L.trim;
    p.box(S.u0, UNDER, S.v0 - e, S.u1, HIGH, S.v0, 'paint', trim, '');
    p.box(S.u0, UNDER, S.v1, S.u1, HIGH, S.v1 + e, 'paint', trim, '');
    p.box(S.u0 - e, UNDER, S.v0, S.u0, HIGH, S.v1, 'paint', trim, '');
    p.box(S.u1, UNDER, S.v0, S.u1 + e, HIGH, S.v1, 'paint', trim, '');
  }
  // Tiles where water is: the kitchen is behind the sofa wall or the hall, the bathroom where the bath stands.
  const tile = (u0, v0, u1, v1, y, c) => {
    p.floor(u0, v0, u1, v1, y + .006, 'paint', c);
    const q = .36,
      dark = blend(c, y > HIGH - .1 ? '#8fb0b4' : L.kitchen, .75);
    for (let a = 0, u = u0; u < u1 - .01; u += q, a++)
      for (let b = a % 2, v = v0 + b * q; v < v1 - .01; v += 2 * q)
        p.floor(u, v, Math.min(u1, u + q), Math.min(v1, v + q), y + .008, 'paint', shade(dark, .8));
  };
  if (h.plan === 'side') {
    tile(1.05, 3.95, IN, DEEP, LOW, '#e6e2d6');
    tile(2.25, 3.55, 4.9, DEEP, HIGH, '#dfe8e8');
  } else {
    tile(5.4, 3.4, IN, DEEP, LOW, '#e6e2d6');
    tile(5.4, 3.4, IN, DEEP, HIGH, '#dfe8e8');
  }
  const rug = (u, v, w, d, y) => {
    p.floor(u - w / 2, v - d / 2, u + w / 2, v + d / 2, y + .012, 'plaster', L.rug);
    p.floor(u - w / 2 + .14, v - d / 2 + .14, u + w / 2 - .14, v + d / 2 - .14, y + .016, 'plaster', shade(L.rug, 1.35));
  };
  if (h.plan === 'side') {
    rug(6.9, 1.7, 2.3, 1.7, LOW);
    rug(5.6, 1.75, .9, 1.7, HIGH);
  } else {
    rug(1.75, 2.9, 1.5, 2.4, LOW);
    rug(3.75, 3.6, .7, 3.4, LOW);
    rug(2.4, 5.5, .8, 1.7, HIGH);
  }
  // Inside walls, with a frame round every doorway.
  dividers(p, spec.down, LOW, HIGH, L.down, L.trim);
  dividers(p, spec.up, HIGH, TOP, L.up, L.trim);
  // The stairs: solid steps with a carpet up the middle, a rail on the open side, and a balustrade round the hole upstairs.
  const rise = (HIGH - LOW) / STEPS,
    run = (S.v1 - S.v0) / STEPS,
    open = S.u0 > .1 ? S.u0 : S.u1,
    rail = (a, b, w = .06) => m.bar(a, b, w, 'planks', L.wood);
  for (let n = 0; n < STEPS; n++) {
    const v0 = S.v0 + n * run,
      y = LOW + (n + 1) * rise;
    p.box(S.u0 + .01, LOW, v0, S.u1 - .01, y, S.v1, 'paint', L.trim);
    p.box(S.u0 + .16, y - rise, v0 - .012, S.u1 - .16, y + .012, v0 + run, 'plaster', L.rug);
  }
  const slope = (v) => LOW + ((HIGH - LOW) * (v - S.v0)) / (S.v1 - S.v0),
    low = S.v0 + .2,
    high = S.v0 + ((UNDER - .95 - LOW) / (HIGH - LOW)) * (S.v1 - S.v0);
  rail(p.at(open, slope(low) + .92, low), p.at(open, slope(high) + .92, high));
  p.box(open - .05, LOW, low - .1, open + .05, slope(low) + 1.02, low, 'planks', L.wood);
  for (let v = low + .12; v < high; v += .14)
    p.box(open - .015, slope(v), v - .015, open + .015, slope(v) + .9, v + .015, 'paint', L.trim, 'bt');
  const guard = (u0, v0, u1, v1) => {
    const n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / .13));
    rail(p.at(u0, HIGH + .93, v0), p.at(u1, HIGH + .93, v1));
    for (let k = 0; k <= n; k++) {
      const u = u0 + ((u1 - u0) * k) / n,
        v = v0 + ((v1 - v0) * k) / n,
        e = k === 0 || k === n ? .04 : .014;
      p.box(
        u - e,
        HIGH,
        v - e,
        u + e,
        HIGH + (k === 0 || k === n ? 1.02 : .9),
        v + e,
        k === 0 || k === n ? 'planks' : 'paint',
        k === 0 || k === n ? L.wood : L.trim,
        'b',
      );
    }
  };
  guard(S.u0, S.v0, S.u1, S.v0);
  if (h.plan === 'side') guard(open, S.v0, open, S.v1 - .02);
  else guard(S.u0, S.v0, S.u0, S.v1 - .02);
  // A lamp on the ceiling of each half of each storey, and pictures on the walls.
  for (const [u, v, y] of lamps(h)) {
    m.turned(
      ...xz(p.at(u, 0, v)),
      [
        [.012, y - .2],
        [.012, y],
        [0, y],
      ],
      'iron',
      '#2a2a2a',
      6,
    );
    m.turned(
      ...xz(p.at(u, 0, v)),
      [
        [0, y - .3],
        [.19, y - .29],
        [.12, y - .13],
        [0, y - .11],
      ],
      'paint',
      '#fff0cf',
      12,
    );
  }
  const hang = (...q) => picture(p, L, ...q);
  const n = h.id % 4;
  if (h.plan === 'side') {
    hang(6.9, 3.83, LOW + 1.35, 0, .9, n);
    hang(2, 3.83, LOW + 1.4, 0, .6, n + 1);
    hang(4.4, 3.43, HIGH + 1.35, 0, .6, n + 2);
  } else {
    hang(.02, 3.6, LOW + 1.4, 1, .8, n);
    hang(3.17, 4.4, LOW + 1.4, 1, .55, n + 1);
    hang(6.9, 3.28, LOW + 1.4, 0, .7, n + 2);
    hang(3.03, 2.9, HIGH + 1.4, 1, .5, n + 3);
  }
}
const xz = (p) => [p[0], p[2]];
/** Where the ceiling lamps hang: [u, v, height of that ceiling]. */
export const lamps = (h) =>
  h.plan === 'side'
    ? [
        [4.6, 2, UNDER],
        [5.6, 5.4, UNDER],
        [1.6, 3.4, TOP],
        [5, 1.8, TOP],
        [3.6, 5.2, TOP],
        [6.7, 5.2, TOP],
      ]
    : [
        [1.6, 3.4, UNDER],
        [3.75, 1.4, UNDER],
        [6.9, 1.8, UNDER],
        [6.7, 5.3, UNDER],
        [1.6, 3.6, TOP],
        [3.75, 1.4, TOP],
        [6.9, 1.9, TOP],
        [6.7, 5.2, TOP],
      ];

/** Furniture: drawn as if facing south from (0, 0), then stood where it goes. `b(x0, y0, z0, x1, y1, z1, …)`: z is towards its front. */
const PIECE = {
  sofa: (b, w, d, L, k, { soft }) => {
    /* a plinth on feet, a stuffed back and arms, loose seat and back cushions */
    const c = L.sofa,
      s = shade(c, 1.12),
      n = w > 3 ? 3 : w > 1.3 ? 2 : 1,
      q = (w - .4) / n;
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b(
          x * (w / 2 - .09) - .025,
          0,
          z * (d / 2 - .09) - .025,
          x * (w / 2 - .09) + .025,
          .1,
          z * (d / 2 - .09) + .025,
          'planks',
          shade(L.wood, .7),
        );
    soft(-w / 2 + .01, .09, -d / 2 + .02, w / 2 - .01, .31, d / 2 - .02, .04, 0, shade(c, .86));
    soft(-w / 2 + .1, .2, -d / 2, w / 2 - .1, .84, -d / 2 + .23, .08, .012, c);
    for (const x of [-1, 1])
      soft(x < 0 ? -w / 2 : w / 2 - .21, .1, -d / 2 + .02, x < 0 ? -w / 2 + .21 : w / 2, .62, d / 2, .085, .008, c);
    for (let e = 0; e < n; e++) {
      const x = -w / 2 + .2 + e * q;
      soft(x + .004, .29, -d / 2 + .2, x + q - .004, .45, d / 2 - .015, .05, .015, s);
      soft(x + .015, .43, -d / 2 + .17, x + q - .015, .8, -d / 2 + .36, .075, .025, s);
    }
    if (n > 1) soft(-w / 2 + .23, .45, -d / 2 + .33, -w / 2 + .6, .78, -d / 2 + .47, .06, .03, L.rug);
  },
  tv: (b, w, d, L) => {
    b(-w / 2, .12, -d / 2, w / 2, .5, d / 2, 'planks', L.wood);
    for (const x of [-1, 1])
      b(x * (w / 2 - .1) - .03, 0, -d / 2 + .06, x * (w / 2 - .1) + .03, .12, d / 2 - .06, 'iron', '#2a2a2a');
    b(-w / 2 + .02, .16, d / 2, w / 2 - .02, .46, d / 2 + .01, 'planks', shade(L.wood, 1.3));
    b(-.42, .5, -d / 2 + .02, .42, 1.12, d / 2 - .1, 'planks', shade(L.wood, .75));
    b(-.38, .54, d / 2 - .1, .22, 1.08, d / 2 - .085, 'iron', '#141618');
    b(.26, .56, d / 2 - .1, .39, 1.06, d / 2 - .09, 'iron', '#8a8478');
    for (const y of [.94, .82]) b(.3, y, d / 2 - .09, .35, y + .05, d / 2 - .06, 'iron', '#d8c9a0');
    b(-.02, 1.12, -.02, .02, 1.16, .02, 'iron', '#222');
  },
  low: (b, w, d, L) => {
    b(-w / 2, .36, -d / 2, w / 2, .41, d / 2, 'planks', L.wood);
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b(
          x * (w / 2 - .06) - .025,
          0,
          z * (d / 2 - .06) - .025,
          x * (w / 2 - .06) + .025,
          .36,
          z * (d / 2 - .06) + .025,
          'planks',
          shade(L.wood, .8),
        );
    b(-.3, .41, -.1, -.06, .43, .08, 'paint', '#e6e0d0');
    b(-.28, .43, -.08, -.08, .45, .1, 'paint', '#a8452f');
    b(.2, .41, -.05, .29, .5, .04, 'paint', '#e9e4d8');
  },
  books: (b, w, d, L, k) => {
    const H = 1.9;
    b(-w / 2, 0, -d / 2, -w / 2 + .03, H, d / 2, 'planks', L.wood);
    b(w / 2 - .03, 0, -d / 2, w / 2, H, d / 2, 'planks', L.wood);
    b(-w / 2, 0, -d / 2, w / 2, H, -d / 2 + .02, 'planks', shade(L.wood, .7));
    const C = ['#7a2f2a', '#2f4a5f', '#8a7a3a', '#3f5a3f', '#c9bfa4', '#5a3a5a', '#a8632f'];
    for (let r = 0; r <= 5; r++) {
      const y = (r * (H - .03)) / 5;
      b(-w / 2, y, -d / 2, w / 2, y + .03, d / 2, 'planks', L.wood, '');
      if (r === 5) break;
      let x = -w / 2 + .05,
        n = 0;
      while (x < w / 2 - .12 && n < 14) {
        const q = (r * 7 + n * 13 + k) % 5,
          t = .032 + q * .008,
          hh = .2 + ((r * 5 + n * 11 + k) % 6) * .018;
        if ((r * 3 + n + k) % 9 !== 0)
          b(x, y + .03, -d / 2 + .05, x + t, y + .03 + hh, d / 2 - .06, 'paint', C[(r * 5 + n * 3 + k) % 7], 'b');
        x += t + .004 + (q === 0 ? .03 : 0);
        n++;
      }
    }
  },
  plant: (b, w, d, L, k, t) =>
    t.turned(
      [
        [.15, 0],
        [.2, .34],
        [0, .34],
      ],
      '#a0583a',
      (at, m) => {
        for (let n = 0; n < 9; n++) {
          const a = n * .7,
            r = .12 + (n % 3) * .08,
            y = .62 + (n % 4) * .14;
          m.bar(at(0, .32, 0), at(Math.sin(a) * r, y, Math.cos(a) * r), .02, 'paint', '#4a6a35');
          m.bar(
            at(Math.sin(a) * r, y - .06, Math.cos(a) * r),
            at(Math.sin(a) * (r + .14), y + .08, Math.cos(a) * (r + .14)),
            .09,
            'grass',
            '#5f8a45',
          );
        }
      },
    ),
  stand: (b, w, d, L) => {
    b(-w / 2, .74, -d / 2, w / 2, .78, d / 2, 'planks', L.wood);
    for (const x of [-1, 1])
      b(
        x * (w / 2 - .05) - .025,
        0,
        -d / 2 + .02,
        x * (w / 2 - .05) + .025,
        .74,
        d / 2 - .02,
        'planks',
        shade(L.wood, .85),
      );
    b(-w / 2 + .06, .16, -d / 2 + .03, w / 2 - .06, .19, d / 2 - .03, 'planks', shade(L.wood, .85));
    b(-.09, .78, -.06, .11, .84, .07, 'iron', '#1c1c1c');
    b(-.12, .84, -.02, .14, .89, .03, 'iron', '#1c1c1c');
    b(-w / 2 + .1, 1.35, -d / 2 - .0, w / 2 - .1, 1.42, -d / 2 + .03, 'planks', L.wood);
    for (const x of [-.24, 0, .24]) b(x - .015, 1.36, -d / 2 + .03, x + .015, 1.39, -d / 2 + .1, 'iron', '#c9a050');
    b(-.36, .8, -d / 2 + .04, -.14, 1.38, -d / 2 + .14, 'plaster', shade(L.sofa, .8));
  },
  units: (b, w, d, L) => {
    const c = L.kitchen,
      n = Math.round(w / .6),
      q = w / n;
    b(-w / 2, .1, -d / 2, w / 2, .88, d / 2 - .03, 'paint', c);
    b(-w / 2, 0, -d / 2, w / 2, .1, d / 2 - .09, 'iron', '#33302c');
    b(-w / 2 - .01, .88, -d / 2, w / 2 + .01, .93, d / 2 + .01, 'stone', '#d6cfc2');
    b(-w / 2, .93, -d / 2, w / 2, 1.1, -d / 2 + .015, 'paint', '#e9ecea');
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + k * q,
        oven = k === n - 2;
      b(
        x + .015,
        oven ? .16 : .14,
        d / 2 - .03,
        x + q - .015,
        oven ? .72 : .84,
        d / 2 - .008,
        oven ? 'iron' : 'paint',
        oven ? '#1f2022' : shade(c, 1.08),
      );
      b(
        oven ? x + .08 : x + q - .09,
        oven ? .75 : .52,
        d / 2 - .008,
        oven ? x + q - .08 : x + q - .065,
        oven ? .775 : .7,
        d / 2 + .018,
        'iron',
        '#b8b4aa',
      );
      if (oven)
        for (const [ex, ez] of [
          [.17, -.12],
          [.43, -.12],
          [.17, .13],
          [.43, .13],
        ])
          b(x + ex - .085, .93, ez - .085, x + ex + .085, .945, ez + .085, 'iron', '#26272a');
    }
    {
      const x = -w / 2 + q * Math.max(1, Math.floor(n / 2) - 1);
      b(x + .06, .905, -.2, x + q - .06, .935, .2, 'iron', '#c4c8c8');
      b(x + .1, .915, -.16, x + q - .1, .938, .16, 'iron', '#6a7072');
      b(x + q / 2 - .015, .93, -.26, x + q / 2 + .015, 1.16, -.23, 'iron', '#d4d6d4');
      b(x + q / 2 - .015, 1.13, -.26, x + q / 2 + .015, 1.16, -.06, 'iron', '#d4d6d4');
    }
    b(-w / 2 + .12, .93, -.14, -w / 2 + .34, 1.12, .06, 'iron', '#a8a29a');
    {
      const x = -w / 2 + q * (n - 2);
      b(x + .1, .945, -.2, x + .26, 1.08, -.04, 'iron', '#b0402f');
    }
  },
  fridge: (b, w, d) => {
    b(-w / 2, .04, -d / 2, w / 2, 1.72, d / 2 - .05, 'paint', '#eceae2');
    b(-w / 2 + .005, 1.2, d / 2 - .05, w / 2 - .005, 1.71, d / 2, 'paint', '#f6f4ec');
    b(-w / 2 + .005, .07, d / 2 - .05, w / 2 - .005, 1.18, d / 2, 'paint', '#f6f4ec');
    for (const [y0, y1] of [
      [.7, 1.1],
      [1.26, 1.5],
    ])
      b(-w / 2 + .05, y0, d / 2, -w / 2 + .08, y1, d / 2 + .04, 'iron', '#b8bab8');
  },
  dining: (b, w, d, L, k, t) => {
    b(-w / 2, .7, -d / 2, w / 2, .75, d / 2, 'planks', L.wood);
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b(
          x * (w / 2 - .07) - .035,
          0,
          z * (d / 2 - .07) - .035,
          x * (w / 2 - .07) + .035,
          .7,
          z * (d / 2 - .07) + .035,
          'planks',
          shade(L.wood, .85),
        );
    t.turned(
      [
        [.03, .75],
        [.055, .8],
        [.05, .86],
        [.026, .92],
        [.036, .94],
        [.028, .94],
        [.02, .9],
      ],
      '#5a7f8a',
      (at, m) => {
        for (const [cx, cz] of t.chairs) {
          const [x, y, z] = at(
            Math.abs(cx) > .5 ? Math.sign(cx) * (w / 2 - .2) : 0,
            .75,
            Math.abs(cz) > .5 ? Math.sign(cz) * (d / 2 - .2) : 0,
          );
          m.turned(
            x,
            z,
            [
              [.06, y],
              [.075, y + .006],
              [.125, y + .02],
              [.12, y + .02],
              [.07, y + .01],
              [0, y + .01],
            ],
            'paint',
            '#f4f1e8',
            20,
          );
        } /* a plate before each chair, a jug of flowers between */
        for (const [n, tint] of ['#d8a53c', '#e6c15a', '#c9702f', '#efe6cf', '#d8a53c'].entries()) {
          const a = n * 1.26 + k,
            r = .035 + (n % 2) * .035,
            y = 1.05 + (n % 3) * .035,
            top = at(Math.sin(a) * r, y, Math.cos(a) * r);
          m.bar(at(0, .9, 0), top, .007, 'grass', '#5f7f3f');
          m.turned(
            top[0],
            top[2],
            [
              [.006, top[1] - .012],
              [.026, top[1]],
              [.02, top[1] + .012],
              [0, top[1] + .014],
            ],
            'paint',
            tint,
            9,
          );
        }
      },
    );
  },
  chair: (b, w, d, L) => {
    const c = L.wood;
    b(-w / 2, .42, -d / 2, w / 2, .46, d / 2, 'planks', c);
    for (const x of [-1, 1]) {
      b(x * (w / 2 - .03) - .02, 0, d / 2 - .05, x * (w / 2 - .03) + .02, .42, d / 2 - .01, 'planks', c);
      b(x * (w / 2 - .03) - .02, 0, -d / 2, x * (w / 2 - .03) + .02, .9, -d / 2 + .04, 'planks', c);
    }
    for (const y of [.62, .8]) b(-w / 2 + .03, y, -d / 2 + .005, w / 2 - .03, y + .09, -d / 2 + .03, 'planks', c);
  },
  larder: (b, w, d, L) => {
    const c = L.kitchen;
    b(-w / 2, 0, -d / 2, w / 2, 2, d / 2 - .02, 'paint', c);
    for (const x of [-1, 1])
      for (const [y0, y1] of [
        [.06, .82],
        [.88, 1.94],
      ]) {
        b(x < 0 ? -w / 2 + .02 : .01, y0, d / 2 - .02, x < 0 ? -.01 : w / 2 - .02, y1, d / 2, 'paint', shade(c, 1.1));
        b(x * .05 - .012, (y0 + y1) / 2 - .06, d / 2, x * .05 + .012, (y0 + y1) / 2 + .06, d / 2 + .03, 'iron', '#c9a050');
      }
    b(-w / 2 - .02, 2, -d / 2, w / 2 + .02, 2.05, d / 2 + .02, 'paint', shade(c, .9));
  },
  bed: (b, w, d, L, k, { soft }) => {
    b(-w / 2, .12, -d / 2, w / 2, .3, d / 2, 'planks', L.wood);
    b(-w / 2 - .02, 0, -d / 2, w / 2 + .02, 1.08, -d / 2 + .07, 'planks', shade(L.wood, .9));
    b(-w / 2 - .02, 0, d / 2 - .06, w / 2 + .02, .66, d / 2, 'planks', shade(L.wood, .9));
    soft(-w / 2 + .03, .29, -d / 2 + .08, w / 2 - .03, .51, d / 2 - .07, .05, 0, '#f2eee4');
    const n = w > 1.2 ? 2 : 1,
      q = (w - .1) / n;
    for (let e = 0; e < n; e++)
      soft(-w / 2 + .09 + e * q, .49, -d / 2 + .11, -w / 2 + e * q + q + .01, .6, -d / 2 + .52, .055, .025, '#fbf8f0');
    soft(-w / 2 - .02, .3, -d / 2 + .72, w / 2 + .02, .6, d / 2 - .065, .07, .015, L.quilt);
    soft(-w / 2 - .028, .4, -d / 2 + .6, w / 2 + .028, .625, -d / 2 + .82, .05, .006, '#f2eee4');
  },
  side: (b, w, d, L) => {
    b(-w / 2, 0, -d / 2, w / 2, .5, d / 2, 'planks', L.wood);
    b(-w / 2 + .03, .28, d / 2, w / 2 - .03, .46, d / 2 + .012, 'planks', shade(L.wood, 1.25));
    b(-.06, .5, -.06, .06, .53, .06, 'iron', '#c9a050');
    b(-.015, .53, -.015, .015, .72, .015, 'iron', '#c9a050');
    b(-.11, .7, -.11, .11, .9, .11, 'paint', '#fff0cf', '');
  },
  wardrobe: (b, w, d, L) => {
    b(-w / 2, 0, -d / 2, w / 2, 1.98, d / 2 - .02, 'planks', L.wood);
    b(-w / 2 - .03, 1.98, -d / 2, w / 2 + .03, 2.06, d / 2 + .02, 'planks', shade(L.wood, .8));
    for (const x of [-1, 1]) {
      b(x < 0 ? -w / 2 + .02 : .01, .1, d / 2 - .02, x < 0 ? -.01 : w / 2 - .02, 1.93, d / 2, 'planks', shade(L.wood, 1.2));
      b(x < 0 ? -w / 2 + .1 : .09, .9, d / 2, x < 0 ? -.09 : w / 2 - .1, 1.82, d / 2 + .008, 'planks', shade(L.wood, 1.4));
      b(x * .05 - .012, .72, d / 2, x * .05 + .012, .84, d / 2 + .03, 'iron', '#c9a050');
    }
  },
  chest: (b, w, d, L) => {
    b(-w / 2, 0, -d / 2, w / 2, .86, d / 2 - .015, 'planks', L.wood);
    for (const y of [.08, .34, .6]) {
      b(-w / 2 + .03, y, d / 2 - .015, w / 2 - .03, y + .22, d / 2, 'planks', shade(L.wood, 1.2));
      for (const x of [-w / 4, w / 4]) b(x - .05, y + .1, d / 2, x + .05, y + .12, d / 2 + .03, 'iron', '#c9a050');
    }
    b(-.28, .86, -d / 2 + .03, .28, 1.4, -d / 2 + .05, 'planks', shade(L.wood, 1.1));
    b(-.24, .9, -d / 2 + .05, .24, 1.36, -d / 2 + .056, 'iron', '#c4d0d6');
  },
  bath: (b, w, d) => {
    const c = '#f6f6f2',
      e = .07;
    b(-w / 2, .06, -d / 2, w / 2, .2, d / 2, 'paint', c);
    b(-w / 2, .2, -d / 2, w / 2, .56, -d / 2 + e, 'paint', c);
    b(-w / 2, .06, d / 2 - e, w / 2, .56, d / 2, 'paint', c);
    b(-w / 2, .2, -d / 2, -w / 2 + e, .56, d / 2, 'paint', c);
    b(w / 2 - e, .2, -d / 2, w / 2, .56, d / 2, 'paint', c);
    b(-w / 2 + .03, .56, -.03, -w / 2 + .06, .74, .03, 'iron', '#c4c6c4');
    b(-w / 2 + .03, .71, -.02, -w / 2 + .2, .74, .02, 'iron', '#c4c6c4');
  },
  toilet: (b, w, d) => {
    const c = '#f6f6f2';
    b(-w / 2, .36, -d / 2, w / 2, .8, -d / 2 + .18, 'paint', c);
    b(-.12, 0, -d / 2 + .1, .12, .36, d / 2 - .14, 'paint', c);
    b(-w / 2 + .02, .34, -d / 2 + .18, w / 2 - .02, .42, d / 2, 'paint', '#ffffff');
    b(-w / 2 + .03, .42, -d / 2 + .19, w / 2 - .03, .45, d / 2 - .02, 'planks', '#7a5236');
  },
  basin: (b, w, d, L) => {
    b(-.09, 0, -d / 2 + .06, .09, .72, .04, 'paint', '#f2f2ee');
    b(-w / 2, .72, -d / 2, w / 2, .88, d / 2, 'paint', '#f8f8f4');
    b(-w / 2 + .07, .865, -d / 2 + .12, w / 2 - .07, .883, d / 2 - .06, 'paint', '#c8d2d2');
    b(-.015, .88, -d / 2 + .03, .015, 1, -d / 2 + .06, 'iron', '#c4c6c4');
    b(-.015, .98, -d / 2 + .03, .015, 1, -.02, 'iron', '#c4c6c4');
    b(-.3, 1.2, -d / 2, .3, 1.9, -d / 2 + .025, 'planks', L.wood);
    b(-.26, 1.24, -d / 2 + .025, .26, 1.86, -d / 2 + .032, 'iron', '#c4d0d6');
  },
  desk: (b, w, d, L) => {
    b(-w / 2, .72, -d / 2, w / 2, .76, d / 2, 'planks', L.wood);
    b(-w / 2 + .02, 0, -d / 2 + .02, -w / 2 + .38, .72, d / 2 - .04, 'planks', shade(L.wood, .85));
    b(w / 2 - .06, 0, -d / 2 + .02, w / 2 - .02, .72, d / 2 - .04, 'planks', shade(L.wood, .85));
    for (const y of [.1, .4]) {
      b(-w / 2 + .04, y, d / 2 - .04, -w / 2 + .36, y + .26, d / 2 - .02, 'planks', shade(L.wood, 1.2));
    }
    b(-.16, .76, -.14, .18, .775, .1, 'paint', '#f4f0e4');
    b(w / 2 - .3, .76, -d / 2 + .08, w / 2 - .18, .78, -d / 2 + .2, 'iron', '#2f5a4a');
    b(w / 2 - .25, .78, -d / 2 + .13, w / 2 - .23, 1.08, -d / 2 + .15, 'iron', '#c9a050');
    b(w / 2 - .36, 1.04, -d / 2 + .06, w / 2 - .12, 1.14, -d / 2 + .22, 'paint', '#3f7a5c', '');
  },
  box: (b, w, d) => {
    b(-w / 2, 0, -d / 2, w / 2, .56, d / 2 - .03, 'iron', '#3a4248');
    b(-w / 2 + .03, .04, d / 2 - .03, w / 2 - .03, .52, d / 2, 'iron', '#4c565e');
    b(-.04, .25, d / 2, .04, .33, d / 2 + .03, 'iron', '#d0c08a');
    b(.1, .22, d / 2, .13, .36, d / 2 + .04, 'iron', '#b8b8b4');
  },
};
PIECE.armchair = PIECE.sofa;

const furniture = (m, h, L) => stand(m, h.things, L, h.id, (t) => (t.up ? HIGH : LOW));
/** Stands every piece where it goes: `things` with a kind, a place, the way it faces, and how wide and deep it is. `more`: kinds
 *  of furniture that no house has (furniture.js). */
export function stand(m, things, L, id, floor, more = {}) {
  things.forEach((t, k) => {
    const y = floor(t),
      s = Math.round(Math.sin(t.a)),
      c = Math.round(Math.cos(t.a)),
      at = (x, h1, z) => [t.x + x * c + z * s, y + h1, t.z - x * s + z * c];
    const b = (x0, y0, z0, x1, y1, z1, mat, tint, skip) => {
      const p = at(x0, y0, z0),
        q = at(x1, y1, z1);
      m.box(Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2]), Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2]), mat, tint, skip);
    };
    (more[t.kind] ?? PIECE[t.kind])?.(b, t.wide, t.deep, L, k * 5 + id, {
      m,
      at,
      soft: (x0, y0, z0, x1, y1, z1, r, puff, tint) => {
        const p = at(x0, y0, z0),
          q = at(x1, y1, z1);
        m.soft(
          Math.min(p[0], q[0]),
          p[1],
          Math.min(p[2], q[2]),
          Math.max(p[0], q[0]),
          q[1],
          Math.max(p[2], q[2]),
          r,
          puff,
          'plaster',
          tint,
          'b',
        );
      },
      chairs: things
        .filter((q) => q.kind === 'chair' && !!q.up === !!t.up && Math.hypot(q.x - t.x, q.z - t.z) < 1.15)
        .map((q) => [(q.x - t.x) * c - (q.z - t.z) * s, (q.x - t.x) * s + (q.z - t.z) * c]),
      turned: (rings, tint, more) => {
        m.turned(
          t.x,
          t.z,
          rings.map(([r, v]) => [r, v + y]),
          'paint',
          tint,
          12,
        );
        more(at, m);
      },
    });
  });
}

/** Everything inside one house, as one mesh. */
export function interior(h) {
  const m = new Mesh(),
    L = LOOKS[h.look % LOOKS.length],
    p = new Plan(m, h);
  rooms(p, L);
  furniture(m, h, L);
  return m;
}

const NEAR = 24,
  FAR = 34;
export class Homes {
  /** `lamp`: the one lamp that lights rooms, shared with the shops, since every lamp in the scene costs every pixel. */
  constructor(scene, walls, lamp) {
    this.scene = scene;
    this.walls = walls;
    this.built = new Map();
    this.light = lamp;
    this.was = { color: lamp.color.clone(), distance: lamp.distance, decay: lamp.decay };
    this.warm = new THREE.Color('#ffdfb0');
    this.to = new THREE.Vector3();
    this.on = false;
    const H = DOOR_TOP - LOW,
      W = HALF * 2 - .02,
      plank = (x0, y0, x1, y1, deep, tone) => {
        const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, deep).translate((x0 + x1) / 2, (y0 + y1) / 2, 0),
          n = g.attributes.position.count;
        g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(tone), 3));
        return g;
      };
    const knob = new THREE.SphereGeometry(.035, 10, 8),
      brass = new THREE.MeshStandardMaterial({ color: '#c9a050', roughness: .35, metalness: .8 });
    const half = W / 2,
      y1 = .2,
      y2 = .82,
      y3 = .98,
      y4 =
        H -
        .13; /* a joiner's door: a thin board, dark in the grooves, a frame of rails round four raised panels, a slot for letters */
    const whole = mergeGeometries([
      plank(0, 0, W, H, .026, .42),
      plank(0, 0, .12, H, .05, 1),
      plank(W - .12, 0, W, H, .05, 1),
      plank(half - .05, y1, half + .05, y4, .05, 1),
      plank(.12, 0, W - .12, y1, .05, 1),
      plank(.12, y2, W - .12, y3, .05, 1),
      plank(.12, y4, W - .12, H, .05, 1),
      ...[
        [.12, half - .05],
        [half + .05, W - .12],
      ].flatMap(([a, b]) =>
        [
          [y1, y2],
          [y3, y4],
        ].map(([c, d]) => plank(a + .028, c + .028, b - .028, d - .028, .043, .93)),
      ),
    ]);
    const knobs = mergeGeometries([
      ...[-.06, .06].map((z) => knob.clone().translate(W - .06, .98, z)),
      new THREE.BoxGeometry(.24, .055, .058).translate(half, .9, 0),
    ]);
    this.doors = LIST.map((h) => {
      const color = ['#26423a', '#5a2220', '#22334a', '#7a3a22', '#2f4a2f', '#4a2a4a', '#8a2a24', '#1f3a4a'][h.look % 8],
        mat = new THREE.MeshStandardMaterial({ color, roughness: .55, vertexColors: true }),
        hinge = new THREE.Group(),
        out = h.door.out;
      hinge.position.set(h.door.x - HALF * out, LOW, h.door.z - out * (T - .04));
      if (out < 0) hinge.rotation.y = Math.PI;
      const turn = new THREE.Group(),
        slab = new THREE.Mesh(whole, mat);
      slab.castShadow = slab.receiveShadow = true;
      turn.add(slab, new THREE.Mesh(knobs, brass));
      hinge.add(turn);
      scene.add(hinge);
      const d = { h, turn, hinge, open: 0 };
      if (h.sale) {
        d.board = board(h);
        scene.add(d.board);
      }
      return d;
    });
  }
  /** Built when you or the camera come within reach, let go a little further out. */
  detail(eye, you) {
    for (const h of LIST) {
      const d = Math.min(Math.hypot(h.door.x - eye.x, h.door.z - eye.z), Math.hypot(h.door.x - you.x, h.door.z - you.z)),
        have = this.built.get(h.id);
      if (!have && d < NEAR) {
        const g = interior(h).geometry(),
          mesh = new THREE.Mesh(g, this.walls);
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        const tube = screen(h),
          lump =
            h.who === undefined
              ? null
              : new THREE.Mesh(
                  (this.round ??= shape()),
                  new THREE.MeshStandardMaterial({
                    color: new THREE.Color(LOOKS[h.look % LOOKS.length].quilt).multiplyScalar(.72),
                    roughness: .97,
                  }),
                );
        this.scene.add(mesh, tube.mesh);
        if (lump) {
          lump.visible = false;
          this.scene.add(lump);
        }
        this.built.set(h.id, { mesh, tube, lump });
        return;
      } /* one a frame */
      if (have && d > FAR) {
        have.mesh.geometry.dispose();
        have.mesh.removeFromParent();
        have.tube.mesh.removeFromParent();
        have.tube.free();
        have.lump?.removeFromParent();
        have.lump?.material.dispose();
        this.built.delete(h.id);
      }
    }
  }
  update(game, dt, now, camera, people = {}) {
    const s = game.state,
      p = s.player,
      h = p.home ? LIST.find((q) => q.id === p.home) : null;
    this.detail(camera.position, p);
    this.grips = [];
    for (const d of this.doors) {
      const away = Math.hypot(d.h.door.x - camera.position.x, d.h.door.z - camera.position.z);
      d.hinge.visible = away < 110;
      if (d.board) d.board.visible = away < 60 && !yours(s, d.h.id);
      if (away > 110) continue;
      const D = d.h.door,
        w = residentOf(s, d.h),
        g = guestIn(s, d.h),
        plane = d.hinge.position.z,
        at = (o) => people.last?.[people.passers.get(o.id)?.i] ?? { x: o.x, z: o.z, a: o.a, y: o.lv ?? 0, s: 1.3 },
        who = [
          !d.h.shut && !p.car ? people.last?.at(people.list.length - 1) : null,
          w?.at && !w.at.visit && !w.at.sat ? at(w) : null,
          g && !g.at.sat && g.at.phase !== 'up' && (g.at.phase !== 'knock' || (g.at.you ? g.at.ok : w?.at?.guest?.up))
            ? at(g)
            : null /* a friend, once they are asked in */,
        ].filter((l) => l && !l.off && l.y < 1.5 && Math.abs(l.x - D.x) < 1 && Math.abs(l.z - plane) < 2);
      let by = null,
        push = null;
      for (const l of who) {
        const a = pushed(l, D.x, plane, D.out, .95),
          z = (l.z - plane) * D.out;
        if (a !== null) push = Math.max(push ?? 0, a);
        if (z < 0 && -z < opensAt(l) + T) by = l;
      }
      if (by) d.open += (1 - d.open) * Math.min(1, dt * (4.5 + pace(by) * 2.2));
      else if (!who.some((l) => Math.abs(l.z - plane) < 1)) d.open -= d.open * Math.min(1, dt * 3);
      if (push) d.open = Math.max(d.open, Math.min(1, push / 1.5));
      d.turn.rotation.y = d.open * 1.5; // inwards
      if (push !== null && d.open < .97) {
        d.hinge.updateMatrixWorld();
        this.grips.push(d.turn.localToWorld(new THREE.Vector3(.99, .98, 0)));
      }
    }
    if (h) {
      const up = (p.lv ?? 0) > 2.15,
        list = lamps(h)
          .filter(([, , y]) => y > HIGH === up)
          .map(([u, v, y]) => ({ ...h.P(u, v), y: y - .5 })),
        a = list.sort((e, f) => Math.hypot(e.x - p.x, e.z - p.z) - Math.hypot(f.x - p.x, f.z - p.z))[0];
      this.to.set(a.x, a.y, a.z);
      this.at ??= this.to.clone();
      if (!this.on) this.at.copy(this.to);
      else this.at.lerp(this.to, 1 - Math.exp(-dt * 5));
    }
    const hour = game.hour() % 24,
      day = Math.max(0, Math.min(1, (hour - 6) / 2, (19.5 - hour) / 2)),
      L = this.light;
    if (h) {
      L.position.copy(this.at);
      L.color.copy(this.warm);
      L.distance = 11;
      L.decay = 1.1;
      L.intensity = 13 - day * 5;
      const up = (p.lv ?? 0) > 2.15;
      lightRoom(h, up ? HIGH - .1 : LOW - .3, up ? TOP + .1 : HIGH - .1, dim(hour));
    } else if (this.on) {
      L.color.copy(this.was.color);
      L.distance = this.was.distance;
      L.decay = this.was.decay;
    }
    this.on = !!h;
    for (const [id, b] of this.built) {
      b.mesh.castShadow = p.home === id;
      b.mesh.renderOrder = p.home === id ? -1 : 1;
      const w = residentOf(
          s,
          LIST.find((q) => q.id === id),
        ),
        bed = w?.at?.sat && (w.at.up?.spot ?? w.at.spot) === 'sleep';
      if (b.lump) {
        b.lump.visible = !!bed;
        if (bed) {
          const k = Math.max(.05, w.at.k ?? 1),
            S = Math.sin(w.at.up?.sit.a ?? w.a),
            C = Math.cos(w.at.up?.sit.a ?? w.a),
            q = w.at.up?.sit ?? LIST.find((e) => e.id === id).spots.sleep;
          b.lump.position.set(q.x + S * .3 + C * .38, HIGH + .56, q.z + C * .3 - S * .38);
          b.lump.rotation.y = q.a;
          b.lump.scale.set(.4, (.27 + Math.sin(now * 1.5) * .006) * k, .7);
        }
      } /* the shape of somebody under the quilt, breathing */
      b.tube.update(p.watching?.id === id || (w?.at?.spot === 'sofa' && w.at.sat), now);
    }
  }
}

/** A person's shape under a quilt: flat along the top, rounded at the edges, a hollow at the waist and the feet standing up. */
function shape() {
  const g = new THREE.PlaneGeometry(2, 2, 18, 30).rotateX(-Math.PI / 2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 2.6)) * Math.sqrt(Math.max(0, 1 - Math.abs(z) ** 7)),
      at =
        .84 +
        .14 * Math.cos((z + .6) * 2.4) +
        .85 * Math.max(0, z - .45) * (1 - .5 * x * x) +
        .025 * Math.sin(z * 15 + x * 5);
    p.setXYZ(i, x * (1 - .12 * z), y * at, z);
  }
  g.computeVertexNormals();
  return g;
}
/** The board on the fence of a house you can have. */
function board(h) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 176;
  const x = c.getContext('2d');
  x.fillStyle = '#f4efe2';
  x.fillRect(0, 0, 256, 176);
  x.strokeStyle = '#7a2a24';
  x.lineWidth = 10;
  x.strokeRect(8, 8, 240, 160);
  x.fillStyle = '#7a2a24';
  x.textAlign = 'center';
  x.font = '700 40px Georgia, serif';
  x.fillText('TO LET', 128, 62);
  x.font = '700 26px Georgia, serif';
  x.fillText('OR FOR SALE', 128, 98);
  x.fillStyle = '#33302c';
  x.font = '24px Georgia, serif';
  x.fillText('Open to view 8 to 8', 128, 140);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group(),
    out = h.door.out,
    z = h.n ? h.b.yard.z0 : h.b.yard.z1,
    s = h.b.drive.x0 < h.door.x ? 1 : -1,
    face = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .76), new THREE.MeshStandardMaterial({ map, roughness: .8 })),
    back = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, .82, .03),
      new THREE.MeshStandardMaterial({ color: '#c9c2b2', roughness: .9 }),
    );
  back.castShadow = true;
  back.position.z = -.02;
  g.add(face, back);
  g.position.set(h.door.x + s * 1.9, 1.42, z + out * .02);
  if (out < 0) g.rotation.y = Math.PI;
  for (const q of [-.4, .4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.05, 1.3, .05), back.material);
    post.position.set(q, -.62, -.06);
    g.add(post);
  }
  return g;
}

/** A television picture: the Bell's newsreader and a line of news running under them, or a dark tube. */
export function screen(h, floor = LOW) {
  const t = h.things.find((q) => q.kind === 'tv'),
    c = document.createElement('canvas');
  c.width = 160;
  c.height = 144;
  const x = c.getContext('2d'),
    map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map, toneMapped: false }),
    geo = new THREE.PlaneGeometry(.58, .52),
    mesh = new THREE.Mesh(geo, mat),
    s = Math.sin(t.a),
    k = Math.cos(t.a),
    z = t.deep / 2 - .08,
    u = -.08;
  mesh.position.set(t.x + u * k + z * s, floor + .81, t.z - u * s + z * k);
  mesh.rotation.y = t.a;
  let last = -1;
  const off = () => {
    x.fillStyle = '#16191b';
    x.fillRect(0, 0, 160, 144);
    map.needsUpdate = true;
  };
  off();
  return {
    mesh,
    free() {
      map.dispose();
      mat.dispose();
      geo.dispose();
    },
    update(on, now) {
      const f = on ? Math.floor(now * 8) : -1;
      if (f === last) return;
      last = f;
      if (!on) return off();
      const g = x.createLinearGradient(0, 0, 0, 144);
      g.addColorStop(0, '#41505a');
      g.addColorStop(1, '#222b31');
      x.fillStyle = g;
      x.fillRect(0, 0, 160, 144);
      const bob = Math.sin(now * 3) * 1.5;
      x.fillStyle = '#c9cfcd';
      x.beginPath();
      x.ellipse(80, 58 + bob, 17, 22, 0, 0, 7);
      x.fill();
      x.fillStyle = '#20272b';
      x.beginPath();
      x.ellipse(80, 43 + bob, 18, 12, 0, 0, 7);
      x.fill();
      x.fillStyle = '#5a666c';
      x.beginPath();
      x.ellipse(80, 124, 44, 42, 0, 0, 7);
      x.fill();
      x.fillStyle = '#eef1ee';
      x.fillRect(75, 82, 10, 24);
      x.fillStyle = '#1a2023';
      if (f % 3) x.fillRect(74, 67 + bob, 12, 1 + (f % 3) * 2);
      x.fillStyle = '#dfe4e1';
      x.fillRect(0, 118, 160, 18);
      x.fillStyle = '#1b2225';
      x.font = '700 13px Arial';
      const text = 'THE BELL TONIGHT   *   HAVEN HARBOUR NEWS   *   ';
      x.fillText(text + text, -((now * 28) % x.measureText(text).width), 132);
      x.fillStyle = 'rgba(255,255,255,.05)';
      for (let y = f % 4; y < 144; y += 4) x.fillRect(0, y, 160, 1);
      map.needsUpdate = true;
    },
  };
}
