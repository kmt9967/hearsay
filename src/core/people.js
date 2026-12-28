// Daily life: where people want to be, how they walk there, and who they stop to talk to.
import { BY_ID, CAST } from './cast.js';
import { DOORS, collide, route } from './city.js';
import { headway, steer } from './solids.js';
import { carBodies, carsInTheWay } from './clearance.js';
import { dist } from './rng.js';
import { gossip } from './mind.js';
import { wantsToReport, WARDENS } from './law.js';
import { errandPlace, tryErrand } from './will.js';
import { STEP_AT, comesToNight, lanternNight, seat } from './night.js';
import { ME, THEM, reeling } from './crowd.js';
import { leaving } from './indoors.js';
import { bedOf, homeward, onStep, onSteps, outward } from './doorsteps.js';
import { HALLS, SHORT, intoHall, queues, staysIn, tucked } from './halls.js';

const OUTDOOR = new Set(['market', 'lantern', 'wreck', 'ferry', 'cafe', 'bar']);
const WALK = 2.7;
export const ERRANDS = ['chapel', 'wreck', 'lantern', 'works', 'ferry']; // where suspects slip off to in the evening

/** The place this person means to be at, and whether they go inside when they get there. */
export function plan(id, hour, day) {
  const p = BY_ID[id];
  if (p.warden) {
    const on = id === 'w1' || id === 'w2' ? hour >= 6 && hour < 22 : hour >= 12 || hour < 4;
    return on ? { place: p.beat[Math.floor(hour / 2 + day) % p.beat.length], inside: false } : { place: 'warden', inside: true };
  }
  if (hour >= 22.5 || hour < 6.5) return { place: p.home, inside: true, bed: true };
  if (lanternNight(hour, day) && comesToNight(id)) return { place: 'lantern', crowd: true, inside: false };
  if (hour < 8) return { place: 'cafe', inside: false };
  if (hour < 12) return { place: p.work, inside: !OUTDOOR.has(p.work) && (hour * 2 + id.length) % 5 < 2 };
  if (hour < 14) return { place: (id.length + day) % 2 ? 'market' : p.haunt, inside: false };
  if (hour < 17.5) return { place: p.work, inside: !OUTDOOR.has(p.work) && (hour * 2 + id.length) % 5 < 2 };
  if (p.suspect && hour >= 19 && hour < 21) return { place: ERRANDS[(id.length * 3 + day) % ERRANDS.length], inside: false };
  return { place: p.haunt, inside: false };
}

export function newPeople(rng) {
  const out = {};
  for (const p of CAST) {
    const at = plan(p.id, 8, 1),
      d = DOORS[at.place];
    out[p.id] = {
      x: d.x + rng.range(-5, 5),
      z: d.z + rng.range(-0.4, 0.4),
      a: rng.range(0, 6),
      goal: null,
      path: null,
      inside: at.inside,
      moving: false,
      chat: 0,
      rest: rng.range(0, 4),
      alarm: 0,
      chase: 0,
      down: 0,
    };
    if (at.inside && HALLS[at.place])
      Object.assign(out[p.id], { x: HALLS[at.place].nook.x, z: HALLS[at.place].nook.z }); /* in, not in front of the door */
  }
  return out;
}

/** Someone coming the other way: walk round the right-hand side of where they will be, as people do. */
const keepRight = (o, n) => {
  const fx = Math.sin(o.a),
    fz = Math.cos(o.a),
    head = (n.x - o.x) * fx + (n.z - o.z) * fz > 0;
  return { x: o.x + fx * .4 - (head ? fz : 0) * .45, z: o.z + fz * .4 + (head ? fx : 0) * .45, r: THEM + .1 };
};
/** Where each of them stands before a door, so that they do not all want the same spot. */
const aside = (id) => (((id.charCodeAt(0) * 7 + id.charCodeAt(1) * 3) % 11) - 5) * 1.15;
/** You, on foot, in the way of somebody going through a doorway. */
const blocked = (you, n, q) =>
  !you.car &&
  !you.hidden &&
  !you.room &&
  !you.home &&
  dist(you, n) < SHORT &&
  (you.x - n.x) * (q.x - n.x) + (you.z - n.z) * (q.z - n.z) > 0;
const turnTo = (a, b, k) => {
  const d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return a + Math.max(-k, Math.min(k, d));
};

