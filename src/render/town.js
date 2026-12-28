// Lays out everything that stands still, one block at a time. Each block is built twice, in full and simplified, and the view
// shows the full one only when you are near it.
import { HOMES, kerb } from '../core/keep.js';
import {
  BUILDINGS,
  DEPTH,
  DOORS,
  NODES,
  NX,
  NZ,
  PITCH,
  PLACES,
  SHORE,
  WIDTH,
  blockRect,
  PARKED,
  ROAD,
  BLOCK,
  LANDMARK,
  OLD_NX,
  districtOf,
} from '../core/city.js';
import { ground as eastGround, shore as eastShore, EAST_TREES } from './eastside.js';
import { STEP_AT } from '../core/night.js';
import { landAt, woodAt, WILD, onRoad, ROAD_W, PADDOCKS, RURAL } from '../core/land.js';
import { Rng } from '../core/rng.js';
import { cellOf, house } from './houses.js';
import { landmark, yard } from './uptown.js';
import { rgb, shade, blend } from './mesh.js';
import { junction } from './signals.js';
import { MIDDLE } from './lamps-data.js';
import { halt, kerbside } from './fixtures.js';
import { STOPS } from '../core/bus.js';
import { furnish } from './rooms.js';
import { CATCH, PROP, bollard, crane, fishingBoat, lamp, pole, stall, steamer, wire } from './props.js';

export const ROWS = ['hill', 'hill', 'terraces', 'market', 'works', 'docks'];
const PAVE = {
  hill: '#efe8da',
  terraces: '#d8d0c4',
  market: '#eadcc4',
  works: '#c4c2be',
  docks: '#c2c0ba',
  heights: '#e4ddd0',
  avenue: '#e2ddd4',
  strip: '#d6d2ca',
  yards: '#c4c2be',
  beach: '#ece4d2',
};
const OPEN = Object.fromEntries(['lantern', 'market', 'wreck', 'ferry'].map((k) => [PLACES[k].at.join(), k]));
const A = 2.4,
  B = 9.6,
  G = .42; // the kerbs of a road, measured across it, and the gutter

/** Lamps stand at every other corner, beside the line people walk, and along the quay. */
export const LAMPS = NODES.map((n, k) => [k, n])
  .filter(([k]) => k % 2 === 0)
  .map(([k, n]) => [n.x + (k % 4 < 1 ? -.85 : -.85), n.z + (k % 4 < 2 ? -.85 : .85)]);
for (let x = 20; x < WIDTH; x += 22) LAMPS.push([x, SHORE - 3]);
LAMPS.push([159.7, 209.6], [173.4, 209.6]); /* and on the dealer's lot, where cars are bought in the evening too */
LAMPS.push(...MIDDLE); /* and one halfway along the streets that lay in the dark */
let KEEP = []; // trees and lamps: known once this file has been read
export const PARTY = Array.from({ length: 8 }, (_, k) => {
  const a = ((k + .5) * Math.PI) / 4;
  return [STEP_AT.x + Math.sin(a) * 8.6, STEP_AT.z + Math.cos(a) * 8.6];
});

const ROUND = new Set(['bin', 'postbox', 'hydrant', 'barrel', 'bollard', 'lamp', 'pole', 'post']);
/** Draws a prop and, when the solids are being gathered, marks it as something you cannot walk through. */
const place = (m, id, x, z, a = 0, rng) => m.hold(id, x, z, a, () => PROP[id](m, x, z, a, rng), ROUND.has(id));
const flat = (m, x0, z0, x1, z1, y, mat, t, t2) => {
  if (x1 > x0 && z1 > z0) m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], mat, t, t2);
};
/** The same, with the shade running from the left edge to the right one. */
const flatX = (m, x0, z0, x1, z1, y, mat, t, t2) => m.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], mat, t, t2);

function roads(m, i, j, far, rng) {
  const x = i * PITCH,
    z = j * PITCH,
    rough = districtOf(Math.min(i, NX - 1), j),
    road = (r) => (r === 'market' || r === 'docks' ? 'cobble' : 'asphalt'),
    v = road(rough),
    h = (j === NZ || j === 3 || j === 4) && i < OLD_NX ? 'cobble' : 'asphalt',
    gut = '#8f8a84',
    base = (k) => (k === 'cobble' ? '#c9bfb2' : '#e6e2dc');
  const last = j === NZ,
    edge = i === NX;
  flat(m, x + A, z + A, x + B, z + B, 0, h, base(h)); // the crossing, then the road going south and the road going east
  if (!last) {
    const t = base(v),
      z0 = z + B,
      z1 = z + PITCH + A;
    flat(m, x + A, z0, x + A + G, z1, 0, 'concrete', gut);
    flat(m, x + B - G, z0, x + B, z1, 0, 'concrete', gut);
    if (far) flat(m, x + A + G, z0, x + B - G, z1, 0, v, shade(t, .93));
    else
      for (const [a, b, p, q] of [
        [A + G, 3.7, .72, .98],
        [3.7, 4.6, .98, .86],
        [4.6, 6, .86, 1],
        [6, 7.4, 1, .86],
        [7.4, 8.3, .86, .98],
        [8.3, B - G, .98, .72],
      ])
        flatX(m, x + a, z0, x + b, z1, 0, v, shade(t, p), shade(t, q));
    if (v === 'asphalt' && !far)
      for (let q = z0 + 4.4; q < z1 - 4; q += 4.6)
        flat(m, x + 5.93, q, x + 6.07, q + 2.2, .012, 'paint', shade('#c9c4b4', rng.range(.6, .95)));
  }
  if (!edge) {
    const t = base(h),
      x0 = x + B,
      x1 = x + PITCH + A;
    flat(m, x0, z + A, x1, z + A + G, 0, 'concrete', gut);
    flat(m, x0, z + B - G, x1, z + B, 0, 'concrete', gut);
    if (far) flat(m, x0, z + A + G, x1, z + B - G, 0, h, shade(t, .93));
    else
      for (const [a, b, p, q] of [
        [A + G, 3.7, .98, .72],
        [3.7, 4.6, .86, .98],
        [4.6, 6, 1, .86],
        [6, 7.4, .86, 1],
        [7.4, 8.3, .98, .86],
        [8.3, B - G, .72, .98],
      ])
        flat(m, x0, z + a, x1, z + b, 0, h, shade(t, p), shade(t, q));
    if (h === 'asphalt' && !far)
      for (let q = x0 + 4.4; q < x1 - 4; q += 4.6)
        flat(m, q, z + 5.93, q + 2.2, z + 6.07, .012, 'paint', shade('#c9c4b4', rng.range(.6, .95)));
  }
  if (far) return;
  for (const id of ['home', 'flat']) {
    const H = HOMES[id];
    if (H.i - 1 !== i || H.j !== j) continue;
    const q = kerb(H, H.at),
      n = z + 6 - 2.35,
      w = z + A + G + .05;
    flat(m, q.x - 3, n - .1, q.x + 3, n, .013, 'paint', '#d8cfae');
    for (const e of [-3, 2.9]) flat(m, q.x + e, w, q.x + e + .1, n, .013, 'paint', '#d8cfae');
  } // your own place at the kerb, by each door of yours
  if (!last && !edge && h === 'asphalt')
    for (let k = 0; k < 7; k++) {
      const q = A + .55 + k * .95,
        c = shade('#d2cdbf', rng.range(.5, .95));
      flat(m, x + B + 1, z + q, x + B + 3.3, z + q + .5, .012, 'paint', c);
      if (v === 'asphalt') flat(m, x + q, z + B + 1, x + q + .5, z + B + 3.3, .012, 'paint', c);
    } // crossings
  for (const [a, b] of [
    [x + 6.6 + rng.range(0, 1), z + 16 + rng.range(0, 10)],
    [x + 20 + rng.range(0, 12), z + 4.6],
  ])
    if (!last && !edge)
      m.turned(
        a,
        b,
        [
          [.36, .004],
          [.34, .02],
          [0, .02],
        ],
        'iron',
        '#5a5854',
        14,
      ); // manhole covers
  if (!last && !edge)
    for (const [a, b] of [
      [x + A + .02, z + B + 4.4],
      [x + B - .4, z + PITCH - 2],
    ]) {
      flat(m, a, b, a + .38, b + .62, .01, 'iron', '#1a1a1a');
      for (let k = 0; k < 6; k++) flat(m, a + .03, b + .05 + k * .1, a + .35, b + .09 + k * .1, .02, 'iron', '#6a6a68');
    }
}

