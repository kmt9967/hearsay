// Drivers you pull out of their cars. Taking a car that somebody is sitting in: you open their door, they are hauled out
// and land on the street (no harm beyond their pride), and you get in. What they do then is their own: some shout after
// you, some back away, some walk straight to the nearest warden and describe you, coat and hat, as they saw you.
// Everything here is decided by traffic's own dice (roads.js), never the story's, so the town's secrets play out the same.
import { dice } from './roads.js';
import { DOORS, VENUES, collide, groundAt, walled } from './city.js';
import { venueDoor } from './outings.js';
import { SOLIDS } from './solids.js';
import { KINDS } from './mind.js';
import { WARDENS } from './law.js';
import { HANDLING, kindOf } from './fleet.js';
import { TIME, spotAt } from './doors.js';

export const VOICES = ['s1', 's2', 's3', 's4'];
export const MOODS = ['shout', 'flee', 'report'];
const WALK = 1.45,
  RUN = 4.2,
  PULL = 1.5; // how long the hauling-out takes, after the door is open
export const PULL_TIME = PULL;

/** Somebody is pulled out of car `t` (still a traffic car) by its `side` door. Returns the new motorist. */
export function pullOut(game, t, side, fact) {
  const s = game.state,
    p = s.player,
    n = (s.nextMotorist = (s.nextMotorist ?? 0) + 1),
    k = +t.id.slice(1) || 0,
    kind = kindOf(t);
  const big = ['pickup', 'boxtruck', 'scout', 'muscle'].includes(kind),
    r = dice(n, k, Math.floor(s.t));
  const mood = big && r < .5 ? 'shout' : MOODS[Math.floor(dice(n, k, 3) * 3)]; // a pickup driver is likelier to stand his ground
  const H = HANDLING[kind] ?? HANDLING.saloon,
    w = H.width / 2 + .8,
    /* out past the door, and back along the car: clear of you at the door */ sx = Math.cos(t.a) * side,
    sz = -Math.sin(t.a) * side;
  const m = {
    id: `m${n}`,
    voice: VOICES[Math.floor(dice(n, k, 5) * VOICES.length)],
    mood,
    look: Math.floor(dice(n, k, 7) * 997),
    kind,
    car: null,
    side,
    x: t.x + sx * w - Math.sin(t.a) * 1.3,
    z: t.z + sz * w - Math.cos(t.a) * 1.3,
    a: t.a + (side * Math.PI) / 2,
    seat: { x: t.x, z: t.z, a: t.a },
    phase: 'wait',
    t: 0,
    down: 0,
    fact,
    saw: { coat: p.coat, hat: p.hat ?? null },
    vx: 0,
    vz: 0,
  };
  collide(m, .35, groundAt(m.x, m.z) + .25);
  (s.motorists ??= []).push(m);
  return m; // a lamp post or a wall where they would land: beside it instead
}

/** A driver who has pulled in to the kerb (traffic.js) gets out for a moment: out by their own door on the street side, round the
 *  front of the car to the pavement, a while at a shop front, and back the same way and in. `slot` is the car's place in the traffic,
 *  which the drawing uses to give them the face and coat they had at the wheel. Their mood waits for whoever takes the car meanwhile. */
export function errand(game, t, slot, to = null) {
  const s = game.state,
    n = (s.nextMotorist ?? 0) + 1,
    k = +t.id.slice(1) || 0,
    kind = kindOf(t),
    H = HANDLING[kind] ?? HANDLING.saloon,
    door = spotAt(t, 1);
  const go = to ?? destination(t, H, dice(n, k, 23));
  if (!go) return null;
  s.nextMotorist = n; // nowhere to go from here: they stay in the car
  const r = dice(n, k, 21),
    wait = go.wait[0] + dice(n, k, 22) * (go.wait[1] - go.wait[0]);
  const m = {
    id: `m${n}`,
    voice: VOICES[Math.floor(dice(n, k, 5) * VOICES.length)],
    mood: MOODS[Math.floor(dice(n, k, 3) * 3)],
    look: Math.floor(dice(n, k, 7) * 997),
    kind,
    slot,
    car: t.id,
    side: 1,
    x: door.x,
    z: door.z,
    a: t.a + 1.35,
    phase: 'alight',
    t: 0,
    down: 0,
    fact: null,
    saw: null,
    vx: 0,
    vz: 0,
    errand: {
      what: go.what,
      wait,
      shop: go.stand,
      via: go.via,
      gate: go.gate,
      face: go.face,
      inside: go.what === 'door',
      pump: go.pump,
      by: go.way,
      carry: go.back(r),
      drop: go.out(r),
      way: null,
    },
  };
  t.park.out = m.id;
  (s.motorists ??= []).push(m);
  return m;
}
/** Where a driver who has pulled in goes, on the pavement side within a short walk: in at a shop or public door, to a front door
 *  (a parcel, or a word with whoever lives there), to a post box with a letter, or to a market stall. Each is somewhere the town
 *  really has one (city.js DOORS, the porches, post boxes and stalls in solids.js), reached without a fence or wall in the way. */
