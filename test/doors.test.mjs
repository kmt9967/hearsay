// Getting to a door and out of one: the vehicle stays solid all the way, whichever side you start from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { BUILDINGS } from '../src/core/city.js';
import { half, kindOf } from '../src/core/fleet.js';
import { isTwo } from '../src/core/ride.js';
import { DOOR, SLIDE, planExit, roomAtDoor, spotAt } from '../src/core/doors.js';

const T = 1 / 30,
  AT = { x: 48.5, z: 30, a: .6, v: 0, lv: 0, owner: null, price: 0 },
  ONE = new Map(new Game(44).state.cars.map((c) => [kindOf(c), c.id]));
/** One vehicle on an empty road, and you on one side of it (`deg` round from its nose). */
function beside(id, deg, extra = []) {
  const g = new Game(44),
    s = g.state,
    c = g.car(id),
    p = s.player;
  s.cars = [c, ...s.cars.filter((q) => extra.includes(q.id))];
  s.traffic = [];
  s.walkers = [];
  for (const n of Object.values(s.npcs)) n.inside = true;
  Object.assign(c, AT);
  const b = (deg * Math.PI) / 180,
    H = half(c),
    R = 1 / Math.max(Math.abs(Math.sin(b)) / (H.w + .75), Math.abs(Math.cos(b)) / (H.d + .75));
  Object.assign(p, { car: null, board: null, x: c.x + Math.sin(b + c.a) * R, z: c.z + Math.cos(b + c.a) * R });
  return { g, s, c, p };
}
/** How far your middle is inside the vehicle's outline (0 when you are clear of it). */
const inside = (c, p) => {
  const dx = p.x - c.x,
    dz = p.z - c.z,
    H = half(c);
  return Math.max(
    0,
    Math.min(H.w - Math.abs(dx * Math.cos(c.a) - dz * Math.sin(c.a)), H.d - Math.abs(dx * Math.sin(c.a) + dz * Math.cos(c.a))),
  );
};
const walk = ({ g, c, p }, secs = 14) => {
  let deep = 0,
    t = 0;
  for (; t < secs && !(p.car && !p.board); t += T) {
    g.update(T, {});
    if (!p.car) deep = Math.max(deep, inside(c, p));
  }
  return { deep, t };
};

test('every model, from eight sides: you go round it, never through it, and get in', () => {
  for (const [kind, id] of ONE)
    for (let deg = 0; deg < 360; deg += 45) {
      const w = beside(id, deg);
      assert.equal(w.g.enter('car', id), true, `${kind} from ${deg}`);
      const side = w.p.approach?.side ?? w.p.board.side,
        { deep, t } = walk(w);
      assert.equal(w.p.car, id, `${kind} from ${deg}: not in after ${t.toFixed(1)} s`);
      assert.equal(deep, 0, `${kind} from ${deg}: ${deep.toFixed(2)} m inside the body`);
      if (!isTwo(w.c) && !SLIDE.has(kind)) assert.equal(side, 1, `${kind}: climbed over the gear lever to drive off`);
    }
});

test('from the far side you slide across a bench, but walk round to the wheel where there are two seats', () => {
  const bench = beside(ONE.get('van'), 270);
  bench.g.enter('car', bench.c.id);
  assert.equal(bench.p.approach?.side ?? bench.p.board.side, -1);
  const seats = beside(ONE.get('sedan'), 270);
  seats.g.enter('car', seats.c.id);
  assert.equal(seats.p.approach.side, 1);
  assert.ok(seats.p.approach.way.length > 1, 'no way round');
});

test('the theft, and the car, wait until you are at the door; moving yourself calls it off', () => {
  const w = beside(ONE.get('sedan'), 270),
    { g, s, c, p } = w;
  c.owner = 'vane';
  g.enter('car', c.id);
  for (let i = 0; i < 20; i++) g.update(T, {});
  assert.equal(p.car, null);
  assert.ok(p.approach);
  assert.ok(!c.taken);
  assert.ok(
    g.actions().some((a) => a.id === 'halt'),
    'no way to call it off',
  );
  g.drain();
  g.update(T, { x: 1 });
  assert.equal(p.approach, null);
  assert.ok(g.drain().some((e) => e.type === 'halted' && e.why === 'you'));
  for (let i = 0; i < 60; i++) g.update(T, {});
  assert.equal(p.car, null);
  assert.ok(!c.taken);
  g.enter('car', c.id);
  g.act('halt');
  assert.equal(p.approach, null);
  g.enter('car', c.id);
  g.update(T, { jump: true });
  assert.equal(p.approach, null, 'a jump calls it off');
});

test('a game saved on the way to the door carries on to the same seat', () => {
  const w = beside(ONE.get('sedan'), 225);
  w.g.enter('car', w.c.id);
  for (let i = 0; i < 15; i++) w.g.update(T, {});
  assert.ok(w.p.approach);
  const h = Game.load(w.g.save());
  for (let i = 0; i < 400; i++) {
    w.g.update(T, {});
    h.update(T, {});
  }
  assert.equal(h.state.player.car, w.c.id);
  assert.equal(h.state.player.x, w.p.x);
  assert.equal(h.state.player.z, w.p.z);
});

