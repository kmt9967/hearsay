// People out for a walk wherever you happen to be. The regulars of walkers.js have homes and jobs all over a town of 78 blocks,
// which left half the streets with nobody in sight. These come round a corner you cannot see, walk through, sit down on a bench,
// stop a while, and leave the way they came: never from thin air, never into it. While they are out they are passers-by like the
// rest (walkers.js moves them): they wait to cross, get out of the way of cars, stare, run, and tell what they saw.
import { dice } from './roads.js';
import { DOORS, EAST, EDGES, NODES, OPEN_EAST, PLACES, blockRect, collide, groundAt, walled } from './city.js';
import { seatOf, seatsAt } from './seats.js';
import { BAY, depthAt } from './bay.js';

export const LOCALS = 42,
  NEAR = 22,
  FAR = 85,
  GONE = 100,
  EVERY = .4;
/** How many are about you at each hour of the day. */
export const BUSY = [4, 2, 1, 1, 1, 3, 8, 18, 25, 25, 26, 29, 33, 32, 28, 28, 30, 33, 32, 27, 21, 15, 10, 6];
const OPEN = [
  ...Object.values(PLACES)
    .filter((p) => p.kind === 'park' || p.kind === 'plaza')
    .map((p) => p.at),
  [3, 1],
  ...Object.entries(EAST)
    .filter(([, k]) => ['park', 'square', 'beach'].includes(k))
    .map(([at]) => at.split(',').map(Number)),
];
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** To whom somebody carries what they saw: where the people with minds of their own are found. */
const TELL = ['cafe', 'market', 'bar', 'press', 'council'];

/** They follow the regulars in the list, all of them away to begin with. */
export function newLocals(from, models, women) {
  return Array.from({ length: LOCALS }, (_, j) => {
    const k = from + j,
      model = models[(j * 7 + 3) % models.length];
    return {
      id: `b${k}`,
      local: true,
      model,
      voice: women.has(model) ? (k % 3 ? 's2' : 's4') : k % 3 ? 's1' : 's3',
      pace: 1 + dice(k, 2, 9) * .6,
      home: { x: 0, z: 0 },
      work: `out${k}`,
      lap: 0,
      x: 0,
      z: 0,
      a: 0,
      goal: null,
      path: null,
      inside: true,
      wait: 0,
      sit: null,
      chat: 0,
      stare: 0,
      flee: 0,
      down: 0,
      reel: null,
      bumps: 0,
      saw: null,
      moving: false,
    };
  });
}

/** The same place, also in a town that was saved and opened again. */
const same = (a, b) => !!a && !!b && a.x === b.x && a.z === b.z;
const hourOf = (s) => (s.t / 20) % 24; /* twenty seconds of play an hour (HOUR in game.js, which reads this file) */
/** Nobody is on it or on the way to it, you included. */
const free = (s, b, but) =>
  !s.walkers.some((o) => o !== but && (same(o.way?.sit, b) || (o.sit && far(o.sit, seatOf(b)) < (b.side ? .1 : 1.5)))) &&
  !(s.player.sitting && far(s.player.sitting, b) < 1.2);
/** Out of sight of you: something solid in between, or too far to make out. */
const unseen = (you, p) => far(you, p) > 150 || walled(you, p, 0);
/** The water's edge, ankle-deep: on a dry day with the sea quiet, people take their walk through it. */
export const ANKLE = 295.4,
  fine = (w, hour) => hour >= 8.5 && hour < 19.5 && (w.rain ?? 0) < .1 && (w.fog ?? 0) < .4 && (w.sea ?? .2) < .5;
const beside = (p) => p.x > BAY.x0 && p.x < BAY.x1 && p.z > BAY.z0 - 50,
  edge = (w, k, x) => ({
    to: { x: Math.max(BAY.x0 + 4, Math.min(BAY.x1 - 4, x)), z: ANKLE + (dice(k, w.lap, 223) - .5) * 1.8 },
    key: `sea${w.lap}`,
    paddle: true,
    exact: true,
    stroll: true,
  });
