// Townspeople buying petrol. A driver coming along the street in front of a station may turn in, draw up at a pump, get out,
// fill the car and drive on out by the side street. Off the road they follow a line laid through the forecourt; everything is
// decided by traffic's own dice (roads.js), never the story's.
import { PITCH } from './city.js';
import { ARMS, bayAt } from './decks.js';
import { half, HANDLING, kindOf } from './fleet.js';
import { PUMPS, capAt, standAt, tank } from './fuel.js';
import { errand } from './motorists.js';
import { TWO } from './ride.js';
import { LANE, dice } from './roads.js';

const SIREN = new Set(['cruiser', 'ambulance']);
/** i, j: the junction the street in front starts from (heading west); x1: the block's east edge; mid: the lane between the rows of pumps. */
const lay = (i, j, x1, mid, px, pz) => {
  const z0 = j * PITCH + 6 - LANE,
    out = (i - 1) * PITCH + 6 + LANE,
    R = 6.5,
    P = [];
  for (let k = 0; k <= 14; k++) {
    const t = k / 14,
      e = t * t * (3 - 2 * t);
    P.push([x1 - 1 - 14 * t, z0 + (mid - z0) * e]);
  }
  P.push([out + R, mid]);
  for (let k = 1; k <= 8; k++) {
    const a = ((k / 8) * Math.PI) / 2;
    P.push([out + R - Math.sin(a) * R, mid - R + Math.cos(a) * R]);
  }
  const S = [0];
  for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
  const pump = PUMPS.findIndex((o) => Math.abs(o.x - px) < .2 && Math.abs(o.z - pz) < .2);
  return { i, j, P, S, pump, px, turn: S[15] - 1.5, len: S.at(-1), end: { i: i - 1, j, d: 3, u: j * PITCH + 6 - (mid - R) } };
};
/** The car park on the Strip (decks.js), from the street west of it, heading north: right in at the barrier, round the ground floor
 *  into a bay from the north, on through the bay behind it when they go, and out on the other lane. */
const PARK_SHOP = { x: 468, z: 159.4 },
  PARK_WALK = [
    [425, 150],
    [423.8, 146.4],
    [423.8, 142.8],
    [439.6, 142.8],
    [440.2, 143.8, 1],
    [452, 143.8],
    [453.4, 146],
    [453.4, 160.6],
    [467, 160.6],
  ].map(([x, z, kerb]) => ({ x, z, ...(kerb ? { kerb: true } : {}) })); // on foot from the bay, over the zebra crossing, to the clothes shop
const near8 = (P) => P.length - 1 - [...P].reverse().findIndex((p) => p[0] > 408.2);
const layPark = () => {
  const P = [],
    arc = (cx, cz, R, a0, a1) => {
      for (let k = 0; k <= 8; k++) {
        const a = a0 + ((a1 - a0) * k) / 8;
        P.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]);
      }
    },
    Q = Math.PI / 2,
    bay = bayAt(1, 2),
    zi = (ARMS.in.z0 + ARMS.in.z1) / 2,
    zo = (ARMS.out.z0 + ARMS.out.z1) / 2;
  arc(409.5, zi + 6, 6, -2 * Q, -Q);
  arc(410, zi - 5, 5, Q, 0);
  const R = (bay.x - 415) / 2;
  arc(415 + R, 148.4 + R, R, -2 * Q, 0);
  const at = P.length;
  P.push([bay.x, bay.z]);
  arc(bay.x - 5.2, 161.4, 5.2, 0, Q);
  for (let k = 1; k <= 8; k++) {
    const t = k / 8;
    P.push([418.5 - 7 * t, 166.6 + (zo - 166.6) * t * t * (3 - 2 * t)]);
  }
  arc(409, zo - 5.5, 5.5, Q, 2 * Q);
  const S = [0];
  for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
  const near = (x, from) => {
    for (let k = from; k < P.length; k++) if (Math.abs(P[k][0] - x) < 1.2) return S[k] - Math.abs(P[k][0] - x);
    return 0;
  };
  return {
    park: true,
    merge: S[near8(P)],
    by: PARK_WALK,
    stand: PARK_SHOP,
    i: 9,
    j: 4,
    d: 3,
    P,
    S,
    turn: S[at],
    len: S.at(-1),
    arms: [
      ['in', S[8] + .1],
      ['out', near(409.6, P.length - 11)],
    ],
    end: { i: 9, j: 4, d: 3, u: 4 * PITCH + 6 - P.at(-1)[1] },
  };
};
export const STATIONS = [lay(12, 4, 528, 166, 507.7, 168.4), lay(3, 5, 132, 210, 113.55, 212.6), layPark()];
export const stationOn = (i, j, d) => STATIONS.findIndex((q) => q.i === i && q.j === j && (q.d ?? 2) === d);
const petrolOn = (i, j, d) => {
  const n = stationOn(i, j, d);
  return n >= 0 && !STATIONS[n].park;
};
export { petrolOn };
export function along(st, s) {
  let k = 1;
  while (k < st.S.length - 1 && st.S[k] < s) k++;
  const t = (s - st.S[k - 1]) / (st.S[k] - st.S[k - 1]),
    [a, b] = [st.P[k - 1], st.P[k]];
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, a: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}

