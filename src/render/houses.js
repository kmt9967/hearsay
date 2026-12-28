// The architecture of Saltmarrow. Each building gets a style from its district and its number: walls with real openings, sunk
// windows with frames and sills, doors, shop fronts, cornices and roofs. `far` builds the same house from a tenth of the faces.
import { shopHours, spill } from './spill.js';
import { LABEL } from './lettering.js';
import { BUILDINGS, NX, NZ, PITCH, PLACES, ROAD, blockRect, VENUES } from '../core/city.js';
import { HALL, HALLS } from '../core/halls.js';
import { garageAt } from './uptown.js';
import { extras } from './eastside.js';
import { carPark } from './carpark.js';
import { FRONT } from './rooms.js';
import { bayAt, crossAt, crownAt, gableAt, roofKind, shapeOf, turretAt } from './shapes.js';
import { boarded, holes } from './sites.js';
import { Rng } from '../core/rng.js';
import { blend, shade } from './mesh.js';

export const SIGN = {
  council: '#a88a4a',
  cafe: '#8f3626',
  bar: '#1f5a50',
  market: '#8a6a2a',
  press: '#35302c',
  tailor: '#7a2a5c',
  garage: '#24506f',
  warden: '#1c3c66',
  clinic: '#5f7f80',
  customs: '#1c3c66',
  works: '#6a5722',
  chapel: '#4a4560',
  home: '#3f5a30',
  manor: '#54283f',
};
const STYLES = {
  hill: [
    {
      wall: 'stone',
      tints: ['#f2e9d6', '#e3dccb'],
      trim: '#efe8d8',
      base: 'stone',
      roof: ['slate'],
      win: 'tall',
      quoin: true,
      cornice: 2,
    },
    {
      wall: 'plaster',
      tints: ['#ece3cc', '#dfe3dc', '#ead9c4'],
      trim: '#f4efe2',
      base: 'stone',
      roof: ['slate'],
      win: 'tall',
      quoin: true,
      cornice: 2,
      balcony: .5,
    },
  ],
  terraces: [
    {
      wall: 'brick',
      tints: ['#f4e2d4', '#d9c4b4', '#fff0dc', '#c9b2a6'],
      trim: '#e4dac6',
      base: 'brick',
      roof: ['slate', 'tile'],
      win: 'sash',
      cornice: 1,
    },
    {
      wall: 'brickOld',
      tints: ['#ffffff', '#ead8c8'],
      trim: '#d8ccb4',
      base: 'brickOld',
      roof: ['slate'],
      win: 'sash',
      cornice: 1,
    },
    {
      wall: 'plaster',
      tints: ['#cdbfa6', '#b9c4bd', '#d8b99a'],
      trim: '#ece4d2',
      base: 'brick',
      roof: ['tile', 'slate'],
      win: 'sash',
      cornice: 1,
    },
  ],
  market: [
    {
      wall: 'plaster',
      tints: ['#dcb67c', '#c98a6c', '#a9bdb2', '#e2d2aa', '#c9a9a0'],
      trim: '#f0e6d0',
      base: 'plaster',
      roof: ['tile'],
      win: 'shutter',
      cornice: 1,
      shop: .85,
      balcony: .35,
    },
    {
      wall: 'brick',
      tints: ['#fff0e0', '#dcc8b8', '#f2d8b8'],
      trim: '#e9dfc8',
      base: 'brick',
      roof: ['slate', 'tile'],
      win: 'arched',
      cornice: 2,
      shop: .8,
    },
  ],
  works: [
    {
      wall: 'brickOld',
      tints: ['#d9cfc6', '#c9b8ac'],
      trim: '#a89c8c',
      base: 'brickOld',
      roof: ['metal', 'flat'],
      win: 'works',
      cornice: 0,
    },
    {
      wall: 'brick',
      tints: ['#c9aa9a', '#b79c8c'],
      trim: '#9c9284',
      base: 'concrete',
      roof: ['flat', 'slate'],
      win: 'arched',
      cornice: 1,
    },
  ],
  docks: [
    {
      wall: 'brickOld',
      tints: ['#c9bcb0', '#e0cfc0'],
      trim: '#93887a',
      base: 'stone',
      roof: ['slate', 'metal'],
      win: 'arched',
      cornice: 0,
    },
    {
      wall: 'planks',
      tints: ['#8fa3a8', '#a8604a', '#b8b4a6', '#7d8b78'],
      trim: '#e2dccb',
      base: 'stone',
      roof: ['slate', 'metal'],
      win: 'sash',
      cornice: 0,
    },
  ],
};
/** The detached frame houses uptown, and the town's public buildings. */
const VICTORIAN = {
  wall: 'planks',
  tints: ['#e9d9ae', '#b9d0c6', '#dcb3a6', '#c9c2dd', '#f1ead8', '#a9c2d8', '#e4c98c', '#cfd7b2'],
  trim: '#f7f3ea',
  base: 'stone',
  roof: ['slate'],
  win: 'sash',
  cornice: 1,
  ridge: 'z',
};
const CIVIC = {
  wall: 'stone',
  tints: ['#f0e8d6'],
  trim: '#f6f0e2',
  base: 'stone',
  roof: ['slate'],
  win: 'tall',
  quoin: true,
  cornice: 2,
};
const FIRE = { wall: 'brick', tints: ['#f0d8c8'], trim: '#efe6d2', base: 'stone', roof: ['flat'], win: 'arched', cornice: 2 };
/** East of the old town: a newer American town, with apartment blocks, townhouses, offices, a hotel, motels and sheds.
 *  `escape` hangs fire escapes on the side walls, `ac` air conditioners under some windows, `sign` letters a name over the
 *  front (lettering.js), `gallery` runs a walkway along a motel's upper floor, `rollers` gives sheds roller doors. */
