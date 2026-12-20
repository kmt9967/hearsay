// Cars: how each kind drives, where knocks land, getting in by the door, and what the town makes of a smash.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { BUILDINGS } from '../src/core/city.js';
import { HANDLING, kindOf, dent, harm, handling } from '../src/core/fleet.js';

const T = 1 / 30,
  LANE = { x: 48.5, z: 14 };
const empty = (seed = 4) => {
  const g = new Game(seed),
    s = g.state;
  s.traffic = [];
  s.t = 12 * g.HOUR;
  for (const n of Object.values(s.npcs)) n.inside = true;
  s.gossipClock = 1e9;
  return g;
};
/** Puts you at the wheel of a car of this kind on the long empty road, already sat. */
const at = (g, kind) => {
  const s = g.state,
    c = s.cars.find((q) => kindOf(q) === kind);
  s.cars = [c];
  Object.assign(c, { x: LANE.x, z: LANE.z, a: 0, v: 0, u: 0, damage: 0, dents: [0, 0, 0, 0] });
  Object.assign(s.player, { car: c.id, x: c.x, z: c.z, board: null });
  return c;
};
const sprint = (kind, secs, damage = 0) => {
  const g = empty(),
    c = at(g, kind);
  c.damage = damage;
  for (let i = 0; i < secs / T; i++) g.drive(T, { z: -1 });
  return c.v;
};

test('every kind of car in town has its own handling, and they differ', () => {
  const kinds = new Set(new Game(4).state.cars.map(kindOf));
  assert.ok(kinds.size >= 12, `${kinds.size} kinds parked about`);
  for (const k of kinds) assert.ok(HANDLING[k], `no handling for ${k}`);
  const muscle = sprint('muscle', 4),
    truck = sprint('boxtruck', 4),
    hatch = sprint('hatch', 4);
  assert.ok(
    muscle > hatch && hatch > truck,
    `after 4 s: muscle ${muscle.toFixed(1)}, hatch ${hatch.toFixed(1)}, box truck ${truck.toFixed(1)}`,
  );
  const truckTop = sprint('boxtruck', 12),
    cruiser = sprint('cruiser', 5);
  assert.ok(
    truckTop <= HANDLING.boxtruck.top + .01 && cruiser > HANDLING.boxtruck.top + 3,
    `top speeds: box truck ${truckTop.toFixed(1)}, cruiser ${cruiser.toFixed(1)}`,
  );
});

test('braking hard stops sooner than rolling to a stop, and the handbrake slides the back out in a turn', () => {
  const stop = (input) => {
    const g = empty(),
      c = at(g, 'sedan');
    c.v = 18;
    const z0 = c.z;
    for (let i = 0; i < 900 && c.v > .05; i++) g.drive(T, input);
    return c.z - z0;
  };
  const brakes = stop({ z: 1 }),
    coast = stop({});
  assert.ok(brakes < 30 && coast > brakes * 2.5, `braking ${brakes.toFixed(1)} m, coasting ${coast.toFixed(1)} m`);
  const slide = (brake) => {
    const g = empty(),
      c = at(g, 'sedan');
    c.v = 16;
    let most = 0;
    for (let i = 0; i < 45; i++) {
      g.drive(T, { x: 1, z: -.3, brake });
      most = Math.max(most, Math.abs(c.u));
    }
    return most;
  };
  const grip = slide(false),
    drift = slide(true);
  assert.ok(drift > 2.2 && drift > grip * 2, `sideways: ${grip.toFixed(2)} gripping, ${drift.toFixed(2)} on the handbrake`);
});

test('a knock lands where it struck: front, back or side, and a bump is not a crash', () => {
  const c = { id: 'p3', a: 0, damage: 0 };
  dent(c, 0, -1, 40);
  assert.ok(c.dents[0] > .5 && c.dents[1] === 0, `struck in front: ${c.dents}`);
  const d = { id: 'p3', a: 0, damage: 0 };
  dent(d, -1, 0, 30); // pushed toward -x: struck on the left (driver's, +x) side assert.ok(d.dents[2] > .3 && d.dents[3] === 0, `struck on the left: ${d.dents}`);
  assert.equal(harm(c, 2), 0, 'a nudge does no damage');
  assert.ok(harm(c, 20) > 30 * harm(c, 4), 'a fast crash does far more than a slow one');
  assert.ok(harm({ id: 'p10' }, 15) < harm({ id: 'p18' }, 15), 'the box truck takes less than the little hatch');
});

