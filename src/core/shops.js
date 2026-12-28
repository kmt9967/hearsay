// Shops that work. Meals: you pay at the counter, are handed a plate, carry it to a free table and sit down to it; it does
// you good as you eat it. Goods: taken off the shelf into a basket, paid for at the till, then kept in your pockets until
// you need them. Walk out with a full basket and only those who were in the shop know it: the customers, who tell the first
// person they know, and whoever keeps the till, who tells the wardens if it was worth much and will not serve you until you
// have paid. The customers are the passers-by of walkers.js whose day has brought them here, not extras made for the room.
import { CAST } from './cast.js';
import { HANDS, called, handIn } from './counter.js';
import { collide, SHUT } from './city.js';
import { WARDENS } from './law.js';
import { KINDS } from './mind.js';
import { atSite, CREW } from './crew.js';
import { driverOf } from './commute.js';
import { CHANGE } from './booths.js';
import { dice } from './roads.js';
import { ROOMS, roomSpot, viewed } from './rooms.js';
import { JUKE, playing, start as startTune, TUNES } from './tunes.js';

/** What is sold off a shelf: [price, health, wind, what it is]. A `keep` is a thing you own from then on, not something used up. */
export const GOODS = {
  apple: [1, 4, .1, 'an apple'],
  orange: [1, 4, .15, 'an orange'],
  sandwich: [3, 14, .3, 'a sandwich'],
  pie: [4, 18, .3, 'a pork pie'],
  crisps: [2, 5, .1, 'a bag of crisps'],
  chocolate: [2, 6, .2, 'a bar of chocolate'],
  milk: [2, 7, .2, 'a bottle of milk'],
  lemonade: [2, 3, .4, 'a bottle of lemonade'],
  bandage: [6, 35, 0, 'a roll of bandage'],
  pills: [9, 55, 0, 'a box of painkillers'],
  tonic: [5, 0, 1, 'a bottle of tonic'],
  torch: [14, 0, 0, 'a torch'],
  scanner: [45, 0, 0, 'a radio that hears the wardens'],
  umbrella: [8, 0, 0, 'an umbrella'],
};
export const KEEPS = new Set(['torch', 'scanner', 'umbrella']),
  POCKET = 9;
/** What is served hot, and eaten at a table. The rest of game.js FOOD is a cup, drunk where you stand. */
export const PLATED = new Set(['meal', 'stew', 'burger', 'chowder', 'fishplate']);
const EAT = 9,
  BITE = 2.6,
  NEAR = 26,
  LOOK = 1.25,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const count = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
export const total = (o) => Object.entries(o ?? {}).reduce((a, [k, n]) => a + GOODS[k][0] * n, 0);
export const pocketed = (p) => count(p.bag);
/** What a shop has against you, or null. */
export const owing = (s, room) => s.shops?.owe?.[room] ?? null;

// ---- The way about a shop's floor: a flood over a grid, worked out once for each room and kept. ----
const S = .25,
  floors = new Map();
