// Everybody has a front door with their name on it. Between half past ten and half past six they are behind it, and you can
// knock: whoever thinks well enough of you comes out on the step to talk, the others send you away through the door. Getting
// people out of bed is remembered, and hammering on a door that has told you to go brings the wardens to it.
import { BY_ID, CAST } from './cast.js';
import { BUILDINGS, DOORS, HOURS, PLACES, groundAt, isOpen, route, sees } from './city.js';
import { temperOf } from './crowd.js';
import { HALLS, along, intoHall, outOfHall } from './halls.js';
import { WARDENS } from './law.js';
import { opinion } from './mind.js';
import { dist } from './rng.js';
import { floorAt } from './solids.js';
import { remember } from './will.js';

/** Those who do not sleep where the map of their day says: a house by its number, or a room in another building. */
const ELSEWHERE = { hesper: 211, sable: 142, ivo: 'customs' };
/** What their address is called. */
const OVER = {
  cafe: 'over Odile’s Café',
  garage: 'behind the garage',
  chapel: 'at the chapel house',
  clinic: 'over the clinic',
  manor: 'at Vane House',
  bar: 'over The Drowned Bell',
  customs: 'at the Harbour Office',
  works: 'at the Cable Works',
  press: 'over the Bell’s office',
  home: 'on the floor above yours',
  tailor: 'over the SHOP',
};
const PORCH = .55; // how far a porch is above the path
function address(p) {
  const at = ELSEWHERE[p.id] ?? p.home;
  if (typeof at === 'number') {
    const b = BUILDINGS.find((q) => q.num === at),
      out = b.front === 'n' ? -1 : 1,
      x = (b.x0 + b.x1) / 2,
      z = out > 0 ? b.z1 : b.z0;
    return {
      key: `n${at}`,
      x,
      z: z + out * .95,
      h: PORCH,
      a: out > 0 ? 0 : Math.PI,
      open: true,
      wall: { x, z, out },
      gate: { x, z: z + out * 3.4 },
      foot: { x, z: z + out * 2.25 },
      way: { x, z: (out > 0 ? b.yard.z1 : b.yard.z0) + out * .9 },
      says: `at number ${at}`,
    };
  }
  const d = DOORS[at],
    b = BUILDINGS.find((q) => (q.place ?? q.venue) === at),
    out = PLACES[at].door === 'n' ? -1 : 1;
  const face = b ? (out > 0 ? b.z1 : b.z0) : d.z - out * 3.2;
  return {
    key: at,
    x: d.x,
    z: face + out * 1.5,
    h: 0,
    a: out > 0 ? 0 : Math.PI,
    open: true,
    hall: HALLS[at],
    wall: { x: d.x, z: face, out },
    gate: { x: d.x, z: d.z },
    says: OVER[at],
  };
}
/** Where each of them lives, by who they are. The wardens sleep at their post. */
export const BED = Object.fromEntries(CAST.filter((p) => !p.warden).map((p) => [p.id, address(p)]));
/** The doors, each with the names on its plate. */
export const PLATES = Object.values(
  CAST.reduce((o, p) => {
    const b = BED[p.id];
    if (b) ((o[b.key] ??= { ...b, names: [], ids: [] }).ids.push(p.id), o[b.key].names.push(plate(p.name)));
    return o;
  }, {}),
);
function plate(name) {
  const w = name.replace('Dr. ', '').split(' ');
  return (w.length > 1 ? `${w[0][0]}. ${w[1]}` : w[0]).toUpperCase();
}

export const NIGHT_FROM = 22.5,
  NIGHT_TO = 6.5,
  REACH = 2.6;
export const abed = (hour) => hour >= NIGHT_FROM || hour < NIGHT_TO;
const small = (hour) => hour >= 23.75 || hour < NIGHT_TO; // the small hours: they were asleep
const tonight = (game) => Math.floor((game.state.t / 20 + 12) / 24);
/** Behind their own door: indoors for the night, and not still in a room that is open. */
export const homeInBed = (game, id) => {
  const n = game.state.npcs[id];
  return !!BED[id] && abed(game.hour() % 24) && n.inside && !n.indoor && !n.riding && !n.up;
};

