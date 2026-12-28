// Cars that leave the ground: tipping on two wheels, rolling over, and flying off a crest in the hills.
// Seen from behind, a car is a box standing on its wheels. It tips when the sideways push at its middle (tyres in a corner,
// a slope under it, or a kerb that stops a sideways slide) outweighs its own weight on the outer wheels, so tall narrow cars
// go over where low wide ones slide. Once over the edge it falls from face to face: wheels, side, roof, side. Each landing
// takes some of the turning and dents what it landed on. c.roll: how far it has turned (+ over its left side), c.rv: how fast.
import { dent, HANDLING, kindOf } from './fleet.js';
import { build } from './chassis.js';
import { groundAt } from './city.js';

/** How much of the tyres' push tips the body: springs, and a driver who eases off, take the rest. Ordinary cars never go over on a flat road by steering alone. */
const GIVE = .8;
const G = 9.81,
  Q = Math.PI / 2,
  TALL = {
    saloon: 1.77,
    limousine: 1.5,
    van: 2.32,
    sedan: 1.33,
    cruiser: 1.65,
    cab: 1.73,
    ambulance: 2.31,
    muscle: 1.32,
    roadster: 1.23,
    pickup: 1.9,
    scout: 1.83,
    wagon: 1.46,
    boxtruck: 2.66,
    bus: 2.85,
    hatch: 1.48,
  }; /* the models' own heights (assets/cars/cars.json), so a car lies on its roof and not in the road */
/** The box: half the track, the height of its middle, its whole height, and how hard it is to turn (per kilo). */
export function box(c) {
  const H = HANDLING[kindOf(c)] ?? HANDLING.saloon,
    h = build(c).h,
    t = (H.width / 2) * .88,
    top = TALL[kindOf(c)] ?? 1.42;
  return { h, t, top, k2: (H.width ** 2 + top ** 2) / 12 };
}
/** For the face it lies on: how high its middle is, and how far out the edge it turns about. 0 wheels, 1 side, 2 roof, 3 side. */
const face = (b, k) =>
  [
    [b.h, b.t],
    [b.t, b.top - b.h],
    [b.top - b.h, b.t],
    [b.t, b.h],
  ][k % 4];
/** Turned this far, how high its middle is above the road, and how high it is when standing: for drawing it. */
export function stance(c, turned) {
  const b = box(c),
    p = Math.abs(turned),
    k = Math.floor(p / Q + 1e-6),
    [e, a] = face(b, k),
    f = p - k * Q;
  return { up: e * Math.cos(f) + a * Math.sin(f), mid: b.h };
}
/** The turning it takes to go over from standing on its wheels. */
export const over = (c) => {
  const b = box(c);
  return Math.sqrt((2 * G * (Math.hypot(b.h, b.t) - b.h)) / (b.h ** 2 + b.t ** 2 + b.k2));
};
/** Something stops a sideways speed of `du` (+ left) down at the wheels: the body carries on over it. */
export function trip(c, du) {
  if (c.roll || Math.abs(du) < 2) return;
  const b = box(c);
  c.rv = (c.rv ?? 0) + (du * b.h) / (b.h ** 2 + b.t ** 2 + b.k2);
}
/** On its side or its roof, or on the way there. */
export const tipped = (c) => Math.abs(c.roll ?? 0) > .5;

