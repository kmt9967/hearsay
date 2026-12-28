// The multi-storey car park on the Strip: the one building with floors above the street that you can drive and walk on.
// Everything else in the rules is a map seen from above, with one height at each place. Here there are four, one over the
// other, so whoever is inside carries the height of the floor they are on (`lv`, in metres; nothing on the street), and `level.y`
// says whose floor is meant while the rules, or the drawing, deal with them. groundAt() and collide() in city.js ask here.
// Plan (x east, z south): the way in and out is on the west, straight in line with the ramps, which climb one over the other
// along the south side, all to the east. From the top of one you go round to the left (north, west, south) to the next, and on
// the way down round to the right: one wide loop a floor, about the turning circle of an ordinary car. The bays and the stairs
// stand in the middle of the loop.

export const X0 = 408.7,
  X1 = 439.3,
  Z0 = 144.7,
  Z1 = 175.3;
export const LEVELS = [.14, 3.04, 5.94, 8.84],
  RISE = 2.9,
  TOP = LEVELS[3],
  PARAPET = 1.05;
/** The ramps: where they start and end, and their two sides. The first and last metre and a bit are eased, so no car grounds. */
export const RAMP = { x0: 417, x1: 431, z0: 169.1, z1: 175.05, ease: 1.2 };
/** The stairs: the flight climbs north; the way back to the foot of the next one runs beside it. Doors at both ends, on every floor. */
export const STAIR = {
  x0: 429.35,
  x1: 430.6,
  z0: 155.1,
  z1: 159.6,
  box: { x0: 427.7, x1: 430.75, z0: 152.1, z1: 162.1 },
  door: [427.95, 429.2],
};
/** Steps in each flight of its stairs. */
export const FLIGHT = 16;
/** Bays, back to back: the north row and the south row, their lines BAY apart from x0. `a` is the way a car stands that drove straight in. */
export const BAY = 2.65,
  ROWS = [
    { z0: 152.1, z1: 157.1, x0: 417.1, n: 4, a: 0 },
    { z0: 157.1, z1: 162.1, x0: 417.1, n: 4, a: Math.PI },
  ];
/** Strip lights under every deck: how high over the floor, and the lines they run along. */
export const STRIP = 2.56,
  STRIPS = [148.6, 157.1, 165.6];
/** Ways in on foot: from the north pavement, and beside the way in for cars. */
export const GAPS = { n: [422.6, 425], w: [166.9, 168.5] };
export const bayAt = (row, n) => {
  const r = ROWS[row];
  return { x: r.x0 + (n + .5) * BAY, z: (r.z0 + r.z1) / 2, a: r.a };
};

/** Whose floor is meant just now: the height it is at. */
export const level = { y: 0 };
/** Does fn with the level set to that of someone or some car. */
export function on(o, fn) {
  const was = level.y;
  level.y = o?.lv ?? 0;
  try {
    return fn();
  } finally {
    level.y = was;
  }
}
export const inside = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1;

/** Height along a slope from 0 to 1, with both ends eased. */
export function rise(u, e) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const s = 1 / (1 - e);
  return u < e ? (s * u * u) / (2 * e) : u > 1 - e ? 1 - (s * (1 - u) ** 2) / (2 * e) : s * (u - e / 2);
}
const E = RAMP.ease / (RAMP.x1 - RAMP.x0),
  inRamp = (x, z) => x > RAMP.x0 && x < RAMP.x1 && z > RAMP.z0 && z < RAMP.z1,
  inStair = (x, z) => z > STAIR.z0 && z < STAIR.z1 && x > STAIR.x0 - .1 && x < STAIR.box.x1;
const slope = (x, z) =>
  inRamp(x, z) ? rise((x - RAMP.x0) / (RAMP.x1 - RAMP.x0), E) : inStair(x, z) ? (STAIR.z1 - z) / (STAIR.z1 - STAIR.z0) : null;
/** The floor under (x, z) for somebody whose own floor is at height y: the highest one they could step onto. */
export function deckAt(x, z, y) {
  const u = slope(x, z);
  let best = LEVELS[0];
  for (let k = 0; k < 4; k++) {
    const h = u === null || k === 3 ? LEVELS[k] : LEVELS[k] + RISE * u;
    if (u !== null && k === 3) break;
    if (h <= y + .6 && h > best) best = h;
  }
  return best;
}
/** Other buildings with floors of their own (homes.js): each says the floor under a point for somebody at a height, or null outside it. */
export const STOREYS = [];
const floorIn = (x, z, y) => {
  if (inside(x, z)) return deckAt(x, z, y);
  for (const f of STOREYS) {
    const v = f(x, z, y);
    if (v !== null) return v;
  }
  return 0;
};
/** Remembers which floor someone or some car is on now they have moved. Call with the level set to theirs. */
export function settleOn(o) {
  const y = floorIn(o.x, o.z, level.y);
  if (y > .2) o.lv = y;
  else if (o.lv) o.lv = 0;
  level.y = o.lv ?? 0;
}

/** Walls, seen from above, each with the heights of floor it matters to. */
const T = .25,
  W = (x0, z0, x1, z1, lo = -1, hi = 99) => ({ x0, x1, z0, z1, lo, hi });
/** The guard beside a ramp begins this far up it, to leave room to swing round its foot. */
export const SPLAY = 1.6;
export const COLUMNS = [];
for (const x of [ROWS[0].x0, ROWS[0].x0 + 2 * BAY, STAIR.box.x0 + .02])
  for (const z of [ROWS[0].z0 + .4, ROWS[1].z1 - .4]) COLUMNS.push(W(x - .22, z - .22, x + .22, z + .22, -1, TOP - .5));
const B = STAIR.box,
  D = STAIR.door;
