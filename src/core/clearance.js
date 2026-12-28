// People and car bodies. Nobody walks through a car, parked or moving: every step, anyone on foot who ends up inside a car's
// body (a box the size of that kind, turned as the car is) is put back outside it, by the shortest way out, and then out of the
// walls again. People who follow a route see cars as things to walk round, like a bench. A fast car is tested along the whole
// way it went this step (a swept test), so at speed it cannot pass through someone between one step and the next.
import { collide } from './city.js';
import { half, rounds } from './fleet.js';
import { overlap } from './solids.js';

const CELL = 8,
  key = (i, j) => i * 4096 + j;

/** Every car's body as a solid box, in a grid of 8 m cells so each person looks only at the cars near them. */
export function carBodies(s) {
  const grid = new Map(),
    all = [];
  for (const c of [...s.cars, ...s.traffic]) {
    if (c.lv > 1.5) continue; /* up in the car park, over everyone's heads */
    const b = half(c),
      o = { car: c, x: c.x, z: c.z, c: Math.cos(c.a), s: Math.sin(c.a), w: b.w, d: b.d, reach: Math.hypot(b.w, b.d) };
    all.push(o);
    for (let i = Math.floor((o.x - o.reach) / CELL); i <= Math.floor((o.x + o.reach) / CELL); i++)
      for (let j = Math.floor((o.z - o.reach) / CELL); j <= Math.floor((o.z + o.reach) / CELL); j++)
        (grid.get(key(i, j)) ?? grid.set(key(i, j), []).get(key(i, j))).push(o);
  }
  return {
    all,
    near(x, z, r) {
      const out = new Set();
      for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
        for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
          for (const o of grid.get(key(i, j)) ?? []) out.add(o);
      return out;
    },
  };
}

/** Put a person of radius r outside every car body they overlap. Returns the car pushed against hardest, or null. */
export function outOfCars(bodies, p, r, skip = null) {
  let worst = null,
    most = 0;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const o of bodies.near(p.x, p.z, r)) {
      if (o.car === skip) continue;
      const h = overlap(p, r, o);
      if (!h) continue;
      p.x += h.x * h.depth;
      p.z += h.z * h.depth;
      moved = true;
      if (h.depth > most) {
        most = h.depth;
        worst = o.car;
      }
    }
    if (!moved) break;
  }
  return worst;
}

/** Car bodies near p, as obstacles for steer() to bend a route round. */
export const carsInTheWay = (bodies, p, reach = 4) => [...bodies.near(p.x, p.z, reach)];

/** Closest a person at p came to car c on its way from (px, pz) to where it is now: the gap left between the body's rounds
 *  and the person (negative when they met). */
export function sweptGap(c, from, p) {
  const s = Math.sin(c.a),
    k = Math.cos(c.a);
  let gap = Infinity;
  for (const [o, r] of rounds(c)) {
    const ax = (from?.x ?? c.x) + s * o,
      az = (from?.z ?? c.z) + k * o,
      bx = c.x + s * o,
      bz = c.z + k * o,
      ux = bx - ax,
      uz = bz - az,
      l2 = ux * ux + uz * uz;
    const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((p.x - ax) * ux + (p.z - az) * uz) / l2)) : 0;
    gap = Math.min(gap, Math.hypot(p.x - (ax + ux * t), p.z - (az + uz * t)) - r);
  }
  return gap;
}

/** The pass after everyone has moved: the story's people and the passers-by back outside any car they ended up in. A car
 *  that nudged someone at walking pace is reported (they step aside, and may say so); faster than that is a knock, handled
 *  before this. */
export function keepClear(game, R_THEM, R_WALKER) {
  const s = game.state,
    bodies = carBodies(s),
    nudged = [];
  const one = (id, p, r) => {
    if (p.inside || p.riding) return;
    for (let k = 0; k < 3; k++) {
      const c = outOfCars(bodies, p, r);
      if (!c) break;
      if (k === 0) nudged.push({ id, p, c });
      collide(p, r);
    }
  };
  for (const [id, n] of Object.entries(s.npcs)) one(id, n, R_THEM);
  for (const w of s.walkers ?? []) one(null, w, R_WALKER);
  return nudged;
}
