// The things at the kerb that a car can knock down (core/fixtures.js has the rules), and the drinks machines by the walls.
// kerbside() says where they go while the solids are gathered (tools/solids.mjs); in the game each kind is drawn once and
// repeated, so one that is lying in the road can be moved without redrawing the street.
import * as THREE from 'three';
import {
  BUILDINGS,
  DOORS,
  HOURS,
  PARKED,
  PLACES,
  VENUES,
  blockRect,
  districtOf,
  groundAt,
  inWall,
  roomAt,
} from '../core/city.js';
import { FIXTURES, FRAIL, SPOUT } from '../core/fixtures.js';
import { PLATES } from '../core/doorsteps.js';
import { venueDoor } from '../core/outings.js';
import { SIGNS, WALKS, dice } from '../core/roads.js';
import { DIGS } from '../core/loose.js';
import { SOLIDS } from '../core/solids.js';
import { cellOf } from './houses.js';
import { Mesh } from './mesh.js';
import { LABEL } from './lettering.js';
import { PROP, slab } from './props.js';

const turn = (x, z, a) => {
  const s = Math.sin(a),
    c = Math.cos(a);
  return (r, y, f) => [x + r * c + f * s, y, z - r * s + f * c];
};
const Y = .14;
/** Each drawn at a place, its front towards `a`. */
export const FITTING = {
  meter(m, x, z, a) {
    const P = turn(x, z, a);
    m.turned(
      x,
      z,
      [
        [.07, 0],
        [.07, .03],
        [.032, .06],
        [.03, .98],
        [.05, 1],
      ],
      'paint',
      '#6d7478',
      8,
      Y,
    );
    slab(m, P, -.085, Y + 1, -.055, .085, Y + 1.2, .055, 'paint', '#525c62', '');
    m.turned(
      x,
      z,
      [
        [.085, 1.2],
        [.082, 1.27],
        [.055, 1.33],
        [0, 1.36],
      ],
      'paint',
      '#5d676d',
      10,
      Y,
    );
    slab(m, P, -.05, Y + 1.2, .056, .05, Y + 1.29, .078, 'paint', '#dfe6e2', 'a');
    slab(m, P, -.006, Y + 1.21, .079, .004, Y + 1.27, .082, 'paint', '#a8281c', 'a');
    slab(m, P, -.03, Y + 1.08, .056, .03, Y + 1.1, .064, 'iron', '#121416', 'a');
  },
  mailbox(m, x, z, a) {
    const P = turn(x, z, a);
    slab(m, P, -.045, Y, -.045, .045, Y + 1, .045, 'planks', '#8a6f52', 'b');
    slab(m, P, -.11, Y + 1, -.24, .11, Y + 1.12, .24, 'paint', '#c9ced0', '');
    const n = 8;
    for (let k = 0; k < n; k++) {
      const at = (q, f) => P(-Math.cos((q / n) * Math.PI) * .11, Y + 1.12 + Math.sin((q / n) * Math.PI) * .11, f);
      m.quad(at(k, .24), at(k + 1, .24), at(k + 1, -.24), at(k, -.24), 'paint', '#c9ced0');
      m.tri(P(0, Y + 1.12, .24), at(k + 1, .24), at(k, .24), 'paint', '#b4babd');
      m.tri(P(0, Y + 1.12, -.24), at(k, -.24), at(k + 1, -.24), 'paint', '#b4babd');
    }
    slab(m, P, .112, Y + 1.08, -.06, .122, Y + 1.32, -.03, 'paint', '#b02a1c', '');
    slab(m, P, .112, Y + 1.24, -.06, .122, Y + 1.32, .06, 'paint', '#b02a1c', '');
  },
  news(m, x, z, a) {
    const P = turn(x, z, a),
      blue = '#1f4a7a';
    for (const r of [-.19, .19])
      for (const f of [-.15, .15]) slab(m, P, r - .02, Y, f - .02, r + .02, Y + .32, f + .02, 'iron', '#202428', 'b');
    slab(m, P, -.23, Y + .3, -.2, .23, Y + 1.1, .2, 'paint', blue, '');
    slab(m, P, -.18, Y + .62, .2, .18, Y + 1.02, .206, 'paint', '#e9e4d2', 'a');
    slab(m, P, -.15, Y + .92, .206, .15, Y + .98, .209, 'iron', '#1c1a18', 'a');
    for (let k = 0; k < 5; k++)
      slab(m, P, -.15, Y + .68 + k * .045, .206, .15 - (k % 2) * .05, Y + .692 + k * .045, .208, 'iron', '#6a665c', 'a');
    slab(m, P, -.12, Y + .53, .2, .12, Y + .56, .235, 'paint', '#c9ced0', 'a');
  },
  speed(m, x, z, a) {
    const P = turn(x, z, a);
    m.turned(
      x,
      z,
      [
        [.035, 0],
        [.032, 2.45],
        [0, 2.46],
      ],
      'paint',
      '#8c9498',
      8,
      Y,
    );
    const disc = (r, f, tint) => {
      const n = 20;
      for (let k = 0; k < n; k++) {
        const at = (q) => P(Math.sin((q / n) * 6.2832) * r, Y + 2.12 + Math.cos((q / n) * 6.2832) * r, f);
        m.tri(P(0, Y + 2.12, f), at(k + 1), at(k), 'paint', tint);
        if (f === .04) m.tri(P(0, Y + 2.12, .034), at(k), at(k + 1), 'paint', '#8c9498');
      }
    };
    disc(.3, .04, '#b3261a');
    disc(.235, .044, '#f1efe6');
    const bar = (r0, y0, r1, y1) => slab(m, P, r0, Y + 2.12 + y0, .045, r1, Y + 2.12 + y1, .049, 'iron', '#141414', 'a');
    for (const y of [-.11, -.015, .08]) bar(-.15, y, -.02, y + .03);
    bar(-.045, -.11, -.015, .11);
    bar(.03, -.11, .06, .11);
    bar(.13, -.11, .16, .11);
    bar(.03, .08, .16, .11);
    bar(.03, -.11, .16, -.08);
  },
  hydrant: (m, x, z) => PROP.hydrant(m, x, z),
  postbox: (m, x, z) => PROP.postbox(m, x, z),
  /** A small iron cabinet for the street's electricity. */
  cabinet(m, x, z, a) {
    const P = turn(x, z, a);
    slab(m, P, -.4, Y, -.17, .4, Y + 1.15, .17, 'paint', '#5d6d5f', '');
    slab(m, P, -.44, Y + 1.15, -.21, .44, Y + 1.2, .21, 'paint', '#4f5d51', '');
    slab(m, P, -.005, Y + .08, .17, .005, Y + 1.1, .174, 'iron', '#2a302b', 'a');
    slab(m, P, .05, Y + .56, .17, .08, Y + .68, .19, 'iron', '#202420', 'a');
    slab(m, P, -.27, Y + .72, .17, -.13, Y + .86, .174, 'paint', '#e3bd2a', 'a');
    for (const y of [.18, .24, .3])
      for (const r of [-.3, .12]) slab(m, P, r, Y + y, .17, r + .18, Y + y + .02, .174, 'iron', '#2a302b', 'a');
  },
  /** Hoops to lean a bicycle on, with one or two leaning. */
  rack(m, x, z, a) {
    const P = turn(x, z, a);
    for (const r of [-.7, 0, .7]) {
      m.bar(P(r, Y, -.3), P(r, Y + .75, -.3), .045, 'metal', '#8c9498');
      m.bar(P(r, Y + .75, -.3), P(r, Y + .75, .3), .045, 'metal', '#8c9498');
      m.bar(P(r, Y + .75, .3), P(r, Y, .3), .045, 'metal', '#8c9498');
    }
  },
  /** A table between two benches (the benches are placed as benches, so anybody may sit). */
  picnic(m, x, z, a) {
    const P = turn(x, z, a);
    slab(m, P, -.36, Y + .7, -.72, .36, Y + .75, .72, 'planks', '#b9986a', '');
    for (const f of [-.5, .5]) {
      slab(m, P, -.05, Y, f - .05, .05, Y + .7, f + .05, 'iron', '#2a2c2c', 'b');
      slab(m, P, -.28, Y, f - .04, .28, Y + .04, f + .04, 'iron', '#2a2c2c', 'b');
    }
    m.turned(
      ...((q) => [q[0], q[2]])(P(.1, 0, .25)),
      [
        [.045, .75],
        [.05, .84],
        [.04, .84],
        [.035, .77],
        [0, .77],
      ],
      'paint',
      '#efe9da',
      10,
      Y,
    );
  },
  plates(m, x, z) {
    m.turned(
      x,
      z,
      [
        [.04, 0],
        [.036, 2.72],
        [.05, 2.74],
        [0, 2.8],
      ],
      'paint',
      '#3c4a44',
      8,
      Y,
    );
  },
  vend(m, x, z, a, tint = '#a8241c') {
    const P = turn(x, z, a);
    slab(m, P, -.45, Y, -.36, .45, Y + 1.86, .36, 'paint', tint, '');
    slab(m, P, -.38, Y + .62, .36, .2, Y + 1.74, .366, 'paint', '#dfe8ea', 'a');
    for (let k = 0; k < 3; k++)
      for (let n = 0; n < 5; n++) {
        const r = -.33 + n * .105,
          y = Y + .74 + k * .34;
        slab(
          m,
          P,
          r,
          y,
          .366,
          r + .07,
          y + .2,
          .39,
          'paint',
          [
            ['#d8b23a', '#d8b23a', '#d8b23a', '#6a3a22', '#6a3a22'],
            ['#6a3a22', '#6a3a22', '#2f6a8a', '#2f6a8a', '#2f6a8a'],
            ['#d8b23a', '#d8b23a', '#2f6a8a', '#6a3a22', '#6a3a22'],
          ][k][n],
          'a',
        );
        slab(m, P, r - .01, y - .02, .366, r + .08, y - .005, .392, 'paint', '#9aa2a6', 'a');
      }
    slab(m, P, .25, Y + .95, .36, .39, Y + 1.35, .372, 'paint', '#9aa2a6', 'a');
    slab(m, P, .29, Y + 1.2, .372, .35, Y + 1.22, .376, 'iron', '#101214', 'a');
    slab(m, P, -.34, Y + .2, .36, .16, Y + .42, .368, 'iron', '#15181a', 'a');
    slab(m, P, -.43, Y, .361, .43, Y + .1, .364, 'iron', '#1c1f22', 'a');
  },
};

