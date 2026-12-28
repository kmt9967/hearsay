// The town bus. Four buses go round one loop, two each way: along Main Street, the Avenue and the Strip, and along the road by the
// yards, the works and the garage. Passers-by with a long way to go walk to the nearest stop, wait there, get on when a bus
// comes, sit down, and get off where they are going. You can too, for a crown. A stop where nobody waits is driven past.
// A bus is one of the traffic (traffic.js) that keeps to its route and pulls in at its stops. Whoever is on it sees what
// happens in the street outside, and tells whoever sits near them (atwork.js), so news travels by bus.
// Everything here is decided by traffic's own dice, never the story's.
import { PITCH, collide } from './city.js';
import { DIR, LANE, dice } from './roads.js';

/** The loop, a street at a time: clockwise (the first line) and the other way round (the second). */
const I0 = 1,
  I1 = 11,
  J0 = 3,
  J1 = 5,
  cw = [],
  cc = [];
for (let i = I0; i < I1; i++) cw.push({ i, j: J0, d: 0 });
for (let j = J0; j < J1; j++) cw.push({ i: I1, j, d: 1 });
for (let i = I1; i > I0; i--) cw.push({ i, j: J1, d: 2 });
for (let j = J1; j > J0; j--) cw.push({ i: I0, j, d: 3 });
for (let i = I0; i < I1; i++) cc.push({ i, j: J1, d: 0 });
for (let j = J1; j > J0; j--) cc.push({ i: I1, j, d: 3 });
for (let i = I1; i > I0; i--) cc.push({ i, j: J0, d: 2 });
for (let j = J0; j < J1; j++) cc.push({ i: I0, j, d: 1 });
export const LINES = [cw, cc],
  N = cw.length,
  ROUND = N * PITCH,
  BUS_LANE = 2.5,
  FARE = 1;
/** Where the bus stands: which line, on which street of the loop and how far along it (its middle). */
export const STOPS = [
  ['Gull Market', 0, 3, 3, 0, 18],
  ["Dr. Osei's Clinic", 0, 5, 3, 0, 28],
  ['the Square', 0, 8, 3, 0, 29],
  ['the Strip', 0, 10, 3, 0, 28],
  ['the Beach', 0, 11, 5, 2, 22],
  ['the Yards', 0, 9, 5, 2, 22],
  ['the Cable Works', 0, 5, 5, 2, 22],
  ["Bram's Garage", 0, 2, 5, 2, 15],
  ["Bram's Garage", 1, 1, 5, 0, 22],
  ['the Cable Works', 1, 5, 5, 0, 22],
  ['the Yards', 1, 8, 5, 0, 18],
  ['the Beach', 1, 11, 5, 3, 18],
  ['the Strip', 1, 11, 3, 2, 22],
  ['the Square', 1, 9, 3, 2, 18],
  ['the Warden Post', 1, 5, 3, 2, 28],
  ['Gull Market', 1, 4, 3, 2, 19],
  ['the SHOP', 1, 1, 3, 1, 18],
].map(([name, line, i, j, d, at], n) => {
  const [dx, dz] = DIR[d],
    P = (u, l) => ({ x: i * PITCH + 6 + dx * u - dz * l, z: j * PITCH + 6 + dz * u + dx * l }),
    leg = LINES[line].findIndex((q) => q.i === i && q.j === j && q.d === d);
  return {
    n,
    name,
    line,
    i,
    j,
    d,
    at,
    leg,
    way: leg * PITCH + at,
    a: Math.atan2(dx, dz),
    P,
    ...P(at + 2.9, 5.1),
    bay: P(at, BUS_LANE),
    post: P(at + 4.3, 4.35),
    shelter: { ...P(at - .2, 7.2), a: Math.atan2(dz, -dx) },
    queue: [0, 1, 2, 3, 4, 5].map((k) => P(at + 2 - k * .95, 5.75 + (k % 2) * .3)),
  };
});
/** Whether a place at the kerb is where a bus pulls in: nobody else parks there. */
export const atBay = (x, z) => STOPS.some((q) => Math.abs(q.bay.x - x) + Math.abs(q.bay.z - z) < 14 && inBay(q, x, z));
const inBay = (q, x, z) => {
  const [dx, dz] = DIR[q.d],
    f = (x - q.bay.x) * dx + (z - q.bay.z) * dz,
    l = -(x - q.bay.x) * dz + (z - q.bay.z) * dx;
  return f > -12.5 && f < 12 && l > -2 && l < 3.5;
};
/** The town's own parked cars that stood where the bus stops are now: not in a new game, nor in one saved before. One you have taken stays where you left it. */
export function clearBays(s) {
  s.cars = s.cars.filter((o) => !(/^p\d/.test(o.id) && !o.taken && s.player?.car !== o.id && atBay(o.x, o.z)));
}