function block(m, i, j, far) {
  const r = blockRect(i, j),
    row = districtOf(i, j),
    t = PAVE[row],
    k = .3,
    o = A,
    x0 = r.x0 - o,
    x1 = r.x1 + o,
    z0 = r.z0 - o,
    z1 = r.z1 + o,
    y = .14,
    id = OPEN[`${i},${j}`],
    mat = row === 'works' ? 'concrete' : 'paving',
    stone = shade('#cfc9be', row === 'works' ? .8 : 1);
  m.quad([x0, 0, z1], [x1, 0, z1], [x1, y, z1], [x0, y, z1], 'concrete', stone);
  m.quad([x1, 0, z0], [x0, 0, z0], [x0, y, z0], [x1, y, z0], 'concrete', stone);
  m.quad([x1, 0, z1], [x1, 0, z0], [x1, y, z0], [x1, y, z1], 'concrete', stone);
  m.quad([x0, 0, z0], [x0, 0, z1], [x0, y, z1], [x0, y, z0], 'concrete', stone);
  flat(m, x0, z0, x1, z0 + k, y, 'concrete', stone);
  flat(m, x0, z1 - k, x1, z1, y, 'concrete', stone);
  flat(m, x0, z0 + k, x0 + k, z1 - k, y, 'concrete', stone);
  flat(m, x1 - k, z0 + k, x1, z1 - k, y, 'concrete', stone);
  const a0 = x0 + k,
    a1 = x1 - k,
    c0 = z0 + k,
    c1 = z1 - k;
  if (id === 'lantern') return;
  if (id) {
    flat(m, a0, c0, a1, c1, y, id === 'market' ? 'paving' : 'cobble', id === 'market' ? '#eadcc4' : '#bdb4a8');
    return;
  }
  const w = 1.9 + 2.1 - k,
    d = shade(t, .62),
    b0 = r.x0 + 2,
    b1 = r.x1 - 2,
    d0 = r.z0 + 2,
    d1 = r.z1 - 2; // pavement, darker towards the foot of the walls
  if (far) {
    flat(m, a0, c0, a1, d0, y, mat, t);
    flat(m, a0, d1, a1, c1, y, mat, t);
    flat(m, a0, d0, b0, d1, y, mat, t);
    flat(m, b1, d0, a1, d1, y, mat, t);
  } else {
    const s = .9;
    flat(m, a0, c0, a1, d0 - s, y, mat, t);
    flat(m, a0, d1 + s, a1, c1, y, mat, t);
    flat(m, a0, d0 - s, b0 - s, d1 + s, y, mat, t);
    flat(m, b1 + s, d0 - s, a1, d1 + s, y, mat, t);
    flat(m, b0 - s, d0 - s, b1 + s, d0, y, mat, d, t);
    flat(m, b0 - s, d1, b1 + s, d1 + s, y, mat, t, d);
    flatX(m, b0 - s, d0, b0, d1, y, mat, t, d);
    flatX(m, b1, d0, b1 + s, d1, y, mat, d, t);
  }
  if (i >= OLD_NX) return; /* the new blocks lay their own ground (eastside.js) */
  const uptown = BUILDINGS.some(
      (h) => h.kind === 'detached' && cellOf((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2).join() === `${i},${j}`,
    ),
    green = uptown || LANDMARK[`${i},${j}`] === 'court';
  flat(m, b0, d0, b1, d1, y, green ? 'grass' : 'cobble', green ? '#8fae62' : '#bbb2a4'); // the yards and alleys between the houses, or the back gardens uptown
}

// What stands by the wall and by the kerb, by district.
const WALLSIDE = {
  heights: ['planter', 'bin', 'bike', 'planter'],
  avenue: ['planter', 'bench', 'bin'],
  strip: ['bin', 'board', 'planter'],
  yards: ['crates', 'barrel', 'bin', 'sacks'],
  beach: ['planter', 'bench', 'board'],
  hill: ['planter', 'bench', 'planter'],
  terraces: ['bench', 'planter', 'bike', 'bin', 'barrel'],
  market: ['crates', 'board', 'planter', 'barrel', 'sacks', 'bike'],
  works: ['crates', 'barrel', 'ladder', 'bin', 'sacks'],
  docks: ['pots', 'crates', 'barrel', 'sacks', 'pots'],
};
function dress(m, i, j, far) {
  const rng = new Rng(i * 77 + j * 13 + 5),
    r = blockRect(i, j);
  for (const h of BUILDINGS) {
    const [a, b] = cellOf((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2);
    if (a !== i || b !== j) continue;
    for (const [z, o] of [
      [h.z0, -1],
      [h.z1, 1],
    ]) {
      if (Math.abs(z - (o < 0 ? r.z0 + 2 : r.z1 - 2)) > .1) continue;
      const mid = (h.x0 + h.x1) / 2,
        reach = (h.x1 - h.x0) / 2 - 1.1;
      for (const s of [-1, 1])
        if (reach > 2.4 && rng.chance(.6)) {
          const id = rng.pick(WALLSIDE[h.district]),
            x = mid + s * rng.range(2.2, reach),
            a1 = o > 0 ? 0 : Math.PI;
          if (h.kind !== 'parking' && (!far || id === 'crates' || id === 'barrel')) place(m, id, x, z + o * .5, a1, rng);
        }
    }
  }
  if (far) return;
  const put = (id, x, z) => {
    if (!PARKED.some((c) => Math.abs(c.x - x) < 2 && Math.abs(c.z - z) < 3)) place(m, id, x, z);
  }; // not where a car stands
  const post = rng.chance(.3) && rng.range(4, 12),
    tap = rng.chance(.45) && rng.range(6, 26);
  if (m.solids) {
    if (post) put('postbox', r.x1 + 1.75, r.z0 + post);
    if (tap) put('hydrant', r.x0 - 1.85, r.z0 + tap);
  } /* only placed here: fixtures.js draws them, since a car can knock them down */
  if (rng.chance(.6)) put('bin', r.x1 + 1.8, r.z1 - rng.range(4, 12));
}

function square(m, id, i, j, far) {
  const r = blockRect(i, j),
    rng = new Rng(i * 5 + j);
  if (id === 'market') {
    for (let n = 0; n < 9; n++) {
      const x = r.x0 + 3 + (n % 3) * 10,
        z = r.z0 + 3 + Math.floor(n / 3) * 10;
      m.hold('stall', x, z, 0, () => stall(m, x, z, 5, 2.4, ['#9c3626', '#24665c', '#c4923a', '#5a3a6a'][n % 4], rng, n, far));
    }
    if (!far) {
      for (let n = 0; n < 7; n++)
        place(
          m,
          rng.pick(['crates', 'sacks', 'barrel']),
          r.x0 + 1.5 + (n % 3) * 10,
          r.z0 + 7.4 + Math.floor(n / 3) * 10,
          rng.range(0, 3),
          rng,
        );
      for (const [a, b] of [
        [16, 1],
        [16, 31],
      ])
        place(m, 'bench', r.x0 + a, r.z0 + b, b < 9 ? Math.PI : 0);
    }
  }
  if (id === 'lantern') garden(m, r, far);
  if (id === 'wreck' || id === 'ferry') {
    for (let n = 0; n < (far ? 5 : 11); n++) {
      const x = r.x0 + 3 + (n % 4) * 8 + rng.range(-1, 1),
        z = r.z0 + 3 + Math.floor(n / 4) * 6;
      place(m, ['crates', 'barrel', 'crates', 'pots', 'sacks'][n % 5], x, z, rng.range(0, 3), rng);
      if (n % 3 === 0) place(m, 'crates', x + 1.1, z + .8, rng.range(0, 3), rng);
    }
    if (id === 'ferry') {
      const w = 'planks',
        t = '#c9bfa6',
        x = r.x0 + 4,
        z = r.z0 + 19;
      m.hold('hut', x + 3.5, z + 2, 0, () => m.box(x, .14, z, x + 7, 3, z + 4, w, t));
      m.box(x - .4, 3, z - .4, x + 7.4, 3.14, z + 4.9, 'metal', '#6a7a72', '');
      m.box(x + .6, 1.1, z + 4, x + 3.2, 2.3, z + 4.03, 'iron', '#131a1e');
      m.box(x + 4.6, .14, z + 4, x + 5.6, 2.3, z + 4.04, 'paint', '#274a3c');
      if (!far) {
        place(m, 'bench', x + 2, z + 4.6, 0);
        place(m, 'board', x + 8, z + 4.6, 0, rng);
      }
    }
  }
}

/** Lantern Gardens: lawns, gravel paths, railings, benches, flower beds and the step people speak from. Trees come separately. */
export const GARDEN_TREES = (() => {
  const g = blockRect(...PLACES.lantern.at),
    rng = new Rng(12),
    out = [];
  for (let n = 0; n < 90 && out.length < 15; n++) {
    const x = g.x0 + rng.range(1.5, 30.5),
      z = g.z0 + rng.range(1.5, 30.5);
    if (
      Math.abs(x - g.x0 - 16) < 3.6 ||
      Math.abs(z - g.z0 - 16) < 3.6 ||
      Math.hypot(x - g.x0 - 16, z - g.z0 - 16) < 11 ||
      out.some((t) => Math.hypot(t[0] - x, t[1] - z) < 4.4)
    )
      continue;
    out.push([x, z, rng.range(.85, 1.25)]);
  }
  return out;
})();
/** Street trees on the hill and here and there lower down, at the kerb. */
export const STREET_TREES = (() => {
  const out = [],
    rng = new Rng(31);
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < OLD_NX; i++) {
      const r = blockRect(i, j),
        n = { hill: 3, terraces: rng.chance(.5) ? 2 : 0, market: rng.chance(.3) ? 1 : 0 }[ROWS[j]] ?? 0;
      if (OPEN[`${i},${j}`]) continue;
      for (const z of [r.z0 - 1.9, r.z1 + 1.9])
        for (let k = 0; k < n; k++) {
          const x = r.x0 + (32 * (k + .5)) / n + 2.6,
            s = rng.range(.7, .95);
          if (
            BUILDINGS.some(
              (b) =>
                b.drive &&
                x > b.drive.x0 - 1.6 &&
                x < b.drive.x1 + 1.6 &&
                Math.abs(z - (b.front === 'n' ? b.yard.z0 : b.yard.z1)) < 5,
            )
          )
            continue;
          if (!PARKED.some((c) => Math.abs(c.x - x) < 2.9 && Math.abs(c.z - z) < 1.6)) out.push([x, z, s]);
        }
    }
  out.push(...EAST_TREES);
  return out;
})();
KEEP = [
  ...GARDEN_TREES,
  ...STREET_TREES,
  ...LAMPS.filter((l) => !MIDDLE.includes(l)),
]; /* the lamps halfway were put where nothing else stands */
function garden(m, r, far) {
  const c0 = r.x0 - A + .3,
    c1 = r.x1 + A - .3,
    d0 = r.z0 - A + .3,
    d1 = r.z1 + A - .3,
    cx = STEP_AT.x,
    cz = STEP_AT.z,
    y = .14,
    iron = '#16181a',
    P = '#d8ccb2';
  flat(m, c0, d0, c1, r.z0, y, 'paving', PAVE.hill);
  flat(m, c0, r.z1, c1, d1, y, 'paving', PAVE.hill);
  flat(m, c0, r.z0, r.x0, r.z1, y, 'paving', PAVE.hill);
  flat(m, r.x1, r.z0, c1, r.z1, y, 'paving', PAVE.hill);
  flat(m, r.x0, r.z0, r.x1, r.z1, .16, 'grass', '#d3e8ae');
  for (const [a, b, c, d] of [
    [cx - 2, r.z0, cx + 2, r.z1],
    [r.x0, cz - 2, r.x1, cz + 2],
  ])
    flat(m, a, b, c, d, .175, 'concrete', P);
  const n = far ? 12 : 36;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.2832,
      b = ((k + 1) / n) * 6.2832,
      at = (t, q, h) => [cx + Math.sin(t) * q, h, cz + Math.cos(t) * q];
    m.tri(at(a, 9.4, .185), at(b, 9.4, .185), [cx, .185, cz], 'concrete', P);
    if (!far) m.quad(at(a, 9.55, .16), at(b, 9.55, .16), at(b, 9.4, .24), at(a, 9.4, .24), 'stone', '#b8b0a0');
  }
  m.box(cx - 1.5, .18, cz - 1.2, cx + 1.5, .34, cz + 1.2, 'stone', '#c9c0ae');
  m.box(cx - 1.1, .34, cz - .9, cx + 1.1, .46, cz + .9, 'stone', '#d6cdba');
  if (far) return;
  for (const [x0, z0, x1, z1] of [
    [r.x0, r.z0, r.x1, r.z0],
    [r.x0, r.z1, r.x1, r.z1],
    [r.x0, r.z0, r.x0, r.z1],
    [r.x1, r.z0, r.x1, r.z1],
  ]) {
    // railings with gaps at the four gates
    const L = Math.hypot(x1 - x0, z1 - z0),
      ux = (x1 - x0) / L,
      uz = (z1 - z0) / L,
      at = (t, h) => [x0 + ux * t, h, z0 + uz * t];
    for (const [s, e] of [
      [0, 13.4],
      [18.6, 32],
    ]) {
      const c = at((s + e) / 2, 0);
      m.hold('railing', c[0], c[2], 0, () => {
        for (const h of [.32, 1.02]) m.bar(at(s, h), at(e, h), .035, 'iron', iron);
        for (let t = s; t <= e + .01; t += .2) m.bar(at(t, .14), at(t, 1.14), .016, 'iron', iron);
        for (const t of [s, e]) {
          const p = at(t, 0);
          m.turned(
            p[0],
            p[2],
            [
              [.16, .14],
              [.16, 1.2],
              [.2, 1.24],
              [.2, 1.3],
              [.1, 1.36],
              [.13, 1.48],
              [0, 1.6],
            ],
            'stone',
            '#cfc6b2',
            8,
          );
        }
      });
    }
  }
  for (const [a, b, q] of [
    [-2.9, -12.5, 1.57],
    [2.9, -12.5, -1.57],
    [-2.9, 12.5, 1.57],
    [2.9, 12.5, -1.57],
    [-12.5, -2.9, 0],
    [12.5, 2.9, Math.PI],
  ])
    place(m, 'bench', cx + a, cz + b, q);
  const rng = new Rng(3);
  for (const [a, b] of [
    [-5, -13],
    [5, -13],
    [-5, 13],
    [5, 13],
  ]) {
    const x = cx + a,
      z = cz + b;
    m.box(x - 1.9, .15, z - .95, x + 1.9, .24, z + .95, 'stone', '#a9a08e');
    m.box(x - 1.78, .2, z - .83, x + 1.78, .27, z + .83, 'grass', '#5a4632');
    for (let k = 0; k < 190; k++) {
      const leaf = k % 3,
        q = rng.range(-1.6, 1.6);
      m.sprig(
        [x + q, leaf ? .38 + rng.range(0, .14) : .46 + rng.range(0, .22), z + rng.range(-.68, .68)],
        leaf ? rng.range(.15, .27) : rng.range(.07, .12),
        leaf ? 0 : 1 + (Math.floor(q * 1.3 + 8) % 4),
      );
    }
  }
  for (const [x, z] of PARTY) {
    m.hold(
      'post',
      x,
      z,
      0,
      () =>
        m.turned(
          x,
          z,
          [
            [.07, .16],
            [.05, 3.7],
          ],
          'planks',
          '#5b4636',
          7,
        ),
      true,
    );
    m.box(x - .28, 3.68, z - .28, x + .28, 3.74, z + .28, 'iron', iron, '');
  }
}

