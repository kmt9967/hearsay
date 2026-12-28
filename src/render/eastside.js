// The town east of the old one: what the new kinds of building carry besides walls and roofs (fire escapes, air conditioners,
// balconies, signs, roller doors, a motel's walkway, a factory chimney), the parking garage, and the ground of each new block:
// courtyards, car parks, the petrol station, a park, a square with a fountain, the container quay and the beach.
// Whatever stands in the way is marked with m.hold(), so tools/solids.mjs makes it solid in the rules too.
import { spill, tube } from './spill.js';
import { BUILDINGS, EAST, OLD_NX, PITCH, ROAD, blockRect, DEPTH, SHORE, NX, WIDTH } from '../core/city.js';
import { LABEL } from './lettering.js';
import { drawPump } from './pumps.js';
import { Rng } from '../core/rng.js';
import { shade } from './mesh.js';
import { PROP, bollard } from './props.js';
import { castle, dinghy, dune, loungers, net, towel, wrack } from './seaside.js';
import { buildingSite, neglect } from './sites.js';

const Y = .14,
  IRON = '#2c2f31',
  SAND = '#e6d7b0',
  LAWN = '#9bbd6a';
const flat = (m, x0, z0, x1, z1, y, mat, t) => {
  if (x1 > x0 && z1 > z0) m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], mat, t);
};
/** Signs that light up at night, and the colour they throw: the motel, the diner, the hotels, petrol, food and the garage. */
export const NEON = {
  2: '#dfeaff',
  3: '#ffd890',
  4: '#ffcf8a',
  5: '#7fe6ea',
  7: '#a8ffc8',
  8: '#ff7a5a',
  10: '#9fd4ff',
  11: '#bff2f4',
  12: '#ffd070',
};
const WIN = { tall: 2.75, sash: 2.6, band: 2.75, works: 3.1 };

/** One wall of a building seen straight on, as houses.js sees it: u along it, y up, o out towards the street. */
function side(m, h, name) {
  const { x0, z0, x1, z1 } = h,
    [x, z, ux, uz, w] = {
      s: [x0, z1, 1, 0, x1 - x0],
      n: [x1, z0, -1, 0, x1 - x0],
      e: [x1, z1, 0, -1, z1 - z0],
      w: [x0, z0, 0, 1, z1 - z0],
    }[name];
  const nx = -uz,
    nz = ux,
    at = (u, y, o = 0) => [x + ux * u + nx * o, y, z + uz * u + nz * o];
  return {
    w,
    at,
    box: (u0, y0, u1, y1, a, b, mat, t) => {
      const p = at(u0, y0, a),
        q = at(u1, y1, b);
      m.box(Math.min(p[0], q[0]), y0, Math.min(p[2], q[2]), Math.max(p[0], q[0]), y1, Math.max(p[2], q[2]), mat, t);
    },
    label: (u0, y0, u1, y1, o, k) => m.label(at(u0, y0, o), at(u1, y0, o), at(u1, y1, o), at(u0, y1, o), k),
  };
}
const onStreet = (h, name) => {
  const c = (h.x0 + h.x1) / 2,
    d = (h.z0 + h.z1) / 2,
    i = Math.floor((c - ROAD / 2) / PITCH),
    j = Math.floor((d - ROAD / 2) / PITCH),
    r = blockRect(i, j),
    n = (a, b) => Math.abs(a - b) < .05;
  return name === h.front || { s: n(h.z1, r.z1 - 2), n: n(h.z0, r.z0 + 2), e: n(h.x1, r.x1 - 2), w: n(h.x0, r.x0 + 2) }[name];
};