/** One step of tipping, rolling and flying. Returns true when the wheels are not on the road, so the tyres do nothing. */
export function roll(game, c, dt) {
  const hill = c.z < 0,
    g0 = hill ? groundAt(c.x, c.z) : 0;
  // Off a crest: the road falls away faster than the car does.
  if (hill && !c.over) {
    const was = c.gy ?? g0,
      lift = Math.min(5, Math.hypot(c.v, c.u ?? 0) * .4),
      up = Math.max(-9, Math.min(lift, (g0 - was) / dt));
    c.gy = g0; /* a bank too steep to climb, or a shove out of a wall, does not fling it into the sky */
    if ((c.h ?? 0) > 0) {
      c.vy -= G * dt;
      c.h += c.vy * dt - (g0 - was);
      if (c.h <= 0) {
        const hard = (c.up ?? 0) - (c.vy ?? 0);
        c.h = 0;
        c.vy = 0;
        landed(game, c, hard);
      }
    } else if (Math.abs(c.v) > 8 && (c.up ?? 0) - G * dt > up + .05) {
      c.vy = (c.up ?? 0) - G * dt;
      c.h = Math.max(.001, (c.vy - up) * dt);
    }
    c.up = up;
  } else {
    c.gy = undefined;
    c.up = 0;
    if (c.h) {
      c.h = 0;
      c.vy = 0;
    }
  }
  const air = (c.h ?? 0) > .03,
    b = box(c);
  // Sideways into a kerb: the wheels stop, the body does not.
  if (!c.roll && !hill && !c.lv && Math.abs(c.u ?? 0) > 4) {
    const s = Math.sign(c.u),
      x = c.x + Math.cos(c.a) * s * (b.t + .1),
      z = c.z - Math.sin(c.a) * s * (b.t + .1);
    if (groundAt(x, z) - groundAt(c.x, c.z) > .1) {
      trip(c, c.u * .68);
      c.u *= .45;
      game.emit('scrape', { v: Math.abs(c.u) * 2, mine: c.id === game.state.player.car });
    }
  }
  if (!c.roll && !c.rv) {
    if (air) return true;
    if (c.over) {
      c.over = false;
    }
    const L = .9,
      x = Math.cos(c.a) * L,
      z = -Math.sin(c.a) * L,
      bank = hill ? (groundAt(c.x + x, c.z + z) - groundAt(c.x - x, c.z - z)) / (2 * L) : 0; // + : higher on its left
    const push = -(c.ay ?? 0) * GIVE - G * bank,
      net = Math.abs(push) * b.h - G * b.t;
    if (net <= 0 || Math.abs(c.v) + Math.abs(c.u ?? 0) < 3) return false;
    c.rv = ((Math.sign(push) * net) / (b.h ** 2 + b.t ** 2 + b.k2)) * dt;
    c.roll = Math.sign(c.rv) * 1e-4;
  }
  const dir = Math.sign(c.roll || c.rv),
    phi = Math.abs(c.roll ?? 0),
    k = Math.floor(phi / Q + 1e-6),
    psi = phi - k * Q,
    [e, a] = face(b, k),
    I = e * e + a * a + b.k2;
  let w = (c.rv ?? 0) * dir;
  const onTyres = k === 0 && psi < .55,
    push = onTyres ? Math.max(0, -(c.ay ?? 0) * GIVE * dir) * (e * Math.cos(psi) + a * Math.sin(psi)) : 0;
  w += ((G * (e * Math.sin(psi) - a * Math.cos(psi)) + push) / I) * dt;
  let next = phi + w * dt;
  if (next <= k * Q) {
    // it falls back on the face it was on, and stays there
    c.roll = k % 4 ? dir * k * Q : 0;
    c.rv = 0;
    if (k % 4 === 0) {
      c.over = false;
      if (psi > .08) landed(game, c, 2 + Math.abs(w) * 2);
      return air;
    }
    if (!c.over) {
      c.over = true;
      game.emit('overturned', { id: c.id, mine: c.id === game.state.player.car, roof: k % 4 === 2 });
    }
  } else if (next >= (k + 1) * Q) {
    // over the edge, and down on the next face
    next = (k + 1) * Q + 1e-3;
    const speed = w * Math.hypot(e, a),
      slide = (c.u ?? 0) * dir;
    w *= .55;
    if (slide > 1) {
      w += Math.min(1.6, slide * .16);
      c.u *= .72;
    } /* still sliding that way: the road turns it on */
    if ((k + 1) % 4) {
      const side = dir > 0 ? 1 : -1;
      dent(c, -Math.cos(c.a) * side, Math.sin(c.a) * side, 6 + speed * 2.2);
    }
    game.emit('crash', {
      v: 4 + speed * 2,
      x: c.x,
      z: c.z,
      loose: c.id !== game.state.player.car,
      mine: c.id === game.state.player.car,
      id: c.id,
      other: null,
      damage: c.damage,
      roll: true,
    });
    if (c.id === game.state.player.car) game.shaken(3 + speed * 1.6);
    c.roll = dir * next;
    c.rv = dir * w;
  } else {
    c.roll = dir * next;
    c.rv = dir * w;
  }
  if (onTyres && !c.over) return air; // on two wheels: they still grip
  // Sliding along on its panels.
  const sp = Math.hypot(c.v, c.u ?? 0),
    f = sp > 0 ? Math.max(0, 1 - (G * .42 * dt) / sp) : 0;
  c.v *= f;
  c.u = (c.u ?? 0) * f;
  c.w = (c.w ?? 0) * (1 - Math.min(1, dt * 1.6));
  c.a += c.w * dt;
  if (sp < .12) {
    c.v = 0;
    c.u = 0;
    c.w = 0;
  }
  return true;
}
/** Down on its wheels again at this speed: the springs take a small drop, a big one does harm. */
function landed(game, c, hard) {
  const mine = c.id === game.state.player.car;
  if (hard > 2.2) game.emit('landed', { id: c.id, v: hard, x: c.x, z: c.z, mine });
  if (hard > 7) {
    dent(c, -Math.sin(c.a), -Math.cos(c.a), (hard - 7) * 4);
    if (mine) game.shaken((hard - 7) * 2);
  }
}
/** Back on its wheels, by hand or by the tow truck. */
export function righted(c) {
  Object.assign(c, { roll: 0, rv: 0, over: false, h: 0, vy: 0, v: 0, u: 0, w: 0 });
}