function floorOf(r) {
  let f = floors.get(r.id);
  if (f) return f;
  const nx = Math.ceil((r.x1 - r.x0) / S),
    nz = Math.ceil((r.z1 - r.z0) / S),
    free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const p = { x: r.x0 + (i + .5) * S, z: r.z0 + (j + .5) * S },
        q = { ...p };
      collide(q, .27);
      free[j * nx + i] = Math.hypot(q.x - p.x, q.z - p.z) < .02 ? 1 : 0;
    }
  const k0 = (() => {
    const d = doorway(r);
    let best = -1,
      near = Infinity;
    for (let k = 0; k < free.length; k++)
      if (free[k]) {
        const e = Math.hypot(r.x0 + ((k % nx) + .5) * S - d.x, r.z0 + (Math.floor(k / nx) + .5) * S - d.z);
        if (e < near) {
          near = e;
          best = k;
        }
      }
    return best;
  })();
  const open = new Uint8Array(nx * nz),
    queue = [k0];
  open[k0] = 1;
  for (let n = 0; n < queue.length; n++) {
    const c = queue[n],
      i = c % nx,
      j = Math.floor(c / nx);
    for (const [u, v] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      const k = v * nx + u;
      if (u >= 0 && v >= 0 && u < nx && v < nz && free[k] && !open[k]) {
        open[k] = 1;
        queue.push(k);
      }
    }
  } /* only the floor you can walk to from the door: there is a sliver inside a long bench, where its two halves push equally hard */
  floors.set(r.id, (f = { nx, nz, free: open }));
  return f;
}
export function wayAbout(r, from, to) {
  const { nx, nz, free } = floorOf(r),
    X = (i) => r.x0 + (i + .5) * S,
    Z = (j) => r.z0 + (j + .5) * S,
    cell = (p) => {
      let best = -1,
        near = Infinity;
      for (let k = 0; k < free.length; k++)
        if (free[k]) {
          const d = Math.hypot(X(k % nx) - p.x, Z(Math.floor(k / nx)) - p.z);
          if (d < near) {
            near = d;
            best = k;
          }
        }
      return best;
    };
  const a = cell(from),
    b = cell(to),
    was = new Int32Array(nx * nz).fill(-1),
    queue = [b];
  was[b] = b; /* from the end back, so the way reads forwards */
  for (let n = 0; n < queue.length && was[a] < 0; n++) {
    const c = queue[n],
      i = c % nx,
      j = Math.floor(c / nx);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const u = i + di,
        v = j + dj,
        k = v * nx + u;
      if (
        u < 0 ||
        v < 0 ||
        u >= nx ||
        v >= nz ||
        !free[k] ||
        was[k] >= 0 ||
        (di && dj && !(free[j * nx + u] && free[v * nx + i]))
      )
        continue;
      was[k] = c;
      queue.push(k);
    }
  }
  if (was[a] < 0) return null;
  const all = [a];
  while (all[all.length - 1] !== b) all.push(was[all[all.length - 1]]);
  const out = [];
  for (let n = 1; n < all.length; n++)
    if (n === all.length - 1 || all[n + 1] - all[n] !== all[n] - all[n - 1])
      out.push({ x: +X(all[n] % nx).toFixed(2), z: +Z(Math.floor(all[n] / nx)).toFixed(2) });
  return out;
}

/** Somebody saved where a piece of furniture has since been put stands on the nearest floor you can walk to instead: left to the walls they could be pushed out through one. */
export function footing(p) {
  const r = ROOMS[p.room];
  if (!r || p.sitting) return;
  const q = { x: p.x, z: p.z };
  collide(q, .27);
  if (Math.hypot(q.x - p.x, q.z - p.z) < .1) return;
  const { nx, free } = floorOf(r);
  let near = Infinity;
  for (let k = 0; k < free.length; k++)
    if (free[k]) {
      const x = r.x0 + ((k % nx) + .5) * S,
        z = r.z0 + (Math.floor(k / nx) + .5) * S,
        d = Math.hypot(x - p.x, z - p.z);
      if (d < near) {
        near = d;
        q.x = x;
        q.z = z;
      }
    }
  if (near < Infinity) {
    p.x = q.x;
    p.z = q.z;
  }
}

// ---- Customers. ----
const doorway = (r) => ({ x: r.door.x, z: r.door.z - r.door.out * .85 });
const seated = (r) => !!r.places,
  kept = (r) => seated(r) || !!r.picks; /* where customers come to sit: the places with tables, and the hotel's lobby */
/** Whoever is in a room and in nobody else's way: the 27 by the day's plan, the customers by theirs, and you. */
export function sittersIn(s, r) {
  const out = CAST.map((c) => (viewed(s) === r.id ? roomSpot(s, c.id, r.id) : null)).filter(Boolean);
  for (const w of s.walkers ?? []) if (w.shop?.room === r.id && w.shop.to) out.push(w.shop.to);
  if (s.player.sitting?.bench) out.push(s.player.sitting.bench);
  return out;
}
const freePlace = (s, r, k) => {
  const taken = sittersIn(s, r),
    list = r.places.filter((q) => !taken.some((o) => dist(o, q) < .7));
  return list.length > 2 ? list[k % list.length] : null;
}; /* two are always left for you and whoever comes in */

const freeSpot = (s, r, n, not = null) => {
  const taken = sittersIn(s, r),
    list = r.picks.filter((q) => q !== not && !taken.some((o) => dist(o, q) < .8) && dist(s.player, q) > .8);
  return list.length ? list[n % list.length] : null;
}; /* a stretch of shelf with nobody at it, nor you */

