// Townspeople and their cars: a driver who pulls in to the kerb near somewhere to go gets out, walks there (a shop or public
// door, a front door, a post box, a market stall), comes back, gets in and drives off. Take the car meanwhile and it is theft
// without a struggle, and the driver takes it in their own way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { NX, NZ, PITCH, inWall } from '../src/core/city.js';
import { DIR, arms, KERB_LANE } from '../src/core/roads.js';
import { HANDLING } from '../src/core/fleet.js';
import { PUMPS } from '../src/core/fuel.js';
import { destination, driverOut } from '../src/core/motorists.js';

const STEP = 1 / 10;
/** Runs the town till a driver is out on an errand in `phase`, watching every errand on the way. */
function until(g, phase, max = 9000, seen = new Map()) {
  const s = g.state;
  for (let k = 0; k < max; k++) {
    g.update(STEP, {});
    g.drain();
    for (const m of s.motorists ?? [])
      if (m.errand) {
        const t = s.traffic.find((c) => c.id === m.car),
          e = seen.get(m.id) ?? {
            what: m.errand.what,
            phases: [],
            car: t && { x: t.x, z: t.z },
            moved: 0,
            far: 0,
            walls: 0,
            pump: 99,
            park: t?.fill?.at === 2,
          }; // 2: the car park, from where they walk to the shops over the road
        if (e.phases.at(-1) !== m.phase) e.phases.push(m.phase);
        if (t) {
          e.moved = Math.max(e.moved, Math.hypot(t.x - e.car.x, t.z - e.car.z));
          e.far = Math.max(e.far, Math.hypot(m.x - t.x, m.z - t.z));
        }
        e.pump = Math.min(e.pump, ...PUMPS.map((o) => Math.hypot(o.x - m.x, o.z - m.z)));
        if (inWall({ x: m.x, z: m.z }, .1)) e.walls++;
        seen.set(m.id, e);
        if (m.phase === phase) return { m, t, seen };
      }
  }
  return { seen };
}

test("somewhere to go: a share of the town's kerbs, and every way there is clear of walls and fences", () => {
  const H = HANDLING.saloon;
  let roads = 0,
    spots = 0;
  const kinds = new Set();
  for (let i = 0; i <= NX; i++)
    for (let j = 0; j <= NZ; j++)
      for (let d = 0; d < 4; d++) {
        if (!arms(i, j)[d]) continue;
        roads++;
        const [dx, dz] = DIR[d];
        for (let q = 0; q < 7; q++) {
          const at = 12 + q * 3.2,
            x = i * PITCH + 6 + dx * at - dz * KERB_LANE,
            z = j * PITCH + 6 + dz * at + dx * KERB_LANE,
            go = destination({ x, z, a: Math.atan2(dx, dz) }, H, .5);
          if (go) {
            spots++;
            kinds.add(go.what);
            assert.ok(
              !inWall(go.stand, .05),
              `${go.what} at ${go.stand.x.toFixed(1)},${go.stand.z.toFixed(1)} stands in a wall`,
            );
            break;
          }
        }
      }
  assert.ok(spots >= 50, `${spots} of ${roads} streets`);
  assert.ok(kinds.size >= 3, [...kinds].join());
});

test('a driver gets out, walks there and back, gets in, and the car only leaves once they are in', () => {
  const g = new Game(5),
    s = g.state;
  s.player.hidden = true;
  const seen = new Map();
  for (let k = 0; k < 40 && [...seen.values()].filter((e) => e.phases.includes('board')).length < 3; k++)
    until(g, null, 300, seen);
  const AT_PUMP = [1.2, 3]; // they fill the car where it stands: beside it, at the pump
  const done = [...seen.values()].filter((e) => e.phases[0] === 'alight' && e.phases.includes('board'));
  assert.ok(done.length >= 3, `only ${done.length} errands in 20 minutes`);
  for (const e of done) {
    assert.deepEqual(e.phases, ['alight', 'go', 'shop', 'back', 'board'], e.what);
    assert.ok(e.moved < .3, `the ${e.what} car crept ${e.moved.toFixed(2)} m with nobody in it`);
    const [least, most] = e.what === 'pump' ? AT_PUMP : [2.5, e.park ? 60 : 26];
    assert.ok(e.far > least, `${e.what}: only ${e.far.toFixed(1)} m from the car`);
    assert.ok(e.far < most, `${e.what}: ${e.far.toFixed(1)} m from the car`);
    if (e.what === 'pump') assert.ok(e.pump < 1.2, `filled up ${e.pump.toFixed(1)} m from any pump`);
    assert.equal(e.walls, 0, `${e.what}: in a wall`);
  }
});

test('while they are away the car can be taken without a pull-out: theft, and the driver sees it go', () => {
  const g = new Game(5),
    s = g.state;
  s.player.hidden = true;
  const { m, t } = until(g, 'shop');
  assert.ok(m, 'no errand reached the shop');
  Object.assign(s.player, {
    hidden: false,
    x: t.x + Math.cos(t.a) * 2.3,
    z: t.z - Math.sin(t.a) * 2.3,
    a: t.a - Math.PI / 2,
    car: null,
    vx: 0,
    vz: 0,
  });
  g.update(STEP, {});
  assert.equal(driverOut(g, t), 'away');
  const a = g.actions().find((x) => x.id === `jack:${t.id}`);
  assert.ok(
    a,
    g
      .actions()
      .map((x) => x.id)
      .join(),
  );
  assert.match(a.label, /driver is away/);
  assert.ok(a.crime);
  const facts = s.nextFact,
    motorists = s.motorists.length;
  assert.ok(g.act(a.id));
  for (let k = 0; k < 40 && s.player.board; k++) g.update(STEP, {});
  assert.ok(s.player.car && !s.player.board, 'in the seat');
  assert.equal(s.motorists.length, motorists, 'nobody new hauled out');
  assert.ok(s.nextFact > facts, 'a theft on record');
  assert.equal(m.errand, null);
  assert.ok(['shout', 'flee', 'report', 'away'].includes(m.phase), m.phase);
  assert.ok(s.facts[m.fact], 'the driver knows what happened');
});

test('while they are at the door, half in and half out, there is nothing to take', () => {
  const g = new Game(5),
    s = g.state;
  s.player.hidden = true;
  const { t } = until(g, 'alight');
  assert.ok(t);
  Object.assign(s.player, { hidden: false, x: t.x - Math.cos(t.a) * 2.3, z: t.z + Math.sin(t.a) * 2.3, car: null, vx: 0, vz: 0 });
  g.update(STEP, {});
  assert.equal(driverOut(g, t), 'door');
  assert.ok(!g.actions().some((x) => x.id === `jack:${t.id}`));
  assert.equal(g.act(`jack:${t.id}`), false);
});
