// People in the street with no part in the story: they live somewhere, work somewhere, go for lunch, sit on a bench, stop
// for a word with each other, wait for a gap before they cross, hurry in the rain and duck indoors, step out of the way of a
// car coming too fast, and stop and stare (or run) when something happens near them. They never push the story's people
// about, and they decide everything with their own dice (roads.js), so the town's secrets play out exactly as without them.
// What they see does matter: a passer-by who saw you do something may tell the next person they meet who has a mind of its own.
import { dice } from './roads.js';
import {
  BUILDINGS,
  DOORS as OLD_DOORS,
  NODES,
  collide,
  groundAt,
  isOpen,
  route,
  sees,
  ROOM_IDS as ENTER,
  VENUES,
  OLD_NX,
  PITCH,
  walled,
} from './city.js';
import { venueDoor } from './outings.js';
import { headway, SOLIDS, steer } from './solids.js';
import { carBodies, carsInTheWay, sweptGap } from './clearance.js';
import { witness } from './mind.js';

export const MODELS = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9', 'x10'],
  WOMEN = new Set(['x6', 'x7', 'x8', 'x9', 'x10']);
/** The first twenty live in the old town. The rest, since the town grew, live and work in the east; the last four of them run. */
export const COUNT = 36,
  OLD = 20,
  RUNNERS = 4,
  R = .34;
const WORK = ['market', 'cafe', 'tailor', 'press', 'garage', 'clinic', 'works', 'council', 'customs', 'bar', 'chapel', 'market'];
const OUT = ['market', 'lantern', 'cafe', 'bar', 'tailor', 'ferry', 'chapel'];
const SPOTS = {
  bank: { x: 336, z: 134.4 },
  square: { x: 380, z: 142.6 },
  beach: { x: 512, z: 230.6 },
  park: { x: 468, z: 90.4 },
  tyres: { x: 556, z: 178.4 },
  yards: { x: 336, z: 222.4 },
};
const DOORS = { ...OLD_DOORS, ...Object.fromEntries(Object.keys(VENUES).map((id) => [id, venueDoor(id)])), ...SPOTS };
const EAST_WORK = ['diner', 'grocer', 'grand', 'outfit', 'catch', 'bank', 'tyres', 'yards', 'bank', 'yards'],
  EAST_OUT = ['diner', 'grocer', 'outfit', 'catch', 'grand', 'square', 'beach', 'park'],
  OPEN_AIR = new Set(['market', 'lantern', 'ferry', 'square', 'beach', 'park']);
const BENCHES = SOLIDS.filter((o) => o.kind === 'bench');
const nearestNode = (x, z) =>
  NODES.reduce((b, n) => (Math.hypot(n.x - x, n.z - z) < Math.hypot(b.x - x, b.z - z) ? n : b), NODES[0]);