/** What they are up to once the day is over: still downstairs while the room is open, then to bed. */
export const bedOf = (id, want, hour) =>
  want.bed && BED[id] && !(HOURS[want.place] && isOpen(want.place, hour % 24)) ? BED[id] : null;
/** The way home, and in the morning the way out again: through the garden gate and by the steps, not over the fence. */
export function homeward(n, bed) {
  if (bed.hall) return [...away(n, bed.gate), ...intoHall(bed.hall)];
  return bed.way
    ? [
        ...away(n, bed.way),
        { ...bed.gate, garden: true },
        { ...bed.foot, garden: true },
        { x: bed.x, z: bed.z, garden: true },
        { x: bed.x, z: bed.wall.z - bed.wall.out * .4, garden: true },
      ]
    : away(n, bed);
}
/** From where they are: out of the hall they are in first, if they are in one. */
const away = (n, to) => {
  const out = outOfHall(n);
  return [...out, ...route(out.at(-1) ?? n, to)];
};
export function outward(id, n, to) {
  const b = BED[id];
  return b?.way && dist(n, b) < 3.2
    ? [{ ...b.foot, garden: true }, { ...b.gate, garden: true }, { ...b.way, garden: true }, ...route(b.way, to)]
    : away(n, to);
}
/** How high they stand on their own steps. */
export const onSteps = (id, n) => {
  const b = BED[id];
  if (!b?.h || Math.abs(n.x - b.x) > .9 || dist(n, b) > 2.6) return 0;
  if ((n.z - b.wall.z) * b.wall.out < .6) return b.h;
  const y = floorAt(n.x, n.z, 1);
  return y > 0 ? Math.max(0, y - groundAt(n.x, n.z)) : 0;
};

export const MOVE_ON = 'People are asleep. Move along.';
export const DOORSTEP = {
  late: { kind: 'You are up late. Is something wrong?', plain: 'Yes? It is late.', cold: 'What do you want at this hour?' },
  asleep: {
    kind: 'It is the middle of the night! Come here, what is it?',
    plain: 'I was asleep. This had better matter.',
    cold: 'You woke me. Be quick.',
  },
  away: {
    kind: 'Not tonight. Come back in the morning.',
    plain: 'Go home. It will keep until morning.',
    cold: 'I know that voice. Go away.',
  },
  enough: { kind: 'Please, let me sleep.', plain: 'Stop that knocking!', cold: 'That is enough. I am sending for the wardens.' },
  night: { kind: 'Good night, then. Mind how you go.', plain: 'Good night.', cold: 'Do not make a habit of it.' },
};
/** How well they must think of you to come down, by temperament; more in the small hours, and more every time you try again. */
const NEEDS = { kind: -14, plain: -3, cold: 8 },
  ANSWERS = 2.6,
  STANDS = 40;