/** The town's own parked cars are laid out along every kerb; one of them stood where the cars come out of a station, and nobody ever turned in there. Not in a new game, nor in one saved before. */
export function clearExits(s) {
  s.cars = s.cars.filter(
    (o) =>
      !(
        /^p\d/.test(o.id) &&
        !o.taken &&
        s.player?.car !== o.id &&
        STATIONS.some((st) => !st.park && st.P.some(([x, z]) => Math.hypot(o.x - x, o.z - z) < 3))
      ),
  );
}
/** Nobody at the pump, and nothing standing in the way to it. */
function open(s, n) {
  const st = STATIONS[n];
  return (
    !s.traffic.some((o) => o.fill?.at === n) &&
    !s.cars.some(
      (o) =>
        (st.P.some(([x, z]) => Math.hypot(o.x - x, o.z - z) < (st.park ? 2.4 : 3)) && !(o.lv > 1.5)) ||
        (!st.park && Math.abs(o.x - st.px) < 9 && Math.abs(o.z - st.P[15][1]) < 2.4),
    )
  );
}
/** Whether one of the townspeople is on the way to this pump with a low tank: passing traffic leaves it to them. */
export const bound = (s, n) => s.traffic.some((o) => o.commute?.petrol?.n === n);
/** Somebody driving to or from work who means to stop here (commute.js). False when the pump is taken. */
export function pullIn(game, c, n) {
  if (!open(game.state, n)) return false;
  c.fill = { at: n, s: 0, phase: 'up', wait: 0 };
  return true;
}
/** At the corner by the car park, by day: one driver in three has come to leave the car there, and turns up its street. */
export function toPark(game, c, i, j) {
  const st = STATIONS[2],
    h = (game.state.t / game.HOUR) % 24,
    k = kindOf(c);
  return i === st.i &&
    j === st.j &&
    c.d !== 1 &&
    h > 8 &&
    h < 17.5 &&
    !c.commute &&
    !c.bring &&
    !(c.call > 0) &&
    !SIREN.has(k) &&
    !TWO.has(k) &&
    k !== 'boxtruck' &&
    dice(c.n, +c.id.slice(1), 37) < .35
    ? st.d
    : null;
}
/** Turning onto the street in front of a station: does this one stop for petrol? One at a time, and only with the way through clear. */
export function turnIn(game, c) {
  const n = stationOn(c.i, c.j, c.d),
    s = game.state,
    kind = kindOf(c);
  if (
    n < 0 ||
    c.call > 0 ||
    SIREN.has(kind) ||
    TWO.has(kind) ||
    kind === 'boxtruck' ||
    dice(c.n, +c.id.slice(1), 31) > (STATIONS[n].park ? .55 : .8)
  )
    return;
  const st = STATIONS[n],
    h = (s.t / game.HOUR) % 24;
  if ((st.park && (h < 8 || h > 18)) || bound(s, n) || !open(s, n)) return;
  c.fill = { at: n, s: 0, phase: 'up', wait: 0 };
}
const turnTo = (a, b, k) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + Math.max(-k, Math.min(k, d));
};

