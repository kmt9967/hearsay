// Puddles, where the picture shows them (render/materials.js draws them from the same sums), what a tyre does to one, and who
// was standing beside it. Drive fast through standing water and whoever is near that side of the car is soaked. They shout,
// they think less of you, they remember it, and like anything else you are seen doing it goes round the town. Say you are
// sorry and most of them let it go. The town's own cars do the same to people, and to you. Also here: the umbrella you can
// buy, which opens by itself in the rain and hides your face from anybody but the closest.
import { CAST } from './cast.js';
import { groundAt, sees } from './city.js';
import { temperOf } from './crowd.js';
import { inside as inPark } from './decks.js';
import { handling } from './fleet.js';
import { dice } from './roads.js';
import { witness } from './mind.js';
import { isTwo } from './ride.js';
import { remember } from './will.js';

// ---- Where the water stands. ----
const f = Math.fround,
  fract = (v) => f(v - Math.floor(v)),
  smooth = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
/** The hash and the noise of the surface shader, in the same single precision, so that both have their puddles in the same places. */
function hash(x, y) {
  let a = fract(f(f(x) * f(123.34))),
    b = fract(f(f(y) * f(456.21)));
  const d = f(f(a * f(a + f(45.32))) + f(b * f(b + f(45.32))));
  a = f(a + d);
  b = f(b + d);
  return fract(f(a * b));
}
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j,
    p = u * u * (3 - 2 * u),
    q = v * v * (3 - 2 * v),
    m = (a, b, k) => a + (b - a) * k;
  return m(m(hash(i, j), hash(i + 1, j), p), m(hash(i, j + 1), hash(i + 1, j + 1), p), q);
}
/** How much water stands at a spot, 0 to 1, when the ground is this wet (weather.js). The grain of the surface, a fifth of the sum, is taken as its average. */
export const puddle = (x, z, wet) =>
  wet < .02
    ? 0
    : smooth(.02, .3, wet) *
      smooth(.92 - .36 * wet, 1.04 - .36 * wet, noise(x * .42, z * .42) * .7 + noise(x * 1.7, z * 1.7) * .18 + .11);

// ---- Water off a wheel. ----
/** The speed from which a wheel throws water aside, and how far it then reaches past the side of the car. */
export const LEAST = 6.5,
  reach = (v, two = false) => (two ? .5 : 1) * Math.min(3.4, 1.1 + (Math.abs(v) - LEAST) * .24);
/** The water thrown to the left and to the right of a car this moment, each 0 to 1: the depth under the front wheel on that side. */
export function throws(c, wet) {
  if (Math.abs(c.v ?? 0) < LEAST || wet < .1 || c.roll || (c.lv ?? 0) > 1) return null;
  const h = handling(c),
    s = Math.sin(c.a),
    k = Math.cos(c.a),
    out = [1, -1].map((side) => {
      const x = c.x + s * h.length * .3 + k * side * h.width * .42,
        z = c.z + k * h.length * .3 - s * side * h.width * .42;
      return groundAt(x, z) > .07 && groundAt(x, z) < .3 ? 0 : puddle(x, z, wet);
    }); /* the road: the pavements lie higher and drain into it */
  return out[0] > .3 || out[1] > .3 ? out : null;
}
/** Who stands where the water lands: from a little behind the wheels to a little ahead of the bumper, on that side. */
function under(c, sides, p) {
  const h = handling(c),
    dx = p.x - c.x,
    dz = p.z - c.z,
    s = Math.sin(c.a),
    k = Math.cos(c.a),
    along = (dx * s + dz * k) * Math.sign(c.v),
    across = dx * k - dz * s,
    past = Math.abs(across) - h.width / 2;
  return (
    along > -1.5 &&
    along < h.length / 2 + 1.2 &&
    past > 0 &&
    past < reach(c.v, isTwo(c)) * (.55 + .45 * sides[across > 0 ? 0 : 1]) &&
    sides[across > 0 ? 0 : 1] > .3
  );
}

/** What each temper shouts after you: the first time, and when you have done it to them before. And what they say to an apology. */
export const SOAKED = {
  kind: ['Oh! Right through my coat!', 'Not again! I had only just dried off!'],
  plain: ['Hey! I am soaked!', 'You again! Slow down!'],
  cold: ['You did that on purpose.', 'That is twice. I am counting.'],
  warden: ['Slow down! That was a warden you soaked!', 'You again. I know that car.'],
};
export const SORRY = {
  kind: 'Well, you stopped to say so. Most would not. Forget it.',
  plain: 'All right. Go slower past people when it is wet.',
  cold: 'Sorry does not dry a coat.',
  warden: 'Noted. Slow down when the road is wet.',
};
const DAY = 480,
  open = (w) => !w.inside && !w.at && !w.shop && !w.drive && !(w.ride && w.ride.phase !== 'go') && !(w.down > 0);

