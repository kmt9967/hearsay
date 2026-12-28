// The cars that are yours: the van, and any you bought. They stay where you leave them for as long as the game lasts. From your
// door or the garage you can have Bram's lad fetch one: he drives it through the traffic from where it stood, leaves it in your
// place at the kerb and walks off. The dealer buys them back, for less.
import { blockRect, DOORS, LOT_CARS, PITCH } from './city.js';
import { inside, LEVELS } from './decks.js';
import { HANDLING, kindOf } from './fleet.js';
import { burns, fuelOf, tank } from './fuel.js';
import { errand } from './motorists.js';
import { fee } from './parking.js';
import { isTwo } from './ride.js';
import { arms, DIR, KERB_LANE, LANE } from './roads.js';
import { venueDoor } from './outings.js';
import { LIST } from './homes.js';

export const kept = (c) => c.id === 'van' || c.bought != null;
export const owned = (s) => [...s.cars.filter(kept), ...s.traffic.filter((t) => t.bring).map((t) => t.bring.car)];
/** Your place at the kerb: `i`, `j`, `d` the road it is on as traffic counts it, `at` how far along. */
export const HOMES = {
  home: { i: 3, j: 3, d: 2, at: 16, name: 'your door' },
  flat: { i: 9, j: 2, d: 2, at: 16, name: 'the flat' },
  garage: { i: 2, j: 5, d: 2, at: 18, name: 'the garage' },
};
for (const h of LIST)
  if (h.sale) {
    const j = Math.floor(h.b.z0 / PITCH),
      i = Math.floor(h.b.x0 / PITCH),
      x = h.door.x + (h.b.drive.x0 < h.door.x ? 2.6 : -2.6);
    HOMES[`h${h.id}`] = h.n
      ? { i, j, d: 0, at: x - i * PITCH - 6, name: `number ${h.id}`, house: h.id }
      : { i: i + 1, j: j + 1, d: 2, at: (i + 1) * PITCH + 6 - x, name: `number ${h.id}`, house: h.id };
  } /* in front of a house of yours, clear of its drive */
export const kerb = ({ i, j, d }, at) => {
  const [dx, dz] = DIR[d];
  return { x: i * PITCH + 6 + dx * at - dz * KERB_LANE, z: j * PITCH + 6 + dz * at + dx * KERB_LANE, a: Math.atan2(dx, dz) };
};
/** Whether a stretch of kerb is one of yours, so that nobody else pulls in there. */
export const reserved = (s, x, z) =>
  Object.entries(HOMES).some(
    ([id, H]) =>
      id !== 'garage' &&
      (id !== 'flat' || s.flat) &&
      (!H.house || s.homes?.own?.[H.house]) &&
      Math.hypot(kerb(H, H.at).x - x, kerb(H, H.at).z - z) < 6.5,
  );
const list = (c) => LOT_CARS.find((q) => q.id === c.id)?.price ?? 0;
/** What the dealer gives for it: a little over half, less for dents. */
export const worth = (c) => Math.round(list(c) * .6 * (1 - (c.damage ?? 0) / 130));
export const bill = (c) => 6 + (c.over ? 4 : 0) + ((c.damage ?? 0) >= 70 ? 8 : 0) + (burns(c) && fuelOf(c) < 3 ? 3 : 0);
const where = (s) => {
  const p = s.player;
  for (const h of LIST)
    if (s.homes?.own?.[h.id] && (p.home === h.id || Math.hypot(p.x - h.step.x, p.z - h.step.z) < 3)) return `h${h.id}`;
  if (p.room === 'home' || Math.hypot(p.x - DOORS.home.x, p.z - DOORS.home.z) < 4) return 'home';
  if (s.flat && (p.room === 'flat' || Math.hypot(p.x - venueDoor('flat').x, p.z - venueDoor('flat').z) < 4)) return 'flat';
  return Math.hypot(p.x - DOORS.garage.x, p.z - DOORS.garage.z) < 5 || p.room === 'garage' ? 'garage' : null;
};
const AVENUES = ['Heights Row', 'Linden Court', 'the Avenue', 'the Strip', 'Factory Road', 'Beach Road'];
/** Where a car is, in words. */
export function whereIs(s, c) {
  if (s.player.car === c.id) return 'you are in it';
  if (s.fetch?.id === c.id || s.traffic.some((t) => t.bring?.car === c)) return 'on its way to you';
  if (inside(c.x, c.z))
    return `in the car park, ${
      ['ground floor', 'first floor', 'second floor', 'on the roof'][
        Math.max(
          0,
          LEVELS.findLastIndex((y) => (c.lv ?? 0) > y - .5),
        )
      ]
    }`;
  if (c.z < 0) return 'up in the hills';
  for (const [id, H] of Object.entries(HOMES)) {
    if (H.house && !s.homes?.own?.[H.house]) continue;
    const k = kerb(H, H.at);
    if (Math.hypot(k.x - c.x, k.z - c.z) < (id === 'home' ? 16 : 10))
      return id === 'garage' ? 'by the garage' : `outside ${H.name}`;
  }
  const near = Object.entries(DOORS)
    .filter(([id]) => id !== 'home')
    .map(([id, d]) => [id, Math.hypot(d.x - c.x, d.z - c.z)])
    .sort((a, b) => a[1] - b[1])[0];
  if (near[1] < 40) return { near: near[0] };
  return `on ${AVENUES[Math.max(0, Math.min(5, Math.floor((c.z - 12) / PITCH)))]}`;
}