export const EASTSTYLE = {
  apartment: {
    wall: 'brick',
    tints: ['#f0d0bc', '#dcbcaa', '#f6e2d0', '#cfae9e', '#e8c0a0'],
    trim: '#e9e0cc',
    base: 'stone',
    roof: ['flat'],
    win: 'sash',
    cornice: 1,
    escape: true,
    ac: .3,
    tank: .7,
  },
  condo: {
    wall: 'plaster',
    tints: ['#f4e8d2', '#d6e8e4', '#f2d6c6', '#e0e6f2', '#f6eed8', '#e6f0d8'],
    trim: '#fbfaf6',
    base: 'concrete',
    roof: ['flat'],
    win: 'band',
    cornice: 0,
    balcony: 1,
    glass: true,
    ac: .15,
  },
  townhouse: {
    wall: 'brick',
    tints: ['#f4dccc', '#e8c8b0', '#ffffff', '#d8b8a8', '#f0e0c8', '#c8a898'],
    trim: '#f2ece0',
    base: 'stone',
    roof: ['flat'],
    win: 'tall',
    cornice: 2,
    stoop: true,
  },
  office: {
    wall: 'concrete',
    tints: ['#e2e5e8', '#d0d6da', '#e8e4dc', '#c2ccd4', '#d8d2c6'],
    trim: '#eef0f0',
    base: 'stone',
    roof: ['flat'],
    win: 'band',
    cornice: 0,
    ac: 0,
    roofkit: true,
  },
  bank: {
    wall: 'stone',
    tints: ['#efe6d4'],
    trim: '#f6f0e2',
    base: 'stone',
    roof: ['flat'],
    win: 'tall',
    quoin: true,
    cornice: 2,
    sign: 6,
    columns: true,
  },
  hotel: {
    wall: 'brick',
    tints: ['#ecd4c0'],
    trim: '#f4ecdc',
    base: 'stone',
    roof: ['flat'],
    win: 'tall',
    quoin: true,
    cornice: 2,
    sign: 4,
    canopy: true,
    roofkit: true,
  },
  beachhotel: {
    wall: 'plaster',
    tints: ['#f6eedc', '#e6f2ee'],
    trim: '#ffffff',
    base: 'concrete',
    roof: ['flat'],
    win: 'band',
    cornice: 1,
    balcony: 1,
    glass: true,
    sign: 11,
    canopy: true,
  },
  diner: {
    wall: 'paint',
    tints: ['#dfe7ea'],
    trim: '#b8c4c8',
    base: 'concrete',
    roof: ['flat'],
    win: 'band',
    cornice: 1,
    shop: 1,
    sign: 8,
  },
  supermarket: {
    wall: 'concrete',
    tints: ['#ece6da'],
    trim: '#2f6a4a',
    base: 'concrete',
    roof: ['flat'],
    win: 'band',
    cornice: 1,
    shop: 1,
    sign: 7,
    roofkit: true,
  },
  motel: {
    wall: 'plaster',
    tints: ['#f2dcc0', '#cfe6e0'],
    trim: '#f8f4ea',
    base: 'concrete',
    roof: ['flat'],
    win: 'sash',
    cornice: 1,
    gallery: true,
    sign: 5,
    ac: .8,
  },
  strip: {
    wall: 'plaster',
    tints: ['#efe2c8', '#e6d4c0', '#dfe2d8'],
    trim: '#f4efe2',
    base: 'concrete',
    roof: ['flat'],
    win: 'band',
    cornice: 1,
    shop: 1,
  },
  workshop: {
    wall: 'concrete',
    tints: ['#d8d4cc'],
    trim: '#a8a49c',
    base: 'concrete',
    roof: ['metal'],
    win: 'works',
    cornice: 0,
    rollers: 3,
    sign: 12,
  },
  warehouse: {
    wall: 'brickOld',
    tints: ['#d9cfc6', '#c9b8ac', '#d4c4b0'],
    trim: '#a89c8c',
    base: 'concrete',
    roof: ['metal'],
    win: 'works',
    cornice: 0,
    rollers: 4,
  },
  factory: {
    wall: 'brickOld',
    tints: ['#c9aa9a', '#b89c8c'],
    trim: '#9c9284',
    base: 'concrete',
    roof: ['metal'],
    win: 'works',
    cornice: 1,
    rollers: 2,
    chimney: true,
    sign: 13,
  },
  seafood: {
    wall: 'planks',
    tints: ['#8fb0bc', '#e8e2d0'],
    trim: '#f4f0e6',
    base: 'stone',
    roof: ['metal'],
    win: 'sash',
    cornice: 0,
    shop: 1,
    sign: 10,
  },
};
const WIN = {
  tall: [1.15, 2.05, 2.75],
  sash: [1.05, 1.65, 2.6],
  shutter: [1, 1.7, 2.9],
  arched: [1.15, 1.8, 2.7],
  works: [2.2, 1.9, 3.1],
  band: [2.35, 2.05, 2.75],
};
const DOORS = ['#26423a', '#5a2220', '#22334a', '#3a2c22', '#5f5a4a', '#1f1f24'],
  FRAMES = ['#f1ece0', '#ebe4d4', '#e8e2d2'],
  CLOTH = ['#8f3a2c', '#2f5d55', '#c9a24a', '#39506e', '#7a6a3a'];

/** One wall seen straight on: u runs left to right, y up, and `o` towards the street. */
export class Side {
  constructor(m, g, x0, z0, ux, uz, w) {
    Object.assign(this, { m, g, x0, z0, ux, uz, w, nx: -uz, nz: ux });
  }
  at(u, y, o = 0) {
    return [this.x0 + this.ux * u + this.nx * o, y, this.z0 + this.uz * u + this.nz * o];
  }
  flat(u0, y0, u1, y1, mat, tint, o = 0, tint2) {
    if (u1 - u0 > .005 && y1 - y0 > .005)
      this.m.quad(this.at(u0, y0, o), this.at(u1, y0, o), this.at(u1, y1, o), this.at(u0, y1, o), mat, tint, tint2);
  }
  /** A block standing on the wall from depth a out to depth b. */
  block(u0, y0, u1, y1, a, b, mat, tint, ends = true) {
    const P = (u, y, o) => this.at(u, y, o),
      m = this.m;
    m.quad(P(u0, y0, b), P(u1, y0, b), P(u1, y1, b), P(u0, y1, b), mat, tint);
    m.quad(P(u0, y1, b), P(u1, y1, b), P(u1, y1, a), P(u0, y1, a), mat, tint);
    m.quad(P(u0, y0, a), P(u1, y0, a), P(u1, y0, b), P(u0, y0, b), mat, tint);
    if (ends) {
      m.quad(P(u1, y0, b), P(u1, y0, a), P(u1, y1, a), P(u1, y1, b), mat, tint);
      m.quad(P(u0, y0, a), P(u0, y0, b), P(u0, y1, b), P(u0, y1, a), mat, tint);
    }
  }
  /** Letters on the wall, `o` in front of it. */
  label(u0, y0, u1, y1, o, place) {
    this.m.label(this.at(u0, y0, o), this.at(u1, y0, o), this.at(u1, y1, o), this.at(u0, y1, o), place);
  }
  /** The four inner faces of an opening cut `d` deep. */
  reveal(u0, y0, u1, y1, d, mat, tint) {
    const P = (u, y, o) => this.at(u, y, o),
      m = this.m;
    m.quad(P(u0, y0, 0), P(u0, y0, -d), P(u0, y1, -d), P(u0, y1, 0), mat, shade(tint, .8));
    m.quad(P(u1, y0, -d), P(u1, y0, 0), P(u1, y1, 0), P(u1, y1, -d), mat, shade(tint, .8));
    m.quad(P(u0, y1, 0), P(u0, y1, -d), P(u1, y1, -d), P(u1, y1, 0), mat, shade(tint, .55));
    /* the underside: it faced up, and you saw the sky through the wall above every window */ m.quad(
      P(u0, y0, 0),
      P(u1, y0, 0),
      P(u1, y0, -d),
      P(u0, y0, -d),
      mat,
      shade(tint, .9),
    );
  }
  pane(u0, y0, u1, y1, o, kind, seed, hours) {
    this.g.quad(
      this.at(u0, y0, o),
      this.at(u1, y0, o),
      this.at(u1, y1, o),
      this.at(u0, y1, o),
      this.nx,
      this.nz,
      kind,
      seed,
      hours,
    );
  }
}