function quay(m, i, far) {
  const x0 = i === 0 ? -8 : i * PITCH + A,
    x1 = i === NX ? WIDTH + 8 : i * PITCH + PITCH + A,
    z0 = DEPTH - A,
    z1 = SHORE,
    stone = '#bcb4a6';
  flat(m, x0, z0, x1, z1 - .9, 0, 'cobble', '#f2eadc');
  m.box(x0, -3, z1 - .9, x1, .16, z1, 'concrete', stone, 'bwe');
  m.quad([x0, -3, z1 + .02], [x1, -3, z1 + .02], [x1, -.9, z1 + .02], [x0, -.9, z1 + .02], 'stone', '#4a5040');
  if (far) return;
  for (let x = Math.ceil(x0 / 11) * 11 + 3; x < Math.min(x1, WIDTH); x += 11) {
    m.hold('bollard', x, z1 - 1.5, 0, () => bollard(m, x, z1 - 1.5), true);
    for (let k = 0; k < 4; k++)
      m.bar([x + 5, -.3 - k * .4, z1 + .05], [x + 5.5, -.3 - k * .4, z1 + .05], .05, 'iron', '#3a2c22');
  }
  for (const z of [z1 - 5.4, z1 - 4]) m.box(x0, .0, z, x1, .03, z + .08, 'iron', '#6a625a', 'bwe'); // crane rails
  const rng = new Rng(i * 19 + 4),
    kinds = Object.values(CATCH);
  for (let x = x0 + rng.range(1, 4); x < Math.min(x1, WIDTH) - 1; x += rng.range(3.2, 6.5)) {
    if (Math.abs((((x - 20) % 22) + 22) % 22) < 1.4 || ['wreck', 'ferry'].some((d) => Math.abs(DOORS[d].x - x) < 5)) continue;
    const pick = rng.next();
    m.lift = -.14;
    if (pick < .22) place(m, 'pots', x, z1 - 2.5, rng.range(-.4, .4), rng);
    else if (pick < .34) place(m, 'barrel', x, z1 - 2.4, 0, rng);
    else {
      m.lift = 0;
      const f = rng.pick(kinds),
        c = z1 - 2.5 + rng.range(-.2, .2),
        q = rng.range(-.5, .5) + (rng.chance(.5) ? Math.PI : 0);
      m.hold('catch', x, c, q, () => f(m, x, c, q, rng));
    }
    m.lift = 0;
  }
}

