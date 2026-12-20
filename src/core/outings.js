// Things to do that have nothing to do with the hearing: time trials against the clock, and postcards hidden about the town
// and the hills. They use no dice of the story's, so a game in which you never touch them plays exactly as it would without.
import { VENUES, BUILDINGS, NX, NZ, ROAD, SHORE, PITCH } from './city.js';
import { RIDGE, LOOKOUT } from './land.js';
import { centre } from './roads.js';
import { dist } from './rng.js';

const J = (i, j) => {
    const c = centre(i, j);
    return { x: c.x, z: c.z };
  },
  ridge = (from, to, step) => {
    const out = [];
    for (let s = from; s < to; s += step) {
      const p = RIDGE.find((q) => q.s >= s);
      out.push({ x: p.x, z: p.z });
    }
    return out;
  };
/** Each trial: where it starts and which way you face, the points to pass in order, and the seconds for gold (a simple
 *  robot driver in a sedan does them in 41, 55 and 30 on empty streets, and 46, 62 and 37 among traffic); silver and bronze follow from it. */
export const TRIALS = [
  {
    id: 'ridge',
    gold: 42,
    name: 'Ridge Road run',
    text: 'Over the hills from the top of Middle Street to Seaview Avenue, bridge and all.',
    start: { x: RIDGE[0].x, z: RIDGE[0].z - 8, a: Math.PI },
    gates: [...ridge(70, RIDGE.at(-1).s - 30, 75), { x: RIDGE.at(-1).x, z: RIDGE.at(-1).z }],
  },
  {
    id: 'loop',
    gold: 56,
    name: 'East side loop',
    text: 'Round the new districts: the Heights, the Strip, the Beach and the Yards.',
    start: { x: J(8, 1).x - 22, z: J(8, 1).z, a: Math.PI / 2 },
    gates: [J(9, 1), J(11, 1), J(13, 1), J(13, 3), J(13, 5), J(11, 5), J(9, 5), J(7, 5), J(7, 3), J(7, 1)],
  },
  {
    id: 'quay',
    gold: 33,
    name: 'Waterfront dash',
    text: 'The length of the Quay, from the west wall to the far end of the beach.',
    start: { x: J(0, 6).x + 14, z: J(0, 6).z, a: Math.PI / 2 },
    gates: [J(2, 6), J(4, 6), J(6, 6), J(8, 6), J(10, 6), J(12, 6), J(13, 6)],
  },
];
for (const t of TRIALS) {
  let l = 0,
    at = t.start;
  for (const g of t.gates) {
    l += dist(at, g);
    at = g;
  }
  t.length = Math.round(l);
  t.silver = Math.round(t.gold * 1.25);
  t.bronze = Math.round(t.gold * 1.6);
}
export const MEDALS = ['gold', 'silver', 'bronze'],
  PRIZE = { gold: 60, silver: 30, bronze: 15 },
  GATE = 10;
export const medalOf = (t, sec) => MEDALS.find((m) => sec <= t[m]) ?? null;

/** Twelve postcards, each where somebody would have to go and look: [x, z, its picture, what is written on it]. */
export const CARDS = [
  [
    LOOKOUT.x + 3,
    LOOKOUT.z + 1,
    'Saltmarrow from the hills',
    'You can see every street from here. Nobody down there ever looks up.',
  ],
  [22, -111, 'Hollis Farm', 'Two nights of fresh eggs and no gossip. I may never come back down.'],
  [565, -95, 'Marsh Farm', 'The barn leans a little more every year. So do I.'],
  [257, -209, 'The hunter\u2019s cabin', 'No lamp, no letterbox, no neighbours. Perfect.'],
  [-54, -153, 'The far cabin', 'If you have found this, you are further from the hearing than anyone has ever walked.'],
  [81, SHORE - 2, 'The burned pier', 'She was a fine ferry. Somebody knows what happened to her.'],
  [300, SHORE - 2, 'The ferry pier', 'One ticket, one way. I stood here an hour and went home again.'],
  [468, 72, 'Linden Park', 'The children say the pond has no bottom. It is up to your knees.'],
  [385.5, 161, 'Union Square', 'Meet me at the fountain. If I am late, listen to what the pigeons say.'],
  [424, 160, 'The car park', 'Level one, between the pillars. Everybody parks here, and nobody remembers where.'],
  [336, 248, 'The container quay', 'Boxes from everywhere. Half of them are empty. Nobody says which half.'],
  [560, SHORE - 12, 'The end of the beach', 'The sand goes on, the town does not. Wish you were here.'],
];
const NEAR = 1.9,
  CARD_PAY = 5,
  ALL_PAY = 100;

