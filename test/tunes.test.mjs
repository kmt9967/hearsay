// The jukebox in the pub and the piano in the hotel: what they play, what it costs and brings, and when they stop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, HOUR } from '../src/core/game.js';
import { COIN, JUKE, STOOL, TUNES, playing, tuneOf } from '../src/core/tunes.js';
import { ROOMS } from '../src/core/rooms.js';

const STEP = 1 / 30;
function into(room, hour = 15, seed = 1) {
  const r = ROOMS[room],
    g = new Game(seed),
    p = g.state.player;
  g.state.t = (24 + hour) * HOUR;
  g.step(STEP, {});
  Object.assign(p, { x: r.door.x, z: r.door.z + r.door.out * 1.2 });
  for (let i = 0; i < 60 && !p.room; i++) {
    p.z -= r.door.out * .12;
    g.step(STEP, {});
  }
  assert.equal(p.room, room);
  return g;
}
const to = (g, q) => {
    Object.assign(g.state.player, { x: q.x, z: q.z, vx: 0, vz: 0 });
    g.step(STEP, {});
  },
  ids = (g) => g.actions().map((a) => a.id);

test('five tunes, each half a minute to a minute, in order, within the range of the instruments', () => {
  assert.equal(TUNES.length, 5);
  assert.equal(new Set(TUNES.map((t) => t.name)).size, 5);
  for (const t of TUNES) {
    assert.ok(t.len > 25 && t.len < 65, `${t.name} ${t.len}`);
    let last = -1;
    for (const [at, m, len, g, part] of t.notes) {
      assert.ok(at >= last - 1e-9, 'out of order');
      last = at;
      assert.ok(at + Math.min(len, .1) <= t.len + .5);
      assert.ok(part === 'brush' || (m >= 28 && m <= 96));
      assert.ok(g > 0 && g <= 1.5);
      assert.ok(['lead', 'bass', 'chord', 'brush'].includes(part));
    }
    assert.ok(t.notes.some((n) => n[4] === 'lead'));
  }
});
test('the jukebox takes a coin, plays the tune through and stops; without a coin it does nothing', () => {
  const g = into('bar', 19),
    s = g.state;
  to(g, JUKE);
  const had = s.money;
  assert.ok(ids(g).includes('tune:quay'));
  g.act('tune:quay');
  assert.equal(s.money, had - COIN);
  assert.equal(playing(s).k, 'quay');
  assert.ok(g.actions().find((a) => a.id === 'tune:quay').off, 'it is on already');
  for (let i = 0; i < 30 * (tuneOf('quay').len + 1) && s.tune?.k === 'quay' && s.tune.by === 'you'; i++) g.step(STEP, {});
  assert.ok(!(s.tune?.by === 'you'));
  s.money = 0;
  g.step(STEP, {});
  if (s.player.room === 'bar') {
    to(g, JUKE);
    for (const a of g.actions().filter((q) => q.id.startsWith('tune'))) assert.ok(a.off);
  }
});
test('at the piano: you sit, play, are tipped once a day by those who listen, and it stops when you get up', () => {
  const g = into('grand'),
    s = g.state,
    r = ROOMS.grand;
  to(g, { x: STOOL.x + .6, z: STOOL.z });
  assert.ok(ids(g).includes('tune:sit'));
  g.act('tune:sit');
  assert.ok(s.player.sitting?.piano);
  g.act('tune:market');
  for (let i = 0; i < 30 * 20; i++) g.step(STEP, {});
  assert.equal(playing(s)?.k, 'market');
  const had = s.money;
  let ended = null;
  for (let i = 0; i < 30 * 30 && !ended; i++) {
    g.step(STEP, {});
    ended = g.drain().find((e) => e.type === 'played');
  }
  assert.ok(ended);
  assert.equal(s.money, had + ended.tip);
  if (ended.n) assert.ok(ended.tip > 0);
  g.act('tune:quay');
  g.act('stand');
  for (let i = 0; i < 30; i++) g.step(STEP, {});
  assert.equal(playing(s), null, 'nobody at the keys');
  assert.equal(s.player.room, 'grand');
  assert.ok(r);
});
test('a tune saved half-way goes on', () => {
  const g = into('bar', 19),
    s = g.state;
  to(g, JUKE);
  g.act('tune:told');
  for (let i = 0; i < 90; i++) g.step(STEP, {});
  const back = Game.load(g.save());
  assert.equal(playing(back.state)?.k, 'told');
});