/** Piers, ships and the lighthouse: one set, drawn whenever the harbour is in view. */
export function harbour(m, g) {
  const rng = new Rng(99),
    pane = (x, y, z, w, h, side) => {
      const s = rng.next();
      if (side === 0) g.quad([x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], 0, 1, 0, s);
      else if (side > 0) g.quad([x, y, z + w], [x, y, z], [x, y + h, z], [x, y + h, z + w], 1, 0, 0, s);
      else g.quad([x, y, z], [x, y, z + w], [x, y + h, z + w], [x, y + h, z], -1, 0, 0, s);
    };
  for (const id of ['wreck', 'ferry']) {
    const d = DOORS[id],
      x0 = d.x - 4,
      x1 = d.x + 4;
    for (let z = SHORE - 1; z < SHORE + 34; z += .34)
      m.box(
        x0 - rng.range(0, .08),
        .02,
        z,
        x1 + rng.range(0, .08),
        .12,
        z + .31,
        'planks',
        shade('#8f7a64', rng.range(.75, 1.1)),
        '',
      );
    for (let n = 0; n < 8; n++)
      for (const x of [x0 + .1, x1 - .1]) {
        m.turned(
          x,
          SHORE + 1 + n * 4.6,
          [
            [.2, -3],
            [.19, .95],
            [.12, 1],
            [0, 1],
          ],
          'bark',
          '#8a7a68',
          8,
        );
      }
    for (const x of [x0 + .1, x1 - .1])
      for (let n = 0; n < 7; n++) wire(m, [x, .9, SHORE + 1 + n * 4.6], [x, .9, SHORE + 5.6 + n * 4.6], .25);
    for (let n = 0; n < 8; n++)
      m.bar([x0, -.35, SHORE + 1 + n * 4.6], [x1, -.35, SHORE + 1 + n * 4.6], .26, 'planks', '#5a4a3c');
    PROP.crates(m, x0 + 1.2, SHORE + 9, 1.4, rng);
    PROP.pots(m, x0 + 1.1, SHORE + 22, 1.5, rng);
  }
  steamer(m, g, DOORS.wreck.x + 10, SHORE + 5, true, pane);
  steamer(m, g, DOORS.ferry.x - 10.5, SHORE + 5, false, pane);
  crane(m, 168, SHORE - 4.6);
  for (let n = 0; n < 7; n++)
    fishingBoat(
      m,
      g,
      92 + n * 21 + rng.range(-4, 4),
      SHORE + 2.4 + rng.range(0, 1.5),
      rng.pick(['#8f3f30', '#2f6268', '#b8913f', '#c9c2b0', '#3c5a40']),
      rng,
      (x0, y0, z0, x1, y1, z1) => {
        const s = rng.next();
        pane(x0, y0, z1, x1 - x0, y1 - y0, 0, s);
        pane(x1, y0, z0, z1 - z0, y1 - y0, 1);
        pane(x0, y0, z0, z1 - z0, y1 - y0, -1);
      },
    );
  const x = WIDTH + 41,
    z = SHORE + 81; // the lighthouse on its rock
  for (let k = 0; k < 26; k++) {
    const a = rng.range(0, 6.28),
      r = rng.range(2, 13),
      s = rng.range(2, 5);
    m.turned(
      x + Math.cos(a) * r,
      z + Math.sin(a) * r,
      [
        [s, -4],
        [s * .9, 0],
        [s * .5, rng.range(1, 2.6)],
        [0, rng.range(2, 3.4)],
      ],
      'stone',
      shade('#7a746a', rng.range(.7, 1.1)),
      6,
    );
  }
  m.turned(
    x,
    z,
    [
      [4.4, 1],
      [4.2, 2.4],
      [3.6, 2.4],
      [3.3, 10],
    ],
    'plaster',
    '#f2ece0',
    20,
  );
  m.turned(
    x,
    z,
    [
      [3.3, 10],
      [3, 17],
    ],
    'plaster',
    '#a83a2a',
    20,
  );
  m.turned(
    x,
    z,
    [
      [3, 17],
      [2.6, 25],
    ],
    'plaster',
    '#f2ece0',
    20,
  );
  m.turned(
    x,
    z,
    [
      [2.6, 25],
      [3.5, 25.4],
      [3.5, 25.8],
      [1.9, 25.8],
      [1.9, 26.6],
    ],
    'stone',
    '#d8d0c0',
    20,
  );
  m.turned(
    x,
    z,
    [
      [2.2, 29],
      [2.3, 29.2],
      [1.2, 30.6],
      [.2, 31.2],
      [.12, 32.4],
      [0, 32.5],
    ],
    'iron',
    '#6a2a20',
    16,
  );
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * 6.283;
    m.bar(
      [x + Math.cos(a) * 1.9, 26.6, z + Math.sin(a) * 1.9],
      [x + Math.cos(a) * 2.1, 29, z + Math.sin(a) * 2.1],
      .09,
      'iron',
      '#2a2a2c',
    );
    m.bar(
      [x + Math.cos(a) * 3.4, 25.8, z + Math.sin(a) * 3.4],
      [x + Math.cos(a) * 3.4, 26.8, z + Math.sin(a) * 3.4],
      .06,
      'iron',
      '#2a2a2c',
    );
  }
}

