// The hills you can walk into: Ridge Road and its bridge over the creek, the water at the bottom of the ravine, the farms
// (farmhouses, barns, a silo, fenced paddocks), the lookout with its rail and telescope, two cabins in the woods, and the wall
// along the top of the town with gaps where the roads go through. Heights come from core/land.js, as the rules take them.
// Whatever stands in the way is marked with m.hold(), so tools/solids.mjs makes it solid in the rules too.
import { RIDGE, ROAD_W, BRIDGE, RURAL, PADDOCKS, LOOKOUT, CREEK, landAt, hills, padY, WILD } from '../core/land.js';
import { WIDTH, SHORE } from '../core/city.js';
import { shade } from './mesh.js';
import { LABEL } from './lettering.js';

const WHITE = '#f4f1e8',
  IRON = '#2c2f31';

/** Ridge Road: asphalt between gravel shoulders, a dashed centre line, posts along the edges, and the bridge. */
export function ridgeRoad(m, far) {
  const half = ROAD_W / 2,
    at = (p, o) => [p.x - p.dz * o, p.z + p.dx * o]; // o metres left of travel
  const bridge = (p) => p.s > BRIDGE.from - 4 && p.s < BRIDGE.to + 4,
    Y = (p) => p.y + .04;
  const band = (a, b, o1, o2, y, mat, t) => {
    const P = (p, o) => {
      const q = at(p, o);
      return [q[0], y(p, o, q), q[1]];
    };
    m.quad(P(a, o1), P(a, o2), P(b, o2), P(b, o1), mat, t);
  }; // o1 < o2: faces up
  const top = (lift) => (p, o, q) => landAt(q[0], q[1]) + .02 + lift,
    /* on a bend each edge lies as the rules have it (core/land.js) */ ground = (p, o, q) =>
      Math.abs(o) <= half + .01 ? top(0)(p, o, q) : landAt(q[0], q[1]) + .03;
  for (let k = 1; k < RIDGE.length; k++) {
    const a = RIDGE[k - 1],
      b = RIDGE[k];
    if (b.z > -1.5) continue;
    band(a, b, -half, half, top(0), 'asphalt', '#a9a6a0');
    if (!bridge(a)) {
      band(a, b, half, half + 1.2, ground, 'cobble', '#b8ad98');
      band(a, b, -half - 1.2, -half, ground, 'cobble', '#b8ad98');
    }
    if (!far && k % 4 < 2) band(a, b, -.07, .07, top(.012), 'paint', '#e8d070');
    if (!far)
      for (const s of [1, -1])
        band(
          a,
          b,
          Math.min(s * (half - .25), s * (half - .37)),
          Math.max(s * (half - .25), s * (half - .37)),
          top(.012),
          'paint',
          '#ecebe4',
        );
    if (!far && !bridge(a) && k % 12 === 0)
      for (const s of [1, -1]) {
        const [qx, qz] = at(a, s * (half + 1.6)),
          y = landAt(qx, qz);
        m.hold(
          'post',
          qx,
          qz,
          0,
          () => {
            m.box(qx - .07, y, qz - .07, qx + .07, y + 1, qz + .07, 'paint', WHITE);
            m.box(qx - .075, y + .78, qz - .075, qx + .075, y + .9, qz + .075, 'paint', '#c0392b');
          },
          true,
        );
      }
  }
  const side = (p, o, y) => {
    const q = at(p, o);
    return [q[0], y, q[1]];
  };
  // The bridge: a deck on two piers, steel girders under it, and railings along both sides. The deck carries the road's own
  // grade across, so there is no step on or off it.
  const on = RIDGE.filter(bridge),
    Yd = (p) => p.y + .04;
  for (let k = 1; k < on.length; k++) {
    const a = on[k - 1],
      b = on[k],
      ya = Yd(a),
      yb = Yd(b);
    for (const s of [1, -1]) {
      for (const [p0, p1, y0, y1] of [
        [a, b, ya, yb],
        [b, a, yb, ya],
      ])
        m.quad(
          side(p0, s * half, y0),
          side(p1, s * half, y1),
          side(p1, s * half, y1 - .9),
          side(p0, s * half, y0 - .9),
          'concrete',
          '#c9c3b8',
        );
      const p = side(a, s * (half - .1), ya),
        q = side(b, s * (half - .1), yb);
      m.hold('rail', (p[0] + q[0]) / 2, (p[2] + q[2]) / 2, Math.atan2(q[0] - p[0], q[2] - p[2]), () =>
        m.bar([p[0], ya + 1.05, p[2]], [q[0], yb + 1.05, q[2]], .08, 'iron', '#5a6a72'),
      );
      m.bar([p[0], ya, p[2]], [p[0], ya + 1.05, p[2]], .06, 'iron', '#5a6a72');
    }
    m.quad(
      side(a, half, ya - .9),
      side(a, -half, ya - .9),
      side(b, -half, yb - .9),
      side(b, half, yb - .9),
      'concrete',
      '#a8a298',
    );
  }
  for (const t of [.3, .7]) {
    const p = on[Math.floor(on.length * t)],
      g = hills(p.x, p.z) - 1,
      y = Yd(p);
    for (const s of [1, -1]) {
      const q = side(p, s * (half - 1));
      m.hold('pier', q[0], q[2], 0, () =>
        m.box(q[0] - .6, g, q[2] - .6, q[0] + .6, y - .9, q[2] + .6, 'concrete', '#b8b2a8'),
      );
    }
  }
}