test("a car against the driver's door: in by the bench, not at all where there are two seats", () => {
  for (const [kind, ok] of [
    ['van', true],
    ['sedan', false],
  ]) {
    const other = kind === 'van' ? ONE.get('sedan') : ONE.get('van'),
      w = beside(ONE.get(kind), 270, [other]),
      o = w.g.car(other),
      H = half(w.c),
      L = half(o),
      d = H.w + L.w + .35;
    Object.assign(o, { ...AT, x: w.c.x + Math.cos(w.c.a) * d, z: w.c.z - Math.sin(w.c.a) * d });
    assert.equal(roomAtDoor(w.g, w.c, 1), false);
    w.g.drain();
    assert.equal(w.g.enter('car', w.c.id), ok, kind);
    if (ok) {
      walk(w);
      assert.equal(w.p.car, w.c.id);
    } else assert.ok(w.g.drain().some((e) => e.type === 'blocked'));
  }
});

test('getting out: never into a wall, a car or a person, and the far door when yours is against something', () => {
  const b = BUILDINGS.find(
    (h) =>
      h.x1 - h.x0 > 20 && !BUILDINGS.some((o) => o !== h && o.z0 > h.z1 - .1 && o.z0 < h.z1 + 6 && o.x0 < h.x1 && o.x1 > h.x0),
  );
  for (const [kind, id] of ONE) {
    if (isTwo({ kind })) continue;
    const { g, s, c, p } = beside(id, 0),
      H = half(c);
    Object.assign(c, { x: (b.x0 + b.x1) / 2, z: b.z1 + H.w + .25, a: -Math.PI / 2 });
    const wall = spotAt(c, 1).z < c.z ? 1 : -1;
    if (wall < 0) c.a = Math.PI / 2;
    Object.assign(p, { car: id, x: c.x, z: c.z });
    assert.equal(roomAtDoor(g, c, 1), false, `${kind}: room in the wall`);
    const plan = planExit(g, c);
    assert.equal(plan?.side, -1, kind);
    assert.equal(plan.climb, !SLIDE.has(kind));
    g.act('exit');
    assert.equal(p.car, null, kind);
    assert.ok(p.z > c.z, `${kind}: out into the wall`);
    assert.ok(p.board.len > 2.5, 'over the middle takes longer');
    for (let i = 0; i < 120 && p.board; i++) g.update(T, {});
    assert.equal(p.board, null);
    assert.equal(inside(c, p), 0);
  }
  const { g, s, c, p } = beside(ONE.get('van'), 0);
  Object.assign(p, { car: c.id, x: c.x, z: c.z });
  const spot = spotAt(c, 1);
  s.npcs.sable.inside = false;
  Object.assign(s.npcs.sable, spot);
  assert.equal(planExit(g, c).side, -1, 'opened the door on somebody');
  Object.assign(s.npcs.odile, { inside: false, ...spotAt(c, -1) });
  assert.equal(planExit(g, c).side, 1, 'people on both sides, and you are kept in');
});

test('out of a car on its roof or wrecked, by whichever side has room', () => {
  const { g, c, p } = beside(ONE.get('sedan'), 0);
  Object.assign(c, { over: Math.PI, damage: 100 });
  Object.assign(p, { car: c.id, x: c.x, z: c.z });
  assert.equal(planExit(g, c).side, 1);
  g.act('exit');
  assert.equal(p.car, null);
  assert.equal(inside(c, p), 0);
});

test('pressed right up against the bumper, you still find the way round', () => {
  for (const kind of ['hatch', 'van', 'sedan']) {
    const w = beside(ONE.get(kind), 0),
      H = half(w.c);
    Object.assign(w.p, { x: w.c.x + Math.sin(w.c.a) * (H.d - .1), z: w.c.z + Math.cos(w.c.a) * (H.d - .1) });
    assert.equal(w.g.enter('car', w.c.id), true, kind);
    walk(w);
    assert.equal(w.p.car, w.c.id, kind);
  }
});

test('every model the town has is on the list of doors', () => {
  for (const kind of ONE.keys()) assert.ok(isTwo({ kind }) || DOOR[kind], kind);
});

test("walking round to a vehicle's door is not announced as a townsperson coming up to you with something to say", () => {
  const w = beside(ONE.get('sedan'), 270),
    said = [];
  w.g.drain();
  w.g.enter('car', w.c.id);
  assert.ok(w.p.approach, 'no walk round to try this on');
  said.push(...w.g.drain());
  walk(w);
  said.push(...w.g.drain());
  assert.ok(said.some((e) => e.type === 'roundto'));
  assert.ok(!said.some((e) => e.type === 'approach'), 'the van would be given a line to speak');
});
