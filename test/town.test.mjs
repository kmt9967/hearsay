// The town's layout: uptown's detached houses in their yards, the courthouse, fire station, filling station, car dealer and
// car park; that you can walk up a garden path but not through a fence, and buy a car or steal one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import {
  BUILDINGS,
  LANDMARK,
  LOT_CARS,
  blockRect,
  collide,
  inWall,
  route,
  DOORS,
  groundAt,
  OLD_NX,
  PITCH,
  NX,
  NZ,
  ROAD,
  BLOCK,
} from '../src/core/city.js';
import { SOLIDS } from '../src/core/solids.js';
import { readFileSync } from 'node:fs';
import { BAKED } from '../src/render/materials.js';
import { LAMPS } from '../src/render/town.js';
import sharp from 'sharp';

const STEP = 1 / 30;
const houses = BUILDINGS.filter((b) => b.kind === 'detached'),
  garages = BUILDINGS.filter((b) => b.kind === 'garage');

test('uptown: forty detached houses, each in its own yard with a drive, a garage and a number of its own', () => {
  assert.equal(houses.length, 40);
  assert.equal(garages.length, 40);
  assert.equal(new Set(houses.map((h) => h.num)).size, 40, 'house numbers repeat');
  for (const h of houses) {
    const g = garages.find(
      (q) => q.front === h.front && q.x0 > h.drive.x0 && q.x1 < h.drive.x1 && Math.abs((q.z0 + q.z1) / 2 - (h.z0 + h.z1) / 2) < 3,
    );
    assert.ok(g, `house ${h.num} has no garage at the end of its drive`);
    assert.ok(
      h.drive.x1 <= h.yard.x1 && h.drive.x0 >= h.yard.x0 && (h.drive.x1 <= h.x0 || h.drive.x0 >= h.x1),
      `house ${h.num}: the drive runs through the house`,
    );
    assert.ok(h.yard.z1 - h.yard.z0 >= 4.9, `house ${h.num}: no front yard`);
  }
  for (const a of BUILDINGS)
    for (const b of BUILDINGS)
      if (a !== b)
        assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.z1 <= b.z0 || b.z1 <= a.z0, `buildings overlap at ${a.x0}, ${a.z0}`);
});

test('a picket fence is solid, but the gate onto the garden path and the drive are open', () => {
  const h = houses[5],
    n = h.front === 'n',
    line = n ? h.yard.z0 : h.yard.z1,
    inward = n ? 1 : -1,
    cx = (h.x0 + h.x1) / 2;
  const walk = (x) => {
    const p = { x, z: line - inward * 1.2 };
    for (let k = 0; k < 60; k++) {
      p.z += inward * .08;
      collide(p, .35);
    }
    return (p.z - line) * inward;
  };
  assert.ok(walk(cx) > 1.5, 'the gate is shut');
  assert.ok(walk((h.drive.x0 + h.drive.x1) / 2) > 1.5, 'the drive is fenced off');
  const fence = h.drive.x0 < cx ? (cx + h.yard.x1) / 2 + .6 : (cx + h.yard.x0) / 2 - .6;
  assert.ok(walk(fence) < .1, `walked through the fence at ${fence.toFixed(1)}`);
  assert.ok(
    SOLIDS.filter((o) => o.kind === 'fence').every((o) => o.top - groundAt(o.x, o.z) < 1.3),
    'a fence too tall to vault',
  ); /* measured from the ground it stands on: the farm fences are up in the hills */
});

test('the courthouse, fire station, filling station, car dealer and car park stand where the plan says', () => {
  for (const kind of ['court', 'fire', 'kiosk', 'showroom'])
    assert.ok(
      BUILDINGS.some((b) => b.kind === kind),
      kind,
    );
  assert.equal(SOLIDS.filter((o) => o.kind === 'pump' && o.x < OLD_NX * PITCH).length, 4, 'the filling station in the old town');
  assert.equal(SOLIDS.filter((o) => o.kind === 'pump' && o.x >= OLD_NX * PITCH).length, 4, 'the petrol station on the Strip');
  const lot = blockRect(
    ...Object.entries(LANDMARK)
      .find(([, v]) => v === 'lot')[0]
      .split(',')
      .map(Number),
  );
  assert.ok(
    !BUILDINGS.some((b) => b.x0 < lot.x1 && b.x1 > lot.x0 && b.z0 < lot.z1 && b.z1 > lot.z0),
    'something built on the car park',
  );
  for (const c of LOT_CARS) assert.ok(!inWall(c, 1.2), `${c.id} stands in a wall`);
  for (const id of Object.keys(DOORS)) assert.ok(route(DOORS.home, DOORS[id]).length, `no way to ${id}`);
});

