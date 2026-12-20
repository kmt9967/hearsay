// Games saved by the first public version, 1.0.1, carry on in this one. The two files were saved by that version, played by a script.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';

const old = (name) => readFileSync(new URL(`./saves/1.0.1-${name}.json`, import.meta.url), 'utf8');

test('a game from the first public version keeps its money, clues, rumours and job, and plays on', () => {
  const text = old('on-a-job'),
    was = JSON.parse(text),
    g = Game.load(text),
    s = g.state;
  assert.ok(!was.walkers && was.job);
  for (const k of ['seed', 't', 'money', 'culprit', 'clues', 'heard', 'minds', 'errands']) assert.deepEqual(s[k], was[k], k);
  assert.equal(s.job.id, was.job.id);
  assert.equal(s.player.coat, was.player.coat);
  assert.deepEqual([s.player.x, s.player.z], [was.player.x, was.player.z]);
  for (let k = 0; k < 30 * 20; k++) g.update(1 / 30, {});
  const again = Game.load(g.save());
  assert.equal(again.state.walkers.length, s.walkers.length);
});
test('a car left in a yard that has since filled up is brought out to the street, driver and all, and drives', () => {
  const text = old('in-a-yard'),
    was = JSON.parse(text),
    id = was.player.car,
    g = Game.load(text),
    c = g.car(id),
    o = was.cars.find((q) => q.id === id);
  assert.equal(g.state.player.car, id);
  const road = (v) => ((v % 44) + 44) % 44 < 12;
  assert.ok(!road(o.x) && !road(o.z) && (road(c.x) || road(c.z)));
  assert.ok(Math.hypot(c.x - o.x, c.z - o.z) < 24);
  assert.deepEqual([g.state.player.x, g.state.player.z], [c.x, c.z]);
  g.state.traffic = [];
  const x = c.x,
    z = c.z;
  for (let k = 0; k < 60; k++) {
    g.state.traffic = [];
    g.update(1 / 30, { x: 0, z: -1 });
  }
  assert.ok(Math.hypot(c.x - x, c.z - z) > 4, 'it drives off');
});
test('a game saved by this version is loaded as it is', () => {
  const g = new Game(3);
  g.update(1 / 30, {});
  const c = g.car('van');
  Object.assign(c, { x: 111.7, z: 131.3 });
  const h = Game.load(g.save()).car('van');
  assert.deepEqual([h.x, h.z], [111.7, 131.3]);
});
