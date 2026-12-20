// Pulling a driver out of their car: the door, the haul, the seat; what the driver does; who hears of it; traffic refilling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { inWall } from '../src/core/city.js';
import { PULL_TIME } from '../src/core/motorists.js';
import { JACKED } from '../src/core/words.js';
import { WARDENS } from '../src/core/law.js';

const STEP = 1 / 30,
  run = (g, s, input = {}) => {
    for (let k = 0; k < s * 30; k++) g.update(STEP, input);
  };
/** A game with one car of traffic stopped in the road (its driver shaken, as after a knock) and the player beside its driver's door. */
function beside(seed = 11, n = 0) {
  const g = new Game(seed),
    s = g.state,
    t = s.traffic[n];
  run(g, 2 + n * .7);
  t.shaken = 999;
  run(g, 3);
  const sx = Math.cos(t.a),
    sz = -Math.sin(t.a);
  Object.assign(s.player, { x: t.x + sx * 2.3, z: t.z + sz * 2.3, a: t.a - Math.PI / 2, car: null, vx: 0, vz: 0 });
  return { g, s, t };
}
const freeze = () => {};
test('a stopped car with somebody in it can be taken, and only on foot and close by', () => {
  const { g, s, t } = beside();
  freeze(g);
  g.update(STEP, {});
  const a = g.actions().find((x) => x.id === `jack:${t.id}`);
  assert.ok(
    a,
    g
      .actions()
      .map((x) => x.id)
      .join(),
  );
  assert.ok(a.crime);
  s.player.x += Math.cos(t.a) * 4;
  s.player.z -= Math.sin(t.a) * 4;
  g.update(STEP, {});
  assert.ok(!g.actions().some((x) => x.id.startsWith('jack:')), 'not from four metres further off');
});

test('the driver is hauled out before you sit, and you drive their car away', () => {
  const { g, s, t } = beside();
  freeze(g);
  g.update(STEP, {});
  assert.ok(g.act(`jack:${t.id}`));
  const p = s.player,
    c = g.car(p.car);
  assert.ok(c && c.id.startsWith('j'), 'the car is now one you can drive');
  assert.ok(!s.traffic.includes(t), 'no longer traffic');
  const m = s.motorists[0];
  assert.ok(m, 'a driver');
  assert.equal(m.phase, 'wait');
  assert.ok(p.board.len >= p.board.walk + PULL_TIME + 1.6, 'the haul adds to getting in');
  const seen = [];
  const emit = g.emit.bind(g);
  g.emit = (type, e) => {
    seen.push(type);
    return emit(type, e);
  };
  run(g, p.board.walk + .4);
  assert.equal(m.phase, 'pulled', 'hauled out once the door is open');
  assert.ok(p.board, 'not sat yet');
  run(g, PULL_TIME + .1);
  assert.ok(m.phase === 'down' || m.down > 0, `the driver lands on the street (${m.phase})`);
  run(g, 3);
  assert.ok(!p.board, 'sat at the wheel');
  assert.ok(seen.includes('hauled') && seen.includes('seated') && seen.includes('motorist'), seen.join());
  assert.ok(!inWall(m, .2), 'the driver is not in a wall');
  assert.ok(Math.hypot(m.x - c.x, m.z - c.z) > 1.2, 'the driver is out beside the car');
  const x = c.x,
    z = c.z;
  run(g, 2, { z: 1 });
  assert.ok(Math.hypot(c.x - x, c.z - z) > 2, 'you drive it away');
});

test('the theft is a witnessed misdeed, and every driver speaks lines that are in the script', () => {
  const { g, s, t } = beside();
  freeze(g);
  const n = s.nextFact;
  g.update(STEP, {});
  g.act(`jack:${t.id}`);
  const f = s.facts[`f${n}`];
  assert.equal(f?.kind, 'theft');
  assert.equal(f.coat, s.player.coat);
  for (const set of Object.values(JACKED))
    for (const k of ['hauled', 'shout', 'flee', 'report', 'told']) assert.ok(set[k]?.length >= 1, k);
  assert.ok(JACKED[s.motorists[0].voice], 'the driver has a voice with lines');
});