const ERRANDS = {
  door: { wait: [8, 18], out: () => null, back: (r) => (r < .35 ? 'drink' : r < .6 ? 'parcel' : null) },
  porch: { wait: [5, 11], out: (r) => (r < .55 ? 'parcel' : null), back: () => null },
  postbox: { wait: [2.5, 4], out: () => 'paper', back: () => null },
  stall: { wait: [4, 8], out: () => null, back: (r) => (r < .6 ? 'paper' : null) },
};
const PLACES_OUT = () => [...Object.values(DOORS), ...Object.keys(VENUES).map((id) => venueDoor(id))];
export function destination(t, H, pick, why = null) {
  const hw = H.width / 2,
    hl = H.length / 2,
    F = [Math.sin(t.a), Math.cos(t.a)],
    L = [Math.cos(t.a), -Math.sin(t.a)],
    from = along(t, -(hw + .6), hl + .6),
    list = [];
  const near = (q) => {
    const dx = q.x - t.x,
      dz = q.z - t.z,
      side = -(dx * L[0] + dz * L[1]),
      ahead = dx * F[0] + dz * F[1];
    return side > hw + 1 && side < hw + 14 && ahead > -10 && ahead < 22;
  };
  const clear = (a, b, end) => {
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (walled(a, b, .25, 0)) return false;
    for (let d = .4; d < l - .4; d += .4) {
      const q = { x: a.x + ((b.x - a.x) * d) / l, z: a.z + ((b.z - a.z) * d) / l },
        x0 = q.x,
        z0 = q.z;
      if (Math.hypot(q.x - end.x, q.z - end.z) < 2.4) break;
      collide(q, .3, groundAt(q.x, q.z) + .25);
      if (Math.hypot(q.x - x0, q.z - z0) > .12) return false;
    }
    return true;
  };
  for (const d of PLACES_OUT())
    if (d && near(d)) list.push({ what: 'door', at: d, stand: { x: d.x, z: d.z }, face: Math.atan2(d.x - from.x, d.z - from.z) });
  for (const o of SOLIDS)
    if (
      (o.kind === 'porch' || o.kind === 'postbox' || o.kind === 'stall') &&
      Math.abs(o.x - t.x) < 22 &&
      Math.abs(o.z - t.z) < 22 &&
      near(o)
    ) {
      const dx = from.x - o.x,
        dz = from.z - o.z,
        d = Math.hypot(dx, dz) || 1,
        u = o.kind === 'porch' ? L : [dx / d, dz / d],
        out =
          (o.kind === 'postbox' ? o.r : o.kind === 'porch' ? (Math.abs(L[0]) > .7 ? o.w : o.d) / 2 : Math.max(o.w, o.d) / 2) +
          .45,
        stand = { x: o.x + u[0] * out, z: o.z + u[1] * out }; // a porch straight out towards the street, where its path or gate is; the rest from the side you come
      list.push({ what: o.kind, at: o, stand, face: Math.atan2(o.x - stand.x, o.z - stand.z) });
    }
  const ok = list.filter((q) => {
    // along the pavement to opposite it, then in: straight, or by the gate if the garden's is off to one side
    const dx = q.stand.x - t.x,
      dz = q.stand.z - t.z,
      z = dx * F[0] + dz * F[1];
    for (const o of [0, .5, -.5, 1, -1, 1.5, -1.5, 2.2, -2.2]) {
      const via = along(t, -(hw + 2), z + o),
        gate = o && along(t, -(hw + 3.4), z + o);
      if (clear(from, via, q.at) && (o ? clear(via, gate, q.at) && clear(gate, q.stand, q.at) : clear(via, q.stand, q.at))) {
        q.via = via;
        q.gate = gate || null;
        return true;
      }
    }
    return false;
  });
  if (why) {
    why.found = list.length;
    why.clear = ok.length;
    why.kinds = list.map((q) => q.what + (ok.includes(q) ? '' : '-blocked'));
  }
  if (!ok.length) return null;
  const g = ok[Math.floor(pick * ok.length)];
  return { ...g, ...ERRANDS[g.what] };
}
/** A point beside car `c`: `x` to its left (the driver's side), `z` ahead of its middle. */
const along = (c, x, z) => ({ x: c.x + Math.cos(c.a) * x + Math.sin(c.a) * z, z: c.z - Math.sin(c.a) * x + Math.cos(c.a) * z });
/** The way round the front of the car, from its driver's door to the pavement (or back). */
function roundFront(t, to, back, via, gate) {
  const H = HANDLING[kindOf(t)] ?? HANDLING.saloon,
    x = H.width / 2 + .6,
    z = H.length / 2 + .6,
    near = along(t, x, z),
    far = along(t, -x, z),
    mid = via ? (gate ? [via, gate] : [via]) : [];
  return back ? [...mid.reverse(), far, near, to] : [near, far, ...mid, to];
}
/** Something on wheels that would reach a person at the kerb before they were over. */
const coming = (s, m) =>
  [...s.traffic, ...s.cars].some((c) => {
    const dx = m.x - c.x,
      dz = m.z - c.z,
      f = dx * Math.sin(c.a) + dz * Math.cos(c.a),
      l = Math.abs(dx * Math.cos(c.a) - dz * Math.sin(c.a));
    return !(c.lv > 1.5) && c.v > 1 && f > -4 && f < c.v * 3.5 + 4 && l < 14;
  });
