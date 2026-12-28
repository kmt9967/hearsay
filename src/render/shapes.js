// What gives each building an outline of its own: upper floors that step back, bay windows, turrets on corners, stepped gables
// over the street, plant and masts on the roof. All of it stands above head height or on top, so the walls at street level,
// which the rules know, stay where they were. Chosen by the building's own number: the same house is the same near and far.
import { shade } from './mesh.js';

const lone = (n) => {
  const t = Math.sin(n * 91.7 + 13.3) * 43758.5453;
  return t - Math.floor(t);
};
/** What a building has: `tiers` floors that step back (from the body up), `bays` on its street walls, a `turret` at a corner,
 *  a `gable` over the street, a `crown` of plant on the roof. `streets` are the names of its walls on a pavement. */
export function shapeOf(h, s, floors, streets) {
  const n = h.seed ?? 0,
    r = lone(n),
    q = lone(n + 500),
    W = h.x1 - h.x0,
    D = h.z1 - h.z0,
    thin = Math.min(W, D),
    out = {};
  if (h.place) return out;
  if (h.kind === 'office' && floors > 5) {
    out.tiers = r < .4 ? [2, 2] : r < .72 ? [3] : [];
    out.crown = r >= .72 || q < .5;
  } else if (h.kind === 'hotel') {
    out.tiers = [2, 2];
    out.crown = true;
  } else if (h.kind === 'beachhotel') out.tiers = [1];
  else if (h.kind === 'condo' && floors > 3) out.tiers = r < .5 ? [1] : [1, 1];
  else if (h.kind === 'apartment') {
    if (r < .45 && floors > 4) out.tiers = [1];
    else out.gable = true;
    out.bays = q < .65;
  } else if (h.kind === 'townhouse') {
    out.bays = r < .6;
    out.gable = r > .72;
  } else if (h.kind === 'detached') {
    if (!h.home && q < .5) out.turret = true;
  } else if (!h.kind && streets.length) {
    const corner = streets.length > 1 && s.win !== 'works',
      d = h.district;
    if (corner && d !== 'docks' && r < .5) out.turret = true;
    if (['terraces', 'market', 'hill'].includes(d) && q < .55 && s.win !== 'shutter') out.bays = true;
    if (['market', 'terraces', 'docks'].includes(d) && r > .42 && !out.turret) out.gable = true;
  }
  if (out.tiers) {
    out.inset = Math.min(2.4, thin * .15);
    out.tiers = out.tiers.filter((_, k) => thin - out.inset * 2 * (k + 1) > 4.5);
    if (!out.tiers.length) delete out.tiers;
  }
  return out;
}

/** A framed window lying flat on a facet. */
function light(F, a, y0, b, y1, paint, seed, far) {
  F.pane(a, y0, b, y1, .02, 0, seed);
  if (far) return;
  const e = .055;
  for (const [p, q, u, v] of [
    [a - e, y0 - e, b + e, y0 + .01],
    [a - e, y1 - .01, b + e, y1 + e],
    [a - e, y0, a + .01, y1],
    [b - .01, y0, b + e, y1],
    [a, (y0 + y1) / 2 - .025, b, (y0 + y1) / 2 + .025],
  ])
    F.flat(p, q, u, v, 'paint', paint, .045);
}
/** A bay window up the front, `w` wide, from the first floor to under the eaves: a splayed foot, three faces of glass on every
 *  floor, a small roof. `Side` is houses.js's wall. */
