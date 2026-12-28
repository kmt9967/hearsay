// Motorcycles, the moped and bicycles: parked about town, ridden with their own rules (ride.js), thrown from in a crash.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { BUILDINGS } from '../src/core/city.js';
import { kindOf } from '../src/core/fleet.js';
import { TWO, PEDAL } from '../src/core/ride.js';

const T = 1 / 30;
/** A game with the bike's road to itself: no traffic, wardens indoors. */
function mount(id) {
  const g = new Game(11),
    s = g.state,
    c = g.car(id);
  s.traffic.length = 0;
  s.walkers = [];
  for (const n of Object.values(s.npcs)) {
    n.inside = true;
    n.path = null;
  }
  Object.assign(s.player, { x: c.x + 1.2, z: c.z + .8, car: null });
  assert.ok(g.act(`car:${id}`) !== false, `cannot get on ${id}`);
  for (let i = 0; i < 300 && (s.player.approach || s.player.board); i++) g.update(T, {});
  /* walks to it first if it is not within reach */ assert.equal(s.player.car, id);
  assert.equal(s.player.board, null);
  return { g, s, c };
}

test('six kinds of two-wheeler are parked about town, and the town bicycles are free to ride', () => {
  const g = new Game(11),
    two = g.state.cars.filter((c) => TWO.has(kindOf(c)));
  assert.ok(new Set(two.map(kindOf)).size >= 6, `${new Set(two.map(kindOf)).size} kinds`);
  for (const c of two) {
    g.state.player.x = c.x + 1.2;
    g.state.player.z = c.z + .8;
    g.state.player.car = null;
    const a = g.actions().find((x) => x.id === `car:${c.id}`);
    assert.ok(a, `no way onto ${c.id}`);
    assert.equal(!!a.crime, !PEDAL.has(kindOf(c)) || !!c.owner, `${c.id} (${kindOf(c)}): ${a.label}`);
  }
  assert.ok(two.filter((c) => PEDAL.has(kindOf(c)) && !c.owner).length >= 3, 'town bicycles free to ride');
  assert.ok(
    two.some((c) => PEDAL.has(kindOf(c)) && c.owner),
    "and somebody's own, which is theft to take",
  );
  assert.ok(
    g.state.traffic.some((c) => TWO.has(kindOf(c))),
    'none in traffic',
  );
});

test('each rides at its own pace: legs push a bicycle slowly, an engine pulls hard', () => {
  const pace = {};
  for (const id of ['k0', 'k2', 'k3', 'k5']) {
    const { g, c } = mount(id);
    c.a = Math.PI / 2;
    for (let i = 0; i < 90; i++) g.update(T, { z: -1 });
    pace[kindOf(c)] = c.v;
  }
  assert.ok(pace.bicycle > 3 && pace.bicycle < 9.5, `bicycle ${pace.bicycle.toFixed(1)}`);
  assert.ok(pace.sport > pace.scooter + 6 && pace.scooter > pace.bicycle, JSON.stringify(pace));
});

test('a two-wheeler leans into a turn by as much as the turn needs, and no more than its tyres allow', () => {
  const { g, c } = mount('k4');
  c.a = Math.PI / 2;
  g.move = (q, dt) => {
    q.x += (Math.sin(q.a) * q.v + Math.cos(q.a) * (q.u ?? 0)) * dt;
    q.z += (Math.cos(q.a) * q.v - Math.sin(q.a) * (q.u ?? 0)) * dt;
  };
  /* open ground: the riding alone */ for (let i = 0; i < 60; i++) g.update(T, { z: -1 });
  let most = 0;
  for (let i = 0; i < 25; i++) {
    g.update(T, { z: -1, x: -1 });
    most = Math.max(most, c.lean);
  }
  const balance = Math.atan((c.v * c.w) / 9.81);
  assert.ok(c.w > .3, `not turning left (${c.w})`);
  assert.ok(c.lean > .2, `upright in a turn (${c.lean})`);
  assert.ok(Math.abs(c.lean - balance) < .12, `leans ${c.lean.toFixed(2)}, balance needs ${balance.toFixed(2)}`);
  assert.ok(most < .64, `leaned ${most.toFixed(2)} rad`);
  for (let i = 0; i < 40; i++) g.update(T, { z: -1 });
  assert.ok(Math.abs(c.lean) < .08, `still leaning ${c.lean.toFixed(2)} on the straight`);
  for (let i = 0; i < 150 && c.v > .05; i++) g.update(T, { z: 1 });
  for (let i = 0; i < 10; i++) g.update(T, {});
  assert.ok(
    c.v < .3 && c.down === 1 && Math.abs(c.lean) < .05,
    `stopped: v ${c.v.toFixed(2)}, foot down ${c.down}, lean ${c.lean.toFixed(2)}`,
  );
});

test('ridden into a wall, the rider is thrown off with the speed they had, and the bike slides on and falls over', () => {
  const { g, s, c } = mount('k4'),
    b = BUILDINGS.find((q) => q.z1 - q.z0 > 10 && q.x0 > 60 && q.x0 < 300);
  Object.assign(c, { x: b.x0 - 6, z: (b.z0 + b.z1) / 2, a: Math.PI / 2, v: 9, w: 0, lean: 0 });
  Object.assign(s.player, { x: c.x, z: c.z });
  s.events = [];
  for (let i = 0; i < 90 && s.player.car; i++) g.update(T, { z: -1 });
  assert.equal(s.player.car, null, 'still riding');
  assert.ok(s.player.move || s.player.down, 'landed on their feet');
  for (let i = 0; i < 120; i++) g.update(T, {});
  assert.ok(c.fallen > 1, `the bike stands (${c.fallen})`);
  assert.equal(c.v, 0);
});
