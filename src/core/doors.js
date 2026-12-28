// Getting to a vehicle: where each model's doors are, which of them you can reach from where you stand, and the way round to
// one. The vehicle is as solid on the way in as at any other time: you walk to the door on your own feet, through the same
// collisions as ever (body.js), and only at the door does getting in begin. Pure arithmetic: no screen, no dice.
import { collide, groundAt } from './city.js';
import { level } from './decks.js';
import { half, kindOf } from './fleet.js';
import { isTwo } from './ride.js';

/** Front doors, measured off the models (metres, + forward): the hinge (out from the middle, along) and the door's rear edge, where the handle is, and the handle's height. */
export const DOOR = {
  saloon: [.87, .76, -.1, .95],
  limousine: [.84, 1.23, .22, .9],
  van: [.98, 1.73, .67, 1.22],
  sedan: [.95, .9, -.34, .82],
  cruiser: [.91, .9, -.23, .82],
  cab: [1.02, .96, -.1, .92],
  ambulance: [1.13, 1.82, .83, 1.08],
  muscle: [1.03, .7, -.6, .76],
  roadster: [.85, .44, -.46, .7],
  pickup: [.97, .95, -.08, .98],
  scout: [1.03, .67, -.24, 1.08],
  wagon: [.96, .88, -.23, .8],
  boxtruck: [1.01, 2.34, 1.29, 1.2],
  bus: [1.17, 3.3, 2.5, 1.6],
  hatch: [.89, .72, -.39, .82],
};
/** A bench across the front, or an open cab with a flat floor: you can slide over to the wheel. The others have a tunnel, a gear lever or a console between two seats. */
export const SLIDE = new Set(['saloon', 'limousine', 'cab', 'van', 'ambulance']);
/** Seconds from the hand on the door to sitting with the engine yours; sliding across; and the same for getting out. */
export const TIME = { in: 2.2, across: 1.1, out: 1.8, mount: 1.3, dismount: 1.0, crawl: 2.6 };
export const REACH = .45,
  OUT = .5,
  WALK = 1.9;

const local = (c, x, z) => ({ x: c.x + Math.cos(c.a) * x + Math.sin(c.a) * z, z: c.z - Math.sin(c.a) * x + Math.cos(c.a) * z });
/** Where you stand to open the door on this side (1 the driver's, -1 the passenger's), or to swing a leg over a two-wheeler. */
export function spotAt(c, side) {
  const H = half(c),
    d = DOOR[kindOf(c)] ?? DOOR.saloon;
  return isTwo(c) ? local(c, side * (H.w + REACH + .02), -.12) : local(c, side * (Math.max(H.w, d[0]) + OUT), d[2] + .06);
}
const feet = (q) => groundAt(q.x, q.z) + .25;
/** How far walls, props and vehicles push a body of this size from here: nothing where there is room to stand. */
export function pushed(game, at, r, skip = null) {
  const q = { x: at.x, z: at.z };
  collide(q, r, feet(q));
  for (const o of [...game.state.cars, ...game.state.traffic])
    if (o !== skip && Math.abs(o.x - at.x) < 5 && Math.abs(o.z - at.z) < 5) game.bodyOut(q, r, o);
  return Math.hypot(q.x - at.x, q.z - at.z);
}
/** Room to stand at this door, and for the door to swing. */
export function roomAtDoor(game, c, side) {
  if (pushed(game, spotAt(c, side), REACH - .05, c) > .16) return false;
  if (isTwo(c)) return true;
  const d = DOOR[kindOf(c)] ?? DOOR.saloon;
  return pushed(game, local(c, side * (d[0] + .5), (d[1] + d[2]) / 2), .3, c) < .16;
}
/** Straight from one spot to another with nothing in between? */
function clear(game, a, b, r) {
  const L = Math.hypot(b.x - a.x, b.z - a.z),
    n = Math.ceil(L / .18);
  for (let k = 1; k < n; k++) {
    const u = k / n;
    if (pushed(game, { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }, r) > .05) return false;
  }
  return true;
}