/** The driver on their errand. Returns true while it lasts; false once they are back in, or once their car is gone and they are on their own. */
function onErrand(game, m, dt, list) {
  const s = game.state,
    t = s.traffic.find((c) => c.id === m.car),
    E = m.errand;
  if (!t) {
    m.errand = null;
    m.car = null;
    m.phase = 'away';
    m.t = 0;
    return false;
  } // the car went (a crash cleared it): they walk off
  const door = spotAt(t, 1),
    walk = () => {
      const q = E.way[0],
        dx = q.x - m.x,
        dz = q.z - m.z,
        d = Math.hypot(dx, dz),
        st = Math.min(d, WALK * dt),
        was = { x: m.x, z: m.z };
      if (d < .05) {
        if ((q.kerb || E.way[1]?.kerb) && (E.held = (E.held ?? 0) + dt) < 14 && coming(s, m)) {
          m.a = Math.PI / 2;
          return false;
        }
        E.held = 0;
        E.way.shift();
        return !E.way.length;
      }
      m.x += (dx / d) * st;
      m.z += (dz / d) * st;
      collide(m, .35, groundAt(m.x, m.z) + .25);
      m.a = Math.atan2(dx, dz);
      m.vx = (m.x - was.x) / dt;
      m.vz = (m.z - was.z) / dt;
      if (Math.hypot(m.x - was.x, m.z - was.z) < st * .2 && m.t > 1.5) {
        m.x = q.x;
        m.z = q.z;
      }
      return false;
    }; // caught on a corner: a step past it
  m.vx = m.vz = 0;
  if (m.phase === 'alight') {
    Object.assign(m, { x: door.x, z: door.z, a: t.a + 1.35 });
    if (m.t >= TIME.out) {
      m.phase = 'go';
      m.t = 0;
      E.way = E.by ? [...E.by.map((q) => ({ ...q })), E.shop] : roundFront(t, E.shop, false, E.via, E.gate);
    }
  } else if (m.phase === 'go') {
    if (walk()) {
      m.phase = 'shop';
      m.t = 0;
    }
  } else if (m.phase === 'shop') {
    m.a = E.face;
    if (m.t >= E.wait) {
      m.phase = 'back';
      m.t = 0;
      E.way = E.by ? [...E.by.map((q) => ({ ...q })).reverse(), door] : roundFront(t, door, true, E.via, E.gate);
      E.has = E.carry;
      E.drop = null;
    }
  } // facing the shop front, then back with what they went for
  else if (m.phase === 'back') {
    E.way[E.way.length - 1] = door;
    if (walk()) {
      m.phase = 'board';
      m.t = 0;
    }
  } else if (m.phase === 'board') {
    Object.assign(m, { x: door.x, z: door.z, a: t.a + 1.35 });
    if (m.t >= TIME.in) {
      list.splice(list.indexOf(m), 1);
      t.park.out = null;
      t.park.left = Math.min(t.park.left, 1.2);
    }
  }
  return true;
}
/** Whether the driver of traffic car `t` is out of it, on an errand: at the door getting out or in (`door`), or away from it (`away`). */
export function driverOut(game, t) {
  const id = t.park?.out,
    m = id && game.state.motorists?.find((q) => q.id === id);
  return !m ? null : m.phase === 'alight' || m.phase === 'board' ? 'door' : 'away';
}
/** You took a car whose driver was off on an errand: they see it go, and take it in their own way. */
export function robbed(game, t, car, fact) {
  const s = game.state,
    m = s.motorists?.find((q) => q.id === t.park?.out);
  if (!m) return;
  const p = s.player;
  Object.assign(m, { errand: null, car: null, phase: m.mood, t: 0, fact, saw: { coat: p.coat, hat: p.hat ?? null } });
  game.emit('motorist', { id: m.id, voice: m.voice, mood: m.mood, x: m.x, z: m.z });
}

