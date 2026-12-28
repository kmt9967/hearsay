// Weather follows from the seed and the hour alone, so it needs no saving and is the same every time you play a seed.
const SPAN = 3; // one spell of weather, in hours
const KINDS = [
  ['clear', .56],
  ['rain', .83],
  ['fog', 1],
];
/** How far people can see, compared with a clear day. */
const VIEW = { clear: 1, rain: .75, fog: .5 };

function roll(seed, n) {
  let x = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(n + 11, 0xc2b2ae35)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
  x ^= x >>> 12;
  x = Math.imul(x, 0x297a2d39) >>> 0;
  return ((x ^ (x >>> 15)) >>> 0) / 2 ** 32;
}

/** The first morning is always clear, so nobody learns the game in fog. */
export const kindAt = (seed, hours) => {
  const n = Math.floor(hours / SPAN);
  if (hours < 12) return 'clear';
  const r = roll(seed, n);
  return KINDS.find(([, p]) => r < p)[0];
};

/** `rain` and `fog` run from 0 to 1 and fade in over the first half hour of a spell; `view` scales how far people see. */
export function weather(seed, hours) {
  const now = kindAt(seed, hours),
    was = kindAt(seed, hours - SPAN),
    f = Math.min(1, (hours % SPAN) / .5),
    part = (k) => (was === k ? 1 - f : 0) + (now === k ? f : 0);
  return {
    kind: now,
    rain: Math.min(1, part('rain')),
    fog: Math.min(1, part('fog')),
    view: VIEW[was] + (VIEW[now] - VIEW[was]) * f,
    wet: wetness(seed, hours),
    mist: mist(seed, hours),
    sea: seaAt(seed, hours),
  };
}

/** Fog lies in banks that drift. How far along they are at a moment of play (seconds), as three turns of a circle; and how thick it is at a place, 0 to 1. The same sums as in render/banks.js. */
export const bankPhase = (t) => [t * .016, t * .035, t * .025].map((v) => v % (Math.PI * 2));
export function bank(x, z, t) {
  const [a, b, c] = bankPhase(t),
    v = Math.max(
      0,
      Math.min(
        1,
        (.5 +
          .5 *
            Math.sin(x * .052 + Math.sin(z * .037 + a) * 1.6 + b) *
            Math.sin(z * .061 + Math.sin(x * .029 + a) * 1.3 - c) -
          .2) /
          .6,
      ),
    );
  return v * v * (3 - 2 * v);
}
/** What a bank does to how far people make you out in it, compared with fog that is the same all over. */
export const shroud = (fog, x, z, t) => 1 + fog * .7 * (.5 - bank(x, z, t));

/** Rain alone, for adding up: the same numbers as above. */
const rainAt = (seed, h) => {
  const now = kindAt(seed, h) === 'rain',
    was = kindAt(seed, h - SPAN) === 'rain';
  return now && was
    ? 1
    : now || was
      ? (now ? 1 : 0) * Math.min(1, (h % SPAN) / .5) + (was ? 1 : 0) * (1 - Math.min(1, (h % SPAN) / .5))
      : 0;
};
/** How high the sea runs, 0 flat calm to 1 a storm: a little more on some days than others, and it builds and dies down over a few hours of rain. */
export function seaAt(seed, hours) {
  const day = (d) => .12 + .2 * roll(seed + 311, d),
    d = Math.floor(hours / 24),
    f = hours / 24 - d,
    calm = day(d) + (day(d + 1) - day(d)) * f;
  let n = 0;
  for (let k = 0; k < 6; k++) n += hours > k * .5 ? rainAt(seed, hours - k * .5) : 0;
  return Math.min(1, calm + (n / 6) * .72);
}
const Q = .125,
  SOAK = 1.3,
  memo = new Map();
/** How fast standing water goes in an hour: quickest under a high sun, slowest at night. */
const drying = (h) => {
  const d = h % 24;
  return d > 7 && d < 19 ? .16 + .16 * Math.sin(((d - 7) / 12) * Math.PI) : .1;
};
/** Water on the ground at the end of eighth-hour n: rain adds to it, the air takes it away. Worked out from the seed like the weather itself. */
function soaked(seed, n) {
  const key = `${seed}:${n}`;
  let w = memo.get(key);
  if (w !== undefined) return w;
  let k = n;
  w = undefined;
  const from = Math.max(0, n - 120);
  while (k > from && w === undefined) w = memo.get(`${seed}:${--k}`);
  w ??= 0;
  if (memo.size > 4000) memo.clear();
  for (k++; k <= n; k++) {
    const h = k * Q,
      r = rainAt(seed, h);
    w = Math.max(0, Math.min(1, w + Q * (r * SOAK - (1 - r) * drying(h))));
    memo.set(`${seed}:${k}`, w);
  }
  return w;
}
/** 0 dry to 1 standing water. Wet within the hour once it rains; three to eight hours to dry again. */
export function wetness(seed, hours) {
  const n = Math.floor(hours / Q),
    f = hours / Q - n;
  if (n < 1) return 0;
  const a = soaked(seed, n - 1),
    b = soaked(seed, n);
  return a + (b - a) * f;
}
/** The share of its grip a tyre keeps (1 dry). */
export const grip = (w) => 1 - .28 * Math.min(1, Math.max(w.wet ?? 0, w.rain ?? 0) * 1.25);
/** Sea mist: some mornings, before the sun is up on it. It lies by the water and nobody's sight in town suffers for it. */
export function mist(seed, hours) {
  const d = hours % 24,
    day = Math.floor(hours / 24);
  if (roll(seed + 77, day) > .55) return 0;
  return Math.max(0, Math.min(1, (d - 3.5) / 1.5)) * Math.max(0, Math.min(1, (9 - d) / 2));
}
const FLASH = 9; // seconds of play that hold at most one stroke
/** The last stroke of lightning, if any: { n, age in seconds, far in metres, a the way it lies, near 0 to 1 }. Not every shower is a storm. */
export function lightning(seed, t) {
  const h = t / 20;
  if (rainAt(seed, h) < .7 || roll(seed + 901, Math.floor(h / SPAN)) > .45) return null;
  const n = Math.floor(t / FLASH);
  if (roll(seed + 13, n) > .55) return null;
  const at = n * FLASH + roll(seed + 29, n) * (FLASH - 5),
    age = t - at;
  if (age < 0) return null;
  const near = roll(seed + 41, n);
  return { n, age, far: 250 + (1 - near) * 1300, a: roll(seed + 53, n) * 6.283, near };
}
/** The light of a stroke this many seconds after it began: two or three flickers, gone in under half a second. */
export const flicker = (age) =>
  age < 0 || age > .55
    ? 0
    : Math.max(
        Math.exp(-age * 26),
        age > .13 ? .75 * Math.exp(-(age - .13) * 20) : 0,
        age > .27 ? .4 * Math.exp(-(age - .27) * 14) : 0,
      );