function windowAt(f, u, y, w, h, s, rng, far, street) {
  const a = u - w / 2,
    b = u + w / 2,
    t = y + h,
    d = .2,
    seed = rng.next(),
    paint = s.paint;
  if (s.derelict) {
    if (!far) f.reveal(a, y, b, t, d, s.wall, s.tint);
    boarded(f, a, y, b, t, rng, far);
    return;
  }
  if (far) {
    f.flat(a - .1, y - .1, b + .1, t + .14, 'paint', s.trim, .03);
    f.pane(a, y, b, t, .05, 0, seed);
    f.flat(u - .03, y, u + .03, t, 'paint', paint, .07);
    return;
  }
  f.reveal(a, y, b, t, d, s.wall, s.tint);
  f.pane(a, y, b, t, -d, 0, seed);
  const bar = (u0, y0, u1, y1, o = -d + .05) => f.flat(u0, y0, u1, y1, 'paint', paint, o),
    e = .07;
  bar(a, y, a + e, t);
  bar(b - e, y, b, t);
  bar(a + e, t - e, b - e, t);
  bar(a + e, y, b - e, y + e * 1.3);
  if (s.win === 'works') {
    for (let k = 1; k < 5; k++) bar(a + (w * k) / 5 - .018, y, a + (w * k) / 5 + .018, t, -d + .04);
    for (let k = 1; k < 4; k++) bar(a, y + (h * k) / 4 - .018, b, y + (h * k) / 4 + .018, -d + .045);
  } else {
    const mid = s.win === 'tall' || s.win === 'shutter' ? y + h * .72 : y + h * .5;
    f.block(a + e, mid - .035, b - e, mid + .035, -d + .02, -d + .09, 'paint', paint, false);
    bar(u - .02, y + e, u + .02, s.win === 'arched' ? t : mid, -d + .04);
  }
  f.block(a - .12, y - .13, b + .12, y, 0, .13, s.trimMat, s.trim); // the sill
  if (s.win === 'arched')
    for (let k = 0; k < 5; k++) {
      const p = a - .06 + ((w + .12) * k) / 5,
        q = a - .06 + ((w + .12) * (k + 1)) / 5,
        lift = [0, .1, .16, .1, 0][k];
      f.block(p, t, q, t + .2 + lift, 0, k === 2 ? .09 : .055, s.trimMat, k === 2 ? s.trim : shade(s.trim, .92), k % 2 === 0);
    }
  else f.block(a - .1, t, b + .1, t + .2, 0, .06, s.trimMat, s.trim);
  if (s.win === 'tall' && street) f.block(a - .2, t + .28, b + .2, t + .38, 0, .2, s.trimMat, s.trim);
  if (s.win === 'shutter')
    for (const [p, q] of [
      [a - .56, a - .06],
      [b + .06, b + .56],
    ]) {
      f.block(p, y - .02, q, t + .02, 0, .05, 'planks', s.shutter);
      for (const r of [.08, .5, .92])
        f.flat(p + .03, y + h * r - .035, q - .03, y + h * r + .035, 'planks', shade(s.shutter, .78), .056);
    }
  if (street && rng.chance(s.boxes)) {
    // a box of flowers
    f.block(a + .02, y + .01, b - .02, y + .2, .02, .24, 'planks', '#6a4a34');
    const bloom = 1 + Math.floor(rng.next() * 4);
    for (let k = 0; k < 15; k++)
      f.m.sprig(
        f.at(a + .08 + rng.next() * (w - .16), y + (k % 3 ? .2 : .27) + rng.next() * .1, .07 + rng.next() * .12),
        k % 3 ? .13 : .075,
        k % 3 ? 0 : bloom,
      );
  }
}

/** What you see past the street door of a building with no room to visit (core/halls.js): boards to the height of a chair's back,
 *  paper above, a glazed door at the end with whoever is still up behind it, hooks, a bench, and the passage off to one side. */
const PAPER = { council: '#b9a27a', manor: '#7f5a62', chapel: '#d6cfbd', works: '#a9ad9c', customs: '#8fa0a8' };
function hallBehind(f, u, y, paint, id, seed) {
  const m = f.m,
    P = (a, b, c) => f.at(a, b, c),
    a = u - HALL.w,
    b = u + HALL.w,
    t = y + 2.39,
    D = HALL.d,
    H = y + HALL.high,
    wall = PAPER[id] ?? '#c9bda4',
    wood = shade(paint, .8),
    dado = y + 1;
  const left = (x, y0, y1, d0, d1, mat, c) => m.quad(P(x, y0, -d0), P(x, y0, -d1), P(x, y1, -d1), P(x, y1, -d0), mat, c),
    right = (x, y0, y1, d0, d1, mat, c) => m.quad(P(x, y0, -d1), P(x, y0, -d0), P(x, y1, -d0), P(x, y1, -d1), mat, c);
  const floor = (x0, x1, d0, d1, c) => m.quad(P(x0, y, -d0), P(x1, y, -d0), P(x1, y, -d1), P(x0, y, -d1), 'planks', c),
    ceiling = (x0, x1, h, d0, d1) => m.quad(P(x0, h, -d0), P(x0, h, -d1), P(x1, h, -d1), P(x1, h, -d0), 'paint', '#cfc8b8');
  floor(a, b, .28, D, '#8a6a4c');
  ceiling(a, b, t, .28, D);
  left(a, y, dado, .28, D, 'planks', wood);
  left(a, dado, t, .28, D, 'paint', wall);
  for (const [d0, d1] of [
    [.28, HALL.from],
    [HALL.to, D],
  ]) {
    right(b, y, dado, d0, d1, 'planks', wood);
    right(b, dado, t, d0, d1, 'paint', wall);
  }
  right(b, H, t, HALL.from, HALL.to, 'paint', wall);
  floor(b, b + HALL.run, HALL.from, HALL.to, '#7a5c42');
  ceiling(b, b + HALL.run, H, HALL.from, HALL.to);
  f.flat(b, y, b + HALL.run, dado, 'planks', wood, -HALL.to);
  f.flat(b, dado, b + HALL.run, H, 'paint', shade(wall, .85), -HALL.to);
  right(b + HALL.run, y, H, HALL.from, HALL.to, 'paint', shade(wall, .6));
  f.flat(a, y, b, dado, 'planks', wood, -D);
  f.flat(a, dado, b, t, 'paint', wall, -D);
  f.block(u - .5, y, u + .5, y + 2.12, -D, -D + .03, 'paint', shade(paint, 1.5), false);
  f.block(u - .43, y, u + .43, y + 2.05, -D + .03, -D + .06, 'paint', wood, false);
  f.pane(u - .31, y + 1.05, u + .31, y + 1.92, -D + .066, 0, seed);
  f.flat(u - .012, y + 1.05, u + .012, y + 1.92, 'paint', wood, -D + .075);
  f.block(u + .33, y + .98, u + .38, y + 1.1, -D + .06, -D + .11, 'iron', '#c9a050');
  for (let k = 0; k < 4; k++)
    m.quad(
      P(a + .02, y + 1.62, -.62 - k * .24),
      P(a + .02, y + 1.62, -.68 - k * .24),
      P(a + .1, y + 1.7, -.68 - k * .24),
      P(a + .1, y + 1.7, -.62 - k * .24),
      'iron',
      '#8a7038',
    ); /* coat hooks */
  m.quad(
    P(a + .01, y + 1.56, -.5),
    P(a + .01, y + 1.56, -1.5),
    P(a + .01, y + 1.68, -1.5),
    P(a + .01, y + 1.68, -.5),
    'planks',
    shade(wood, .7),
  );
  f.block(u - .5, y, u + .5, y + .015, -1.1, -.45, 'plaster', '#5a4636'); /* and a mat */
}
function doorAt(f, u, w, h, y, s, rng, far, grand) {
  const a = u - w / 2,
    b = u + w / 2,
    t = y + h,
    d = .28,
    c = grand?.door ?? rng.pick(DOORS);
  if (far) {
    f.flat(a - .14, 0, b + .14, t + .2, s.trimMat, s.trim, .03);
    f.flat(a, 0, b, t, 'paint', c, .05);
    return;
  }
  f.reveal(a, y, b, t, d, s.wall, s.tint);
  const over = h > 2.5 ? .42 : 0,
    dt = t - over,
    leaves = w > 1.35 ? 2 : 1;
  if (!grand?.open) f.flat(a, y, b, dt, 'paint', c, -d); /* an open doorway: rooms.js hangs leaves that swing */
  if (over) {
    f.pane(a + .05, dt + .06, b - .05, t - .05, -d + .01, 0, rng.next());
    f.block(a, dt - .03, b, dt + .05, -d, -d + .07, 'paint', s.paint, false);
  }
  for (let k = 0; k < (grand?.open ? 0 : leaves); k++) {
    // raised panels and a brass knob
    const p = a + (w * k) / leaves,
      q = a + (w * (k + 1)) / leaves;
    for (const [lo, hi] of [
      [.1, .4],
      [.48, .92],
    ])
      f.block(p + .12, y + (dt - y) * lo, q - .12, y + (dt - y) * hi, -d, -d + .035, 'paint', shade(c, 1.3));
    f.block(k ? p + .05 : q - .1, y + 1, k ? p + .1 : q - .05, y + 1.12, -d, -d + .09, 'iron', '#c9a050');
  }
  if (leaves === 2 && !grand?.open) f.flat(u - .012, y, u + .012, dt, 'iron', '#0c0b0b', -d + .006);
  f.block(a - .17, y, a, t + .02, 0, .08, s.trimMat, s.trim);
  f.block(b, y, b + .17, t + .02, 0, .08, s.trimMat, s.trim);
  f.block(a - .24, t, b + .24, t + .24, 0, .14, s.trimMat, s.trim);
  f.block(a - .3, t + .24, b + .3, t + .31, 0, .26, s.trimMat, s.trim);
  if (y > .2) for (let k = 0; k < 2; k++) f.block(a - .25, .1, b + .25, y - k * .17, 0, .3 + k * .28, 'stone', '#cfc9bd'); // two steps
}

