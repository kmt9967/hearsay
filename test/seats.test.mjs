import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { BENCHES, LOUNGERS, SEATS, seatOf, seatsAt, yourSeat } from '../src/core/seats.js';
import { SOLIDS } from '../src/core/solids.js';
import { collide } from '../src/core/city.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  run = (g, s, input = {}) => {
    for (let k = 0; k < s * 30; k++) {
      g.step(1 / 30, { x: 0, z: 0, ...input });
      g.drain();
    }
  };

test('there are loungers on the beach, and a free place to stand beside each of them', () => {
  assert.ok(LOUNGERS.length >= 20, `${LOUNGERS.length}`);
  for (const b of LOUNGERS) {
    const q = seatOf(b),
      p = { x: q.x, z: q.z };
    collide(p, .3);
    assert.ok(far(p, q) < .12, `pushed ${far(p, q).toFixed(2)} m at ${b.x}, ${b.z}`);
    assert.ok(far(q.lie, b) < .5);
    assert.ok(far(q, q.lie) > .6 && far(q, q.lie) < .95);
  }
});
test('two under one parasol are got into from outside, not through each other', () => {
  for (const b of LOUNGERS)
    for (const o of LOUNGERS) if (o !== b && far(o, b) < 1.8) assert.ok(far(seatOf(b), o) > far(b, o), `${b.x}, ${b.z}`);
});
test('you lie back on a lounger, stay there, and get up beside it, not inside it', () => {
  const g = new Game(6),
    p = g.state.player,
    b = LOUNGERS[2],
    q = seatOf(b);
  Object.assign(p, { x: q.x, z: q.z });
  run(g, .2);
  const o = g.actions().find((a) => a.id === `sit:${SOLIDS.indexOf(b)}`);
  assert.equal(o?.label, 'Lie back on the lounger');
  g.act(o.id);
  run(g, 2);
  assert.ok(p.sitting.bench.lie && far(p.sitting.bench, b) < .5);
  const h = new Game(6, JSON.parse(JSON.stringify(g.state)));
  assert.ok(h.state.player.sitting.bench.lie);
  g.act('stand');
  run(g, 1);
  assert.equal(p.sitting, null);
  assert.ok(far(p, q) < .3);
});
test('nobody is offered a seat somebody else is on', () => {
  const g = new Game(6),
    s = g.state,
    b = LOUNGERS[4],
    q = seatOf(b),
    w = s.walkers[3];
  Object.assign(s.player, { x: q.x, z: q.z });
  const offered = () => g.actions().some((a) => a.id === `sit:${SOLIDS.indexOf(b)}`);
  assert.ok(offered());
  Object.assign(w, { inside: false, x: q.x, z: q.z, sit: q, stay: 60 });
  assert.ok(!offered());
  w.inside = true;
  assert.ok(offered());
});
test('strollers lie on the beach by day and leave the loungers alone at night', () => {
  assert.equal(seatsAt(2).length, BENCHES.length);
  assert.equal(seatsAt(13).length, SEATS.length);
  assert.equal(yourSeat(BENCHES[0]).bench.lie, undefined);
  let lay = 0;
  for (const seed of [2, 5, 9]) {
    const g = new Game(seed),
      s = g.state;
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
    while (g.hour() < 12) run(g, 1);
    Object.assign(s.player, { x: 474, z: 236 });
    for (let k = 0; k < 90; k++) {
      run(g, 1);
      if (s.walkers.some((w) => !w.inside && w.sit?.lie)) lay++;
    }
  }
  assert.ok(lay > 10, `${lay} of 270 seconds`);
});