export const WALLS = [
  W(X0, Z0, X1, Z0 + T, 1.5),
  W(X0, Z1 - T, X1, Z1),
  W(X0, Z0, X0 + T, Z1, 1.5),
  W(X1 - T, Z0, X1, Z1, 1.5),
  W(RAMP.x0 + SPLAY, RAMP.z0 - .15, RAMP.x1, RAMP.z0 + .05, -1, TOP - .3),
  W(RAMP.x0, RAMP.z0 - .15, RAMP.x1, RAMP.z0 + .05, TOP - .3),
  W(RAMP.x1 - .1, RAMP.z0, RAMP.x1 + .1, RAMP.z1, -1, 1.5),
  W(
    RAMP.x0 - .1,
    RAMP.z0,
    RAMP.x0 + .1,
    RAMP.z1,
    TOP - .3,
  ) /* beside the ramp; under its high end; and at the edge of the hole it leaves in the roof */,
  W(B.x0, B.z0, B.x0 + .15, B.z1),
  W(B.x1 - .15, B.z0, B.x1, B.z1),
  ...[B.z0, B.z1 - .15].flatMap((z) => [W(B.x0, z, D[0], z + .15), W(D[1], z, B.x1, z + .15)]),
  W(STAIR.x0 - .1, STAIR.z0, STAIR.x0, STAIR.z1),
  W(STAIR.x0, STAIR.z0 - .05, B.x1, STAIR.z0 + .05, -1, 1.5),
  W(STAIR.x0, STAIR.z1 - .05, B.x1, STAIR.z1 + .05, TOP - .3),
  ...COLUMNS,
];
/** The two barriers on the way in and out. The state says when they are up (core/parking.js); a car or a person meets one that is down. */
export const ARMS = {
  in: { x0: 409.5, x1: 409.65, z0: 172.35, z1: 175.05, up: false },
  out: { x0: 409.5, x1: 409.65, z0: 169.15, z1: 171.8, up: false },
};
/** The island between the lanes, with the ticket machine. */
export const ISLAND = W(408.9, 171.85, 411, 172.3, -1, 1.5);
WALLS.push(ISLAND, W(X0, RAMP.z0 - .3, X0 + T, RAMP.z0, -1, 1.5));

/** Pushes a circle out of the walls that matter on this floor. Returns true when it touched one. */
export function deckWalls(p, r, y = level.y) {
  if (p.x < X0 - 2 || p.x > X1 + 2 || p.z < Z0 - 2 || p.z > Z1 + 2) return false;
  let hit = false;
  const one = (b) => {
    const dx = p.x - Math.max(b.x0, Math.min(p.x, b.x1)),
      dz = p.z - Math.max(b.z0, Math.min(p.z, b.z1)),
      d = Math.hypot(dx, dz);
    if (d >= r) return;
    hit = true;
    if (d > 1e-6) {
      p.x += (dx / d) * (r - d);
      p.z += (dz / d) * (r - d);
      return;
    }
    const out = [
      [p.x - b.x0, -1, 0],
      [b.x1 - p.x, 1, 0],
      [p.z - b.z0, 0, -1],
      [b.z1 - p.z, 0, 1],
    ].sort((a, c) => a[0] - c[0])[0];
    p.x += out[1] * (out[0] + r);
    p.z += out[2] * (out[0] + r);
  };
  for (const b of WALLS) if (y >= b.lo && y < b.hi) one(b);
  if (y < 1.5) for (const a of Object.values(ARMS)) if (!a.up) one(a);
  return hit;
}
/** On the same floor, near enough to touch: a car (or anyone with an `lv`) against the level meant now. */
export const same = (o) => Math.abs((o.lv ?? 0) - level.y) < 1.5;
export const together = (a, b) => Math.abs((a.lv ?? 0) - (b.lv ?? 0)) < 1.5;

/** The floor you come to going from one place to another across the floors, a metre at a time. */
export function along(x0, z0, x1, z1, y) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 1.5));
  for (let k = 1; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n,
      z = z0 + ((z1 - z0) * k) / n;
    if (!inside(x, z)) return y;
    y = deckAt(x, z, y);
  }
  return y;
}
let solid = null;
/** Everything in the building a camera cannot see through, as boxes with a height: decks, ramps (in short lengths) and walls. */
export function boxes() {
  if (solid) return solid;
  solid = [];
  const add = (x0, z0, x1, z1, y0, y1) => solid.push({ x0, z0, x1, z1, y0, y1 });
  for (const y of LEVELS.slice(1))
    for (const [a, b, c, d] of [
      [X0, Z0, STAIR.x0, RAMP.z0],
      [B.x1, Z0, X1, RAMP.z0],
      [STAIR.x0, Z0, B.x1, STAIR.z0],
      [STAIR.x0, STAIR.z1, B.x1, RAMP.z0],
      [X0, RAMP.z0, RAMP.x0, Z1],
      [RAMP.x1, RAMP.z0, X1, Z1],
    ])
      add(a, b, c, d, y - .25, y);
  for (let k = 0; k < 3; k++)
    for (let n = 0; n < 7; n++) {
      const a = n / 7,
        x = RAMP.x0 + (RAMP.x1 - RAMP.x0) * a,
        y = LEVELS[k] + RISE * rise(a, E);
      add(x, RAMP.z0, x + 2, RAMP.z1, y - .25, y + .1);
    }
  add(B.x0, B.z0, B.x1, B.z0 + .15, 0, TOP + 2.7);
  add(B.x0, B.z1 - .15, B.x1, B.z1, 0, TOP + 2.7);
  add(B.x0, B.z0, B.x0 + .15, B.z1, 0, TOP + 2.7);
  add(B.x1 - .15, B.z0, B.x1, B.z1, 0, TOP + 2.7);
  return solid;
}