const lively = (you, r) =>
  you.room === r.id || (!you.room && !you.home && Math.hypot(you.x - r.door.x, you.z - r.door.z) < NEAR && !(you.lv > 1.5));
/** How many customers a shop has at this hour, on the whole. */
function custom(r, hour) {
  if (SHUT.has(r.id)) return 0;
  const h = hour % 24;
  if (r.hotel) return h < 7 ? 0 : h < 16.5 ? 2 : 5;
  if (!seated(r)) return h < 8 || h >= 21 ? 1 : r.picks.length > 5 ? 4 : r.picks.length > 3 ? 2 : 1;
  return Math.round(
    Math.min(7, r.places.length - 3) *
      (h < 6 ? .15 : h < 9.5 ? .5 : h < 11.5 ? .25 : h < 14 ? .75 : h < 17.5 ? .3 : h < 22 ? .75 : .35),
  );
}
/** The shops you are in or near have their customers: townspeople who are out of your sight just then are the ones who happen
 *  to be there as you come up, and later ones come in at the door. The rest of the town goes by its own day. */
function bustle(game) {
  const s = game.state,
    you = s.player,
    hour = game.hour(),
    live = ((s.shops ??= {}).live ??= {});
  for (const r of Object.values(ROOMS)) {
    if (!kept(r)) continue;
    if (!lively(you, r)) {
      delete live[r.id];
      continue;
    }
    const first = live[r.id] === undefined;
    if (!first && s.t < live[r.id]) continue;
    live[r.id] = s.t + 5;
    const cast = CAST.filter((c) => s.npcs[c.id].inside && s.npcs[c.id].goal === r.id).length,
      here = s.walkers.filter((w) => (w.shop && !w.shop.hid && w.shop.phase !== 'out' ? w.shop.room : null) === r.id).length;
    let need = custom(r, hour) - cast - here;
    if (need <= 0) continue;
    if (!first) need = 1;
    const spare = s.walkers
      .filter(
        (w) =>
          !w.local &&
          !w.shop &&
          !w.hired &&
          !w.cab &&
          !w.at &&
          !w.drive &&
          !w.trip &&
          !w.ride &&
          !w.held &&
          !(CREW[w.id] && (w.task || atSite(w))) &&
          !(
            driverOf(w.id) && Math.hypot(w.x - (r.x0 + r.x1) / 2, w.z - (r.z0 + r.z1) / 2) > 90
          ) /* not a builder off the site, nor a driver away from where their car stands */ &&
          !(w.down > 0) &&
          !(w.flee > 0) &&
          w.run == null &&
          (w.inside
            ? !(ROOMS[w.goal] && w.goal !== r.id && lively(you, ROOMS[w.goal]))
            : Math.hypot(w.x - you.x, w.z - you.z) > 75) &&
          !(s.t - (w.bagged ?? -1e9) < 200),
      )
      .sort((a, b) => ((+a.id.slice(1) * 37 + (s.t | 0)) % 97) - ((+b.id.slice(1) * 37 + (s.t | 0)) % 97));
    for (const w of spare.slice(0, need)) {
      const d = doorway(r);
      Object.assign(w, {
        goal: r.id,
        inside: true,
        sit: null,
        path: null,
        stay: 0,
        task: null,
        load: null,
        fresh: !first,
        chat: 0,
        stare: 0,
        x: d.x,
        z: d.z,
      });
    }
  }
}

/** A passer-by inside a shop that you are in, or near enough to see into. True while the shop has them; the street's rules take
 *  over again at its door. */