export function soakStep(game, dt) {
  const s = game.state,
    you = s.player;
  if (brollyUp(game)) you.shade = s.t;
  const wet = game.weather().wet ?? 0;
  if (wet < .1) return;
  const mine = you.car && !((you.lv ?? 0) > 1) ? game.car(you.car) : null,
    sides = mine && throws(mine, wet);
  if (sides) drench(game, mine, sides);
  for (const c of s.traffic)
    if (Math.abs(c.x - you.x) + Math.abs(c.z - you.z) < 45 && c !== mine) {
      const w = throws(c, wet);
      if (w) passing(game, c, w);
    }
}
/** Your car. */
function drench(game, c, sides) {
  const s = game.state;
  let victim = null,
    hit = 0;
  for (const { id } of CAST) {
    const n = s.npcs[id];
    if (n.inside || n.riding || n.down > 0 || s.t - (n.soakedAt ?? -99) < 12 || !under(c, sides, n) || !sees(n, c)) continue;
    const m = s.minds[id],
      again = m.sore !== undefined && s.t - m.sore < DAY;
    n.soakedAt = m.sore = s.t;
    m.favour -= again ? 6 : 3;
    remember(s, id, 'soak');
    jump(n, c);
    if (!(n.chase > 0)) {
      n.path = null;
      n.goal = null;
    }
    n.chat = Math.max(n.chat ?? 0, .9);
    victim ??= id;
    hit++;
    game.emit('soaked', { id, again, say: SOAKED[temperOf(id)][again ? 1 : 0] });
  }
  for (const w of s.walkers ?? []) {
    if (!open(w) || s.t - (w.soakedAt ?? -99) < 12 || !under(c, sides, w) || !sees(w, c)) continue;
    w.soakedAt = s.t;
    jump(w, c);
    w.sit = null;
    w.path = null;
    w.goal = null;
    w.chat = .9;
    hit++;
    game.emit('walkerSoaked', { id: w.id, yours: true });
  }
  if (hit && s.t - (s.flags.splashAt ?? -99) > 60) {
    s.flags.splashAt = s.t;
    witness(game, 'splash', c, victim ? { victim } : {});
  } /* one drive past a queue is one story */
}
/** They jump back from the kerb and look at the car that did it. */
function jump(n, c) {
  const dx = n.x - c.x,
    dz = n.z - c.z,
    d = Math.hypot(dx, dz) || 1;
  n.a = Math.atan2(-dx, -dz);
  n.reel = { t: 0, len: .7, x: (dx / d) * .35, z: (dz / d) * .35, kind: 'bump' };
}
/** Somebody else's car: it soaks you, and passers-by, who have a word for the driver. It changes nobody's mind about anything. */
function passing(game, c, sides) {
  const s = game.state,
    you = s.player;
  if (
    !you.car &&
    !you.ride &&
    !you.hidden &&
    !you.room &&
    !you.home &&
    !((you.lv ?? 0) > 1) &&
    s.t - (you.soakedAt ?? -99) > 45 &&
    under(c, sides, you)
  ) {
    you.soakedAt = s.t;
    game.emit('youSoaked', { x: c.x, z: c.z });
  }
  for (const w of s.walkers ?? [])
    if (open(w) && s.t - (w.soakedAt ?? -99) > 60 && under(c, sides, w) && sees(w, c)) {
      w.soakedAt = s.t;
      if (dice(+w.id.slice(1), s.t | 0, 91) < .4) game.emit('walkerSoaked', { id: w.id, yours: false });
    }
}

/** Something to say sorry for: they were soaked by you within the day, and you have not said so yet. */
export const sore = (state, id) => state.minds[id].sore !== undefined && state.t - state.minds[id].sore < DAY;
/** The kind and the reasonable let it go, forget it, and stop telling people. The others heard you, and that is all. */
export function sorry(game, id) {
  const m = game.state.minds[id],
    how = temperOf(id),
    lets = how === 'kind' || how === 'plain';
  delete m.sore;
  m.favour += how === 'kind' ? 4 : how === 'plain' ? 3 : 1;
  if (lets) {
    m.past = (m.past ?? []).filter((e) => e.what !== 'soak');
    for (const b of Object.values(m.beliefs)) if (b.kind === 'splash' && b.src === 'saw') b.hushed = true;
  }
  return { text: SORRY[how], lets };
}

// ---- Your umbrella. ----
/** Whether it is up: you own one, have not put it away for good, it rains, and you are out in it with your hands free and not running. */
export function brollyUp(game) {
  const p = game.state.player;
  if (!p.keeps?.umbrella || p.brolly === false || (game.weather().rain ?? 0) < .18) return false;
  return (
    !p.swim &&
    !p.car &&
    !p.ride &&
    !p.room &&
    !p.home &&
    !p.hidden &&
    !p.sitting &&
    !p.booth &&
    !p.board &&
    !p.approach &&
    !p.fuel &&
    !p.cargo &&
    !p.basket &&
    !p.tray &&
    !p.snack &&
    !(p.can > 0) &&
    !p.move &&
    !inPark(p.x, p.z) &&
    Math.hypot(p.vx ?? 0, p.vz ?? 0) < 4.6
  );
}
/** Under it, only somebody close can say who it was: the rest saw a coat and an umbrella. */
export const shaded = (state) => state.t - (state.player.shade ?? -9) < 1.5;
