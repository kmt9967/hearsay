// People out for a walk wherever you are (core/strollers.js): how many, by the hour; never seen to appear or vanish; and full citizens while they are out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { NODES, inWall, walled } from '../src/core/city.js';
import { COUNT, MODELS, startle } from '../src/core/walkers.js';
import { SOLIDS } from '../src/core/solids.js';
import { BUSY, GONE, LOCALS, comeAndGo } from '../src/core/strollers.js';

const STEP = 1 / 30,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  locals = (s) => s.walkers.filter((w) => w.local);
const at = (g, x, z, hour, sec, each) => {
  const s = g.state,
    p = s.player;
  s.t = 480 + hour * 20;
  for (let k = 0; k < sec * 30; k++) {
    Object.assign(p, { x, z, hp: 100, vx: 0, vz: 0, car: null, room: null, home: null });
    g.update(STEP, {});
    g.drain();
    each?.(k);
  }
};
const dry = (g) => {
  g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0 });
  return g;
};

test('the regulars keep their own places in the list, and an older save gets the new people', () => {
  const g = new Game(3),
    s = g.state;
  assert.equal(s.walkers.length, COUNT + LOCALS);
  assert.ok(s.walkers.slice(0, COUNT).every((w) => !w.local));
  assert.equal(new Set(s.walkers.map((w) => w.id)).size, COUNT + LOCALS);
  assert.equal(new Set(locals(s).map((w) => w.model)).size, MODELS.length);
  const old = JSON.parse(g.save());
  old.walkers = old.walkers.filter((w) => !w.local);
  const n = Game.load(JSON.stringify(old));
  assert.equal(locals(n.state).length, LOCALS);
  at(g, 140, 136, 12, 20);
  const again = Game.load(g.save());
  assert.equal(
    locals(again.state).filter((w) => !w.inside).length,
    locals(s).filter((w) => !w.inside).length,
    'and they are still there when you come back',
  );
});

test('there are people about at midday and hardly anybody at three in the morning', () => {
  const g = dry(new Game(8)),
    s = g.state;
  let day = 0,
    night = 0;
  const spots = [NODES[40], NODES[130], NODES[220], NODES[290]];
  for (const n of spots) {
    at(g, n.x, n.z, 12, 25);
    day += s.walkers.filter((w) => !w.inside && dist(w, n) < 60).length;
  }
  for (const n of spots) {
    at(g, n.x, n.z, 3, 25);
    night += s.walkers.filter((w) => !w.inside && dist(w, n) < 60).length;
  }
  assert.ok(day >= 6 * spots.length, `${day / spots.length} within 60 m at noon`);
  assert.ok(night <= 3 * spots.length, `${night / spots.length} at three`);
  assert.ok(Math.max(...BUSY) <= LOCALS - 4);
});

test('nobody is seen to come out of thin air or go into it, nor stands in a wall', () => {
  const g = dry(new Game(21)),
    s = g.state,
    p = s.player,
    was = new Map();
  let came = 0,
    went = 0;
  for (const n of [NODES[60], NODES[200]]) {
    let x = n.x,
      k = 0;
    was.clear();
    at(g, n.x, n.z, 11, 1);
    while (k++ < 30 * 45) {
      x += .12;
      Object.assign(p, { x, z: n.z, hp: 100, vx: 0, vz: 0 });
      for (const w of locals(s)) was.set(w.id, w.inside);
      g.update(STEP, {});
      g.drain();
      for (const w of locals(s)) {
        if (w.inside !== was.get(w.id)) {
          w.inside ? went++ : came++;
          assert.ok(
            dist(w, p) > 150 || walled(p, w, 0),
            `${w.id} ${w.inside ? 'vanished' : 'appeared'} ${dist(w, p).toFixed(0)} m away in plain sight`,
          );
        }
        if (!w.inside && k % 30 === 0) assert.ok(!inWall(w, .1), `${w.id} in a wall`);
      }
    }
  }
  assert.ok(came > 8 && went > 3, `${came} came, ${went} went`);
});

