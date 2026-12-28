// The buildings in the hills: the farmhouses, the barns with their silos, the cabins in the woods, and the hay in the paddocks.
// They stand on the footprints of core/land.js. Drawn plainly from far away, with their boards, frames and gutters close by.
import { landAt, padY } from '../core/land.js';
import { shade } from './mesh.js';

const WHITE = '#f1ece0';
/** The four walls, each seen straight on from outside: u to the right along it, y up from the yard, o out from the wall. */
function sides([x0, z0, x1, z1], base) {
  return [
    [x0, z1, 1, 0, 0, 1, x1 - x0],
    [x1, z1, 0, -1, 1, 0, z1 - z0],
    [x1, z0, -1, 0, 0, -1, x1 - x0],
    [x0, z0, 0, 1, -1, 0, z1 - z0],
  ].map(([ox, oz, dx, dz, nx, nz, L]) => ({
    L,
    nx,
    nz,
    P: (u, y, o = 0) => [ox + dx * u + nx * o, base + y, oz + dz * u + nz * o],
  }));
}
/** Something flat on a wall, standing out from it by `o`: its face and its four edges. */
function plate(m, S, u0, y0, u1, y1, o, mat, tint, from = 0) {
  const P = S.P,
    a = P(u0, y0, o),
    b = P(u1, y0, o),
    c = P(u1, y1, o),
    d = P(u0, y1, o),
    e = P(u0, y0, from),
    f = P(u1, y0, from),
    g = P(u1, y1, from),
    h = P(u0, y1, from);
  m.quad(a, b, c, d, mat, tint);
  m.quad(d, c, g, h, mat, tint);
  m.quad(e, f, b, a, mat, shade(tint, .8));
  m.quad(b, f, g, c, mat, tint);
  m.quad(e, a, d, h, mat, tint);
}
/** A board from one point of a wall to another, for braces. */
const brace = (m, S, u0, y0, u1, y1, o, w, tint) => m.bar(S.P(u0, y0, o), S.P(u1, y1, o), w, 'planks', tint);
/** A sash window with its frame, sill and bars; shutters if a colour is given for them. */
function window(m, g, S, u, y, w, h, seed, shutter = null) {
  const a = u - w / 2,
    b = u + w / 2;
  g.quad(S.P(a, y, .02), S.P(b, y, .02), S.P(b, y + h, .02), S.P(a, y + h, .02), S.nx, S.nz, 0, seed);
  for (const [p, q, r, s] of [
    [a - .11, y - .02, a, y + h + .02],
    [b, y - .02, b + .11, y + h + .02],
    [a - .15, y + h, b + .15, y + h + .15],
  ])
    plate(m, S, p, q, r, s, .07, 'paint', WHITE);
  plate(m, S, a - .17, y - .1, b + .17, y, .14, 'paint', WHITE);
  plate(m, S, a, y + h / 2 - .03, b, y + h / 2 + .03, .05, 'paint', WHITE);
  plate(m, S, u - .02, y, u + .02, y + h, .045, 'paint', WHITE);
  if (shutter)
    for (const s of [a - .12 - w * .46, b + .12]) {
      plate(m, S, s, y - .02, s + w * .46, y + h + .02, .05, 'planks', shutter);
      for (let k = 1; k < 9; k++) {
        const v = y + (h * k) / 9;
        m.quad(
          S.P(s + .05, v, .053),
          S.P(s + w * .46 - .05, v, .053),
          S.P(s + w * .46 - .05, v + .025, .053),
          S.P(s + .05, v + .025, .053),
          'planks',
          shade(shutter, .6),
        );
      }
    }
}
/** Clapboards or battens: the shadow line of every board. `end(y)` is how far in the gable has come at that height. */
const lines = (m, S, y0, y1, gap, tint, inset = () => 0) => {
  for (let y = y0; y < y1; y += gap) {
    const e = inset(y);
    if (S.L - 2 * e > .2)
      m.quad(S.P(e, y, .006), S.P(S.L - e, y, .006), S.P(S.L - e, y + .022, .006), S.P(e, y + .022, .006), 'planks', tint);
  }
};
/** A slab of roof between two edges, with its underside and a white board along the eave. */
function pitch(m, a, b, c, d, mat, tint, trim = true) {
  m.quad(a, b, c, d, mat, tint);
  const lo = (p) => [p[0], p[1] - .12, p[2]];
  m.quad(lo(d), lo(c), lo(b), lo(a), 'planks', '#8a7660');
  if (trim) {
    m.bar([a[0], a[1] - .07, a[2]], [b[0], b[1] - .07, b[2]], .13, 'paint', WHITE);
    m.bar([a[0], a[1] - .07, a[2]], [d[0], d[1] - .07, d[2]], .13, 'paint', WHITE);
    m.bar([b[0], b[1] - .07, b[2]], [c[0], c[1] - .07, c[2]], .13, 'paint', WHITE);
  }
}