/** The land behind and beside the town: meadows, then hills. */
export function heightAt(x, z) {
  if (z < -2) return landAt(x, z); // the hills you can walk (core/land.js)
  const n = (a, b, s) => Math.sin(a * s + 1.3) * Math.cos(b * s * 1.17 + .7) + .5 * Math.sin(a * s * 2.3 + b * s * 1.9),
    out = Math.max(0, -z - 2, -x - 4, x - WIDTH - 4),
    coast = Math.max(0, z - (SHORE - 26) + n(x, z, .05) * 6);
  const hill = Math.min(1, out / 190) ** 1.25 * (54 + 20 * n(x, z, .017)) + Math.min(1, out / 30) * n(x, z, .06) * 1.1;
  return hill * Math.max(0, 1 - coast / 70) - coast * .13 - .02;
}
/** How thick the woods are here; above nought there are trees. */
export { woodAt };
export const FIELD = [58, 44]; // fields lie a little askew, with hedges between them
/** Pasture, hay and ploughland in patches, rougher towards the tops, and dark under the trees. */
export function field(x, z, y) {
  const farm = Math.min(
      ...[...PADDOCKS, ...RURAL].map(([a, b, c, d]) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d))),
    ),
    soft = (v) => {
      const t = Math.max(0, Math.min(1, v));
      return t * t * (3 - 2 * t);
    };
  const shady =
    soft(
      ([
        [0, 0],
        [7, 0],
        [-7, 0],
        [0, 7],
        [0, -7],
      ].reduce((n, [a, b]) => n + woodAt(x + a, z + b), 0) /
        5 +
        .12) /
        .45,
    ) * soft((farm - 3) / 14); /* the woods' floor fades into the grass, and farmland is never dark */
  const u = Math.floor((x * .94 + z * .34) / 58),
    v = Math.floor((z * .94 - x * .34) / 44),
    n = Math.abs(Math.sin(u * 127.1 + v * 311.7) * 43758.5) % 1,
    w = .84 + .1 * Math.sin(x * .13) * Math.cos(z * .11) + .07 * Math.sin(x * .37 + z * .29);
  const open =
    y > 34
      ? shade('#8f9270', w)
      : shade(['#c4cf9c', '#b2c48a', '#d8cc96', '#a8bc84', '#b09a78', '#c9d6a4'][Math.floor(n * 6)], w * .86);
  return shady ? blend(open, shade('#5f6a42', .8 + .2 * Math.sin(x * .31 + z * .17)), shady) : open;
}
export function land(m) {
  const S = 12,
    x0 = -300,
    x1 = WIDTH + 300,
    z0 = -330,
    z1 = SHORE + 60,
    at = (x, z) => [x, heightAt(x, z), z],
    inTown = (x, z) => x >= -2 && x + S <= WIDTH + 4 && z >= -2 && z <= SHORE;
  const low = (x, z) => {
    const p = at(x, z),
      r = onRoad(x, z);
    if (r && Math.abs(r.d) < ROAD_W / 2 + .4) p[1] -= .1;
    return p;
  }; // under Ridge Road the grass stays below its surface
  const fine = (x, z) => x >= WILD.x0 - 12 && x < WILD.x1 + 12 && z >= WILD.z0 - 12 && z < 0; // where you can walk, the ground is laid in 3 m squares so the road and ravine are cut true
  // Each corner of that ground once: where it is, which way it faces, and the colours of the fields round it run together.
  const once = (f) => {
      const seen = new Map();
      return (a, b) => {
        const k = (a + 8192) * 16384 + b + 8192;
        let v = seen.get(k);
        if (v === undefined) seen.set(k, (v = f(a, b)));
        return v;
      };
    },
    spot = once(low),
    tone = once((a, b) => field(a, b, spot(a, b)[1]));
  const hill = once((a, b) => {
    const dx = (spot(a + 3, b)[1] - spot(a - 3, b)[1]) / 6,
      dz = (spot(a, b + 3)[1] - spot(a, b - 3)[1]) / 6,
      l = Math.hypot(dx, 1, dz),
      c = [0, 0, 0];
    let n = 0;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const w = (3 - Math.abs(i)) * (3 - Math.abs(j)),
          t = tone(a + i * 3, b + j * 3);
        n += w;
        for (let k = 0; k < 3; k++) c[k] += t[k] * w;
      }
    return [spot(a, b), [-dx / l, 1 / l, -dz / l], c.map((v) => v / n)];
  });
  const SAND = rgb('#d9c8a0'),
    AS = [.443, .343, .167],
    ROCK = [.2, .185, .155],
    ease = (v) => {
      const t = Math.max(0, Math.min(1, v));
      return t * t * (3 - 2 * t);
    };
  const slope = once((a, b) => {
    const y = heightAt(a, b),
      dx = (heightAt(a + 3, b) - heightAt(a - 3, b)) / 6,
      dz = (heightAt(a, b + 3) - heightAt(a, b - 3)) / 6,
      l = Math.hypot(dx, 1, dz),
      c = [0, 0, 0];
    for (const [i, j] of [
      [0, 0],
      [5, 0],
      [-5, 0],
      [0, 5],
      [0, -5],
      [4, 4],
      [-4, -4],
      [4, -4],
      [-4, 4],
    ])
      field(a + i, b + j, y).forEach((v, k) => {
        c[k] += v / 9;
      });
    const n = Math.sin(a * .21 + b * .13) * Math.cos(b * .17 - a * .07),
      rock = ease((Math.hypot(dx, dz) - .62 + n * .12) / .4),
      sand = b > SHORE - 70 ? ease((1.6 + n * .5 - y) / 1.5) : 0;
    const g = c.map((v, k) => v + (ROCK[k] * (1 + n * .2) - v) * rock);
    return [[a, y, b], [-dx / l, 1 / l, -dz / l], g, sand, g.map((v, k) => v * AS[k] + (SAND[k] - v * AS[k]) * sand)];
  }); /* AS: the grass picture's average colour over the sand picture's, so where the two meet they are one colour */
  for (let z = z0; z < z1; z += S)
    for (let x = x0; x < x1; x += S) {
      if (inTown(x, z) && inTown(x, z + S - 1)) continue;
      if (fine(x, z)) {
        for (let b = z; b < z + S; b += 3)
          for (let a = x; a < x + S; a += 3) {
            if (b >= -2 && inTown(a, b)) continue;
            const q = [
              [a, b + 3],
              [a + 3, b + 3],
              [a + 3, b],
              [a, b],
            ].map(([u, v]) => hill(u, v));
            m.ground(
              q.map((o) => o[0]),
              q.map((o) => o[1]),
              q.map((o) => o[2]),
              'grass',
            );
          }
        continue;
      }
      const a = at(x, z + S),
        b = at(x + S, z + S),
        c = at(x + S, z),
        d = at(x, z),
        y = (a[1] + c[1]) / 2;
      if (Math.max(a[1], b[1], c[1], d[1]) < -3) continue;
      /* the hills beside the town, seen from every street: 6 m squares, and like the walkable ones each corner has its own slope and colour, so no edge shows */
      const T = 6;
      for (let p = z; p < z + S; p += T)
        for (let o = x; o < x + S; o += T) {
          if (p >= -2 && inTown(o, p) && inTown(o, p + T - 1)) continue;
          const q = [
              [o, p + T],
              [o + T, p + T],
              [o + T, p],
              [o, p],
            ].map(([u, v]) => slope(u, v)),
            sandy = q.some((v) => v[3] > 0);
          m.ground(
            q.map((v) => v[0]),
            q.map((v) => v[1]),
            q.map((v) => v[sandy ? 4 : 2]),
            sandy ? 'concrete' : 'grass',
          );
        }
    }
  for (const [a, b, c, d] of [
    [-2, -2, -1.4, SHORE],
    [WIDTH + 1.4, -2, WIDTH + 2, SHORE],
  ]) {
    m.box(a, -.2, b, c, 1.05, d, 'stone', '#a8a090');
    m.box(a - .08, 1.05, b - .08, c + .08, 1.17, d + .08, 'stone', '#c4bcaa', '');
  } // the wall round the town
}