export function patron(game, w, want, dt) {
  const s = game.state,
    r = ROOMS[w.shop?.room ?? w.goal];
  if (!r || !kept(r)) return false;
  const you = s.player,
    live = lively(you, r);
  if (!live) {
    if (w.shop) {
      const d = doorway(r);
      w.x = d.x;
      w.z = d.z + r.door.out * 2;
      if (w.shop.phase !== 'out') w.inside = true;
      w.shop = null;
    }
    w.fresh = false;
    return false;
  }
  const k = +w.id.slice(1),
    n = ((s.t / 20) | 0) + k,
    works = w.work === r.id,
    leaving = () => {
      const o = k % 2 ? 1 : -1;
      return [
        ...(wayAbout(r, w, doorway(r)) ?? [doorway(r)]),
        { x: r.door.x, z: r.door.z + r.door.out * 1 },
        { x: r.door.x + o * (1.6 + (k % 4) * .5), z: r.door.z + r.door.out * 1.5 },
      ];
    };
  if (!w.shop) {
    if (!w.inside) return false;
    const spots = seated(r) ? null : r.picks,
      to =
        works && r.help
          ? sittersIn(s, r).some((o) => dist(o, r.help) < .5)
            ? null
            : r.help
          : spots
            ? freeSpot(s, r, n)
            : freePlace(s, r, k * 7 + 3),
      here = (s.walkers ?? []).filter((o) => o.shop?.room === r.id && !o.shop.hid).length;
    if (!to || here >= (spots ? 4 : r.places.length - 3)) w.shop = { room: r.id, hid: true };
    else {
      w.shop = { room: r.id, phase: 'at', to, t: 0, left: 1 + (k % 3), until: s.t + 26 + ((k * 13) % 24) + (r.hotel ? 40 : 0) };
      if (w.fresh) {
        const d = doorway(r);
        w.x = d.x;
        w.z = d.z;
        w.shop.phase = 'go';
      } else Object.assign(w, { x: to.x, z: to.z, a: to.a });
    }
    w.fresh = false;
  }
  const A = w.shop,
    leave = SHUT.has(r.id) || (A.to === r.help && r.help ? want.key !== r.id : seated(r) && s.t > A.until);
  if (A.hid) {
    if (want.key !== r.id || SHUT.has(r.id)) {
      w.shop = null;
      return false;
    }
    return true;
  }
  if (A.phase === 'pool') return true; /* at the pool table (pool.js) */
  if (A.phase === 'juke') {
    if (!A.path?.length || walk(you, w, A, dt)) {
      w.a = JUKE.a;
      if ((A.t += dt) > 2.4) {
        if (!playing(s)) startTune(game, 'bar', TUNES[n % TUNES.length].id, w.id);
        A.phase = 'out';
        A.path = leaving();
      }
    }
    return true;
  }
  if (
    leave &&
    A.phase === 'at' &&
    r.id === 'bar' &&
    !SHUT.has('bar') &&
    !playing(s) &&
    dice(k, s.t | 0, 47) < .45 &&
    dist(you, JUKE) > 1.6 &&
    !s.walkers.some((o) => o.shop?.phase === 'juke')
  ) {
    A.phase = 'juke';
    A.to = null;
    A.t = 0;
    A.path = wayAbout(r, w, JUKE) ?? [];
    return true;
  } /* a coin in the jukebox on the way out */
  if (leave && A.phase !== 'out') {
    A.phase = 'out';
    A.to = null;
    A.path = leaving();
  }
  if (A.phase === 'go') {
    A.path ??= wayAbout(r, w, A.to.out ?? A.to) ?? [];
    if (walk(you, w, A, dt)) {
      A.phase = 'at';
      A.path = null;
      A.t = 0;
      Object.assign(w, { x: A.to.x, z: A.to.z, a: A.to.a });
    }
    return true;
  }
  if (A.phase === 'out') {
    if (!walk(you, w, A, dt)) return true;
    w.shop = null;
    w.inside = false;
    w.stay = 0;
    w.bagged = s.t;
    w.path = null;
    w.goal = want.key === r.id ? r.id : null;
    collide(w, .34);
    return false;
  } /* done here before the day moves on: they stand about outside until it does */
  if (A.phase === 'topay') {
    if (walk(you, w, A, dt)) {
      A.phase = 'pay';
      A.t = 3;
      w.a = A.to.a;
    }
    return true;
  }
  A.t += dt;
  w.a = A.to.a;
  if (A.to === r.help) return true;
  if (A.to?.booth !== undefined && A.t < CHANGE) return true;
  if (!seated(r) && A.t > 7 + ((k * 31) % 7)) {
    // along to the next shelf; and at the end, to the till
    if (A.phase === 'pay') {
      game.emit('till', { room: r.id, x: w.x, z: w.z });
      A.phase = 'out';
      A.to = null;
      A.path = leaving();
      return true;
    }
    if (!works && A.left-- <= 0) {
      if (r.till && ![...s.walkers].some((o) => o !== w && o.shop?.room === r.id && o.shop.paying) && dist(you, r.till) > 1) {
        A.paying = true;
        A.to = { ...r.till, a: Math.atan2(r.staff.x - r.till.x, r.staff.z - r.till.z) };
        A.phase = 'topay';
        A.path = wayAbout(r, w, r.till) ?? [];
      } else {
        A.left = 0;
        A.t = 4;
      }
      return true;
    }
    const stall =
      r.booths && !works && !A.tried && dice(k, s.t | 0, 41) < .5
        ? r.booths.find(
            (b) =>
              s.player.booth?.n !== b.booth &&
              dist(you, b.front) > 1.2 &&
              dist(you, b) > 1.2 &&
              !s.walkers.some((o) => o.shop?.room === r.id && o.shop.to?.booth === b.booth),
          )
        : null;
    const next = stall ?? freeSpot(s, r, n, A.to);
    if (next) {
      A.to = next;
      A.phase = 'go';
      A.path = null;
      if (stall) {
        A.tried = true;
        A.path = [...(wayAbout(r, w, stall.front) ?? []), { x: stall.front.x, z: stall.front.z }, { x: stall.x, z: stall.z }];
      }
    }
    A.t = 0;
  }
  return true;
}
export function walk(you, w, A, dt, top = 1.2) {
  const q = A.path?.[0];
  if (!q) return true;
  const dx = q.x - w.x,
    dz = q.z - w.z,
    d = Math.hypot(dx, dz),
    step = Math.min(top, w.pace) * dt,
    ox = you.x - w.x,
    oz = you.z - w.z;
  if (Math.hypot(ox, oz) < .75 && ox * dx + oz * dz > 0 && !you.car && !you.sitting && (A.held = (A.held ?? 0) + dt) < 4)
    return false;
  else if (Math.hypot(ox, oz) > .9) A.held = 0; /* you are in the way: they wait, then squeeze by */
  if (d <= step) {
    w.x = q.x;
    w.z = q.z;
    A.path.shift();
    return !A.path.length;
  }
  w.x += (dx / d) * step;
  w.z += (dz / d) * step;
  w.a = Math.atan2(dx, dz);
  w.moving = true;
  return false;
}