/** A step of a car that is stopping for petrol. Returns true while it is off its lane. */
export function forecourt(game, c, dt, bodies, people) {
  const f = c.fill,
    st = STATIONS[f.at],
    s = game.state,
    me = HANDLING[kindOf(c)] ?? HANDLING.saloon,
    fx = Math.sin(c.a),
    fz = Math.cos(c.a);
  if (f.phase === 'up' && f.s <= 0) {
    const first = st.park ? c.j * PITCH + 6 - st.P[0][1] : c.i * PITCH + 6 - st.P[0][0];
    if (c.u < first) return false;
    f.s = c.u - first + .01;
  } // still on the street
  let vt = 4.2,
    gap = 1e9;
  const stop = (d) => Math.sqrt(Math.max(0, 2 * 2.4 * (d - .1)));
  for (const o of bodies) {
    if (o === c || Math.abs(o.x - c.x) > 16 || Math.abs(o.z - c.z) > 16) continue;
    const w = HANDLING[kindOf(o)] ?? HANDLING.saloon,
      x = o.x - c.x,
      z = o.z - c.z,
      F = x * fx + z * fz,
      L = Math.abs(x * fz - z * fx);
    if (F > 0 && L < (me.width + w.width) / 2 + .15) gap = Math.min(gap, F - (me.length + w.length) / 2);
  }
  for (const p of people) {
    const x = p.x - c.x,
      z = p.z - c.z,
      F = x * fx + z * fz,
      L = Math.abs(x * fz - z * fx);
    if (F > .5 && F < 9 && L < me.width / 2 + .6) gap = Math.min(gap, F - me.length / 2 - .6);
  }
  vt = Math.min(vt, Math.max(0, (gap - 1.4) * .9));
  c.sig = -1;
  c.why = 'petrol';
  c.queued = false;
  c.wait = 0;
  if (c.shaken > 0) {
    c.shaken -= dt;
    vt = 0;
  }
  if (f.phase === 'up') {
    const bay = st.park ? st.turn : st.S[14] + (st.P[14][0] - st.px) + half(c).d * .56;
    vt = Math.min(vt, stop(bay - f.s + .12)); // the cap beside the pump
    if (bay - f.s < .25 && c.v < .25) {
      f.phase = 'fill';
      f.t = 0;
      c.park = { at: c.u, stay: 40, left: 40, out: null };
      if (st.park) {
        errand(game, c, s.traffic.indexOf(c), {
          what: 'door',
          wait: [9, 20],
          out: () => null,
          back: (r) => (r < .7 ? 'parcel' : null),
          stand: st.stand,
          face: Math.PI,
          way: st.by,
        });
        return true;
      }
      const o = PUMPS[st.pump],
        stand = standAt(c, 1),
        cap = capAt(c, 1);
      const m = errand(game, c, s.traffic.indexOf(c), {
          what: 'pump',
          wait: [7, 13],
          out: () => null,
          back: () => null,
          stand,
          face: Math.atan2(cap.x - stand.x, cap.z - stand.z),
          way: [{ x: o.x, z: o.z - .95 }],
          pump: st.pump,
        }),
        w = c.commute && s.walkers?.find((q) => q.id === c.commute.who);
      if (m && w) Object.assign(m, { model: w.model, voice: w.voice, who: w.id }); /* one of the passers-by, as themselves */
    }
  } else if (f.phase === 'fill') {
    vt = 0;
    c.sig = 0;
    f.t += dt;
    if (!c.park?.out || f.t > (st.park ? 260 : 60)) {
      if (c.commute && c.park && !c.park.out) c.fuel = tank(c);
      c.park = null;
      f.phase = 'off';
    }
  } else {
    // out by the street, when nobody is coming along it
    const X = st.end.i * PITCH + 6,
      Z = st.end.j * PITCH + 6 - st.end.u;
    const edge = st.merge ?? st.turn;
    if (
      f.s < edge &&
      s.traffic
        .concat(s.cars)
        .some(
          (o) => o !== c && Math.abs(o.v) > .5 && Math.abs(o.x - X) < 5 && o.z > Z - 3 && o.z < Z + 24 && Math.cos(o.a) < .3,
        )
    )
      vt = Math.min(vt, stop(edge - f.s));
  }
  if (st.arms)
    for (const [k, at] of st.arms)
      if (!ARMS[k].up && f.s < at - half(c).d)
        vt = Math.min(vt, stop(at - half(c).d - 1 - f.s)); /* up to the barrier, until it lifts */
  const dv = vt - c.v;
  c.v = Math.max(0, c.v + (dv > 0 ? Math.min(dv, 1.8 * dt) : Math.max(dv, -6 * dt)));
  f.s += c.v * dt;
  if (f.s >= st.len) {
    const { i, j, d, u } = st.end;
    Object.assign(c, {
      i,
      j,
      d,
      u: u + (f.s - st.len),
      lat: LANE,
      next: null,
      sig: 0,
      halt: 0,
      arrive: null,
      cleared: false,
      fill: null,
    });
    c.n++;
    return true;
  }
  const q = along(st, f.s),
    k = Math.min(1, dt * 7);
  c.x += (q.x - c.x) * k;
  c.z += (q.z - c.z) * k;
  c.a = turnTo(c.a, q.a, dt * 3.4);
  return true;
}