test('drivers take it their own way, and the same dice give the same driver', () => {
  const moods = new Set(),
    voices = new Set(),
    again = [];
  for (let seed = 1; seed <= 24; seed++) {
    const one = () => {
      const { g, s, t } = beside(seed, seed % 6);
      g.update(STEP, {});
      g.act(`jack:${t.id}`);
      const m = s.motorists[0];
      return `${m.mood}/${m.voice}/${m.look}`;
    };
    const a = one(),
      b = one();
    again.push(a === b);
    const [mood, voice] = a.split('/');
    moods.add(mood);
    voices.add(voice);
  }
  assert.deepEqual([...moods].sort(), ['flee', 'report', 'shout']);
  assert.ok(voices.size >= 3, [...voices].join());
  assert.ok(again.every(Boolean), 'same game, same driver');
});

test('a driver who goes to the wardens describes you, and the warden believes it', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { g, s, t } = beside(seed, seed % 6);
    freeze(g);
    g.update(STEP, {});
    g.act(`jack:${t.id}`);
    const m = s.motorists[0];
    if (m.mood !== 'report') continue;
    const w = s.npcs[WARDENS[0]];
    Object.assign(w, { inside: false, riding: null, x: m.x + 10, z: m.z, path: null, chase: 0 });
    const wx = w.x,
      wz = w.z;
    let told = null;
    const emit = g.emit.bind(g);
    g.emit = (type, e) => {
      if (type === 'motoristReport') told = e;
      return emit(type, e);
    };
    for (let k = 0; k < 30 * 40 && !told; k++) {
      Object.assign(w, { x: wx, z: wz, path: null, moving: false });
      g.update(STEP, {});
    }
    assert.ok(told, `seed ${seed}: the driver never reached the warden (${m.phase}, ${m.x.toFixed(1)}, ${m.z.toFixed(1)})`);
    const b = s.minds[told.to].beliefs[m.fact];
    assert.equal(b.src, 'driver');
    assert.equal(b.coat, m.saw.coat);
    assert.ok(b.conf >= .85);
    return;
  }
  assert.fail('no driver in forty went to the wardens');
});

test('a car with no room at either door cannot be taken, and nothing changes', () => {
  const { g, s, t } = beside();
  freeze(g);
  const block = (side) =>
    s.cars.push({
      id: `b${side}`,
      kind: 'boxtruck',
      x: t.x + Math.cos(t.a) * side * 2.6,
      z: t.z - Math.sin(t.a) * side * 2.6,
      a: t.a,
      v: 0,
      paint: 'grey',
      owner: null,
      taken: true,
    });
  block(1);
  block(-1);
  g.update(STEP, {});
  const before = s.traffic.length;
  assert.equal(g.act(`jack:${t.id}`), false);
  assert.equal(s.traffic.length, before);
  assert.ok(!s.motorists?.length);
  assert.equal(s.player.car, null);
});

test('traffic refills out of sight, the taken car stays where you leave it, and it all survives a save', () => {
  const { g, s, t } = beside();
  freeze(g);
  g.update(STEP, {});
  g.act(`jack:${t.id}`);
  run(g, 6);
  const id = s.player.car;
  g.act('exit');
  run(g, 3);
  const c = g.car(id);
  assert.ok(c, 'the taken car is still there');
  const back = Game.load(g.save());
  assert.ok(back.car(id));
  assert.equal(back.state.motorists?.length ?? 0, s.motorists?.length ?? 0);
  Object.assign(s.player, { x: 300, z: 300 });
  s.t += 60;
  run(g, 1);
  assert.ok(
    s.traffic.some((q) => q.id === t.id),
    'the traffic car came back, far from you',
  );
});
