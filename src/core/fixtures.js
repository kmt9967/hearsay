// What stands at the kerb and gives way when a car hits it hard: parking meters, letter boxes, hydrants, news boxes, road signs.
// Each is a solid like any other (solids.js) until then. Struck fast enough it comes off its foot, flies and lies in the road;
// a hydrant leaves a fountain behind, a meter its coins. Slower than that and it stops the car as a post does. Only what is down
// is kept in the saved game (s.felled). Once you have been well away for a while the town has put it back.
import { collide } from './city.js';
import { pointSpeed } from './chassis.js';
import { half } from './fleet.js';
import { startle } from './walkers.js';
import { witness } from './mind.js';
import { SOLIDS, nearby, overlap } from './solids.js';
import { GOODS, roomFor } from './shops.js';

/** The speed that brings it down (metres a second), the share of its speed the car loses, how tall it is, and the harm it does. */
export const FRAIL = {
  meter: { give: 3.4, lose: .05, h: 1.4, harm: 3 },
  mailbox: { give: 3, lose: .04, h: 1.2, harm: 2 },
  hydrant: { give: 6, lose: .16, h: .75, harm: 8 },
  postbox: { give: 8, lose: .22, h: 1.46, harm: 10 },
  news: { give: 3.4, lose: .06, h: 1.15, harm: 3 },
  speed: { give: 4, lose: .05, h: 2.5, harm: 3 },
};
export const FIXTURES = SOLIDS.filter((o) => FRAIL[o.kind]).map((o) => ({
  id: `${o.kind}${Math.round(o.x * 2)}_${Math.round(o.z * 2)}`,
  kind: o.kind,
  x: o.x,
  z: o.z,
  a: o.a ?? 0,
  solid: o,
}));
const BY = new Map(FIXTURES.map((f) => [f.solid, f])),
  BY_ID = new Map(FIXTURES.map((f) => [f.id, f]));
export const VENDORS = SOLIDS.filter((o) => o.kind === 'vend'),
  NEWS = FIXTURES.filter((f) => f.kind === 'news');
export const VENDS = ['lemonade', 'chocolate', 'crisps'],
  SPOUT = 45,
  COINS = 3;
const AWAY = 75,
  LEFT = 90,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** The solids are one list for the whole program: this makes it say what is down in this game. */
let now = null;
export function setFixtures(s) {
  s.felled ??= {};
  if (now === s.felled) return;
  now = s.felled;
  for (const f of FIXTURES) f.solid.off = !!now[f.id];
}

/** Anything frail under the car's body now, hit fast enough to give. */
export function fell(game, c) {
  const s = game.state,
    sp = Math.hypot(c.v, c.u ?? 0);
  if (sp < 3 || (c.h ?? 0) > .8 || c.lv > 1.5) return;
  const b = half(c);
  for (const o of nearby(c.x, c.z, 3.2)) {
    const f = BY.get(o);
    if (!f) continue;
    const hit = overlap(o, (o.r ?? .25) + .06, { x: c.x, z: c.z, c: Math.cos(c.a), s: Math.sin(c.a), w: b.w, d: b.d });
    if (!hit) continue;
    const K = FRAIL[f.kind],
      at = pointSpeed({ u: 0, w: 0, ...c }, o.x, o.z),
      into = at.x * hit.x + at.z * hit.z;
    if (into < K.give) continue;
    o.off = true;
    s.felled[f.id] = {
      x: f.x,
      z: f.z,
      h: 0,
      vx: at.x * .5 + hit.x * into * .2,
      vz: at.z * .5 + hit.z * into * .2,
      vy: Math.min(3.4, 1 + into * .16),
      a: Math.atan2(at.x, at.z),
      tip: 0,
      t: 0,
      ...(f.kind === 'meter' ? { coins: COINS } : {}),
    };
    c.v *= 1 - K.lose;
    if (c.u) c.u *= 1 - K.lose;
    c.damage = Math.min(100, (c.damage ?? 0) + K.harm * Math.min(1, into / 14));
    game.emit('felled', { id: f.id, kind: f.kind, x: f.x, z: f.z, v: into, mine: c.id === s.player.car });
    startle(game, f, 1, null);
    if (c.id === s.player.car && s.t - (s.flags.kerbAt ?? -99) > 20) {
      s.flags.kerbAt = s.t;
      witness(game, 'kerb', c);
    }
  }
}

export function updateFixtures(game, dt) {
  const s = game.state,
    you = s.player;
  setFixtures(s);
  for (const [id, o] of Object.entries(s.felled)) {
    const f = BY_ID.get(id);
    if (!f) {
      delete s.felled[id];
      continue;
    }
    o.t += dt;
    if (o.h > 0 || o.vy > 0) {
      o.vy -= 9.81 * dt;
      o.h += o.vy * dt;
      if (o.h <= 0) {
        o.h = 0;
        o.vy = o.vy < -2.4 ? -o.vy * .22 : 0;
        if (o.t < 3) game.emit('clatter', { kind: f.kind, v: 3 + Math.abs(o.vy), x: o.x, z: o.z });
      }
    }
    if (o.tip < 1) o.tip = Math.min(1, o.tip + dt * 3.2);
    const v = Math.hypot(o.vx, o.vz);
    if (v > .05) {
      const slow = o.h > 0 ? 1 : Math.max(0, 1 - (10 * dt) / v);
      o.vx *= slow;
      o.vz *= slow;
      const q = { x: o.x + o.vx * dt, z: o.z + o.vz * dt };
      if (collide(q, .2)) {
        o.vx *= -.2;
        o.vz *= -.2;
      }
      o.x = q.x;
      o.z = q.z;
    } else o.vx = o.vz = 0;
    if (o.coins && o.t > 1 && !you.car && !you.room && dist(o, you) < 1.3) {
      s.money += o.coins;
      game.emit('coins', { n: o.coins });
      o.coins = 0;
    }
    if (o.t > LEFT && dist(o, you) > AWAY && dist(f, you) > AWAY && ![...s.cars, ...s.traffic].some((c) => dist(c, f) < 3.2)) {
      delete s.felled[id];
      f.solid.off = false;
    }
  }
}

const front = (o, d) => ({ x: o.x + Math.sin(o.a ?? 0) * d, z: o.z + Math.cos(o.a ?? 0) * d });
export function fixtureActions(game) {
  const s = game.state,
    p = s.player,
    out = [];
  if (p.car || p.sitting || p.room || p.home || p.lv > 1.5) return out;
  const v = VENDORS.find((o) => dist(front(o, .9), p) < 1.1);
  if (v)
    for (const k of VENDS)
      out.push({
        id: `vend:${k}`,
        label: roomFor(p, k) ? `Buy ${GOODS[k][3]} (${GOODS[k][0]})` : 'You can carry no more',
        off: !roomFor(p, k) || s.money < GOODS[k][0],
      });
  const n = NEWS.find((f) => !f.solid.off && dist(front(f, .7), p) < 1.1);
  if (n)
    out.push({ id: 'bell', label: s.papers?.length ? 'Read the Bell' : 'The Bell comes out at eight', off: !s.papers?.length });
  return out;
}
export function fixtureAct(game, verb, arg) {
  const s = game.state,
    p = s.player;
  if (verb === 'bell') {
    game.emit('bell', {});
    return true;
  }
  if (verb !== 'vend') return false;
  s.money -= GOODS[arg][0];
  (p.bag ??= {})[arg] = (p.bag[arg] ?? 0) + 1;
  game.emit('vended', { k: arg, what: GOODS[arg][3] });
  return true;
}