/** The way on foot from a to b round whatever is there: a search over a small grid, then pulled straight. Null when there is none nearby. */
export function route(game, a, b, r = REACH) {
  if (clear(game, a, b, r - .04)) return [{ x: b.x, z: b.z }];
  const S = .3,
    mx = (a.x + b.x) / 2,
    mz = (a.z + b.z) / 2,
    N = Math.min(26, Math.ceil((Math.hypot(a.x - b.x, a.z - b.z) / 2 + 5) / S)),
    W = 2 * N + 1,
    at = (i) => ({ x: mx + ((i % W) - N) * S, z: mz + (Math.floor(i / W) - N) * S });
  const cell = (p) => (Math.round((p.z - mz) / S) + N) * W + Math.round((p.x - mx) / S) + N,
    from = cell(a),
    to = cell(b),
    free = new Map(),
    open = (i) => {
      if (i === from || i === to) return true;
      let f = free.get(i);
      if (f === undefined) free.set(i, (f = pushed(game, at(i), r) < .05));
      return f;
    };
  const cost = new Map([[from, 0]]),
    back = new Map(),
    done = new Set(),
    far = (i) => {
      const p = at(i);
      return Math.hypot(p.x - b.x, p.z - b.z);
    },
    heap = [[far(from), from]];
  while (heap.length) {
    let m = 0;
    for (let k = 1; k < heap.length; k++) if (heap[k][0] < heap[m][0]) m = k;
    const [, i] = heap[m];
    heap[m] = heap[heap.length - 1];
    heap.pop();
    if (done.has(i)) continue;
    done.add(i);
    if (i === to) break;
    const cx = i % W,
      cz = Math.floor(i / W);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const x = cx + dx,
          z = cz + dz;
        if (x < 0 || z < 0 || x >= W || z >= W) continue;
        const j = z * W + x;
        if (done.has(j) || !open(j)) continue;
        const g = cost.get(i) + Math.hypot(dx, dz) * S;
        if (g < (cost.get(j) ?? 1e9) - 1e-9) {
          cost.set(j, g);
          back.set(j, i);
          heap.push([g + far(j), j]);
        }
      }
  }
  if (!done.has(to)) return null;
  const way = [{ x: b.x, z: b.z }];
  for (let i = back.get(to); i !== undefined && i !== from; i = back.get(i)) way.unshift(at(i));
  const out = [];
  let p = a;
  for (let k = 0; k < way.length;) {
    let n = k;
    for (let j = way.length - 1; j > k; j--)
      if (clear(game, p, way[j], r - .04)) {
        n = j;
        break;
      }
    out.push(way[n]);
    p = way[n];
    k = n + 1;
  }
  return out;
}
export const lengthOf = (a, way) =>
  way.reduce((s, q, k) => s + Math.hypot(q.x - (k ? way[k - 1] : a).x, q.z - (k ? way[k - 1] : a).z), 0);

/** Which door, and the way to it: the quicker of the two where you can slide across, else the driver's. `pull` when somebody sits
 *  at the wheel: from their own side, if it can be reached. Null when no door that would do can be opened or walked to. */
export function planEntry(game, c, pull = 0) {
  const two = isTwo(c),
    p = { x: game.state.player.x, z: game.state.player.z };
  let best = null;
  collide(p, REACH, feet(p));
  for (const o of [...game.state.cars, ...game.state.traffic])
    if (Math.abs(o.x - p.x) < 5 && Math.abs(o.z - p.z) < 5)
      game.bodyOut(p, REACH, o); /* hard up against something: from the nearest place with room */
  for (const side of [1, -1]) {
    if (side < 0 && !two && !SLIDE.has(kindOf(c))) continue;
    if (!roomAtDoor(game, c, side)) continue;
    const spot = spotAt(c, side),
      way = route(game, p, spot);
    if (!way) continue;
    const t = lengthOf(p, way) / 2.6 + (side < 0 && !two ? (pull ? 5 : TIME.across + .6) : 0);
    if (!best || t < best.t) best = { side, spot, way, t };
  }
  return best;
}
/** Somebody standing where the door would swing, or where you would put your feet. */
function someone(game, c, side) {
  if (level.y > 1.5) return false;
  const st = game.state,
    d = DOOR[kindOf(c)] ?? DOOR.saloon,
    at = spotAt(c, side),
    swing = isTwo(c) ? at : local(c, side * (d[0] + .5), (d[1] + d[2]) / 2),
    near = (q) => Math.hypot(q.x - at.x, q.z - at.z) < .55 || Math.hypot(q.x - swing.x, q.z - swing.z) < .6;
  return st.walkers.some(near) || Object.values(st.npcs).some((n) => !n.inside && near(n)) || (st.motorists ?? []).some(near);
}
/** Out by the driver's door; by the far one if something is against it, sliding over or, where there are two seats, climbing
 *  over the middle (`climb`: it takes longer). Never onto a drop. If it is only people who are in the way at both doors, the
 *  one with room is used and they step back. Null when there is no room on either side. */