/** Inside, measured from the middle of the bus: x to its left (the driver's side), y up from the road, z forward. */
export const FLOOR = .62,
  DOOR = { x: -1.17, z: 2.95 },
  AISLE = -.18;
export const SEATS = [];
for (const z of [1.15, .3, -.55, -1.4, -2.25]) SEATS.push([.82, z], [-.82, z], [.38, z]);
for (const x of [.82, -.82, .38, -.38]) SEATS.push([x, -3.25]);
const SEAT_ORDER = [1, 3, 7, 10, 0, 4, 6, 9, 13, 12, 15, 16, 2, 5, 8, 11, 14, 17, 18]; // by the window first, and not on top of each other

const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  IDS = [
    ['u90', 0, 1],
    ['u91', 0, 13],
    ['u92', 1, 1],
    ['u93', 1, 13],
  ]; // which line, and where on it each starts
export const outOf = (c, x, z) => ({
  x: c.x + Math.cos(c.a) * x + Math.sin(c.a) * z,
  z: c.z - Math.sin(c.a) * x + Math.cos(c.a) * z,
});
/** On the pavement in front of the door. */
export const doorAt = (c) => outOf(c, DOOR.x - .55, DOOR.z);
/** From the pavement to a seat: up the step, along the aisle, and in. Metres along it to where that is and which way they face. */
const wayTo = (seat) => {
  const [x, z] = SEATS[seat];
  return [
    [DOOR.x - .55, .14, DOOR.z],
    [DOOR.x + .12, .36, DOOR.z],
    [AISLE - .1, FLOOR, DOOR.z - .12],
    [AISLE, FLOOR, z + .42],
    [x * .8 + AISLE * .2, FLOOR, z + .36],
  ];
};
const lengthOf = (P) => {
  let l = 0;
  for (let k = 1; k < P.length; k++) l += Math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2]);
  return l;
};
export function aboard(seat, m, back = false) {
  const P = wayTo(seat);
  let k = 1,
    l = m;
  while (k < P.length - 1) {
    const s = Math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2]);
    if (l <= s) break;
    l -= s;
    k++;
  }
  const a = P[k - 1],
    b = P[k],
    s = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1,
    t = Math.max(0, Math.min(1, l / s));
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    z: a[2] + (b[2] - a[2]) * t,
    a: Math.atan2(b[0] - a[0], b[2] - a[2]) + (back ? Math.PI : 0),
  };
}
export const PACE = 1.15,
  SIT = .9,
  RISE = .6; // walking inside, sitting down, getting up
/** Seconds from the pavement to sitting, or from the seat to the pavement. */
export const inFor = (seat) => lengthOf(wayTo(seat)) / PACE + SIT,
  outFor = (seat) => lengthOf(wayTo(seat)) / PACE + RISE;
/** How far somebody getting on or off has got: metres from the pavement, and how far down on the seat (0 to 1). */
export function progress(r) {
  const L = lengthOf(wayTo(r.seat));
  if (r.phase === 'on') return { m: L, sit: 1 };
  if (r.phase === 'in') return { m: Math.min(L, r.t * PACE), sit: Math.max(0, Math.min(1, (r.t - L / PACE) / SIT)) };
  return { m: Math.max(0, L - Math.max(0, r.t - RISE) * PACE), sit: Math.max(0, 1 - r.t / RISE) };
}

/** Metres a bus drives from its place on the loop to a stop. */
const run = (from, to) => (((to - from) % ROUND) + ROUND) % ROUND;
export const placeOf = (c) => c.bus.leg * PITCH + c.u,
  stopOn = (c) => STOPS.find((o) => o.line === c.bus.line && o.leg === c.bus.leg);
export const HOURS = [5.2, .8],
  LAST_OUT = 21.5; // from five in the morning till nearly one; nobody sets out for a stop after half past nine