/** A game with the player beside car `id`. */
function beside(id, money) {
  const g = new Game(4),
    s = g.state,
    c = g.car(id);
  s.money = money;
  Object.assign(s.player, { x: c.x, z: c.z + 3, car: null });
  return { g, s, c }; /* in front of it: the next car along is three metres off to the side */
}

test('buying a car at the dealer: paid for, yours, and no crime', () => {
  const { g, s, c } = beside('d2', 100),
    facts = Object.keys(s.facts).length;
  const buy = g.actions().find((a) => a.id === 'buy:d2');
  assert.ok(buy && !buy.off, 'no offer to buy');
  assert.match(buy.label, /hatchback \(45\)/);
  assert.ok(g.act('buy:d2'));
  assert.equal(s.money, 55);
  assert.equal(c.owner, null);
  const take = g.actions().find((a) => a.id === 'car:d2');
  assert.ok(take && !take.crime, 'driving your own car is a crime');
  g.act('car:d2');
  for (let k = 0; k < 120; k++) g.update(STEP, {});
  assert.equal(s.player.car, 'd2');
  assert.equal(Object.keys(s.facts).length, facts, 'a fact was made');
});

test('too little money: no sale; driving one off the lot anyway is theft', () => {
  const { g, s } = beside('d1', 20);
  assert.ok(g.actions().find((a) => a.id === 'buy:d1').off);
  assert.equal(g.act('buy:d1'), false);
  const take = g.actions().find((a) => a.id === 'car:d1');
  assert.ok(take.crime);
  g.act('car:d1');
  for (let k = 0; k < 400 && s.player.approach; k++) g.update(STEP, {});
  /* nothing is stolen until you are at the door */ assert.equal(s.player.car, 'd1');
  assert.ok(Object.values(s.facts).some((f) => f.kind === 'theft'));
});

test("the dealer's and car park's cars are in a new game, are added to an older save, and keep what you did to them", () => {
  const g = new Game(6);
  for (const c of LOT_CARS) assert.ok(g.car(c.id), c.id);
  const old = JSON.parse(g.save());
  old.cars = old.cars.filter((c) => !/^[dl]\d/.test(c.id));
  const b = Game.load(JSON.stringify(old));
  for (const c of LOT_CARS) assert.ok(b.car(c.id), `${c.id} missing after loading`);
  const { g: h } = beside('d0', 200);
  h.act('buy:d0');
  const back = Game.load(h.save());
  assert.equal(back.car('d0').owner, null);
  assert.equal(back.car('d0').price, 0);
});

test('sitting on a street bench, and getting up with a step', () => {
  const g = new Game(3),
    s = g.state,
    b = SOLIDS.find((o) => o.kind === 'bench'),
    x = b.x + Math.sin(b.a) * 1.2 + Math.cos(b.a) * .5,
    z = b.z + Math.cos(b.a) * 1.2 - Math.sin(b.a) * .5;
  Object.assign(s.player, { x, z, car: null });
  const sit = g.actions().find((a) => a.id.startsWith('sit:'));
  assert.ok(sit, 'no offer to sit');
  assert.ok(g.act(sit.id));
  assert.ok(s.player.sitting);
  for (let k = 0; k < 90; k++) g.update(STEP, {});
  assert.ok(s.player.sitting, 'got up by itself');
  assert.ok(g.actions().some((a) => a.id === 'stand'));
  g.update(STEP, { z: 1 });
  assert.equal(s.player.sitting, null);
  for (let k = 0; k < 30; k++) g.update(STEP, { z: 1 });
  assert.ok(!inWall(s.player, .3));
});

/** Drive the van straight at the nearest lamp post at `v` metres a second. */
function ram(v, seed = 2) {
  const g = new Game(seed),
    s = g.state,
    lamp = SOLIDS.filter((o) => o.kind === 'lamp').find(
      (l) =>
        !inWall({ x: l.x, z: l.z - 8 }, 2.5) &&
        l.z > 20 &&
        !SOLIDS.some((o) => o !== l && Math.abs(o.x - l.x) < 3 && o.z < l.z + .5 && o.z > l.z - 11),
    ),
    c = g.car('van'); /* nothing else in the run-up: a railing there turned the van aside */
  s.traffic = [];
  Object.assign(c, { x: lamp.x, z: lamp.z - 7, a: 0, v, u: 0 });
  Object.assign(s.player, { car: 'van', x: c.x, z: c.z, board: null });
  for (let k = 0; k < 45; k++) g.update(STEP, { z: v > 0 ? 1 : 0 });
  return { g, s };
}

