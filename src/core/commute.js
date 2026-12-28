// People who drive to work. A dozen of the passers-by own something on wheels: it stands at the kerb near their home at night,
// they walk to it in the morning, get in, drive across town like anybody else on the road, park near where they work, and come
// back to it in the evening. The car is a real one all day: you can take it from the kerb, or pull its owner out of it, and
// then they go to work on foot and have something to tell the others there. While it stands it is one of the cars (state.cars);
// while it is driven it is one of the traffic (state.traffic); it is the same car with the same name throughout.
// Two evenings in five they do not go straight home: they drive to the place they always go to, stay a few hours, and drive home.
// The tank goes down by what they drive; when it is low they turn in at a station on the way and fill it (forecourt.js).
// Everything here is decided without the story's dice.
import { DOORS as TOWN, PITCH, VENUES, NX, NZ, groundAt, route } from './city.js';
import { venueDoor } from './outings.js';
import { DIR, KERB_LANE, arms, dice } from './roads.js';
import { edgeBy, kerb, roads } from './keep.js';
import { TIME, spotAt } from './doors.js';
import { HANDLING, kindOf } from './fleet.js';
import { PUMPS, burns, fuelOf, level, tank, used } from './fuel.js';
import { STATIONS, bound, pullIn } from './forecourt.js';
import { ARMS } from './decks.js';
import { TWO } from './ride.js';
import { STANDING } from './standing.js';
import { LIST } from './homes.js';
import { CREW, SITE } from './crew.js';

/** Which passer-by drives what. None of them is one of the cab job's guests (the last eight) or lives in a house you can enter. */
export const DRIVERS = [
  [5, 'saloon', 'teal'],
  [8, 'scooter', 'cream'],
  [9, 'saloon', 'cream'],
  [11, 'roadbike', 'black'],
  [13, 'saloon', 'plum'],
  [16, 'bicycle', 'teal'],
  [20, 'pickup', 'white'],
  [25, 'pickup', 'orange'],
  [27, 'roadster', 'orange'],
  [33, 'sedan', 'black'],
  [35, 'saloon', 'white'],
  [36, 'scout', 'teal'],
];
export const carOf = (k) => `o${40 + k}`;
const BY_WALKER = new Map(DRIVERS.map(([k, kind, paint]) => [`b${k}`, { k, id: carOf(k), kind, paint }]));
export const driverOf = (id) => BY_WALKER.get(id) ?? null;
const OPEN = new Set(['market', 'lantern', 'ferry', 'yards', 'site']),
  near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const PLACE = { bank: { x: 336, z: 134.4 }, tyres: { x: 556, z: 178.4 }, yards: { x: 336, z: 222.4 }, site: SITE };
const doorOf = (id) => TOWN[id] ?? PLACE[id] ?? (VENUES[id] ? venueDoor(id) : null);

/** Where each of them goes of an evening, always the same place, and whether today is one of those evenings. */
const HAUNTS = ['bar', 'diner', 'catch', 'grand', 'lantern', 'cafe'];
export const hauntOf = (w, k) => {
  const o = doorOf(w.work),
    far = HAUNTS.filter((id) => {
      const d = doorOf(id);
      return d && id !== w.work && near(d, w.home) > 80 && near(d, w.home) < 260 && near(d, o) > 50 && near(d, o) < 190;
    }).sort((a, b) => near(doorOf(a), o) + near(doorOf(a), w.home) - near(doorOf(b), o) - near(doorOf(b), w.home));
  return far[Math.floor(dice(k, 11, 101) * Math.min(2, far.length))] ?? null;
};
export const goesOut = (k, day) => dice(k, day, 103) < .4;
const HOMEBY = (k, day) => 20.5 + dice(k, day, 105) * .9;

