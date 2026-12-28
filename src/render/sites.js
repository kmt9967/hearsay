// Two blocks of the Yards that are not finished or no longer used: a building going up, with its frame, scaffolding, crane and
// digger inside a painted hoarding, and a warehouse nobody has had for years. What stands in the way is marked with m.hold().
import { shade } from './mesh.js';

const Y = .14,
  STEEL = '#8d9396',
  RUST = '#8a4a2c',
  YELLOW = '#e0a526',
  flat = (m, x0, z0, x1, z1, y, mat, t) => m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], mat, t);

export function buildingSite(m, g, r, far, rng) {
  flat(m, r.x0 - .6, r.z0 - .6, r.x1 + .6, r.z1 + .6, Y + .01, 'concrete', '#a08c70');
  const fx = r.x0 + 5,
    fz = r.z0 + 4,
    S = 5.2,
    N = 3,
    F = 3.5,
    top = 3,
    con = '#c9c4ba'; // the frame: sixteen columns, three floors, the last one half poured
  for (let a = 0; a <= N; a++)
    for (let b = 0; b <= N; b++) {
      const x = fx + a * S,
        z = fz + b * S,
        up = b < 2 ? top : 2;
      m.hold('column', x, z, 0, () => m.box(x - .22, Y, z - .22, x + .22, Y + F, z + .22, 'concrete', con));
      m.box(x - .22, Y + F, z - .22, x + .22, Y + F * up, z + .22, 'concrete', con);
      if (!far)
        for (const [p, q] of [
          [-.13, -.13],
          [.13, -.13],
          [-.13, .13],
          [.13, .13],
        ])
          m.bar([x + p, Y + F * up, z + q], [x + p, Y + F * up + .95, z + q], .03, 'iron', RUST);
    }
  for (let k = 1; k <= top; k++) {
    const deep = k === top ? S * 1 : S * N,
      y = Y + F * k;
    m.box(fx - .6, y - .24, fz - .6, fx + S * N + .6, y, fz + deep + .6, 'concrete', shade(con, 1.02));
    if (!far) {
      m.box(fx - .62, y - .5, fz + deep + .34, fx + S * N + .62, y - .24, fz + deep + .6, 'planks', '#b08d5c');
      for (let x = fx; x < fx + S * N; x += 1.3)
        m.box(x, y, fz + deep + .5, x + .05, y + 1.05, fz + deep + .55, 'iron', YELLOW);
      m.box(fx - .5, y + 1, fz + deep + .5, fx + S * N + .5, y + 1.06, fz + deep + .56, 'iron', YELLOW);
    }
  }
  for (let k = 0; k < 9 && !far; k++) {
    const x = fx + 1 + rng.range(0, S * N - 2),
      z = fz + 1 + rng.range(0, S * N - 2);
    m.bar([x, Y, z], [x, Y + F - .24, z], .05, 'iron', STEEL);
  } // props under the new floor, thin enough to pass
  const sz = fz + S * N + .9,
    x0 = fx - .8,
    x1 = fx + S * N + .8; // scaffolding along the street side
  for (let x = x0, k = 0; x <= x1 + .1; x += (x1 - x0) / 6, k++)
    for (const z of [sz + .5, sz + 1.6]) {
      const p = x,
        q = z;
      m.hold('post', p, q, 0, () => m.bar([p, Y, q], [p, Y + F * 2 + 1.2, q], .06, 'iron', STEEL), true);
    }
  for (const y of [F, F * 2]) {
    m.box(x0 - .2, Y + y - .06, sz + .45, x1 + .2, Y + y, sz + 1.65, 'planks', '#b89868');
    for (const v of [.55, 1.05]) m.bar([x0 - .2, Y + y + v, sz + 1.6], [x1 + .2, Y + y + v, sz + 1.6], .05, 'iron', STEEL);
  }
  if (!far) {
    for (let k = 0; k < 3; k++) {
      const x = x0 + ((x1 - x0) * (k * 2 + .02)) / 6,
        w = (x1 - x0) / 6;
      m.bar([x, Y + F, sz + 1.62], [x + w, Y + F * 2, sz + 1.62], .05, 'iron', STEEL);
      m.bar([x + w, Y + F, sz + 1.62], [x, Y + F * 2, sz + 1.62], .05, 'iron', STEEL);
    }
    const n = 8;
    for (let k = 0; k < n; k++) {
      const a = x0 + ((x1 - x0) * k) / n,
        b = x0 + ((x1 - x0) * (k + 1)) / n - .06;
      if (k === 2 || k === 5) continue;
      m.quad(
        [a, Y + F + .1, sz + 1.68],
        [b, Y + F + .1, sz + 1.68],
        [b, Y + F * 2, sz + 1.68],
        [a, Y + F * 2, sz + 1.68],
        'paint',
        '#4f7f66',
      );
    }
  } // green netting
  crane(m, r.x0 + 26.5, r.z0 + 9, far);
  digger(m, r.x0 + 25.5, r.z0 + 20.5, .7, far);
  const cx = r.x0 + 4,
    cz = r.z1 - 5.2; // the site office, on blocks
  m.hold('cabin', cx + 3, cz + 1.2, 0, () => {
    m.box(cx, Y + .25, cz, cx + 6, Y + 2.85, cz + 2.4, 'metal', '#d8d4c4');
    m.box(cx - .05, Y + 2.85, cz - .05, cx + 6.05, Y + 2.97, cz + 2.45, 'metal', '#8f8a7c');
    for (const x of [cx + .4, cx + 5]) m.box(x, Y, cz + .2, x + .5, Y + .25, cz + 2.2, 'concrete', '#a8a298');
  });
  if (!far) {
    g.quad(
      [cx + 1.1, Y + 1.2, cz + 2.41],
      [cx + 2.7, Y + 1.2, cz + 2.41],
      [cx + 2.7, Y + 2.2, cz + 2.41],
      [cx + 1.1, Y + 2.2, cz + 2.41],
      0,
      1,
      0,
      .37,
    );
    m.box(cx + 4, Y + .3, cz + 2.4, cx + 4.9, Y + 2.4, cz + 2.44, 'paint', '#3f6f9a');
    for (let k = 0; k < 2; k++) m.box(cx + 3.9, Y, cz + 2.4, cx + 5, Y + .12 + k * .12, cz + 3 - k * .28, 'planks', '#9a8260');
  }
  heap(m, 'sand', r.x0 + 15.2, r.z1 - 4.6, 2, 1.25, '#d8bc84');
  heap(m, 'gravel', r.x1 - 3.4, r.z0 + 26.4, 1.5, .85, '#9a948a');
  for (const [k, [x, z]] of [
    [r.x0 + 12.2, r.z0 + 23.2],
    [r.x0 + 14, r.z0 + 23.2],
    [fx + 3, fz + 2.6],
    [fx + 12.6, fz + 7.6],
  ].entries())
    m.hold('bricks', x, z, 0, () => {
      m.box(x - .62, Y, z - .5, x + .62, Y + .13, z + .5, 'planks', '#a8895c');
      m.box(x - .55, Y + .13, z - .42, x + .55, Y + (k % 2 ? .75 : 1.05), z + .42, 'brick', '#f0c8b0');
    });
  {
    const x = fx + 7.6,
      z = fz + 12.8;
    m.hold('pipes', x, z, 0, () => {
      for (let k = 0; k < 5; k++)
        m.bar(
          [x - 1.9, Y + .22 + (k > 2 ? .34 : 0), z + (k % 3) * .4 - .4 + (k > 2 ? .2 : 0)],
          [x + 1.9, Y + .22 + (k > 2 ? .34 : 0), z + (k % 3) * .4 - .4 + (k > 2 ? .2 : 0)],
          .38,
          'concrete',
          '#b4aea2',
        );
    });
  }
  // the hoarding: painted boards on posts, a gate standing open to the street and a way out at the back
  const a = r.x0 - .4,
    b = r.x1 + .4,
    c = r.z0 - .4,
    d = r.z1 + .4,
    wall = (px, pz, qx, qz) => {
      const n = Math.max(1, Math.round(Math.hypot(qx - px, qz - pz) / 4));
      for (let k = 0; k < n; k++) {
        const u0 = px + ((qx - px) * k) / n,
          w0 = pz + ((qz - pz) * k) / n,
          u1 = px + ((qx - px) * (k + 1)) / n,
          w1 = pz + ((qz - pz) * (k + 1)) / n,
          X0 = Math.min(u0, u1) - .04,
          X1 = Math.max(u0, u1) + .04,
          Z0 = Math.min(w0, w1) - .04,
          Z1 = Math.max(w0, w1) + .04;
        m.hold('hoarding', (X0 + X1) / 2, (Z0 + Z1) / 2, 0, () => {
          m.box(X0, Y, Z0, X1, Y + 2.15, Z1, 'planks', k % 4 === 3 ? '#e8e2d2' : '#3f6f8c');
          m.box(X0 - .03, Y + 2.15, Z0 - .03, X1 + .03, Y + 2.24, Z1 + .03, 'planks', '#e8e2d2');
        });
      }
    };
  wall(a, d, a + 19, d);
  wall(a + 25.4, d, b, d);
  wall(a, c, a + 13, c);
  wall(a + 15.4, c, b, c);
  wall(a, c, a, d);
  wall(b, c, b, d);
  if (far) return;
  for (const [x, s] of [
    [a + 19, 1],
    [a + 25.4, -1],
  ]) {
    m.box(x - .1, Y, d - .1, x + .1, Y + 2.7, d + .1, 'iron', '#5a5e60');
    const p = x + s * .25,
      h = d - 2.9;
    m.hold('gate', p, (h + d) / 2, 0, () => {
      m.box(p - .03, Y + .1, h, p + .03, Y + .16, d - .1, 'iron', STEEL);
      m.box(p - .03, Y + 2, h, p + .03, Y + 2.06, d - .1, 'iron', STEEL);
      for (let z = h; z < d - .1; z += .28) m.box(p - .015, Y + .1, z, p + .015, Y + 2.05, z + .03, 'iron', STEEL);
    });
  }
  for (const [x, z] of [
    [a + 8, d + .06],
    [a + 29, d + .06],
  ]) {
    m.box(x - .7, Y + .95, z, x + .7, Y + 1.75, z + .03, 'paint', YELLOW);
    m.box(x - .62, Y + 1.03, z + .03, x + .62, Y + 1.67, z + .035, 'paint', '#1f2022');
    m.tri([x - .3, Y + 1.12, z + .04], [x + .3, Y + 1.12, z + .04], [x, Y + 1.6, z + .04], 'paint', YELLOW);
  }
}
const heap = (m, kind, x, z, R, h, t) =>
  m.hold(
    kind,
    x,
    z,
    0,
    () =>
      m.turned(
        x,
        z,
        [
          [R, Y],
          [R * .8, Y + h * .3],
          [R * .45, Y + h * .75],
          [R * .15, Y + h],
          [0, Y + h * 1.02],
        ],
        'concrete',
        t,
        14,
      ),
    true,
  );