/** A frame of every motorist: hauled out, on the ground, then their own way of taking it. */
export function updateMotorists(game, dt) {
  const s = game.state,
    you = s.player,
    list = s.motorists;
  if (!list?.length) return;
  for (const m of [...list]) {
    m.t += dt;
    if (m.errand && onErrand(game, m, dt, list)) continue;
    if (m.phase === 'wait') {
      const b = you.board;
      if (!b || b.car !== m.car || b.t >= b.walk + .35) {
        m.phase = 'pulled';
        m.t = 0;
        game.emit('hauled', { id: m.id, voice: m.voice });
      }
      continue;
    }
    if (m.phase === 'pulled') {
      if (m.t >= PULL) {
        m.phase = 'down';
        m.t = 0;
        m.down = 1.2;
        m.fell = { x: Math.sin(m.a) * 1.4, z: Math.cos(m.a) * 1.4, how: 'push' };
      }
      continue;
    }
    if (m.phase === 'down') {
      m.down -= dt;
      if (m.down <= 0) {
        m.down = 0;
        m.fell = null;
        m.phase = m.mood;
        m.t = 0;
        game.emit('motorist', { id: m.id, voice: m.voice, mood: m.mood, x: m.x, z: m.z });
      }
      continue;
    }
    let to = null,
      speed = WALK;
    if (m.phase === 'shout') {
      if (m.t < 3.2) {
        m.a = Math.atan2(you.x - m.x, you.z - m.z);
        m.vx = m.vz = 0;
        continue;
      }
      m.phase = 'away';
      m.t = 0;
    }
    if (m.phase === 'flee') {
      const d = Math.hypot(m.x - you.x, m.z - you.z) || 1;
      to = { x: m.x + ((m.x - you.x) / d) * 10, z: m.z + ((m.z - you.z) / d) * 10 };
      speed = RUN;
      if (m.t > 5) {
        m.phase = 'away';
        m.t = 0;
      }
    }
    if (m.phase === 'report') {
      const w = WARDENS.map((id) => s.npcs[id])
        .filter((n) => n && !n.inside && !n.riding)
        .sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0];
      const id = w && WARDENS.find((x) => s.npcs[x] === w);
      if (!w || m.t > 45) {
        m.phase = 'away';
        m.t = 0;
      } else if (Math.hypot(w.x - m.x, w.z - m.z) < 2.6) {
        tell(game, m, id);
        m.phase = 'away';
        m.t = 0;
        continue;
      } else to = w;
    }
    if (m.phase === 'away') {
      if (m.t > 25 || (m.t > 8 && Math.hypot(m.x - you.x, m.z - you.z) > 60)) {
        list.splice(list.indexOf(m), 1);
        continue;
      }
      to = m.off ??= { x: m.x + Math.sin(m.a) * 80, z: m.z + Math.cos(m.a) * 80 };
    }
    if (to) {
      const dx = to.x - m.x,
        dz = to.z - m.z,
        d = Math.hypot(dx, dz) || 1,
        st = Math.min(d, speed * dt),
        was = { x: m.x, z: m.z };
      m.x += (dx / d) * st;
      m.z += (dz / d) * st;
      collide(m, .35, groundAt(m.x, m.z) + .25);
      m.a = Math.atan2(dx, dz);
      m.vx = (m.x - was.x) / dt;
      m.vz = (m.z - was.z) / dt;
      if (Math.hypot(m.x - was.x, m.z - was.z) < st * .2) m.off = { x: m.x + Math.cos(m.a) * 40, z: m.z - Math.sin(m.a) * 40 }; // a wall in the way: turn along it
    }
  }
}

/** The motorist tells a warden what happened, and what the thief looked like: as good as seeing it, one step removed. */
function tell(game, m, warden) {
  const s = game.state,
    mind = s.minds[warden],
    f = s.facts[m.fact];
  if (!mind || !f) return;
  const old = mind.beliefs[m.fact],
    k = KINDS.theft;
  mind.beliefs[m.fact] = {
    kind: 'theft',
    sev: k.sev,
    good: k.good,
    conf: Math.max(old?.conf ?? 0, .85),
    t: s.t,
    src: 'driver',
    hops: 1,
    who: old?.who ?? null,
    coat: m.saw.coat,
    hat: m.saw.hat,
    paint: null,
    settled: old?.settled,
  };
  game.emit('motoristReport', { id: m.id, voice: m.voice, to: warden, fact: m.fact });
}
