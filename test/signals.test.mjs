// The signs for people on foot at the lights: what they say and when, where they stand, and who goes by them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { groundAt, inWall, NODES } from '../src/core/city.js';
import { CYCLE, SIGNS, WALKS, light, lightsOver, walkSign } from '../src/core/roads.js';

const STEP = 1 / 30,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('WALK only while the cars on that road have red, and long enough to get over', () => {
  for (const { i, j, arm } of WALKS) {
    const said = new Set();
    for (let t = 0; t < CYCLE; t += .25) {
      const says = walkSign(i, j, arm, t);
      said.add(says);
      if (says !== 'walk') continue;
      for (let on = 0; on <= 6; on += .5) {
        assert.equal(light(i, j, arm, t + on), 'red', `${i},${j} arm ${arm} at ${t}`);
        assert.notEqual(walkSign(i, j, arm, t + on), 'wait', 'the sign gives you time to finish');
      }
    } /* 7.2 m of road at an ordinary walk */
    assert.deepEqual([...said].sort(), ['flash', 'wait', 'walk']);
  }
});
test('a sign at each end of every crossing with lights, on the pavement, clear of the way people walk and of each other', () => {
  const crossings = new Set(WALKS.map((w) => `${w.i},${w.j},${w.arm}`));
  assert.equal(WALKS.length, crossings.size * 2);
  assert.ok(crossings.size >= 40);
  for (const w of WALKS) {
    assert.ok(groundAt(w.x, w.z) > .07, 'not in the road');
    assert.ok(!inWall(w.x, w.z), 'not in a wall');
    assert.ok(
      NODES.every((n) => dist(n, w) > .7),
      'not where people turn the corner',
    );
    assert.ok(WALKS.every((o) => o === w || dist(o, w) > .6));
    if (w.own)
      assert.ok(
        SIGNS.every((o) => dist(o, w) > .5),
        'its own post stands clear of the others',
      );
    const over = WALKS.find((o) => o.i === w.i && o.j === w.j && o.arm === w.arm && o.side !== w.side);
    assert.ok(Math.sin(w.a) * (over.x - w.x) + Math.cos(w.a) * (over.z - w.z) > 5, 'it faces whoever waits over the road');
  }
});
test('passers-by near you wait for WALK, all but a few start on it, and nobody waits for ever', () => {
  const g = new Game(5),
    s = g.state,
    p = s.player;
  g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
  p.hidden = true;
  while (g.hour() < 11.5) g.skip(.1);
  const at = WALKS.map((w) => ({ w, n: s.walkers.filter((o) => dist(o, w) < 80).length })).sort((a, b) => b.n - a.n)[0].w;
  const was = new Map(),
    waited = new Map();
  let starts = 0,
    walk = 0,
    longest = 0;
  for (let k = 0; k < 30 * 100; k++) {
    Object.assign(p, { x: at.x, z: at.z + 1, vx: 0, vz: 0 });
    g.update(STEP, {});
    g.drain();
    for (const w of s.walkers) {
      const up = groundAt(w.x, w.z) > .07,
        before = was.get(w.id);
      was.set(w.id, up);
      if (dist(w, p) > 70 || w.ride || w.car) continue;
      const q = w.path?.[0],
        over = q && lightsOver(w, q);
      if (up && over && w.wait > 0) {
        waited.set(w.id, w.wait);
        longest = Math.max(longest, w.wait);
      }
      if (before && !up && over) {
        starts++;
        if (walkSign(over.i, over.j, over.arm, s.t) === 'walk') walk++;
      }
    }
  }
  assert.ok(starts >= 8, `${starts} crossings`);
  assert.ok(walk / starts > .6, `${walk} of ${starts} on WALK`);
  assert.ok(longest < 45, `${longest.toFixed(1)} s at the kerb`);
});