/** A tower crane: a braced mast, the driver's cab, a long arm with its trolley and hook, a short one with the weights. */
function crane(m, x, z, far) {
  const H = 27,
    w = .8,
    C = YELLOW,
    L = 21,
    y = Y + H;
  m.hold('crane', x, z, 0, () => m.box(x - 1.5, Y, z - 1.5, x + 1.5, Y + .9, z + 1.5, 'concrete', '#b4aea2'));
  for (const [a, b] of [
    [-w, -w],
    [w, -w],
    [w, w],
    [-w, w],
  ])
    m.box(x + a - .09, Y + .9, z + b - .09, x + a + .09, y, z + b + .09, 'metal', C);
  if (far) m.box(x - .2, Y + 1, z - .2, x + .2, y, z + .2, 'metal', C);
  else
    for (let k = 0, v = Y + .9; v < y - 1.4; k++, v += 1.65) {
      const s = k % 2 ? 1 : -1;
      for (const o of [-w, w]) {
        m.bar([x - w * s, v, z + o], [x + w * s, v + 1.65, z + o], .07, 'metal', C);
        m.bar([x + o, v, z - w * s], [x + o, v + 1.65, z + w * s], .07, 'metal', C);
      }
    }
  m.box(x - 1, y, z - 1, x + 1, y + .5, z + 1, 'metal', shade(C, .8));
  m.box(x + .2, y - 1.5, z + .9, x + 1.6, y + .5, z + 2.3, 'paint', '#e8e4d8');
  m.box(x + .3, y - .9, z + 2.3, x + 1.5, y + .2, z + 2.33, 'paint', '#3a4a54');
  const T = [x, y + 5, z],
    arm = (s, len) => {
      const e = x + s * len;
      for (const q of [-.55, .55]) m.bar([x, y + .5, z + q], [e, y + .5, z + q], .12, 'metal', C);
      m.bar([x, y + 1.6, z], [e, y + 1.3, z], .12, 'metal', C);
      if (!far)
        for (let k = 0; k < len / 1.6 - 1; k++) {
          const p = x + s * k * 1.6,
            q = p + s * .8,
            u = q + s * .8;
          for (const o of [-.55, .55]) {
            m.bar([p, y + .5, z + o], [q, y + 1.5, z], .05, 'metal', C);
            m.bar([q, y + 1.5, z], [u, y + .5, z + o], .05, 'metal', C);
          }
        }
      return e;
    };
  const e = arm(-1, L),
    b = arm(1, 6.5);
  m.bar([x - .5, y + .5, z], T, .14, 'metal', C);
  m.bar([x + .5, y + .5, z], T, .14, 'metal', C);
  m.bar(T, [x - L * .7, y + 1.4, z], .05, 'iron', '#2c2f31');
  m.bar(T, [b - .5, y + 1.4, z], .05, 'iron', '#2c2f31');
  m.box(b - 2, y - 1.5, z - .7, b - .3, y + .6, z + .7, 'concrete', '#a8a298');
  const tx = x - 13;
  m.box(tx - .5, y + .2, z - .6, tx + .5, y + .5, z + .6, 'metal', '#5a5e60');
  m.bar([tx, y + .2, z], [tx, Y + 15.4, z], .05, 'iron', '#2c2f31');
  m.box(tx - .2, Y + 14.7, z - .2, tx + .2, Y + 15.4, z + .2, 'metal', C);
  m.box(tx - 1.6, Y + 13.9, z - .3, tx + 1.6, Y + 14.2, z + .3, 'metal', RUST);
  for (const o of [-1.2, 1.2]) m.bar([tx, Y + 14.8, z], [tx + o, Y + 14.2, z], .03, 'iron', '#2c2f31'); // a load of girders on the hook
}
/** A tracked digger, its arm down in front of it. */
function digger(m, x, z, a, far) {
  const s = Math.sin(a),
    c = Math.cos(a),
    P = (u, y, v) => [x + u * c + v * s, Y + y, z - u * s + v * c],
    box = (u0, y0, v0, u1, y1, v1, mat, t) => {
      const q = [
        P(u0, y0, v0),
        P(u1, y0, v0),
        P(u1, y0, v1),
        P(u0, y0, v1),
        P(u0, y1, v0),
        P(u1, y1, v0),
        P(u1, y1, v1),
        P(u0, y1, v1),
      ];
      m.quad(q[3], q[2], q[6], q[7], mat, t);
      m.quad(q[1], q[0], q[4], q[5], mat, t);
      m.quad(q[2], q[1], q[5], q[6], mat, shade(t, .92));
      m.quad(q[0], q[3], q[7], q[4], mat, shade(t, .92));
      m.quad(q[7], q[6], q[5], q[4], mat, shade(t, 1.05));
    };
  m.hold('digger', x, z, a, () => {
    for (const u of [-1.05, .55]) box(u, 0, -1.5, u + .5, .72, 1.5, 'iron', '#2f3032');
    box(-1, .75, -1.6, 1, 1.75, 1, 'paint', YELLOW);
  });
  box(-.98, 1.75, -.35, -.05, 2.75, .95, 'paint', YELLOW);
  box(-.9, 1.95, .95, -.13, 2.65, .97, 'paint', '#33424a');
  box(-1, 1.95, -.2, -.985, 2.65, .8, 'paint', '#33424a');
  box(-.95, .8, -1.95, .95, 1.6, -1.6, 'paint', '#3a3c3e');
  m.bar(P(.4, 1.5, .9), P(.4, 3.3, 2.6), .32, 'paint', YELLOW);
  m.bar(P(.4, 3.3, 2.6), P(.4, 1.2, 4), .26, 'paint', YELLOW);
  if (!far) {
    m.bar(P(.4, 1.3, 1.1), P(.4, 2.6, 2.1), .12, 'iron', '#c8ccca');
    m.bar(P(.4, 3.5, 2.2), P(.4, 2.5, 3.3), .1, 'iron', '#c8ccca');
  }
  const [bx, , bz] = P(.4, 0, 3.75);
  m.hold('bucket', bx, bz, a, () => {
    box(-.1, .1, 3.4, .9, .95, 4.1, 'iron', '#5a4a3a');
    for (let k = 0; k < 4 && !far; k++) box(-.08 + k * .28, .02, 4.1, .04 + k * .28, .16, 4.3, 'iron', '#8d8a84');
  });
}

