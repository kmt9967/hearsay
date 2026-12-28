// The hills north of the town, which you can now walk and drive: their height everywhere, Ridge Road winding up them and down
// again, the creek it crosses on a bridge, and the farms, lookout and cabin along it. Pure functions of position, the same for
// the drawing code and the rules, so what you see under your feet is what you stand on.
// Kept apart from city.js (which asks it for the height of the ground) so it needs nothing from it: the town's size is copied
// here and checked there.

export const TOWN_W = 13 * 44 + 12,
  TOWN_S = 6 * 44 + 12 + 10; // WIDTH and SHORE in city.js
/** Where you may go outside the town: the hills to the north, and a strip either side. */
export const WILD = { x0: -120, x1: TOWN_W + 120, z0: -290 };
const n3 = (a, b, s) => Math.sin(a * s + 1.3) * Math.cos(b * s * 1.17 + .7) + .5 * Math.sin(a * s * 2.3 + b * s * 1.9);

/** The creek runs down from the top of the hills and turns east before the town; it cuts a ravine about 9 m deep. */
const creekX = (z) => 392 + 18 * Math.sin(z * .021);
function creek(x, z) {
  if (z > -40 || z < -300) return 0;
  const d = (x - creekX(z)) / 8,
    fade = Math.min(1, (-40 - z) / 30);
  return 12 * Math.exp(-d * d) * fade;
}

/** The hills as they lie, before any road is cut into them: meadows near the town, rising to about 60 m. */
export function hills(x, z) {
  const out = Math.max(0, -z - 2, -x - 4, x - TOWN_W - 4),
    coast = Math.max(0, z - (TOWN_S - 26) + n3(x, z, .05) * 6);
  const hill = Math.min(1, out / 190) ** 1.25 * (54 + 20 * n3(x, z, .017)) + Math.min(1, out / 30) * n3(x, z, .06) * 1.1;
  return hill * Math.max(0, 1 - coast / 70) - coast * .13 - .02 - creek(x, z);
}

