// What strangers in the street say to each other comes from what the town has heard, and goes by the coat they were told of.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { CAST } from '../src/core/cast.js';
import { STREET } from '../src/core/scenes.js';
import { keyOf, manner, script } from '../src/core/speech.js';
import { streetTalks, talkOfTown } from '../src/core/street.js';

const know = (s, n, b) =>
  CAST.slice(0, n).forEach((p) => {
    s.minds[p.id].beliefs.f1 = { conf: .8, t: s.t, src: 'saw', hops: 0, who: null, ...b };
  });
const theft = { kind: 'theft', sev: 2, good: false, coat: 'red', hat: null };

test('a quiet town talks about this and that', () => {
  const g = new Game(5),
    { news, any } = streetTalks(g.state, g.look(), 12);
  assert.equal(news.length, 0);
  assert.ok(any.length >= 9);
  assert.ok(any.every((q) => !q.on || q.on === 'case'));
});
test('news is talked about once enough people have it, and grows old', () => {
  const g = new Game(5),
    s = g.state,
    look = { coat: 'blue', hat: null, paint: null };
  s.t = 600;
  know(s, 3, theft);
  assert.ok(!talkOfTown(s, look).has('theft'));
  know(s, 4, theft);
  assert.ok(talkOfTown(s, look).has('theft'));
  assert.ok(!talkOfTown(s, look).has('known'));
  s.t += 500;
  assert.ok(!talkOfTown(s, look).has('theft'));
});
test('they know the coat they heard of, not you in another one', () => {
  const g = new Game(5),
    s = g.state;
  s.t = 600;
  know(s, 6, { ...theft, who: 'player' });
  assert.ok(talkOfTown(s, { coat: 'red', hat: null }).has('known'));
  assert.ok(!talkOfTown(s, { coat: 'blue', hat: null }).has('known'));
});
test('kindness gets about too', () => {
  const g = new Game(5),
    s = g.state;
  s.t = 600;
  know(s, 6, { kind: 'kindness', sev: 2, good: true, coat: 'red', hat: null, who: 'player' });
  const on = talkOfTown(s, { coat: 'red', hat: null });
  assert.ok(on.has('kindness') && on.has('liked') && !on.has('known'));
});
test('listening changes nothing, and any of the four voices can say any line', () => {
  const g = new Game(5),
    before = JSON.stringify(g.state);
  streetTalks(g.state, g.look(), 9);
  assert.equal(JSON.stringify(g.state), before);
  const all = script();
  for (const id of ['s1', 's2', 's3', 's4'])
    for (const { lines } of STREET) {
      assert.ok(lines.length >= 2);
      for (const t of lines) assert.ok(all[id].has(keyOf(manner(id, t))), `${id}: ${t}`);
    }
});