/** What these offer where you stand, for game.actions(). */
export function outingActions(game) {
  const s = game.state,
    p = s.player,
    out = [];
  if (s.trial) {
    out.push({ id: 'trial:stop', label: 'Give up the time trial' });
    return out;
  }
  if (p.car) {
    const c = game.car(p.car),
      t = TRIALS.find((q) => dist(q.start, c) < 7);
    if (t && Math.abs(c.v) < 2.5) {
      const b = s.best?.[t.id];
      out.push({
        id: `trial:${t.id}`,
        label: `Time trial: ${t.name} (${b ? `your best ${b.toFixed(1)} s` : `gold ${t.gold} s`})`,
      });
    }
    return out;
  }
  if (!p.room) {
    const n = CARDS.findIndex((q, i) => !s.cards?.includes(i) && Math.hypot(q[0] - p.x, q[1] - p.z) < NEAR);
    if (n >= 0) out.push({ id: `card:${n}`, label: 'Pick up a postcard' });
  }
  return out;
}
export function outingAct(game, verb, arg) {
  const s = game.state;
  if (verb === 'card') {
    const n = +arg;
    (s.cards ??= []).push(n);
    s.money += CARD_PAY;
    const all = s.cards.length === CARDS.length;
    if (all) s.money += ALL_PAY;
    game.emit('card', { n, title: CARDS[n][2], text: CARDS[n][3], found: s.cards.length, of: CARDS.length, all });
  } else if (verb === 'trial' && arg === 'stop') stop(game, 'You gave up the run.');
  else if (verb === 'trial') {
    const t = TRIALS.find((q) => q.id === arg),
      c = game.car(s.player.car);
    s.trial = { id: arg, gate: 0, t: 0, car: c.id, off: 0 };
    game.emit('trial', { what: 'go', id: arg, name: t.name, gates: t.gates.length });
  }
}
function stop(game, why) {
  const id = game.state.trial.id;
  game.state.trial = null;
  game.emit('trial', { what: 'stop', id, why });
}
export const trialTarget = (s) => (s.trial ? TRIALS.find((t) => t.id === s.trial.id).gates[s.trial.gate] : null);
/** One step of the clock of a run: the gates in order, whatever you are driving, and a limit. */
export function updateOutings(game, dt) {
  const s = game.state,
    r = s.trial;
  if (!r) return;
  const t = TRIALS.find((q) => q.id === r.id),
    p = s.player;
  r.t += dt;
  if (p.car) r.off = 0;
  else if ((r.off += dt) > 12) return stop(game, 'You left the car. The run is over.');
  if (r.t > t.bronze * 1.5) return stop(game, 'Too slow this time.');
  if (!p.car || dist(p, t.gates[r.gate]) > GATE) return;
  r.gate++;
  if (r.gate < t.gates.length) {
    game.emit('trial', { what: 'gate', id: r.id, gate: r.gate, of: t.gates.length });
    return;
  }
  const was = s.best?.[r.id],
    medal = medalOf(t, r.t),
    before = was ? medalOf(t, was) : null,
    pay = Math.max(0, (PRIZE[medal] ?? 0) - (PRIZE[before] ?? 0));
  (s.best ??= {})[r.id] = Math.min(was ?? Infinity, +r.t.toFixed(2));
  s.money += pay;
  s.trial = null;
  game.emit('trial', { what: 'done', id: r.id, name: t.name, time: +r.t.toFixed(2), medal, pay, best: !was || r.t < was });
}