test('driving into a wall: the car stops at it, is dented in front, and a wreck will not go', () => {
  const g = empty(),
    s = g.state,
    c = at(g, 'sedan'),
    wall = BUILDINGS.find((b) => b.x0 < LANE.x + 30 && b.x1 > LANE.x + 30 && b.z0 > 20);
  Object.assign(c, { x: LANE.x + 30, z: wall.z0 - 12, a: 0, v: 17 });
  Object.assign(s.player, { x: c.x, z: c.z });
  s.events = [];
  for (let i = 0; i < 60; i++) g.drive(T, { z: -1 });
  assert.ok(c.z < wall.z0, 'did not pass into the building');
  assert.ok(c.dents[0] > .3 && c.dents[0] >= c.dents[1], `front dented: ${c.dents}`);
  assert.ok(
    g.drain().some((e) => e.type === 'crash' && e.mine),
    'a crash was heard',
  );
  c.damage = 100;
  Object.assign(c, { z: LANE.z, x: LANE.x, v: 0 });
  for (let i = 0; i < 60; i++) g.drive(T, { z: -1 });
  assert.equal(c.v, 0, 'a wrecked car will not drive');
  assert.ok(handling(c).dead);
  c.damage = 60;
  assert.ok(handling(c).top < HANDLING.sedan.top, 'a damaged one is slower');
});

test('getting in takes time: walk to the door, open it, sit, shut it; the car will not move until then', () => {
  const g = empty(),
    s = g.state,
    p = s.player,
    c = s.cars.find((q) => q.id === 'van');
  s.cars = [c];
  Object.assign(c, { x: LANE.x, z: LANE.z + 20, a: 0, v: 0, damage: 0 });
  Object.assign(p, { x: c.x + 3, z: c.z, car: null });
  s.events = [];
  assert.ok(g.act('car:van'));
  assert.equal(p.car, 'van');
  assert.ok(p.board && p.board.side === 1, "the driver's door");
  const z0 = c.z;
  let sat = 0;
  for (let i = 0; i < 150; i++) {
    g.update(T, { z: -1 });
    if (!p.board && !sat) sat = i * T;
  }
  const evs = g.drain().map((e) => (e.type === 'door' ? `door:${e.open}` : e.type));
  assert.ok(
    evs.indexOf('door:true') < evs.indexOf('door:false') && evs.indexOf('door:false') < evs.indexOf('seated'),
    evs.filter((e) => /door|seated/.test(e)).join(' '),
  );
  assert.ok(sat > 1.8 && sat < 4, `sat after ${sat.toFixed(1)} s`);
  assert.ok(c.z > z0 + 2, 'and then it drives');
});

test("a wall against the driver's door: you get in by the passenger's and climb across; walled in both sides, you cannot", () => {
  const g = empty(),
    s = g.state,
    p = s.player,
    c = s.cars.find((q) => q.id === 'van'),
    b = BUILDINGS.find(
      (h) =>
        h.x1 - h.x0 > 20 && !BUILDINGS.some((o) => o !== h && o.z0 > h.z1 - .1 && o.z0 < h.z1 + 6 && o.x0 < h.x1 && o.x1 > h.x0),
    );
  s.cars = s.cars.filter((q) => q === c || Math.hypot(q.x - (b.x0 + b.x1) / 2, q.z - b.z1) > 12);
  Object.assign(c, { x: (b.x0 + b.x1) / 2, z: b.z1 + 1.15, a: Math.PI / 2, v: 0 });
  Object.assign(p, { x: c.x, z: c.z + 3, car: null }); // facing +x, the driver's side (its local +x) is toward the wall
  assert.ok(g.act('car:van'));
  assert.equal(p.board.side, -1, 'by the passenger door');
  assert.ok(p.board.len > 3, 'climbing over takes longer');
  for (let i = 0; i < 150 && p.board; i++) g.update(T, {});
  assert.equal(p.board, null);
  g.act('exit');
  for (let i = 0; i < 60 && p.board; i++) g.update(T, {});
  p.car = null;
  p.x = c.x;
  p.z = c.z + 3;
  const other = s.cars.find((q) => q.id !== 'van') ?? s.cars[0];
  if (other !== c) {
    Object.assign(other, { x: c.x, z: b.z1 + 3.3, a: Math.PI / 2, v: 0 });
    p.z = c.z + 1.6;
    p.x = c.x + 3.2;
    assert.equal(g.act('car:van'), false, 'no room by either door');
  }
});

test("smashing into somebody's car: they hold it against you, and people who saw talk about it", () => {
  const g = empty(),
    s = g.state,
    p = s.player,
    c = s.cars.find((q) => q.id === 'van'),
    theirs = s.cars.find((q) => s.minds[q.owner]);
  s.cars = [c, theirs];
  Object.assign(theirs, { x: LANE.x, z: LANE.z + 40, a: 0, v: 0, damage: 0 });
  Object.assign(c, { x: LANE.x, z: LANE.z, a: 0, v: 18, damage: 0 });
  Object.assign(p, { car: 'van', x: c.x, z: c.z, board: null });
  const was = s.minds[theirs.owner].favour;
  for (let i = 0; i < 120; i++) g.drive(T, { z: -1 });
  assert.ok(theirs.damage > 0 && c.damage > 0, 'both cars took it');
  assert.ok(s.minds[theirs.owner].favour < was, `${theirs.owner} thinks less of you`);
  const gentle = empty(),
    q = gentle.state,
    v = q.cars.find((x) => x.id === 'van'),
    t2 = q.cars.find((x) => q.minds[x.owner]);
  q.cars = [v, t2];
  Object.assign(t2, { x: LANE.x, z: LANE.z + 8, a: 0, v: 0, damage: 0 });
  Object.assign(v, { x: LANE.x, z: LANE.z, a: 0, v: 3, damage: 0 });
  Object.assign(q.player, { car: 'van', x: v.x, z: v.z, board: null });
  const fav = q.minds[t2.owner].favour;
  for (let i = 0; i < 90; i++) gentle.drive(T, { z: -.2 });
  assert.equal(q.minds[t2.owner].favour, fav, 'a bump at walking pace is forgiven');
  assert.ok(t2.damage < 3);
});