export function bayAt(Side, f, u, w, y0, floors, rise, top, s, rng, far) {
  const d = .62,
    a = u - w / 2,
    b = u + w / 2,
    k = .42,
    m = f.m,
    pts = [
      [a, 0],
      [a + k, d],
      [b - k, d],
      [b, 0],
    ],
    mat = s.wall === 'plaster' ? 'plaster' : 'planks',
    body = s.wall === 'plaster' ? shade(s.tint, 1.04) : s.trim,
    P = (p, y, o = 0) => f.at(p[0], y, p[1] + o),
    foot = y0 - .55;
  for (let n = 0; n < 3; n++) {
    const p = pts[n],
      q = pts[n + 1],
      A = P(p, 0),
      B = P(q, 0),
      L = Math.hypot(B[0] - A[0], B[2] - A[2]),
      F = new Side(m, f.g, A[0], A[2], (B[0] - A[0]) / L, (B[2] - A[2]) / L, L);
    F.flat(0, y0, L, top, mat, n === 1 ? body : shade(body, .93));
    m.quad(
      f.at(u + (p[0] - u) * .35, foot, .02),
      f.at(u + (q[0] - u) * .35, foot, .02),
      P(q, y0),
      P(p, y0),
      'paint',
      shade(s.trim, .8),
    ); // wall and splayed foot
    for (let r = 1; r < floors; r++) {
      const y = y0 + (r - 1) * rise,
        lo = y + .8,
        hi = Math.min(y + rise - .5, top - .35),
        e = n === 1 ? .1 : .09;
      if (hi - lo < .7) continue;
      if (n === 1) {
        const c = L / 2;
        light(F, e, lo, c - .05, hi, s.paint, rng.next(), far);
        light(F, c + .05, lo, L - e, hi, s.paint, rng.next(), far);
      } else light(F, e, lo, L - e, hi, s.paint, rng.next(), far);
      if (!far && r > 1) F.block(-.02, y - .06, L + .02, y + .08, 0, .07, 'paint', s.trim);
    }
    if (!far) {
      F.block(-.04, top - .12, L + .04, top, 0, .12, 'paint', s.trim);
      F.block(-.02, y0 - .02, L + .02, y0 + .12, 0, .06, 'paint', s.trim);
    }
    m.quad(
      P(p, top, n ? .1 : 0),
      P(q, top, n < 2 ? .1 : 0),
      f.at(u + (q[0] - u) * .6, top + .42, 0),
      f.at(u + (p[0] - u) * .6, top + .42, 0),
      'slate',
      '#aab0ba',
    );
  }
}
/** A turret hung on a corner from the first floor: eight sides, windows on the outer ones, a pointed roof with a finial.
 *  (x, z) is the corner, (ox, oz) which way is out. */