const HOMES = BUILDINGS.filter((b) => !b.place).map((b) => nearestNode((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)),
  EAST_HOMES = HOMES.filter((n) => n.x > OLD_NX * PITCH);
/** A runner's round: the pavement corners of the blocks about their home, nearest first. */
const roundOf = (h) => {
  const q = [
    [-34, -34],
    [34, -34],
    [34, 34],
    [-34, 34],
  ].map(([x, z]) => nearestNode(h.x + x, h.z + z));
  return q.filter((n, k) => q.indexOf(n) === k);
};

/** The passers-by of a new game, each at home or on their way, as the hour has it. */
export function newWalkers() {
  return Array.from({ length: COUNT }, (_, k) => {
    const east = k >= OLD,
      run = k >= COUNT - RUNNERS ? k - COUNT + RUNNERS : null,
      homes = east && run !== 3 ? EAST_HOMES : HOMES,
      jobs = east ? EAST_WORK : WORK,
      home = homes[Math.floor(dice(k, 1, 9) * homes.length)],
      model = MODELS[k % MODELS.length];
    return {
      id: `b${k}`,
      model,
      voice: WOMEN.has(model) ? (k % 3 ? 's2' : 's4') : k % 3 ? 's1' : 's3',
      pace: 1.05 + dice(k, 2, 9) * .55,
      home: { x: home.x, z: home.z },
      work: jobs[Math.floor(dice(k, 3, 9) * jobs.length)],
      ...(east ? { east, run, lap: 0 } : {}),
      x: home.x + (dice(k, 4, 9) - .5) * 6,
      z: home.z,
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

/** Where somebody means to be at this hour of this day: [place or point, go inside when there, sit down when there]. */
function plan(w, k, hour, day, rain, shut) {
  const r = dice(k, day, 7),
    lazy = dice(k, day, 3) < .2; // some days somebody stays home
  if (hour < 6.5 + r * 1.5 || hour >= 22 + r) return { to: w.home, key: 'home', inside: true };
  if (lazy && (hour < 10 || hour > 18)) return { to: w.home, key: 'home', inside: true };
  const place = (id) => ({ to: DOORS[id], key: id, inside: ENTER.includes(id) ? !shut(id) : !OPEN_AIR.has(id) }),
    list = w.east ? EAST_OUT : OUT;
  if (w.run != null && rain <= .45 && ((hour > 6.2 && hour < 10) || (hour > 16.5 && hour < 20.5))) {
    const round = (w.round ??= roundOf(w.home)),
      n = (w.lap ?? 0) % round.length;
    return { to: round[n], key: `run${w.lap ?? 0}`, run: true };
  }
  if (rain > .45 && dice(k, Math.floor(hour), 5) < .7) {
    const near = (w.east ? ['diner', 'grocer', 'grand', 'outfit', 'catch'] : ['cafe', 'bar', 'tailor', 'press', 'clinic'])
      .filter((id) => !shut(id))
      .sort((a, b) => Math.hypot(DOORS[a].x - w.x, DOORS[a].z - w.z) - Math.hypot(DOORS[b].x - w.x, DOORS[b].z - w.z))[0];
    if (near) return { ...place(near), inside: true };
  }
  if (hour < 12) return place(w.work);
  if (hour < 13.5) {
    if (r < .5) return bench(w, k, day, 'noon', 11);
    return place(nearest(w, list, k, day, 'noon'));
  }
  if (hour < 17.5) return place(w.work);
  if (hour < 20) {
    if (dice(k, day, 17) < .35) return bench(w, k, day, 'eve', 19);
    return { ...place(nearest(w, list, k, day, 'eve')), inside: false };
  }
  return dice(k, day, 23) < .35
    ? place(w.east ? (k % 2 ? 'diner' : 'catch') : 'bar')
    : { to: w.home, key: 'home', inside: true };
}

/** One of the places on a list near where somebody is when they decide: chosen once for that part of the day, then kept. */
function nearest(w, list, k, day, part) {
  const key = `${day}:${part}`;
  if (w.picked?.key === key && w.picked.place) return w.picked.place;
  const near = [...list]
      .sort((a, b) => Math.hypot(DOORS[a].x - w.x, DOORS[a].z - w.z) - Math.hypot(DOORS[b].x - w.x, DOORS[b].z - w.z))
      .slice(0, 2),
    place = near[Math.floor(dice(k, day, 41) * near.length)];
  w.picked = { key, place };
  return place;
}
/** A bench near where somebody is, chosen once for that part of the day: an hour of the game is a few minutes' walk. */
function bench(w, k, day, part, salt) {
  const key = `${day}:${part}:bench`;
  if (w.picked?.key !== key) {
    const near = [...BENCHES].sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z)).slice(0, 5);
    w.picked = { key, b: BENCHES.indexOf(near[Math.floor(dice(k, day, salt) * near.length)]) };
  }
  const b = BENCHES[w.picked.b];
  return { to: b, key: `bench${w.picked.b}`, sit: b };
}
/** The bench seat: half a metre in front of the bench, facing the way it faces. */
const seatOf = (b) => ({ x: b.x + Math.sin(b.a) * .42, z: b.z + Math.cos(b.a) * .42, a: b.a });

/** A car coming at a person, close: how far off and from which side, or null. */
function danger(cars, w) {
  for (const c of cars) {
    const v = c.v ?? 0;
    if (Math.abs(v) < 2.5) continue;
    const fx = Math.sin(c.a) * Math.sign(v),
      fz = Math.cos(c.a) * Math.sign(v),
      dx = w.x - c.x,
      dz = w.z - c.z,
      ahead = dx * fx + dz * fz,
      side = dx * fz - dz * fx;
    if (ahead > 0 && ahead < 3 + Math.abs(v) * .9 && Math.abs(side) < 2.2) return { c, side: side >= 0 ? 1 : -1, ahead };
  }
  return null;
}

/** One step of every passer-by. */
export function updateWalkers(game, dt) {
  const s = game.state;
  if (!s.walkers) return;
  let bodies = null;
  const hour = game.hour(),
    day = game.day(),
    rain = game.weather().rain ?? 0,
    you = s.player,
    shut = (id) => ENTER.includes(id) && !isOpen(id, hour);
  const cars = [...s.cars.filter((c) => c.v), ...s.traffic];
  const cast = Object.values(s.npcs).filter((n) => !n.inside && !n.riding);
  s.walkers.forEach((w, k) => {
    w.moving = false;
    if (w.hired) return; // waiting for, or riding in, your car (jobs.js)
    if (w.down > 0) {
      w.down -= dt;
      if (w.down <= 0) {
        w.fell = null;
        w.stare = 3;
      }
      return;
    }
    if (w.reel && w.reel.t < w.reel.len) {
      const r = w.reel,
        q = (Math.min(dt, r.len - r.t) / r.len) * 2 * (1 - r.t / r.len);
      r.t += dt;
      w.x += r.x * q;
      w.z += r.z * q;
      collide(w, R);
      return;
    }
    if (!w.inside) {
      // a car coming: out of its way, or under it
      const d = danger(cars, w);
      if (d) {
        const fx = Math.cos(d.c.a) * d.side,
          fz = -Math.sin(d.c.a) * d.side;
        w.x += fx * 4.5 * dt;
        w.z += fz * 4.5 * dt;
        collide(w, R);
        w.a = Math.atan2(d.c.x - w.x, d.c.z - w.z);
        w.moving = true;
        if (!w.dodged) {
          w.dodged = true;
          game.emit('dodge', { id: w.id, voice: w.voice, x: w.x, z: w.z, mine: d.c.id === you.car });
        }
      } else w.dodged = false;
      if (!d && !you.car && !you.hidden && !(w.sit && w.stay > 0)) {
        // somebody running at them: a step aside, as anyone would
        const sp = Math.hypot(you.vx ?? 0, you.vz ?? 0),
          dx = w.x - you.x,
          dz = w.z - you.z,
          ahead = sp > 3 ? (dx * you.vx + dz * you.vz) / sp : -1,
          side = sp > 3 ? (dx * you.vz - dz * you.vx) / sp : 9;
        if (ahead > .6 && ahead < 2.2 + sp * .45 && Math.abs(side) < 1.1) {
          const o = side >= 0 ? 1 : -1;
          w.x += (you.vz / sp) * o * 2.4 * dt;
          w.z -= (you.vx / sp) * o * 2.4 * dt;
          collide(w, R);
          w.moving = true;
        }
      }
      for (const c of [...s.cars, ...s.traffic]) {
        // struck: down, like anyone
        const v = Math.abs(c.v ?? 0);
        if (v < 2) continue;
        if (Math.abs(w.x - c.x) < 12 && Math.abs(w.z - c.z) < 12 && sweptGap(c, game.carFrom?.get(c.id), w) < R * .8) {
          struck(game, w, c, v);
          return;
        } /* along the whole way it came this step */
      }
    }
    if (w.flee > 0) {
      w.flee -= dt;
      const d = Math.hypot(w.x - w.from.x, w.z - w.from.z) || 1;
      w.x += ((w.x - w.from.x) / d) * 3.8 * dt;
      w.z += ((w.z - w.from.z) / d) * 3.8 * dt;
      w.a = Math.atan2(w.x - w.from.x, w.z - w.from.z);
      collide(w, R);
      w.moving = true;
      w.path = null;
      w.goal = null;
      return;
    }
    if (w.stare > 0) {
      w.stare -= dt;
      if (w.from) w.a = Math.atan2(w.from.x - w.x, w.from.z - w.z);
      return;
    }
    if (w.chat > 0) {
      w.chat -= dt;
      return;
    }
    pass(game, w, cast); // what they saw goes to the first person they know

    const want = plan(w, k, hour, day, rain, shut),
      going = w.path?.length || w.stay > 0,
      homeward = want.key === 'home' && w.goal !== 'home' && (hour >= 22 || hour < 7);
    if (w.stay > 0 && !w.path) w.stay -= dt;
    if (w.goal !== want.key && (!going || homeward || !w.goal || (rain > .45 && want.inside && !w.want?.inside))) {
      // an errand once begun is seen through: a walk across town takes an hour or two of the clock
      w.goal = want.key;
      w.sit = null;
      w.inside = false;
      const to = want.sit ? seatOf(want.sit) : want.to,
        spread = want.sit ? 0 : (dice(k, 5, 9) - .5) * 4;
      w.path = route(w, { x: to.x + spread, z: to.z });
      w.want = want;
      w.wait = 0;
    }
    if (w.path?.length) {
      const q = w.path[0],
        dx = q.x - w.x,
        dz = q.z - w.z,
        d = Math.hypot(dx, dz),
        speed = want.run && w.want?.run ? 2.7 + w.pace * .3 : w.pace * (rain > .45 ? 1.3 : 1);
      const road = groundAt(w.x, w.z) < .07 || groundAt(q.x, q.z) < .07 || (d > 9 && d < 16); // the next leg crosses a road
      if (
        road &&
        groundAt(w.x, w.z) > .07 &&
        cars.some((c) => Math.abs(c.v ?? 0) > 1.5 && Math.hypot(c.x - (w.x + q.x) / 2, c.z - (w.z + q.z) / 2) < 13)
      ) {
        w.wait += dt;
        w.a = Math.atan2(dx, dz);
        return;
      } // a gap in the traffic first
      w.wait = 0;
      if (d < Math.max(speed * dt, .3)) {
        w.x = q.x;
        w.z = q.z;
        w.path.shift();
        if (!w.path.length) arrive(w, want);
      } else {
        let mx = dx / d,
          mz = dz / d;
        for (const o of [...cast, you, ...s.walkers]) {
          // round the people ahead, keeping right
          if (o === w || o.inside || o.car) continue;
          const ox = o.x - w.x,
            oz = o.z - w.z,
            od = Math.hypot(ox, oz);
          if (od > 1.6 || od < 1e-3) continue;
          if ((ox * mx + oz * mz) / od > .3) {
            mx += -mz * .6 * (1.6 - od);
            mz += mx * .6 * (1.6 - od);
          }
        }
        {
          const l = Math.hypot(mx, mz) || 1,
            cars = d > 1.2 ? carsInTheWay((bodies ??= carBodies(s)), w, 3.5) : [];
          if ((w.stall ?? 0) > .3) w.skirt = 3;
          if (w.skirt > 0) w.skirt -= dt;
          if (cars.length || w.skirt > 0) {
            const t = steer(w, mx / l, mz / l, R, cars);
            mx = t.x;
            mz = t.z;
          }
          const aside = d > .6 && headway(w, q, d, dt);
          if (aside) {
            mx = aside.x;
            mz = aside.z;
          }
        } /* round a parked or passing car, as round a bench */
        const n = Math.hypot(mx, mz) || 1,
          bx = w.x,
          bz = w.z;
        w.x += (mx / n) * speed * dt;
        w.z += (mz / n) * speed * dt;
        w.a = Math.atan2(mx, mz);
        collide(w, R, groundAt(w.x, w.z) + .25);
        w.moving = true;
        w.stall = Math.hypot(w.x - bx, w.z - bz) < speed * dt * .3 ? (w.stall ?? 0) + dt : 0; // a stall, a post or a crowd where the way goes: near enough is there, else on to the next corner
        if (w.leg?.x !== q.x || w.leg?.z !== q.z) w.leg = { x: q.x, z: q.z, left: (d / speed) * 1.8 + 5 };
        else if ((w.leg.left -= dt) < 0) {
          w.leg = null;
          w.stall = 9;
        } /* circling something: a tree or a post just where the way turns */
        if (w.stall > 1.5) {
          w.stall = 0;
          if (w.path.length === 1 && d < 2.5) {
            w.path = null;
            arrive(w, want);
          } else if (w.path.length > 1 && !walled(w, w.path[1])) w.path.shift();
          else {
            w.goal = null;
            w.path = null;
          }
        }
      }
    } else if (!w.inside && !w.sit && dice(k, Math.floor(s.t / 7), 29) < .004) {
      // two who meet stop for a word
      const o = s.walkers.find((x) => x !== w && !x.inside && !x.moving && !x.sit && Math.hypot(x.x - w.x, x.z - w.z) < 3);
      if (o) {
        w.chat = o.chat = 6 + dice(k, 3, 31) * 6;
        w.a = Math.atan2(o.x - w.x, o.z - w.z);
        o.a = Math.atan2(w.x - o.x, w.z - o.z);
        w.with = o.id;
        o.with = w.id;
      }
    }
  });
  apart(game);
}

function arrive(w, want) {
  w.path = null;
  if (want.run) {
    w.lap = (w.lap ?? 0) + 1;
    w.stay = 0;
    return;
  } // the next corner of the round
  w.stay = 12 + ((w.pace * 97) % 1) * (want.sit ? 40 : 30);
  if (want.sit) {
    const p = seatOf(want.sit);
    Object.assign(w, { x: p.x, z: p.z, a: p.a, sit: p });
  } else if (want.inside) w.inside = true;
}

/** Knocked down by a car: on the ground a while, then up and staring. If it was your car, it is a misdeed like any other. */
export function struck(game, w, c, v) {
  const fx = w.x - c.x,
    fz = w.z - c.z,
    d = Math.hypot(fx, fz) || 1;
  w.down = 2.5 + Math.min(3, v * .2);
  w.fell = { x: (fx / d) * v * .6 + Math.sin(c.a) * v * .4, z: (fz / d) * v * .6 + Math.cos(c.a) * v * .4, how: 'car' };
  w.path = null;
  w.goal = null;
  w.sit = null;
  w.x += (fx / d) * .6;
  w.z += (fz / d) * .6;
  collide(w, R);
  w.from = { x: c.x, z: c.z };
  if (c.id === game.state.player.car) {
    witness(game, 'knock', { x: w.x, z: w.z });
    game.emit('walkerHit', { id: w.id, voice: w.voice, v });
  } else c.shaken = Math.max(c.shaken ?? 0, 4); // the driver stops
}

/** Keeps passers-by apart from each other and from everyone else; the story's people never give way to them. */
function apart(game) {
  const s = game.state,
    list = s.walkers.filter((w) => !w.inside),
    cast = Object.values(s.npcs).filter((n) => !n.inside && !n.riding);
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j],
        dx = b.x - a.x,
        dz = b.z - a.z,
        d = Math.hypot(dx, dz);
      if (d >= R * 2 || d < 1e-6) continue;
      const o = (R * 2 - d) / 2;
      a.x -= (dx / d) * o;
      a.z -= (dz / d) * o;
      b.x += (dx / d) * o;
      b.z += (dz / d) * o;
    }
    for (const n of cast) {
      const dx = a.x - n.x,
        dz = a.z - n.z,
        d = Math.hypot(dx, dz),
        min = R + .36;
      if (d >= min || d < 1e-6) continue;
      a.x += (dx / d) * (min - d);
      a.z += (dz / d) * (min - d);
    }
    collide(a, R);
  }
}

