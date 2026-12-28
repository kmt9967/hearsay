// What kind of car each one is, and how each kind drives: power, top speed, brakes, steering, grip, weight and size.
// The drawing code takes the kind from here too, so a pickup looks like a pickup and drives like one.
// Speeds in metres a second, forces as the speed they add or take away each second.

const OWNED = { van: 'van', a: 'van', c: 'limousine', i: 'limousine' };
export const MIX = [
  'sedan',
  'saloon',
  'wagon',
  'pickup',
  'hatch',
  'van',
  'muscle',
  'scout',
  'sedan',
  'limousine',
  'boxtruck',
  'roadster',
  'cab',
  'wagon',
  'pickup',
  'cruiser',
  'sedan',
  'ambulance',
  'hatch',
  'scout',
  'saloon',
  'muscle',
];
/** Parked cars and traffic take their kind from their number; the story's own cars keep theirs. */
export const kindOf = (c) =>
  c.kind ??
  KINDS.get(c.id) ??
  (KINDS.set(c.id, OWNED[c.id] ?? (/^[tp]\d/.test(c.id) ? MIX[+c.id.slice(1) % MIX.length] : 'saloon')), KINDS.get(c.id));
const KINDS = new Map(); // by id, asked for thousands of times a second

//            power  top  brake steer grip  mass  length width
const T = {
  saloon: [7.5, 20, 9, 2.5, 6, 1450, 4.6, 1.8],
  limousine: [7, 21, 8.5, 2.1, 6, 2100, 5.3, 1.75],
  van: [6.2, 17, 7.5, 2.2, 6, 1500, 4.4, 1.95],
  sedan: [8, 21, 9, 2.5, 6, 1500, 4.9, 1.85],
  cruiser: [9.5, 25, 9.5, 2.5, 6.5, 1800, 5.3, 1.9],
  cab: [7.5, 20, 9, 2.4, 6, 1750, 5.05, 1.95],
  ambulance: [6.5, 20, 8, 2.0, 5.5, 2600, 5.2, 2.1],
  muscle: [11, 26, 9.5, 2.4, 4.5, 1600, 4.85, 1.95],
  roadster: [9, 23, 9, 2.7, 5, 1300, 4.25, 1.7],
  pickup: [7, 19, 8.5, 2.3, 5.5, 1800, 4.9, 1.9],
  scout: [6.5, 18, 8.5, 2.3, 5, 1750, 4.3, 1.9],
  wagon: [7, 19.5, 9, 2.4, 6, 1700, 5.2, 1.85],
  boxtruck: [4.8, 15.5, 6.5, 1.8, 5, 4000, 5.6, 2.3],
  bus: [6, 16, 6.5, 1.9, 5.5, 7200, 8, 2.35],
  hatch: [7.5, 19.5, 9, 2.8, 6.5, 1100, 3.95, 1.72],
  roadbike: [9, 32, 10, 2.6, 7, 230, 2.1, .8],
  sport: [11, 38, 11, 2.6, 7.5, 210, 2.14, .8],
  chopper: [7.5, 29, 9, 2.2, 6.5, 320, 2.4, .95],
  scooter: [4, 15, 8, 2.8, 6, 95, 1.8, .7],
  bicycle: [1.7, 9, 6, 3, 6, 18, 1.78, .62],
  mountain: [1.9, 9.5, 7, 3, 7, 15, 1.85, .72],
};
export const HANDLING = Object.fromEntries(
  Object.entries(T).map(([k, [power, top, brake, steer, grip, mass, length, width]]) => [
    k,
    { power, top, brake, steer, grip, mass, length, width },
  ]),
);
/** How a car drives; damage takes the edge off it. */
export function handling(c) {
  const h = HANDLING[kindOf(c)] ?? HANDLING.saloon,
    worn = Math.min(1, (c.damage ?? 0) / 100);
  const bent = c.bent ? 1 : 0,
    flat = c.flat ? 1 : 0; // a wheel knocked out of true, a flat tyre: slower, and it pulls to that side
  const pull = (c.bent === 'l' ? .22 : c.bent === 'r' ? -.22 : 0) + (c.flat === 'l' ? .12 : c.flat === 'r' ? -.12 : 0);
  const quick = c.tune?.engine ? 1 : 0,
    sure = c.tune?.tyres ? .07 : 0; // Bram's work on it: an engine tune, better tyres
  return {
    ...h,
    power: h.power * (1 + quick * .18) * (1 - worn * .45) * (1 - flat * .1),
    top: h.top * (1 + quick * .07) * (1 - worn * .35) * (1 - bent * .15) * (1 - flat * .15),
    dead: worn >= 1,
    pull,
    tyres: 1 + sure - flat * .1,
  };
}
/** The rounds walls feel along a car of this kind: [offset along it, radius]. */
const ROUNDS = {};
export function rounds(c) {
  const k = kindOf(c);
  if (ROUNDS[k]) return ROUNDS[k];
  const h = HANDLING[k] ?? HANDLING.saloon,
    r = h.width / 2,
    end = h.length / 2 - r;
  return (ROUNDS[k] = [
    [-end, r],
    [0, r],
    [end, r],
  ]);
}
/** Half the width and half the length of the body, for pushing people out of it. */
export const half = (c) => {
  const k = kindOf(c);
  let v = HALF.get(k);
  if (!v) {
    const h = HANDLING[k] ?? HANDLING.saloon;
    HALF.set(k, (v = Object.freeze({ w: h.width / 2 + .02, d: h.length / 2 })));
  }
  return v;
};
const HALF = new Map();

/** Where a knock lands on a car: [front, back, left, right], from the push it got (dx, dz) and its heading. */
export function dent(c, dx, dz, amount) {
  if (amount <= 0) return;
  const fwd = dx * Math.sin(c.a) + dz * Math.cos(c.a),
    side = dx * Math.cos(c.a) - dz * Math.sin(c.a),
    d = (c.dents ??= [0, 0, 0, 0]),
    k = amount / 70;
  // pushed backwards means struck in front; pushed to the right (side < 0) means struck on the left
  const w = [Math.max(0, -fwd), Math.max(0, fwd), Math.max(0, -side), Math.max(0, side)],
    sum = w.reduce((a, b) => a + b, 0) || 1;
  for (let i = 0; i < 4; i++) d[i] = Math.min(1, +(d[i] + (k * w[i]) / sum).toFixed(3));
  if (!c.bent && Math.max(d[2], d[3]) >= .7) c.bent = d[2] >= d[3] ? 'l' : 'r'; // a hard knock on a side bends the front wheel there
  if (!c.flat && Math.max(d[2], d[3]) >= .9) c.flat = d[2] >= d[3] ? 'l' : 'r'; // a side stove right in: the back tyre there is punctured
  for (const [i, k] of [
    [2, 0],
    [3, 1],
  ])
    if (d[i] >= .55) (c.doors ??= [0, 0])[k] = 1; // sprung: the door there no longer shuts
  for (const [i, end] of [
    [0, 'front'],
    [1, 'back'],
  ])
    if (d[i] >= .85 && !(c.lost ??= []).includes(end)) c.lost.push(end); // and a hard one at an end tears the bumper off
  c.damage = Math.min(100, +((c.damage ?? 0) + amount).toFixed(2));
}
/** Damage from a knock at this closing speed: nothing below a bump, a write-off near full speed. Heavier cars take less. */
export const harm = (c, speed) =>
  speed < 2.5 ? 0 : (speed - 2.5) ** 1.5 * 1.1 * Math.min(1.6, 1500 / (HANDLING[kindOf(c)] ?? HANDLING.saloon).mass);