/** A shop front: a low stall, tall glass between slim posts, a board for the name and a cloth awning. */
/** What stands in the window, by the name on the board (render/lettering.js SHOPS): 0 jars, 1 bread, 2 clothes, 3 books, 4 vegetables, 5 clocks and wireless sets, 6 fish on hooks, 7 boots, 8 wheels, 9 pictures, 10 meat. */
const TRADE = [8, 1, 2, 0, 3, 5, 2, 10, 4, 7, 1, 5, 0, 3, 2, 0, 0, 5, 8, 6, 2, 9, 4, 4];
/** The shops with a name in the story or a room behind the door. The rest of these keep jars and bottles, as a bar, a clinic and a chemist would. */
const OWN = { tailor: 2, outfit: 2, cafe: 1, diner: 1, press: 3, garage: 8, grocer: 4, catch: 6, electric: 5, market: 4 };
const trade = (name, id) =>
  1 + (id in OWN ? OWN[id] : Math.abs(name) === 103 ? 8 : name >= 100 || name < 0 ? 0 : TRADE[name % TRADE.length]) / 100;
function shopAt(f, a, b, top, s, rng, far, c, cloth, doorU, name = -1, id = '') {
  const spot = f.at((a + b) / 2, 0, .1),
    hours = shopHours(id, spot[0], spot[2]);
  if (far) spill(spot[0], spot[2], f.nx, f.nz, '#ffbe78', .95, 5.2, (b - a) / 2 - .4, hours);
  const t = top - .75,
    lo = .62,
    seed = rng.next(),
    n = Math.max(1, Math.round((b - a) / 1.9)),
    wide = (b - a) / n;
  if (far) {
    f.pane(a, lo, b, t, .04, trade(name, id), seed, hours);
    f.flat(a, .12, b, lo, 'paint', c, .04);
    f.flat(a - .1, t, b + .1, top, 'paint', c, .06);
  } else {
    f.reveal(a, .14, b, t, .3, 'paint', c);
    f.block(a, .14, b, lo, -.3, -.12, 'paint', c, false);
    f.pane(a, lo, b, t, -.24, trade(name, id), seed, hours);
    for (let k = 0; k < n; k++) {
      const p = a + wide * k;
      f.block(p + .14, .22, p + wide - .14, lo - .08, -.12, -.09, 'paint', shade(c, 1.35));
    }
    for (let k = 0; k <= n; k++) {
      const p = a + wide * k;
      f.block(Math.max(a, p - .045), lo, Math.min(b, p + .045), t, -.26, -.15, 'paint', c);
    }
    f.block(a, lo, b, lo + .07, -.26, -.06, 'paint', shade(c, 1.25), false);
    f.block(a, t - .52, b, t - .46, -.26, -.16, 'paint', c, false);
    f.block(a - .16, t, b + .16, top - .12, 0, .16, 'paint', c);
    f.block(a - .22, top - .12, b + .22, top, 0, .28, 'paint', shade(c, 1.2));
    for (const p of [a - .16, b]) f.block(p, .14, p + .16, t, 0, .1, 'paint', c);
    if (name >= 0) {
      const w = Math.min(b - a - .1, 4.6),
        y = (t + top - .12) / 2,
        u = (a + b) / 2;
      f.label(u - w / 2, y - w / 16, u + w / 2, y + w / 16, .165, name >= 100 ? LABEL.sign(name - 100) : LABEL.shop(name));
    }
    if (doorU !== undefined) {
      f.block(doorU - .47, .14, doorU + .47, lo + .1, -.24, -.1, 'paint', shade(c, .75), false);
      for (const p of [-.55, .47]) f.block(doorU + p, .14, doorU + p + .08, t - .5, -.24, -.08, 'paint', shade(c, 1.35));
      f.block(doorU + .3, 1.05, doorU + .36, 1.4, -.1, -.03, 'iron', '#c9a050');
    }
  }
  if (!cloth) return;
  const y1 = t - .02,
    y0 = t - .62,
    deep = 1.35,
    m = f.m,
    n2 = far ? 1 : Math.round((b - a) / .42);
  for (let k = 0; k < n2; k++) {
    // striped cloth with a hanging edge
    const p = a - .05 + ((b - a + .1) * k) / n2,
      q = a - .05 + ((b - a + .1) * (k + 1)) / n2,
      col = far ? blend(cloth, '#e9e0cc', .5) : k % 2 ? [.8, .74, .6] : cloth;
    m.quad(f.at(p, y0, deep), f.at(q, y0, deep), f.at(q, y1, .12), f.at(p, y1, .12), 'plaster', col);
    m.quad(
      f.at(q, y0 - .01, deep),
      f.at(p, y0 - .01, deep),
      f.at(p, y1 - .03, .12),
      f.at(q, y1 - .03, .12),
      'plaster',
      shade(col, .45),
    );
    m.quad(f.at(p, y0 - .2, deep), f.at(q, y0 - .2, deep), f.at(q, y0, deep), f.at(p, y0, deep), 'plaster', shade(col, .9));
    if (!far)
      m.quad(
        f.at(q, y0 - .2, deep - .01),
        f.at(p, y0 - .2, deep - .01),
        f.at(p, y0, deep - .01),
        f.at(q, y0, deep - .01),
        'plaster',
        shade(col, .5),
      );
  }
  if (!far) for (const p of [a, b]) m.bar(f.at(p, y0 - .02, deep - .02), f.at(p, y0 - .05, .1), .035, 'iron', '#26262a');
}