/** What a new building carries besides its walls and roof (house() has drawn those). */
export function extras(m, g, h, s, rng, far, { floors, ground, rise, roof = h, bays = false }) {
  const f = side(m, h, h.front),
    W = f.w,
    top = h.h;
  if (s.sign != null) {
    // its name, over the door or along the top
    const L = Math.min(W - 1.2, 10),
      low = floors > 2,
      neon = NEON[s.sign];
    if (far && neon) {
      const p = f.at(W / 2, 0, .2),
        q = f.at(W / 2, 0, 1.2);
      spill(p[0], p[2], q[0] - p[0], q[2] - p[2], neon, .42, 8, L / 2 - 1);
    }
    if (s.columns)
      f.label(
        W / 2 - 2.8,
        top - 2.05,
        W / 2 + 2.8,
        top - 1.35,
        1.63,
        LABEL.sign(s.sign),
      ); /* cut into the beam the columns carry */
    else if (low && roof !== h && !s.escape) {
      const y = top + .62;
      f.box(W / 2 - L / 2 - .15, y, W / 2 + L / 2 + .15, y + 1.8, -.4, -.28, 'paint', shade(s.trim, .9));
      f.label(W / 2 - L / 2, y + .1, W / 2 + L / 2, y + 1.7, -.27, LABEL.sign(s.sign));
      if (!far)
        for (const u of [-.4, 0, .4])
          m.bar(f.at(W / 2 + L * u, y + 1.3, -.42), f.at(W / 2 + L * u, top + .02, -1.5), .06, 'iron', IRON);
    } /* on the ledge where the upper floors step back */
    else if (low) {
      f.box(W / 2 - L / 2 - .15, top - 2.05, W / 2 + L / 2 + .15, top - .25, 0, .12, 'paint', shade(s.trim, .9));
      f.label(W / 2 - L / 2, top - 1.95, W / 2 + L / 2, top - .35, .13, LABEL.sign(s.sign));
    } else {
      /* on posts, clear of the wall round a flat roof */
      const y = top + (String(s.roof) === 'flat' ? .78 : 0);
      f.box(W / 2 - L / 2 - .15, y, W / 2 + L / 2 + .15, y + 1.35, -.1, .02, 'paint', shade(s.trim, .9));
      f.label(W / 2 - L / 2, y + .08, W / 2 + L / 2, y + 1.27, .03, LABEL.sign(s.sign));
      if (y > top && !far)
        for (const u of [-.42, -.14, .14, .42])
          f.box(W / 2 + L * u - .04, top - .3, W / 2 + L * u + .04, y + 1.2, -.2, -.1, 'iron', IRON);
      if (y > top && far)
        for (const u of [-.42, .42]) {
          const p = f.at(W / 2 + L * u, y - .12, .34),
            q = f.at(W / 2 + L * u, 0, 1.34);
          tube(p[0], p[1], p[2], .34, .12, .34, 0, '#ffe6bc');
          spill(q[0], q[2], q[0] - p[0], q[2] - p[2], '#ffdcae', .8, 17, 1.5);
        } /* two floodlights for the cars in front */
    }
  }
  if (s.canopy) {
    const a = W / 2 - 3.4,
      b = W / 2 + 3.4;
    if (far) {
      const p = f.at(W / 2, 0, 1),
        q = f.at(W / 2, 0, 2);
      spill(p[0], p[2], q[0] - p[0], q[2] - p[2], '#ffd9a0', 1.3, 5, 2.4);
      for (const u of [-2.2, 0, 2.2]) {
        const o = f.at(W / 2 + u, 3.22, 1);
        tube(o[0], o[1], o[2], .5, .06, .5, 0, '#ffe2b0');
      }
    }
    f.box(a, 3.35, b, 3.6, 0, 1.9, 'paint', s.sign === 11 ? '#2f7a86' : '#5a2a24');
    if (!far) f.box(a, 3.25, b, 3.35, 0, 1.9, 'paint', '#f4ead0');
  }
  if (s.columns)
    for (let u = 1.4; u < W - 1; u += (W - 2.8) / 3) {
      const p = f.at(u, 0, 1.15);
      m.hold(
        'post',
        p[0],
        p[2],
        0,
        () =>
          m.turned(
            p[0],
            p[2],
            [
              [.5, Y],
              [.5, Y + .35],
              [.36, Y + .45],
              [.33, top - 2.6],
              [.48, top - 2.4],
              [.5, top - 2.2],
            ],
            'stone',
            '#efe9da',
            far ? 8 : 14,
          ),
        true,
      );
    }
  if (s.columns) f.box(.6, top - 2.2, W - .6, top - 1.2, 0, 1.6, 'stone', '#ece5d4');
  if (s.rollers) {
    // roller doors, with their ribs and a step up
    const n = s.rollers,
      dw = Math.min(4.2, (W - 2) / n - 1.2);
    for (let k = 0; k < n; k++) {
      const u = ((k + .5) * W) / n;
      f.box(u - dw / 2, Y, u + dw / 2, 4.1, -.02, .04, 'metal', s.derelict ? '#8a5a44' : '#a9ada8');
      f.box(u - dw / 2 - .2, 4.1, u + dw / 2 + .2, 4.45, 0, .25, 'metal', '#5f6462');
      if (far) {
        const p = f.at(u, 4.62, .5),
          q = f.at(u, 4.62, 1.5);
        tube(p[0], p[1], p[2], .3, .14, .3, 0, '#ffe2b4');
        spill(p[0], p[2], q[0] - p[0], q[2] - p[2], '#ffd6a0', .8, 9, 1);
      }
      if (!far)
        for (let y = .45; y < 4; y += .42)
          f.box(u - dw / 2, y, u + dw / 2, y + .05, .04, .07, 'metal', s.derelict ? '#6a4230' : '#8d918c');
    }
    if (h.kind === 'warehouse') {
      const p = f.at(W * .5, 0, 1.4);
      m.hold('dock', p[0], p[2], 0, () => f.box(1, 0, W - 1, 1.1, 0, 2.8, 'concrete', '#bdb7ac'));
    }
  }
  if (s.chimney) {
    const p = f.at(W - 3, 0, -4);
    m.turned(
      p[0],
      p[2],
      [
        [1.5, top - 1],
        [1.25, top + 15],
        [1.45, top + 15.3],
        [1.45, top + 16.2],
        [1.05, top + 16.2],
      ],
      'brickOld',
      '#b89480',
      far ? 8 : 16,
    );
  }
  if (s.stoop && !far) {
    const u = W / 2;
    for (let k = 0; k < 3; k++) f.box(u - .9, 0, u + .9, .16 * (k + 1), 0, .95 - k * .3, 'stone', '#d8d0c0');
    for (const q of [-.95, .95]) f.box(u + q - .04, .2, u + q + .04, 1.1, .1, .9, 'iron', IRON);
  }
  if (s.gallery && floors > 1) {
    // a walkway along the upper floor, posts down to the ground, a stair at one end
    const y = ground - .1;
    f.box(0, y, W, y + .2, 0, 1.7, 'concrete', '#d8d2c6');
    if (!far) for (let u = 0; u < W; u += .5) f.box(u, y + .2, u + .04, y + 1.15, 1.6, 1.66, 'iron', '#e8e4da');
    f.box(0, y + 1.1, W, y + 1.18, 1.58, 1.68, 'paint', s.trim);
    for (let u = 1; u < W; u += 4.5) {
      const p = f.at(u, 0, 1.5);
      m.hold('post', p[0], p[2], 0, () => f.box(u - .1, 0, u + .1, y, 1.4, 1.6, 'paint', '#ece8de'), true);
    }
    if (!far)
      for (let k = 0; k < 14; k++)
        f.box(W - 1.3 - k * .25, (k * y) / 14, W - 1.05 - k * .25, ((k + 1) * y) / 14, 1.7, 2.6, 'concrete', '#cfc8bc');
  }
  if (far) return;
  const sides = ['s', 'n', 'e', 'w'].map((n) => [n, side(m, h, n)]),
    step = WIN[s.win] ?? 2.6;
  for (const [name, q] of sides) {
    if (!onStreet(h, name)) continue;
    const cols = Math.max(1, Math.floor((q.w - 1) / step)),
      gap = q.w / cols;
    for (let r = 1; r < floors; r++) {
      const y = ground + (r - 1) * rise;
      for (let c = 0; c < cols; c++) {
        const u = gap * (c + .5);
        if (s.ac && !bays && rng.chance(s.ac)) {
          q.box(u - .38, y + .26, u + .38, y + .72, 0, .55, 'metal', '#c9ccc8');
          q.box(u - .3, y + .3, u + .3, y + .68, .55, .56, 'iron', '#5a5e60');
        }
        if (s.glass && (c + r) % 2 === 0 && name === h.front) {
          q.box(u - 1.3, y - .05, u + 1.3, y + .1, 0, 1.2, 'concrete', '#e8e4dc');
          q.box(u - 1.3, y + .1, u + 1.3, y + 1.05, 1.15, 1.2, 'paint', '#a9c6cc');
        }
      }
    }
    if (s.escape && (name === 'e' || name === 'w') && floors > 2) {
      // a fire escape: a landing at each floor, a ladder of stairs between
      const u0 = q.w / 2 - 1.8,
        u1 = q.w / 2 + 1.8;
      for (let r = 1; r < floors; r++) {
        const y = ground + (r - 1) * rise;
        q.box(u0, y, u1, y + .06, 0, 1.1, 'iron', IRON);
        q.box(u0, y + .95, u1, y + 1.0, 1.05, 1.1, 'iron', IRON);
        for (let u = u0; u <= u1 + .01; u += .45) q.box(u, y, u + .03, y + 1, 1.06, 1.1, 'iron', IRON);
        if (r < floors - 1)
          for (let k = 0; k < 10; k++) {
            const a = r % 2 ? u0 + .2 + k * .3 : u1 - .5 - k * .3;
            q.box(a, y + (k * rise) / 10, a + .3, y + (k * rise) / 10 + .04, .3, .9, 'iron', IRON);
          }
      }
      for (const u of [u0, u1]) q.box(u - .03, ground, u + .03, ground + (floors - 2) * rise + 1, 1.04, 1.1, 'iron', IRON);
    }
  }
  if (s.roofkit)
    for (let k = 0; k < 3; k++) {
      const t = roof.h,
        x = roof.x0 + 1 + rng.range(0, Math.max(.1, roof.x1 - roof.x0 - 4.4)),
        z = roof.z0 + 1 + rng.range(0, Math.max(.1, roof.z1 - roof.z0 - 3.6));
      m.box(x, t, z, x + 2.2, t + 1.3, z + 1.4, 'metal', '#a8aaa6');
      m.turned(
        x + 1.1,
        z + .7,
        [
          [.45, t + 1.3],
          [.45, t + 1.45],
          [0, t + 1.45],
        ],
        'iron',
        '#55595a',
        10,
      );
    }
}

