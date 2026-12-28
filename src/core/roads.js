// The rules of the road at each junction: lights on Main Street (the road along the market), stop signs elsewhere.
// Pure functions of the junction and the clock, so the drawing code, the traffic and the player's own driving all agree.
// A junction (i, j) sits where road i (running south) meets road j (running east), at x = i * PITCH + 6, z = j * PITCH + 6.
import { PITCH, NX, NZ } from './city.js';

export const DIR = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]; // east, south, west, north; a car's heading d
export const LEFT = (d) => (d + 3) % 4,
  RIGHT = (d) => (d + 1) % 4;
export const LANE = 1.5,
  KERB_LANE = 3.5; // how far right of the middle a car drives, and where it pulls in
export const STOP_LINE = 7.6; // from the middle of a junction, just before the zebra crossing
export const CROSS = [4.6, 6.9]; // the zebra crossing, measured the same way
export const centre = (i, j) => ({ x: i * PITCH + 6, z: j * PITCH + 6 });

/** Which arms a junction has: [east, south, west, north]. */
export const arms = (i, j) => [i < NX, j < NZ, i > 0, j > 0];
const LIGHTS = new Set([
  '2,3',
  '3,3',
  '4,3',
  '5,3',
  '3,4',
  '4,4',
  '7,3',
  '8,3',
  '9,3',
  '10,3',
  '8,2',
  '11,3',
]); /* the old Main Street, and the Avenue and the Strip east of it */
/** 'lights', 'all' (an all-way stop), 'x' or 'z' (cars running that way must stop), or null. */
export function control(i, j) {
  if (LIGHTS.has(`${i},${j}`)) return 'lights';
  const n = arms(i, j).filter(Boolean).length;
  if (n < 3) return null;
  if (n === 3) return i === 0 || i === NX ? 'x' : 'z'; // a side street meeting the road round the edge stops for it
  return (i + j) % 2 === 0 ? 'all' : 'z'; // otherwise every other crossing is an all-way stop; the rest favour the east-west streets
}
/** What a car heading d meets at junction (i, j): 'light', 'stop' or null. */
export function rule(i, j, d) {
  const c = control(i, j);
  if (!c) return null;
  if (c === 'lights') return 'light';
  return c === 'all' || (c === 'x') === (d % 2 === 0) ? 'stop' : null;
}

export const CYCLE = 30;
/** The light shown to a car heading d at junction (i, j) at play-second t: 'green', 'amber' or 'red'. Each light runs a little
 *  behind the one to its west, so a car keeping to the limit along Main Street meets more greens than reds. */
export function light(i, j, d, t) {
  const k = (((t - i * 5) % CYCLE) + CYCLE) % CYCLE,
    q = d % 2 === 0 ? k : (k + 15) % CYCLE;
  return q < 11 ? 'green' : q < 14 ? 'amber' : 'red';
}

/** Every junction with a rule, with the place each sign or signal head stands: on the kerb to the right of the cars it faces,
 *  just before their stop line, with its back to the junction. */
export const SIGNS = [];
for (let j = 0; j <= NZ; j++)
  for (let i = 0; i <= NX; i++) {
    const a = arms(i, j),
      { x, z } = centre(i, j);
    DIR.forEach(([dx, dz], d) => {
      const from = (d + 2) % 4;
      if (!a[from]) return; // a car heading d comes in along the arm on the far side
      const kind = rule(i, j, d);
      if (!kind) return;
      const back = STOP_LINE + .3,
        side = 3.95; // right of a car heading (dx, dz) is (-dz, dx)
      SIGNS.push({ i, j, d, kind, x: x - dx * back - dz * side, z: z - dz * back + dx * side, a: Math.atan2(-dx, -dz) });
    });
  }

// ---- For people on foot, at the lights. ----
/** What the sign over the crossing of an arm shows: 'walk' once the cars on that arm have stopped, 'flash' when it is too late to start, 'wait'. */
export function walkSign(i, j, arm, t) {
  const k = (((t - i * 5) % CYCLE) + CYCLE) % CYCLE,
    q = arm % 2 === 0 ? k : (k + 15) % CYCLE;
  return q >= 15 && q < 22.5 ? 'walk' : q >= 22.5 && q < 29.5 ? 'flash' : 'wait';
}
/** The signs themselves, one at each end of every crossing at a junction with lights: on the post of the cars' light, and on a post of its own over the road. They face across it. */
export const WALKS = [];
for (let j = 0; j <= NZ; j++)
  for (let i = 0; i <= NX; i++) {
    if (control(i, j) !== 'lights') continue;
    const a = arms(i, j),
      { x, z } = centre(i, j);
    DIR.forEach(([dx, dz], arm) => {
      if (a[arm])
        for (const side of [-1, 1]) {
          const back = i === 8 && j === 2 && arm === 2 && side > 0 ? 7.1 : STOP_LINE + .3;
          WALKS.push({
            i,
            j,
            arm,
            side,
            own: side > 0,
            x: x + dx * back - dz * 3.95 * side,
            z: z + dz * back + dx * 3.95 * side,
            a: Math.atan2(dz * side, -dx * side),
          });
        }
    });
  }
/** The crossing with lights that the way from a to b goes over, or null. */
export function lightsOver(a, b) {
  const mx = (a.x + b.x) / 2,
    mz = (a.z + b.z) / 2,
    i = Math.round((mx - 6) / PITCH),
    j = Math.round((mz - 6) / PITCH);
  if (control(i, j) !== 'lights') return null;
  const x = mx - i * PITCH - 6,
    z = mz - j * PITCH - 6,
    arm = Math.abs(x) > Math.abs(z) ? (x > 0 ? 0 : 2) : z > 0 ? 1 : 3,
    along = Math.max(Math.abs(x), Math.abs(z)),
    off = Math.min(Math.abs(x), Math.abs(z));
  return along > 3.4 &&
    along < 9.5 &&
    off < 2 &&
    (arm % 2 ? Math.abs(b.x - a.x) > Math.abs(b.z - a.z) : Math.abs(b.z - a.z) > Math.abs(b.x - a.x))
    ? { i, j, arm }
    : null;
}

/** A small hash for traffic's own dice: never the story's random numbers, so traffic cannot change what the town does. */
export const dice = (a, b, c = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