/** Years of use: oil where cars stand, darker patches, grit in the gutters, weeds at the foot of the walls, and what people and trees let fall. */
function wear(m, i, j) {
  const rng = new Rng(i * 313 + j * 59 + 4),
    x = i * PITCH,
    z = j * PITCH,
    row = districtOf(Math.min(i, NX - 1), j),
    across = (j === NZ || j === 3 || j === 4) && i < OLD_NX ? 'cobble' : 'asphalt',
    down = row === 'market' || row === 'docks' ? 'cobble' : 'asphalt';
  const spot = (a, b, r, mat, light, dark, y = .006, n = 9) => {
    if (a > NX * PITCH + ROAD || b > NZ * PITCH + ROAD) return;
    /* no road out there: they lay on the sea */ const at = (k) => {
        const q = (k / n) * 6.283,
          s = r * (.72 + .28 * Math.sin(q * 3 + a * 5) * Math.cos(q * 2 + b * 3));
        return [a + Math.sin(q) * s, y, b + Math.cos(q) * s * .8];
      },
      mid = [a, y, b];
    for (let k = 0; k < n; k++) m.quad(at(k), at(k + 1), mid, mid, mat, light, dark);
  };
  const scrap = (a, b, s, y, mat, t) => {
    const q = rng.range(0, 3.1),
      c = Math.cos(q) * s,
      d = Math.sin(q) * s;
    m.quad([a - c, y, b + d], [a + d, y, b + c], [a + c, y, b - d], [a - d, y, b - c], mat, t);
  };
  const tone = { asphalt: ['#cfcbc4', '#6f6c68'], cobble: ['#b5aca0', '#70685f'] };
  for (const c of PARKED)
    if (c.x >= x && c.x < x + PITCH && c.z >= z && c.z < z + PITCH) {
      const f = c.a === Math.PI || !c.a ? [0, Math.cos(c.a) * 1.2, 1] : [Math.sin(c.a) * 1.2, 0, 0],
        side = f[2] ? (c.x - x < 6 ? 1 : -1) * .55 : 0,
        deep = f[2] ? 0 : (c.z - z < 6 ? 1 : -1) * .55,
        mat = f[2] ? down : across;
      spot(c.x + f[0] + side, c.z + f[1] + deep, rng.range(.4, .75), mat, ...tone[mat]);
    }
  for (let k = 0; k < 5; k++) {
    spot(
      x + ROAD + rng.range(2, 30),
      z + rng.pick([4.5, 7.5]) + rng.range(-.5, .5),
      rng.range(.3, .9),
      across,
      ...tone[across],
    );
    spot(x + rng.pick([4.5, 7.5]) + rng.range(-.5, .5), z + ROAD + rng.range(2, 30), rng.range(.3, .9), down, ...tone[down]);
  }
  if (across === 'asphalt')
    for (let k = 0; k < 2; k++)
      if (rng.chance(.6)) {
        const a = x + ROAD + rng.range(3, 25),
          b = z + rng.pick([3.4, 6.5]),
          w = rng.range(1.2, 3.4),
          d = rng.range(.9, 1.7);
        flat(m, a, b, a + w, b + d, .007, 'asphalt', shade('#8d8a86', rng.range(.85, 1.15)));
      } // where the road was opened and closed again
  if (i >= NX || j >= NZ) return;
  const r = blockRect(i, j),
    open = OPEN[`${i},${j}`],
    wild = {
      hill: .35,
      terraces: .7,
      market: .5,
      works: 1,
      docks: .9,
      heights: .4,
      avenue: .3,
      strip: .6,
      yards: 1,
      beach: .3,
    }[row];
  for (let k = 0; k < 14 * wild; k++) {
    const s = rng.chance(.5),
      t = rng.range(0, BLOCK + 4) - 2,
      e = rng.pick([r.x0 - A + .16, r.x1 + A - .16]),
      d = rng.pick([r.z0 - A + .16, r.z1 + A - .16]);
    for (let q = 0; q < 3; q++)
      m.sprig(s ? [e, .17, r.z0 + t + q * .09] : [r.x0 + t + q * .09, .17, d], rng.range(.05, .1));
  } // grass in the kerb
  if (!open)
    for (const h of BUILDINGS) {
      const [a, b] = cellOf((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2);
      if (a !== i || b !== j) continue;
      for (let k = 0; k < 9 * wild; k++) {
        const t = rng.next(),
          q = rng.pick([0, 1, 2, 3]),
          p =
            q < 2
              ? [h.x0 + (h.x1 - h.x0) * t, q ? h.z1 + .09 : h.z0 - .09]
              : [q === 2 ? h.x0 - .09 : h.x1 + .09, h.z0 + (h.z1 - h.z0) * t];
        for (let n = 0; n < 4; n++)
          m.sprig(
            [p[0] + rng.range(-.14, .14), .18 + rng.range(0, .1), p[1] + rng.range(-.05, .05)],
            rng.range(.07, .15),
          );
      }
    }
  for (let k = 0; k < ({ hill: 4, terraces: 8, market: 16, works: 12, docks: 14 }[row] ?? 6); k++) {
    const a = rng.chance(.5) ? r.x0 + rng.range(-2, 34) : rng.pick([r.x0 - 1.9, r.x1 + 1.9]) + rng.range(-.4, .4),
      b = a > r.x0 + 1 && a < r.x1 - 1 ? rng.pick([r.z0 - 1.9, r.z1 + 1.9]) + rng.range(-.4, .4) : r.z0 + rng.range(-2, 34);
    scrap(
      a,
      b,
      rng.range(.06, .16),
      .152,
      'paint',
      shade(rng.pick(['#d8d2c0', '#c9c2ae', '#b09a72', '#a8a49a']), rng.range(.7, 1)),
    );
  } // paper and packing
  for (const [a, b, s] of STREET_TREES)
    if (a > r.x0 && a < r.x1 && b > r.z0 - 3 && b < r.z1 + 3)
      for (let k = 0; k < 34; k++) {
        const q = rng.range(0, 6.28),
          d = Math.sqrt(rng.next()) * 2.5 * s,
          c = b + Math.cos(q) * d,
          kerb = c > r.z0 - A && c < r.z1 + A;
        scrap(
          a + Math.sin(q) * d,
          c,
          rng.range(.03, .06),
          kerb ? .15 : .01,
          'grass',
          shade(rng.pick(['#b58a3c', '#9a6a2c', '#8c9a4a', '#a8542a']), rng.range(.8, 1.3)),
        );
      } // leaves under the trees
}

/** One block with the roads to its north and west. Called for a ring beyond the last block too, which holds only roads. */
export function cell(m, g, i, j, far) {
  const rng = new Rng(i * 101 + j * 7);
  roads(m, i, j, far, rng);
  if (j === NZ) (i < OLD_NX ? quay : eastShore)(m, i, far);
  if (i < NX && j < NZ) {
    block(m, i, j, far);
    const id = OPEN[`${i},${j}`];
    if (id) square(m, id, i, j, far);
    if (i >= OLD_NX) eastGround(m, g, i, j, far);
    BUILDINGS.forEach((h, k) => {
      const [a, b] = cellOf((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2);
      if (a === i && b === j) {
        house(k, m, g, far);
        if (h.kind === 'detached') yard(m, h, far);
      }
    });
    landmark(m, g, i, j, far);
    for (const q of STOPS) {
      const [a, b] = cellOf(q.shelter.x, q.shelter.z);
      if (a === i && b === j) halt(m, q, far);
    }
    dress(m, i, j, far);
    if (!far) kerbside(m, i, j, KEEP);
    if (!far)
      furnish(m, (r) => {
        const [a, b] = cellOf((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
        return a === i && b === j;
      });
  } else {
    const x = i * PITCH,
      z = j * PITCH;
    if (i === NX) flat(m, x + B, z - (j ? 0 : 4), WIDTH + 4, z + PITCH, 0, 'concrete', '#b8b0a2');
  }
  if (j === 0) flat(m, i * PITCH + (i ? A : -4), -4, i * PITCH + PITCH + A, A, 0, 'concrete', '#b8b0a2');
  if (i === 0) flat(m, -4, j * PITCH + (j ? A : A), A, j * PITCH + PITCH + A, 0, 'concrete', '#b8b0a2');
  for (const [x, z] of LAMPS) {
    const a = Math.min(NX, Math.floor(x / PITCH)),
      b = Math.min(NZ, Math.floor(z / PITCH));
    if (a === i && b === j) m.hold('lamp', x, z, 0, () => lamp(m, x, z, z > DEPTH ? 0 : .14, far), true);
  }
  junction(m, i, j, far);
  if (!far) wear(m, i, j);
  const works = j === 2 || j === 4 || j === 5;
  if (works && !far && i < NX) {
    const z = j * PITCH + B + .35,
      x = i * PITCH + 24;
    m.hold('pole', x, z, 0, () => pole(m, x, z), true);
    for (const u of [-.85, .45]) wire(m, [x + u, 8.3, z], [x + u + (i < NX - 1 ? PITCH : 16), 8.3, z], 1.1);
  }
}

/** The landmark towers: the Council House clock and the chapel spire. Part of their blocks, full detail only. */
export function landmarks(m, g) {
  for (const [id, w, h, mat, c] of [
    ['council', 3.4, 25, 'stone', '#efe6d2'],
    ['chapel', 2.4, 21, 'stone', '#b8b0a2'],
  ]) {
    const d = DOORS[id],
      x = d.x,
      z = d.z - 9;
    m.box(x - w, 10, z - w, x + w, h, z + w, mat, c);
    for (const y of [h - 7.4, h - .4])
      m.box(x - w - .3, y, z - w - .3, x + w + .3, y + .5, z + w + .3, 'stone', shade(c, 1.05), '');
    for (const a of [-w, w - .5])
      for (const b of [-w, w - .5])
        m.box(x + a - .06, 10, z + b - .06, x + a + .56, h - .4, z + b + .56, 'stone', shade(c, .95));
    const n = id === 'council' ? 12 : 8,
      r = w * 1.05;
    if (id === 'council') {
      m.turned(
        x,
        z,
        [
          [r, h + .1],
          [r, h + 2.4],
          [r * 1.1, h + 2.5],
          [r * 1.02, h + 3.4],
          [r * .8, h + 5],
          [r * .42, h + 6.2],
          [.5, h + 6.5],
          [.5, h + 8],
          [.6, h + 8.1],
          [0, h + 9.4],
        ],
        'metal',
        '#7fae9c',
        16,
      );
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283;
        m.turned(
          x + Math.cos(a) * r * 1.06,
          z + Math.sin(a) * r * 1.06,
          [
            [.18, h + .1],
            [.15, h + 2.4],
          ],
          'stone',
          c,
          6,
        );
      }
    } else {
      const t = [x, h + 12, z],
        q = [
          [x - w - .2, h, z + w + .2],
          [x + w + .2, h, z + w + .2],
          [x + w + .2, h, z - w - .2],
          [x - w - .2, h, z - w - .2],
        ];
      for (let k = 0; k < 4; k++) m.tri(q[k], q[(k + 1) % 4], t, 'slate', '#8f97a0');
      m.bar([x, h + 11.6, z], [x, h + 14, z], .12, 'iron', '#c9a050');
      m.bar([x - .6, h + 13.2, z], [x + .6, h + 13.2, z], .12, 'iron', '#c9a050');
    }
    for (const [ux, uz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      // clock faces, or louvred bell openings
      const P = (u, y, o) => [x + uz * u + ux * (w + o), y, z - ux * u + uz * (w + o)],
        cy = h - 4;
      if (id === 'council') {
        const R = 1.75;
        for (let k = 0; k < 20; k++) {
          const a = (k / 20) * 6.283,
            b = ((k + 1) / 20) * 6.283;
          m.tri(
            P(Math.sin(a) * R, cy + Math.cos(a) * R, .1),
            P(Math.sin(b) * R, cy + Math.cos(b) * R, .1),
            P(0, cy, .1),
            'paint',
            '#efe8d4',
          );
          m.bar(
            P(Math.sin(a) * R, cy + Math.cos(a) * R, .1),
            P(Math.sin(b) * R, cy + Math.cos(b) * R, .1),
            .16,
            'iron',
            '#2a2620',
          );
        }
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * 6.283;
          m.bar(
            P(Math.sin(a) * 1.35, cy + Math.cos(a) * 1.35, .14),
            P(Math.sin(a) * 1.6, cy + Math.cos(a) * 1.6, .14),
            .08,
            'iron',
            '#17140f',
          );
        }
        m.bar(P(0, cy, .16), P(.75, cy + .5, .16), .12, 'iron', '#17140f');
        m.bar(P(0, cy, .18), P(-.3, cy + 1.3, .18), .08, 'iron', '#17140f');
      } else {
        for (let k = 0; k < 9; k++)
          m.bar(P(-.85, cy - 1.6 + k * .4, .05), P(.85, cy - 1.6 + k * .4, .05), .22, 'planks', '#4a4a4c');
        m.bar(P(-.95, cy - 1.9, .08), P(-.95, cy + 1.9, .08), .2, 'stone', c);
        m.bar(P(.95, cy - 1.9, .08), P(.95, cy + 1.9, .08), .2, 'stone', c);
      }
    }
  }
}