/** The paving inside a new block, under and around its buildings. Called in place of the old town's alleys and yards. */
export function ground(m, g, i, j, far) {
  const what = EAST[`${i},${j}`],
    r = blockRect(i, j),
    b0 = r.x0 + 2,
    b1 = r.x1 - 2,
    d0 = r.z0 + 2,
    d1 = r.z1 - 2,
    rng = new Rng(i * 41 + j * 17 + 3);
  const lot = (x0, z0, x1, z1, rows) => {
    flat(m, x0, z0, x1, z1, Y + .01, 'asphalt', '#9a9894');
    if (!far)
      for (const [z, d] of rows)
        for (let x = x0 + 1; x <= x1 - 1; x += 2.8) flat(m, x - .06, z, x + .06, z + d, Y + .025, 'paint', '#ecebe4');
  };
  if (['apartments', 'condos', 'townhouses'].includes(what)) {
    flat(m, b0, d0, b1, d1, Y, 'grass', LAWN);
    if (!far) {
      flat(m, (b0 + b1) / 2 - 1, d0, (b0 + b1) / 2 + 1, d1, Y + .01, 'paving', '#d9d2c2');
      for (const s of [-1, 1]) place(m, 'bench', (b0 + b1) / 2 + s * 3, (d0 + d1) / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
  } else if (['bank', 'hotel', 'offices'].includes(what)) {
    flat(m, b0, d0, b1, d1, Y, 'paving', '#d8d2c6');
    if (!far) for (const x of [b0 + 4, b1 - 4]) place(m, 'planter', x, d1 + .2, 0);
  } else if (what === 'diner') {
    lot(b0, d0 + 12, b1, d1, [[d1 - 5.4, 5.2]]);
    flat(m, b0, d0, b1, d0 + 12, Y, 'paving', '#d8d2c6');
  } else if (what === 'supermarket') {
    lot(b0, d0 + 15, b1, d1, [[d0 + 17.5, 5]]);
    if (!far)
      for (let k = 0; k < 2; k++)
        m.hold('trolleys', b0 + 3 + k * 2, d0 + 16, 0, () => {
          for (let n = 0; n < 5; n++) {
            const z = d0 + 15.5 + n * .35;
            m.box(b0 + 2.6 + k * 2, Y + .5, z, b0 + 3.4 + k * 2, Y + .95, z + .5, 'iron', '#9aa2a8');
          }
        });
  } else if (what === 'motel')
    lot(b0 + 9, d0 + 9, b1, d1, [
      [d1 - 5.4, 5.2],
      [d0 + 10, 5],
    ]);
  else if (what === 'mall')
    lot(b0, d0 + 12, b1, d1, [
      [d0 + 13.5, 5],
      [d1 - 5.4, 5.2],
    ]);
  else if (what === 'workshop') {
    lot(b0, d0 + 13, b1, d1, []);
    if (!far) for (let k = 0; k < 4; k++) place(m, 'tyres', b1 - 2 - k * 1.3, d0 + 14.2, 0, rng);
  } else if (what === 'petrol') petrol(m, g, r, far);
  else if (what === 'site') buildingSite(m, g, r, far, rng);
  else if (what === 'derelict') {
    flat(m, b0, d0, b1, d1, Y, 'concrete', '#968f82');
    neglect(m, r, far, rng);
  } else if (what === 'warehouse' || what === 'factory') {
    flat(m, b0, d0, b1, d1, Y, 'concrete', '#bdb8ae');
    if (!far)
      for (let k = 0; k < 4; k++)
        place(
          m,
          rng.pick(['crates', 'barrel', 'pallets']),
          b0 + 2 + rng.range(0, 24),
          d1 - 2.5 - rng.range(0, 3),
          rng.range(0, 3),
          rng,
        );
  } else if (what === 'beachhotel') {
    flat(m, b0, d0, b1, d1, Y, 'paving', '#efe6d2');
    pool(m, b0 + 6, d0 + 19, b1 - 6, d1 - 1.5, far);
  } else if (what === 'seafood') {
    flat(m, b0, d0, b1, d1, Y, 'planks', '#a8927a');
    if (!far)
      for (let k = 0; k < 4; k++) {
        const x = b0 + 3 + k * 3.3,
          z = d0 + 15.5;
        place(m, 'table', x, z, 0, rng);
      }
  } else if (what === 'park') park(m, r, far, rng);
  else if (what === 'square') square(m, r, far, rng);
  else if (what === 'containers') containers(m, r, far, rng);
  else if (what === 'beach') beach(m, r, far, rng, i);
}
const place = (m, id, x, z, a = 0, rng = new Rng(Math.floor(x * 13 + z * 7))) => {
  if (PROP[id]) m.hold(id, x, z, a, () => PROP[id](m, x, z, a, rng), ['bin', 'barrel', 'bollard', 'post'].includes(id));
  else if (id === 'tyres')
    m.hold(
      'tyres',
      x,
      z,
      0,
      () => {
        for (let k = 0; k < 4; k++)
          m.turned(
            x,
            z,
            [
              [.36, Y + k * .24],
              [.38, Y + k * .24 + .04],
              [.38, Y + k * .24 + .2],
              [.36, Y + k * .24 + .24],
              [.2, Y + k * .24 + .24],
            ],
            'iron',
            '#202224',
            12,
          );
      },
      true,
    );
  else if (id === 'pallets')
    m.hold('pallets', x, z, a, () => {
      for (let k = 0; k < 5; k++)
        m.box(x - .6, Y + k * .15, z - .5, x + .6, Y + k * .15 + .12, z + .5, 'planks', '#b89a70');
    });
  else if (id === 'table')
    m.hold(
      'table',
      x,
      z,
      0,
      () => {
        m.box(x - .6, Y + .72, z - .6, x + .6, Y + .78, z + .6, 'planks', '#c8b490');
        m.box(x - .05, Y, z - .05, x + .05, Y + .72, z + .05, 'iron', IRON);
        m.turned(
          x,
          z,
          [
            [.05, Y + .78],
            [.04, Y + 2.3],
            [1.3, Y + 2.1],
            [0, Y + 2.5],
          ],
          'paint',
          ['#c03a2a', '#f2efe8', '#2f6a8a'][Math.floor(x) % 3],
          10,
        );
      },
      true,
    );
};

function petrol(m, g, r, far) {
  // a canopy over four pumps, and the kiosk (a building)
  flat(m, r.x0 + 2, r.z0 + 2, r.x1 - 2, r.z1 - 2, Y + .01, 'concrete', '#c9c5bc');
  const a = r.x0 + 3,
    e = r.x0 + 16,
    c0 = r.z0 + 12,
    c1 = r.z1 - 4,
    top = Y + 4.8;
  for (const [x, z] of [
    [a + 1, c0 + 1],
    [e - 1, c0 + 1],
    [a + 1, c1 - 1],
    [e - 1, c1 - 1],
  ])
    m.hold('post', x, z, 0, () => m.box(x - .2, Y, z - .2, x + .2, top, z + .2, 'paint', '#ece8de'), true);
  m.box(a, top, c0, e, top + .8, c1, 'paint', '#f2efe8');
  m.box(a - .02, top + .15, c1, e + .02, top + .6, c1 + .03, 'paint', '#b8312a');
  m.box(a - .02, top + .15, c0 - .03, e + .02, top + .6, c0, 'paint', '#b8312a');
  m.label(
    [a + 2, top + .18, c1 + .04],
    [e - 2, top + .18, c1 + .04],
    [e - 2, top + .58, c1 + .04],
    [a + 2, top + .58, c1 + .04],
    LABEL.sign(2),
  );
  for (const z of [c0 + 3.6, c1 - 3.6]) {
    flat(m, a + 2.2, z - .8, e - 2.2, z + .8, Y + .02, 'concrete', '#e0dbd0');
    for (const u of [z - .8, z + .68]) flat(m, a + 2.2, u, e - 2.2, u + .12, Y + .025, 'paint', '#d8b23a');
    for (const x of [a + 4.3, e - 4.3]) m.hold('pump', x, z, 0, () => drawPump(m, g, x, Y, z, '#b8312a', far));
  }
  if (far)
    for (const v of [c0 + 3.6, c1 - 3.6])
      for (const u of [a + 3.2, (a + e) / 2, e - 3.2]) {
        spill(u, v, 0, 0, '#eef4ff', 1.15, 8.5);
        tube(u, top - .04, v, 2.4, .08, .7, 0, '#f2f6ff');
      } /* the lamps under the canopy */
  const x = r.x1 - 2.6,
    z = r.z0 + 2.5;
  if (far) spill(x, z, 0, 0, '#ff8a70', .5, 6); /* the price board, at the corner by the kiosk */
  m.hold(
    'post',
    x,
    z,
    0,
    () => {
      m.box(x - .15, Y, z - .15, x + .15, Y + 6.6, z + .15, 'iron', '#5a5e60');
      m.box(x - 1.3, Y + 6.6, z - .2, x + 1.3, Y + 8.2, z + .2, 'paint', '#b8312a');
    },
    true,
  );
  if (!far)
    for (const q of [1, -1]) {
      const put = (u0, u1, y0, y1, at) =>
        m.label(
          [x + u0 * q, Y + y0, z + .21 * q],
          [x + u1 * q, Y + y0, z + .21 * q],
          [x + u1 * q, Y + y1, z + .21 * q],
          [x + u0 * q, Y + y1, z + .21 * q],
          at,
        );
      put(-1.24, 1.24, 7.8, 8.11, LABEL.sign(2));
      [2, 0].forEach((d, k) => put(-.66 + k * .7, -.04 + k * .7, 6.78, 7.65, LABEL.digit(d)));
    }
}
function pool(m, x0, z0, x1, z1, far) {
  m.box(x0 - .3, Y, z0 - .3, x1 + .3, Y + .12, z1 + .3, 'stone', '#f0ece2');
  flat(m, x0, z0, x1, z1, Y + .13, 'paint', '#5fb4c4');
  if (!far)
    for (let x = x0 + 1; x < x1 - 1; x += 3) {
      m.box(x, Y, z0 - 2.2, x + 1.9, Y + .35, z0 - .7, 'paint', '#f4f0e6');
    }
}
function park(m, r, far, rng) {
  // lawns, crossing paths, a pond, benches, a play frame
  const cx = (r.x0 + r.x1) / 2,
    cz = (r.z0 + r.z1) / 2;
  flat(m, r.x0, r.z0, r.x1, r.z1, Y + .02, 'grass', '#a9c879');
  for (const [a, b, c, d] of [
    [cx - 1.2, r.z0, cx + 1.2, r.z1],
    [r.x0, cz - 1.2, r.x1, cz + 1.2],
  ])
    flat(m, a, b, c, d, Y + .03, 'paving', '#d9cfb8');
  const px = r.x0 + 8,
    pz = r.z0 + 8,
    n = far ? 10 : 24;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.2832,
      b = ((k + 1) / n) * 6.2832;
    m.tri(
      [px + Math.sin(a) * 4.5, Y + .04, pz + Math.cos(a) * 3.6],
      [px + Math.sin(b) * 4.5, Y + .04, pz + Math.cos(b) * 3.6],
      [px, Y + .04, pz],
      'paint',
      '#4f8a96',
    );
  }
  m.hold('pond', px, pz, 0, () => m.box(px - 4.2, Y, pz - 3.2, px + 4.2, Y + .45, pz + 3.2, 'stone', '#b8b0a0'), true);
  if (far) return;
  for (const [x, z, a] of [
    [cx - 4, cz - 2.2, Math.PI],
    [cx + 4, cz - 2.2, Math.PI],
    [cx - 4, cz + 2.2, 0],
    [cx + 4, cz + 2.2, 0],
    [cx - 2.2, r.z1 - 6, -Math.PI / 2],
  ])
    place(m, 'bench', x, z, a);
  const fx = r.x1 - 8,
    fz = r.z1 - 8;
  m.hold(
    'frame',
    fx,
    fz,
    0,
    () => {
      for (const [a, b] of [
        [-2, -1],
        [2, -1],
        [-2, 1],
        [2, 1],
      ])
        m.bar([fx + a, Y, fz + b], [fx + a * .9, Y + 2.6, fz], .1, 'iron', '#c0392b');
      m.bar([fx - 1.8, Y + 2.6, fz], [fx + 1.8, Y + 2.6, fz], .1, 'iron', '#c0392b');
      for (const a of [-.8, .8]) {
        m.bar([fx + a, Y + 2.6, fz], [fx + a, Y + .6, fz], .02, 'iron', '#3a3a3a');
        m.box(fx + a - .25, Y + .55, fz - .12, fx + a + .25, Y + .6, fz + .12, 'planks', '#a86a3a');
      }
    },
    true,
  );
  place(m, 'bin', cx + 2, cz + 2);
}
function square(m, r, far, rng) {
  // Union Square: paving, a fountain, benches and planters
  const cx = (r.x0 + r.x1) / 2,
    cz = (r.z0 + r.z1) / 2;
  flat(m, r.x0, r.z0, r.x1, r.z1, Y + .02, 'paving', '#e6dccb');
  m.hold(
    'fountain',
    cx,
    cz,
    0,
    () => {
      m.turned(
        cx,
        cz,
        [
          [4.2, Y],
          [4.2, Y + .6],
          [3.9, Y + .6],
          [3.9, Y + .3],
          [0, Y + .3],
        ],
        'stone',
        '#d8d0c0',
        far ? 12 : 28,
      );
      m.turned(
        cx,
        cz,
        [
          [.6, Y + .3],
          [.45, Y + 1.6],
          [1.4, Y + 1.7],
          [1.4, Y + 1.9],
          [.3, Y + 2],
          [.2, Y + 2.8],
          [0, Y + 2.9],
        ],
        'stone',
        '#d0c8b8',
        far ? 8 : 18,
      );
    },
    true,
  );
  if (!far) {
    m.turned(
      cx,
      cz,
      [
        [3.9, Y + .5],
        [0, Y + .5],
      ],
      'paint',
      '#6aa8b8',
      28,
    );
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.2832,
        x = cx + Math.sin(a) * 9,
        z = cz + Math.cos(a) * 9;
      place(m, k % 2 ? 'bench' : 'planter', x, z, a + Math.PI);
    }
  }
}
function containers(m, r, far, rng) {
  // stacks of shipping containers in rows, a gantry over them
  flat(m, r.x0, r.z0, r.x1, r.z1, Y + .01, 'concrete', '#b9b4aa');
  const cols = ['#b8402c', '#2f6a8a', '#3a7a4a', '#c9a030', '#6a4a8a', '#d8d4ca', '#8a3a2a'];
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 2; k++) {
      const x0 = r.x0 + 3 + k * 14,
        z0 = r.z0 + 3 + row * 9,
        n = rng.int(1, 3);
      m.hold('container', x0 + 6.1, z0 + 1.25, 0, () => {
        for (let q = 0; q < n; q++) {
          const t = rng.pick(cols),
            y = Y + q * 2.6;
          m.box(x0, y, z0, x0 + 12.2, y + 2.55, z0 + 2.45, 'metal', t);
          if (!far)
            for (let x = x0 + .3; x < x0 + 12; x += .55)
              m.box(x, y + .1, z0 - .03, x + .12, y + 2.45, z0, 'metal', shade(t, .82));
        }
      });
    }
  const gx = r.x0 + 1,
    gz = r.z0 + 16;
  for (const x of [gx, r.x1 - 1])
    for (const z of [r.z0 + 1, r.z1 - 1])
      m.hold('post', x, z, 0, () => m.box(x - .35, Y, z - .35, x + .35, Y + 11, z + .35, 'metal', '#d8a830'), true);
  m.box(gx - .4, Y + 11, r.z0 + .6, r.x1 - .6, Y + 12, r.z0 + 1.4, 'metal', '#d8a830');
  m.box(gx - .4, Y + 11, r.z1 - 1.4, r.x1 - .6, Y + 12, r.z1 - .6, 'metal', '#d8a830');
  m.box(gx + 10, Y + 12, r.z0 + .6, gx + 13, Y + 13.5, r.z1 - .6, 'metal', '#c09028');
}
function beach(m, r, far, rng, i) {
  // sand, a boardwalk along the road, umbrellas, huts and a lifeguard's chair
  flat(m, r.x0 - 2.4, r.z0, r.x1 + 2.4, r.z1, Y + .01, 'concrete', SAND);
  m.box(r.x0 - 2.4, Y, r.z0, r.x1 + 2.4, Y + .2, r.z0 + 3.4, 'planks', '#b09474');
  if (!far)
    for (let x = r.x0 - 2.3; x < r.x1 + 2.4; x += 2)
      m.box(x, Y + .2, r.z0 + .05, x + .08, Y + 1.1, r.z0 + .15, 'planks', '#8a7258');
  if (far) return;
  for (let k = 0; k < 2; k++) place(m, 'table', r.x0 + 19 + k * 8 + rng.range(-1, 1), r.z0 + 7 + rng.range(0, 1.5), 0, rng);
  const court =
    i === OLD_NX + 5
      ? [r.x0 + 16, r.z0 + 21, 9.4]
      : i === OLD_NX + 4
        ? [r.x0 + 16, r.z1 - 6, 3.4]
        : null; /* the net has the middle of the last block, the lifeguard of the one before */
  for (const [a, b] of [
    [5, 13],
    [13.5, 14.5],
    [22, 13.2],
    [29, 15],
    [4, 21],
    [12, 22.5],
    [21, 21.6],
    [28.5, 23],
    [7, 29],
    [23, 28.8],
  ]) {
    const x = r.x0 + a + rng.range(-1, 1),
      z = r.z0 + b + rng.range(-.8, .8),
      what = rng.next();
    if (court && Math.hypot(x - court[0], z - court[1]) < court[2]) continue;
    if (what < .62) loungers(m, x, z, rng.range(-.22, .22), rng);
    else if (what < .85) towel(m, x, z, Y + .02, rng);
    else castle(m, x, z, Y, rng);
  }
  if (i === OLD_NX + 5) net(m, court[0], court[1]);
  for (let k = 0; k < 9; k++)
    dune(m, r.x0 + rng.range(-1, 33), r.z0 + (k < 6 ? rng.range(3.6, 4.3) : rng.range(29, 31.6)), Y, rng);
  if (i === OLD_NX + 4) {
    const x = r.x0 + 16,
      z = r.z1 - 6;
    m.hold(
      'tower',
      x,
      z,
      0,
      () => {
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ])
          m.bar([x + a, Y, z + b], [x + a * .7, Y + 2.6, z + b * .7], .12, 'planks', '#f2efe8');
        m.box(x - 1, Y + 2.6, z - 1, x + 1, Y + 2.75, z + 1, 'planks', '#f2efe8');
        m.box(x - .6, Y + 2.75, z - .3, x + .6, Y + 3.4, z + .3, 'paint', '#c0392b');
        m.turned(
          x,
          z,
          [
            [.05, Y + 2.75],
            [.04, Y + 5.2],
            [1.5, Y + 4.9],
            [0, Y + 5.4],
          ],
          'paint',
          '#c0392b',
          10,
        );
      },
      true,
    );
  }
  for (let k = 0; k < 3; k++) {
    const x = r.x0 + 3 + k * 4.2,
      z = r.z0 + 4.5,
      t = ['#e86a5a', '#5a9ac8', '#f2d060', '#7ac08a'][(k + i) % 4];
    m.hold('hut', x + 1.6, z + 1.4, 0, () => hut(m, x, z, t, k + i));
  }
}

