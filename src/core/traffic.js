// The town's other drivers. They keep to the right-hand lane, follow the car in front at a safe gap, stop at red lights and
// stop signs (taking turns at an all-way stop), signal before they turn, wait for people on the crossings, pull in to the kerb
// now and then, go round a car that is standing in the road, and make way for an ambulance or a patrol car on a call.
// Everything here is decided by traffic's own dice (roads.js), never the story's: the town's people and secrets play out the same.
import { PITCH, NX, NZ } from './city.js';
import { HANDLING, kindOf } from './fleet.js';
import { DIR, LEFT, RIGHT, LANE, KERB_LANE, STOP_LINE, CROSS, arms, centre, rule, light, dice } from './roads.js';

export const COUNT = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 30,
]; /* more since the town grew east */ // by number, so the fleet gives a cab (12), a patrol car (15) and an ambulance (17)
const SIREN = new Set(['cruiser', 'ambulance']);

/** Some of the traffic is on two wheels: a few motorcycles, a moped and a bicycle (ride.js; drawn by bikes.js). */
export const RIDDEN = {
  3: 'roadbike',
  6: 'scooter',
  9: 'sport',
  10: 'bicycle',
  11: 'chopper',
  20: 'bicycle',
  24: 'scooter',
  27: 'mountain',
};
/** A car of traffic, waiting at junction (i, j) to set off along a road that exists. */
export function newTraffic(n, paint) {
  const i = n % NX,
    j = (n * 2) % NZ;
  let d = n % 4;
  while (!arms(i, j)[d]) d = (d + 1) % 4;
  return { id: `t${n}`, i, j, d, u: 0, x: 0, z: 0, a: 0, v: 0, lat: LANE, paint, ...(RIDDEN[n] ? { kind: RIDDEN[n] } : {}) };
}

/** The speed limit on the road a car is on, in metres a second: slower along the quay and Main Street. */
export function limit(c) {
  if (c.d % 2 === 0 && c.j === NZ) return 6.5;
  if (c.d % 2 === 0 && c.j === 3 && c.i < 7) return 7.5;
  if (c.i >= 9 && c.j >= 2 && c.j <= 4) return 10;
  return 8.5; /* the Strip is the fast road out of town */
}

const size = (o) => HANDLING[kindOf(o)] ?? HANDLING.saloon;