export function planExit(game, c) {
  const stuck = (c.damage ?? 0) >= 100,
    here = groundAt(c.x, c.z);
  let crowded = null;
  if (c.over) {
    // on its roof or its side: out through a window, or on its side through the windscreen, along the ground
    const d = DOOR[kindOf(c)] ?? DOOR.saloon,
      tip = Math.sin(c.roll ?? 0),
      first = Math.abs(tip) > .5 ? Math.sign(tip) : 1;
    for (const side of [first, -first]) {
      const spot = local(c, side * (half(c).w + .85), Math.abs(tip) > .5 ? d[1] - .12 : (d[1] + d[2]) / 2);
      if (pushed(game, spot, REACH - .05, c) < .16 && Math.abs(groundAt(spot.x, spot.z) - here) < .9)
        return { side, spot, crawl: true };
    }
    return null;
  }
  for (const side of [1, -1]) {
    const spot = spotAt(c, side);
    if (!roomAtDoor(game, c, side) || Math.abs(groundAt(spot.x, spot.z) - here) > .9) continue;
    const way = { side, spot, climb: side < 0 && !isTwo(c) && !stuck && !SLIDE.has(kindOf(c)) };
    if (!someone(game, c, side)) return way;
    crowded ??= way;
  }
  return crowded;
}

/** On the way to the door: the stick for this step, or null when the walk is over (p.approach is then gone). */
export function approach(game, dt, input) {
  const p = game.state.player,
    a = p.approach,
    c = game.car(a.id) ?? game.state.traffic.find((q) => q.id === a.id),
    stop = (why) => {
      p.approach = null;
      game.emit('halted', { why, id: a.id });
      return null;
    };
  const keys = Math.hypot(input.x ?? 0, input.z ?? 0) > .25;
  a.t += dt;
  if (!keys) a.held = false;
  else if (!a.held) return stop('you'); // a fresh push on the stick, or a jump, and you are your own again
  if (input.jump) return stop('you');
  if (!c || p.move || p.down || p.room || a.t > 14) return stop('lost');
  if (Math.abs(c.v ?? 0) > 2.5 || c.over || Math.hypot(c.x - p.x, c.z - p.z) > 11) return stop('gone');
  if (Math.hypot(c.x - a.at.x, c.z - a.at.z) > .25 || a.slow > .6) {
    // it moved, or something stepped into the way: look again
    if (a.slow > .6 && ++a.tries > 3) return stop('blocked');
    const q = planEntry(game, c, a.verb === 'jack' ? 1 : 0);
    if (!q) return stop('blocked');
    Object.assign(a, { way: q.way, side: q.side, at: { x: c.x, z: c.z }, slow: 0 });
  }
  while (a.way.length > 1 && Math.hypot(a.way[0].x - p.x, a.way[0].z - p.z) < .3) a.way.shift();
  const q = a.way[0],
    d = Math.hypot(q.x - p.x, q.z - p.z),
    last = a.way.length === 1;
  a.slow = Math.hypot(p.vx, p.vz) < .25 && a.t > .4 ? a.slow + dt : 0;
  if (last && d < .16) {
    p.approach = null;
    p.vx = p.vz = 0;
    game.enter(a.verb, a.id, true);
    return null;
  }
  const k = (last ? Math.min(1, Math.max(.22, d / 1.1)) : 1) * (input.run ? 1 : .62);
  return { x: ((q.x - p.x) / d) * k, z: ((q.z - p.z) / d) * k, run: !!input.run && d > 1.4 };
}

/** Where to head next to get from a to b without crossing this vehicle: b itself, or the corner to go round. For people the rules only place (the drawing walks them there). */
export function skirt(c, a, b, m = .5) {
  const H = half(c),
    sn = Math.sin(c.a),
    cs = Math.cos(c.a),
    to = (p) => [(p.x - c.x) * cs - (p.z - c.z) * sn, (p.x - c.x) * sn + (p.z - c.z) * cs],
    A = to(a),
    B = to(b),
    w = H.w + .28,
    d = H.d + .28;
  const hits = (p, q) => {
    let t0 = 0,
      t1 = 1;
    for (const [s, e, lim] of [
      [p[0], q[0], w],
      [p[1], q[1], d],
    ]) {
      const v = e - s;
      if (Math.abs(v) < 1e-9) {
        if (Math.abs(s) >= lim) return false;
        continue;
      }
      const u0 = (-lim - s) / v,
        u1 = (lim - s) / v;
      t0 = Math.max(t0, Math.min(u0, u1));
      t1 = Math.min(t1, Math.max(u0, u1));
    }
    return t1 - t0 > 1e-3;
  };
  if (!hits(A, B)) return b;
  let best = null;
  for (const x of [w + m - .28, -w - m + .28])
    for (const z of [d + m - .28, -d - m + .28]) {
      const q = [x, z],
        near = Math.hypot(x - A[0], z - A[1]);
      if (near < .12 || hits(A, q)) continue;
      const t = near + Math.hypot(x - B[0], z - B[1]) + (hits(q, B) ? 2 * Math.min(w, d) : 0);
      if (!best || t < best.t) best = { t, x, z };
    }
  return best ? { x: c.x + best.x * cs + best.z * sn, z: c.z - best.x * sn + best.z * cs } : b;
}