test('driving into a lamp post at speed is seen and talked of; a slow bump is not', () => {
  const hard = ram(13);
  assert.ok(
    Object.values(hard.s.facts).some((f) => f.kind === 'kerb'),
    'a hard crash left no story',
  );
  const soft = ram(4);
  assert.ok(!Object.values(soft.s.facts).some((f) => f.kind === 'kerb'), 'a slow bump became a misdeed');
});

test('the Bell prints the roads: smashes, red lights and the rest since yesterday, counted, without names', async () => {
  const { printPaper } = await import('../src/core/paper.js'),
    g = new Game(9),
    s = g.state,
    m = s.minds.juno;
  const b = (kind) => ({ kind, who: 'player', conf: .9, sev: 1, t: s.t, hops: 1 });
  Object.assign(m.beliefs, { r1: b('smash'), r2: b('smash'), r3: b('redlight'), r4: b('kerb'), r5: { ...b('theft'), sev: 2 } });
  const issue = printPaper(g),
    line = issue.stories.find((t) => t.startsWith('On the roads'));
  assert.ok(line, issue.stories.join(' | '));
  assert.match(line, /two cars smashed/);
  assert.match(line, /a red light run/);
  assert.doesNotMatch(line, /newcomer/i);
  assert.ok(!line.includes('a car taken'), 'the lead story is counted again');
});

test("Bram's mended car goes back uptown: no crime to drive it, paid on arrival, dents come out of the pay", () => {
  const run = (harm) => {
    const g = new Game(7),
      s = g.state;
    s.t = 10 * 20;
    g.jobs.refresh();
    const offer = s.offers.find((j) => j.kind === 'motor');
    assert.ok(offer, s.offers.map((j) => j.kind).join());
    assert.ok(g.jobs.accept(offer.id));
    const c = g.car(offer.car);
    assert.ok(c && !inWall(c, 1), 'no car, or one in a wall');
    Object.assign(s.player, { x: c.x + 2, z: c.z, car: null });
    const take = g.actions().find((a) => a.id === `car:${c.id}`);
    assert.ok(take && !take.crime, 'driving the job car is theft');
    g.act(take.id);
    for (let k = 0; k < 500 && (s.player.approach || s.player.board); k++) g.update(STEP, {});
    g.update(STEP, {});
    assert.equal(s.job.stage, 'deliver');
    c.damage += harm;
    Object.assign(c, { x: offer.spot.x, z: offer.spot.z, v: 0 });
    const money = s.money;
    g.update(STEP, {});
    assert.equal(s.job, null, 'not delivered');
    assert.equal(c.owner, 'stranger');
    assert.equal(s.player.car, null);
    return s.money - money;
  };
  const clean = run(0),
    dented = run(30);
  assert.equal(clean, 45);
  assert.ok(dented < clean && dented >= 8, `paid ${dented}`);
});

test('the picture of the light was made for this town: remake it with tools/bake.mjs when the town changes', () => {
  // The bigger map once shipped with the old town's light stretched across it, which put every lamp's pool in the wrong place.
  const b = readFileSync('public/assets/light.png'),
    w = b.readUInt32BE(16),
    h = b.readUInt32BE(20),
    m = BAKED.w / w;
  assert.equal(h, Math.round((w * BAKED.d) / BAKED.w), `the picture is ${w}x${h}, the wrong shape for the town`);
  assert.ok(m < .52, `${m.toFixed(2)} m a step is too coarse`);
});

test('every street lamp lights the ground at its own foot, and few streets lie in the dark', async () => {
  const { data, info } = await sharp('public/assets/light.webp').raw().toBuffer({ resolveWithObject: true }),
    m = BAKED.w / info.width,
    lit = (x, z) => data[(Math.floor((z - BAKED.z) / m) * info.width + Math.floor((x - BAKED.x) / m)) * info.channels + 1] / 255;
  const out = LAMPS.filter(([x, z]) => lit(x, z) < .9);
  assert.deepEqual(out, [], 'run tools/bake.mjs');
  let dark = 0;
  for (let i = 0; i < NX; i++) for (let j = 0; j <= NZ; j++) if (lit(i * PITCH + ROAD + BLOCK / 2, j * PITCH + 6) < .3) dark++;
  assert.ok(dark < 20, `${dark} of ${NX * (NZ + 1)} streets are dark halfway along`);
});