/** A window nobody looks out of: dark behind, and boards nailed over most of them. */
export function boarded(f, a, y, b, t, rng, far) {
  if (far) {
    f.flat(a, y, b, t, 'planks', rng.next() < .7 ? '#7a6448' : '#23211f', .05);
    return;
  }
  f.flat(a, y, b, t, 'paint', '#171615', -.16);
  if (rng.next() < .22) return;
  const n = Math.max(3, Math.round((t - y) / .34));
  for (let k = 0; k < n; k++) {
    if (rng.next() < .14) continue;
    const v = y + ((t - y) * (k + .5)) / n,
      tilt = (rng.next() - .5) * .14,
      h = .13,
      tone = shade('#8f7350', .75 + rng.next() * .4),
      P = (u, w, o) => f.at(u, w, o);
    f.m.quad(
      P(a - .1, v - h - tilt, .05),
      P(b + .1, v - h + tilt, .05),
      P(b + .1, v + h + tilt, .05),
      P(a - .1, v + h - tilt, .05),
      'planks',
      tone,
    );
    f.m.quad(
      P(a - .1, v + h - tilt, 0),
      P(a - .1, v + h - tilt, .05),
      P(b + .1, v + h + tilt, .05),
      P(b + .1, v + h + tilt, 0),
      'planks',
      shade(tone, .8),
    );
  }
}
/** Weeds along the walls of the derelict warehouse, planks and rubble in its yard. */
export function neglect(m, r, far, rng) {
  if (far) return;
  const x0 = r.x0 + 2,
    x1 = r.x1 - 2,
    z = r.z1 - 9;
  for (let k = 0; k < 46; k++) {
    const edge = k % 3,
      x = edge === 2 ? rng.range(r.x0 + .6, r.x1 - .6) : rng.range(x0, x1),
      q = edge === 0 ? z + rng.range(.1, .5) : edge === 1 ? rng.range(z + 1, r.z1 - 1) : r.z1 - rng.range(1, 2.4);
    m.sprig([x, Y + .16, q], rng.range(.2, .42), 0);
  }
  for (const [x, q] of [
    [x0 + 4, z + 4.4],
    [x1 - 6, z + 3.6],
  ])
    heap(m, 'rubble', x, q, 1.1, .6, '#a89484');
  {
    const x = x0 + 14,
      q = z + 4.6;
    m.hold('skip', x, q, 0, () => {
      m.box(x - 1.7, Y + .1, q - .85, x + 1.7, Y + 1.25, q - .78, 'metal', RUST);
      m.box(x - 1.7, Y + .1, q + .78, x + 1.7, Y + 1.25, q + .85, 'metal', RUST);
      for (const s of [-1.7, 1.63]) m.box(x + s, Y + .1, q - .8, x + s + .07, Y + 1.25, q + .8, 'metal', RUST);
      m.box(x - 1.65, Y + .1, q - .8, x + 1.65, Y + .95, q + .8, 'planks', '#7a6a58');
    });
  }
}
/** Holes in a sheet-metal roof, dark under the bare rafters. The slope is worked out as houses.js does it. */
export function holes(m, h, rng, far) {
  const along = h.x1 - h.x0 > h.z1 - h.z0,
    len = along ? h.x1 - h.x0 : h.z1 - h.z0,
    span = along ? h.z1 - h.z0 : h.x1 - h.x0,
    cx = (h.x0 + h.x1) / 2,
    cz = (h.z0 + h.z1) / 2,
    half = span / 2,
    e = .45,
    rise = Math.min(3.8, span * .22),
    low = h.h - .12,
    top = h.h + rise;
  const P = (l, q, o) => {
      const y = low + (top - low) * (1 - Math.abs(q) / (half + e)) + o;
      return along ? [cx + l, y, cz + q] : [cx - q, y, cz + l];
    },
    room = Math.max(1, len / 2 - half - 2);
  for (const [l, side, w, d] of [
    [-room * .6, 1, 2.2, 2.6],
    [room * .5, 1, 1.4, 1.7],
    [room * .1, -1, 2.6, 2.2],
  ]) {
    const mid = side * half * .5,
      n = 9,
      rim = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * 6.28318,
          r = .72 + rng.next() * .5;
        return [l + Math.cos(a) * w * r, mid + Math.sin(a) * d * r * .8];
      });
    for (let k = 0; k < n; k++) {
      const a = rim[k],
        b = rim[(k + 1) % n],
        C = P(l, mid, .035),
        A = P(...a, .035),
        B = P(...b, .035);
      if (along) m.tri(B, A, C, 'paint', '#12110f');
      else m.tri(A, B, C, 'paint', '#12110f');
    }
    if (!far)
      for (let k = -2; k <= 2; k++) {
        const u = l + k * w * .36;
        m.bar(P(u, mid - side * d * .8, .05), P(u, mid + side * d * .8, .05), .09, 'planks', '#5a4632');
      }
  }
}