// Work in the east, from the people behind its counters (counter.js HANDS). Its own dice, as Bram's mended cars have.
const front = (b) => {
  const mx = (b.x0 + b.x1) / 2,
    mz = (b.z0 + b.z1) / 2;
  return { n: { x: mx, z: b.z0 - 1.6 }, s: { x: mx, z: b.z1 + 1.6 }, e: { x: b.x1 + 1.6, z: mz }, w: { x: b.x0 - 1.6, z: mz } }[
    b.front
  ];
};
export const venueDoor = (id) => {
  const b = BUILDINGS.find((q) => q.venue === id),
    d = b.hollow.door;
  return { x: d.x, z: d.z + (b.hollow.side === 's' ? 1.4 : -1.4) };
};
const ADDRESS = BUILDINGS.filter(
  (b) => ['townhouse', 'condo', 'apartment', 'office'].includes(b.kind) && b.front && !b.venue && b.x0 > 7 * PITCH,
);
const AVENUES = ['Heights Row', 'Linden Court', 'The Avenue', 'The Strip', 'Factory Road', 'Beach Road'],
  what = { townhouse: 'the house', condo: 'the glass flats', apartment: 'the flats', office: 'the offices' };
const addressOf = (b) => `${what[b.kind]} on ${AVENUES[Math.max(0, Math.min(5, Math.floor((b.z0 - ROAD) / PITCH)))]}`;
const MEALS = ['two hot dinners', 'a burger and a pot of coffee', 'pie for six', 'soup that must not spill'];
const STAND = [
  ['the bank', 336, 134.4],
  ['the petrol station', 512, 178.4],
  ['the beach', 490, 230.6],
  ['Union Square', 380, 142.6],
  ['the factory gate', 380, 222.4],
];
/** One piece of side work. `n` counts them, so each is different; the same game and count always give the same one. */
export function sideWork(s) {
  const n = (s.side = (s.side ?? 0) + 1),
    k = (s.seed * 13 + n * 41) % 9973,
    id = `e${n}`,
    kind = ['meal', 'supply', 'cab'][(n + s.seed) % 3];
  if (kind === 'meal') {
    const b = ADDRESS[k % ADDRESS.length],
      from = venueDoor('diner'),
      to = front(b),
      far = dist(from, to);
    return {
      id,
      kind,
      side: true,
      hand: 'dot',
      start: from,
      spot: to,
      what: MEALS[k % 4],
      pay: Math.round(24 + far / 6),
      tip: 15,
      limit: Math.round(45 + far / 3.2),
      title: 'Hot dinner to go',
      text: `Dot has ${MEALS[k % 4]} for ${addressOf(b)}. The hotter it gets there, the better the tip.`,
    };
  }
  if (kind === 'supply') {
    const stops = [venueDoor('grocer'), venueDoor('catch'), venueDoor('diner')];
    return {
      id,
      kind,
      side: true,
      hand: 'gus',
      start: { x: 336, z: 230.4 },
      stops: k % 2 ? stops : [stops[1], stops[0], stops[2]],
      what: 'crates off the boat',
      pay: 75,
      limit: 190,
      title: 'Crates off the boat',
      text: 'Gus has crates waiting at the container quay, for three kitchens on the east side. Take something with room in it.',
    };
  }
  const [name, x, z] = STAND[k % STAND.length],
    from = venueDoor('grand');
  return {
    id,
    kind,
    side: true,
    hand: 'vera',
    start: from,
    spot: { x, z },
    guest: k,
    what: 'a guest',
    pay: Math.round(34 + dist(from, { x, z }) / 5),
    tip: 12,
    limit: Math.round(50 + dist(from, { x, z }) / 3),
    title: 'A car for a guest',
    text: `A guest of the Grand Hotel wants to go to ${name}. Bring a car to the front door. They tip for a smooth ride.`,
  };
}
if (NX < 13 || NZ < 6 || !VENUES.diner) throw new Error('outings.js has the wrong town');