/** Where to next: a corner some way on, now and then a bench; somebody with something to tell goes where there are people to tell it to. */
function onward(w, k, s, rain, sky) {
  w.meet = null;
  const r = (n) => dice(k, w.lap, n);
  if (
    sky &&
    !w.saw &&
    beside(w) &&
    fine(sky, hourOf(s)) &&
    (w.paddles ?? 0) < 4 &&
    r(211) < (depthAt(w.x, w.z) > 0 ? .6 : .3)
  ) {
    w.paddles = (w.paddles ?? 0) + 1;
    return edge(w, k, w.x + (r(227) < .5 ? -1 : 1) * (6 + r(229) * 16));
  }
  if (w.saw && r(151) < .35) {
    const id = [...TELL].sort((a, b) => far(DOORS[a], w) - far(DOORS[b], w))[0];
    if (far(DOORS[id], w) > 3) return { to: DOORS[id], key: `tell${w.lap}`, stroll: true };
  }
  if (rain < .2 && r(101) < .3) {
    const b = seatsAt(hourOf(s)).filter((q) => far(q, w) < 45 && free(s, q, w));
    if (b.length) {
      const q = b[Math.floor(r(103) * b.length)];
      return { to: q, key: `sit${w.lap}`, sit: q, stroll: true };
    }
  }
  const you = s.player,
    all = NODES.filter((n) => far(n, w) > 25 && far(n, w) < 80),
    by = r(109) < .8 ? all.filter((n) => far(n, you) < 38) : [],
    list = by.length ? by : all,
    n = /* most keep to the streets round here; the rest go on their way */ list[Math.floor(r(107) * list.length)] ?? NODES[0];
  return { to: { x: n.x, z: n.z }, key: `way${w.lap}`, stroll: true };
}

/** Where somebody may step into the picture: the corners, and two places along each side of a block where nothing stands in the way. */
let spots = null;
const spotsOf = () =>
  (spots ??= [
    ...NODES,
    ...EDGES.flatMap(([a, b]) => {
      const A = NODES[a],
        B = NODES[b];
      return far(A, B) < 20 ? [] : [1 / 3, 2 / 3].map((f) => ({ x: A.x + (B.x - A.x) * f, z: A.z + (B.z - A.z) * f }));
    }),
  ].filter((p) => {
    const q = { x: p.x, z: p.z };
    collide(q, .5);
    return far(p, q) < .01 && groundAt(p.x, p.z) > .07;
  }));

/** Where two or three stop for a talk: on the open ground of the gardens, the market, the square, the court, the park and the beach, and in twos along the pavements. */
let meets = null;
const clear = (p, r) => {
  const q = { x: p.x, z: p.z };
  collide(q, r);
  return far(p, q) < .01 && groundAt(p.x, p.z) > .07;
};
export const meetsOf = () =>
  (meets ??= [
    ...OPEN.flatMap(([i, j]) => {
      const b = blockRect(i, j),
        out = [];
      for (let x = b.x0 + 3.5; x < b.x1 - 3; x += 6)
        for (let z = b.z0 + 3.5; z < b.z1 - 3; z += 6) {
          const p = { x, z, n: 3 };
          if (clear(p, 1.6) && NODES.some((q) => far(p, q) < 30 && !walled(q, p))) out.push(p);
        }
      return out;
    }),
    ...EDGES.flatMap(([a, b]) => {
      const A = NODES[a],
        B = NODES[b];
      return far(A, B) < 20
        ? []
        : [.22, .5, .78].map((f) => ({
            x: A.x + (B.x - A.x) * f,
            z: A.z + (B.z - A.z) * f,
            n: 2,
            a: Math.atan2(B.x - A.x, B.z - A.z),
          }));
    }).filter((p) => clear(p, 1)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ({
      x: BAY.x0 + 14 + k * 23,
      z: ANKLE,
      n: 2,
      a: Math.PI / 2,
      sea: true,
    })) /* two in the water to their ankles, talking */,
  ]);