const running = (hour) => hour >= HOURS[0] || hour < HOURS[1];
export const buses = (s) => s.traffic.filter((c) => c.bus);
/** Everybody on this bus, or on the way in or out of it, you too. */
export const riders = (s, c) => [...(s.walkers ?? []), s.player].filter((w) => w.ride?.bus === c.id && w.ride.phase !== 'go');
const taken = (s, c) => new Set([...(s.walkers ?? []), s.player].filter((w) => w.ride?.bus === c.id).map((w) => w.ride.seat));
const freeSeat = (s, c) => {
  const on = taken(s, c);
  return SEAT_ORDER.find((k) => !on.has(k)) ?? null;
};

function bus(id, line, leg, u = 2) {
  const L = LINES[line],
    q = L[leg],
    [dx, dz] = DIR[q.d];
  return {
    id,
    kind: 'bus',
    paint: 'teal',
    i: q.i,
    j: q.j,
    d: q.d,
    u,
    x: q.i * PITCH + 6 + dx * u - dz * LANE,
    z: q.j * PITCH + 6 + dz * u + dx * LANE,
    a: Math.atan2(dx, dz),
    v: 0,
    lat: LANE,
    n: 0,
    route: [L[(leg + 1) % N].d],
    bus: { line, leg, stop: null, open: 0, t: 0 },
  };
}
/** The four buses, evenly round the loop: in a new game, and in one saved before there were any. Each comes out where you are not looking and nothing stands. */
export function busesOut(s, first = false) {
  const hour = (s.t / 20) % 24;
  if (!first && !running(hour)) return;
  for (const [id, line, from] of IDS) {
    if (s.traffic.some((c) => c.id === id)) continue;
    const others = buses(s)
      .filter((c) => c.bus.line === line)
      .map(placeOf);
    for (let q = 0; q < N; q++) {
      const leg = (from + q) % N,
        c = bus(id, line, leg, 12);
      if (
        near(c, s.player) < (first ? 45 : 90) ||
        [...s.traffic, ...s.cars].some((o) => near(o, c) < 11) ||
        others.some((o) => Math.min(run(o, placeOf(c)), run(placeOf(c), o)) < PITCH * 4)
      )
        continue;
      const st = stopOn(c);
      if (st) c.park = { at: st.at, stay: 99 };
      s.traffic.push(c);
      break;
    }
  }
}

/** Over a junction and on to the next street of the loop: which way to go at its end, and whether there is a stop on it. */
export function onward(c) {
  const b = c.bus,
    L = LINES[b.line];
  b.leg = (b.leg + 1) % N;
  b.held = 0;
  const q = L[b.leg];
  if (q.i !== c.i || q.j !== c.j || q.d !== c.d) {
    const k = L.findIndex((o) => o.i === c.i && o.j === c.j && o.d === c.d);
    if (k >= 0) b.leg = k;
  }
  c.route = [L[(b.leg + 1) % N].d];
  const st = stopOn(c);
  if (st) c.park = { at: st.at, stay: 99 };
}
/** You, on foot at this stop: walking about, or letting the time go by until a bus comes. */
const youAt = (s, st) => {
  const p = s.player;
  return near(p, st) < 14 && !p.car && !p.room && !p.home && (!p.hidden || p.waiting === st.n);
};
/** Nobody getting off here and nobody waiting: past it. Asked once, a bus's length or two before the stop. */
export function passes(game, c) {
  const b = c.bus,
    st = stopOn(c);
  if (!st || c.u < st.at - 24 || c.u > st.at - 13) return false;
  const s = game.state;
  return (
    !riders(s, c).some((w) => w.ride.to === st.n) &&
    !youAt(s, st) &&
    !s.walkers.some((w) => w.trip?.bus === st.n && w.goal === w.trip.key && !w.ride && near(w, st) < 26)
  );
}
/** Kept from its place at the kerb by whatever somebody left there: near enough will do. */
export const nearEnough = (c, dt) => {
  const b = c.bus;
  b.held = c.v < .05 ? (b.held ?? 0) + dt : 0;
  return b.held > 6 && c.u > c.park.at - 11;
};

