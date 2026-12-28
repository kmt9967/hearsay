// The town's people inside a room you are in, or see into from the street: they come in at the door, walk round the counter or to a seat, and leave the
// same way. Until now they were either in the street or behind the counter, with nothing in between. Rooms you are not in
// need none of this: there, somebody is simply in or out.
import { CAST } from './cast.js';
import { HOURS, isOpen } from './city.js';
import { handIn } from './counter.js';
import { ROOMS, staffOf, viewed } from './rooms.js';
import { wayAbout, walk } from './shops.js';

const PACE = 1.55,
  HURRY = 1.75,
  near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const GRACE = 3; // hours of the town's clock (a minute of play) that a shop goes on serving whoever is still inside at closing time
const inner = (r) => ({ x: r.door.x, z: r.door.z - r.door.out * .85 }),
  outer = (r) => ({ x: r.door.x, z: r.door.z + r.door.out * 1.1 });
const through = (r, from, to) => [...(wayAbout(r, from, to) ?? []), { x: to.x, z: to.z }];
const goal = (r, k) => (k < 0 ? r.staff : r.seats[k % r.seats.length]);

/** Somebody comes in while you are here: from where they stand in the street, by the door. */
export function comeIn(n, room) {
  n.indoor = { room, k: null, x: n.x, z: n.z, a: n.a ?? 0, t: 0, from: true, path: null, pace: HURRY };
}
/** How far they still have to walk to their place; nothing once they are there. */
const left = (D) => {
  let d = 0,
    p = D;
  for (const q of D.path ?? []) {
    d += near(p, q);
    p = q;
  }
  return d;
};
/** At the counter, or all but. */
export const serving = (n) =>
  !n.indoor || (n.indoor.out == null && !n.indoor.from && (!n.indoor.path?.length || left(n.indoor) < 1.6));

/** Once a step, after rooms(). When you have only just come within sight of a room, you find everybody in their places. */
export function indoors(game, dt) {
  const s = game.state,
    room = viewed(s),
    fresh = room !== game.sight;
  game.sight = room;
  const r = room && room !== 'home' ? ROOMS[room] : null,
    here = [];
  for (const c of CAST) {
    const n = s.npcs[c.id];
    if (r?.seats && n.inside && n.goal === room) here.push([c.id, n]);
    else if (n.indoor) n.indoor = null;
  }
  if (!here.length) return;
  const boss = staffOf(room, s);
  for (const [, n] of here) {
    if (n.indoor?.room === room) continue;
    if (fresh) n.indoor = { room, k: null, x: n.x, z: n.z, a: 0, t: 0, from: false, path: null };
    else comeIn(n, room);
  }
  for (const [id, n] of here) {
    const D = n.indoor;
    if (D.out != null) {
      if (s.t - D.out < dt * 3) continue;
      D.out = null;
      D.k = null;
      D.path = null;
      D.back = true;
    } /* on the way out, until the day changes its mind */
    let k = -1;
    if (id !== boss) {
      k = D.k ?? -1;
      const used = new Set(here.filter(([o]) => o !== id && o !== boss).map(([, o]) => o.indoor.k));
      if (r.hotel && D.k == null)
        r.seats.forEach((q, j) => {
          if (s.walkers.some((w) => w.shop?.room === room && w.shop.to && near(w.shop.to, q) < .5)) used.add(j);
        });
      /* not into a guest's lap */ if (k < 0 || used.has(k)) {
        k = 0;
        while (used.has(k) && k < r.seats.length - 1) k++;
      }
    } /* the same seat for as long as they stay: they used to shuffle along when somebody left */
    if (k !== D.k) {
      const to = goal(r, k),
        started = D.k != null || D.back;
      D.k = k;
      D.back = false;
      if (!D.from && !started) Object.assign(D, { x: to.x, z: to.z, a: to.a, path: null });
      else D.path = D.from ? [outer(r), inner(r), ...through(r, inner(r), to)] : through(r, D, to);
      D.from = false;
    }
    if (D.path?.length && game.talkingTo !== id) {
      D.pace ??= PACE;
      if (walk(s.player, D, D, dt, HURRY)) {
        const to = goal(r, k);
        D.path = null;
        D.a = to.a;
        D.pace = PACE;
        if (k < 0 && s.player.await === id) {
          s.player.await = null;
          game.emit('greet', { id, room, visits: s.visits?.[room] ?? 1 });
        }
      }
    }
  }
}

/** Time to go: out by the door on foot if you are there to see it, or see in. True until they are outside. */
export function leaving(game, n, dt) {
  const s = game.state,
    D = n.indoor,
    r = D && ROOMS[D.room];
  if (!r || viewed(s) !== D.room || n.goal !== D.room) return false;
  if (D.out == null) D.path = D.from ? [outer(r)] : [...through(r, D, inner(r)), outer(r)];
  D.out = s.t;
  D.pace = PACE;
  if (!walk(s.player, D, D, dt, PACE)) return true;
  Object.assign(n, { x: D.x, z: D.z, a: D.a, indoor: null });
  return false;
}

/** Whoever serves here and is not one of the named townspeople: while the shop is open, and for a little after to whoever is still inside. */
export function onDuty(s, room, hour) {
  const id = handIn(room);
  if (!id) return null;
  if (isOpen(room, hour)) return id;
  return s.player.room === room && past(room, hour) < GRACE ? id : null;
}
/** Hours since closing time. */
const past = (room, hour) => (((hour - HOURS[room][1]) % 24) + 24) % 24;
/** Tells you it is closing time, says so again, and then goes home. */
export function closing(game) {
  const s = game.state,
    p = s.player,
    room = p.room,
    id = room && handIn(room);
  if (!id || isOpen(room, game.hour())) {
    if (p.late) p.late = null;
    return;
  }
  const h = past(room, game.hour()),
    n = h >= GRACE ? 3 : h >= GRACE * .6 ? 2 : 1;
  if (p.late?.room === room && p.late.n >= n) return;
  if (!p.late && n === 3) {
    p.late = { room, n };
    return;
  }
  /* you slept through it, or came back to a save */ p.late = { room, n };
  game.emit('closing', { id, room, n });
}
