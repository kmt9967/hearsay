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
  };
}