/** Standing at a stop: doors open, people off one after another, then people on, doors shut. Returns how long it still means to stand. */
export function atStop(game, c, dt) {
  const s = game.state,
    b = c.bus,
    st = stopOn(c);
  if (!st) return 0;
  if (b.stop !== st.n) {
    b.stop = st.n;
    b.t = 0;
    b.gap = 0;
    b.shut = false;
    game.emit('busdoors', { open: true, x: c.x, z: c.z });
  }
  b.t += dt;
  b.gap = Math.max(0, (b.gap ?? 0) - dt);
  if (b.shut) {
    b.open = Math.max(0, b.open - dt / .9);
    return b.open > 0 ? .5 : 0;
  }
  b.open = Math.min(1, b.open + dt / .9);
  if (b.open < 1) return .5;
  const on = riders(s, c),
    you = s.player;
  const off = on.find((w) => w.ride.phase === 'on' && w.ride.to === st.n),
    busy =
      on.some((w) => w.ride.phase === 'in') || [...s.walkers, you].some((w) => w.ride?.bus === c.id && w.ride.phase === 'go'),
    leaving = on.some((w) => w.ride.phase === 'out');
  if (off && b.gap <= 0 && !busy) {
    off.ride.phase = 'out';
    off.ride.t = 0;
    b.gap = 1.4;
  } else if (!off && !leaving && b.gap <= 0) {
    const w = s.walkers
        .filter(
          (q) =>
            q.trip?.bus === st.n &&
            q.goal === q.trip.key &&
            !q.path &&
            !q.ride &&
            !q.inside &&
            !(q.down > 0) &&
            !(q.flee > 0) &&
            !(q.stare > 0) &&
            near(q, st) < 10,
        )
        .sort((m, n) => near(m, doorAt(c)) - near(n, doorAt(c)))[0],
      seat = w ? freeSeat(s, c) : null;
    if (seat != null) {
      w.ride = { bus: c.id, seat, to: w.trip.off, for: w.trip.for, phase: 'go', t: 0 };
      w.chat = 0;
      w.stay = 0;
      b.gap = 1.6;
      return 1;
    }
  }
  if (off || busy || leaving || b.t < 3.5 || (youAt(s, st) && b.t < 9)) {
    if (b.t < 60) return 1;
  }
  b.shut = true;
  game.emit('busdoors', { open: false, x: c.x, z: c.z });
  return .5;
}
/** Off and away from a stop. */
export function left(c) {
  c.bus.last = c.bus.stop ?? c.bus.last;
  c.bus.stop = null;
  c.bus.open = 0;
  c.bus.shut = false;
}

/** Somebody's step while they walk to the door, get on, ride and get off. True while it lasts. */
export function riding(game, w, dt) {
  const r = w.ride;
  if (!r) return false;
  const s = game.state,
    c = s.traffic.find((q) => q.id === r.bus),
    you = w === s.player;
  r.t += dt;
  const down = (at) => {
    const p = { x: at.x, z: at.z };
    collide(p, .34);
    Object.assign(w, { x: p.x, z: p.z, ride: null });
    if (you) {
      w.hidden = false;
      w.vx = w.vz = 0;
    } else Object.assign(w, { inside: false, goal: null, path: null, stay: 0, trip: null, rode: s.t });
  };
  if (!c || !c.bus) {
    down(w);
    return false;
  }
  if (c.wreck) {
    const k = r.seat;
    if (r.phase !== 'go') {
      down(outOf(c, DOOR.x - .7 - (k % 3) * .5, DOOR.z - k * .35));
      if (!you) {
        w.stare = 4;
        w.from = { x: c.x, z: c.z };
      }
    } else {
      w.ride = null;
    }
    return false;
  }
  if (r.phase === 'go') {
    const d = doorAt(c),
      dx = d.x - w.x,
      dz = d.z - w.z,
      l = Math.hypot(dx, dz);
    if (c.bus.stop == null || r.t > 12) {
      w.ride = null;
      if (you) w.vx = w.vz = 0;
      return false;
    }
    if (l > .12) {
      const v = Math.min(l, 1.7 * dt);
      w.x += (dx / l) * v;
      w.z += (dz / l) * v;
      w.a = Math.atan2(dx, dz);
      w.moving = true;
      {
        const ox = w.x - c.x,
          oz = w.z - c.z,
          side = ox * Math.cos(c.a) - oz * Math.sin(c.a),
          along = ox * Math.sin(c.a) + oz * Math.cos(c.a);
        if (side > DOOR.x - .45 && side < 0 && Math.abs(along) < 4.4) {
          const at = outOf(c, DOOR.x - .45, along);
          w.x = at.x;
          w.z = at.z;
        }
      }
      /* along the side of the bus, not against it */ if (you) {
        w.vx = (dx / l) * 1.7;
        w.vz = (dz / l) * 1.7;
      }
      return true;
    }
    r.phase = 'in';
    r.t = 0;
    if (you) {
      w.hidden = true;
      w.vx = w.vz = 0;
      game.emit('fare', { n: FARE });
      s.money -= FARE;
    } else w.inside = true;
  }
  w.moving = false;
  const g = progress(r),
    q = aboard(r.seat, g.m, r.phase === 'out'),
    at = outOf(c, q.x, q.z);
  w.x = at.x;
  w.z = at.z;
  w.a = c.a + (g.sit > .5 ? 0 : q.a);
  if (you) {
    w.hidden = true;
    w.vx = w.vz = 0;
  } else w.inside = true;
  if (r.phase === 'in' && r.t >= inFor(r.seat)) {
    r.phase = 'on';
    r.t = 0;
  } else if (r.phase === 'out' && r.t >= outFor(r.seat)) down(doorAt(c));
  return !!w.ride;
}