const OPEN = new Set(['lantern', 'market', 'wreck', 'ferry'].map((k) => PLACES[k].at.join())),
  doors = () => [...Object.values(DOORS), ...Object.keys(VENUES).map(venueDoor)];
const label = (m, x, y, z, a, w, h, place) => {
  const P = turn(x, z, a);
  m.label(P(-w / 2, y - h / 2, 0), P(w / 2, y - h / 2, 0), P(w / 2, y + h / 2, 0), P(-w / 2, y + h / 2, 0), place);
};
/** The outside of the wall beside a door: where it is and which way is out. */
const wallBy = (id) => {
  const b = BUILDINGS.find((q) => (q.venue ?? q.place) === id && q.hollow);
  if (!b) return null;
  const d = b.hollow.door;
  return { x: d.x, z: d.z, out: d.out, a: d.out > 0 ? 0 : Math.PI, x0: b.x0, x1: b.x1 };
};
const STANDS = {
  // things of use by the wall, to one side of a door
  vend: ['garage', 'bar', 'diner', 'grocer', 'grand', 'kiosk', 'press'],
  rack: ['press', 'grocer', 'cafe', 'clinic', 'outfit'],
  nook: ['cafe', 'bar', 'diner', 'grand', 'catch'],
};
const FIXED = new Set(['vend', 'cabinet', 'rack', 'picnic', 'plates']),
  SPREAD = 1.35;