/** The place of one of them in the ring: [x, z, facing the middle]. */
const ringAt = (m, seat) => {
  const a = (m.a ?? 0) + (seat * Math.PI * 2) / m.n,
    r = m.n === 2 ? .5 : .72;
  return { x: m.x + Math.sin(a) * r, z: m.z + Math.cos(a) * r, a: a + Math.PI };
};
/** Friends who meet: they come from different corners, or, where you cannot see it happen, are already there. */
function company(s, away, turn, cut, about, most, sky) {
  const you = s.player,
    M = meetsOf(),
    taken = new Set(s.walkers.filter((w) => w.meet).map((w) => w.meet.i)),
    near = M.map((m, i) => ({ m, i, d: far(m, you) })).filter(
      (q) => (!q.m.sea || fine(sky, hourOf(s))) && q.d > 5 && q.d < 38 && !taken.has(q.i) && !about.some((o) => far(o, q.m) < 3),
    );
  if (!near.length) return 0;
  const wet = near.filter((q) => q.m.sea),
    open = near.filter((q) => q.m.n > 2),
    list =
      wet.length && dice(turn, about.length, 251) < .28 ? wet : open.length && dice(turn, about.length, 157) < .7 ? open : near,
    { m, i } = list[Math.floor(dice(turn, about.length, 163) * list.length)],
    n = Math.min(m.n, most, away.length),
    there = cut || Array.from({ length: n }, (_, q) => ringAt(m, q)).every((p) => unseen(you, p));
  if (n < 2) return 0;
  const looks = new Set();
  for (let seat = 0; seat < n; seat++) {
    const like = (q) =>
        (looks.has(s.walkers[q].model) ? 99 : 0) + about.filter((o) => far(o, m) < 24 && o.model === s.walkers[q].model).length,
      k = away.sort((a, b) => like(a) - like(b)).shift(),
      w = s.walkers[k],
      p = ringAt(m, seat);
    looks.add(w.model);
    const from = there
      ? p
      : spotsOf()
          .filter((q) => {
            const d = far(q, you);
            return d > NEAR && d < FAR && unseen(you, q);
          })
          .sort((a, b) => far(a, m) - far(b, m))[seat * 3];
    if (!from) {
      away.push(k);
      continue;
    }
    w.lap++;
    Object.assign(w, {
      inside: false,
      x: from.x,
      z: from.z,
      a: p.a,
      goal: null,
      path: null,
      stay: 0,
      leg: null,
      stall: 0,
      skirt: 0,
      meet: { i, seat },
      with: null,
    });
    w.way = { to: { x: p.x, z: p.z }, key: `meet${w.lap}`, meet: true, exact: true, stroll: true };
    if (there) paused(w);
    about.push(w);
  }
  return n;
}

/** One of those away comes out at one of these places. */
function comeOut(s, k, at, turn, rain, sky) {
  const w = s.walkers[k],
    you = s.player,
    seats = rain < .2 && dice(k, turn, 139) < .22 ? seatsAt(hourOf(s)).filter((b) => far(b, you) < 45 && free(s, b)) : [],
    seat = seats[Math.floor(dice(k, turn, 149) * seats.length)]; /* one in five comes out to sit down */
  const by = NODES.filter((n) => far(n, you) < 32 && far(n, at) > 20),
    to = by[Math.floor(dice(k, turn, 131) * by.length)];
  w.lap++;
  Object.assign(w, {
    inside: false,
    x: at.x,
    z: at.z,
    a: to ? Math.atan2(to.x - at.x, to.z - at.z) : 0,
    goal: null,
    path: null,
    stay: 0,
    leg: null,
    stall: 0,
    skirt: 0,
  });
  w.way =
    beside(you) && fine(sky, hourOf(s)) && dice(k, turn, 233) < .18
      ? ((w.paddles = 1), edge(w, k, you.x + (dice(k, turn, 239) - .5) * 50))
      : seat
        ? { to: seat, key: `sit${w.lap}`, sit: seat, stroll: true }
        : to
          ? { to: { x: to.x, z: to.z }, key: `way${w.lap}`, stroll: true }
          : onward(w, k, s, rain, sky);
}
const goAway = (w) =>
  Object.assign(w, {
    inside: true,
    path: null,
    goal: null,
    way: null,
    sit: null,
    stay: 0,
    chat: 0,
    stare: 0,
    flee: 0,
    want: null,
    bumps: 0,
    rise: 0,
    meet: null,
    met: false,
    with: null,
    paddles: 0,
  });

/** Who comes and who has gone. The clock is their own, so nobody else's dice are touched. The streets ahead are filled before you turn into them;
 *  after a jump (a new game, a night's sleep, the wardens' door) the picture is cut, and they are simply there. */