// ---- You. ----
export const roomFor = (p, k) =>
  KEEPS.has(k) ? !(p.keeps?.[k] || p.basket?.goods[k]) : pocketed(p) + count(p.basket?.goods) < POCKET;
/** What can be done with shelves, plates and the till, in the room you are in. */
export function shopActions(game) {
  const s = game.state,
    p = s.player,
    r = ROOMS[p.room],
    out = [];
  if (!r) return out;
  const staff = game.server(r.id),
    who = staff && (HANDS[staff]?.name ?? called(CAST.find((c) => c.id === staff).name));
  if (p.sitting) return out;
  const debt = owing(s, r.id),
    full = count(p.basket?.goods),
    at = !!r.serve && dist(p, r.serve) < 1.8;
  if (debt) {
    if (at)
      out.push({
        id: 'till:owe',
        label: staff ? `Pay ${who} what you owe (${debt.cost})` : 'Nobody is serving',
        off: !staff || s.money < debt.cost,
      });
    return out;
  }
  if (p.tray) {
    const q = seatNear(s, r, p);
    if (q >= 0) out.push({ id: `dine:${q}`, label: 'Sit down and eat' });
    return out;
  }
  if (at && full)
    out.push({
      id: 'till:pay',
      label: staff ? `Pay for ${full === 1 ? 'it' : `${full} things`} (${total(p.basket.goods)})` : 'Nobody is serving',
      off: !staff || s.money < total(p.basket.goods),
    });
  const q = r.picks?.filter((o) => o.goods.length && dist(o, p) < LOOK).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (q) {
    for (const k of q.goods) {
      const have = KEEPS.has(k) && p.keeps?.[k];
      out.push({
        id: `pick:${k}`,
        label: have
          ? `You have ${GOODS[k][3]}`
          : roomFor(p, k)
            ? `Take ${GOODS[k][3]} (${GOODS[k][0]})`
            : 'You can carry no more',
        off: have || !roomFor(p, k),
      });
    }
    if (full) out.push({ id: 'till:back', label: 'Put it all back' });
  }
  return out;
}
const seatNear = (s, r, p) => {
  let best = -1,
    near = 1.5;
  const taken = sittersIn(s, r);
  r.places?.forEach((q, k) => {
    const d = Math.min(dist(q, p), dist(q.out, p));
    if (d < near && !taken.some((o) => dist(o, q) < .5)) {
      near = d;
      best = k;
    }
  });
  return best;
};

