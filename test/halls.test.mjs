// The big buildings without a room to visit: in and out by the street door and round the corner of the hall, and nowhere else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { CAST } from '../src/core/cast.js';
import { BUILDINGS, DOORS } from '../src/core/city.js';
import { BED } from '../src/core/doorsteps.js';
import { HALLS, along, hallAt, intoHall, openFloor, outOfHall, tucked } from '../src/core/halls.js';

const DT = 1 / 30,
  LIST = Object.values(HALLS),
  nearOne = (n) => LIST.find((h) => Math.hypot(n.x - h.door.x, n.z - h.door.z) < 9);
/** Runs the town and notes everybody who goes in or comes out at one of these buildings, and anybody found inside a wall. */
function watch(g, sec, far = { x: 300, z: 20 }) {
  const s = g.state,
    was = new Map(),
    seen = { in: [], out: [], popped: [], walled: [] },
    all = [
      ...CAST.map((p) => [p.id, s.npcs[p.id]]),
      ...s.walkers.filter((w) => !w.local /* those come and go where you are not looking, anywhere */).map((w) => [w.id, w]),
    ];
  for (const [id, n] of all) was.set(id, n.inside);
  for (let k = 0; k < sec / DT; k++) {
    if (far) Object.assign(s.player, { ...far, hp: 100 });
    g.step(DT, { x: 0, z: 0 });
    g.drain();
    for (const [id, n] of all) {
      const before = was.get(id);
      was.set(id, n.inside);
      if (n.drive || n.ride || n.cab || n.riding) continue;
      const h = nearOne(n);
      if (h && before !== n.inside) {
        (n.inside ? seen.in : seen.out).push(`${h.id}:${id}`);
        if (!tucked(n))
          seen.popped.push([h.id, id, n.inside ? 'in' : 'out', +n.x.toFixed(2), +n.z.toFixed(2), n.goal, +g.hour().toFixed(2)]);
      }
      if (h && !n.inside) {
        const b = BUILDINGS.find((q) => q.place === h.id);
        if (n.x > b.x0 + .05 && n.x < b.x1 - .05 && n.z > b.z0 + .05 && n.z < b.z1 - .05 && !openFloor(n))
          seen.walled.push([h.id, id, n.x, n.z]);
      }
    }
  }
  return seen;
}