function balconyAt(f, u, y, w, s) {
  const a = u - w / 2 - .35,
    b = u + w / 2 + .35,
    iron = '#1c1d20';
  f.block(a, y - .12, b, y, 0, .78, 'stone', s.trim);
  for (const p of [a + .15, b - .25]) f.block(p, y - .42, p + .1, y - .12, 0, .5, 'stone', s.trim);
  f.block(a, y + .86, b, y + .91, .72, .77, 'iron', iron);
  for (let p = a; p <= b + .01; p += .13) f.flat(p - .011, y, p + .011, y + .88, 'iron', iron, .75);
  for (const p of [a, b]) {
    f.block(p - .02, y + .86, p + .02, y + .91, 0, .77, 'iron', iron);
    for (let k = 0; k < 5; k++) f.block(p - .011, y, p + .011, y + .88, .1 + k * .14, .122 + k * .14, 'iron', iron);
  }
}

function wallOf(f, h, s, rng, far, o) {
  const { street, floors, ground, rise, shop, main } = o,
    W = f.w,
    wm = s.wall,
    [ww0, wh, step] = WIN[s.win],
    many = Math.max(1, Math.floor((W - 1) / step)),
    cols =
      main && street && many % 2 === 0
        ? many - 1
        : many /* the door in the middle, where people go in: with an even number it was half a window along, and they walked into the wall beside it */,
    gap = W / cols,
    ww = Math.min(ww0, gap - .7);
  // Which columns hold an opening. Alley walls have few, and a wall without any is one clean face.
  const open = (r, c) => street || (s.win !== 'works' && (c * 7 + r * 3 + s.seed) % 4 === 0 && W > 5),
    doorCol = street && !shop && !o.noDoor && !o.rollers ? Math.floor(cols / 2) : -1;
  const strip = (y0, y1, spans) => {
    let u = 0;
    for (const [a, b, lo, hi] of spans) {
      f.flat(u, y0, a, y1, wm, s.tint);
      f.flat(a, y0, b, lo, wm, s.tint);
      f.flat(a, hi, b, y1, wm, s.tint);
      u = b;
    }
    f.flat(u, y0, W, y1, wm, s.tint);
  };
  if (far) f.flat(0, o.upper ? ground : 0, W, h, wm, shade(s.tint, .97));
  const bays = new Set();
  if (o.bays && street && W > 5 && floors > 2)
    for (let c = 0; c < cols; c++)
      if (cols < 3 ? c === s.seed % cols : cols < 6 ? c === (s.seed % 2 ? 0 : cols - 1) : c % 3 === 1) bays.add(c);
  if (o.upper) {
    /* floors that step back: nothing at street level */
  } else if (shop && street) {
    const a = .7,
      b = W - .7,
      mid = W / 2,
      t = ground - .75,
      two = W > 9,
      list = two
        ? [
            [a, mid - 1.35],
            [mid + 1.35, b],
          ]
        : [[a, b]],
      holes = list.map(([p, q]) => [p, q, .14, t]);
    if (two) holes.splice(1, 0, [mid - .75, mid + .75, .14, 2.95]);
    if (!far) strip(0, ground, holes);
    for (const [n, [p, q]] of list.entries())
      shopAt(
        f,
        p,
        q,
        ground,
        s,
        rng,
        far,
        o.paint,
        rng.chance(main ? 1 : .6) ? o.cloth : null,
        two ? undefined : (p + q) / 2,
        o.name < 0 ? -1 : o.name >= 100 ? (n ? -o.name : o.name) : o.name + n * 11,
        o.id,
      ); // two windows, two shops
    if (two) doorAt(f, mid, 1.5, 2.81, .14, s, rng, far, { door: shade(o.paint, .8), open: o.enter && !far });
  } else {
    const raise = street && s.base === 'stone' ? .48 : .14,
      spans = [];
    if (o.rollers) {
      const u = (W / o.rollers) * Math.floor(o.rollers / 2);
      spans.push([u - .5, u + .5, .14, 2.54]);
      doorAt(f, u, 1, 2.4, .14, s, rng, far, null);
    } /* between the roller doors, which take the rest of the wall */
    else
      for (let c = 0; c < cols; c++) {
        if (!open(0, c)) continue;
        let u = gap * (c + .5);
        if ((o.enter || o.hall) && c !== doorCol && Math.abs(u - W / 2) < ww / 2 + 1.1) continue; // a room's door is in the middle: no window over it
        if (o.enter && c === doorCol) {
          u = W / 2;
          spans.push([u - .75, u + .75, .14, 2.95]);
          doorAt(f, u, 1.5, 2.81, .14, s, rng, far, { door: o.paint, open: !far });
        } else if (o.hall && c === doorCol) {
          u = W / 2;
          spans.push([u - .75, u + .75, .14, 2.95]);
          doorAt(f, u, 1.5, 2.81, .14, s, rng, far, { door: o.paint, open: !far });
          if (!far) hallBehind(f, u, .14, o.paint, o.id, rng.next());
        } else if (c === doorCol) {
          const dw = main ? 1.7 : 1.1,
            dh = main ? 2.85 : 2.6;
          spans.push([u - dw / 2, u + dw / 2, raise, raise + dh]);
          doorAt(f, u, dw, dh, raise, s, rng, far, main ? { door: o.paint } : o.home && !far ? { open: true } : null);
        } else {
          const wy = 1.15,
            hh = Math.min(wh, ground - wy - .55);
          spans.push([u - ww / 2, u + ww / 2, wy, wy + hh]);
          windowAt(f, u, wy, ww, hh, s, rng, far, street);
        }
      }
    if (!far && street && rng.chance(o.posters))
      for (let c = 1, n = 0; c < cols && n < 3; c++)
        if (Math.abs(c - .5 - doorCol) > .6 && gap - ww > 1 && rng.chance(.6)) {
          const u = gap * c + rng.range(-.08, .08),
            y = 1.15 + rng.range(0, .25);
          f.label(u - .34, y, u + .34, y + .93, .012, LABEL.poster(rng.int?.(0, 9) ?? Math.floor(rng.next() * 10)));
          n++;
        }
    if (!far) {
      strip(0, ground, spans);
      if (o.enter)
        FRONT[o.id] = spans.map(([a, b, lo, hi]) => {
          const p = f.at(a, 0)[0],
            q = f.at(b, 0)[0];
          return [Math.min(p, q), Math.max(p, q), lo, hi];
        });
      const cut = doorCol >= 0 ? (o.enter || o.hall ? W / 2 : gap * (doorCol + .5)) : -9,
        dw = main ? 1.05 : .75,
        bm = s.base === 'plaster' ? 'concrete' : s.base; // a plinth
      for (const [p, q] of cut > 0
        ? [
            [0, cut - dw],
            [cut + dw, W],
          ]
        : [[0, W]])
        f.block(p, 0, q, .55, 0, .07, bm, s.base === wm ? shade(s.tint, .6) : '#a8a196', false);
    }
  }
  if (o.plate && !far) f.label(.22, ground + .24, 1.24, ground + .47, .03, o.plate); // the street's name, at the corner
  let y = ground;
  for (let r = 1; r < floors; r++, y += rise) {
    const spans = [],
      wy = y + .78,
      hh = Math.min(wh, rise - 1.15);
    for (let c = 0; c < cols; c++) {
      if (bays.has(c)) {
        if (r === 1)
          bayAt(
            Side,
            f,
            gap * (c + .5),
            Math.min(gap - .25, 2.5),
            ground,
            floors,
            rise,
            h - (s.cornice ? .75 : .5),
            s,
            rng,
            far,
          );
        continue;
      }
      if (!open(r, c)) continue;
      const u = gap * (c + .5);
      spans.push([u - ww / 2, u + ww / 2, wy, wy + hh]);
      windowAt(f, u, wy, ww, hh, s, rng, far, street);
      if (street && !far && r === 1 && s.balcony && (c + s.seed) % 2 === 0 && s.hasBalcony) balconyAt(f, u, wy - .16, ww, s);
    }
    if (!far) strip(y, r === floors - 1 ? h : y + rise, spans);
    if (street && s.cornice > 0 && r === 1) f.block(0, y - .02, W, y + .16, 0, .1, s.trimMat, s.trim, false); // a string course
  }
  if (o.gable && street) gableAt(f, h, s, s.seed, rng, far);
  if (floors === 1 && !far) f.flat(0, ground, W, h, wm, s.tint);
  if (s.cornice && (street || s.cornice > 1)) {
    // the cornice, with brackets on the grand houses
    f.block(-.22, h - .3, W + .22, h - .12, 0, .22, s.trimMat, s.trim);
    f.block(-.38, h - .12, W + .38, h, 0, .38, s.trimMat, shade(s.trim, 1.05));
    if (!far && street && s.cornice > 1)
      for (let p = .3; p < W; p += .75) f.block(p - .07, h - .55, p + .07, h - .3, 0, .18, s.trimMat, s.trim);
  }
  if (s.quoin && !far && street)
    for (let q = o.upper ? ground : 0, k = 0; q < h - .8; q += .42, k++) {
      /* floors that step back have none below their ledge: they stood in the hotel's lobby */ const w = k % 2 ? .5 : .34;
      f.block(0, q + .02, w, q + .4, 0, .05, 'concrete', s.trim);
      f.block(W - w, q + .02, W, q + .4, 0, .05, 'concrete', s.trim);
    }
  if (street && !far && !shop && !o.upper) {
    const u = W - .28;
    f.block(u, .3, u + .1, h - .3, .06, .16, 'iron', '#2f3234');
    for (let q = 2; q < h; q += 2.6) f.block(u - .03, q, u + .13, q + .07, .02, .17, 'iron', '#232527');
  }
}