/** A place at the kerb for each of them at each end, and one near where they go of an evening: the nearest stretch with nobody parked, clear of doors, drives, pumps and the car park. */
let spots = null;
export function spotsOf(s) {
  if (spots) return spots;
  const taken = [...STANDING],
    all = []; /* not on top of your van, either */
  for (let i = 0; i <= NX; i++)
    for (let j = 0; j <= NZ; j++)
      for (let d = 0; d < 4; d++)
        if (arms(i, j)[d])
          for (let at = 14; at <= 30; at += 2) {
            const q = kerb({ i, j, d }, at);
            if (
              Object.values(TOWN).some((o) => near(o, q) < 6.5) ||
              PUMPS.some((o) => near(o, q) < 24) ||
              near({ x: ARMS.in.x0, z: ARMS.in.z0 }, q) < 16 ||
              LIST.some((h) => near(h.door, q) < 14)
            )
              continue;
            all.push({ i, j, d, at, ...q });
          }
  spots = {};
  for (const [k] of DRIVERS) {
    const w = s.walkers[k],
      ends = { home: w.home, work: doorOf(w.work) };
    spots[`b${k}`] = {};
    for (const end of ['home', 'work']) {
      const free = (q) =>
        !taken.some((o) => {
          const [dx, dz] = DIR[q.d],
            f = (o.x - q.x) * dx + (o.z - q.z) * dz,
            l = Math.abs((o.x - q.x) * dz - (o.z - q.z) * dx);
          return near(o, q) < 8 || (l < 2.6 && f < 0 && f > -17);
        }); /* room to swing in to the kerb behind whoever is parked before it */
      let best,
        d = Infinity;
      for (const q of all) {
        const e = near(q, ends[end]);
        if (e < d && free(q)) {
          best = q;
          d = e;
        }
      } /* the nearest first: whether it is free is the slow question, so only of one that would be the best yet */
      spots[`b${k}`][end] = best;
      taken.push(best);
    }
  }
  for (const [k] of DRIVERS) {
    const w = s.walkers[k],
      q = spots[`b${k}`],
      id = hauntOf(w, k),
      e = id && doorOf(id);
    if (!e) continue;
    const free = (c) =>
      !taken.some((o) => {
        const [dx, dz] = DIR[c.d],
          f = (o.x - c.x) * dx + (o.z - c.z) * dz,
          l = Math.abs((o.x - c.x) * dz - (o.z - c.z) * dx);
        return near(o, c) < 8 || (l < 2.6 && f < 0 && f > -17) || (l < 2.6 && f > 0 && f < 17);
      });
    let best,
      d = Infinity;
    for (const c of all) {
      const m = near(c, e);
      if (m < d && free(c)) {
        best = c;
        d = m;
      }
    }
    q.out = best;
    taken.push(best);
  } /* after everybody's place at home and at work, so those are where they always were */
  return spots;
}
/** Whether a stretch of kerb is where one of them parks, so that no passing driver pulls in there. */
export const theirs = (s, x, z) =>
  !!s.walkers &&
  Object.values(spotsOf(s)).some(
    (q) => near(q.home, { x, z }) < 7 || near(q.work, { x, z }) < 7 || (q.out && near(q.out, { x, z }) < 7),
  );

const ENDS = ['home', 'work', 'out'],
  LOW = .35; // LOW: how full a tank is when they think of filling it
const fresh = (o, q) => ({
  id: o.id,
  kind: o.kind,
  x: q.x,
  z: q.z,
  a: q.a,
  v: 0,
  paint: o.paint,
  owner: 'stranger',
  taken: false,
});
const about = (s, id) => s.cars.find((c) => c.id === id) ?? s.traffic.find((c) => c.id === id);
const clearOf = (s, q, id) => ![...s.cars, ...s.traffic].some((c) => c.id !== id && near(c, q) < 6.5);
/** Gives them their cars: in a new game, and in one saved before they had any. */
export function garage(s) {
  for (const id of Object.keys(CREW)) {
    const w = s.walkers[+id.slice(1)];
    if (w && w.work !== 'site') w.work = 'site';
  } /* a game saved before the building site had a crew */
  const at = spotsOf(s);
  for (const o of BY_WALKER.values()) if (!about(s, o.id) && !s.robbed?.[o.id]) s.cars.push(fresh(o, at[`b${o.k}`].home));
}