/** A plate from the counter: paid for, and in your hands. */
export function serve(game, k, food) {
  const p = game.state.player;
  p.tray = { k, room: p.room, t: 0, hp: food[1], wind: food[2], what: food[3] };
  game.emit('plate', { k, what: food[3], id: game.server(p.room) });
}
export function shopDo(game, verb, arg) {
  const s = game.state,
    p = s.player,
    r = ROOMS[p.room];
  if (verb === 'pick') {
    const b = (p.basket ??= { room: r.id, goods: {} });
    b.goods[arg] = (b.goods[arg] ?? 0) + 1;
    game.emit('picked', { k: arg, what: GOODS[arg][3], n: count(b.goods), cost: total(b.goods), first: count(b.goods) === 1 });
  } else if (verb === 'dine') {
    const q = r.places[+arg];
    p.sitting = { x: q.out.x, z: q.out.z, a: q.a, dine: +arg, bench: { x: q.x, z: q.z, a: q.a, top: q.top } };
    Object.assign(p, { x: q.x, z: q.z, a: q.a, vx: 0, vz: 0 });
    p.tray.t = 0;
    p.tray.at = q.plate;
    game.emit('sat', {});
  } else if (arg === 'back') {
    p.basket = null;
    game.emit('putback', {});
  } else if (arg === 'pay') {
    const cost = total(p.basket.goods),
      n = count(p.basket.goods),
      id = game.server(r.id);
    s.money -= cost;
    pocket(p);
    game.served(id);
    game.emit('paid', { id, cost, n });
  } else if (arg === 'owe') {
    const d = owing(s, r.id),
      id = game.server(r.id);
    s.money -= d.cost;
    delete s.shops.owe[r.id];
    for (const w of WARDENS) {
      const q = s.minds[w].beliefs[d.fact];
      if (q) q.settled = true;
    }
    game.emit('squared', { id, cost: d.cost });
  }
}
function pocket(p) {
  for (const [k, n] of Object.entries(p.basket.goods))
    if (KEEPS.has(k)) (p.keeps ??= {})[k] = true;
    else (p.bag ??= {})[k] = (p.bag[k] ?? 0) + n;
  p.basket = null;
}

/** What in your pockets would do you most good now: enough to mend you without waste; short of breath, something for that. */
export function bestFor(p) {
  const need = 100 - (p.hp ?? 100),
    puffed = 1 - (p.wind ?? 1),
    list = Object.keys(p.bag ?? {}).filter(
      (k) => p.bag[k] > 0 && ((GOODS[k][1] > 0 && need >= 2) || (GOODS[k][2] > 0 && puffed > .3)),
    );
  return list.sort((a, b) => worth(b) - worth(a))[0] ?? null;
  function worth(k) {
    const [, hp, wind] = GOODS[k];
    return Math.min(hp, need) - Math.max(0, hp - need) * .6 + Math.min(wind, puffed) * 20;
  }
}
/** Eat it, drink it or put it on: a moment's work, on your feet. */
export function use(game, k = null) {
  const p = game.state.player,
    it = k ?? bestFor(p);
  if (!it || !(p.bag?.[it] > 0) || p.car || p.sitting || p.tray || p.snack || p.fuel || p.move || p.hidden || game.state.ended)
    return false;
  if (--p.bag[it] <= 0) delete p.bag[it];
  p.snack = { k: it, t: 0 };
  game.emit('using', { k: it, what: GOODS[it][3] });
  return true;
}