test('Bram mends a damaged car for money', () => {
  const g = empty(),
    s = g.state,
    p = s.player,
    c = s.cars.find((q) => q.id === 'van'),
    door = { x: 72, z: 221 };
  Object.assign(c, { x: door.x, z: door.z + 2, damage: 50, dents: [.6, 0, .2, 0] });
  Object.assign(p, { x: door.x, z: door.z + 1, car: null });
  s.money = 100;
  const a = g.actions().find((q) => q.id === 'mend:van');
  assert.ok(a, 'offered at the garage');
  assert.ok(g.act('mend:van'));
  assert.equal(c.damage, 0);
  assert.deepEqual(c.dents, [0, 0, 0, 0]);
  assert.equal(s.money, 100 - 35);
});

test('a hard knock on a side bends that front wheel: slower, and it pulls; a hard knock at an end tears the bumper off', () => {
  const c = { kind: 'sedan', a: 0, damage: 0 };
  dent(c, -1, 0, 30);
  assert.equal(c.bent ?? null, null, 'bent by a scrape');
  dent(c, -1, 0, 30);
  assert.equal(c.bent, 'l');
  const h = handling(c),
    clean = handling({ kind: 'sedan', damage: c.damage });
  assert.ok(h.top < clean.top && h.pull > 0, 'a bent wheel changes nothing');
  const e = { kind: 'sedan', a: 0, damage: 0 };
  dent(e, 0, -1, 40);
  assert.ok(!(e.lost ?? []).length, 'lost at .57');
  dent(e, 0, -1, 30);
  assert.deepEqual(e.lost, ['front']);
  // Drive straight with the wheel bent: the car drifts off to one side, more than a true one does.
  const drift = (bent) => {
    const g = new Game(3),
      s = g.state,
      v = g.car('van');
    s.traffic = [];
    Object.assign(v, { x: 40, z: 45, a: 0, v: 8, u: 0, bent });
    Object.assign(s.player, { car: 'van', x: 40, z: 45, board: null });
    for (let k = 0; k < 40; k++) g.update(1 / 30, { z: -1 });
    return Math.abs(v.a);
  };
  assert.ok(drift('l') > drift(null) + .05, 'no pull');
});

test('a torn-off bumper lies on the road where it came off, is saved, and Bram mends it all', async () => {
  const g = new Game(4),
    s = g.state,
    v = g.car('van'),
    w = BUILDINGS.find((b) => b.z0 > 40 && b.x1 - b.x0 > 20);
  s.traffic = [];
  Object.assign(v, { x: (w.x0 + w.x1) / 2, z: w.z0 - 9, a: 0, v: 22, u: 0, dents: [.8, 0, 0, 0], damage: 40 });
  Object.assign(s.player, { car: 'van', x: v.x, z: v.z, board: null });
  for (let k = 0; k < 40; k++) g.update(1 / 30, { z: -1 });
  assert.ok((v.lost ?? []).includes('front'), `bumper still on (${v.dents})`);
  const d = (s.debris ?? [])[0];
  assert.ok(d && d.kind === 'bumper', 'no bumper on the road');
  assert.ok(Math.hypot(d.x - v.x, d.z - v.z) < 6, 'it fell far from the car');
  assert.ok(g.events.some((e) => e.type === 'bumper'));
  const back = Game.load(g.save());
  assert.deepEqual(back.state.debris, s.debris);
  assert.deepEqual(back.car('van').lost, v.lost);
  const { DOORS } = await import('../src/core/city.js');
  s.money = 200;
  Object.assign(v, { x: DOORS.garage.x + 4, z: DOORS.garage.z + 3, v: 0, u: 0 });
  Object.assign(s.player, { car: null, x: DOORS.garage.x, z: DOORS.garage.z, board: null });
  assert.ok(
    g.actions().some((a) => a.id === 'mend:van'),
    'Bram offers nothing',
  );
  g.act('mend:van');
  assert.equal(v.bent ?? null, null);
  assert.deepEqual(v.lost, []);
  assert.deepEqual(v.dents, [0, 0, 0, 0]);
});