/** In the small hours a car that was taken, smashed or left somewhere is back at its owner's kerb, mended, if you are not in it or by it. */
export function overnight(game) {
  const s = game.state,
    day = game.day(),
    h = game.hour();
  if (h < 2.5 || h > 5.5 || s.garaged === day) return;
  let all = true;
  const you = s.player;
  for (const o of BY_WALKER.values()) {
    const w = s.walkers[o.k],
      q = spotsOf(s)[w.id].home,
      c = s.cars.find((e) => e.id === o.id);
    if (w.drive || s.traffic.some((t) => t.id === o.id)) {
      all = false;
      continue;
    }
    if (c && !c.taken && !c.damage && !c.over && near(c, q) < 2) continue;
    if (you.car === o.id || (c && near(c, you) < 60) || near(q, you) < 50 || !clearOf(s, q, o.id)) {
      all = false;
      continue;
    }
    if (c) s.cars.splice(s.cars.indexOf(c), 1);
    if (s.robbed) delete s.robbed[o.id];
    s.cars.push(fresh(o, q));
  }
  if (all) s.garaged = day;
}

/** What somebody with a car wants, instead of walking all the way: to get to it first. `want` is what walkers.js planned. */
export function byCar(game, w, want) {
  const o = driverOf(w.id);
  if (!o || w.drive || w.hired) return want;
  const s = game.state,
    hour = game.hour(),
    day = game.day(),
    at0 = spotsOf(s)[w.id];
  let to = want.key === 'home' ? 'home' : want.key === w.work ? 'work' : null;
  if (hour >= 16.4 + dice(o.k, day, 83) * 1.4 && hour < 22 && near(w, w.home) > 45)
    to = 'home'; /* the day's work done, they drive home first, whatever they mean to do with the evening */
  if (
    hour > 7 &&
    hour < 16 &&
    want.key !== w.work &&
    want.key !== 'home' &&
    near(w, at0.work) < 60 &&
    want.to &&
    near(want.to, at0.work) > 55
  )
    return byCar(game, w, {
      to: doorOf(w.work),
      key: w.work,
      inside: !OPEN.has(w.work),
    }); /* no errand so far from work that the day is gone */
  if (hour >= 5.4 + dice(o.k, day, 87) * 1.3 && hour < 9 && want.key === 'home' && dice(o.k, day, 3) >= .2) to = 'work';
  if (!to) return want; /* and set off in time to be there when it opens (not on a day they stay at home) */
  if (to === 'home' && w.evening !== day && hour >= 16.4 && hour < 18.6 && near(w, w.home) > 45 && at0.out && goesOut(o.k, day)) {
    if (w.onfoot === `${day}:out`) w.evening = day;
    else to = 'out';
  } /* not home yet: out for the evening */
  if (w.evening === day && w.atout) {
    const id = hauntOf(w, o.k);
    if (hour < HOMEBY(o.k, day) && hour > 12) return { to: doorOf(id), key: id, inside: !OPEN.has(id), haunt: true };
    to = 'home';
    w.stay = Math.min(w.stay, 1);
  }
  if (w.onfoot === `${game.day()}:${to}`) return want; /* it was gone, or there was no getting to it: on foot this time */
  const c = s.cars.find((q) => q.id === o.id),
    at = spotsOf(s)[w.id],
    from = c && ENDS.find((e) => e !== to && at[e] && near(c, at[e]) <= 2.5);
  if (
    !c ||
    !from ||
    c.taken ||
    c.over ||
    s.player.car === c.id ||
    (c.damage ?? 0) >= 85 ||
    near(w, c) > 90 ||
    near(w, at[to]) < 45
  )
    return want;
  return { to: spotAt(c, 1), key: `car${to}`, car: c.id, end: to };
}
/** The last few steps to the driver's door: along the pavement to the front of the car, round it, and to the handle. */
export function approach(game, w, want, off = null) {
  const c = game.state.cars.find((q) => q.id === want.car),
    H = HANDLING[kindOf(c)] ?? HANDLING.saloon,
    x = H.width / 2 + .65,
    z = H.length / 2 + .75,
    at = (u, v) => ({ x: c.x + Math.cos(c.a) * u + Math.sin(c.a) * v, z: c.z - Math.sin(c.a) * u + Math.cos(c.a) * v }),
    kerbside = at(-(x + .5), z);
  return [...(off ?? []), ...route(off ? off[off.length - 1] : w, kerbside), at(x, z), { ...want.to }];
}
/** The same way back to the pavement, from the door they got out by. */
const leave = (c) => {
  const H = HANDLING[kindOf(c)] ?? HANDLING.saloon,
    x = H.width / 2 + .65,
    z = H.length / 2 + .75,
    at = (u, v) => ({ x: c.x + Math.cos(c.a) * u + Math.sin(c.a) * v, z: c.z - Math.sin(c.a) * u + Math.cos(c.a) * v });
  return [at(x, z), at(-(x + .5), z)];
};