export function updatePeople(game, dt) {
  const s = game.state,
    hour = game.hour(),
    day = game.day();
  let bodies = null; /* the cars, built once when someone first needs them */
  for (const p of CAST) {
    const n = s.npcs[p.id];
    n.moving = false;
    if (n.riding || n.chase > 0) continue;
    if (n.down > 0) {
      n.down -= dt;
      if (n.down <= 0) n.chat = Math.max(n.chat ?? 0, 1.4);
      continue;
    } // up off the street takes a moment: no walking off half-crouched
    if (reeling(n, dt)) continue; // staggering from a bump: no walking until it settles
    if (n.alarm > 0) n.alarm -= dt;
    n.rest -= dt;
    if (n.chat > 0) {
      n.chat -= dt;
      continue;
    }
    if (game.talkingTo === p.id) continue;
    if (n.up && onStep(game, p.id, n, dt)) continue; // at their own door in the night, with you on the step (doorsteps.js)

    let want = plan(p.id, hour, day);
    const report = wantsToReport(s, p.id),
      errand = report ? null : errandPlace(game, p.id);
    if (n.indoor?.cue && s.pool?.on && n.inside && !report && !n.sent && !want.crowd)
      continue; /* half-way through a frame of pool: they see it out, whatever else they meant to do */
    if (errand) {
      if (tryErrand(game, p.id)) continue;
      want = errand;
    }
    if (n.sent) want = { place: '#sent', inside: false };
    else if (report) {
      const out = WARDENS.filter((w) => !s.npcs[w].inside).sort((a, b) => dist(n, s.npcs[a]) - dist(n, s.npcs[b]))[0];
      if (out && dist(n, s.npcs[out]) < 4) {
        const b = s.minds[p.id].beliefs[report],
          old = s.minds[out].beliefs[report];
        b.reported = true;
        s.minds[out].beliefs[report] = {
          ...b,
          conf: Math.max(old?.conf ?? 0, b.conf * 0.95),
          src: p.id,
          hops: b.hops + 1,
          settled: old?.settled,
        };
        n.chat = s.npcs[out].chat = 3;
        n.goal = null;
        game.emit('report', { id: p.id, to: out, fact: report });
        continue;
      }
      want = { place: out && !n.inside ? `@${out}` : 'warden', inside: false };
    }
    const bed = bedOf(p.id, want, hour),
      goal = want.crowd ? '#night' : bed ? '#bed' : want.place,
      hall = bed
        ? bed.hall
        : want.crowd || n.sent
          ? null
          : HALLS[want.place] /* a building with no room to see into: they go in by its hall */,
      off = n.goal !== goal || (want.place[0] === '@' && n.rest < 0);
    if (n.inside && n.indoor && !off && !want.inside)
      n.came =
        n.goal; /* the day only wants them on the step outside: not while you are in here, or they were out at the door and straight back in */
    if (n.inside && n.indoor && off && leaving(game, n, dt)) continue; /* you are in there with them: they walk to the door */
    if (off && staysIn(s, n, dt)) continue; /* somebody is just coming in by that door */
    if (off) {
      if (n.inside) n.inside = false;
      n.came = undefined; /* brought in to serve you (game.rooms): only until they go elsewhere */
      const who = want.place[0] === '@' && want.place.slice(1),
        to = n.sent ?? (who ? (who === 'player' ? s.player : s.npcs[who]) : want.crowd ? seat(p.id) : (bed ?? DOORS[want.place]));
      const spread = want.place[0] === '@' || want.crowd || n.sent || bed || (hall && want.inside) ? 0 : aside(p.id);
      n.path =
        bed && !n.sent
          ? homeward(n, bed)
          : [...outward(p.id, n, { x: to.x + spread, z: to.z }), ...(hall && want.inside ? intoHall(hall) : [])];
      n.goal = goal;
      n.rest = errand?.place === '@player' ? 0.6 : 3;
    }
    if (n.path?.length) {
      const q = n.path[0],
        d = dist(n, q);
      if (q.garden && queues(s, n, dt)) {
        n.a = turnTo(n.a, Math.atan2(q.x - n.x, q.z - n.z), dt * 8);
        n.stall = 0;
        continue;
      }
      if (q.garden && blocked(s.player, n, q) && (n.barred = Math.min(6, (n.barred ?? 0) + dt)) < 6) {
        n.a = turnTo(n.a, Math.atan2(q.x - n.x, q.z - n.z), dt * 8);
        continue;
      }
      if (!q.garden || !blocked(s.player, n, q))
        n.barred = 0; /* you are standing in the doorway: they wait, and after a while push past */
      const step = WALK * (errand?.place === '@player' || want.crowd ? 1.6 : report || errand || n.sent ? 1.4 : 1) * dt;
      n.moving = true;
      const gone = n.lx === undefined ? step : Math.hypot(n.x - n.lx, n.z - n.lz);
      n.stall = gone < step * .3 ? (n.stall ?? 0) + dt : 0;
      n.lx = n.x;
      n.lz = n.z; // hemmed in by people: give way, or call it arrived
      if (n.stall > 1.2 && n.path.length === 1 && d < 2.2) {
        n.path = null;
        n.inside = want.inside;
        n.stall = 0;
        n.lx = undefined;
        continue;
      }
      if (n.stall > 1.2) {
        const k = n.stall > 2.4 ? -1 : 1,
          l = d || 1;
        n.x += ((q.z - n.z) / l) * .5 * k * dt * 2;
        n.z -= ((q.x - n.x) / l) * .5 * k * dt * 2;
        if (n.stall > 4) {
          n.goal = null;
          n.stall = 0;
        }
      }
      if (d <= Math.max(step, .35)) {
        n.x = q.x;
        n.z = q.z;
        n.path.shift();
        if (!n.path.length) {
          n.path = null;
          n.inside = hall ? tucked(n) : want.inside;
        }
        n.a = Math.atan2(q.x - n.x, q.z - n.z) || n.a;
      } else {
        const others = [];
        for (const c of CAST) {
          const o = s.npcs[c.id];
          if (o !== n && !o.inside && !o.riding && Math.abs(o.x - n.x) < 4 && Math.abs(o.z - n.z) < 4)
            others.push(o.moving ? keepRight(o, n) : { x: o.x, z: o.z, r: THEM + .05 });
        }
        if (!s.player.car && !s.player.hidden && Math.abs(s.player.x - n.x) < 4 && Math.abs(s.player.z - n.z) < 4)
          others.push({ x: s.player.x, z: s.player.z, r: ME + .05 });
        others.push(
          ...carsInTheWay((bodies ??= carBodies(s)), n, 4),
        ); /* parked and passing cars are walked round, like a bench */
        const free = d > 1.4 && !q.garden,
          w = free ? steer(n, (q.x - n.x) / d, (q.z - n.z) / d, THEM, others) : { x: (q.x - n.x) / d, z: (q.z - n.z) / d },
          aside = free && headway(n, q, d, dt);
        if (aside) {
          const l = Math.hypot(aside.x, aside.z);
          w.x = aside.x / l;
          w.z = aside.z / l;
        } // round lamps, benches and people; straight in at the end
        n.x += w.x * step;
        n.z += w.z * step;
        n.a = turnTo(n.a, Math.atan2(w.x, w.z), dt * 8);
        if (free) collide(n, THEM);
      }
      {
        const h = onSteps(p.id, n);
        if (h > 0) {
          n.h = h;
          n.vy = 0;
        } else if (n.h > 0) {
          n.h = 0;
          delete n.vy;
        }
      } /* up their own front steps */
    } else {
      const into = want.inside || n.came === n.goal;
      if (hall && into !== n.inside && into !== tucked(n) && (into || tucked(n))) {
        if (!into && staysIn(s, n, dt)) continue;
        n.path = into ? intoHall(hall) : outward(p.id, n, { x: DOORS[want.place].x + aside(p.id), z: DOORS[want.place].z });
        n.inside = false;
        continue;
      }
      n.inside = into;
      if (want.crowd) n.a = Math.atan2(STEP_AT.x - n.x, STEP_AT.z - n.z);
    }
  }
  // People who meet, talk. One pass every half second is plenty.
  s.gossipClock -= dt;
  if (s.gossipClock > 0) return;
  s.gossipClock = 0.5;
  const out = CAST.map((p) => p.id).filter((id) => {
    const n = s.npcs[id];
    return !n.inside && !n.riding && n.chat <= 0 && n.chase <= 0 && n.down <= 0 && !(n.goal === '#night' && n.path);
  }); // nobody stops to talk on the way to the gardens
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++) {
      const a = s.npcs[out[i]],
        b = s.npcs[out[j]];
      if (a.chat > 0 || b.chat > 0 || dist(a, b) > 3.4) continue;
      const key = `${out[i]}:${out[j]}`;
      if (s.t - (s.met2[key] ?? -99) < 25) continue;
      if (
        !game.rng.chance(
          (0.2 + 0.3 * (BY_ID[out[i]].talk + BY_ID[out[j]].talk)) * (a.goal === '#night' && b.goal === '#night' ? 0.35 : 1),
        )
      ) {
        s.met2[key] = s.t - 18;
        continue;
      }
      s.met2[key] = s.t;
      a.chat = b.chat = 2.6;
      a.a = Math.atan2(b.x - a.x, b.z - a.z);
      b.a = a.a + Math.PI;
      if (game.rng.chance(BY_ID[out[i]].talk + 0.15)) gossip(game, out[i], out[j]);
      if (game.rng.chance(BY_ID[out[j]].talk + 0.15)) gossip(game, out[j], out[i]);
    }
}
