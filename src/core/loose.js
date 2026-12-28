// Light things about town that move when something hits them: bins, crates, cardboard boxes and traffic cones. You, the people
// in the street and every car push them; a crate hit hard breaks. Nobody minds: it is never a misdeed. Only what has been moved
// is kept in the saved game (s.loose), and once you have been well away for a while it is back where it belongs.
import { BUILDINGS, collide, DOORS, groundAt, inWall, NX, NZ, PITCH, ROAD, roomAt } from './city.js';
import { pointSpeed } from './chassis.js';
import { HANDLING, half, kindOf } from './fleet.js';
import { Rng } from './rng.js';
import { overlap, nearby } from './solids.js';
import { venueDoor } from './outings.js';
import { VENUES } from './city.js';

/** Radius, height, kilos, how fast it slows on the ground, and the knock that breaks it. */
export const LOOSE = {
  bin: { r: .29, h: .92, m: 9, drag: 3.4 },
  crate: { r: .32, h: .52, m: 14, drag: 6, breaks: 6.5 },
  box: { r: .26, h: .4, m: 2, drag: 5 },
  cone: { r: .19, h: .7, m: 3, drag: 4.5 },
  barrier: { r: .46, h: .95, m: 11, drag: 5.5 },
};
const free = (x, z, r) => !inWall({ x, z }, r) && !roomAt(x, z) && ![...nearby(x, z, r)].some((o) => overlap({ x, z }, r, o));
/** Where the pavement is up: a small hole by the wall, clear of the line people walk. */
export const DIGS = [];
/** Where each one belongs. Its own dice: nothing else in town moves because of these. */
export const THINGS = (() => {
  const rng = new Rng(4417),
    out = [],
    doors = [...Object.values(DOORS), ...Object.keys(VENUES).map(venueDoor)],
    put = (kind, x, z) => {
      if (
        free(x, z, LOOSE[kind].r + .12) &&
        !doors.some((d) => Math.hypot(d.x - x, d.z - z) < 3.5) &&
        !out.some((o) => Math.hypot(o.x - x, o.z - z) < .6)
      )
        out.push({ kind, x: +x.toFixed(2), z: +z.toFixed(2), a: +(rng.next() * 6.28).toFixed(2) });
    };
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      // round each block, close against the buildings' side of the pavement
      const x0 = ROAD + i * PITCH,
        z0 = ROAD + j * PITCH;
      if (!BUILDINGS.some((b) => b.x0 >= x0 - 1 && b.x1 <= x0 + 33 && b.z0 >= z0 - 1 && b.z1 <= z0 + 33)) continue;
      for (let n = 0; n < 2; n++) {
        const side = rng.int(0, 3),
          at = 3 + rng.next() * 26,
          o = -.42,
          x = side === 0 ? x0 + o : side === 1 ? x0 + 32 - o : x0 + at,
          z = side === 2 ? z0 + o : side === 3 ? z0 + 32 - o : z0 + at,
          what = rng.next();
        if (what < .45) put('bin', x, z);
        else if (what < .75) {
          put('crate', x, z);
          put('crate', x + (side > 1 ? .75 : 0), z + (side > 1 ? 0 : .75));
          put('box', x - (side > 1 ? .72 : 0), z - (side > 1 ? 0 : .72));
        } else {
          put('box', x, z);
          put('box', x + (side > 1 ? .6 : 0), z + (side > 1 ? 0 : .6));
        }
      }
    }
  for (const [x, z, dx, dz, n] of [
    [330, 244, 2.2, 0, 5],
    [360, 262, 2.2, 0, 4],
    [150, 262, 2.2, 0, 4],
    [390, 262, 2.2, 0, 4],
  ])
    for (let k = 0; k < n; k++) put('cone', x + dx * k, z + dz * k); // the quays
  for (const [i, j, side] of [
    [5, 3, 's'],
    [8, 1, 's'],
    [3, 2, 'n'],
    [2, 3, 's'],
    [4, 2, 's'],
    [5, 4, 'n'],
    [1, 3, 'n'],
  ]) {
    // pipes being mended: always after everything else, since saved games know these by number
    const x0 = ROAD + i * PITCH,
      z = side === 's' ? j * PITCH + ROAD + 31 : j * PITCH + ROAD + 1;
    for (const t of [7, 11, 22, 25, 15]) {
      const x = x0 + t;
      if (
        ![
          [-1.5, 0],
          [0, 0],
          [1.5, 0],
        ].every(([a, b]) => free(x + a, z + b, .85)) ||
        ![-.55, .55].every((a) => free(x + a, z + (side === 's' ? .95 : -.95), LOOSE.barrier.r + .14)) ||
        doors.some((d) => Math.hypot(d.x - x, d.z - z) < 5) ||
        out.some((o) => Math.hypot(o.x - x, o.z - z) < 2.6)
      )
        continue;
      DIGS.push({ x, z, side });
      const o = side === 's' ? 1 : -1,
        n = out.length;
      put('barrier', x - .55, z + o * .95);
      put('barrier', x + .55, z + o * .95);
      put('cone', x - 1.45, z + o * .3);
      put('cone', x + 1.45, z + o * .3);
      for (const q of out.slice(n)) q.a = o > 0 ? 0 : 3.14;
      break;
    }
  }
  return out;
})();
const CELL = 24,
  index = new Map();