const benches = (x, z, a) =>
  [-1, 1].map((k) => ({ x: x + Math.cos(a) * SPREAD * k, z: z - Math.sin(a) * SPREAD * k, a: a - (k * Math.PI) / 2 }));
/** The names of the two streets at a corner post, and the hours by each door you can go in at. Nothing here stops anyone. */
function writing(m, i, j) {
  PLATES.forEach((d, k) => {
    const { x, z, out } = d.wall;
    if (cellOf(x, z - out * 2).join() !== `${i},${j}`) return;
    const shop = HOURS[d.key] && d.key !== 'home',
      o = shop ? 1.06 : d.h ? 1.05 : 1.12,
      w = shop ? .27 : .32;
    /* clear of the frame, which hid the end of the name at the wide doors, and of the shop window beside it */ label(
      m,
      x - o * out,
      Y + d.h + 1.52,
      z + .05 * out,
      out > 0 ? 0 : Math.PI,
      w,
      w / 2,
      LABEL.name(k),
    );
  }); /* whose door it is */
  for (const id of Object.keys(HOURS)) {
    const w = wallBy(id);
    if (!w || cellOf(w.x, w.z - w.out * 2).join() !== `${i},${j}` || id === 'home' || id === 'flat') continue;
    const x = w.x + 1.05 * w.out,
      z = w.z + .05 * w.out;
    label(m, x, Y + 1.55, z, w.a, .29, .225, LABEL.hours(id));
  }
}
function drawn(m, o, i, j) {
  if (o.kind === 'vend')
    return FITTING.vend(m, o.x, o.z, o.a, ['#a8241c', '#1f5a7a', '#2f6a4a'][Math.floor(dice(o.x, o.z, 3) * 3)]);
  if (o.kind === 'picnic') for (const b of benches(o.x, o.z, o.a)) PROP.bench(m, b.x, b.z, b.a);
  if (o.kind === 'rack') {
    const n = dice(o.x, o.z, 5) < .5 ? [-.35] : [-.35, .35];
    for (const r of n)
      PROP.bike(
        m,
        o.x + Math.cos(o.a) * r - Math.sin(o.a) * .06,
        o.z - Math.sin(o.a) * r - Math.cos(o.a) * .06,
        o.a + Math.PI / 2,
      );
  }
  FITTING[o.kind](m, o.x, o.z, o.a ?? 0);
  if (o.kind !== 'plates') return;
  const r = blockRect(i, j),
    west = o.x < r.x0 + 16,
    north = o.z < r.z0 + 16,
    blade = (a, y, place) => {
      const P = turn(o.x, o.z, a);
      slab(m, P, -.52, Y + y - .13, -.045, .52, Y + y + .13, .045, 'paint', '#3c4a44', '');
      for (const q of [0, Math.PI])
        label(m, o.x + Math.sin(a + q) * .05, Y + y, o.z + Math.cos(a + q) * .05, a + q, .98, .23, place);
    };
  blade(0, 2.6, LABEL.row(north ? j : j + 1));
  blade(Math.PI / 2, 2.32, LABEL.column(west ? i : i + 1));
}
/** A bus stop: a post with its sign and the name of the stop, and a shelter of painted boards you can walk into, with a bench. */
export function halt(m, q, far) {
  const { x, z, a } = q.shelter,
    P = turn(x, z, a),
    green = '#2f5a50',
    light = '#e9e0c6',
    at = (r, f) => {
      const p = P(r, 0, f);
      return [p[0], p[2]];
    };
  if (far) {
    slab(m, P, -1.65, Y + 2.2, -.65, 1.65, Y + 2.34, .7, 'planks', green, '');
    slab(m, P, -1.6, Y, -.6, 1.6, Y + 1.1, -.54, 'planks', green);
    return;
  }
  const wall = (r0, f0, r1, f1) => {
    slab(m, P, r0, Y + .08, f0, r1, Y + 1.12, f1, 'planks', green, 'b');
    slab(m, P, r0 - .01, Y + 1.12, f0 - .01, r1 + .01, Y + 1.18, f1 + .01, 'planks', light, '');
  };
  {
    const [hx, hz] = at(0, -.57);
    m.hold('shelter', hx, hz, a, () => {
      wall(-1.6, -.6, 1.6, -.54);
      for (const r of [-1.6, -.55, .5, 1.54]) slab(m, P, r, Y, -.6, r + .06, Y + 2.2, -.54, 'planks', light, 'b');
      for (const y of [1.66, 2.1]) slab(m, P, -1.6, Y + y, -.585, 1.6, Y + y + .05, -.555, 'planks', light, '');
    });
  }
  for (const e of [-1, 1]) {
    const [hx, hz] = at(e * 1.57, -.25);
    m.hold('shelter', hx, hz, a, () => {
      wall(e * 1.57 - .03, -.54, e * 1.57 + .03, .1);
      slab(m, P, e * 1.57 - .03, Y, .04, e * 1.57 + .03, Y + 2.2, .1, 'planks', light, 'b');
      slab(m, P, e * 1.57 - .03, Y + 2.1, -.54, e * 1.57 + .03, Y + 2.15, .1, 'planks', light, '');
    });
  }
  const up = (r, y, f) => P(r, Y + y, f);
  m.quad(up(-1.72, 2.16, .74), up(1.72, 2.16, .74), up(1.72, 2.48, .02), up(-1.72, 2.48, .02), 'slate', '#6d7476');
  m.quad(up(1.72, 2.16, -.7), up(-1.72, 2.16, -.7), up(-1.72, 2.48, .02), up(1.72, 2.48, .02), 'slate', '#6d7476');
  m.quad(up(1.72, 2.15, .74), up(-1.72, 2.15, .74), up(-1.72, 2.15, -.7), up(1.72, 2.15, -.7), 'planks', light);
  for (const e of [-1.72, 1.72])
    m.tri(
      ...(e > 0
        ? [up(e, 2.16, .74), up(e, 2.16, -.7), up(e, 2.48, .02)]
        : [up(e, 2.16, -.7), up(e, 2.16, .74), up(e, 2.48, .02)]),
      'planks',
      green,
    );
  slab(m, P, -1.74, Y + 2.08, .7, 1.74, Y + 2.19, .76, 'planks', green, '');
  const name = P(0, 0, .775);
  label(m, name[0], Y + 2.135, name[2], a, .46, .1, LABEL.halt(q.name));
  {
    const [bx, bz] = at(0, -.24);
    m.hold('bench', bx, bz, a, () => {
      slab(m, P, -1.05, Y + .42, -.5, 1.05, Y + .47, -.04, 'planks', '#a5754a', '');
      for (const r of [-.9, .84]) slab(m, P, r, Y, -.44, r + .06, Y + .42, -.1, 'iron', '#2a2c2c', 'b');
      slab(m, P, -1.05, Y + .62, -.53, 1.05, Y + .9, -.5, 'planks', '#a5754a', '');
    });
  }
  {
    const w = P(1.05, 0, -.53);
    label(m, w[0], Y + 1.42, w[2], a, .3, .3, LABEL.hours('cafe'));
  }
  const p = q.post,
    T = turn(p.x, p.z, a);
  m.hold(
    'busstop',
    p.x,
    p.z,
    0,
    () => {
      m.turned(
        p.x,
        p.z,
        [
          [.045, 0],
          [.04, .1],
          [.034, 2.7],
          [.05, 2.72],
          [0, 2.78],
        ],
        'paint',
        '#24605e',
        8,
        Y,
      );
    },
    true,
  );
  slab(m, T, .03, Y + 2.02, -.018, .55, Y + 2.62, .018, 'paint', '#efe8d2', '');
  const flag = (w) => {
    const c = T(.29, 0, .02 * w),
      g = w > 0 ? a : a + Math.PI;
    label(m, c[0], Y + 2.46, c[2], g, .5, .2, LABEL.bus());
    label(m, c[0], Y + 2.2, c[2], g, .5, .125, LABEL.halt(q.name));
  };
  flag(1);
  flag(-1);
}
/** The hole: slabs up, wet earth and a pipe, and the slabs stacked beside it. */
function dug(m, { x, z }) {
  const q = (x0, z0, x1, z1, y, mat, t) => m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], mat, t);
  q(x - .95, z - .62, x + .95, z + .62, Y + .006, 'iron', '#2c251f');
  q(x - .8, z - .48, x + .8, z + .48, Y + .012, 'concrete', '#4d3d2e');
  m.bar([x - .8, Y + .03, z + .1], [x + .8, Y + .03, z + .1], .11, 'metal', '#7d6a58');
  for (let k = 0; k < 3; k++)
    m.box(x + .98 + k * .02, Y + k * .06, z - .6, x + 1.42 - k * .02, Y + .055 + k * .06, z - .12, 'paving', '#d2cabd');
}
/** Draws what belongs to block (i, j). While the solids are gathered this decides where things go; in the game the solids say. */
export function kerbside(m, i, j, keep) {
  const r = blockRect(i, j);
  if (!m.solids) {
    writing(m, i, j);
    for (const d of DIGS) if (cellOf(d.x, d.z).join() === `${i},${j}`) dug(m, d);
    for (const o of SOLIDS)
      if (
        FIXED.has(o.kind) &&
        !o.room /* a clothes rail is a `rack` too: bicycles stood among the coats */ &&
        o.x > r.x0 - 4 &&
        o.x < r.x1 + 4 &&
        o.z > r.z0 - 4 &&
        o.z < r.z1 + 4
      )
        drawn(m, o, i, j);
    return;
  }
  const here = (x, z) => cellOf(x, z).join() === `${i},${j}`,
    all = doors(),
    near = (list, x, z, d) => list.some((o) => Math.hypot((o.x ?? o[0]) - x, (o.z ?? o[1]) - z) < d),
    size = (o) => o.r ?? Math.hypot(o.w, o.d);
  const drives = BUILDINGS.filter((b) => b.drive),
    lane = (x, z, w) =>
      drives.some((b) => x > b.drive.x0 - w && x < b.drive.x1 + w && Math.abs(z - (b.front === 'n' ? b.z0 : b.z1)) < 14);
  const free = (x, z, wide = .4, door = 1.8) =>
    !inWall({ x, z }, wide) &&
    !roomAt(x, z) &&
    !near(keep, x, z, wide + .6) &&
    !near(SIGNS, x, z, wide + .8) &&
    !near(WALKS, x, z, wide + .8) &&
    !near(all, x, z, door) &&
    !lane(x, z, wide) &&
    !near(PARKED, x, z, wide + 1.2) &&
    !m.solids.some((o) => Math.hypot(o.x - x, o.z - z) < size(o) + wide + .25);
  const put = (kind, x, z, a, wide = .4, door = 1.8) => {
    if (!free(x, z, wide, door)) return false;
    m.hold(kind, x, z, a, () => FITTING[kind](m, x, z, a), ['meter', 'speed', 'plates', 'hydrant', 'postbox'].includes(kind));
    return true;
  };
  const row = districtOf(i, j),
    e = 1.62; // e: how far out from the block's edge the kerb things stand
  if (OPEN.has(`${i},${j}`)) return;
  for (const [x, z] of [
    [r.x0 - 1.7, r.z0 - 1.7],
    [r.x1 + 1.7, r.z1 + 1.7],
    [r.x1 + 1.7, r.z0 - 1.7],
    [r.x0 - 1.7, r.z1 + 1.7],
  ])
    if (put('plates', x, z, 0, .1)) break;
  for (const c of PARKED) {
    // a meter by the bonnet of each car at the kerb, where the shops are
    if (!['avenue', 'strip', 'market'].includes(row)) break;
    const x = c.x + Math.sin(c.a) * 1.7,
      z = c.z + Math.cos(c.a) * 1.7,
      meter = (a, b, q) => {
        if (!near(PARKED, a, b, 1.2)) {
          m.hold('meter', a, b, q, () => FITTING.meter(m, a, b, q), true);
        }
      },
      ok = (a, b) =>
        !inWall({ x: a, z: b }, .2) &&
        !near(keep, a, b, .5) &&
        !near(SIGNS, a, b, .6) &&
        !near(all, a, b, 1.6) &&
        !m.solids.some((o) => Math.hypot(o.x - a, o.z - b) < size(o) + .4);
    if (Math.abs(Math.sin(c.a)) > .5) {
      if (x < r.x0 || x > r.x1) continue;
      const n = Math.abs(z - (r.z0 - 3.5)) < 1.6,
        s = Math.abs(z - (r.z1 + 3.5)) < 1.6,
        b = n ? r.z0 - e : r.z1 + e;
      if ((n || s) && ok(x, b)) meter(x, b, n ? 0 : Math.PI);
    } else {
      if (z < r.z0 || z > r.z1) continue;
      const w = Math.abs(x - (r.x0 - 3.5)) < 1.6,
        s = Math.abs(x - (r.x1 + 3.5)) < 1.6,
        a = w ? r.x0 - e : r.x1 + e;
      if ((w || s) && ok(a, z)) meter(a, z, w ? Math.PI / 2 : -Math.PI / 2);
    }
  }
  for (const h of BUILDINGS)
    if (h.kind === 'detached' && h.drive && here((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2)) {
      const n = h.front === 'n',
        z = n ? r.z0 - e : r.z1 + e,
        a = n ? Math.PI : 0;
      for (const x of [h.drive.x1 + .8, h.drive.x0 - .8, h.drive.x1 + 2, h.drive.x0 - 2])
        if (put('mailbox', x, z, a, .3)) break;
    }
  if (dice(i, j, 31) < .42) {
    const w = dice(i, j, 37) < .5;
    for (const t of [6, 9, 12]) if (put('speed', w ? r.x0 - e : r.x1 + e, w ? r.z1 - t : r.z0 + t, w ? 0 : Math.PI, .2)) break;
  }
  for (const id of ['cafe', 'press', 'bar', 'home', 'customs', 'diner', 'grand', 'grocer', 'electric', 'chemist']) {
    const w = wallBy(id) ?? DOORS[id];
    if (!w || !here(w.x, w.z - (w.out ?? 0) * 2)) continue;
    const n = w.z < (r.z0 + r.z1) / 2,
      z = n ? r.z0 - e : r.z1 + e;
    for (const o of [3.2, -3.2, 5, -5, 7]) if (put('news', w.x + o, z, n ? 0 : Math.PI, .35)) break;
  }
  for (const [kind, ids] of Object.entries(STANDS))
    for (const id of ids) {
      const w = wallBy(id);
      if (!w || !here(w.x, w.z - w.out * 2)) continue;
      const [deep, half] = { vend: [.42, .45], rack: [.55, 1], nook: [1.12, 1.75] }[kind];
      for (let k = 0; k < 16; k++) {
        const o = (k % 2 ? -1 : 1) * (1.5 + half + (k >> 1) * .6),
          x = w.x + o,
          z = w.z + w.out * deep;
        if (x - half < w.x0 || x + half > w.x1) continue;
        const bits = kind === 'vend' ? [0] : kind === 'rack' ? [-.6, 0, .6] : [-1.35, -.7, 0, .7, 1.35],
          wide = kind === 'nook' ? .95 : .4;
        if (!bits.every((q) => free(x + q, z, wide - (kind === 'nook' ? 0 : .02), 1.5))) continue;
        if (kind === 'nook') {
          m.hold('picnic', x, z, w.a, () => FITTING.picnic(m, x, z, w.a));
          for (const b of benches(x, z, w.a)) m.hold('bench', b.x, b.z, b.a, () => PROP.bench(m, b.x, b.z, b.a));
        } else m.hold(kind, x, z, w.a, () => FITTING[kind](m, x, z, w.a));
        break;
      }
    }
  if (dice(i, j, 53) < .55) {
    const w = dice(i, j, 59) < .5;
    for (const t of [8, 12, 20, 24, 16])
      if (put('cabinet', w ? r.x0 - 1.72 : r.x1 + 1.72, r.z0 + t, w ? Math.PI / 2 : -Math.PI / 2, .45)) break;
  }
}

/** The edge of standing water: never quite round, and thin at the rim. */
const pool = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d'),
    d = x.createImageData(128, 128);
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 128; i++) {
      const u = (i - 64) / 64,
        v = (j - 64) / 64,
        a = Math.atan2(v, u),
        rim = .8 + .07 * Math.sin(a * 3 + 1) + .05 * Math.sin(a * 5) + .03 * Math.sin(a * 11),
        q = (j * 128 + i) * 4;
      d.data[q] = d.data[q + 1] = d.data[q + 2] = 255;
      d.data[q + 3] = 255 * Math.max(0, Math.min(1, (rim - Math.hypot(u, v)) * 6));
    }
  x.putImageData(d, 0, 0);
  return new THREE.CanvasTexture(c);
};
const M = new THREE.Matrix4(),
  T = new THREE.Matrix4();