/** Ridge Road, from the top of Middle Street round the hills to the top of Seaview Avenue: [x, z] every few metres. */
export const ROAD_W = 8;
const CTRL = [
  [138, 6],
  [138, -10],
  [136, -34],
  [122, -64],
  [102, -96],
  [104, -126],
  [132, -150],
  [180, -166],
  [236, -178],
  [296, -182],
  [352, -176],
  [392, -168],
  [432, -156],
  [468, -132],
  [482, -98],
  [474, -62],
  [452, -30],
  [446, -10],
  [446, 6],
];
export const RIDGE = (() => {
  const pts = []; // a Catmull-Rom curve through the points, every 2 m or so
  for (let k = 0; k < CTRL.length - 1; k++) {
    const p0 = CTRL[Math.max(0, k - 1)],
      p1 = CTRL[k],
      p2 = CTRL[k + 1],
      p3 = CTRL[Math.min(CTRL.length - 1, k + 2)],
      n = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2);
    for (let q = 0; q < n; q++) {
      const t = q / n,
        t2 = t * t,
        t3 = t2 * t,
        f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push({ x: f(p0[0], p1[0], p2[0], p3[0]), z: f(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  pts.push({ x: 446, z: 6 });
  let s = 0;
  pts.forEach((p, k) => {
    if (k) s += Math.hypot(p.x - pts[k - 1].x, p.z - pts[k - 1].z);
    p.s = s;
  });
  // Its height: the hills, smoothed along it, held to a 9% grade, and level with the town at both ends. Across the creek it
  // keeps its height: that is the bridge.
  const raw = pts.map((p) => (p.z > -2 ? 0 : hills(p.x, p.z) + creek(p.x, p.z))),
    y = raw.map((_, k) => {
      let a = 0,
        w = 0;
      for (let q = Math.max(0, k - 20); q <= Math.min(raw.length - 1, k + 20); q++) {
        a += raw[q];
        w++;
      }
      return a / w;
    });
  // Through a hairpin the two sides of the bend lie close: they are levelled together, as a real hairpin is flatter.
  for (let pass = 0; pass < 3; pass++) {
    const was = y.slice();
    pts.forEach((p, k) => {
      let a = 0,
        n = 0;
      pts.forEach((q, j) => {
        if (Math.hypot(p.x - q.x, p.z - q.z) < ROAD_W + 2) {
          a += was[j];
          n++;
        }
      });
      y[k] = a / n;
    });
  }
  pts.forEach((p, k) => {
    if (p.z > -2) y[k] = 0;
  });
  for (let pass = 0; pass < 2; pass++)
    for (let k = 1; k < pts.length; k++) {
      const d = pts[k].s - pts[k - 1].s;
      y[k] = Math.min(y[k], y[k - 1] + d * .12);
    }
  for (let pass = 0; pass < 2; pass++)
    for (let k = pts.length - 2; k >= 0; k--) {
      const d = pts[k + 1].s - pts[k].s;
      y[k] = Math.min(y[k], y[k + 1] + d * .12);
    }
  pts.forEach((p, k) => {
    p.y = Math.max(0, y[k]);
    const q = pts[Math.min(pts.length - 1, k + 1)],
      o = pts[Math.max(0, k - 1)],
      d = Math.hypot(q.x - o.x, q.z - o.z) || 1;
    p.dx = (q.x - o.x) / d;
    p.dz = (q.z - o.z) / d;
  });
  return pts;
})();
/** The bridge: where Ridge Road crosses the creek, its deck stands clear of the ravine. */
export const BRIDGE = (() => {
  const on = RIDGE.filter((p) => Math.abs(p.x - creekX(p.z)) < 13 && p.z < -40);
  return { from: on[0].s, to: on.at(-1).s, y: on.reduce((a, p) => a + p.y, 0) / on.length };
})();

const CELL = 24,
  near = new Map();
const cell = (i, j) => (i + 512) * 1024 + j + 512;
RIDGE.forEach((p, k) => {
  const key = cell(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
  (near.get(key) ?? near.set(key, []).get(key)).push(k);
});
const round = new Map(); // the points of a cell and the eight about it, put together the first time somebody asks
const about = (i, j) => {
  const key = cell(i, j);
  let all = round.get(key);
  if (!all) {
    all = [];
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) all.push(...(near.get(cell(a, b)) ?? []));
    round.set(key, all);
  }
  return all;
};
const REACH = [
  Math.min(...RIDGE.map((p) => p.x)) - 20,
  Math.max(...RIDGE.map((p) => p.x)) + 20,
  Math.min(...RIDGE.map((p) => p.z)) - 20,
  Math.max(...RIDGE.map((p) => p.z)) + 20,
];
/** The nearest point of the road to (x, z) within 20 m: { p, d (sideways, + to the left of travel), k }, or null. */
export function onRoad(x, z) {
  let best = null;
  if (!(x > REACH[0] && x < REACH[1] && z > REACH[2] && z < REACH[3])) return null;
  for (const k of about(Math.floor(x / CELL), Math.floor(z / CELL))) {
    const p = RIDGE[k],
      d = Math.hypot(x - p.x, z - p.z);
    if (d < 20 && (!best || d < best.dist)) best = { p, k, dist: d };
  }
  if (!best) return null;
  const { p, k } = best;
  best.d = (x - p.x) * p.dz - (z - p.z) * p.dx;
  // Between samples the road is straight and its height runs evenly: read the height off the segment either side, so the
  // road is a smooth slope and not 2 m steps.
  let y = p.y,
    s = p.s;
  for (const j of [k - 1, k]) {
    const a = RIDGE[j],
      b = RIDGE[j + 1];
    if (!a || !b) continue;
    const ux = b.x - a.x,
      uz = b.z - a.z,
      L2 = ux * ux + uz * uz || 1,
      t = ((x - a.x) * ux + (z - a.z) * uz) / L2;
    if (t >= 0 && t <= 1) {
      y = a.y + (b.y - a.y) * t;
      s = a.s + (b.s - a.s) * t;
      break;
    }
  }
  best.y = y;
  best.s = s;
  return best;
}
/** The farms, the lookout and the cabin: footprints [x0, z0, x1, z1, height, kind]. Solid, and drawn by render/country.js. */
export const RURAL = [
  [28, -118, 44, -104, 7.5, 'farmhouse', 1],
  [50, -126, 68, -108, 9, 'barn', 1],
  [72, -120, 78, -114, 14, 'silo', 1],
  [520, -96, 534, -84, 6.8, 'farmhouse', 2],
  [540, -104, 560, -86, 8.5, 'barn', 2],
  [252, -206, 262, -198, 4.2, 'cabin', 3],
  [-60, -150, -48, -140, 5, 'cabin', 4],
];
/** The farms' fenced paddocks: [x0, z0, x1, z1, gate x, gate z]. */
export const PADDOCKS = [
  [12, -152, 84, -130, 48, -130],
  [512, -76, 560, -58, 536, -76],
];
/** The lookout above the town: a level place beside the road where the land falls away towards the harbour, with a rail along the drop. */
export const LOOKOUT = (() => {
  const top = RIDGE.find((p) => p.s >= 431);
  return { x: top.x - top.dz * 10, z: top.z + top.dx * 10, y: top.y, s: top.s };
})(); // beside the road above the ravine, looking down the creek to the town (chosen for the clear view)

/** The hills as the road has shaped them: wherever the road runs below the land it lies in a cutting whose banks rise at
 *  most 1 in 2.2, and where it runs above, on a bank falling as steeply (except across the ravine, which the bridge spans).
 *  Worked out once on a 1.5 m grid over the hills you can walk, and read between its points. */
const G = 1.5,
  GX = Math.ceil((WILD.x1 - WILD.x0) / G) + 1,
  GZ = Math.ceil((0 - WILD.z0) / G) + 1,
  BANK = .45;
const SHAPED = (() => {
  const out = new Float32Array(GX * GZ),
    half = ROAD_W / 2,
    X = Float64Array.from(RIDGE, (q) => q.x),
    Z = Float64Array.from(RIDGE, (q) => q.z);
  for (let b = 0; b < GZ; b++)
    for (let a = 0; a < GX; a++) {
      const x = WILD.x0 + a * G,
        z = WILD.z0 + b * G,
        h = hills(x, z);
      let best = Infinity,
        at = 0;
      for (let k = 0; k < X.length; k++) {
        const u = x - X[k],
          w = z - Z[k],
          d = u * u + w * w;
        if (d < best) {
          best = d;
          at = k;
        }
      }
      const p = RIDGE[at];
      const e = Math.max(0, Math.sqrt(best) - half - 3) * BANK,
        /* level with the road for 3 m past its edge, then the bank */ ry = p.y,
        over = p.s > BRIDGE.from - 4 && p.s < BRIDGE.to + 4;
      out[b * GX + a] = Math.min(over ? h : Math.max(h, ry - e), ry + e);
    }
  return out;
})();
/** The shaped hills at (x, z): read off the grid inside the walkable hills, the plain hills outside them. */
export function shaped(x, z) {
  const u = (x - WILD.x0) / G,
    v = (z - WILD.z0) / G;
  if (u < 0 || v < 0 || u >= GX - 1 || v >= GZ - 1) return hills(x, z);
  const a = Math.floor(u),
    b = Math.floor(v),
    fu = u - a,
    fv = v - b,
    k = b * GX + a;
  return (SHAPED[k] * (1 - fu) + SHAPED[k + 1] * fu) * (1 - fv) + (SHAPED[k + GX] * (1 - fu) + SHAPED[k + GX + 1] * fu) * fv;
}
/** How high a farm building stands: one level yard for each farm, at the mean of the ground under its buildings. */
export const padY = (f) => {
  const all = RURAL.filter((r) => r[6] === f[6]);
  return all.reduce((a, [x0, z0, x1, z1]) => a + shaped((x0 + x1) / 2, (z0 + z1) / 2), 0) / all.length;
};

/** The height of the ground at (x, z) outside the town: the shaped hills, the road true to its line, the bridge deck, and the
 *  farmyards and lookout levelled. */
export function landAt(x, z) {
  let y = shaped(x, z);
  const r = onRoad(x, z);
  if (r && Math.abs(r.d) < ROAD_W / 2 + .6) {
    const bridge = r.s > BRIDGE.from - 4 && r.s < BRIDGE.to + 4;
    if (!bridge || Math.abs(r.d) < ROAD_W / 2) return r.y + .02;
  } // on the bridge, the deck; off its edge, the ravine      // the road is the road: nothing beside it reshapes it
  const lk = Math.hypot(x - LOOKOUT.x, z - LOOKOUT.z);
  if (lk < 14) {
    const k = lk < 9 ? 1 : 1 - (lk - 9) / 5;
    y = y + (LOOKOUT.y - y) * k;
  }
  let near = null,
    nd = 16;
  for (const f of RURAL) {
    const [x0, z0, x1, z1] = f,
      dx = Math.max(x0 - 6 - x, 0, x - x1 - 6),
      dz = Math.max(z0 - 6 - z, 0, z - z1 - 6),
      d = Math.hypot(dx, dz);
    if (d < nd) {
      nd = d;
      near = f;
    }
  }
  if (near) {
    const t = nd / 16,
      k = 1 - t * t * (3 - 2 * t);
    y = y + (padY(near) - y) * k;
  } // the nearest farm's yard, easing into the hillside over 16 m
  return y;
}
/** Is (x, z) a place you may stand: the town, or the hills inside their fence. */
export const inWild = (x, z) => z < -2 && x > WILD.x0 && x < WILD.x1 && z > WILD.z0;
/** How thick the woods are here; above nought there are trees. */
export const woodAt = (x, z) => {
  const out = Math.max(-z, -x, x - TOWN_W);
  return Math.sin(x * .021 + 2) * Math.cos(z * .027) + .35 * Math.sin(x * .07 + z * .05) - (out < 60 ? .35 : -.15);
};
/** The trees of the woods you can walk into: [x, z, size]. Solid at the trunk, like the trees in town. Clear of the road,
 *  the farmyards, the lookout and the creek. */
export const FOREST = (() => {
  const out = [];
  let seed = 991;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let z = WILD.z0 + 4; z < -10; z += 8)
    for (let x = WILD.x0 + 4; x < WILD.x1 - 4; x += 8) {
      const px = x + (rnd() - .5) * 6,
        pz = z + (rnd() - .5) * 6,
        w = woodAt(px, pz);
      if (w < rnd() * .3 || -pz < 9) continue;
      const r = onRoad(px, pz);
      if (r && Math.abs(r.d) < ROAD_W / 2 + 4) continue;
      if (Math.hypot(px - LOOKOUT.x, pz - LOOKOUT.z) < 16) continue;
      if ([...RURAL, ...PADDOCKS].some(([x0, z0, x1, z1]) => px > x0 - 10 && px < x1 + 10 && pz > z0 - 10 && pz < z1 + 10))
        continue;
      if (Math.abs(px - creekX(pz)) < 6 && pz < -40) continue;
      out.push([+px.toFixed(2), +pz.toFixed(2), +(1 + rnd() * .75).toFixed(2)]);
    }
  return out;
})();
/** Water at the bottom of the ravine, for the drawing code. */
export const CREEK = { x: creekX, depth: 12 };
