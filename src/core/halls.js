// The big buildings without a room to visit: the Council House, Vane House, the chapel, the Harbour Office, the Cable Works.
// Behind the street door is a small hall with a passage off to one side. Whoever belongs there walks in and round the corner,
// and comes out the same way, so that nobody vanishes on the pavement or steps out of a shut door.
import { BUILDINGS, PLACES, collide } from './city.js';

/** The hall: half its width, how deep it is, and between which depths the passage opens off it, as far as it runs. */
export const HALL = { w: .75, d: 1.95, from: .8, to: 1.8, run: 1.7, high: 2.15 };
const MID = (HALL.from + HALL.to) / 2;
export const HALLS = Object.fromEntries(
  Object.entries(PLACES).flatMap(([id, p]) => {
    const b = BUILDINGS.find((q) => q.place === id);
    if (!b || b.hollow) return [];
    const out = p.door === 'n' ? -1 : 1,
      x = (b.x0 + b.x1) / 2,
      face =
        out > 0
          ? b.z1
          : b.z0; /* the passage is on your right as you come in from the south, on your left from the north: always to the east */
    return [
      [
        id,
        {
          id,
          door: { x, z: face, out },
          front: { x, z: face + out * 1.5 },
          hall: { x, z: face - out * MID },
          nook: { x: x + HALL.w + HALL.run * .5, z: face - out * MID },
        },
      ],
    ];
  }),
);
const LIST = Object.values(HALLS),
  via = (...points) => points.map((q) => ({ x: q.x, z: q.z, garden: true }));
/** Which hall somebody is in, if any, and whether they are round the corner, where nobody in the street can see them. */
export const hallAt = (n) =>
  LIST.find((h) => {
    const deep = (h.door.z - n.z) * h.door.out;
    return deep > -.05 && deep < HALL.d && Math.abs(n.x - h.door.x) < HALL.w + HALL.run;
  }) ?? null;
export const tucked = (n) => {
  const h = hallAt(n);
  return !!h && n.x > h.door.x + HALL.w + .3;
};
/** The open floor of a hall: the doorway, the hall itself, or its passage; not the walls between them. */
export const openFloor = (n) => {
  const h = hallAt(n);
  if (!h) return false;
  const deep = (h.door.z - n.z) * h.door.out,
    side = n.x - h.door.x;
  return Math.abs(side) <= HALL.w || (side > 0 && deep >= HALL.from && deep <= HALL.to);
};
/** How near somebody comes to you in a doorway before they stop and wait: short of touching, which would be a bump. */
export const SHORT = 1;
/** On the way through one of these doors: in the hall, or on the last step before it. The wall on either side does not push them back out. */
export const passing = (n) =>
  !!hallAt(n) ||
  (!!n.path?.[0]?.garden &&
    LIST.some(
      (h) => Math.abs(n.x - h.door.x) < HALL.w && (n.z - h.door.z) * h.door.out > 0 && (n.z - h.door.z) * h.door.out < 1,
    ));
/** In by the door and round the corner. */
export const intoHall = (h) => via(h.front, h.hall, h.nook);
/** The way back to the pavement from wherever in a hall they are; nothing for anybody who is not in one. */
export const outOfHall = (n) => {
  const h = hallAt(n);
  return !h ? [] : n.x > h.door.x + .4 ? via(h.hall, h.front) : via(h.front);
};
/** Which of these doors somebody is on their way through, which way, and how far they still have to go. */
function bound(n) {
  const path = n.path;
  if (!path?.[0]?.garden || n.inside) return null;
  let left = Math.hypot(path[0].x - n.x, path[0].z - n.z),
    i = 0;
  while (path[i + 1]?.garden) {
    left += Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
    i++;
  }
  const q = path[i],
    at = (o) => Math.abs(q.x - o.x) < .01 && Math.abs(q.z - o.z) < .01;
  for (const h of LIST)
    if (at(h.nook)) return { h, into: true, left };
    else if (at(h.front)) return { h, into: false, left };
  return null;
}
const GAP = .86,
  ASIDE = .95,
  PATIENCE = 10,
  everyone = (s) => [...Object.values(s.npcs), ...(s.walkers ?? [])];
const waits = (n, dt, must) => {
  n.queue = must ? (n.queue ?? 0) + dt : 0;
  return must && n.queue < PATIENCE;
};
/** One at a time through a door: behind whoever is ahead, and outside until whoever is coming out is out. Not for ever, should somebody be lying there. */
export function queues(s, n, dt) {
  const me = bound(n);
  if (!me) return false;
  const mine = everyone(s).indexOf(n),
    out = (n.z - me.h.door.z) * me.h.door.out;
  let leaving = false;
  const must = waits(
    n,
    dt,
    everyone(s).some((o, i) => {
      if (o === n || o.inside || Math.abs(o.x - me.h.door.x) > 9 || Math.abs(o.z - me.h.door.z) > 9) return false;
      const his = bound(o);
      if (his?.h !== me.h) return false;
      return his.into === me.into
        ? (his.left < me.left || (his.left === me.left && i < mine)) && Math.hypot(o.x - n.x, o.z - n.z) < GAP
        : (leaving = me.into && !passing(n) && out < 2.8);
    }),
  );
  const off = n.x - me.h.door.x,
    side = off < 0 || (off === 0 && mine % 2) ? -1 : 1;
  if (must && leaving && Math.abs(off) < ASIDE) {
    n.x += side * Math.min(1.6 * dt, ASIDE - Math.abs(off));
    n.moving = true;
    collide(n, .36);
  } /* one step to the side, to let them by */
  else if (!must && me.into && out > .9 && Math.abs(off) > .3 && Math.abs(n.path[0].z - me.h.hall.z) < .01)
    n.path.unshift({ x: me.h.front.x, z: me.h.front.z, garden: true }); /* and back before the door, not in across the frame */
  return must;
}
/** Indoors and about to come out: is somebody just coming in, or only just ahead? */
export function staysIn(s, n, dt) {
  const h = n.inside && tucked(n) ? hallAt(n) : null;
  if (!h) return false;
  return waits(
    n,
    dt,
    everyone(s).some(
      (o) =>
        o !== n &&
        !o.inside &&
        (hallAt(o) === h || passing(o)) &&
        Math.abs(o.x - h.door.x) < 4 &&
        Math.abs(o.z - h.door.z) < 4 &&
        (bound(o)?.into || Math.hypot(o.x - n.x, o.z - n.z) < GAP),
    ),
  );
}
/** The way from the corner to the front step and how far along it, 0 to 1: where that is, and which way it leads. */
export function along(points, k) {
  const legs = points.slice(1).map((q, i) => Math.hypot(q.x - points[i].x, q.z - points[i].z)),
    all = legs.reduce((a, b) => a + b, 0);
  let left = Math.max(0, Math.min(1, k)) * all,
    i = 0;
  while (i < legs.length - 1 && left > legs[i]) left -= legs[i++];
  const p = points[i],
    q = points[i + 1],
    f = legs[i] ? Math.min(1, left / legs[i]) : 1;
  return { x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f, a: Math.atan2(q.x - p.x, q.z - p.z), all };
}