/** At the car: in, if it is still there and theirs to take. */
export function atCar(game, w, want) {
  const s = game.state,
    c = s.cars.find((q) => q.id === want.car),
    foot = () => {
      w.onfoot = `${game.day()}:${want.end}`;
      w.goal = null;
      w.path = null;
      w.stay = 0;
    };
  if (!c || c.taken || s.player.car === c.id || c.over) {
    foot();
    w.stare = 2.5;
    w.from = null;
    game.emit('cargone', { id: w.id, voice: w.voice, kind: BY_WALKER.get(w.id)?.kind, x: w.x, z: w.z });
    return;
  }
  if (near(w, spotAt(c, 1)) > 1.4) {
    foot();
    return;
  }
  Object.assign(w, {
    drive: { phase: 'in', car: c.id, to: want.end, t: 0 },
    inside: true,
    path: null,
    goal: 'drive',
    sit: null,
    stay: 0,
    x: spotAt(c, 1).x,
    z: spotAt(c, 1).z,
  });
}

const isTwo = (c) => TWO.has(kindOf(c)),
  inTime = (c) => (isTwo(c) ? TIME.mount : TIME.in),
  outTime = (c) => (isTwo(c) ? TIME.dismount : TIME.out);
/** A step of somebody getting in, driving or getting out. True while it lasts: nothing else in walkers.js applies to them. */
export function driving(game, w, dt) {
  const s = game.state,
    D = w.drive;
  if (!D) return false;
  const c = s.cars.find((q) => q.id === D.car),
    t = s.traffic.find((q) => q.id === D.car);
  D.t += dt;
  w.inside = true;
  w.moving = false;
  const lost = () => {
    w.drive = null;
    w.goal = null;
    w.path = null;
    w.stay = 0;
    w.inside = false;
    w.onfoot = `${game.day()}:${D.to}`;
  };
  if (D.phase === 'in') {
    if (!c || s.player.car === c.id) {
      lost();
      w.stare = 3;
      w.from = { x: s.player.x, z: s.player.z };
      return true;
    }
    if (D.t >= inTime(c)) {
      if (!start(game, w, c)) {
        D.phase = 'out';
        D.t = 0;
        D.stuck = true;
      }
    }
    return true;
  }
  if (D.phase === 'road') {
    if (!t) {
      if (w.held) return true;
      lost();
      return true;
    } /* pulled out of it (game.enter sets `held` until they are on their feet) */
    w.x = t.x;
    w.z = t.z;
    w.a = t.a;
    const q = t.commute;
    if (t.wreck) {
      if (Math.abs(t.v) < .3 && Math.abs(t.w ?? 0) < .2 && t.wreckT > 1.5) {
        park(s, t);
        s.cars.at(-1).damage = Math.max(60, t.damage ?? 0);
        if (t.roll) {
          s.cars.at(-1).roll = t.roll;
        }
        const p = spotAt(t, 1);
        Object.assign(w, p);
        lost();
        w.stare = 4;
        w.from = { x: t.x, z: t.z };
      }
      return true;
    }
    D.fill = !!t.park?.out;
    if (!q.there && !t.fill && D.t > 240) {
      const e = spotsOf(s)[w.id][D.to],
        you = s.player;
      if (near(t, you) > 60 && near(e, you) > 60 && clearOf(s, e, t.id)) {
        Object.assign(t, { x: e.x, z: e.z, a: e.a, v: 0 });
        q.there = true;
      }
    } /* four minutes in a jam, and you nowhere near: they found another way */
    if (t.park && t.park.left == null && t.v < .05) {
      if ((D.wait = (D.wait ?? 0) + dt) > 25) q.there = true;
    } else D.wait = 0; /* somebody has left something in the way: here will do */
    if (q.there && Math.abs(t.v) < .1) {
      if (burns(t))
        t.fuel = Math.max(
          tank(t) * (isTwo(t) ? .3 : .08),
          /* a two-wheeler is topped up where you do not see it: nobody can fill one at these pumps but you */ fuelOf(t) -
            used(t, D.t),
        );
      park(s, t);
      D.phase = 'out';
      D.t = 0;
    }
    return true;
  }
  if (!c) {
    lost();
    return true;
  }
  {
    const p = spotAt(c, 1);
    w.x = p.x;
    w.z = p.z;
  }
  if (D.t < outTime(c)) return true;
  const p = spotAt(c, 1);
  Object.assign(w, { x: p.x, z: p.z, a: c.a, drive: null, inside: false, goal: null, path: null, stay: 0, after: leave(c) });
  if (D.stuck) w.onfoot = `${game.day()}:${D.to}`;
  else if (D.to === 'out') {
    w.evening = game.day();
    w.atout = true;
  } else w.atout = false;
  return true;
}
/** By way of the pumps: the shorter of the two stations, if it is not far out of the way. */
function byPump(s, from, to, direct) {
  let best = null;
  STATIONS.forEach((st, n) => {
    if (st.park || bound(s, n)) return;
    const a = roads(from, { i: st.i, j: st.j, d: 2 }),
      b = a && roads({ i: st.end.i, j: st.end.j, d: st.end.d }, to);
    if (!b || a.length < 2 || b.length < 2 || a.length + b.length > direct + 9) return;
    if (!best || a.length + b.length < best.len) best = { n, len: a.length + b.length, a, b };
  });
  return best;
}
/** On the street in front of the station: in, if the pump is free; if not, on to where they were going, and another day. */
export function fillUp(game, c) {
  const { n, then } = c.commute.petrol,
    D = game.state.walkers.find((w) => w.id === c.commute.who)?.drive;
  c.commute.petrol = null;
  if (pullIn(game, c, n)) {
    c.route = then;
    return;
  }
  const to = D && spotsOf(game.state)[c.commute.who][D.to];
  c.route = ((to && roads({ i: c.i, j: c.j, d: c.d }, to)) || []).slice(1).map((e) => e.d);
}
/** From the cars at the kerb into the traffic, with the way there worked out. */
function start(game, w, c) {
  const s = game.state,
    D = w.drive,
    at = spotsOf(s)[w.id],
    from = at[ENDS.find((e) => e !== D.to && at[e] && near(c, at[e]) <= 4)],
    to = at[D.to];
  if (!from) return false;
  const way = roads({ i: from.i, j: from.j, d: from.d }, to);
  if (!way) return false;
  const stop =
      burns(c) && !isTwo(c) && level(c) < LOW && game.hour() < 19
        ? byPump(s, { i: from.i, j: from.j, d: from.d }, to, way.length)
        : null,
    u = (c.x - (from.i * PITCH + 6)) * DIR[from.d][0] + (c.z - (from.j * PITCH + 6)) * DIR[from.d][1];
  s.cars.splice(s.cars.indexOf(c), 1);
  s.traffic.push({
    id: c.id,
    kind: c.kind,
    paint: c.paint,
    damage: c.damage ?? 0,
    ...(c.dents ? { dents: c.dents } : {}),
    ...(c.doors ? { doors: c.doors } : {}),
    ...(c.fuel != null ? { fuel: c.fuel } : {}),
    i: from.i,
    j: from.j,
    d: from.d,
    u,
    x: c.x,
    z: c.z,
    a: c.a,
    v: 0,
    lat: KERB_LANE,
    n: 0,
    route: (stop?.a ?? way).slice(1).map((e) => e.d),
    commute: { who: w.id, spot: to.at, ...(stop ? { petrol: { n: stop.n, then: stop.b.slice(1).map((e) => e.d) } } : {}) },
    park: { at: u, stay: 0, left: .4 },
  });
  D.phase = 'road';
  D.t = 0;
  return true;
}
/** And back: a car at the kerb like any other. */
function park(s, t) {
  s.traffic.splice(s.traffic.indexOf(t), 1);
  s.cars.push({
    id: t.id,
    kind: t.kind,
    x: t.x,
    z: t.z,
    a: t.a,
    v: 0,
    paint: t.paint,
    owner: 'stranger',
    taken: false,
    damage: t.damage ?? 0,
    ...(t.dents ? { dents: t.dents } : {}),
    ...(t.doors ? { doors: t.doors } : {}),
    ...(t.fuel != null ? { fuel: t.fuel } : {}),
  });
}
/** You pulled one of them out of their car: they are the motorist on the ground (motorists.js) till that is over, then walk home. */
export function hauledOut(game, t, m) {
  const s = game.state,
    w = s.walkers.find((q) => q.id === t.commute.who);
  (s.robbed ??= {})[t.id] = s.t;
  if (!w) return;
  m.model = w.model;
  m.voice = w.voice;
  m.who = w.id;
  w.held = m.id;
}
export function letGo(s) {
  for (const w of s.walkers ?? [])
    if (w.held && !s.motorists?.some((m) => m.id === w.held)) {
      w.held = null;
      w.drive = null;
      w.inside = true;
      w.x = w.home.x;
      w.z = w.home.z;
      w.goal = 'home';
      w.path = null;
      w.stay = 40;
    }
}