export function comeAndGo(game, dt) {
  const s = game.state,
    you = s.player;
  s.strollClock = (s.strollClock ?? 0) - dt;
  if (s.strollClock > 0) return;
  s.strollClock = EVERY;
  const sky = game.weather(),
    rain = sky.rain ?? 0,
    turn = Math.floor(s.t / EVERY);
  const was = s.strolled,
    mx = was ? you.x - was.x : 0,
    mz = was ? you.z - was.z : 0,
    step = Math.hypot(mx, mz),
    cut = !was || step > 30 || Math.abs(s.t - was.t) > 5;
  s.strolled = { x: you.x, z: you.z, t: s.t };
  let out = 0;
  const away = [];
  s.walkers.forEach((w, k) => {
    if (!w.local) return;
    if (w.inside) {
      away.push(k);
      return;
    }
    const d = far(w, you),
      stays = w.saw || w.down > 0 || w.held;
    if (d > GONE && !stays && (cut || unseen(you, w))) {
      goAway(w);
      away.push(k);
      return;
    }
    if (d < GONE) out++;
    if (w.meet && w.chat > 0) {
      const mate = s.walkers.find((o) => o !== w && o.meet?.i === w.meet.i && o.chat > 0);
      if (mate) w.met = true;
      else if (w.met) w.chat = Math.min(w.chat, 2);
      w.with = mate?.id ?? null;
      if (rain > .3) w.chat = Math.min(w.chat, 1);
    } /* the last one left goes too */
    if (!w.way && !(w.stay > 0) && !(w.chat > 0)) w.way = onward(w, k, s, rain, sky);
  });
  let need = Math.round(BUSY[Math.floor(game.hour()) % 24] * (rain > .45 ? .5 : rain > .18 ? .75 : 1)) - out;
  if (need <= 0 || !away.length || you.z < -40) return;
  const about = s.walkers.filter((w) => !w.inside && far(w, you) < GONE),
    ahead = (p) => (step > .8 ? ((p.x - you.x) * mx + (p.z - you.z) * mz) / (step * far(p, you)) : 0);
  let free = spotsOf().filter((p) => {
    const d = far(p, you);
    return (
      d > (cut ? 7 : NEAR) &&
      d < (cut ? 60 : FAR) &&
      (cut || (ahead(p) > -.3 && unseen(you, p))) &&
      !about.some((o) => far(o, p) < 6)
    );
  });
  for (let n = cut ? need : Math.min(need, 3); n > 0 && free.length && away.length; n--) {
    if (rain < .2 && n > 1 && dice(turn, n, 167) < .3) {
      const came = company(
        s,
        away.sort((a, b) => dice(a, turn, 113) - dice(b, turn, 113)),
        turn,
        cut,
        about,
        n,
        sky,
      );
      if (came) {
        n -= came - 1;
        continue;
      }
    }
    const alike = (k) => about.filter((w) => w.model === s.walkers[k].model).length,
      k = away.sort((a, b) => alike(a) - alike(b) || dice(a, turn, 113) - dice(b, turn, 113)).shift(),
      at = free[Math.floor(dice(k, turn, 127) * free.length)]; /* somebody unlike the people already there */
    comeOut(s, k, at, turn, rain, sky);
    about.push(s.walkers[k]);
    free = free.filter((p) => far(p, at) > 6);
  }
}

/** What one of them wants now, in the words of walkers.js. */
export const outing = (w) => w.way ?? { to: { x: w.x, z: w.z }, key: w.goal ?? 'here', stroll: true };
/** Got there: a pause, long on a bench, often none at a corner. */
export function paused(w) {
  const r = dice(+w.id.slice(1), w.lap, 137);
  w.lap++;
  if (w.way?.meet && w.meet) {
    const p = ringAt(meetsOf()[w.meet.i], w.meet.seat);
    Object.assign(w, { x: p.x, z: p.z, a: p.a, chat: 30 + r * 45, stay: 0, met: false, path: null, way: null });
    return;
  }
  if (w.way?.paddle) {
    w.stay = 8 + r * 22;
    w.a = (dice(+w.id.slice(1), w.lap, 241) - .5) * 1.4;
    w.way = null;
    return;
  } /* looking out to sea */
  w.stay = groundAt(w.x, w.z) < .07 ? .1 : w.way?.sit ? 20 + r * 45 : r < .6 ? .1 : 3 + r * 9;
  w.way = null;
}