export function moveTraffic(game, dt) {
  const s = game.state,
    you = s.player;
  const people = Object.values(s.npcs).filter((n) => !n.inside && !n.riding);
  if (!you.car && !you.hidden) people.push(you);
  for (const w of s.walkers ?? []) if (!w.inside) people.push(w);
  const bodies = [...s.traffic, ...s.cars];
  for (const c of s.traffic) {
    if (c.wreck) continue; /* thrown by a crash: the game's own physics has it (game.wrecks) */
    c.lat ??= LANE;
    c.n ??= 0;
    const [dx, dz] = DIR[c.d],
      rx = -dz,
      rz = dx,
      ni = c.i + dx,
      nj = c.j + dz,
      me = size(c),
      node = centre(ni, nj),
      toNode = PITCH - c.u;
    if (c.next == null) c.next = turnAt(c, ni, nj, s.seed);
    if (c.call > 0 && (c.call > dt || c.u < 14 || c.v < .3))
      c.call -=
        dt; /* ...or once it is standing: a siren left on at a junction would hold everyone giving way to it */ /* the siren goes off just after a junction, never in the last few metres before one */
    const urgent = c.call > 0,
      ahead = (o) => {
        const x = o.x - c.x,
          z = o.z - c.z;
        return { f: x * dx + z * dz, l: x * rx + z * rz };
      };
    let vt = urgent ? 11.5 : Math.min(limit(c), me.top * .55),
      held = false,
      why = null,
      lane = urgent ? .3 : LANE;
    if (c.next !== c.d) vt = Math.min(vt, 4 + Math.max(0, toNode - 3 - me.length / 2) * .5); // slow for the corner

    // The junction ahead: lights, a stop sign, and people on its crossings.
    const line = toNode - STOP_LINE - me.length / 2,
      here = rule(ni, nj, c.d),
      stopAt = (d) => Math.sqrt(Math.max(0, 2 * 4.5 * (d - .3)));
    if (line > -.3) {
      if (here === 'light') {
        const shown = light(ni, nj, c.d, s.t);
        if (shown === 'green') c.amber = null;
        else if (shown === 'amber' && line > (c.v * c.v) / 9)
          c.amber = `${ni},${nj}`; /* a driver who has decided to stop for an amber light keeps to it, though they creep a little past the point of no return */
        if (shown === 'red' || (shown === 'amber' && c.amber === `${ni},${nj}`)) {
          if (urgent) vt = Math.min(vt, 3.5 + Math.max(0, line) * .4);
          else if (stopAt(line) < vt + .5) {
            vt = Math.min(vt, stopAt(line));
            held = true;
            why = 'light';
          }
        }
      } else if (here === 'stop' && !c.cleared) {
        if (urgent) vt = Math.min(vt, 4 + Math.max(0, line) * .4);
        else {
          if (stopAt(line) < vt + .5) {
            vt = Math.min(vt, stopAt(line));
            held = true;
            why = 'stop';
          }
          if (line < 1.4 && c.v < .4) {
            c.halt = (c.halt ?? 0) + dt;
            c.arrive ??= s.t;
          }
          if (c.halt > .8 && myTurn(c, s, ni, nj, node)) c.cleared = true;
        }
      }
      // Into the junction only when it is clear: a car already crossing it on another road (or turning across us) goes first.
      const inBox = (o) => Math.abs(o.x - node.x) < STOP_LINE && Math.abs(o.z - node.z) < STOP_LINE,
        along = (o) => o.d === (c.d + 2) % 4 && o.next === o.d && c.next === c.d;
      const coming = (o) =>
        o.i + DIR[o.d][0] === ni &&
        o.j + DIR[o.d][1] === nj &&
        Math.abs(o.v) > .3 &&
        PITCH - o.u < toNode + (+o.id.slice(1) < +c.id.slice(1) ? .5 : -.5) &&
        PITCH - o.u - STOP_LINE - size(o).length / 2 <
          3 +
            Math.abs(o.v) *
              .5; /* a fast car (a siren) is seen coming from further back */ /* past its own stop line, or about to be, and nearer the middle than we are: it was there first */
      if (
        line < 4 + (c.v * c.v) / 9 &&
        s.traffic.some((o) => o !== c && o.d !== c.d && (inBox(o) || coming(o)) && !along(o))
      ) /* looked for from as far back as it takes to stop */ {
        vt = Math.min(vt, stopAt(line));
        held = true;
        why ??= 'junction';
      }
      const crossing = (cx, cz, ux, uz) =>
        people.some((p) => {
          const x = p.x - cx,
            z = p.z - cz,
            along = x * ux + z * uz,
            across = Math.abs(x * uz - z * ux);
          return along > CROSS[0] - .6 && along < CROSS[1] + .6 && across < 4.2;
        });
      const [ox, oz] = DIR[c.next]; // the crossing it drives over first, and the one on the way out
      if (line < 14 && (crossing(node.x, node.z, -dx, -dz) || crossing(node.x, node.z, ox, oz))) {
        vt = Math.min(vt, stopAt(line));
        held = true;
        why ??= 'people';
      }
    }

    // Whatever is in the lane ahead: follow it at a safe distance, or stop for a person.
    let lead = null,
      gap = 1e9,
      nudge = 0;
    for (const o of bodies) {
      if (o === c) continue;
      const { f, l } = ahead(o);
      if (f <= -me.length || f > 32) continue;
      const w = size(o),
        room = (me.width + w.width) / 2 + .05;
      if (Math.abs(l) >= room) continue;
      if (Math.abs(o.v) < .2 && !s.traffic.includes(o) && l > room - .6 && f < 18) {
        nudge = Math.max(nudge, room - l + .05);
        continue;
      } // a wide car at the kerb: edge towards the middle to get by
      if (f <= 0) continue;
      if (
        s.traffic.includes(o) &&
        o.d !== c.d &&
        Math.abs(o.v) < .3 &&
        (c.wait > 1 || c.force > 0 || c.go > 0) &&
        (+c.id.slice(1) < +o.id.slice(1) || c.force > 0)
      ) {
        c.go = 2.5;
        continue;
      } // two cars face to face in a junction: one of them goes first, and keeps going
      if (c.force > 0 && s.traffic.includes(o) && f - (me.length + w.length) / 2 > 1) continue; // a long wait: edge past a car that will not budge
      const g = f - (me.length + w.length) / 2;
      if (g < gap) {
        gap = g;
        lead = o;
      }
    }
    if (lead) {
      vt = Math.min(vt, Math.max(0, (gap - 2.2) * (urgent ? 1.4 : 1)));
      if (gap < .4) c.v = Math.min(c.v, 0);
    }
    for (const p of people) {
      const { f, l } = ahead(p);
      if (f > .5 && f < 10 && Math.abs(l) < me.width / 2 + .7) {
        vt = Math.min(vt, Math.max(0, (f - me.length / 2 - 1.6) * .9));
        held = true;
        why ??= 'people';
      }
    }

    if (nudge && !urgent) lane = Math.min(lane, LANE - nudge);
    // Make way for a siren behind or coming the other way.
    if (
      !urgent &&
      s.traffic.some(
        (e) =>
          e.call > 0 &&
          e !== c &&
          Math.abs(e.x - c.x) + Math.abs(e.z - c.z) < 34 &&
          (e.d === c.d ? ahead(e).f < 0 : e.d === (c.d + 2) % 4 && ahead(e).f > 0),
      )
    ) {
      lane = KERB_LANE;
      vt = Math.min(vt, 1.5);
      why ??= 'siren';
    }

    // Pulling in to the kerb for a while, and out again.
    if (c.park) {
      const k = c.park;
      if (k.left == null) {
        lane = c.u > k.at - 12 ? KERB_LANE : lane;
        if (c.u > k.at - 12) {
          vt = Math.min(vt, stopAt(k.at - c.u + .3));
          c.sig = -1;
        }
        if (c.u > k.at - .6 && c.v < .3) k.left = k.stay;
      } else {
        lane = KERB_LANE;
        vt = 0;
        k.left -= dt;
        c.sig = c.broke ? 2 : -1;
        if (k.left < 0) {
          c.broke = false;
          const clear = !bodies.some(
            (o) => o !== c && o.v > .5 && ahead(o).f < 0 && ahead(o).f > -18 && Math.abs(ahead(o).l) < 2.5,
          );
          c.sig = 1;
          if (clear) c.park = null;
        }
      }
    }

    // Round a car standing in the road (not one waiting its turn), when nothing is coming the other way.
    const standing = lead && Math.abs(lead.v) < .2 && gap < 7 && !lead.queued && toNode - me.length / 2 > 18;
    const oncoming = s.traffic.some(
      (o) => o !== c && o.d === (c.d + 2) % 4 && ahead(o).f > 0 && ahead(o).f < 32 && Math.abs(ahead(o).l + LANE * 2) < 2.4,
    );
    if (standing && c.wait > 1.5 && !oncoming && !c.round)
      c.round = 1.5 + (gap + me.length + size(lead).length + 3) / 4; /* long enough at 4 m/s to be clear of it */
    if (c.round > 0) {
      c.round -= dt;
      lane = -LANE;
      if (lead && Math.abs(lead.v) < .2) vt = Math.max(vt, 4);
    }

    if (c.shaken > 0) {
      c.shaken -= dt;
      vt = 0;
    } // just been struck: the driver sits a moment
    const stuck = c.v < .3 && !(why === 'light') && !c.park && !(c.shaken > 0);
    c.wait = stuck ? (c.wait ?? 0) + dt : 0;
    if (c.wait > 10) {
      c.force = 3;
      c.wait = 0;
      if (why === 'stop') c.cleared = true;
    }
    if (c.force > 0) c.force -= dt;
    if (c.go > 0) c.go -= dt;
    c.queued = held || (lead && lead.queued && gap < 9) || false;
    c.why = why;

    const acc = Math.min(3.2, me.power * .45),
      dv = vt - c.v;
    c.v = Math.max(0, c.v + (dv > 0 ? Math.min(dv, acc * dt) : Math.max(dv, -8 * dt)));
    if (!c.park) c.sig = c.next === LEFT(c.d) && toNode < 26 ? 1 : c.next === RIGHT(c.d) && toNode < 26 ? -1 : 0;
    if (c.honk > 0) c.honk -= dt;
    else if (lead && lead.id === you.car && gap < 6 && c.v < 1) {
      c.honk = 4 + dice(c.n, +c.id.slice(1), 9) * 3;
      game.emit('honk', { id: c.id, x: c.x, z: c.z });
    }

    c.u += c.v * dt;
    if (c.u >= PITCH) {
      // over the junction and on to the next road
      c.u -= PITCH;
      c.i = ni;
      c.j = nj;
      c.d = c.next;
      c.next = null;
      c.n++;
      c.halt = 0;
      c.arrive = null;
      c.cleared = false;
      if (!c.park && !urgent && dice(c.n, +c.id.slice(1), s.seed * .01 + 3) < .09) {
        const at = 16 + dice(c.n, +c.id.slice(1), 5) * 12;
        if (kerbFree(s, c, at)) c.park = { at, stay: 12 + dice(c.n, +c.id.slice(1), 6) * 25 };
      }
      if (
        c.park &&
        !c.park.left &&
        !SIREN.has(kindOf(c)) &&
        !s.traffic.some((o) => o.broke) &&
        dice(c.n, +c.id.slice(1), 11) < .22
      ) {
        c.park.stay = 45;
        c.broke = true;
      } /* now and then it is a breakdown: smoke, hazard lights, a long wait */
      if (SIREN.has(kindOf(c)) && !(c.call > 0) && dice(c.n, +c.id.slice(1), 7) < .14)
        c.call = 30 + dice(c.n, +c.id.slice(1), 8) * 25;
    }
    const drift = lane - c.lat,
      beside =
        Math.abs(drift) > .03 &&
        bodies.some((o) => {
          if (o === c || !s.traffic.includes(o)) return false;
          const { f, l } = ahead(o),
            w = size(o);
          return (
            Math.sign(l) === Math.sign(drift) &&
            Math.abs(f) < (me.length + w.length) / 2 &&
            Math.abs(l) < (me.width + w.width) / 2 + .15
          );
        }); /* somebody right alongside on that side: hold your line till they are past */
    if (!beside) c.lat += drift * Math.min(1, dt * 1.4);
    const [ex, ez] = DIR[c.d],
      x = c.i * PITCH + 6 + ex * c.u - ez * c.lat,
      z = c.j * PITCH + 6 + ez * c.u + ex * c.lat;
    if (!c.x && !c.z) {
      c.x = x;
      c.z = z;
    }
    const k = Math.min(1, dt * (c.round > 0 ? 3 : 7));
    c.x += (x - c.x) * k;
    c.z += (z - c.z) * k;
    c.a = turnTo(c.a, Math.atan2(ex, ez), dt * 5);
  }
}