/** The creek: a ribbon of water along the bottom of the ravine. */
export function creekWater(m) {
  for (let z = -300; z < -40; z += 4) {
    const a = CREEK.x(z),
      b = CREEK.x(z + 4),
      ya = hills(a, z) + .35,
      yb = hills(b, z + 4) + .35;
    m.quad([a - 2.2, ya, z], [a + 2.2, ya, z], [b + 2.2, yb, z + 4], [b - 2.2, yb, z + 4], 'paint', '#4f8396');
  }
}

/** A building in the country: walls, a pitched roof, a door and windows. Barns are red with big doors, the silo is round. */
function rural(m, g, r, far) {
  const [x0, z0, x1, z1, h, kind] = r,
    base = padY(r),
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  if (kind === 'silo') {
    m.turned(
      cx,
      cz,
      [
        [3, base - 1],
        [3, base + h],
        [2.6, base + h + 1.2],
        [0, base + h + 2],
      ],
      'metal',
      '#c8ccc8',
      far ? 10 : 20,
    );
    return;
  }
  const tint = { farmhouse: '#f2ead8', barn: '#a8382a', cabin: '#8a6a4a' }[kind],
    wall = kind === 'farmhouse' ? 'planks' : kind === 'barn' ? 'planks' : 'bark',
    roof = kind === 'barn' ? 'metal' : 'slate',
    top = base + h,
    ridge = top + (z1 - z0) * .45;
  m.box(x0, base - 1, z0, x1, top, z1, wall, tint);
  for (const [a, b] of [
    [z0 - .4, cz],
    [z1 + .4, cz],
  ])
    m.quad(
      [x0 - .4, top - .1, a],
      [x1 + .4, top - .1, a],
      [x1 + .4, ridge, b],
      [x0 - .4, ridge, b],
      roof,
      kind === 'barn' ? '#7a7e7c' : '#8a929a',
    );
  for (const x of [x0, x1]) m.tri([x, top, z0], [x, top, z1], [x, ridge - .1, cz], wall, tint);
  if (far) return;
  const front = z1 + .03;
  if (kind === 'barn') {
    m.quad(
      [cx - 2.6, base, front],
      [cx + 2.6, base, front],
      [cx + 2.6, base + 4.2, front],
      [cx - 2.6, base + 4.2, front],
      'planks',
      '#7a2a20',
    );
    for (const d of [
      [cx - 2.6, base, cx + 2.6, base + 4.2],
      [cx - 2.6, base + 4.2, cx + 2.6, base],
    ])
      m.bar([d[0], d[1], front + .02], [d[2], d[3], front + .02], .14, 'planks', WHITE);
  } else {
    m.quad(
      [cx - .6, base, front],
      [cx + .6, base, front],
      [cx + .6, base + 2.2, front],
      [cx - .6, base + 2.2, front],
      'paint',
      '#3a2c22',
    );
    for (const u of [-2.6, 2.6])
      g.quad(
        [cx + u - .6, base + 1, front],
        [cx + u + .6, base + 1, front],
        [cx + u + .6, base + 2.3, front],
        [cx + u - .6, base + 2.3, front],
        0,
        1,
        0,
        x0 * .013 + u,
      );
  }
  if (kind === 'farmhouse') {
    m.box(x0 - .2, base, z1, x1 + .2, base + .3, z1 + 2.4, 'planks', '#c8b498');
    for (const x of [x0 + .2, x1 - .2, cx - 2, cx + 2])
      m.box(x - .08, base + .3, z1 + 2.2, x + .08, top - .3, z1 + 2.36, 'paint', WHITE);
    m.box(x0 - .3, top - .4, z1, x1 + .3, top - .25, z1 + 2.5, 'slate', '#8a929a');
    m.box(x1 - 3, top - 1, cz - .5, x1 - 2, ridge + 1.2, cz + .5, 'brick', '#c9a898');
  }
}