/** A gambrel barn, its gable to the yard: boards and battens, a stone foot, sliding doors, a hayloft with its hoist, a vent on the ridge. */
function barn(m, g, r, base, far) {
  const [x0, z0, x1, z1, h] = r,
    W = x1 - x0,
    cx = (x0 + x1) / 2,
    S = sides(r, base),
    eave = h * .58,
    knee = [W * .2, eave + W * .19],
    top = eave + W * .31,
    RED = '#9e3a2a',
    ROOF = '#6f7472',
    e = .55;
  const outline = [[0, eave], knee, [W / 2, top], [W - knee[0], knee[1]], [W, eave]];
  m.box(x0, base - 1, z0, x1, base + eave, z1, 'planks', RED);
  for (const s of [0, 2]) {
    const P = S[s].P;
    m.quad(P(0, eave), P(W, eave), P(W - knee[0], knee[1]), P(knee[0], knee[1]), 'planks', RED);
    m.tri(P(knee[0], knee[1]), P(W - knee[0], knee[1]), P(W / 2, top), 'planks', RED);
  }
  const at = (u, y, z) => [x0 + u, base + y, z],
    zf = z1 + e,
    zb = z0 - e,
    out = [[-.35, eave - .25], knee, [W / 2, top], [W - knee[0], knee[1]], [W + .35, eave - .25]].map(([u, y]) => [
      u,
      y + .07,
    ]);
  for (let k = 0; k < 4; k++) {
    const [u, y] = out[k],
      [v, w] = out[k + 1];
    pitch(
      m,
      k < 2 ? at(u, y, zb) : at(v, w, zf),
      k < 2 ? at(u, y, zf) : at(v, w, zb),
      k < 2 ? at(v, w, zf) : at(u, y, zb),
      k < 2 ? at(v, w, zb) : at(u, y, zf),
      'metal',
      ROOF,
      !far && (k === 0 || k === 3),
    );
  }
  if (far) {
    plate(m, S[0], W / 2 - 2.6, 0, W / 2 + 2.6, 4.2, .05, 'planks', '#7a2a20');
    return;
  }
  const roofAt = (u) => {
    const v = Math.min(u, W - u);
    return v < knee[0]
      ? eave + ((knee[1] - eave) * v) / knee[0]
      : knee[1] + ((top - knee[1]) * (v - knee[0])) / (W / 2 - knee[0]);
  };
  for (const [s, side] of S.entries()) {
    for (let u = .45; u < side.L - .2; u += .45) {
      const y = s % 2 ? eave : roofAt(u) - .1;
      m.quad(
        side.P(u - .025, .5, .012),
        side.P(u + .025, .5, .012),
        side.P(u + .025, y, .012),
        side.P(u - .025, y, .012),
        'planks',
        shade(RED, .72),
      );
    }
    plate(m, side, -.05, -1, side.L + .05, .5, .06, 'stone', '#a29a8a');
    plate(m, side, -.05, .5, .17, eave, .05, 'paint', WHITE);
    plate(m, side, side.L - .17, .5, side.L + .05, eave, .05, 'paint', WHITE);
  }
  for (const s of [0, 2])
    for (let k = 0; k < 4; k++) {
      const [a, b] = [outline[k], outline[k + 1]];
      m.bar(S[s].P(a[0], a[1] - .1, e), S[s].P(b[0], b[1] - .1, e), .2, 'paint', WHITE);
    } /* bargeboards */
  const F = S[0],
    D = '#86301f',
    mid = W / 2;
  plate(m, F, mid - 2.95, 4.15, mid + 2.95, 4.4, .16, 'iron', '#2c2c2a');
  for (const [a, b] of [
    [mid - 2.6, mid - .02],
    [mid + .02, mid + 2.6],
  ]) {
    plate(m, F, a, .06, b, 4.15, .1, 'planks', D);
    for (const [p, q, u, v] of [
      [a, .06, b, .26],
      [a, 3.95, b, 4.15],
      [a, 2, b, 2.2],
      [a, .06, a + .2, 4.15],
      [b - .2, .06, b, 4.15],
    ])
      plate(m, F, p, q, u, v, .14, 'paint', WHITE, .1);
    brace(m, F, a + .1, .16, b - .1, 2.1, .12, .15, WHITE);
    brace(m, F, a + .1, 4.05, b - .1, 2.1, .12, .15, WHITE);
  }
  const ly = eave + .5;
  plate(m, F, mid - 1.1, ly, mid + 1.1, ly + 2, .08, 'planks', D);
  for (const [p, q, u, v] of [
    [-1.25, -.15, 1.25, 0],
    [-1.25, 2, 1.25, 2.15],
    [-1.25, 0, -1.1, 2],
    [1.1, 0, 1.25, 2],
    [-.06, 0, .06, 2],
  ])
    plate(m, F, mid + p, ly + q, mid + u, ly + v, .13, 'paint', WHITE);
  brace(m, F, mid - 1.05, ly + .05, mid - .05, ly + 1.95, .1, .1, WHITE);
  brace(m, F, mid + 1.05, ly + .05, mid + .05, ly + 1.95, .1, .1, WHITE);
  {
    const b = top - .55,
      q = F.P(mid, b, 1.7),
      y = ly + 2.6;
    m.bar(F.P(mid, b, -.2), q, .17, 'planks', '#5a4632');
    m.bar([q[0], q[1] - .1, q[2] - .12], [q[0], base + y, q[2] - .12], .03, 'iron', '#c9b58a');
    m.box(q[0] - .06, base + y - .24, q[2] - .18, q[0] + .06, base + y, q[2] - .06, 'iron', '#2c2c2a', '');
  } /* the hoist */
  for (const u of [mid - 5.4, mid + 5.4]) window(m, g, F, u, 1.6, 1.1, 1.2, u * .07);
  for (const s of [1, 3]) for (let k = 1; k < 5; k++) window(m, g, S[s], (S[s].L * k) / 5, 1.8, .95, 1, k * .19 + s);
  for (const u of [mid - 4, mid, mid + 4]) window(m, g, S[2], u, 1.8, .95, 1, u * .03);
  const cz = (z0 + z1) / 2,
    ry = base + top;
  m.box(cx - .75, ry - .3, cz - .75, cx + .75, ry + 1.15, cz + .75, 'planks', WHITE);
  for (let k = 0; k < 5; k++)
    m.box(cx - .77, ry + .3 + k * .15, cz - .55, cx + .77, ry + .34 + k * .15, cz + .55, 'iron', '#5a5a56', '');
  m.turned(
    cx,
    cz,
    [
      [1.25, ry + 1.1],
      [0, ry + 1.95],
    ],
    'metal',
    ROOF,
    4,
  );
  m.bar([cx, ry + 1.8, cz], [cx, ry + 2.9, cz], .045, 'iron', '#2c2c2a');
  m.bar([cx - .5, ry + 2.65, cz], [cx + .5, ry + 2.65, cz], .05, 'iron', '#2c2c2a');
  m.tri([cx - .5, ry + 2.45, cz], [cx - .5, ry + 2.85, cz], [cx - .15, ry + 2.65, cz], 'iron', '#2c2c2a');
  m.tri([cx - .5, ry + 2.85, cz], [cx - .5, ry + 2.45, cz], [cx - .15, ry + 2.65, cz], 'iron', '#2c2c2a');
}
/** Hoops round it, a caged ladder up one side, a domed cap. */
function silo(m, r, base, far) {
  const [x0, z0, x1, z1, h] = r,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    rings = [[3, -1]];
  if (far) {
    m.turned(
      cx,
      cz,
      [
        [3, -1],
        [3, h],
        [2.6, h + 1.2],
        [0, h + 2],
      ],
      'metal',
      '#c8ccc8',
      10,
      base,
    );
    return;
  }
  for (let y = .6; y < h; y += 1.3) rings.push([2.95, y], [3.02, y + .02], [3.02, y + .1], [2.95, y + .12]);
  rings.push(
    [2.95, h],
    [3.12, h + .02],
    [3.1, h + .12],
    [2.75, h + 1],
    [1.9, h + 1.8],
    [.5, h + 2.3],
    [.45, h + 2.6],
    [0, h + 2.75],
  );
  m.turned(cx, cz, rings, 'metal', '#c4c9c6', 24, base);
  for (const s of [-.22, .22])
    m.bar([cx + s, base + .3, z1 + .16], [cx + s, base + h + .4, z1 + .16], .05, 'iron', '#5a5e5c');
  for (let y = .5; y < h + .3; y += .34)
    m.bar([cx - .22, base + y, z1 + .16], [cx + .22, base + y, z1 + .16], .035, 'iron', '#5a5e5c');
  for (let y = 2.6; y < h; y += 1.3) {
    let p = null;
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI,
        q = [cx - Math.cos(a) * .4, base + y, z1 + .12 + Math.sin(a) * .62];
      if (p) m.bar(p, q, .035, 'iron', '#5a5e5c');
      p = q;
    }
  }
}
/** Two storeys of white boards with shuttered windows, a porch across the front and a brick chimney. */
function farmhouse(m, g, r, base, far) {
  const [x0, z0, x1, z1, h] = r,
    W = x1 - x0,
    D = z1 - z0,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    S = sides(r, base),
    ridge = h + D * .36,
    TINT = '#efe8d8',
    ROOF = '#6d7680',
    e = .5,
    slope = (ridge - h) / (D / 2),
    GREEN = '#3f5a4a';
  m.box(x0, base - 1, z0, x1, base + h, z1, 'planks', TINT);
  for (const s of [1, 3]) m.tri(S[s].P(0, h), S[s].P(D, h), S[s].P(D / 2, ridge), 'planks', TINT);
  const lo = h - e * slope + .06;
  pitch(
    m,
    [x0 - e, base + lo, z1 + e],
    [x1 + e, base + lo, z1 + e],
    [x1 + e, base + ridge + .06, cz],
    [x0 - e, base + ridge + .06, cz],
    'slate',
    ROOF,
    !far,
  );
  pitch(
    m,
    [x1 + e, base + lo, z0 - e],
    [x0 - e, base + lo, z0 - e],
    [x0 - e, base + ridge + .06, cz],
    [x1 + e, base + ridge + .06, cz],
    'slate',
    ROOF,
    !far,
  );
  m.box(x1 - 3.4, base + h, cz - .55, x1 - 2.3, base + ridge + 1.3, cz + .55, 'brick', '#c9a090');
  m.box(x1 - 3.5, base + ridge + 1.3, cz - .65, x1 - 2.2, base + ridge + 1.45, cz + .65, 'stone', '#b8b0a2', '');
  const py = 3.05;
  pitch(
    m,
    [x0 - .3, base + py, z1 + 2.55],
    [x1 + .3, base + py, z1 + 2.55],
    [x1 + .3, base + py + .75, z1],
    [x0 - .3, base + py + .75, z1],
    'slate',
    ROOF,
    !far,
  );
  m.box(x0 - .15, base, z1, x1 + .15, base + .3, z1 + 2.3, 'planks', '#a8947a');
  if (far) {
    for (const u of [.2, .5, .8])
      for (const y of [1, 4.6])
        if (y > 2 || u !== .5)
          g.quad(
            S[0].P(W * u - .6, y, .03),
            S[0].P(W * u + .6, y, .03),
            S[0].P(W * u + .6, y + 1.5, .03),
            S[0].P(W * u - .6, y + 1.5, .03),
            0,
            1,
            0,
            u,
          );
    return;
  }
  for (const [s, side] of S.entries()) {
    lines(
      m,
      side,
      .7,
      s % 2 ? ridge - .2 : h,
      .2,
      shade(TINT, .74),
      s % 2 ? (y) => Math.max(0, (y - h) / slope + .05) : undefined,
    );
    plate(m, side, -.03, -1, side.L + .03, .55, .05, 'stone', '#a29a8a');
    plate(m, side, -.04, .55, .16, h, .05, 'paint', WHITE);
    plate(m, side, side.L - .16, .55, side.L + .04, h, .05, 'paint', WHITE);
  }
  const F = S[0];
  for (let q = x0 - .1; q < x1 + .1; q += .16)
    m.box(q, base + .3, z1 + .02, q + .012, base + .304, z1 + 2.3, 'planks', '#6f604c', '');
  const posts = [0, .27, .42, .58, .73, 1];
  for (const t of posts) {
    const x = x0 + .05 + (W - .1) * t;
    m.box(x - .09, base + .3, z1 + 2.08, x + .09, base + py - .05, z1 + 2.26, 'paint', WHITE);
    m.box(x - .13, base + py - .22, z1 + 2.04, x + .13, base + py - .05, z1 + 2.3, 'paint', WHITE);
    m.box(x - .13, base + .3, z1 + 2.04, x + .13, base + .5, z1 + 2.3, 'paint', WHITE);
  }
  for (const [a, b] of [
    [0, .27],
    [.27, .42],
    [.58, .73],
    [.73, 1],
  ]) {
    const p = x0 + .05 + (W - .1) * a,
      q = x0 + .05 + (W - .1) * b;
    for (const y of [.42, 1.1]) m.box(p, base + y, z1 + 2.13, q, base + y + .06, z1 + 2.21, 'paint', WHITE, '');
    for (let x = p + .22; x < q - .1; x += .2)
      m.box(x - .018, base + .46, z1 + 2.15, x + .018, base + 1.1, z1 + 2.19, 'paint', WHITE);
  }
  for (let k = 0; k < 2; k++)
    m.box(cx - 1.1, base - .3, z1 + 2.3 + k * .3, cx + 1.1, base + .2 - k * .13, z1 + 2.6 + k * .3, 'planks', '#a8947a');
  plate(m, F, W / 2 - .72, .3, W / 2 + .72, 2.62, .08, 'paint', WHITE);
  plate(m, F, W / 2 - .52, .32, W / 2 + .52, 2.42, .1, 'planks', GREEN);
  for (const [a, b] of [
    [.5, 1.15],
    [1.3, 2.25],
  ])
    for (const s of [-.42, .06]) plate(m, F, W / 2 + s, a, W / 2 + s + .36, b, .115, 'planks', shade(GREEN, .82));
  {
    const k = F.P(W / 2 + .42, 1.25, .16);
    m.turned(
      k[0],
      k[2],
      [
        [0, 1.21],
        [.035, 1.23],
        [.035, 1.27],
        [0, 1.29],
      ],
      'iron',
      '#c9a43a',
      8,
      base,
    );
  }
  for (const u of [.13, .3, .7, .87]) window(m, g, F, W * u, 1, 1.05, 1.6, u, GREEN);
  for (const u of [.13, .3, .5, .7, .87]) window(m, g, F, W * u, 4.7, 1.05, 1.5, u + .5, GREEN);
  for (const s of [1, 3])
    for (const u of [.2, .5, .8]) for (const y of [1, 4.7]) window(m, g, S[s], D * u, y, 1.05, 1.5, u + y + s, GREEN);
  for (const s of [1, 3]) window(m, g, S[s], D / 2, h + .5, .7, .9, s * .31);
  for (const u of [.15, .38, .85]) for (const y of [1, 4.7]) window(m, g, S[2], W * u, y, 1.05, 1.5, u + y, GREEN);
  plate(m, S[2], W * .62 - .6, .1, W * .62 + .6, 2.4, .07, 'paint', WHITE);
  plate(m, S[2], W * .62 - .46, .1, W * .62 + .46, 2.25, .09, 'planks', GREEN);
  for (const [x, z] of [
    [x0 + .4, z1 + 2.35],
    [x1 - .4, z1 + 2.35],
  ])
    m.turned(
      x,
      z - .1,
      [
        [.05, .3],
        [.05, py - .1],
      ],
      'metal',
      '#d8d4ca',
      6,
      base,
    ); /* downpipes */
}
/** Logs notched at the corners, a stone chimney, a low roof over the door, and wood stacked for the winter. */
function cabin(m, g, r, base, far) {
  const [x0, z0, x1, z1, h] = r,
    W = x1 - x0,
    D = z1 - z0,
    cz = (z0 + z1) / 2,
    S = sides(r, base),
    eave = Math.min(h, 3.1),
    ridge = eave + D * .36,
    LOG = '#8c6d4e',
    slope = (ridge - eave) / (D / 2),
    e = .7;
  m.box(x0, base - 1, z0, x1, base + eave, z1, 'bark', '#5f4a36');
  for (const s of [1, 3]) m.tri(S[s].P(0, eave), S[s].P(D, eave), S[s].P(D / 2, ridge), 'bark', LOG);
  const lo = eave - e * slope + .16;
  pitch(
    m,
    [x0 - e, base + lo, z1 + e],
    [x1 + e, base + lo, z1 + e],
    [x1 + e, base + ridge + .16, cz],
    [x0 - e, base + ridge + .16, cz],
    'slate',
    '#6a6258',
    false,
  );
  pitch(
    m,
    [x1 + e, base + lo, z0 - e],
    [x0 - e, base + lo, z0 - e],
    [x0 - e, base + ridge + .16, cz],
    [x1 + e, base + ridge + .16, cz],
    'slate',
    '#6a6258',
    false,
  );
  if (far) return;
  const n = Math.floor(eave / .27);
  for (let k = 0; k < n; k++) {
    const y = base + .14 + k * .27,
      t = shade(LOG, .86 + ((k * 7) % 5) * .07);
    for (const z of [z0, z1]) m.bar([x0 - .3, y, z], [x1 + .3, y, z], .25, 'bark', t);
    for (const x of [x0, x1]) m.bar([x, y + .13, z0 - .3], [x, y + .13, z1 + .3], .25, 'bark', shade(t, .94));
  }
  for (const s of [1, 3])
    for (let y = eave + .1; y < ridge - .3; y += .27) {
      const i = (y - eave) / slope + .15;
      m.bar(S[s].P(i, y, .02), S[s].P(D - i, y, .02), .24, 'bark', LOG);
    }
  const F = S[0],
    open = (S0, u, y, w, hh) => {
      plate(m, S0, u - w / 2 - .14, y - .14, u + w / 2 + .14, y + hh + .14, .17, 'planks', '#6b533b');
      g.quad(
        S0.P(u - w / 2, y, .19),
        S0.P(u + w / 2, y, .19),
        S0.P(u + w / 2, y + hh, .19),
        S0.P(u - w / 2, y + hh, .19),
        S0.nx,
        S0.nz,
        0,
        u * .17 + y,
      );
      plate(m, S0, u - .025, y, u + .025, y + hh, .21, 'planks', '#4a3a2a', .19);
      plate(m, S0, u - w / 2, y + hh / 2 - .025, u + w / 2, y + hh / 2 + .025, .21, 'planks', '#4a3a2a', .19);
    };
  plate(m, F, W / 2 - .7, 0, W / 2 + .7, 2.3, .17, 'planks', '#6b533b');
  plate(m, F, W / 2 - .52, .05, W / 2 + .52, 2.14, .2, 'planks', '#4d5b46');
  for (const y of [.35, 1.7]) plate(m, F, W / 2 - .5, y, W / 2 + .5, y + .14, .235, 'planks', '#3c4837', .2);
  plate(m, F, W / 2 + .34, 1, W / 2 + .42, 1.16, .26, 'iron', '#2c2c2a', .2);
  open(F, W * .2, 1, 1, 1);
  open(F, W * .8, 1, 1, 1);
  open(S[1], D * .7, 1, .9, 1);
  open(S[2], W * .5, 1, 1, 1);
  m.box(x0 - .75, base - 1, cz - .85, x0 + .1, base + eave, cz + .85, 'stone', '#8f887c');
  m.box(x0 - .6, base + eave, cz - .55, x0 + .1, base + ridge + 1, cz + .55, 'stone', '#8f887c');
  m.box(x0 - .7, base + ridge + 1, cz - .65, x0 + .2, base + ridge + 1.15, cz + .65, 'stone', '#a39c90', '');
  m.box(W / 2 + x0 - .9, base - .2, z1 + .15, W / 2 + x0 + .9, base + .1, z1 + .95, 'stone', '#9a9286'); /* a stone step */
  for (let k = 0; k < 6; k++)
    for (let q = 0; q < 14 - (k % 2); q++) {
      const z = z0 + .5 + q * .2 + (k % 2) * .1,
        y = base + .1 + k * .175;
      m.bar([x1 + .18, y, z], [x1 + .62, y, z], .17, 'bark', shade('#a07c56', .8 + ((q * 5 + k * 3) % 7) * .06));
    } /* the wood pile */
}
export function rural(m, g, r, far) {
  const base = padY(r),
    kind = r[5];
  if (kind === 'silo') silo(m, r, base, far);
  else ({ barn, farmhouse, cabin })[kind](m, g, r, base, far);
}