/** A beach hut facing the sea: painted boards, white corner posts and bargeboards, a felt roof with deep eaves, double doors
 *  and a little deck. Its walls stand on the same 3.2 by 2.8 metres as before, so the rules' outline of it is unchanged. */
function hut(m, x, z, t, k) {
  const W = '#f4f1e8',
    x1 = x + 3.2,
    z1 = z + 2.8,
    top = Y + 2.35,
    ridge = Y + 3.3,
    mid = x + 1.6,
    groove = shade(t, .72),
    door = ['#f4f1e8', '#2f5f8a', '#c0392b', '#2e6b4a'][k % 4] === t ? W : ['#f4f1e8', '#2f5f8a', '#c0392b', '#2e6b4a'][k % 4];
  m.box(x - .15, Y, z - .1, x1 + .15, Y + .28, z1 + .75, 'planks', '#a58a6a');
  for (let q = x - .15; q < x1 + .1; q += .2)
    m.box(q, Y + .28, z1 + .02, q + .015, Y + .285, z1 + .75, 'planks', '#7a644c', ''); // deck boards
  m.box(x + .02, Y + .28, z + .02, x1 - .02, top, z1 - .02, 'planks', t);
  for (let q = x + .14; q < x1 - .1; q += .15) {
    m.quad(
      [q, Y + .3, z1 - .015],
      [q + .012, Y + .3, z1 - .015],
      [q + .012, top, z1 - .015],
      [q, top, z1 - .015],
      'planks',
      groove,
    );
    m.quad(
      [q + .012, Y + .3, z + .015],
      [q, Y + .3, z + .015],
      [q, top, z + .015],
      [q + .012, top, z + .015],
      'planks',
      groove,
    );
  }
  for (let q = z + .14; q < z1 - .1; q += .15) {
    m.quad(
      [x1 - .015, Y + .3, q],
      [x1 - .015, Y + .3, q + .012],
      [x1 - .015, top, q + .012],
      [x1 - .015, top, q],
      'planks',
      groove,
    );
    m.quad(
      [x + .015, Y + .3, q + .012],
      [x + .015, Y + .3, q],
      [x + .015, top, q],
      [x + .015, top, q + .012],
      'planks',
      groove,
    );
  }
  for (const [a, c] of [
    [x, z],
    [x1 - .12, z],
    [x, z1 - .12],
    [x1 - .12, z1 - .12],
  ])
    m.box(a, Y + .28, c, a + .12, top + .05, c + .12, 'paint', W); // corner posts
  m.box(x + .9, Y + .3, z1 - .04, x1 - .9, Y + 2.15, z1, 'paint', W);
  for (const [a, b2] of [
    [x + .98, mid - .02],
    [mid + .02, x1 - .98],
  ]) {
    m.box(a, Y + .36, z1 - .03, b2, Y + 2.08, z1 + .005, 'planks', door);
    m.box(a + .1, Y + 1.25, z1 - .02, b2 - .1, Y + 1.95, z1 + .012, 'planks', shade(door, .86));
  } // frame and two doors
  m.box(mid - .19, Y + 1.12, z1 + .005, mid - .05, Y + 1.15, z1 + .012, 'iron', '#c9a43a');
  m.box(mid + .05, Y + 1.12, z1 + .005, mid + .19, Y + 1.15, z1 + .012, 'iron', '#c9a43a'); // handles
  m.tri([x, top, z1], [x1, top, z1], [mid, ridge - .08, z1], 'planks', t);
  m.tri([x1, top, z], [x, top, z], [mid, ridge - .08, z], 'planks', t); // gables
  const e = .32,
    f = .38,
    R = '#4a4542',
    slope = (s) => [
      [mid, ridge, z1 + f],
      [mid, ridge, z - .2],
      [mid + s * (1.6 + e), top - .22, z - .2],
      [mid + s * (1.6 + e), top - .22, z1 + f],
    ];
  for (const s of [-1, 1]) {
    const [a, c, d, g] = slope(s);
    m.quad(a, c, d, g, 'concrete', R);
    m.quad(a, g, d, c, 'concrete', R);
    m.bar([d[0], d[1] - .05, d[2]], [g[0], g[1] - .05, g[2]], .08, 'paint', W);
  } // felt both ways up, a white fascia along the eaves
  for (const s of [-1, 1]) {
    m.bar([mid, ridge + .02, z1 + f + .02], [mid + s * (1.6 + e), top - .2, z1 + f + .02], .1, 'paint', W);
    m.bar([mid, ridge + .02, z - .22], [mid + s * (1.6 + e), top - .2, z - .22], .1, 'paint', W);
  } // bargeboards
  m.bar([mid, ridge, z1 + f + .02], [mid, ridge + .35, z1 + f + .02], .05, 'paint', W); // finial
}