test('they keep moving, sit down sometimes, and somebody who saw something carries it to a person who knows you', () => {
  const g = dry(new Game(5)),
    s = g.state,
    seats = SOLIDS.filter((o) => o.kind === 'bench'),
    count = (q) => seats.filter((b) => dist(b, q) < 40).length,
    n = [...NODES].sort((a, b) => count(b) - count(a))[0],
    way = new Map();
  let sat = 0;
  at(g, n.x, n.z, 10, 130, (k) => {
    for (const w of locals(s)) {
      if (w.inside) {
        way.delete(w.id);
        continue;
      }
      const o = way.get(w.id) ?? way.set(w.id, { x: w.x, z: w.z, d: 0 }).get(w.id);
      o.d += dist(o, w);
      o.x = w.x;
      o.z = w.z;
      if (w.sit) sat++;
    }
  });
  assert.ok([...way.values()].filter((o) => o.d > 12).length >= 6, 'most have walked a good way');
  assert.ok(sat > 0, 'one has sat down');
  const w = locals(s).find((q) => !q.inside);
  const seen = startle(g, { x: w.x + 1, z: w.z }, 1, 'f1');
  assert.ok(seen.includes(w.id));
  assert.equal(w.saw?.fact, 'f1');
  const you = s.player,
    x = you.x;
  you.x += 400;
  w.stare = 0;
  s.strollClock = 0;
  comeAndGo(g, STEP);
  assert.equal(w.inside, false, 'they do not vanish with it');
  you.x = x;
});

test('wherever you turn up, people are already there; and a busier street does not mean everybody runs to tell', () => {
  const g = dry(new Game(17)),
    s = g.state;
  for (const n of [NODES[70], NODES[250]]) {
    at(g, n.x, n.z, 12, .5);
    const about = s.walkers.filter((w) => !w.inside && dist(w, n) < GONE).length;
    assert.ok(about >= BUSY[12] - 6, `${about} about half a second after you arrive`);
  }
  const w = locals(s).find((q) => !q.inside);
  let tell = 0;
  for (let lap = 0; lap < 200; lap++) {
    Object.assign(w, { lap, saw: { fact: 'f1', t: s.t, conf: .5 }, way: null, stay: 0 });
    s.strollClock = 0;
    comeAndGo(g, 0);
    if (w.way?.key.startsWith('tell')) tell++;
  }
  assert.ok(tell > 20 && tell < 120, `${tell} of 200 went to tell`);
});

test('friends meet: two or three in a ring, facing the middle, no two alike; they talk a while, and then go on their way', () => {
  const g = dry(new Game(9)),
    s = g.state,
    n = NODES.find((q) => dist(q, { x: 385, z: 166 }) < 25),
    rings = new Map();
  let most = 0;
  at(g, n.x, n.z, 12, 90, (k) => {
    if (k % 15) return;
    const by = new Map();
    for (const w of locals(s))
      if (!w.inside && w.meet && w.chat > 0 && !w.path) (by.get(w.meet.i) ?? by.set(w.meet.i, []).get(w.meet.i)).push(w);
    for (const [i, l] of by) {
      rings.set(i, (rings.get(i) ?? 0) + 1);
      most = Math.max(most, l.length);
      if (l.length < 2) continue;
      assert.equal(new Set(l.map((w) => w.model)).size, l.length, 'twins');
      const c = { x: l.reduce((q, w) => q + w.x, 0) / l.length, z: l.reduce((q, w) => q + w.z, 0) / l.length };
      for (const w of l) {
        assert.ok(dist(w, c) > .3 && dist(w, c) < 1.3, `${dist(w, c).toFixed(2)} m from the middle`);
        if (w.stare > 0 || (l.length < 3 && w.meet.seat > 1)) continue;
        assert.ok(Math.cos(Math.atan2(c.x - w.x, c.z - w.z) - w.a) > .4, 'looking away');
      }
    }
  });
  assert.ok(rings.size >= 3, `${rings.size} groups`);
  assert.ok(most >= 2 && most <= 3);
  assert.ok(
    [...rings.values()].some((c) => c < 170),
    'none of them ever left',
  );
});
