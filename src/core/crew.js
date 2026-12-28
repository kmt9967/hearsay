// The crew on the building site (render/sites.js draws it, solids.js knows its walls): three of the passers-by whose work is
// there. One carries from the pallets by the scaffolding to the frame, one shovels at the sand, and the foreman goes about with
// the plans. They come in by the gate like you do, stop for rain and their dinner like everybody else, and go home at night.
import { blockRect } from './city.js';

const r = blockRect(9, 4),
  at = (x, z, a) => ({ x: r.x0 + x, z: r.z0 + z, ...(a === undefined ? {} : { a }) });
export const SITE = { x: r.x0 + 21.8, z: r.z1 + 2.4 }; // on the pavement, outside the gate
const GATE = [at(21.8, 32.2), at(21.8, 28.5)],
  within = (p) => p.x > r.x0 - .4 && p.x < r.x1 + .4 && p.z > r.z0 - .4 && p.z < r.z1 + .4;
const N = Math.PI,
  W = -Math.PI / 2,
  E = Math.PI / 2,
  BAY = at(17.1, 23.4),
  UNDER = at(17.1, 15.4);
/** What each does, over and over: where to stand, which way to face, what to do there, for how long, and what is carried on the way to the next. */
const ROUND = {
  carry: [
    { ...at(15.3, 23.2, W), do: 'load', stay: 3.2, then: 'bucket' },
    { via: [BAY, UNDER], ...at(17.6, 12.95, N), do: 'load', stay: 3.6, back: [UNDER, BAY] },
  ],
  dig: [
    { ...at(17.8, 27.4, W), do: 'dig', stay: 24 },
    { ...at(18.6, 24.6, N), do: 'rest', stay: 5 },
  ],
  lead: [
    { ...at(19.6, 24.4, N), do: 'plans', stay: 13 },
    { ...at(22.8, 15.6, W), do: 'plans', stay: 11 },
    { ...at(9.6, 25.2, N), do: 'plans', stay: 12 },
    { ...at(22.2, 22.8, E), do: 'plans', stay: 9 },
  ],
};
export const CREW = { b20: 'lead', b22: 'carry', b31: 'dig' };
export const atSite = (w) =>
  typeof w.goal === 'string' && w.goal.startsWith('site') && within(w); /* there, not on the way there */
/** What one of the crew wants next once their day's plan says work: the next thing on their round. */
export function onSite(w, want) {
  const round = want.key === 'site' && ROUND[CREW[w.id]];
  if (!round) return want;
  const n = (w.job ?? 0) % round.length,
    t = round[n],
    last = round[(n + round.length - 1) % round.length];
  return { to: t, key: `site${n}`, site: t, legs: [...(within(w) ? (last.back ?? []) : []), ...(t.via ?? []), t] };
}
/** The way there: to the gate and in, if they are not in yet. */
export const siteWay = (w, want, route) =>
  (within(w) ? want.legs : [...route(w, GATE[0]), GATE[1], ...want.legs]).map((q) => ({ x: q.x, z: q.z }));
/** On the way out: from wherever they are on the site to the gate, before the streets begin. */
export const siteOut = (w) => {
  if (!within(w)) return null;
  const t = ROUND[CREW[w.id]]?.[((w.job ?? 1) - 1 + 12) % ROUND[CREW[w.id]].length];
  return [...(w.z < r.z0 + 20 && t?.back ? t.back : []), ...[...GATE].reverse()].map((q) => ({ x: q.x, z: q.z }));
};
/** Got there: turn to it and get on with it. */
export function setTo(w, t) {
  Object.assign(w, { x: t.x, z: t.z, a: t.a, task: t.do, stay: t.stay, doing: 0, job: (w.job ?? 0) + 1, load: t.then ?? null });
}
