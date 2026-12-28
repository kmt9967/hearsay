// Walls, posts and props: nothing can be walked or driven through, the gaps that look passable are, and every door can be reached.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { half, rounds } from '../src/core/fleet.js';
import { BUILDINGS, DOORS, NODES, PLACES, SHORE, WIDTH, blockRect, collide, groundAt, inWall } from '../src/core/city.js';
import { SOLIDS, overlap } from '../src/core/solids.js';
import { INDOORS, STEP_UP } from '../src/core/body.js';
import { homeAt } from '../src/core/homes.js';
import { STEP_AT } from '../src/core/night.js';

const walls = (p, r) => inWall(p, r); // the six rooms you can walk into are hollow: only their walls count
const inside = (p, r, feet = 0) => SOLIDS.find((o) => feet < o.top - .02 && (overlap(p, r, o)?.depth ?? 0) > .05); // 5 cm: wedged in a narrow gap between two things
const fresh = () => {
  const g = new Game(3);
  g.state.t = 12 * g.HOUR;
  Object.assign(g.state, { cars: [], traffic: [] });
  return g;
};

test('the list of solids matches what the town draws', async () => {
  const { gather } = await import('../tools/solids.mjs'),
    { SOLID_DATA } = await import('../src/core/solids-data.js');
  assert.deepEqual(gather(), SOLID_DATA, 'run node tools/solids.mjs');
  const kinds = new Set(SOLID_DATA.map((o) => o[0]));
  for (const k of [
    'lamp',
    'tree',
    'bench',
    'bin',
    'postbox',
    'hydrant',
    'stall',
    'railing',
    'pole',
    'bollard',
    'crates',
    'barrel',
  ])
    assert.ok(kinds.has(k), k);
  const LIMIT = {
    lowwall: 15.5,
    railing: 7,
    hut: 3.6,
    pond: 4.5,
    fountain: 4.5,
    dock: 14,
    container: 6.5,
    wall: 10.5,
    farmhouse: 10,
    barn: 10.5,
    silo: 4,
    cabin: 7,
  }; // things that are big; anything else this size is a mistake
  const big = SOLIDS.filter((o) => (o.r ?? Math.max(o.w, o.d)) >= (LIMIT[o.kind] ?? 2.6));
  assert.ok(!big.length, `no oversized boxes: ${JSON.stringify(big.slice(0, 3).map((o) => [o.kind, o.x, o.z]))}`);
});

// What is lower than a step you may step onto, so it does not count.
test('running into every solid thing in town from eight sides never goes through it', () => {
  const g = fresh(),
    p = g.state.player;
  let tries = 0;
  for (const o of SOLIDS)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.2832,
        x = Math.sin(a),
        z = Math.cos(a),
        back = (o.r ?? Math.hypot(o.w, o.d)) + 1.6;
      const from = { x: o.x - x * back, z: o.z - z * back };
      if (walls(from, .45) || inside(from, .45)) continue; // only from where a person can stand
      Object.assign(p, { ...from, vx: 0, vz: 0, h: 0, vy: 0, lv: 0, car: null, hidden: false });
      for (let s = 0; s < 40; s++) {
        g.walk(1 / 30, { x, z, run: true });
        const hit = inside(p, .45, groundAt(p.x, p.z) + p.h + STEP_UP);
        assert.ok(!hit, `${o.kind} at ${o.x},${o.z} from ${k}: ${p.x.toFixed(2)},${p.z.toFixed(2)}`);
        assert.ok(!walls(p, homeAt(p.x, p.z) ? INDOORS : .45), `wall near ${o.kind}`);
      } /* up a porch and in at an open door you are as wide as the rooms allow */
      tries++;
    }
  assert.ok(tries > 2500, `${tries} runs`);
});

test('walking into a wall at a slant slides along it instead of sticking', () => {
  const g = fresh(),
    p = g.state.player,
    b = BUILDINGS.find((h) => h.x1 - h.x0 > 20);
  Object.assign(p, { x: b.x0 + 5, z: b.z1 + 1, vx: 0, vz: 0, car: null });
  const x0 = p.x;
  for (let s = 0; s < 60; s++) g.walk(1 / 30, { x: .7, z: -.7 });
  assert.ok(p.x - x0 > 2.5 * .7 * .8, `moved ${(p.x - x0).toFixed(2)} m along`);
  assert.ok(p.z >= b.z1 + .44, 'stayed out of the wall');
});

