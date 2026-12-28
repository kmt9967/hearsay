// Houses you can walk into: eight of the detached houses uptown. Two storeys of real rooms behind the porch: living room,
// kitchen, stairs, landing, bedrooms, bathroom, with furniture you walk round. Three are to let or for sale; five are lived in
// by people you pass in the street (living.js says what happens when you walk in on them).
//
// Positions are in the house's own terms, as for the rooms behind the shop doors: `u` across from the left wall as you come in,
// `v` in from the front wall, in metres, inside the walls. `flip` mirrors a plan, so its neighbour is not the same house again.
import { level, STOREYS } from './decks.js';

export const T = .3,
  DOOR = 1.1,
  IN = 8.4,
  DEEP = 7; // outer walls; front door; the inside, across and deep
/** The height of an inside doorway. */
export const LINTEL = 2.08;
export const LOW = .69,
  GROUND = 3.55,
  HIGH = GROUND + .06,
  HEAD = 2.55; // floor of the ground storey (level with the porch), where the upper windows start from, the upper floor, height of the rooms upstairs

/** The houses, by their number. `plan` and `flip` lay out the rooms, `look` picks the colours, `who` is the passer-by who lives there. */
export const SPECS = {
  104: { plan: 'side', look: 0, sale: { rent: 24, buy: 190 } },
  203: { plan: 'hall', flip: true, look: 1, sale: { rent: 30, buy: 240 } },
  244: { plan: 'side', flip: true, look: 2, sale: { rent: 36, buy: 310 } },
  121: { plan: 'hall', look: 3, who: 0 },
  141: { plan: 'side', look: 4, who: 4 },
  223: { plan: 'side', flip: true, look: 5, who: 6 },
  251: { plan: 'hall', flip: true, look: 6, who: 7 },
  262: { plan: 'hall', look: 7, who: 15 },
};
/** Inside walls: ['h', v, u0, u1, gaps] runs across, ['v', u, v0, v1, gaps] runs back; a gap is a doorway [from, to]. */
const PLANS = {
  side: {
    // the stairs up the left wall, out of the living room; the kitchen behind it
    stair: { u0: 0, u1: 1, v0: 1.7, v1: 5.9 },
    down: [['h', 3.9, 1, IN, [[3.4, 4.9]]]],
    up: [
      [
        'v',
        2.2,
        0,
        DEEP,
        [
          [2.2, 3.05],
          [4.2, 5],
        ],
      ],
      ['h', 3.5, 2.2, IN, [[5.7, 6.5]]],
      ['v', 4.95, 3.5, DEEP, []],
    ],
    things: [
      ['sofa', 6.9, 2.6, 2, 2.1, .9, 0],
      ['tv', 6.9, .34, 0, 1.5, .5, 0],
      ['low', 6.9, 1.33, 0, 1.1, .46, 0],
      ['armchair', 4.9, 3.2, 2, .85, .85, 0],
      ['books', 5.3, .2, 0, 1, .34, 0],
      ['plant', 8.05, 3.5, 0, .5, .5, 0],
      ['stand', 2.2, .28, 0, .9, .4, 0],
      ['units', 5.6, 6.68, 2, 4.4, .62, 0],
      ['fridge', 8.02, 6.62, 2, .74, .7, 0],
      ['dining', 6.5, 5, 0, 1.3, .85, 0],
      ['chair', 5.5, 5, 1, .42, .42, 0],
      ['chair', 7.5, 5, 3, .42, .42, 0],
      ['larder', 2.6, 6.72, 2, 1.1, .5, 0],
      ['bed', 7.34, 1.75, 3, 1.7, 2.1, 1],
      ['side', 8.15, .5, 3, .42, .42, 1],
      ['wardrobe', 2.96, .32, 0, 1.3, .58, 1],
      ['chest', 4.9, 3.22, 2, 1, .45, 1],
      ['bath', 3.6, 6.6, 2, 1.7, .72, 1],
      ['toilet', 4.6, 4.5, 3, .42, .62, 1],
      ['basin', 3.4, 3.76, 0, .6, .45, 1],
      ['desk', 7.3, 6.65, 2, 1.4, .62, 1],
      ['chair', 7.3, 6, 0, .42, .42, 1],
      ['books', 8.2, 4.3, 3, 1, .34, 1],
      ['box', 5.3, 6.72, 2, .5, .45, 1],
    ],
    sofa: [6.9, 2.5, 2],
    cook: [5.7, 5.98],
    bed: [5.9, 1.75],
    wardrobe: [3, 1.05],
    safe: [5.45, 6.05],
    wash: [3.4, 4.4],
    spots: {
      cook: [5.7, 5.95, 0, 0],
      eat: [5.5, 5, 1, 0],
      sofa: [6.9, 2.5, 2, 0],
      sleep: [7.34, 1.75, 3, 1],
      desk: [7.3, 6, 0, 1],
      talk: [5.5, 5, 1, 0],
      guest: [7.5, 5, 3, 0],
    },
  },
  hall: {
    // a hall through the middle with the stairs in it, and a room or two each side
    stair: { u0: 4.35, u1: 5.3, v0: 2.2, v1: 6.2 },
    down: [
      [
        'v',
        3.1,
        0,
        DEEP,
        [
          [1.1, 2.1],
          [5.4, 6.3],
        ],
      ],
      [
        'v',
        5.35,
        0,
        DEEP,
        [
          [.9, 1.75],
          [6.22, 6.98],
        ],
      ],
      ['h', 3.35, 5.35, IN, []],
    ],
    up: [
      ['v', 3.1, 0, DEEP, [[3.4, 4.25]]],
      [
        'v',
        5.35,
        0,
        DEEP,
        [
          [.9, 1.75],
          [6.22, 6.98],
        ],
      ],
      ['h', 3.35, 5.35, IN, []],
    ],
    things: [
      ['sofa', .55, 2.9, 1, 2.1, .9, 0],
      ['tv', 2.82, 3.3, 3, 1.4, .46, 0],
      ['low', 1.84, 2.9, 1, .9, .4, 0],
      ['books', 2.38, .2, 0, 1, .34, 0],
      ['dining', 1.35, 5.65, 0, 1.2, .8, 0],
      ['chair', 1.35, 4.95, 0, .42, .42, 0],
      ['chair', 1.35, 6.37, 2, .42, .42, 0],
      ['plant', .4, 6.6, 0, .5, .5, 0],
      ['desk', 8.05, 1.6, 3, 1.4, .62, 0],
      ['chair', 7.4, 1.6, 1, .42, .42, 0],
      ['armchair', 6.4, 2.75, 2, .85, .85, 0],
      ['books', 6.1, .2, 0, 1, .34, 0],
      ['stand', 3.33, .55, 1, .8, .34, 0],
      ['units', 8.08, 5.2, 3, 3.2, .62, 0],
      ['fridge', 6, 3.74, 0, .74, .7, 0],
      ['larder', 7.2, 3.62, 0, .9, .44, 0],
      ['bed', 1.06, 5.5, 1, 1.7, 2.1, 1],
      ['side', .25, 4.25, 1, .42, .42, 1],
      ['wardrobe', 2.76, 1.15, 3, 1.4, .56, 1],
      ['chest', .26, 2.2, 1, 1, .45, 1],
      ['box', 2.8, 2.4, 3, .5, .45, 1],
      ['bed', 7.38, 1.6, 3, 1, 2, 1],
      ['desk', 6.7, 3.04, 2, 1.1, .5, 1],
      ['chair', 6.7, 2.5, 0, .42, .42, 1],
      ['bath', 7.5, 3.8, 0, 1.6, .72, 1],
      ['toilet', 8.05, 5.4, 3, .42, .62, 1],
      ['basin', 8.13, 6.4, 3, .6, .45, 1],
    ],
    sofa: [.6, 2.9, 1],
    cook: [7.3, 5.2],
    bed: [2.55, 5.5],
    wardrobe: [2, 1.15],
    safe: [2.15, 2.4],
    wash: [7.5, 6.4],
    spots: {
      cook: [7.32, 5.2, 1, 0],
      eat: [1.35, 4.95, 0, 0],
      sofa: [.6, 2.9, 1, 0],
      sleep: [1.06, 5.5, 1, 1],
      desk: [7.4, 1.6, 1, 0],
      talk: [1.35, 4.95, 0, 0],
      guest: [1.35, 6.37, 2, 0],
    },
  },
};
/** Which way a thing faces: 0 in from the front wall, 1 to the right, 2 to the front, 3 to the left. */
const WAY = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
const WALLS_UP = (y) => y > LOW + 1.5;