/** Whether the bus would save somebody walking: from the stop nearest them to the stop nearest where they are going. */
export function trip(from, to) {
  const direct = near(from, to);
  if (direct < 105) return null;
  let got = null;
  for (const line of [0, 1]) {
    const best = (p) => STOPS.reduce((b, q) => (q.line === line && (!b || near(q, p) < near(b, p)) ? q : b), null),
      a = best(from),
      b = best(to);
    if (a === b) continue;
    const foot = near(from, a) + near(b, to),
      way = run(a.way, b.way);
    if (foot < direct * .75 && way < direct * 2.2 && (!got || foot * 3 + way < got.cost))
      got = { a, b, way, cost: foot * 3 + way };
  }
  return got;
}
/** What somebody with a long way to go wants instead: the stop. `want` is what walkers.js planned for them. */
export function byBus(game, w, want, dt) {
  const s = game.state,
    k = +w.id.slice(1),
    hour = game.hour();
  if (w.trip) {
    const t = w.trip;
    if (!w.path && w.goal === t.key) t.since ??= s.t;
    if (want.key === 'call' || !running(hour) || s.t > (t.since != null ? t.since + 240 : t.until)) {
      /* a way once set out on is seen through, whatever the hour has brought meanwhile */ w.rode = s.t;
      w.trip = null;
      w.goal = w.goal === t.key ? null : w.goal;
      return want;
    }
    if (w.goal === t.key && !w.path && !(w.chat > 0)) {
      w.a += Math.atan2(Math.sin(t.face - w.a), Math.cos(t.face - w.a)) * Math.min(1, dt * 4);
    }
    return t.want;
  }
  if (
    want.car ||
    want.run ||
    want.stroll ||
    want.key === 'call' ||
    w.local ||
    w.hired ||
    w.run != null ||
    w.drive ||
    w.stay > 0 ||
    w.shop ||
    w.at ||
    w.path?.length ||
    !want.to ||
    !running(hour) ||
    hour < HOURS[0] ||
    hour > LAST_OUT ||
    s.t - (w.rode ?? -999) < 90 ||
    dice(k, game.day(), 111) > .92
  )
    return want;
  const t = trip(w, want.to);
  if (!t) return want;
  const q = t.a.queue[k % t.a.queue.length],
    key = `bus${t.a.n}`;
  w.trip = {
    bus: t.a.n,
    off: t.b.n,
    for: want.key,
    key,
    face: t.a.shelter.a,
    until: s.t + 200,
    want: { to: q, key, exact: true, bus: t.a.n },
  };
  return w.trip.want;
}

/** Once a step: buses that are missing come out, and in the small hours they go in, empty and out of your sight. */
export function busStep(game, dt) {
  const s = game.state;
  s.busClock = (s.busClock ?? 0) - dt;
  if (s.busClock > 0) return;
  s.busClock = 2;
  const hour = game.hour();
  if (running(hour)) busesOut(s);
  else
    for (const c of buses(s))
      if (!c.wreck && !c.park && near(c, s.player) > 110 && ![...s.walkers, s.player].some((w) => w.ride?.bus === c.id)) {
        s.traffic.splice(s.traffic.indexOf(c), 1);
        return;
      }
}
/** When the next bus should be at a stop, in seconds, at the pace they keep on the whole, stops and lights and all. */
export function eta(s, st) {
  let best = null;
  for (const c of buses(s)) {
    if (c.wreck || c.bus.line !== st.line) continue;
    if (c.bus.stop === st.n && !c.bus.shut) return 0;
    const way = run(placeOf(c), st.way),
      t = way / 4.6;
    if (best === null || t < best) best = t;
  }
  return best;
}

