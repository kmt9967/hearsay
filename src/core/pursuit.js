// Where a warden who is after somebody puts their feet. They run straight at whoever they are after while the ground between
// is clear; when it is not (a hedge, a wall, a bench, a parked car, a counter) they go round, by the shortest way that a
// person fits through. They used to push against such a thing for as long as you stood still behind it.
import { collide, roomAt, route } from './city.js';
import { carBodies, outOfCars } from './clearance.js';
import { ROOMS } from './rooms.js';
import { wayAbout } from './shops.js';

const EVERY = .25,
  CELL = .4,
  MOST = 2500,
  AGAIN = 1.5,
  THERE = .75,
  SLIM = .27,
  WIDE = .4,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const plans = new WeakMap(); /* worked out four times a second and never saved: a loaded game works it out again */

/** Does a person of radius r fit here? */
const fits = (x, z, r, cars, skip) => {
  const q = { x, z };
  collide(q, r);
  if (cars) outOfCars(cars, q, r, skip);
  return Math.hypot(q.x - x, q.z - z) < .03;
};
function clear(a, b, r, cars, skip) {
  const n = Math.ceil(dist(a, b) / .2);
  for (let i = 1; i <= n; i++) if (!fits(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, r, cars, skip)) return false;
  return true;
}

/** Round what is in the way out of doors: a search over a fine grid towards `to`; null when it is further than that. */
function search(a, to, cars, skip) {
  const i0 = Math.round(a.x / CELL),
    j0 = Math.round(a.z / CELL),
    X = (i) => i * CELL,
    h = (i, j) => Math.hypot(X(i) - to.x, X(j) - to.z),
    key = (i, j) => i * 8192 + j;
  const heap = [],
    put = (n) => {
      let k = heap.push(n) - 1;
      while (k) {
        const p = (k - 1) >> 1;
        if (heap[p].f <= n.f) break;
        heap[k] = heap[p];
        k = p;
      }
      heap[k] = n;
    };
  const take = () => {
    const top = heap[0],
      n = heap.pop();
    if (heap.length) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
        if (heap[c].f >= n.f) break;
        heap[k] = heap[c];
        k = c;
      }
      heap[k] = n;
    }
    return top;
  };
  const start = { i: i0, j: j0, g: 0, h: h(i0, j0), from: null },
    best = new Map([[key(i0, j0), 0]]),
    ok = new Map(),
    done = new Set();
  start.f = start.h;
  put(start);
  let end = null;
  for (let n = 0; heap.length && n < MOST; n++) {
    const c = take(),
      k = key(c.i, c.j);
    if (done.has(k)) continue;
    done.add(k);
    if (c.h < THERE) {
      end = c;
      break;
    }
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const i = c.i + di,
          j = c.j + dj,
          q = key(i, j);
        if (done.has(q)) continue;
        let free = ok.get(q);
        if (free === undefined) ok.set(q, (free = fits(X(i), X(j), WIDE, cars, skip)));
        if (!free) continue;
        const g = c.g + (di && dj ? 1.4142 : 1) * CELL;
        if (g >= (best.get(q) ?? Infinity)) continue;
        best.set(q, g);
        const e = h(i, j);
        put({ i, j, g, h: e, f: g + e * 1.15, from: c });
      }
  }
  if (!end) return null;
  const way = [];
  for (let c = end; c.from; c = c.from) way.push({ x: X(c.i), z: X(c.j) });
  return way.reverse();
}

/** The point to run at next on the way to `to`. */
export function footwork(game, w, to) {
  let P = plans.get(w);
  const t = game.state.t;
  if (!P || t >= P.next || t < P.t || (P.at && dist(w, P.at) < .3) || dist(P.to, to) > 1.5) {
    plans.set(w, (P = { t, next: t + EVERY, to: { x: to.x, z: to.z }, at: null }));
    const room = roomAt(w.x, w.z),
      r = ROOMS[room];
    if (r && roomAt(to.x, to.z) !== room) return to;
    const you = game.state.player,
      cars = r ? null : carBodies(game.state),
      skip = you.car ? game.car(you.car) : null,
      wide = r ? SLIM : WIDE;
    if (clear(w, to, wide, cars, skip)) return to;
    let way = r ? wayAbout(r, w, to) : search(w, to, cars, skip);
    if (!way && !r) {
      P.next = t + AGAIN;
      const leg = route(w, to).find((q) => dist(q, w) > 1);
      if (!leg) return to;
      if (clear(w, leg, wide, cars, skip)) return (P.at = { x: leg.x, z: leg.z });
      way = search(w, leg, cars, skip) ?? [leg];
    } /* a long fence: by the gate, as anybody would walk there */
    if (!way?.length) return to;
    for (let k = way.length - 1; k >= 0 && !P.at; k -= k > 12 ? 4 : 1)
      if (dist(w, way[k]) > .3 && clear(w, way[k], wide, cars, skip))
        P.at = way[k]; /* the furthest point of the way that is in a clear line */
    P.at ??= way.find((q) => dist(w, q) > .3) ?? null;
  }
  return P.at ?? to;
}
/** Indoors people pass closer to things than they do in the street. */
export const elbows = (w) => (ROOMS[roomAt(w.x, w.z)] ? SLIM : WIDE);