/** Something happened at `at`: who saw it stops and stares, and a bad enough thing sends them running. They remember it. */
export function startle(game, at, sev, fact) {
  const s = game.state;
  if (!s.walkers) return [];
  const view = game.weather().view ?? 1,
    reach = (game.isNight() ? 14 : 26) * view,
    seen = [];
  for (const w of s.walkers) {
    if (w.inside || w.down > 0) continue;
    const d = Math.hypot(w.x - at.x, w.z - at.z);
    if (d > reach || !sees(w, at)) continue;
    w.from = { x: at.x, z: at.z };
    w.sit = null;
    w.chat = 0;
    w.path = null;
    w.goal = null;
    if (sev >= 3 && d < 14) w.flee = 3 + dice(+w.id.slice(1), s.t | 0, 37) * 3;
    else w.stare = 2.5;
    if (fact) w.saw = { fact, t: s.t, conf: Math.max(.3, .8 - (d / reach) * .5) };
    seen.push(w.id);
  }
  if (seen.length) game.emit('startled', { at: { x: at.x, z: at.z }, sev, seen });
  return seen;
}

/** A passer-by who saw something tells the first person with a mind they come close to: once, and less sure than they were. */
function pass(game, w, cast) {
  const s = game.state;
  if (!w.saw || s.t - w.saw.t > 6 * 20) {
    w.saw = null;
    return;
  }
  const f = s.facts[w.saw.fact];
  if (!f) {
    w.saw = null;
    return;
  }
  for (const [id, n] of Object.entries(s.npcs)) {
    if (n.inside || n.riding || Math.hypot(n.x - w.x, n.z - w.z) > 2.2) continue;
    const mind = s.minds[id],
      old = mind?.beliefs[w.saw.fact];
    if (!mind || (old && old.conf >= w.saw.conf * .8)) continue;
    mind.beliefs[w.saw.fact] = {
      kind: f.kind,
      sev: old?.sev ?? (f.kind === 'knock' ? 3 : 2),
      good: false,
      conf: w.saw.conf * .8,
      t: s.t,
      src: 'passer',
      hops: 1,
      who: null,
      coat: f.coat,
      hat: f.hat ?? null,
      paint: f.paint ?? null,
      settled: old?.settled,
    };
    w.chat = 3;
    n.chat = Math.max(n.chat ?? 0, 3);
    w.a = Math.atan2(n.x - w.x, n.z - w.z);
    game.emit('passed', { from: w.id, to: id, fact: w.saw.fact });
    w.saw = null;
    return;
  }
}