function flatRoof(m, h, s, rng, far, plain) {
  const { x0, z0, x1, z1 } = h,
    y = h.h,
    W = x1 - x0,
    D = z1 - z0,
    p = .55;
  m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], 'asphalt', '#b8b2a8');
  for (const [a, b, c, d, k] of [
    [x0 - .05, z0 - .05, x1 + .05, z0 + .28, 'b'],
    [x0 - .05, z1 - .28, x1 + .05, z1 + .05, 'b'],
    [x0 - .05, z0 + .28, x0 + .28, z1 - .28, 'bns'],
    [x1 - .28, z0 + .28, x1 + .05, z1 - .28, 'bns'],
  ])
    m.box(a, y, b, c, y + p, d, s.wall, s.tint, k);
  for (const [a, b, c, d] of [
    [x0 - .12, z0 - .12, x1 + .12, z0 + .34],
    [x0 - .12, z1 - .34, x1 + .12, z1 + .12],
    [x0 - .12, z0 + .34, x0 + .34, z1 - .34],
    [x1 - .34, z0 + .34, x1 + .12, z1 - .34],
  ])
    m.box(a, y + p, b, c, y + p + .1, d, 'stone', s.trim);
  if (plain) return; /* another floor stands on it */
  if (!far) {
    const a = rng.range(x0 + 1, Math.max(x0 + 1.1, x1 - 4)),
      b = rng.range(z0 + 1, z1 - 3.5);
    m.box(a, y, b, a + 2.2, y + 2.1, b + 2, s.wall, s.tint);
    m.box(a - .1, y + 2.1, b - .1, a + 2.3, y + 2.2, b + 2.1, 'metal', '#77736c');
    m.quad(
      [a + .6, y, b + 2.02],
      [a + 1.5, y, b + 2.02],
      [a + 1.5, y + 1.8, b + 2.02],
      [a + .6, y + 1.8, b + 2.02],
      'planks',
      '#4a5a5c',
    );
  }
  if (s.tank) {
    const a = x0 + W * .7,
      b = z0 + D * .35;
    for (const [p1, q] of [
      [-.9, -.9],
      [.9, -.9],
      [.9, .9],
      [-.9, .9],
    ])
      m.box(a + p1 - .08, y, b + q - .08, a + p1 + .08, y + 2, b + q + .08, 'iron', '#3a3430');
    m.turned(
      a,
      b,
      [
        [0, 2],
        [1.5, 2],
        [1.5, 4.4],
        [1.6, 4.4],
        [0, 5.3],
      ],
      'planks',
      '#8a6a50',
      far ? 8 : 12,
      y,
    );
  }
}