export function keepActions(game) {
  const s = game.state,
    p = s.player,
    out = [];
  if (p.car) return out;
  const at = where(s);
  if (at && !s.fetch && !s.traffic.some((t) => t.bring))
    for (const c of s.cars)
      if (kept(c) && !isTwo(c) && Math.hypot(c.x - p.x, c.z - p.z) > 45)
        out.push({ id: `bring:${c.id}`, label: `Have your ${game.nameOf(c)} brought here (${bill(c)})`, off: s.money < bill(c) });
  const lot = blockRect(3, 4),
    c = p.room
      ? null
      : s.cars.find(
          (q) =>
            q.bought != null &&
            list(q) &&
            Math.hypot(q.x - p.x, q.z - p.z) < 3.4 &&
            q.x > lot.x0 - 6 &&
            q.x < lot.x1 + 6 &&
            q.z > lot.z0 - 6 &&
            q.z < lot.z1 + 6,
        );
  if (c) out.push({ id: `sell:${c.id}`, label: `Sell your ${game.nameOf(c)} back (${worth(c)})` });
  return out;
}
export function sell(game, c) {
  const s = game.state,
    pay = worth(c);
  s.money += pay;
  delete c.bought;
  Object.assign(c, { owner: 'dealer', price: list(c), damage: 0, dents: [0, 0, 0, 0] });
  game.emit('soldcar', { pay, kind: kindOf(c) });
}