export function turretAt(Side, m, g, x, z, ox, oz, y0, floors, rise, top, s, rng, far) {
  const R = 1.55,
    cx = x - ox * .35,
    cz = z - oz * .35,
    up = top + 1.1,
    N = 8,
    at = (k) => [cx + Math.sin(((k + .5) / N) * 6.28318) * R, cz + Math.cos(((k + .5) / N) * 6.28318) * R],
    out = Math.atan2(ox, oz);
  m.turned(
    cx,
    cz,
    [
      [.25, y0 - 1.15],
      [.75, y0 - .7],
      [R * .96, y0 - .06],
      [R * .96, y0],
    ],
    'plaster',
    shade(s.trim, .85),
    8,
  );
  for (let k = 0; k < N; k++) {
    const A = at(k),
      B = at(k + 1),
      L = Math.hypot(B[0] - A[0], B[1] - A[1]),
      F = new Side(m, g, A[0], A[1], (B[0] - A[0]) / L, (B[1] - A[1]) / L, L),
      dir = ((k + 1) / N) * 6.28318,
      turn = Math.abs(((dir - out + 9.42478) % 6.28318) - 3.14159);
    const seen = turn < 1.7;
    F.flat(0, y0 - .02, L, up, s.wall, s.tint);
    if (!far) for (const y of [y0, up - .22]) F.block(-.03, y - .06, L + .03, y + .12, 0, .08, s.trimMat, s.trim);
    if (seen)
      for (let r = 1; r < floors; r++) {
        const y = y0 + (r - 1) * rise;
        light(F, .2, y + .8, L - .2, Math.min(y + rise - .4, up - .5), s.paint, rng.next(), far);
      }
  }
  m.turned(
    cx,
    cz,
    [
      [R + .28, up - .02],
      [R * .62, up + 1.25],
      [.12, up + 3],
      [0, up + 3.05],
    ],
    s.roof === 'tile' ? 'tile' : 'slate',
    s.roofTint,
    8,
  );
  if (!far)
    m.turned(
      cx,
      cz,
      [
        [.05, up + 2.95],
        [.03, up + 3.6],
        [.1, up + 3.68],
        [.1, up + 3.78],
        [0, up + 3.95],
      ],
      'iron',
      '#3a3d40',
      6,
    );
}
/** A gable standing up over the street, stepped or curved, with a round-topped window or a date stone in it. */
export function gableAt(f, h, s, n, rng, far) {
  const W = f.w,
    w = Math.min(W * .62, 5.4),
    u = W / 2,
    steps = lone(n + 77) < .5,
    flat = s.roof === 'flat',
    y0 = flat ? h + .45 : h - .15,
    unit = flat ? .42 : .82,
    mat = s.wall;
  if (W < 6) return;
  const rows = steps
    ? [
        [1, 0, 1],
        [.7, 1, 2],
        [.4, 2, 2.9],
      ]
    : [
        [1, 0, .8],
        [.86, .8, 1.35],
        [.66, 1.35, 1.85],
        [.42, 1.85, 2.3],
        [.2, 2.3, 2.6],
      ];
  for (const [k, a, b] of rows) {
    const p = u - (w * k) / 2,
      q = u + (w * k) / 2;
    f.block(p, y0 + a * unit, q, y0 + b * unit, -.32, .04, mat, s.tint);
    f.flat(p, y0 + a * unit, q, y0 + b * unit, mat, s.tint, .042);
    if (!far) f.block(p - .08, y0 + b * unit, q + .08, y0 + b * unit + .1, -.4, .12, s.trimMat, s.trim);
    const B = [q, p].map((v) => f.at(v, 0, -.33));
    f.m.quad(
      [B[0][0], y0 + a * unit, B[0][2]],
      [B[1][0], y0 + a * unit, B[1][2]],
      [B[1][0], y0 + b * unit, B[1][2]],
      [B[0][0], y0 + b * unit, B[0][2]],
      mat,
      shade(s.tint, .9),
    );
  }
  if (!flat) {
    f.pane(u - .42, y0 + .2, u + .42, y0 + 1.15, .06, 0, rng.next());
    if (!far)
      for (const [a, b, c, d] of [
        [-.52, .1, .52, .2],
        [-.52, 1.15, .52, 1.27],
        [-.52, .2, -.42, 1.15],
        [.42, .2, .52, 1.15],
        [-.02, .2, .02, 1.15],
      ])
        f.flat(u + a, y0 + b, u + c, y0 + d, 'paint', s.trim, .075);
  }
  if (!far) {
    const t = y0 + rows.at(-1)[2] * unit + .1,
      p = f.at(u, 0, -.14);
    f.m.turned(
      p[0],
      p[2],
      [
        [.16, t],
        [.1, t + .12],
        [.2, t + .32],
        [.12, t + .5],
        [0, t + .54],
      ],
      'stone',
      s.trim,
      8,
    );
  }
}
/** Plant on a roof: a louvred screen round the machines, a tank or two, and sometimes a mast. `b` is the roof's rectangle. */
export function crownAt(m, b, y, s, n, far) {
  const W = b.x1 - b.x0,
    D = b.z1 - b.z0,
    x0 = b.x0 + W * .26,
    x1 = b.x1 - W * .26,
    z0 = b.z0 + D * .3,
    z1 = b.z1 - D * .3,
    t = y + 2.5;
  if (x1 - x0 < 2 || z1 - z0 < 2) return;
  m.box(x0, y, z0, x1, t, z1, 'metal', '#8f979b');
  if (!far)
    for (let v = y + .3; v < t - .1; v += .3)
      m.box(x0 - .05, v, z0 - .05, x1 + .05, v + .07, z1 + .05, 'metal', '#737b80');
  m.box(x0 - .1, t, z0 - .1, x1 + .1, t + .12, z1 + .1, 'metal', '#6b7175');
  if (lone(n + 31) < .6) {
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2;
    m.turned(
      x,
      z,
      [
        [.16, t],
        [.1, t + 3],
        [.05, t + 6.5],
        [0, t + 6.6],
      ],
      'iron',
      '#8a3a30',
      6,
    );
    if (!far) for (const v of [2, 3.4, 4.8]) m.box(x - .6, t + v, z - .03, x + .6, t + v + .06, z + .03, 'iron', '#c8c4bc');
  }
}
/** Which roof a detached house has: 'gable' to the street as they all had, 'hip', or 'cross': the ridge along the street with a gable in front. */
export const roofKind = (h) => {
  const q = lone((h.seed ?? 0) + 900);
  return h.kind !== 'detached' || h.home || q >= .66 ? 'gable' : q < .3 ? 'hip' : 'cross';
};
/** The front gable of a 'cross' roof: its own small ridge running back into the slope behind it, a window under it. */
export function crossAt(f, h, s, rng, far) {
  const deep = f.ux ? h.z1 - h.z0 : h.x1 - h.x0,
    e = .45,
    half = deep / 2,
    rise = Math.min(3.8, deep * .42),
    low = h.h - .12,
    slope = (h.h + rise - low) / (half + e),
    w = Math.min(f.w * .52, 4.6),
    H = Math.min(rise - .5, w * .56),
    T = h.h + H,
    u = f.w * (lone(h.seed + 41) < .5 ? .33 : .67),
    a = u - w / 2,
    b = u + w / 2,
    back = (T - low) / slope - e,
    F = e + .08,
    m = f.m,
    k = .32;
  m.tri(f.at(a, h.h - .3, .03), f.at(b, h.h - .3, .03), f.at(u, T - .1, .03), s.wall, s.tint);
  const L = f.at(a - k, low - .04, F),
    R = f.at(b + k, low - .04, F),
    P = f.at(u, T + .06, F),
    B = f.at(u, T + .06, -back - .1);
  m.tri(L, P, B, s.roof, s.roofTint);
  m.tri(R, B, P, s.roof, shade(s.roofTint, .95));
  if (far) {
    f.pane(u - .45, h.h + .15, u + .45, h.h + Math.min(1.3, H * .55), .06, 0, rng.next());
    return;
  }
  m.bar([L[0], L[1] - .06, L[2]], [P[0], P[1] - .06, P[2]], .14, 'paint', s.trim);
  m.bar([P[0], P[1] - .06, P[2]], [R[0], R[1] - .06, R[2]], .14, 'paint', s.trim); // bargeboards
  m.tri(f.at(a - k, low - .06, F - .02), f.at(u, T, F - .02), f.at(u, T, .03), 'planks', '#5a5348');
  m.tri(f.at(b + k, low - .06, F - .02), f.at(u, T, .03), f.at(u, T, F - .02), 'planks', '#5a5348'); // under the overhang
  const y0 = h.h + .12,
    y1 = h.h + Math.min(1.35, H * .56);
  f.pane(u - .45, y0, u + .45, y1, .05, 0, rng.next());
  for (const [p, q, v, z] of [
    [-.55, y0 - .1, .55, y0],
    [-.55, y1, .55, y1 + .12],
    [-.55, y0, -.45, y1],
    [.45, y0, .55, y1],
    [-.022, y0, .022, y1],
  ])
    f.flat(u + p, q, u + v, z, 'paint', s.trim, .07);
}