/** Round bales of hay left where the baler dropped them. */
export function bales(m, [x0, z0, x1, z1], n, rng) {
  for (let k = 0; k < n; k++) {
    const x = x0 + 5 + ((x1 - x0 - 10) * (k + rng.range(.2, .8))) / n,
      z = rng.range(z0 + 4, z1 - 4),
      a = rng.range(0, 3.14),
      y = landAt(x, z) + .62,
      S = Math.sin(a),
      C = Math.cos(a),
      R = .68,
      L = .62,
      N = 16,
      at = (t, f, q = R) => [x + S * f + C * Math.sin(t) * q, y + Math.cos(t) * q, z + C * f - S * Math.sin(t) * q];
    m.hold('bale', x, z, a, () => {
      for (let i = 0; i < N; i++) {
        const t = (i / N) * 6.2832,
          u = ((i + 1) / N) * 6.2832;
        m.quad(at(t, L), at(u, L), at(u, -L), at(t, -L), 'bark', i % 2 ? '#c8a75c' : '#bd9b52');
        for (const [q, w, c] of [
          [R, .5, '#d9bd78'],
          [.5, .3, '#c4a35a'],
          [.3, 0, '#d3b56c'],
        ]) {
          m.quad(at(u, L, q), at(t, L, q), at(t, L, w), at(u, L, w), 'concrete', c);
          m.quad(at(t, -L, q), at(u, -L, q), at(u, -L, w), at(t, -L, w), 'concrete', c);
        }
      }
    });
  }
}