export const LIST = [],
  STEPS = 15; // STEPS: in each staircase
const at = new Map(),
  CELL = 12;
/** Makes building `b` (a detached house) one you can go into, if its number is on the list. */
export function openHouse(b) {
  const spec = SPECS[b.num];
  if (!spec) return null;
  const plan = PLANS[spec.plan],
    n = b.front === 'n',
    x0 = b.x0 + T,
    x1 = b.x1 - T,
    z0 = b.z0 + T,
    z1 = b.z1 - T,
    F = (u) => (spec.flip ? IN - u : u);
  const P = (u, v) => ({ x: n ? x1 - F(u) : x0 + F(u), z: n ? z0 + v : z1 - v }),
    R = (u0, v0, u1, v1) => {
      const a = P(u0, v0),
        c = P(u1, v1);
      return { x0: Math.min(a.x, c.x), x1: Math.max(a.x, c.x), z0: Math.min(a.z, c.z), z1: Math.max(a.z, c.z) };
    };
  const turn = (w) => {
      const [du, dv] = WAY[w],
        a = P(0, 0),
        c = P(du, dv);
      return Math.atan2(c.x - a.x, c.z - a.z);
    },
    spot = ([u, v, w = 0, up = 0]) => ({ ...P(u, v), a: turn(w), up, lv: up ? HIGH : LOW });
  const walls = [],
    add = (r, lo, hi) => walls.push({ ...r, lo, hi }),
    S = plan.stair;
  for (const [list, lo, hi] of [
    [plan.down, -1, LOW + 1.5],
    [plan.up, LOW + 1.5, 99],
  ])
    for (const [way, k, a, e, gaps] of list) {
      let q = a;
      for (const [g0, g1] of [...gaps, [e, e]]) {
        if (g0 > q + .01) add(way === 'h' ? R(q, k - .05, g0, k + .05) : R(k - .05, q, k + .05, g0), lo, hi);
        q = g1;
      }
    }
  if (S.u0 > .1) add(R(S.u0 - .05, S.v0 + .25, S.u0 + .05, S.v1), -1, 99);
  else add(R(S.u1 - .05, S.v0 + .25, S.u1 + .05, S.v1), -1, 99); // the side of the stairs: a rail, and a cupboard under them
  add(R(S.u0, S.v1 - .05, S.u1, S.v1 + .05), -1, LOW + 1.5);
  add(R(S.u0, S.v0 - .05, S.u1, S.v0 + .05), HIGH - .3, 99);
  const things = plan.things.map(([kind, u, v, w, wide, deep, up]) => {
    const s = w % 2,
      hu = (s ? deep : wide) / 2,
      hv = (s ? wide : deep) / 2,
      r = R(u - hu, v - hv, u + hu, v + hv);
    return { kind, ...P(u, v), a: turn(w), wide, deep, up, box: r };
  });
  for (const t of things) add(t.box, t.up ? LOW + 1.5 : -1, t.up ? 99 : LOW + 1.5);
  const cx = (b.x0 + b.x1) / 2,
    out = n ? -1 : 1,
    fz = n ? b.z0 : b.z1,
    shell = [
      { x0: b.x0, x1: x0, z0: b.z0, z1: b.z1 },
      { x0: x1, x1: b.x1, z0: b.z0, z1: b.z1 },
      n ? { x0: b.x0, x1: b.x1, z0: z1, z1: b.z1 } : { x0: b.x0, x1: b.x1, z0: b.z0, z1: z0 },
    ];
  const fa = n ? b.z0 : z1,
    fb = n ? z0 : b.z1;
  shell.push({ x0: b.x0, x1: cx - DOOR / 2, z0: fa, z1: fb }, { x0: cx + DOOR / 2, x1: b.x1, z0: fa, z1: fb });
  const h = {
    id: b.num,
    b,
    ...spec,
    spec: plan,
    n,
    x0,
    x1,
    z0,
    z1,
    P,
    R,
    turn,
    walls,
    shell,
    things,
    stair: { ...S, ...R(S.u0, S.v0, S.u1, S.v1) },
    door: { x: cx, z: fz, out },
    gate: { x0: cx - DOOR / 2, x1: cx + DOOR / 2, z0: fa, z1: fb },
    shut: true,
    step: { x: cx, z: fz + out * 1.1 },
    path: { x: cx, z: fz + out * 3.4 },
  };
  for (const k of ['cook', 'wash', 'bed', 'wardrobe', 'safe']) {
    const up = k === 'cook' ? 0 : 1;
    h[k] = { ...P(...plan[k]), up };
  }
  h.seat = spot([...plan.sofa, 0]);
  h.spots = Object.fromEntries(Object.entries(plan.spots).map(([k, q]) => [k, spot(q)]));
  {
    const t = things.find((q) => q.kind === 'units'),
      n = Math.round(t.wide / .6),
      k = t.wide / n,
      u = -t.wide / 2 + k * (n - 1.5),
      v = t.deep / 2 + .36,
      s = Math.sin(t.a),
      c = Math.cos(t.a),
      at = { x: t.x + u * c + v * s, z: t.z - u * s + v * c };
    h.cook = { ...at, up: 0 };
    h.spots.cook = { ...at, a: t.a + Math.PI, up: 0, lv: LOW };
  } /* the cook stands at the hob, wherever the plan and its mirror put it */
  b.home = h;
  LIST.push(h);
  for (let i = Math.floor((b.x0 - 3) / CELL); i <= (b.x1 + 3) / CELL; i++)
    for (let j = Math.floor((b.z0 - 3) / CELL); j <= (b.z1 + 3) / CELL; j++) {
      const k = i * 1024 + j;
      (at.get(k) ?? at.set(k, []).get(k)).push(h);
    }
  return h;
}
/** The open house somebody at (x, z) is inside, or null. The doorway itself counts. */
export function homeAt(x, z) {
  const near = at.get(Math.floor(x / CELL) * 1024 + Math.floor(z / CELL));
  if (!near) return null;
  for (const h of near) {
    if (x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) return h;
    const g = h.gate;
    if (x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1) return h;
  }
  return null;
}
/** The floor under (x, z) for somebody whose own is at height y. */
export function homeFloor(h, x, z, y) {
  const S = h.stair;
  if (x > S.x0 && x < S.x1 && z > S.z0 && z < S.z1) {
    const v = h.n ? z - h.z0 : h.z1 - z;
    return LOW + (HIGH - LOW) * Math.max(0, Math.min(1, (v - S.v0) / (S.v1 - S.v0)));
  }
  return y + .6 >= HIGH ? HIGH : LOW;
}
STOREYS.push((x, z, y) => {
  const h = homeAt(x, z);
  return h && homeFloor(h, x, z, y);
});
/** Pushes a circle out of the house's walls and furniture on the floor meant now. A house whose door is shut keeps out whoever is outside. */
export function homeWalls(h, p, r) {
  let hit = false;
  const y = level.y,
    one = (b) => {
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
  const within = p.x > h.x0 - .02 && p.x < h.x1 + .02 && p.z > h.z0 - .02 && p.z < h.z1 + .02;
  for (const w of h.shell) one(w);
  if (WALLS_UP(y) || (h.shut && !within)) one(h.gate);
  if (within) for (const w of h.walls) if (y >= w.lo && y < w.hi) one(w);
  return hit;
}
/** What the camera cannot see through from inside: walls, the floor between (with the stairs' opening) and the ceiling, as boxes with a height. */
export function homeBoxes(h) {
  if (h.boxes) return h.boxes;
  const out = (h.boxes = []),
    add = (r, y0, y1) => out.push({ ...r, y0, y1 }),
    S = h.stair,
    top = HIGH + HEAD;
  for (const w of h.shell) add(w, 0, h.b.h);
  add(h.gate, LOW + 2, h.b.h);
  add({ x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z1 }, top, h.b.h);
  const flat = (u0, v0, u1, v1) => {
    if (u1 > u0 + .01 && v1 > v0 + .01) add(h.R(u0, v0, u1, v1), HIGH - .22, HIGH);
  };
  flat(0, 0, IN, S.v0);
  flat(0, S.v1, IN, DEEP);
  flat(0, S.v0, S.u0, S.v1);
  flat(S.u1, S.v0, IN, S.v1);
  for (const [list, y0, y1] of [
    [h.spec.down, LOW, HIGH - .2],
    [h.spec.up, HIGH, top],
  ])
    for (const [way, k, a, e, gaps] of list) {
      let q = a;
      const put = (a0, a1, lo) => add(way === 'h' ? h.R(a0, k - .05, a1, k + .05) : h.R(k - .05, a0, k + .05, a1), lo, y1);
      for (const [g0, g1] of [...gaps, [e, e]]) {
        if (g0 > q + .01) put(q, g0, y0);
        if (g1 > g0) put(g0, g1, y0 + LINTEL);
        q = g1;
      }
    } /* and the wall over each doorway */
  return out;
}
/** The windows of a wall, as houses.js sets them outside: [middle, bottom, top] along it from its left as seen from the street. */
export const WINDOW = 1.05;
export function windows(len, h, storey, door = false) {
  const cols = Math.max(1, Math.floor((len - 1) / 2.6)),
    gap = len / cols,
    floors = Math.max(1, Math.round((h - GROUND) / 3.25) + 1),
    rise = (h - GROUND) / Math.max(1, floors - 1),
    y = storey ? GROUND + .78 : 1.15,
    t = y + Math.min(1.65, storey ? rise - 1.15 : GROUND - 1.7);
  return Array.from({ length: cols }, (_, c) => [gap * (c + .5), y, t]).filter(
    (_, c) => !(door && !storey && c === Math.floor(cols / 2)),
  );
}