export function doorstepActions(game) {
  const s = game.state,
    p = s.player;
  if (p.car || p.room || p.home || p.swim || p.hidden || !abed(game.hour() % 24)) return [];
  if (Object.values(s.npcs).some((n) => n.rap)) return [];
  return Object.keys(BED)
    .filter(
      (id) =>
        homeInBed(game, id) &&
        dist(p, BED[id]) < REACH &&
        !Object.keys(BED).some((o) => s.npcs[o].up && BED[o].key === BED[id].key),
    )
    .map((id) => ({ id: `knock:${id}`, label: `Knock for ${BY_ID[id].name}` }));
}
export function knockFor(game, id) {
  const s = game.state,
    n = s.npcs[id],
    b = BED[id];
  if (!b || !homeInBed(game, id)) return;
  n.rap = s.t;
  s.player.rapped = s.t;
  s.player.a = Math.atan2(b.wall.x - s.player.x, b.wall.z - s.player.z);
  n.x = b.x;
  n.z = b.z;
  game.emit('doorknock', { id });
}
/** The night at the doors: who comes down, who does not, and when they go in again. */
export function doorstepStep(game) {
  const s = game.state,
    p = s.player;
  for (const id of WARDENS) {
    const w = s.npcs[id];
    if (!w.sent?.noise || w.chase > 0) continue;
    const by = dist(w, p);
    if (by < 5 && !p.car && !p.home && !p.room && sees(w, p)) {
      w.sent = null;
      w.goal = null;
      w.chat = 2.6;
      w.a = Math.atan2(p.x - w.x, p.z - w.z);
      s.minds[id].favour -= 4;
      game.emit('moveon', { id });
    } else if (s.t > w.sent.until || dist(w, w.sent) < 1) {
      w.sent = null;
      w.goal = null;
    }
  }
  for (const id of Object.keys(BED)) {
    const n = s.npcs[id];
    if (!n.rap || s.t - n.rap < ANSWERS) continue;
    n.rap = null;
    if (!homeInBed(game, id) || dist(p, BED[id]) > 9) continue;
    const kind = temperOf(id),
      late = small(game.hour() % 24),
      k = tonight(game),
      w = n.woken?.k === k ? n.woken : (n.woken = { k, n: 0 });
    w.n++;
    const willing = opinion(s, id) >= NEEDS[kind] + (late ? 5 : 0) + (w.n - 1) * 9;
    if (late || w.n > 1) {
      s.minds[id].favour -= kind === 'kind' ? .5 : 1.5;
      if (w.n === 1 || w.n === 3) remember(s, id, 'woken');
    }
    if (willing) {
      const b = BED[id];
      n.up = { until: s.t + STANDS, talked: false, k: 0 };
      Object.assign(n, { inside: false, ...stand(b, 0), h: b.h, vy: 0, path: null, moving: false });
      game.emit('answered', { id, say: DOORSTEP[late ? 'asleep' : 'late'][kind] });
    } else {
      const last = w.n >= (kind === 'cold' ? 2 : 4);
      game.emit('sentaway', { id, say: DOORSTEP[w.n > 1 ? 'enough' : 'away'][kind] });
      if (last) fetch(game, id);
    }
  }
}
/** The way out to their step: from round the corner in a hall, else from just behind the door. `k` runs from 0 there to 1 on the step. */
const steps = (b) => (b.hall ? [b.hall.nook, b.hall.hall, b] : [{ x: b.x, z: b.wall.z - b.wall.out * .4 }, b]),
  stand = (b, k) => {
    const { x, z, a } = along(steps(b), k);
    return { x, z, a };
  },
  stride = (b, dt) => (dt * 1.6) / along(steps(b), 0).all;
/** The nearest warden who is up and about comes to see who is making the noise. */
function fetch(game, id) {
  const s = game.state,
    b = BED[id],
    w = WARDENS.filter((q) => !s.npcs[q].inside && !(s.npcs[q].chase > 0)).sort(
      (a, c) => dist(s.npcs[a], b) - dist(s.npcs[c], b),
    )[0];
  if (!w) return;
  Object.assign(s.npcs[w], { goal: null, path: null, sent: { x: b.gate.x, z: b.gate.z, until: s.t + 60, noise: id } });
  game.emit('noise', { id, warden: w });
}
/** One step of somebody standing at their own door at night. False when they have gone in, and the day has them again. */
export function onStep(game, id, n, dt) {
  const s = game.state,
    p = s.player,
    b = BED[id];
  if (n.up.talked && !n.up.bye) {
    n.up.bye = true;
    n.up.until = s.t + 1.6;
    if (dist(n, p) < 6) game.emit('goodnight', { id, say: DOORSTEP.night[temperOf(id)] });
  }
  if (s.t < n.up.until && abed(game.hour() % 24) && !(n.alarm > 0) && dist(b, p) < 8) {
    if (n.up.k < 1) {
      n.up.k = Math.min(1, n.up.k + stride(b, dt));
      Object.assign(n, stand(b, n.up.k));
      n.moving = true;
      return true;
    }
    n.a = Math.atan2(p.x - n.x, p.z - n.z);
    return true;
  }
  if (n.up.k > 0 && !(n.alarm > 0)) {
    n.up.until = 0;
    n.up.k = Math.max(0, n.up.k - stride(b, dt));
    const q = stand(b, n.up.k);
    Object.assign(n, q, { a: q.a + Math.PI });
    n.moving = true;
    return true;
  } /* back in, and the door after them */
  n.up = null;
  n.h = 0;
  delete n.vy;
  n.inside = true;
  game.emit('doorshut', { id, x: b.x, z: b.z });
  return true;
}