const clock = (h) => {
  const q = Math.round((((h % 24) + 24) % 24) * 6) / 6,
    H = Math.floor(q + 1e-6) % 24,
    M = Math.round((q - Math.floor(q + 1e-6)) * 60);
  return `${H}:${String(M).padStart(2, '0')}`;
};
/** At a stop, or on the bus. */
export function busActions(game, chased) {
  const s = game.state,
    p = s.player;
  if (p.ride) {
    const r = p.ride,
      c = s.traffic.find((q) => q.id === r.bus);
    if (r.phase !== 'on' || !c) return [];
    const next = nextStop(c);
    return r.to == null
      ? [
          { id: 'bus:bell', label: `Ring the bell: get off at ${next.name}` },
          ...(standing(c) ? [{ id: 'bus:off', label: `Get off here, at ${STOPS[c.bus.stop].name}` }] : []),
        ]
      : [{ id: 'bus:stay', label: `Getting off at ${STOPS[r.to].name}. Stay on after all` }];
  }
  if (p.car || p.room || p.home || p.sitting || p.lv > 1.5) return [];
  const st = STOPS.reduce((b, q) => (near(q, p) < near(b, p) ? q : b));
  if (near(st, p) > 6.5) return [];
  const c = buses(s).find((q) => q.bus.stop === st.n && q.bus.open > .5 && !q.bus.shut && near(doorAt(q), p) < 5);
  if (c)
    return [
      {
        id: `bus:${c.id}`,
        label: chased
          ? 'The driver shakes his head: not with the wardens after you'
          : p.cargo
            ? 'No parcels on the bus'
            : `Get on the bus (${FARE})`,
        off: chased || !!p.cargo || s.money < FARE || freeSeat(s, c) == null,
      },
    ];
  const t = eta(s, st),
    at = t == null ? null : game.hour() + t / 20;
  if (t == null || !running(at % 24) || !running(game.hour()))
    return [{ id: 'bus:when', label: 'No more buses until five', off: true }];
  if (t > 9 && !s.job && !chased && (near(st.shelter, p) < 2.4 || near(st.post, p) < 1.6))
    return [{ id: 'bus:wait', label: `Wait for the bus (about ${clock(at)})` }];
  return [{ id: 'bus:when', label: `Next bus from ${st.name} at about ${clock(at)}`, off: true }];
}
const standing = (c) => c.bus.stop != null && !c.bus.shut;
/** The stop a bus comes to next: never the one it stands at, or has just left from a little short of the post. */
export function nextStop(c) {
  const at = placeOf(c),
    b = c.bus,
    gone = (q) => q.n === b.stop || (q.n === b.last && run(at, q.way) < 14);
  return STOPS.filter((q) => q.line === b.line && !gone(q)).reduce((b, q) => (run(at + 1, q.way) < run(at + 1, b.way) ? q : b));
}
export function busAct(game, arg) {
  const s = game.state,
    p = s.player;
  if (arg === 'bell') {
    const c = s.traffic.find((q) => q.id === p.ride?.bus);
    if (!c) return false;
    p.ride.to = nextStop(c).n;
    game.emit('busbell', { stop: STOPS[p.ride.to].name });
    return true;
  }
  if (arg === 'off') {
    const c = s.traffic.find((q) => q.id === p.ride?.bus);
    if (!c || !standing(c)) return false;
    p.ride.to = c.bus.stop;
    return true;
  }
  if (arg === 'stay') {
    if (p.ride) p.ride.to = null;
    return true;
  }
  if (arg === 'wait') {
    /* the time goes by, as it does when you rest, until one stands here with its door open; twelve hours at the most */
    const st = STOPS.reduce((b, q) => (near(q, p) < near(b, p) ? q : b)),
      from = s.t;
    if (near(st, p) > 6.5) return false;
    p.waiting = st.n;
    let c = null;
    while (!c && !s.ended && s.t - from < 240 && running(game.hour())) {
      game.skip(.02);
      c = buses(s).find((q) => q.bus.stop === st.n && q.bus.open > .5 && !q.bus.shut) ?? null;
    }
    p.waiting = null;
    if (c) c.bus.t = Math.min(c.bus.t, 1);
    game.emit('waited', { hours: (s.t - from) / 20, came: !!c });
    return true;
  }
  const c = s.traffic.find((q) => q.id === arg),
    seat = c?.bus ? freeSeat(s, c) : null;
  if (seat == null || c.bus.stop == null || c.bus.shut) return false;
  p.ride = { bus: c.id, seat, to: null, phase: 'go', t: 0 };
  p.move = null;
  p.snack = null;
  return true;
}
