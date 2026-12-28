// Everything in town besides the houses that you cannot walk or drive through: lamps, trees, benches, bins, stalls, railings.
// The list comes from the town's own drawing code (tools/solids.mjs), so what stops you is what you see. Round things are
// circles, the rest boxes turned as the prop is. A grid of 6 m cells means each test looks only at what is near.
import { SOLID_DATA } from './solids-data.js';

export const SOLIDS = SOLID_DATA.map((o) =>
  o.length === 5
    ? { kind: o[0], x: o[1], z: o[2], r: o[3], top: o[4], reach: o[3] }
    : {
        kind: o[0],
        x: o[1],
        z: o[2],
        top: o[3],
        a: o[4],
        w: o[5],
        d: o[6],
        c: Math.cos(o[4]),
        s: Math.sin(o[4]),
        reach: Math.hypot(o[5], o[6]),
      },
);

const SIZE = 6,
  grid = new Map(),
  key = (i, j) => i * 4096 + j;
for (const o of SOLIDS)
  for (let i = Math.floor((o.x - o.reach) / SIZE); i <= Math.floor((o.x + o.reach) / SIZE); i++)
    for (let j = Math.floor((o.z - o.reach) / SIZE); j <= Math.floor((o.z + o.reach) / SIZE); j++)
      (grid.get(key(i, j)) ?? grid.set(key(i, j), []).get(key(i, j))).push(o);

/** Adds a solid made outside the town's drawing code: the furniture in the rooms you can walk into. */
export function addSolid(o) {
  if (o.r !== undefined) o.reach = o.r;
  else {
    o.c = Math.cos(o.a);
    o.s = Math.sin(o.a);
    o.reach = Math.hypot(o.w, o.d);
  }
  SOLIDS.push(o);
  for (let i = Math.floor((o.x - o.reach) / SIZE); i <= Math.floor((o.x + o.reach) / SIZE); i++)
    for (let j = Math.floor((o.z - o.reach) / SIZE); j <= Math.floor((o.z + o.reach) / SIZE); j++)
      (grid.get(key(i, j)) ?? grid.set(key(i, j), []).get(key(i, j))).push(o);
}

/** The solids that might touch a circle at x, z of radius r. */
export function nearby(x, z, r) {
  const out = new Set();
  for (let i = Math.floor((x - r) / SIZE); i <= Math.floor((x + r) / SIZE); i++)
    for (let j = Math.floor((z - r) / SIZE); j <= Math.floor((z + r) / SIZE); j++)
      for (const o of grid.get(key(i, j)) ?? []) if (!o.off) out.add(o); /* off: knocked down (fixtures.js) */
  return out;
}

/** How far the circle at p reaches into o, and which way is out (a unit vector). Null when they do not touch. */
export function overlap(p, r, o) {
  const dx = p.x - o.x,
    dz = p.z - o.z;
  if (o.r !== undefined) {
    const d = Math.hypot(dx, dz),
      reach = r + o.r - d;
    return reach > 0 ? { depth: reach, x: d > 1e-6 ? dx / d : 1, z: d > 1e-6 ? dz / d : 0 } : null;
  }
  const u = dx * o.c - dz * o.s,
    f = dx * o.s + dz * o.c,
    cu = Math.max(-o.w, Math.min(o.w, u)),
    cf = Math.max(-o.d, Math.min(o.d, f)),
    eu = u - cu,
    ef = f - cf,
    d = Math.hypot(eu, ef);
  let nu, nf, depth;
  if (d > 1e-6) {
    if (d >= r) return null;
    nu = eu / d;
    nf = ef / d;
    depth = r - d;
  } else {
    const out = [
      [o.w - u, 1, 0],
      [u + o.w, -1, 0],
      [o.d - f, 0, 1],
      [f + o.d, 0, -1],
    ].sort((a, b) => a[0] - b[0])[0];
    nu = out[1];
    nf = out[2];
    depth = out[0] + r;
  } // the centre is inside: out by the nearest side
  return { depth, x: nu * o.c + nf * o.s, z: -nu * o.s + nf * o.c };
}

/** Push a circle out of every solid it overlaps. `feet` is how high its feet are: whatever they are above is not in the way.
 *  Returns the solid it hit hardest, or null. */
export function shove(p, r, feet = 0) {
  let worst = null,
    most = 0;
  for (let pass = 0; pass < 5; pass++) {
    // a corner between two things takes more than one push
    let moved = false;
    for (const o of nearby(p.x, p.z, r)) {
      if (feet >= o.top - .02) continue;
      const h = overlap(p, r, o);
      if (!h) continue;
      p.x += h.x * h.depth;
      p.z += h.z * h.depth;
      moved = true;
      if (h.depth > most) {
        most = h.depth;
        worst = o;
      }
    }
    if (!moved) break;
  }
  return worst;
}

/** A way to walk that bends round what is just ahead: give it where you are and the way you want to go (a unit vector).
 *  Used by "walk to the marker", the test bots and anyone else who follows a route. `people` are rounds to pass by too. */
export function steer(p, x, z, r = .45, people = []) {
  let ax = 0,
    az = 0;
  for (const ahead of [.5, 1.1, 1.7, 2.4]) {
    const q = { x: p.x + x * ahead, z: p.z + z * ahead };
    for (const o of [...nearby(q.x, q.z, r + .2), ...people]) {
      const h = overlap(q, r + .2, o);
      if (!h) continue;
      const side = (o.x - p.x) * z - (o.z - p.z) * x > 0 ? 1 : -1,
        w = h.depth / ahead; // pass on the side away from its middle
      ax += (h.x - side * z) * w;
      az += (h.z + side * x) * w;
    }
  }
  const nx = x + ax * 2,
    nz = z + az * 2,
    l = Math.hypot(nx, nz) || 1;
  return { x: nx / l, z: nz / l };
}

/** Is somebody on their way to q getting any nearer? Jittering on the spot against a fence looks like moving, so this goes by the
 *  distance still to go: no nearer for two seconds, and they step aside for a moment, first one way and then the other.
 *  Returns the direction to step in meanwhile, or null to carry on. */
export function headway(o, q, d, dt) {
  let h = o.hw;
  if (!h || h.x !== q.x || h.z !== q.z) h = o.hw = { x: q.x, z: q.z, best: d, t: 0, side: 1, off: 0 };
  if (h.off > 0) {
    h.off -= dt;
    const l = d || 1,
      x = (q.x - o.x) / l,
      z = (q.z - o.z) / l;
    if (h.off <= 0) {
      h.best = Infinity;
      h.t = 0;
    }
    return { x: -z * h.side - x * .35, z: x * h.side - z * .35 };
  }
  if (d < h.best - .25) {
    h.best = d;
    h.t = 0;
  } else if ((h.t += dt) > 2) {
    h.side = -h.side;
    h.n = (h.n ?? 0) + 1;
    h.off = .7 + Math.min(2.5, h.n * .4);
  }
  return null;
}

/** The highest top under a point that feet at height `feet` are above (with a little give at the edges), or -Infinity. */
export function floorAt(x, z, feet, r = .18) {
  let best = -Infinity;
  const p = { x, z };
  for (const o of nearby(x, z, r)) if (o.top <= feet + .02 && o.top > best && overlap(p, r, o)) best = o.top;
  return best;
}