/** One step of the shops: what you are eating, and whether you have gone out without paying. */
export function shopsStep(game, dt) {
  const s = game.state,
    p = s.player,
    T = p.tray;
  bustle(game);
  if (p.snack) {
    p.snack.t += dt;
    if (p.snack.t >= BITE || p.car) {
      const [, hp, wind, what] = GOODS[p.snack.k];
      p.hp = Math.min(100, (p.hp ?? 100) + hp);
      p.wind = Math.min(1, (p.wind ?? 1) + wind);
      game.emit('used', { k: p.snack.k, what, hp: Math.round(p.hp) });
      p.snack = null;
    }
  }
  if (T) {
    if (p.sitting?.dine !== undefined) {
      const q = Math.min(dt, EAT - T.t);
      T.t += dt;
      if (q > 0) {
        p.hp = Math.min(100, (p.hp ?? 100) + (T.hp * q) / EAT);
        p.wind = Math.min(1, (p.wind ?? 1) + (T.wind * q) / EAT);
      }
      if (T.t >= EAT) {
        p.tray = null;
        p.empty = { ...T.at, k: T.k, room: T.room };
        game.emit('eaten', { what: T.what, hp: Math.round(p.hp) });
      }
    } else if (T.t > 0)
      p.tray = null; // up and gone from a plate half eaten
    else if (p.room !== T.room) {
      p.tray = null;
      game.emit('plateleft', { room: T.room });
    }
  }
  if (p.empty && p.room !== p.empty.room) p.empty = null;
  if (p.room && !p.sitting && !s.pool?.on)
    for (const w of s.walkers ?? [])
      if (
        w.shop?.room === p.room &&
        !w.shop.hid &&
        !(w.shop.phase === 'at' && seated(ROOMS[p.room]) && w.shop.to !== ROOMS[p.room].help)
      ) {
        const dx = p.x - w.x,
          dz = p.z - w.z,
          d = Math.hypot(dx, dz);
        if (d < .6 && d > 1e-3) {
          p.x += (dx / d) * (.6 - d);
          p.z += (dz / d) * (.6 - d);
          collide(p, .3);
        }
      } /* round each other, not through */
  const B = p.basket;
  if (!B) return;
  if (p.room === B.room) {
    const d = ROOMS[B.room].door,
      near = Math.hypot(p.x - d.x, p.z - d.z) < 2.6;
    if (near && !B.told) {
      B.told = true;
      game.emit('unpaid', { id: game.server(B.room), cost: total(B.goods) });
    } else if (!near) B.told = false;
    return;
  }
  steal(game, B);
}
/** Out of the door with the basket. */
function steal(game, B) {
  const s = game.state,
    p = s.player,
    r = ROOMS[B.room],
    cost = total(B.goods),
    id = handIn(B.room),
    f = {
      id: `f${s.nextFact++}`,
      kind: 'shoplift',
      t: s.t,
      x: r.door.x,
      z: r.door.z + r.door.out,
      coat: p.coat,
      hat: p.hat ?? null,
      paint: null,
      shop: B.room,
    };
  s.facts[f.id] = f;
  pocket(p);
  ((s.shops ??= {}).owe ??= {})[B.room] = { cost: cost * 2, fact: f.id, t: s.t };
  const seen = [];
  for (const w of s.walkers ?? [])
    if (w.shop?.room === B.room && !w.shop.hid) {
      w.saw = { fact: f.id, t: s.t, conf: .75 };
      seen.push(w.id);
    }
  let told = null;
  if (cost >= 6) {
    const near = WARDENS.filter((q) => !s.npcs[q].inside)
      .sort((a, b) => dist(s.npcs[a], f) - dist(s.npcs[b], f))
      .slice(0, 2);
    for (const q of near)
      s.minds[q].beliefs[f.id] = {
        kind: 'shoplift',
        sev: KINDS.shoplift.sev,
        good: false,
        conf: .8,
        t: s.t,
        src: 'told',
        hops: 1,
        who: null,
        coat: f.coat,
        hat: f.hat,
      };
    const n = near[0] && s.npcs[near[0]];
    if (n && !(n.chase > 0)) {
      n.goal = null;
      n.path = null;
      n.sent = { x: f.x, z: f.z, until: s.t + 60, house: -1 };
      told = near[0];
    }
  }
  game.emit('stole', { id, cost, room: B.room, seen, told });
}