function roofOf(m, g, h, s, rng, far) {
  if (s.roof === 'flat') return flatRoof(m, h, s, rng, far);
  // Worked out along the ridge (l) and across it (q), then turned to match the house.
  const { x0, z0, x1, z1 } = h,
    along = s.ridge ? s.ridge === 'x' : x1 - x0 > z1 - z0,
    len = along ? x1 - x0 : z1 - z0,
    span = along ? z1 - z0 : x1 - x0,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    y = h.h,
    e = .45,
    half = span / 2,
    rise = Math.min(3.8, span * (s.roof === 'metal' ? .22 : .42)),
    top = y + rise,
    low = y - .12;
  const P = (l, v, q) => (along ? [cx + l, v, cz + q] : [cx - q, v, cz + l]),
    L = len / 2,
    hip = s.hip && span > 6,
    r = hip ? Math.max(.2, L - half) : L + e,
    mat = s.roof,
    tint = s.roofTint,
    dark = shade(tint, .93);
  m.quad(P(-L - e, low, half + e), P(L + e, low, half + e), P(r, top, 0), P(-r, top, 0), mat, tint);
  m.quad(P(L + e, low, -half - e), P(-L - e, low, -half - e), P(-r, top, 0), P(r, top, 0), mat, tint);
  if (hip) {
    m.tri(P(L + e, low, half + e), P(L + e, low, -half - e), P(r, top, 0), mat, dark);
    m.tri(P(-L - e, low, -half - e), P(-L - e, low, half + e), P(-r, top, 0), mat, dark);
  } else {
    m.tri(P(L, y, half), P(L, y, -half), P(L, top - .12, 0), s.wall, s.tint);
    m.tri(P(-L, y, -half), P(-L, y, half), P(-L, top - .12, 0), s.wall, s.tint);
  }
  const box = (l0, v0, q0, l1, v1, q1, mt, c, skip) => {
    const a = P(l0, v0, q0),
      b = P(l1, v1, q1);
    m.box(Math.min(a[0], b[0]), v0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), v1, Math.max(a[2], b[2]), mt, c, skip);
  };
  if (!far) {
    box(-r, top - .05, -.13, r, top + .09, .13, 'tile', shade(tint, .7));
    for (const q of [-half - e - .1, half + e - .02])
      box(-L - e, low - .1, q, L + e, low + .03, q + .12, 'iron', '#3a3d3f', ''); // ridge and gutters
    m.quad(
      [x0 - e, low - .02, z0 - e],
      [x1 + e, low - .02, z0 - e],
      [x1 + e, low - .02, z1 + e],
      [x0 - e, low - .02, z1 + e],
      'planks',
      '#4a443c',
    ); // the underside of the eaves
  }
  if (s.roof !== 'metal')
    for (let n = 0; n < s.stacks; n++) {
      // chimneys with pots
      const l = len * (n ? .32 : -.34),
        q = half * .24,
        cy = top + .9,
        bm = s.wall === 'brick' ? 'brick' : 'brickOld';
      box(l - .55, y + rise * .3, q - .35, l + .55, cy, q + .35, bm, '#d8c4b4');
      box(l - .63, cy, q - .43, l + .63, cy + .14, q + .43, 'stone', '#b8ae9c');
      if (!far)
        for (const p of [-.32, 0, .32]) {
          const a = P(l + p, 0, q);
          m.turned(
            a[0],
            a[2],
            [
              [.12, cy + .1],
              [.1, cy + .5],
              [.14, cy + .52],
              [.14, cy + .58],
              [0, cy + .56],
            ],
            'tile',
            '#c98a68',
            7,
          );
        }
    }
  if (!s.dormers || span < 8) return;
  const count = Math.floor((len - (hip ? span * .8 : 3)) / 3.4),
    slope = (top - low) / (half + e); // dormer windows on both slopes
  for (const z of [1, -1])
    for (let n = 0; n < count; n++) {
      const u = (n + .5 - count / 2) * 3.4,
        q = half * .72,
        yb = low + (half + e - q) * slope,
        hgt = 1.4,
        back = hgt / slope,
        peak = .5 / slope,
        A = P(u - .7 * z, 0, q * z),
        B = P(u + .7 * z, 0, q * z),
        f = new Side(m, g, A[0], A[2], (B[0] - A[0]) / 1.4, (B[2] - A[2]) / 1.4, 1.4),
        V = (p, v, o) => f.at(p, v, o);
      f.flat(0, yb, 1.4, yb + hgt, 'paint', s.trim);
      f.pane(.22, yb + .25, 1.18, yb + 1.22, .03, 0, rng.next());
      f.flat(.68, yb + .25, .72, yb + 1.22, 'paint', s.paint, .05);
      f.flat(.22, yb + .7, 1.18, yb + .75, 'paint', s.paint, .05);
      m.tri(V(1.4, yb, 0), V(1.4, yb + hgt, -back), V(1.4, yb + hgt, 0), mat, dark);
      m.tri(V(0, yb, 0), V(0, yb + hgt, 0), V(0, yb + hgt, -back), mat, dark);
      m.tri(V(0, yb + hgt, .02), V(1.4, yb + hgt, .02), V(.7, yb + hgt + .5, .02), 'paint', s.trim);
      m.quad(
        V(1.62, yb + hgt - .1, .2),
        V(1.62, yb + hgt - .1, -back),
        V(.7, yb + hgt + .53, -back - peak),
        V(.7, yb + hgt + .53, .2),
        mat,
        tint,
      );
      m.quad(
        V(-.22, yb + hgt - .1, -back),
        V(-.22, yb + hgt - .1, .2),
        V(.7, yb + hgt + .53, .2),
        V(.7, yb + hgt + .53, -back - peak),
        mat,
        tint,
      );
    }
}

export const cellOf = (x, z) => [
  Math.max(0, Math.min(NX - 1, Math.floor((x - ROAD / 2) / PITCH))),
  Math.max(0, Math.min(NZ - 1, Math.floor((z - ROAD / 2) / PITCH))),
];