/** Which way to go at the next junction: mostly straight on, sometimes left or right, never off the map. */
function turnAt(c, i, j, seed) {
  const a = arms(i, j),
    ways = [c.d, RIGHT(c.d), LEFT(c.d)].filter((d) => a[d]);
  if (!ways.length) return (c.d + 2) % 4;
  const r = dice(c.n + 1, +c.id.slice(1), seed * .37);
  if (ways[0] === c.d && (r < .5 || ways.length === 1)) return c.d;
  const turns = ways.filter((d) => d !== c.d);
  return turns[Math.floor(r * 997) % turns.length] ?? ways[0];
}

/** At a stop sign: the junction is clear, nobody who stopped earlier is still waiting, and no car with the right of way is close. */
function myTurn(c, s, i, j, node) {
  const inBox = (o) => Math.abs(o.x - node.x) < 4.6 && Math.abs(o.z - node.z) < 4.6;
  for (const o of [...s.traffic, ...s.cars]) {
    if (o === c) continue;
    if (inBox(o) && Math.abs(o.v) > .2) return false;
    if (s.traffic.includes(o)) {
      if (o.i + DIR[o.d][0] !== i || o.j + DIR[o.d][1] !== j) continue;
      if (o.halt > 0 && !o.cleared && o.arrive < c.arrive - 1e-6) return false; // stopped before me
      if (o.cleared && o.d !== c.d && !(o.d === (c.d + 2) % 4 && o.next === o.d && c.next === c.d)) return false; // its turn now: let it get across first
      const free = rule(i, j, o.d) !== 'stop',
        near = PITCH - o.u < 24 && o.v > 1;
      if (free && near && o.d % 2 !== c.d % 2) return false; // the through road has the right of way
    } else if (o.id === s.player.car && Math.abs(o.v) > 1.5 && Math.hypot(o.x - node.x, o.z - node.z) < 20) return false;
  }
  return true;
}

/** Room at the kerb `at` metres along this car's road: no car parked there already. */
function kerbFree(s, c, at) {
  const [dx, dz] = DIR[c.d],
    x = c.i * PITCH + 6 + dx * at - dz * 3.5,
    z = c.j * PITCH + 6 + dz * at + dx * 3.5;
  return ![...s.cars, ...s.traffic].some((o) => o !== c && Math.hypot(o.x - x, o.z - z) < 7.5);
}

const turnTo = (a, b, k) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + Math.max(-k, Math.min(k, d));
};
