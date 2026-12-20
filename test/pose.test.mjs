// Cars are drawn between the rules' last two steps, so the picture moves evenly at any frame rate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';

test('a moving car is drawn between where it began and ended the last step, in proportion to the time since', () => {
  const g = new Game(11);
  g.update(1 / 30, {});
  const c = g.state.traffic.find((t) => t.v > 1) ?? g.state.traffic[0];
  for (let i = 0; i < 90 && !(c.v > 1); i++) g.update(1 / 30, {});
  const seen = [];
  for (let i = 0; i < 40; i++) {
    g.update(1 / 75, {});
    seen.push({ ...g.pose(c), k: g.acc * 30 });
  }
  for (const p of seen) {
    const from = g.carFrom.get(c.id);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.a), 'a pose with no number');
  }
  const q = g.carFrom.get(c.id),
    mid = g.pose(c),
    k = g.acc * 30;
  assert.ok(
    Math.abs(mid.x - (q.x + (c.x - q.x) * k)) < 1e-9 && Math.abs(mid.z - (q.z + (c.z - q.z) * k)) < 1e-9,
    'not in proportion',
  );
  // steps of the picture smaller than the rules' step still move the drawn car every time, by about the same amount
  const d = [];
  for (let i = 1; i < seen.length; i++) d.push(Math.hypot(seen[i].x - seen[i - 1].x, seen[i].z - seen[i - 1].z));
  const mean = d.reduce((a, b) => a + b, 0) / d.length;
  assert.ok(c.v > 1, `the car is not moving (${c.v})`);
  assert.ok(
    d.every((x) => x > mean * .25 && x < mean * 2.5),
    `uneven moves: ${d.map((x) => x.toFixed(3)).join(' ')}`,
  );
});

test('a car set down somewhere new is drawn there at once, not swept across the town', () => {
  const g = new Game(11);
  g.update(1 / 30, {});
  const c = g.state.cars[0];
  g.update(1 / 60, {});
  c.x += 40;
  const p = g.pose(c);
  assert.equal(p.x, c.x);
});