test('five buildings have a hall: the way in ends round the corner, and the way out begins there', () => {
  assert.deepEqual(Object.keys(HALLS).sort(), ['chapel', 'council', 'customs', 'manor', 'works']);
  for (const h of LIST) {
    const way = intoHall(h),
      end = way.at(-1);
    assert.ok(way.every((q) => q.garden));
    assert.ok(tucked(end) && !tucked(h.front) && !tucked(h.hall));
    assert.equal(hallAt(h.front), null);
    assert.deepEqual(outOfHall(end), [way[1], way[0]]);
    assert.deepEqual(outOfHall({ x: h.door.x, z: h.door.z + h.door.out * 6 }), []);
  }
  const p = [
    { x: 0, z: 0 },
    { x: 3, z: 0 },
    { x: 3, z: 1 },
  ];
  assert.deepEqual(
    [0, .75, 1].map((k) => {
      const q = along(p, k);
      return [q.x, q.z];
    }),
    [
      [0, 0],
      [3, 0],
      [3, 1],
    ],
  );
});
test('for a day and a night nobody vanishes on the pavement there or walks through the wall', () => {
  for (const seed of [44, 7]) {
    const g = new Game(seed),
      s = g.state;
    const seen = watch(g, 480);
    assert.deepEqual(seen.popped.slice(0, 4), [], `seed ${seed}: ${seen.popped.length}`);
    assert.deepEqual(seen.walled.slice(0, 4), [], `seed ${seed}: ${seen.walled.length}`);
    assert.ok(seen.in.length >= 12 && seen.out.length >= 12, `seed ${seed}: ${seen.in.length} in, ${seen.out.length} out`);
    for (const id of ['chapel', 'council', 'customs', 'works'])
      assert.ok(
        seen.in.some((q) => q.startsWith(id)) && seen.out.some((q) => q.startsWith(id)),
        `seed ${seed}: nobody used ${id}`,
      );
    const passers = (list) => list.filter((q) => !CAST.some((p) => q.endsWith(`:${p.id}`))).length;
    assert.ok(
      passers(seen.in) >= 3 && passers(seen.out) >= 3,
      `seed ${seed}: passers-by ${passers(seen.in)} in, ${passers(seen.out)} out`,
    );
  }
});
test('somebody going in waits for you to get out of the doorway, but not for ever', () => {
  const g = new Game(44),
    s = g.state,
    n = s.npcs.crane,
    h = HALLS.customs;
  g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0, sea: 0 });
  s.t = 480 + 23.4 * 20;
  for (const w of s.walkers) w.inside = true;
  for (const id in s.npcs) if (id !== 'crane') s.npcs[id].inside = true;
  Object.assign(n, { x: h.front.x, z: h.front.z, inside: false, goal: '#bed', path: intoHall(h).slice(1), chat: 0, down: 0 });
  const you = { x: h.front.x, z: h.front.z - h.door.out * 1.04 };
  const step = (sec, stand) => {
    for (let k = 0; k < sec / DT; k++) {
      if (stand) Object.assign(s.player, you);
      g.step(DT, { x: 0, z: 0 });
    }
  };
  Object.assign(s.player, { ...you, car: null });
  step(3, true);
  assert.ok(!n.inside && !hallAt(n), `walked through you: ${n.x} ${n.z}`);
  Object.assign(s.player, { x: h.front.x + 6, z: h.front.z + 3 });
  step(4);
  assert.ok(n.inside && tucked(n));
  Object.assign(n, { x: h.front.x, z: h.front.z, inside: false, path: intoHall(h).slice(1), barred: 0 });
  step(11, true);
  assert.ok(n.inside, 'you cannot keep them out of their own house');
  Object.assign(n, { x: h.front.x, z: h.front.z, inside: false, path: intoHall(h).slice(1), barred: 0 });
  Object.assign(s.player, { ...you, vx: 0, vz: 0 });
  step(11);
  assert.ok(n.inside, 'nor by standing still');
  const moved = Math.hypot(s.player.x - you.x, s.player.z - you.z);
  assert.ok(moved > .3 && moved < 1.6, `you were moved ${moved}`);
});
test('a passer-by goes in by the same door, waits for you, and in the end goes past you', () => {
  const g = new Game(44),
    s = g.state,
    h = HALLS.council,
    w = s.walkers.find((q) => !q.local && !q.house);
  g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0, sea: 0 });
  s.t = 480 + 11 * 20;
  for (const q of s.walkers) if (q !== w) q.inside = true;
  for (const id in s.npcs) s.npcs[id].inside = true;
  const you = { x: h.front.x, z: h.front.z - h.door.out * 1.04 },
    set = () =>
      Object.assign(w, {
        x: h.front.x,
        z: h.front.z,
        inside: false,
        at: null,
        shop: null,
        drive: null,
        ride: null,
        cab: null,
        chat: 0,
        stare: 0,
        flee: 0,
        down: 0,
        sit: null,
        stay: 0,
        barred: 0,
        goal: 'council',
        want: { key: 'council', inside: true, to: h.front },
        path: intoHall(h).slice(1),
      });
  const step = (sec, stand) => {
    let deep = -9;
    for (let k = 0; k < sec / DT; k++) {
      if (stand) Object.assign(s.player, you);
      g.step(DT, { x: 0, z: 0 });
      if (!w.inside) deep = Math.max(deep, (h.door.z - w.z) * h.door.out);
    }
    return deep;
  };
  Object.assign(s.player, { x: h.front.x + 9, z: h.front.z + 5, car: null });
  step(9); /* until the others are where the hour wants them, and nobody else is at this door */
  set();
  step(6);
  assert.ok(w.inside && tucked(w), `${w.x} ${w.z}`);
  Object.assign(s.player, you);
  set();
  const deep = step(4, true);
  assert.ok(!w.inside && deep < 0, `walked through you, ${deep}`);
  step(9, true);
  assert.ok(w.inside && tucked(w), `still out: ${w.x} ${w.z}`);
});
test('one at a time through a door: they go in one behind the other, and stand aside for whoever is coming out', () => {
  const quiet = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0, sea: 0 });
  for (const [way, seed] of [
    ['in', 12],
    ['in', 2],
    ['out', 12],
    ['out', 2],
  ]) {
    const g = new Game(seed),
      s = g.state,
      h = HALLS.chapel,
      a = s.npcs.mercy,
      b = s.npcs.hesper;
    g.weather = quiet;
    s.t = 480 + 10 * 20;
    for (const w of s.walkers) w.inside = true;
    for (const id in s.npcs) if (!['mercy', 'hesper'].includes(id)) Object.assign(s.npcs[id], { inside: true, x: 300, z: 20 });
    Object.assign(s.player, { x: h.front.x + 12, z: h.front.z + h.door.out * 6, car: null });
    const base = { inside: false, goal: 'chapel', chat: 0, down: 0, rest: 9 };
    Object.assign(a, base, { x: h.front.x - .4, z: h.front.z + h.door.out * .4, path: intoHall(h) });
    Object.assign(
      b,
      base,
      way === 'in'
        ? { x: h.front.x + .4, z: h.front.z + h.door.out * .4, path: intoHall(h) }
        : { ...h.nook, path: [...outOfHall(h.nook), { x: h.front.x + 1, z: h.front.z + h.door.out * 5 }] },
    );
    let near = 9,
      out = false,
      wide = 0,
      back = 0;
    const z0 = a.z;
    for (let k = 0; k < 9 / DT; k++) {
      s.player.hp = 100;
      g.step(DT, { x: 0, z: 0 });
      g.drain();
      if (!a.inside && !b.inside) near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z));
      if (!hallAt(b) && !b.inside) out = true;
      if (!a.inside) {
        back = Math.max(back, (a.z - z0) * h.door.out);
        if (hallAt(a) && (h.door.z - a.z) * h.door.out < .3) wide = Math.max(wide, Math.abs(a.x - h.door.x));
      }
    }
    assert.ok(near > .57, `${way} ${seed}: ${near.toFixed(2)} m apart`);
    assert.ok(a.inside && tucked(a), `${way} ${seed}: still at the door, ${a.x} ${a.z}`);
    assert.ok(wide < .35, `${way} ${seed}: through the door frame, ${wide}`);
    if (way === 'out') assert.ok(out && back < .5, `${seed}: pushed back ${back.toFixed(2)} m`);
  }
});
test('a game saved before there were halls opens with everybody where they were, and they find their way', () => {
  const g = new Game(44),
    s = g.state;
  s.t = 480 + 23.5 * 20;
  for (const id of ['crane', 'vane', 'wick', 'dov']) {
    const d = DOORS[BED[id].key];
    Object.assign(s.npcs[id], { inside: true, goal: '#bed', path: null, x: d.x, z: d.z });
    delete s.npcs[id].barred;
  }
  const q = Game.load(g.save());
  for (let k = 0; k < 20 / DT; k++) {
    q.step(DT, { x: 0, z: 0 });
    q.drain();
  }
  for (const id of ['crane', 'vane', 'wick', 'dov']) assert.ok(q.state.npcs[id].inside, `${id} got up`);
  q.state.t = 960 + 6.4 * 20;
  for (let k = 0; k < 60 / DT; k++) {
    q.state.player.hp = 100;
    q.step(DT, { x: 0, z: 0 });
    q.drain();
  }
  for (const id of ['crane', 'vane', 'wick', 'dov']) {
    const n = q.state.npcs[id],
      d = DOORS[BED[id].key];
    assert.ok(Math.hypot(n.x - d.x, n.z - d.z) > 12, `${id} is still at the door: ${n.x} ${n.z}`);
  }
});