/** The houses nobody can see past or through, each to the height its walls stand at without a step: what hides the town behind them (hidden.js). Filled as the town is built. */
export const SCREENS = new Map();
/** Builds one house into a surface mesh and a pane mesh. The same number gives the same house near and far. */
export function house(k, m, g, far) {
  const h = BUILDINGS[k];
  if (h.kind === 'garage') return garageAt(m, h, far);
  if (h.kind === 'parking') return carPark(m, far);
  const rng = new Rng((h.seed ?? k) * 31 + 7),
    [i, j] = cellOf((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2),
    r = blockRect(i, j),
    styles = STYLES[h.district] ?? STYLES.terraces,
    pick = rng.pick(styles),
    base =
      { detached: VICTORIAN, court: CIVIC, fire: FIRE, kiosk: STYLES.market[0], showroom: STYLES.market[1], ...EASTSTYLE }[
        h.kind
      ] ?? pick,
    place = h.place && PLACES[h.place];
  const s = {
    ...base,
    tint: shade(rng.pick(base.tints), rng.range(.9, 1.04)),
    paint: rng.pick(FRAMES),
    seed: h.seed ?? k,
    trimMat: base.cornice > 1 ? 'plaster' : 'paint',
    shutter: rng.pick(['#3f5f5a', '#5a6a4a', '#41566e', '#7a4a36', '#8a8468']),
    boxes: { market: .3, hill: .12, terraces: .15 }[h.district] ?? 0,
  };
  s.roof = rng.pick(base.roof);
  s.roofTint = shade(
    s.roof === 'tile'
      ? rng.pick(['#e8c8b4', '#d8b09a', '#f0d2bc'])
      : s.roof === 'metal'
        ? rng.pick(['#8f8a80', '#9c7a68'])
        : rng.pick(['#c4c8d0', '#b4b4bc', '#a8b0b0']),
    rng.range(.85, 1.05),
  );
  s.hip = rng.chance(.45) && !base.ridge;
  s.stacks = rng.chance(.6) ? 2 : 1;
  s.dormers = s.roof !== 'flat' && s.roof !== 'metal' && rng.chance(.5) && !base.ridge;
  s.tank = (h.district === 'works' && rng.chance(.6)) || rng.chance(base.tank ?? 0);
  s.hasBalcony = rng.chance(base.balcony ?? 0);
  if (h.kind === 'townhouse') s.tint = shade(base.tints[h.tone % base.tints.length], rng.range(.92, 1.04));
  const top = roofKind(h);
  if (top !== 'gable') {
    s.ridge = h.front === 'n' || h.front === 's' ? 'x' : 'z';
    s.hip = top === 'hip';
    s.dormers = false;
  }
  if (h.derelict) {
    s.derelict = true;
    s.tint = shade(s.tint, .74);
    s.roofTint = '#8a5a42';
    s.hip = false;
  }
  const part = !!VENUES[h.venue]?.deep,
    shop =
      part || h.kind === 'kiosk' || h.kind === 'showroom' || base.shop === 1
        ? true
        : h.kind
          ? false
          : place
            ? !['civic', 'home', 'law'].includes(place.kind) && h.place !== 'works'
            : rng.chance(base.shop ?? 0),
    paint = place ? SIGN[h.place] : rng.pick(DOORS),
    cloth = place ? blend(SIGN[h.place], '#ffffff', .08) : rng.pick(CLOTH);
  const ground = shop || s.win === 'tall' ? 4 : 3.55,
    floors = Math.max(1, Math.round((h.h - ground) / 3.25) + 1),
    rise = floors > 1 ? (h.h - ground) / (floors - 1) : 0,
    near = (a, b) => Math.abs(a - b) < .01,
    { x0, x1, z0, z1 } = h;
  const sides = [
    [x0, z1, 1, 0, x1 - x0, near(z1, r.z1 - 2), 's'],
    [x1, z0, -1, 0, x1 - x0, near(z0, r.z0 + 2), 'n'],
    [x1, z1, 0, -1, z1 - z0, near(x1, r.x1 - 2), 'e'],
    [x0, z0, 0, 1, z1 - z0, near(x0, r.x0 + 2), 'w'],
  ];
  const shape = shapeOf(
      h,
      s,
      floors,
      sides.filter((q) => q[5]).map((q) => q[6]),
    ),
    up = shape.tiers?.reduce((a, b) => a + b, 0) ?? 0,
    low = floors - up,
    body = up ? { ...h, h: ground + (low - 1) * rise } : h;
  if (!h.home && !h.derelict) SCREENS.set(k, { x0, x1, z0, z1, h: body.h });
  for (const [x, z, ux, uz, w, street, name] of sides)
    wallOf(new Side(m, g, x, z, ux, uz, w), body.h, s, rng, far, {
      street,
      floors: low,
      bays: shape.bays,
      gable: shape.gable && name === (h.front ?? (sides.find((q) => q[5]) ?? [])[6]),
      ground,
      rise,
      paint,
      cloth,
      shop: shop && (part ? name === h.front : name === 's' || name === 'n'),
      main: !!place && place.door === name,
      hall: !!HALLS[h.place] && place.door === name,
      home: !!h.home,
      enter: !!h.hollow && (h.venue ? h.front : place.door) === name,
      id: h.place ?? h.venue,
      name: place || h.venue ? -1 : (k * 7 + (name === 'n' ? 5 : 0)) % 24,
      posters: { terraces: .3, market: .35, works: .55, docks: .5 }[h.district] ?? 0,
      rollers: name === h.front ? s.rollers : 0,
      noDoor: h.kind === 'detached' && name !== h.front,
      ...(h.kind === 'detached' || (h.kind && name === h.front) ? { street: true } : {}),
      ...(h.kind === 'showroom' ? { name: 103 } : {}),
      plate:
        street &&
        (name === 's'
          ? near(x0, r.x0 + 2) && LABEL.row(j + 1)
          : name === 'n'
            ? near(x1, r.x1 - 2) && LABEL.row(j)
            : name === 'e'
              ? near(z1, r.z1 - 2) && LABEL.column(i + 1)
              : near(z0, r.z0 + 2) && LABEL.column(i)),
    });
  let roof = body;
  if (up) {
    // the floors that step back, each on the roof of the one below
    flatRoof(m, body, s, rng, far, true);
    let y = body.h;
    for (const [n, count] of shape.tiers.entries()) {
      const i = shape.inset,
        t = { ...roof, x0: roof.x0 + i, x1: roof.x1 - i, z0: roof.z0 + i, z1: roof.z1 - i, h: y + count * rise },
        last = n === shape.tiers.length - 1;
      for (const [x, z, ux, uz, w] of [
        [t.x0, t.z1, 1, 0, t.x1 - t.x0],
        [t.x1, t.z0, -1, 0, t.x1 - t.x0],
        [t.x1, t.z1, 0, -1, t.z1 - t.z0],
        [t.x0, t.z0, 0, 1, t.z1 - t.z0],
      ])
        wallOf(new Side(m, g, x, z, ux, uz, w), t.h, s, rng, far, {
          street: true,
          upper: true,
          floors: count + 1,
          ground: y,
          rise,
        });
      flatRoof(m, t, last ? s : { ...s, tank: false }, rng, far, !last || shape.crown);
      roof = t;
      y = t.h;
    }
  } else if (shape.crown && s.roof === 'flat') flatRoof(m, h, s, rng, far, true);
  else roofOf(m, g, h, s, rng, far);
  if (top === 'cross') {
    const q = sides.find((o) => o[6] === h.front);
    crossAt(new Side(m, g, q[0], q[1], q[2], q[3], q[4]), h, s, rng, far);
  }
  if (h.derelict) holes(m, h, rng, far);
  if (shape.crown) crownAt(m, roof, roof.h, s, s.seed, far);
  if (shape.turret && floors > 1) {
    const on = Object.fromEntries(sides.map((q) => [q[6], q[5]])),
      v = h.kind === 'detached' ? h.front : on.s ? 's' : 'n',
      u = h.kind === 'detached' ? (h.drive?.x0 < x0 ? 'e' : 'w') : on.e ? 'e' : 'w';
    turretAt(
      Side,
      m,
      g,
      u === 'e' ? x1 : x0,
      v === 's' ? z1 : z0,
      u === 'e' ? 1 : -1,
      v === 's' ? 1 : -1,
      ground,
      floors,
      rise,
      h.h,
      s,
      rng,
      far,
    );
  }
  if (EASTSTYLE[h.kind])
    extras(m, g, body, shape.crown ? { ...s, roofkit: false } : s, rng, far, {
      floors: low,
      ground,
      rise,
      roof,
      bays: shape.bays,
    });
}