/** How much of the town's ordinary traffic is out at each hour: two in the morning is not five in the afternoon. */
const FLOW = [
  [0, .4],
  [2, .26],
  [5, .3],
  [6.5, .75],
  [8, 1],
  [9.5, 1],
  [11, .8],
  [12.5, .92],
  [15, .82],
  [16.5, 1],
  [18.5, 1],
  [20.5, .72],
  [22.5, .5],
  [24, .4],
];
export function flow(hour) {
  const h = hour % 24,
    k = FLOW.findIndex((q) => q[0] > h),
    [a, x] = FLOW[k - 1],
    [b, y] = FLOW[k];
  return x + ((y - x) * (h - a)) / (b - a);
}
/** Where a car stands in the queue to go home: the cab, the patrol car and the ambulance are out at all hours. */
export const rank = (n) => (n === 12 || n === 15 || n === 17 ? 0 : .05 + .95 * dice(n, 7, 91));
/** Cars whose drivers have gone in for the night leave the road, one at a time and well out of your sight; game.refill brings each back at its hour. */
export function thin(game) {
  const s = game.state,
    now = flow(game.hour()),
    you = s.player;
  if (now >= 1) return;
  for (const c of s.traffic) {
    const n = +c.id.slice(1);
    if (
      c.id[0] !== 't' ||
      rank(n) <= now ||
      c.bring ||
      c.park ||
      c.fill ||
      c.call > 0 ||
      c.wreck ||
      c.broke ||
      c.u > 12 ||
      near(c, you) < 110
    )
      continue;
    let h = 0;
    while (h < 24 && flow(game.hour() + h) < rank(n)) h += .25;
    s.traffic.splice(s.traffic.indexOf(c), 1);
    (s.respawn ??= []).push({ n, at: s.t + h * game.HOUR });
    return;
  }
}
