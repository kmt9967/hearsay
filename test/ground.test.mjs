// Nobody ends up in the ground, or in a wall: getting out of cars at every speed, while turning, by a kerb; falls from a height,
// again and again; people knocked down by cars; and a game saved in the middle of a tumble. The drawn body is checked in
// test/browser.mjs ("back on your feet ... not sunk into the street").
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { BUILDINGS, groundAt } from '../src/core/city.js';
import { nearby, overlap } from '../src/core/solids.js';
import { support } from '../src/core/body.js';

const T = 1 / 30;
const empty = (seed = 4) => {
  const g = new Game(seed),
    s = g.state;
  s.traffic = [];
  s.t = 12 * g.HOUR;
  for (const n of Object.values(s.npcs)) n.inside = true;
  s.gossipClock = 1e9;
  return g;
};
/** True if a body of radius r at (x, z) stands inside a house or a solid prop. */
const buried = (q, r = .3) =>
  BUILDINGS.some((b) => q.x > b.x0 - r + .02 && q.x < b.x1 + r - .02 && q.z > b.z0 - r + .02 && q.z < b.z1 + r - .02) ||
  [...nearby(q.x, q.z, r)].some((o) => {
    const v = overlap({ x: q.x, z: q.z }, r - .05, o);
    return v && (o.top ?? 9) > (q.h ?? 0) + groundAt(q.x, q.z) + .05;
  });

/** Drives the van at speed v (turning with `steer`), gets out, and plays on until the body is still. Checks every step. */
function bail(v, { steer = 0, at = { x: 48.5, z: 14, a: 0 }, seed = 4 } = {}) {
  const g = empty(seed),
    s = g.state,
    p = s.player,
    c = g.car('van');
  s.cars = [c];
  Object.assign(c, { ...at, v, u: 0, damage: 0 });
  Object.assign(p, { car: 'van', x: c.x, z: c.z, board: null });
  for (let i = 0; i < 6; i++) g.update(T, { x: steer, z: v ? -1 : 0 });
  g.act('exit');
  let low = 0,
    inWall = 0,
    n = 0;
  for (
    let i = 0;
    i < 30 * 12 && (n < 30 || p.move || p.board || Math.hypot(p.vx, p.vz) > .05 || p.h > support(p) + .01);
    i++, n++
  ) {
    g.update(T, {});
    low = Math.min(low, p.h - support(p));
    if (buried(p)) inWall++;
  }
  return { g, p, low, inWall, rest: p.h - support(p), hp: p.hp ?? 100, steps: n };
}

test('getting out still, or jumping out at 4, 9, 16 and 24 m/s, never leaves you below the street or in a wall', () => {
  for (const v of [0, 4, 9, 16, 24]) {
    const r = bail(v);
    assert.ok(r.low > -1e-6, `at ${v} m/s the feet went ${(-r.low * 100).toFixed(1)} cm under the ground`);
    assert.equal(r.inWall, 0, `at ${v} m/s inside a wall or a prop for ${r.inWall} steps`);
    assert.ok(Math.abs(r.rest) < .01, `at ${v} m/s came to rest ${r.rest.toFixed(3)} m off the ground`);
    assert.ok(!r.p.move && !r.p.car, `at ${v} m/s still ${r.p.move?.kind ?? 'in the car'}`);
  }
});

test('jumping out while turning hard, and out over a raised kerb, lands you on the ground you end up on', () => {
  for (const steer of [-1, 1]) {
    const r = bail(14, { steer });
    assert.ok(
      r.low > -1e-6 && r.inWall === 0 && Math.abs(r.rest) < .01,
      `turning ${steer}: low ${r.low}, wall ${r.inWall}, rest ${r.rest}`,
    );
  }
  const kerb = bail(12, { at: { x: 48.5, z: 30, a: .5 } }); // heading across the road and up on to the pavement
  assert.ok(
    kerb.low > -1e-6 && kerb.inWall === 0 && Math.abs(kerb.rest) < .01,
    `kerb: low ${kerb.low}, wall ${kerb.inWall}, rest ${kerb.rest}`,
  );
});

test('falling from a height again and again: every landing on the ground, every recovery on your feet', () => {
  const g = empty(),
    p = g.state.player;
  let hp = 100;
  for (let k = 0; k < 6; k++) {
    Object.assign(p, { x: 60, z: 88.5, h: 1.5 + k, vy: 0, vx: k % 2 ? 4 : 0, vz: 0, move: null, hp: Math.max(hp, 60) });
    hp = p.hp;
    let low = 0;
    for (let i = 0; i < 30 * 8; i++) {
      g.update(T, {});
      low = Math.min(low, p.h - support(p));
    }
    assert.ok(low > -1e-6, `fall ${k}: ${low}`);
    assert.ok(Math.abs(p.h - support(p)) < .01 && !p.move, `fall ${k}: not back on the ground (${p.h}, ${p.move?.kind})`);
    assert.ok(!buried(p), `fall ${k}: in a wall`);
  }
});

test('people knocked down by a car fall in the street and get up there, not inside a wall', () => {
  const g = empty(),
    s = g.state,
    p = s.player,
    c = g.car('van');
  s.cars = [c];
  for (const [id, v] of [
    ['odile', 9],
    ['juno', 14],
    ['mercy', 20],
  ]) {
    const n = s.npcs[id];
    Object.assign(n, { x: 48.5, z: 40, inside: false, down: 0, path: null, goal: null, chat: 30 });
    Object.assign(c, { x: 48.5, z: 30, a: 0, v, u: 0, damage: 0 });
    Object.assign(p, { car: 'van', x: c.x, z: c.z, board: null, move: null });
    let hit = false;
    for (let i = 0; i < 30 * 3 && !hit; i++) {
      g.update(T, { z: -1 });
      hit = n.down > 0;
    }
    assert.ok(hit, `${id} was not struck at ${v} m/s`);
    p.car = null;
    c.v = 0;
    for (let i = 0; i < 30 * 8; i++) {
      g.update(T, {});
      assert.ok(!buried(n), `${id} inside a wall or a prop`);
    }
    assert.ok(!(n.down > 0), `${id} still down`);
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.z));
  }
});

test('a game saved in the middle of a tumble loads and lands the same, on the ground', () => {
  const r = bail(18),
    g0 = empty(),
    p0 = g0.state.player,
    c0 = g0.car('van');
  g0.state.cars = [c0];
  Object.assign(c0, { x: 48.5, z: 14, a: 0, v: 18, u: 0 });
  Object.assign(p0, { car: 'van', x: c0.x, z: c0.z, board: null });
  for (let i = 0; i < 6; i++) g0.update(T, { z: -1 });
  g0.act('exit');
  for (let i = 0; i < 12; i++) g0.update(T, {});
  assert.ok(p0.move || p0.h > 0, 'not in the air or tumbling when saved');
  const g1 = new Game(4, JSON.parse(JSON.stringify(g0.state))),
    p1 = g1.state.player;
  let low = 0;
  for (let i = 0; i < 30 * 10; i++) {
    g0.update(T, {});
    g1.update(T, {});
    low = Math.min(low, p1.h - support(p1));
  }
  assert.ok(low > -1e-6, `loaded game went ${low} under`);
  assert.ok(
    Math.abs(p1.x - p0.x) < 1e-6 && Math.abs(p1.z - p0.z) < 1e-6 && Math.abs(p1.h - p0.h) < 1e-6,
    'the loaded game landed somewhere else',
  );
  assert.ok(Math.abs(p1.h - support(p1)) < .01 && !p1.move, 'not back on the ground');
  assert.ok(r.low > -1e-6);
});