THINGS.forEach((o, n) => {
  const k = `${Math.floor(o.x / CELL)},${Math.floor(o.z / CELL)}`;
  (index.get(k) ?? index.set(k, []).get(k)).push(n);
});
/** Where thing n is now. */
export const thing = (s, n) => s.loose?.[n] ?? THINGS[n];

const NEAR = 60,
  HOME = 75,
  TIDY = 90;
export function updateLoose(game, dt) {
  const s = game.state,
    you = s.player,
    all = (s.loose ??= {});
  if (you.hidden || you.room) return;
  const here = new Set(Object.keys(all).map(Number)),
    ci = Math.floor(you.x / CELL),
    cj = Math.floor(you.z / CELL);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const n of index.get(`${ci + i},${cj + j}`) ?? []) here.add(n);
  if (!here.size) return;
  const cars = [...s.cars, ...s.traffic].filter(
    (c) =>
      !(c.lv > 1.5) && (Math.abs(c.v) > .3 || Math.abs(c.u ?? 0) > .3 || c.w) && Math.hypot(c.x - you.x, c.z - you.z) < NEAR,
  );
  const people = [...(you.car || you.sitting ? [] : [you]), ...Object.values(s.npcs), ...s.walkers].filter(
    (p) => !p.inside && !p.riding && !(p.down > 0) && Math.hypot(p.x - you.x, p.z - you.z) < NEAR,
  );
  for (const n of here) {
    let o = thing(s, n);
    const K = LOOSE[o.kind ?? THINGS[n].kind],
      away = Math.hypot(o.x - you.x, o.z - you.z);
    if (o.broken || away > NEAR) {
      if (all[n]) {
        o.t = (o.t ?? 0) + dt;
        if (o.t > TIDY && away > HOME && Math.hypot(THINGS[n].x - you.x, THINGS[n].z - you.z) > HOME) delete all[n];
      }
      continue;
    }
    const wake = () => {
      if (!all[n]) all[n] = { ...THINGS[n], h: 0, vx: 0, vz: 0, vy: 0, tip: 0, t: 0 };
      all[n].t = 0;
      return (o = all[n]);
    };
    for (const c of cars) {
      if (Math.abs(c.x - o.x) > 4 || Math.abs(c.z - o.z) > 4 || (o.h ?? 0) > 1.2) continue;
      const b = half(c),
        hit = overlap(o, K.r, { x: c.x, z: c.z, c: Math.cos(c.a), s: Math.sin(c.a), w: b.w, d: b.d });
      if (!hit) continue;
      wake();
      const at = pointSpeed({ u: 0, w: 0, ...c }, o.x, o.z),
        into = (at.x - o.vx) * hit.x + (at.z - o.vz) * hit.z;
      o.x += hit.x * hit.depth;
      o.z += hit.z * hit.depth;
      if (into <= .2) continue;
      if (K.breaks && into > K.breaks) {
        Object.assign(o, { broken: true, vx: 0, vz: 0, vy: 0, h: 0, a: c.a, t: 0 });
        game.emit('broke', { n, kind: o.kind, x: o.x, z: o.z, v: into, dx: at.x, dz: at.z });
        break;
      }
      o.vx += hit.x * into * 1.25 + at.x * .12;
      o.vz += hit.z * into * 1.25 + at.z * .12;
      o.vy = Math.max(o.vy, Math.min(4.2, into * .24));
      o.a = Math.atan2(o.vx, o.vz);
      o.over = o.over || into > 1.6;
      if (into > 1) game.emit('clatter', { kind: o.kind, v: into, x: o.x, z: o.z });
      const h = HANDLING[kindOf(c)] ?? HANDLING.saloon;
      c.v *= 1 - Math.min(.1, K.m / h.mass);
    }
    if (o.broken) continue;
    for (const p of people) {
      const dx = o.x - p.x,
        dz = o.z - p.z,
        d = Math.hypot(dx, dz),
        r = K.r + .3;
      if (d >= r || (p.h ?? 0) > K.h || (o.h ?? 0) > 1) continue;
      const nx = d > 1e-4 ? dx / d : 1,
        nz = d > 1e-4 ? dz / d : 0;
      wake();
      o.x = p.x + nx * r;
      o.z = p.z + nz * r;
      const sp = p === you ? Math.hypot(p.vx ?? 0, p.vz ?? 0) : 1.3,
        into = Math.max(0, sp - (o.vx * nx + o.vz * nz));
      o.vx += nx * into * .9;
      o.vz += nz * into * .9;
      if (sp > 3.6 && K.h > .5 && !o.over) {
        o.over = true;
        o.a = Math.atan2(o.vx, o.vz);
        game.emit('clatter', { kind: o.kind, v: 2, x: o.x, z: o.z });
      }
    }
    if (!all[n]) continue;
    const sp = Math.hypot(o.vx, o.vz);
    if (!sp && !o.h && !o.vy && (!o.over || o.tip >= 1)) {
      o.t += dt;
      if (o.t > TIDY && away > HOME) delete all[n];
      continue;
    }
    if (o.h > 0 || o.vy > 0) {
      o.vy -= 9.81 * dt;
      o.h = Math.max(0, o.h + o.vy * dt);
      if (!o.h) {
        o.vy = o.vy < -2 ? -o.vy * .3 : 0;
      }
    }
    const roll = o.over && (o.kind === 'bin' || o.kind === 'cone') ? .45 : 1,
      slow = o.h > 0 ? 0 : K.drag * roll * dt,
      k = sp > slow ? (sp - slow) / sp : 0;
    o.vx *= k;
    o.vz *= k;
    o.x += o.vx * dt;
    o.z += o.vz * dt;
    if (o.over) {
      o.tip = Math.min(1, o.tip + dt * 4.5);
      o.spin = ((o.spin ?? 0) + (sp * dt) / K.r) % 6.2832;
    }
    const was = { x: o.x, z: o.z };
    if (collide(o, K.r, groundAt(o.x, o.z) + o.h + .05, true)) {
      const dx = o.x - was.x,
        dz = o.z - was.z,
        d = Math.hypot(dx, dz);
      if (d > 1e-5) {
        const v = (o.vx * dx + o.vz * dz) / d;
        if (v < 0) {
          o.vx -= (1.3 * v * dx) / d;
          o.vz -= (1.3 * v * dz) / d;
        }
      }
    }
  }
}
