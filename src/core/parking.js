// Using the car park: a barrier on each lane, a ticket on the way in, and what you owe on the way out. The first hour is free.
// Pull up to a barrier and it lifts by itself; drive at one and it snaps, which people will talk about if they see it.
import { ARMS, X0 } from './decks.js';
import { half, HANDLING, kindOf } from './fleet.js';
import { witness } from './mind.js';
import { isTwo } from './ride.js';

export const RATE = { free: 1, per: 3, cost: 1, most: 6, lost: 3, season: 15 };
const TOO_TALL = new Set(['boxtruck']),
  LANE = { in: { z: (ARMS.in.z0 + ARMS.in.z1) / 2, dir: 1 }, out: { z: (ARMS.out.z0 + ARMS.out.z1) / 2, dir: -1 } },
  ARM = (ARMS.in.x0 + ARMS.in.x1) / 2;
const book = (s) => (s.park ??= { in: { up: false }, out: { up: false }, tickets: {}, owes: 0 });
/** Crowns for a car that went in at `t` (null: no ticket for it) and leaves at `now`. */
export function fee(t, now, HOUR) {
  if (t == null) return RATE.lost;
  const h = (now - t) / HOUR;
  return h <= RATE.free ? 0 : Math.min(RATE.most, Math.ceil((h - RATE.free) / RATE.per) * RATE.cost);
}

/** A step of both barriers. Before anybody moves, so what is in the way is settled for the whole step. */
export function parkStep(game, dt) {
  const s = game.state,
    b = book(s);
  for (const k of ['in', 'out']) {
    const L = LANE[k],
      g = b[k];
    let wants = null,
      under = false;
    for (const c of [...s.cars, ...s.traffic]) {
      if (c.lv > 1.5 || Math.abs(c.z - L.z) > 3 || Math.abs(c.x - ARM) > 9) {
        if (g.on?.[c.id]) delete g.on[c.id];
        continue;
      }
      const h = half(c),
        along = Math.sin(c.a) * L.dir,
        reach = Math.abs(Math.sin(c.a)) * h.d + Math.abs(Math.cos(c.a)) * h.w,
        gap = (ARM - c.x) * L.dir - reach; // how far its nose is from the arm
      if (Math.abs(c.x - ARM) < reach + .35 && Math.abs(c.z - L.z) < 2.4) {
        under = true;
        const past = L.dir * (c.x - ARM) > 0;
        (g.on ??= {})[c.id] ??= past ? 'far' : 'near';
        if (past && g.on[c.id] === 'near') {
          g.on[c.id] = 'far';
          passed(game, b, k, c);
        }
      } else if (g.on?.[c.id]) delete g.on[c.id];
      const v = c.v * along;
      if (gap > -.2 && gap < 2.4 && Math.abs(c.z - L.z) < 1.5 && along > .6) {
        if (!g.up && !(g.broken > s.t) && v > 4.5 && gap < v * dt + .25) snap(game, k, c, v);
        else if (Math.abs(c.v) < 4) wants = c;
      }
    }
    if (g.broken && g.broken <= s.t) g.broken = 0;
    if (!g.up && wants && !under) {
      if (TOO_TALL.has(kindOf(wants))) {
        if (wants.id === s.player.car && s.t - (g.told ?? -99) > 6) {
          g.told = s.t;
          game.emit('tootall', {});
        }
      } else if ((g.t = (g.t ?? 0) + dt) > .5) {
        g.up = true;
        g.t = 0;
        game.emit('barrier', { up: true, x: ARM, z: L.z });
      }
    } else if (!g.up) g.t = 0;
    if (g.up) {
      g.t = under || wants ? 0 : (g.t ?? 0) + dt;
      if (g.t > 1.2) {
        g.up = false;
        g.t = 0;
        game.emit('barrier', { up: false, x: ARM, z: L.z });
      }
    }
    ARMS[k].up = g.up || g.broken > s.t;
  }
}
/** Its middle is past the arm: a ticket, or the reckoning. */
function passed(game, b, k, c) {
  const s = game.state,
    mine = c.id === s.player.car;
  if (isTwo(c)) return;
  if (k === 'in') {
    if (b.tickets[c.id] === undefined) {
      b.tickets[c.id] = s.t;
      if (mine) game.emit('ticket', { season: b.season > s.t });
    }
    return;
  }
  if (b.out.done === c.id && s.t - b.out.at < 8) return;
  b.out.done = c.id;
  b.out.at = s.t;
  const t = b.tickets[c.id];
  delete b.tickets[c.id];
  if (!mine || b.out.broken > s.t) return; /* no barrier, no till */
  const due = (b.season > s.t ? 0 : fee(t, s.t, game.HOUR)) + b.owes,
    pay = Math.min(s.money, due);
  s.money -= pay;
  b.owes = due - pay;
  game.emit('paidpark', { due, pay, owes: b.owes, lost: t === undefined && due > 0 });
}
function snap(game, k, c, v) {
  const s = game.state,
    g = s.park[k];
  g.broken = s.t + 10 * game.HOUR;
  ARMS[k].up = true;
  c.v *= .82;
  c.damage = Math.min(100, (c.damage ?? 0) + 2);
  game.emit('snapped', { x: ARM, z: LANE[k].z, v, mine: c.id === s.player.car });
  if (c.id !== s.player.car) return;
  const t = s.park.tickets[c.id];
  if (k === 'out') delete s.park.tickets[c.id];
  s.park.owes +=
    5 + (k === 'out' ? fee(t, s.t, game.HOUR) : 0); /* the machine has your number: it is owed when you next leave or pay */
  witness(game, 'kerb', { ...c, x: X0 - 1.2 });
}
/** On foot at the ticket machine. */
export function parkActions(game) {
  const s = game.state,
    p = s.player,
    b = book(s);
  if (p.lv > 1.5 || Math.hypot(p.x - 410.6, p.z - 172.07) > 2.6) return [];
  const out = [];
  if (b.owes) out.push({ id: 'park:owes', label: `Pay what you owe the car park (${b.owes})`, off: s.money < b.owes });
  if (!(b.season > s.t))
    out.push({ id: 'park:season', label: `Buy a week's parking (${RATE.season})`, off: s.money < RATE.season });
  return out;
}
export function parkAct(game, what) {
  const s = game.state,
    b = book(s);
  if (what === 'owes') {
    s.money -= b.owes;
    b.owes = 0;
    game.emit('paidpark', { due: 0, pay: 0, owes: 0, cleared: true });
  } else if (what === 'season') {
    s.money -= RATE.season;
    b.season = s.t + 7 * 24 * game.HOUR;
    game.emit('season', {});
  }
}