export class Fixtures {
  constructor(scene, material) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.sets = {};
    this.was = null;
    for (const kind of Object.keys(FRAIL)) {
      const list = FIXTURES.filter((f) => f.kind === kind);
      if (!list.length) continue;
      const m = new Mesh();
      FITTING[kind](m, 0, 0, 0);
      const g = m.geometry();
      g.translate(0, -Y, 0);
      const o = (this.sets[kind] = new THREE.InstancedMesh(g, material, list.length));
      o.list = list;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      this.group.add(o);
    }
    const N = (this.N = 420);
    this.drops = new THREE.InstancedMesh(
      new THREE.SphereGeometry(.024, 5, 3),
      new THREE.MeshStandardMaterial({ color: '#eaf4f6', roughness: .1, transparent: true, opacity: .66, depthWrite: false }),
      N,
    );
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    this.group.add(this.drops);
    this.wet = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        map: pool(),
        color: '#14181a',
        roughness: .08,
        transparent: true,
        opacity: .55,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    this.wet.visible = false;
    this.wet.receiveShadow = true;
    this.group.add(this.wet);
    this.V = new THREE.Vector3();
    this.Q = new THREE.Quaternion();
    this.S = new THREE.Vector3();
    this.UP = new THREE.Vector3(0, 1, 0);
    this.P = new THREE.Vector3();
  }
  pose(f, o) {
    if (!o) return M.makeRotationY(f.a).setPosition(f.x, groundAt(f.x, f.z), f.z);
    const K = FRAIL[f.kind],
      t = (o.tip * o.tip * (3 - 2 * o.tip) * Math.PI) / 2;
    return M.makeRotationY(o.a)
      .multiply(T.makeRotationX(t))
      .multiply(T.makeTranslation(0, -K.h * .5 * Math.sin(t), 0))
      .setPosition(o.x + 0, groundAt(o.x, o.z) + (o.h ?? 0) + .1 * Math.sin(t), o.z);
  }
  update(game, dt, camera) {
    const down = game.state.felled ?? {},
      live = Object.values(down).some((o) => o.t < 6 || o.vx || o.vz || o.h),
      n = Object.keys(down).length,
      C = camera.position;
    if (live || this.was !== down || this.n !== n || Math.hypot(C.x - (this.cx ?? 1e9), C.z - (this.cz ?? 0)) > 6) {
      this.was = down;
      this.n = n;
      this.cx = C.x;
      this.cz = C.z;
      for (const o of Object.values(this.sets)) {
        let q = 0;
        for (const f of o.list) {
          const d = down[f.id],
            at = d ?? f;
          if (Math.hypot(at.x - C.x, at.z - C.z) < 95) o.setMatrixAt(q++, this.pose(f, d));
        }
        o.count = q;
        o.visible = q > 0;
        o.instanceMatrix.needsUpdate = true;
      }
    }
    /* a broken hydrant: a tall jet that breaks up and falls all round, drawn as streaks along the way each drop goes, over a spreading wet patch */
    let k = 0,
      wet = null;
    const you = game.state.player;
    this.time = (this.time ?? 0) + dt;
    for (const f of this.sets.hydrant?.list ?? []) {
      const o = down[f.id];
      if (!o || o.t > SPOUT + 30 || Math.hypot(f.x - you.x, f.z - you.z) > 90) continue;
      const g = groundAt(f.x, f.z),
        press = Math.max(0, Math.min(1, (SPOUT - o.t) / 6)) * Math.min(1, .3 + o.t);
      if (!wet || o.t < wet.t) wet = { f, t: o.t, g };
      if (press)
        for (let q = 0; q < this.N && k < this.N; q++) {
          const life = 1.62 * press,
            u = (this.time / life + dice(q, 1)) % 1,
            n = Math.floor(this.time / life + dice(q, 1)),
            t = u * life,
            a = dice(q, n, 2) * 6.283,
            r = .12 + dice(q, n, 3) ** 2 * 1.15,
            up = 7.9 * press * (.72 + .28 * dice(q, n, 4)),
            y = up * t - 4.9 * t * t;
          if (y < 0) continue;
          const vy = up - 9.8 * t,
            v = Math.hypot(vy, r),
            thin = 1 - .4 * u;
          this.V.set((Math.cos(a) * r) / v, vy / v, (Math.sin(a) * r) / v);
          this.drops.setMatrixAt(
            k++,
            M.compose(
              this.P.set(f.x + Math.cos(a) * r * t, g + y, f.z + Math.sin(a) * r * t),
              this.Q.setFromUnitVectors(this.UP, this.V),
              this.S.set(thin, 1.5 + v * .75, thin),
            ),
          );
        }
    }
    this.wet.visible = !!wet;
    if (wet) {
      const r = 2.8 * Math.min(1, Math.sqrt(wet.t / 12));
      this.wet.position.set(wet.f.x, wet.g + .012, wet.f.z);
      this.wet.scale.set(r * 1.1, 1, r);
      this.wet.material.opacity = .5 * Math.min(1, wet.t / 2) * Math.min(1, Math.max(0, (SPOUT + 30 - wet.t) / 20));
    }
    this.drops.count = k;
    this.drops.visible = k > 0;
    if (k) this.drops.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.group.removeFromParent();
    for (const o of [...Object.values(this.sets), this.drops, this.wet]) {
      o.geometry.dispose();
      o.dispose?.();
    }
    this.drops.material.dispose();
    this.wet.material.dispose();
  }
}