/** Walking into a passer-by: they take it as anyone would, and they remember you if it keeps happening. */
export function bumpWalker(game, w, close, nx, nz) {
  const s = game.state,
    level = close < 1.6 ? 0 : close < 4.4 ? 1 : close < 6 ? 2 : 3;
  if (s.t - (w.bumpedAt ?? -99) < 1.2) return;
  w.bumpedAt = s.t;
  if (level) w.bumps = (w.bumps ?? 0) + 1;
  w.a = Math.atan2(-nx, -nz);
  w.sit = null;
  w.path = null;
  w.goal = null;
  if (level === 3) {
    w.down = 3;
    w.fell = { x: nx * close, z: nz * close, how: 'push' };
    s.player.move = { kind: 'stumble', t: 0, len: .55 };
    if (s.t - (s.knocked ?? -999) < 90 || w.bumps >= 3) witness(game, 'shove', s.player);
    s.knocked = s.t;
  } /* the first stranger you run down is an accident; a second inside a minute and a half, or one you keep at, is not */
  else w.reel = { t: 0, len: [.35, .6, 1.1][level], x: nx * [.25, .35, .9][level], z: nz * [.25, .35, .9][level] };
  w.chat = level ? .9 : 0;
  game.emit('walkerBumped', { id: w.id, voice: w.voice, level, again: level > 0 && w.bumps >= 3 });
}