/** Fences round the paddocks of each farm: split rails on posts. */
function paddock(m, x0, z0, x1, z1, gate, far) {
  const run = (ax, az, bx, bz) => {
    const n = Math.max(
      1,
      Math.round(Math.hypot(bx - ax, bz - az) / 1),
    ); /* metre lengths, so on a slope none stands higher than you can vault */
    for (let k = 0; k < n; k++) {
      const t0 = k / n,
        t1 = (k + 1) / n,
        p = [ax + (bx - ax) * t0, az + (bz - az) * t0],
        q = [ax + (bx - ax) * t1, az + (bz - az) * t1];
      if (gate && Math.hypot((p[0] + q[0]) / 2 - gate[0], (p[1] + q[1]) / 2 - gate[1]) < 2.5) continue;
      const yp = landAt(p[0], p[1]),
        yq = landAt(q[0], q[1]);
      m.hold('fence', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.atan2(q[0] - p[0], q[1] - p[1]), () => {
        m.box(p[0] - .08, yp, p[1] - .08, p[0] + .08, yp + 1, p[1] + .08, 'bark', '#7a6450');
        if (!far) for (const h of [.42, .84]) m.bar([p[0], yp + h, p[1]], [q[0], yq + h, q[1]], .09, 'planks', '#9a8468');
      });
    }
  };
  run(x0, z0, x1, z0);
  run(x1, z0, x1, z1);
  run(x1, z1, x0, z1);
  run(x0, z1, x0, z0);
}

/** The lookout: a level gravel place, a rail along the drop, a bench, a coin telescope and a sign. */
function lookout(m, far) {
  const { x, z, y } = LOOKOUT,
    n = far ? 10 : 24;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.2832,
      b = ((k + 1) / n) * 6.2832;
    m.tri(
      [x + Math.sin(a) * 9, y + .03, z + Math.cos(a) * 9],
      [x + Math.sin(b) * 9, y + .03, z + Math.cos(b) * 9],
      [x, y + .03, z],
      'cobble',
      '#c9bfa8',
    );
  }
  for (let k = 0; k < 9; k++) {
    const a = -1.5 + k * .26,
      b = a + .26,
      p = [x + Math.sin(a) * 8.6, z + Math.cos(a) * 8.6],
      q = [x + Math.sin(b) * 8.6, z + Math.cos(b) * 8.6];
    m.hold('rail', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0, () => {
      m.bar([p[0], y + 1.05, p[1]], [q[0], y + 1.05, q[1]], .1, 'planks', '#8a7258');
      m.box(p[0] - .08, y, p[1] - .08, p[0] + .08, y + 1.1, p[1] + .08, 'planks', '#7a6450');
    });
  }
  if (far) return;
  const bx = x + 3,
    bz = z - 3;
  m.hold('bench', bx, bz, 0, () => {
    m.box(bx - 1, y + .42, bz - .25, bx + 1, y + .48, bz + .25, 'planks', '#9a7a58');
    for (const u of [-.8, .8]) m.box(bx + u - .05, y, bz - .2, bx + u + .05, y + .42, bz + .2, 'iron', IRON);
  });
  const tx = x - 2,
    tz = z + 4;
  m.hold(
    'post',
    tx,
    tz,
    0,
    () => {
      m.turned(
        tx,
        tz,
        [
          [.08, y],
          [.06, y + 1.2],
        ],
        'iron',
        '#3a4a5a',
        8,
      );
      m.box(tx - .14, y + 1.2, tz - .35, tx + .14, y + 1.45, tz + .3, 'iron', '#3a4a5a');
    },
    true,
  );
  const sx = x - 6,
    sz = z - 5;
  m.hold(
    'post',
    sx,
    sz,
    0,
    () => {
      for (const u of [-.8, .8]) m.box(sx + u - .05, y, sz - .05, sx + u + .05, y + 1.6, sz + .05, 'planks', '#7a6450');
      m.box(sx - 1, y + 1.1, sz - .04, sx + 1, y + 1.7, sz + .04, 'planks', '#4a3a2c');
      m.label(
        [sx - .9, y + 1.15, sz + .05],
        [sx + .9, y + 1.15, sz + .05],
        [sx + .9, y + 1.65, sz + .05],
        [sx - .9, y + 1.65, sz + .05],
        LABEL.sign(14),
      );
    },
    true,
  );
}

/** Everything in the hills, built into one mesh (it is drawn whenever you are north of the town). */
export function country(m, g, far) {
  ridgeRoad(m, far);
  creekWater(m);
  lookout(m, far);
  for (const r of RURAL) m.hold(r[5], (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, 0, () => rural(m, g, r, far));
  for (const [x0, z0, x1, z1, gx, gz] of PADDOCKS) paddock(m, x0, z0, x1, z1, [gx, gz], far);
}
/** The wall along the top of the town, waist high, with gaps where Middle Street and Seaview Avenue run up into the hills. */
export function northWall(m) {
  const gaps = [
      [130, 146],
      [438, 454],
    ],
    runs = [];
  let a = -2;
  for (const [g0, g1] of gaps) {
    runs.push([a, g0]);
    a = g1;
  }
  runs.push([a, WIDTH + 2]);
  for (const [x0, x1] of runs)
    for (let x = x0; x < x1 - .01; x += 20) {
      const e = Math.min(x1, x + 20);
      m.hold('wall', (x + e) / 2, -1.7, 0, () => {
        m.box(x, -.2, -2, e, 1.05, -1.4, 'stone', '#a8a090');
        m.box(x - .08, 1.05, -2.08, e + .08, 1.17, -1.32, 'stone', '#c4bcaa', '');
      });
    }
}
export { WILD };
