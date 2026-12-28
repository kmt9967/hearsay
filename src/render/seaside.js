// What people take to the beach and leave there: loungers under a striped parasol, towels, a volleyball net, rowing boats pulled
// up out of the tide, sandcastles, the grass that holds the sand, and the line of weed the last high water left.
// Anything you would walk into is marked with m.hold(), as everywhere else (see tools/solids.mjs).
import { shade } from './mesh.js';
import { slab, turn } from './props.js';

const Y = .14,
  WHITE = '#f3efe4',
  CLOTH = ['#d8584a', '#3f86b4', '#e3b43a', '#4f9a78', '#e08a4a'],
  WET = '#b89d72';

/** Eight panels, two colours, a hanging edge; drawn both ways up because you see it from below. */
function parasol(m, x, z, y, tint) {
  m.hold(
    'pole',
    x,
    z,
    0,
    () =>
      m.turned(
        x,
        z,
        [
          [.035, 0],
          [.03, 2.32],
        ],
        'planks',
        '#e8dcc0',
        6,
        y,
      ),
    true,
  );
  const at = (k, r, h) => {
      const a = (k / 8) * Math.PI * 2 + .2;
      return [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r];
    },
    top = [x, y + 2.4, z];
  for (let k = 0; k < 8; k++) {
    const c = k % 2 ? WHITE : tint,
      a = at(k, 1.35, 2.03),
      b = at(k + 1, 1.35, 2.03),
      a1 = at(k, 1.36, 1.92),
      b1 = at(k + 1, 1.36, 1.92);
    m.tri(a, b, top, 'paint', c);
    m.tri(b, a, top, 'paint', shade(c, .62));
    m.quad(a1, b1, b, a, 'paint', c);
    m.quad(b1, a1, a, b, 'paint', shade(c, .62));
  }
}
/** One lounger, its feet to the sea when a is 0. */
function lounger(m, x, z, a, tint) {
  const P = turn(x, z, a),
    y = Y;
  m.hold('lounger', x, z, a, () => {
    for (const r of [-.31, .27]) {
      slab(m, P, r, y + .27, -.42, r + .04, y + .32, 1.12, 'planks', '#c9a67c');
      for (const f of [-.36, 1]) slab(m, P, r, y, f, r + .04, y + .27, f + .05, 'planks', '#b8946a');
    }
    slab(m, P, -.27, y + .32, -.36, .27, y + .39, 1.1, 'paint', tint);
    const q = [
        [-.27, .34, -.34],
        [.27, .34, -.34],
        [.27, .86, -.8],
        [-.27, .86, -.8],
      ].map(([r, h, f]) => P(r, y + h, f)),
      back = q.map(([u, v, w]) => [u - Math.sin(a) * .07, v - .05, w - Math.cos(a) * .07]);
    m.quad(q[0], q[1], q[2], q[3], 'paint', tint);
    m.quad(back[1], back[0], back[3], back[2], 'planks', '#b8946a');
    m.quad(q[3], q[2], back[2], back[3], 'paint', tint);
    m.quad(q[1], back[1], back[2], q[2], 'paint', tint);
    m.quad(back[0], q[0], q[3], back[3], 'paint', tint);
    slab(m, P, -.2, y + .4, .2, .2, y + .403, .9, 'paint', WHITE);
  });
}
export function loungers(m, x, z, a, rng) {
  const tint = rng.pick(CLOTH),
    P = turn(x, z, a),
    l = P(-.78, 0, 0),
    r = P(.78, 0, 0);
  parasol(m, ...((p) => [p[0], p[2]])(P(0, 0, -.35)), Y, tint);
  lounger(m, l[0], l[2], a, tint);
  lounger(m, r[0], r[2], a, rng.chance(.3) ? WHITE : tint);
  if (rng.chance(.5)) towel(m, ...((p) => [p[0], p[2]])(P(rng.pick([-1.9, 1.9]), 0, .3)), Y + .02, rng);
}
/** A striped towel, and what lies on it. */
export function towel(m, x, z, y, rng) {
  const P = turn(x, z, rng.range(-.5, .5)),
    c = rng.pick(CLOTH),
    flat = (r0, f0, r1, f1, t, h) => m.quad(P(r0, y + h, f1), P(r1, y + h, f1), P(r1, y + h, f0), P(r0, y + h, f0), 'paint', t);
  flat(-.42, -.88, .42, .88, c, .004);
  for (let k = 0; k < 4; k++) flat(-.42, -.72 + k * .42, .42, -.6 + k * .42, WHITE, .008);
  if (rng.chance(.6)) {
    slab(m, P, .55, y, -.7, .85, y + .22, -.45, 'planks', '#d9b77c');
    slab(m, P, .57, y + .22, -.59, .83, y + .33, -.56, 'planks', '#c9a266');
  } /* a straw bag */ else {
    const b = P(.62, 0, -.3);
    m.turned(
      b[0],
      b[2],
      [
        [0, 0],
        [.07, .02],
        [.11, .07],
        [.13, .13],
        [.11, .19],
        [.07, .24],
        [0, .26],
      ],
      'paint',
      rng.pick(CLOTH),
      8,
      y,
    );
  } /* a ball */
}
/** A keep of wet sand with four towers and a moat, and the bucket that made it. */
export function castle(m, x, z, y, rng) {
  const s = rng.range(.8, 1.1),
    P = turn(x, z, rng.range(0, 1.5)),
    tub = (r, f, w, h) => {
      const p = P(r * s, 0, f * s);
      m.turned(
        p[0],
        p[2],
        [
          [w * 1.15, 0],
          [w, h * .9],
          [w * .94, h],
          [0, h],
        ],
        'concrete',
        WET,
        8,
        y,
      );
    };
  m.turned(
    x,
    z,
    [
      [.98 * s, .012],
      [.7 * s, .03],
      [.62 * s, .1],
      [.5 * s, .13],
      [0, .14],
    ],
    'concrete',
    shade(WET, .92),
    12,
    y,
  );
  for (const [r, f] of [
    [-.32, -.32],
    [.32, -.32],
    [-.32, .32],
    [.32, .32],
  ])
    tub(r, f, .12, .36);
  tub(0, 0, .17, .5);
  const c = P(0, 0, 0),
    b = P(.95, 0, .5);
  m.bar([c[0], y + .5, c[2]], [c[0], y + .74, c[2]], .012, 'planks', '#8a7258');
  m.tri([c[0], y + .74, c[2]], [c[0], y + .62, c[2]], [c[0] + .16, y + .68, c[2]], 'paint', '#d8584a');
  m.tri([c[0], y + .62, c[2]], [c[0], y + .74, c[2]], [c[0] + .16, y + .68, c[2]], 'paint', '#d8584a');
  m.turned(
    b[0],
    b[2],
    [
      [.08, 0],
      [.11, .19],
      [.12, .2],
      [.1, .19],
      [.08, .04],
      [0, .04],
    ],
    'paint',
    rng.pick(CLOTH),
    10,
    y,
  );
}
/** The volleyball court: two posts, a net at 2.4 metres with a white tape, and a rope laid on the sand for the lines. */
export function net(m, x, z) {
  const W = 4.6,
    lo = Y + 1.45,
    hi = Y + 2.4;
  for (const s of [-1, 1])
    m.hold('net', x + (s * W) / 2, z, 0, () => {
      /* in two halves, as the rules want nothing solid this long */
      {
        m.turned(
          x + s * W,
          z,
          [
            [.06, 0],
            [.05, 2.5],
            [0, 2.52],
          ],
          'planks',
          '#d8c8a4',
          8,
          Y,
        );
        m.turned(
          x + s * W,
          z,
          [
            [.11, 0],
            [.11, 1.5],
          ],
          'paint',
          '#3f86b4',
          8,
          Y,
        );
      }
      for (const y of [lo, hi])
        m.box(Math.min(x, x + s * W), y - .035, z - .008, Math.max(x, x + s * W), y + .035, z + .008, 'paint', WHITE, '');
      for (let k = 1; k < 7; k++) {
        const y = lo + ((hi - lo) * k) / 7;
        m.bar([x, y, z], [x + s * W, y, z], .009, 'iron', '#3a3a38');
      }
      for (let k = s < 0 ? 0 : 1; k < 31; k++) {
        const u = x + (s * k * W) / 31;
        m.bar([u, lo, z], [u, hi, z], .009, 'iron', '#3a3a38');
      }
    });
  for (const f of [-1, 1]) {
    m.box(x - 4, Y + .01, z + f * 7.5 - .025, x + 4, Y + .03, z + f * 7.5 + .025, 'paint', '#3f86b4');
    m.box(x + f * 4 - .025, Y + .01, z - 7.5, x + f * 4 + .025, Y + .03, z + 7.5, 'paint', '#3f86b4');
  }
  m.turned(
    x + 2.2,
    z + 3.1,
    [
      [0, 0],
      [.06, .015],
      [.1, .06],
      [.115, .115],
      [.1, .17],
      [.06, .215],
      [0, .23],
    ],
    'paint',
    WHITE,
    10,
    Y + .01,
  );
}
/** A rowing boat turned over on the sand, planked and painted, its keel to the sky. */
export function dinghy(m, x, z, a, tint, y) {
  const P = turn(x, z, a),
    N = 8,
    rib = [
      [-1, .02],
      [-.9, .3],
      [-.55, .46],
      [0, .52],
      [.55, .46],
      [.9, .3],
      [1, .02],
    ],
    at = (k, [r, h]) => {
      const t = k / N,
        w = .68 * Math.min(1, .72 + t * .9) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - .45) / .56) ** 2.2)),
        rise = Math.max(0, t - .6) ** 2 * .5;
      return P(r * w, y + h * (1 - rise) + .01, -1.65 + t * 3.4);
    };
  m.hold('dinghy', x, z, a, () => {
    for (let k = 0; k < N; k++)
      for (let q = 0; q < 6; q++)
        m.quad(
          at(k, rib[q + 1]),
          at(k, rib[q]),
          at(k + 1, rib[q]),
          at(k + 1, rib[q + 1]),
          'planks',
          q === 0 || q === 5 ? shade(WHITE, .92) : q % 2 ? tint : shade(tint, .92),
        );
    for (let q = 1; q < 5; q++) m.tri(at(0, rib[0]), at(0, rib[q]), at(0, rib[q + 1]), 'planks', '#a8845c');
    m.tri(at(0, rib[0]), at(0, rib[5]), at(0, rib[6]), 'planks', '#a8845c'); /* the transom */
    for (let k = 0; k < N - 1; k++) m.bar(at(k, [0, .55]), at(k + 1, [0, .55]), .05, 'planks', '#8a6a48');
  });
  const o = P(1.05, 0, .2),
    e = P(1.2, 0, -1.9);
  m.bar([o[0], y + .03, o[2]], [e[0], y + .03, e[2]], .045, 'planks', '#c9a67c'); /* an oar beside it */
}
/** A tuft of the tall pale grass that grows at the back of a beach, on its own small heap of sand. */
export function dune(m, x, z, y, rng) {
  m.turned(
    x,
    z,
    [
      [.75, 0],
      [.45, .07],
      [0, .11],
    ],
    'concrete',
    '#e6d7b0',
    9,
    y,
  );
  for (let k = 0; k < 7; k++) m.sprig([x + rng.range(-.42, .42), y + .05, z + rng.range(-.34, .34)], rng.range(.2, .38));
}
/** Weed, shells and driftwood along the last high-water mark. */
export function wrack(m, x0, x1, z, y, rng) {
  for (let x = x0; x < x1; x += rng.range(.12, .5)) {
    const d = Math.sin(x * .31) * .35 + rng.range(-.12, .12),
      h = y + .012 - d * .0957,
      f = z + d;
    if (rng.chance(.14)) {
      const s = rng.range(.025, .05);
      m.turned(
        x,
        f,
        [
          [s, 0],
          [s * .8, s * .5],
          [0, s * .7],
        ],
        'paint',
        rng.pick(['#f0e4d4', '#d8b8a0', '#c8c4bc']),
        6,
        h - .01,
      );
      continue;
    } /* a shell */
    for (let n = 0; n < 4; n++) {
      let a = rng.range(-1, 1) + (n % 2) * 3.14,
        u = x + rng.range(-.16, .16),
        v = f + rng.range(-.07, .07);
      const t = rng.pick(['#3a3a1e', '#4c4a24', '#5a4a2a', '#2f331c']);
      for (let q = 0; q < 3; q++) {
        const w = .016 * (1 - q * .28),
          l = rng.range(.05, .1),
          u1 = u + Math.cos(a) * l,
          v1 = v + Math.sin(a) * l * .6;
        m.quad([u - w, h, v + w], [u + w, h, v + w], [u1 + w, h, v1 - w], [u1 - w, h, v1 - w], 'paint', t);
        m.quad([u1 - w, h, v1 - w], [u1 + w, h, v1 - w], [u + w, h, v + w], [u - w, h, v + w], 'paint', t);
        u = u1;
        v = v1;
        a += rng.range(-.9, .9);
      }
    }
  }
  for (let k = 0; k < 2; k++) {
    const x = rng.range(x0 + 2, x1 - 2),
      a = rng.range(-.5, .5),
      l = rng.range(.4, .9);
    m.bar([x - l, y + .05, z - .5 + a * l], [x + l, y + .07, z - .5 - a * l], .07, 'bark', '#c4b8a4');
  }
}