test('every door, corner, alley and the speaking step can be walked to from your room', () => {
  const S = .3,
    nx = Math.ceil(WIDTH / S),
    nz = Math.ceil(SHORE / S),
    seen = new Uint8Array(nx * nz),
    ok = (i, j) => {
      const p = { x: i * S, z: j * S },
        q = { ...p };
      collide(q, .45, groundAt(p.x, p.z));
      return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6;
    };
  const free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = ok(i, j) ? 1 : 0;
  const near = (p) => {
    let best = -1,
      d = 9;
    for (let j = Math.floor(p.z / S) - 4; j <= Math.floor(p.z / S) + 4; j++)
      for (let i = Math.floor(p.x / S) - 4; i <= Math.floor(p.x / S) + 4; i++)
        if (i >= 0 && j >= 0 && i < nx && j < nz && free[j * nx + i] && Math.hypot(i * S - p.x, j * S - p.z) < d) {
          d = Math.hypot(i * S - p.x, j * S - p.z);
          best = j * nx + i;
        }
    return best;
  };
  const start = near(DOORS.home),
    list = [start];
  seen[start] = 1;
  while (list.length) {
    const c = list.pop(),
      i = c % nx,
      j = (c - i) / nx;
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const u = i + a,
        v = j + b,
        k = v * nx + u;
      if (u >= 0 && v >= 0 && u < nx && v < nz && free[k] && !seen[k]) {
        seen[k] = 1;
        list.push(k);
      }
    }
  }
  const reach = (p, what) => {
    const k = near(p);
    assert.ok(k >= 0 && seen[k], `${what} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
  };
  for (const [id, d] of Object.entries(DOORS)) reach(d, `door of ${id}`);
  NODES.forEach((n, k) => reach(n, `corner ${k}`));
  reach(STEP_AT, 'the speaking step');
  const terrace = (b) => b.kind !== 'detached' && b.kind !== 'garage'; // uptown has drives and garages between its houses, not alleys
  for (const b of BUILDINGS)
    for (const c of BUILDINGS)
      if (c !== b && terrace(b) && terrace(c) && Math.abs(c.z0 - b.z0) < .1 && c.x0 - b.x1 > 3 && c.x0 - b.x1 < 5)
        reach({ x: (b.x1 + c.x0) / 2, z: (b.z0 + b.z1) / 2 }, 'an alley');
  for (const h of BUILDINGS.filter((q) => q.kind === 'detached')) {
    const n = h.front === 'n',
      cx = (h.x0 + h.x1) / 2;
    reach({ x: cx, z: n ? h.yard.z0 + 1 : h.yard.z1 - 1 }, `the path up to number ${h.num}`);
    reach({ x: (h.drive.x0 + h.drive.x1) / 2, z: n ? h.z0 - 1.5 : h.z1 + 1.5 }, `the drive of number ${h.num}`);
  }
  const g = blockRect(...PLACES.lantern.at);
  reach({ x: (g.x0 + g.x1) / 2 - 8, z: (g.z0 + g.z1) / 2 - 8 }, 'the lawn in the gardens');
});

test('a car at full speed does not pass through a lamp post, and stops at it', () => {
  const g = new Game(4),
    s = g.state,
    p = s.player,
    lamp = SOLIDS.filter((o) => o.kind === 'lamp').find((o) => o.z < 200 && o.x > 40);
  const c = s.cars[0];
  s.traffic = [];
  s.cars = [c];
  Object.assign(c, { x: lamp.x, z: lamp.z - 14, a: 0, v: 21 });
  p.car = c.id;
  for (let k = 0; k < 40; k++) {
    g.drive(1 / 30, { z: -1 });
    for (const [o, r] of rounds(c))
      assert.ok(!(overlap({ x: c.x + Math.sin(c.a) * o, z: c.z + Math.cos(c.a) * o }, r, lamp)?.depth > .05), `step ${k}`);
  } // the rounds of this kind of car
  assert.ok(c.z < lamp.z, 'it is still in front of the lamp');
});

test('you are pushed out of a parked car body, which is long and narrow', () => {
  const g = new Game(4),
    s = g.state,
    p = s.player,
    c = s.cars[0];
  s.traffic = [];
  s.cars = [c];
  Object.assign(c, { x: 100, z: 100, a: 0, v: 0 });
  p.car = null;
  const { w, d } = half(c),
    box = { x: 100, z: 100, c: 1, s: 0, w, d }; // the body of this kind of car
  for (const [x, z] of [
    [100 + w * .8, 100],
    [100, 100 + d * .8],
    [100 - w * .7, 100 - d * .8],
  ]) {
    Object.assign(p, { x, z, vx: 0, vz: 0 });
    g.walk(1 / 30, {});
    assert.ok(!overlap(p, .45, box) || overlap(p, .45, box).depth < .02, `${x},${z}`);
  }
  Object.assign(p, { x: 100 + w + .6, z: 100, vx: 0, vz: 0 });
  g.walk(1 / 30, {});
  assert.ok(Math.abs(p.x - (100 + w + .6)) < .01, 'alongside but clear: not pushed');
});

test('a jump clears something low, which stops you when you only run at it', () => {
  const clear = (p) => !walls(p, .45) && !inside(p, .45),
    ok = (o, k) => {
      const x = Math.sin(o.a) * k,
        z = Math.cos(o.a) * k;
      return clear({ x: o.x - x * 1.8, z: o.z - z * 1.8 }) && clear({ x: o.x + x * 1.8, z: o.z + z * 1.8 });
    };
  const low = SOLIDS.find((o) => o.r === undefined && o.top - groundAt(o.x, o.z) < .6 && o.w > .4 && o.d < .7 && ok(o, 1));
  assert.ok(low, 'there is something low standing free');
  const x = Math.sin(low.a),
    z = Math.cos(low.a);
  const run = (jump) => {
    const g = fresh(),
      p = g.state.player;
    Object.assign(p, { x: low.x - x * 1.8, z: low.z - z * 1.8, vx: x * 6.6, vz: z * 6.6, h: 0, vy: 0 });
    let crossed = false;
    for (let s = 0; s < 45; s++) {
      const ahead = (low.x - p.x) * x + (low.z - p.z) * z - low.d - .45;
      g.walk(1 / 30, { x, z, run: true, jump: jump && ahead < 1 });
      if ((p.x - low.x) * x + (p.z - low.z) * z > low.d + .45 && Math.abs((p.x - low.x) * z - (p.z - low.z) * x) < low.w)
        crossed = true;
    }
    return crossed;
  };
  assert.equal(run(false), false, `ran through the ${low.kind}`);
  assert.equal(run(true), true, `could not jump the ${low.kind}`);
});