/** The roads from edge `from` to edge `to`: the way to turn at each junction, never back on itself. */
export function roads(from, to) {
  const key = (e) => `${e.i},${e.j},${e.d}`,
    seen = new Map([[key(from), null]]),
    queue = [from],
    goal = key(to);
  while (queue.length) {
    const e = queue.shift();
    if (key(e) === goal) {
      const out = [];
      for (let q = e; q; q = seen.get(key(q))) out.unshift(q);
      return out;
    }
    const i = e.i + DIR[e.d][0],
      j = e.j + DIR[e.d][1],
      a = arms(i, j);
    for (let d = 0; d < 4; d++)
      if (a[d] && d !== (e.d + 2) % 4) {
        const n = { i, j, d };
        if (!seen.has(key(n))) {
          seen.set(key(n), e);
          queue.push(n);
        }
      }
  }
  return null;
}
/** The road a car stands nearest to, on the right side of it to pull straight out. */
export function edgeBy(x, z) {
  let best = null;
  for (let i = 0; i <= 13; i++)
    for (let j = 0; j <= 6; j++)
      for (let d = 0; d < 4; d++) {
        if (!arms(i, j)[d]) continue;
        const [dx, dz] = DIR[d],
          X = i * PITCH + 6 - dz * LANE,
          Z = j * PITCH + 6 + dx * LANE,
          u = Math.max(12, Math.min(28, (x - X) * dx + (z - Z) * dz)),
          q = Math.hypot(X + dx * u - x, Z + dz * u - z);
        if (!best || q < best.q) best = { i, j, d, u, q };
      }
  return best;
}
export function bring(game, id) {
  const s = game.state,
    c = s.cars.find((q) => q.id === id),
    at = where(s);
  if (!c || !at || s.fetch) return;
  const H = HOMES[at],
    busy = (q) => [...s.cars, ...s.traffic].some((o) => o !== c && !(o.lv > 1.5) && Math.hypot(o.x - q.x, o.z - q.z) < 6);
  const spot = [H.at, H.at + 6.5, H.at - 5.5, H.at + 3].find((u) => u > 10 && !busy(kerb(H, u)));
  if (spot === undefined) {
    game.emit('noroom', { at });
    return;
  }
  let way = roads(edgeBy(c.x, c.z), H);
  if (!way) return;
  const cost = bill(c);
  s.money -= cost;
  let wait = 5;
  const u0 = way[0].u ?? 14;
  while (way.length > 6) {
    way.shift();
    wait += 3;
  } // from across town: the first of it is only a wait
  s.fetch = { id, at, spot, way: way.map(({ i, j, d }) => ({ i, j, d })), u: way[0].u ?? u0, go: s.t + wait };
  game.emit('sent', { id, cost, name: game.nameOf(c), to: H.name });
}
/** A step: the car sets off when its time comes, and is handed over when it gets there (or if something happens to it on the way). */
export function keepStep(game, dt) {
  const s = game.state,
    f = s.fetch;
  if (f && s.t >= f.go) {
    const c = s.cars.find((q) => q.id === f.id);
    if (!c || s.player.car === f.id) {
      s.fetch = null;
    } else {
      const [e, ...rest] = f.way,
        [dx, dz] = DIR[e.d],
        late = Math.floor(Math.max(0, s.t - f.go - 6) / 3);
      if (late && f.try !== late) {
        f.try = late;
        f.u = 12 + ((late * 5) % 17);
      } /* something stands just there: a little further along */
      const x = e.i * PITCH + 6 + dx * f.u - dz * LANE,
        z = e.j * PITCH + 6 + dz * f.u + dx * LANE;
      const near = (o, wide) => {
        const ox = o.x - x,
          oz = o.z - z;
        return !(o.lv > 1.5) && Math.abs(ox * dx + oz * dz) < 8 && Math.abs(ox * dz - oz * dx) < wide;
      };
      if (
        !s.cars.some((o) => o !== c && near(o, 1.7)) &&
        !s.traffic.some((o) => near(o, 2.6)) &&
        (Math.hypot(x - s.player.x, z - s.player.z) > 35 || s.t > f.go + 20)
      ) {
        const b = s.park;
        if (b && inside(c.x, c.z) && b.tickets[c.id] !== undefined) {
          if (!(b.season > s.t)) b.owes += fee(b.tickets[c.id], s.t, game.HOUR);
          delete b.tickets[c.id];
        } // he took it out of the car park for you: that is on your slate
        s.fetch = null;
        s.cars.splice(s.cars.indexOf(c), 1);
        if ((c.damage ?? 0) >= 70) c.damage = 55;
        if (burns(c) && fuelOf(c) < 3) c.fuel = Math.min(tank(c), 6);
        for (const k of ['over', 'roll', 'h', 'lv', 'slope', 'loose', 'byYou', 'slid', 'hand', 'fallen']) delete c[k];
        Object.assign(c, { x, z, a: Math.atan2(dx, dz), v: 0, u: 0, w: 0 });
        const t = {
          id: `y${(s.nextBring = (s.nextBring ?? 0) + 1)}`,
          kind: kindOf(c),
          paint: c.paint,
          damage: c.damage ?? 0,
          dents: c.dents,
          i: e.i,
          j: e.j,
          d: e.d,
          u: f.u,
          x,
          z,
          a: c.a,
          v: 0,
          lat: LANE,
          n: 0,
          route: rest.map((q) => q.d),
          bring: { car: c, at: f.at, spot: f.spot, t: 0 },
        };
        if (!rest.length) t.park = { at: f.spot, stay: 40 };
        s.traffic.push(t);
      }
    }
  }
  const t = s.traffic.find((q) => q.bring);
  if (!t) return;
  const b = t.bring,
    c = b.car;
  Object.assign(c, { x: t.x, z: t.z, a: t.a, v: t.v });
  b.t += dt;
  const m = t.park?.out && s.motorists?.find((q) => q.id === t.park.out),
    there = m && m.phase !== 'alight' && m.phase !== 'go';
  if (!there && !t.wreck && b.t < 240) return;
  s.traffic.splice(s.traffic.indexOf(t), 1);
  Object.assign(c, {
    v: t.wreck ? t.v : 0,
    u: t.wreck ? (t.u ?? 0) : 0,
    w: t.wreck ? (t.w ?? 0) : 0,
    damage: t.damage ?? c.damage,
    dents: t.dents ?? c.dents,
    loose: !!t.wreck,
  });
  if (t.roll) c.roll = t.roll;
  if (!there && !t.wreck) {
    const H = HOMES[b.at],
      k = kerb(H, b.spot);
    if (Math.hypot(t.x - s.player.x, t.z - s.player.z) > 40 && Math.hypot(k.x - s.player.x, k.z - s.player.z) > 12)
      Object.assign(c, k);
  } // four minutes in a jam: he finds his own way round
  if (m) m.a = t.a + Math.PI;
  s.cars.push(c);
  game.emit(t.wreck ? 'smashed' : 'brought', { id: c.id, name: game.nameOf(c), to: HOMES[b.at].name });
}
/** The lad gets out and goes off along the pavement. */
export function handOver(game, t) {
  const H = HANDLING[kindOf(t)] ?? HANDLING.saloon,
    s = game.state,
    side = H.width / 2 + 2,
    back = 7,
    x = t.x - Math.cos(t.a) * side - Math.sin(t.a) * back,
    z = t.z + Math.sin(t.a) * side - Math.cos(t.a) * back;
  errand(game, t, s.traffic.indexOf(t), {
    what: 'leave',
    wait: [1, 1],
    out: () => null,
    back: () => null,
    stand: { x, z },
    face: t.a + Math.PI,
  });
}