/** The shore below the new blocks: the Yards keep a working quay with bollards and stacked containers; the Beach runs sand
 *  down to the water. Called for the strip south of the last road, in place of the old quay. */
export function shore(m, i, far) {
  const A = 2.4,
    x0 = i * PITCH + A,
    x1 = i === NX ? WIDTH + 8 : i * PITCH + PITCH + A,
    z0 = DEPTH - A,
    z1 = SHORE,
    beachy = i >= OLD_NX + 3 || (i === NX && true);
  if (!beachy) {
    flat(m, x0, z0, x1, z1 - .9, 0, 'concrete', '#c9c3b8');
    m.box(x0, -3, z1 - .9, x1, .16, z1, 'concrete', '#bcb4a6', 'bwe');
    if (!far)
      for (let x = Math.ceil(x0 / 11) * 11 + 3; x < Math.min(x1, WIDTH); x += 11)
        m.hold('bollard', x, z1 - 1.5, 0, () => bollard(m, x, z1 - 1.5), true);
    return;
  }
  flat(m, x0, z0, x1, z1 - 4, Y - .1, 'concrete', SAND);
  m.quad(
    [x0, -1.3, z1 + 10],
    [x1, -1.3, z1 + 10],
    [x1, Y - .1, z1 - 4],
    [x0, Y - .1, z1 - 4],
    'concrete',
    '#a08a66',
    SAND,
  ); /* damp towards the water */
  if (far) return;
  const rng = new Rng(i * 7 + 1);
  const len = Math.min(x1, WIDTH) - x0;
  wrack(m, x0, Math.min(x1, WIDTH), z1 - 3.1, Y - .1 - .9 * .0957, rng);
  if (len < 12) return;
  for (let k = 0; k < 4; k++)
    towel(m, x0 + 4 + (k * (len - 8)) / 3 + rng.range(-1.5, 1.5), z0 + 3 + rng.range(0, 3), Y - .08, rng);
  castle(m, x0 + len * rng.range(.3, .7), z0 + 7, Y - .1, rng);
  dinghy(m, x0 + len * .16, z0 + 5.2, rng.range(-.5, .2), rng.pick(['#3f6f8a', '#a8432f', '#e9e2d0']), Y - .1);
  dinghy(m, x0 + len * .16 + 2.5, z0 + 5.6, rng.range(-.2, .5), rng.pick(['#4c7a58', '#d8a83c', '#e9e2d0']), Y - .1);
}
export const EAST_TREES = (() => {
  const out = [],
    rng = new Rng(4545),
    n = { heights: 3, avenue: 2, strip: 1, beach: 2, yards: 0 };
  for (let j = 0; j < 6; j++)
    for (let i = OLD_NX; i < 13; i++) {
      const r = blockRect(i, j),
        what = EAST[`${i},${j}`],
        d = j <= 1 ? 'heights' : j <= 3 ? (i <= 9 ? 'avenue' : 'strip') : i <= 9 ? 'yards' : 'beach',
        k = what === 'beach' || what === 'containers' || what === 'site' ? 0 : n[d];
      for (const z of [r.z0 - 1.9, r.z1 + 1.9])
        for (let q = 0; q < k; q++) {
          const x = r.x0 + (32 * (q + .5)) / k + 2.6;
          if (
            !BUILDINGS.some(
              (b) =>
                x > b.x0 - 1 &&
                x < b.x1 + 1 &&
                Math.abs(z - (z < r.z0 ? b.z0 : b.z1)) < 2.5 &&
                (b.kind === 'diner' || b.kind === 'kiosk'),
            )
          )
            out.push([x, z, rng.range(.7, .95)]);
        }
      if (what === 'park')
        for (let q = 0; q < 60 && out.length < 400; q++) {
          const x = r.x0 + rng.range(2, 30),
            z = r.z0 + rng.range(2, 30);
          if (
            Math.abs(x - r.x0 - 16) < 2.6 ||
            Math.abs(z - r.z0 - 16) < 2.6 ||
            Math.hypot(x - r.x0 - 8, z - r.z0 - 8) < 6 ||
            Math.hypot(x - r.x1 + 8, z - r.z1 + 8) < 4
          )
            continue;
          if (out.some((t) => Math.hypot(t[0] - x, t[1] - z) < 4.6)) continue;
          out.push([x, z, rng.range(.85, 1.2)]);
        }
    }
  return out;
})();
