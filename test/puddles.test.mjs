// Standing water: where it lies, whom a car soaks with it, what they make of it, being sorry, and the umbrella you can buy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { brollyUp, LEAST, puddle, reach, soakStep, sore, SORRY, throws } from '../src/core/puddles.js';
import { choose, options } from '../src/core/talk.js';
import { witness } from '../src/core/mind.js';
import { CAST } from '../src/core/cast.js';
import { temperOf } from '../src/core/crowd.js';

const wetDay = (wet = 1, rain = .8) => {
  const g = new Game(5),
    s = g.state;
  g.weather = () => ({ kind: rain ? 'rain' : 'clear', rain, fog: 0, view: 1, wet });
  s.traffic = [];
  for (const w of s.walkers) w.inside = true;
  for (const n of Object.values(s.npcs)) n.inside = true;
  g.heard = [];
  const e = g.emit.bind(g);
  g.emit = (t, o = {}) => {
    g.heard.push([t, o]);
    return e(t, o);
  };
  return g;
};
/** Drives the van up Front Street past z 92, where the gutter holds a long puddle, with these people standing at the kerb. */
const past = (g, v, people) => {
  const c = g.car('van');
  g.state.player.car = 'van';
  Object.assign(c, { x: 95.9, z: 70, a: 0, v, lv: 0 });
  for (const [n, out, z] of people) Object.assign(n, { inside: false, x: 97.55 + out, z, down: 0, path: null, goal: null });
  for (let k = 0; k < 4000 && c.z < 108; k++) {
    c.z += v / 30;
    g.state.t += 1 / 30;
    soakStep(g, 1 / 30);
  }
  g.state.player.car = null;
};

test('water stands where the picture shows it: none when dry, more the wetter it is, and always in the same places', () => {
  let was = 0;
  for (const wet of [0, .2, .5, 1]) {
    let n = 0;
    for (let x = 20; x < 220; x += 1.3) for (let z = 20; z < 180; z += 1.7) if (puddle(x, z, wet) > .3) n++;
    assert.ok(wet ? n > was : n === 0, `wet ${wet}: ${n}`);
    was = n;
  }
  for (let x = 20; x < 90; x += 2.1) {
    const dry = puddle(x, 88, .5),
      full = puddle(x, 88, 1);
    assert.ok(full >= dry - 1e-9, 'a puddle shrinks to its middle, it does not move');
  }
});
test('a car throws water only when it is quick, the road is wet and there is a puddle under that wheel', () => {
  const g = wetDay(),
    c = g.car('van');
  Object.assign(c, { x: 95.9, z: 90, a: 0, v: 12, lv: 0 });
  assert.ok(throws(c, 1));
  assert.equal(throws({ ...c, v: LEAST - .1 }, 1), null);
  assert.equal(throws(c, 0), null);
  assert.ok(reach(16) > reach(8));
  assert.ok(reach(16, true) < reach(16));
});
test('at the kerb you are soaked, further back or by a slow car you are not', () => {
  for (const [v, out, want] of [
    [12, .8, true],
    [5, .8, false],
    [12, 5, false],
  ]) {
    const g = wetDay(),
      n = g.state.npcs.pell;
    past(g, v, [[n, out, 90]]);
    assert.equal(
      g.heard.some(([t]) => t === 'soaked'),
      want,
      `${v} m/s, ${out} m from the kerb`,
    );
  }
  const dry = wetDay(0, 0);
  past(dry, 12, [[dry.state.npcs.pell, .8, 90]]);
  assert.ok(!dry.heard.length);
});
test('they mind: a word, a memory, a lower opinion, and one story for one drive', () => {
  const g = wetDay(),
    s = g.state,
    a = s.npcs.pell,
    b = s.npcs.tansy,
    w = s.walkers[3],
    was = s.minds.pell.favour;
  past(g, 12, [
    [a, .8, 89],
    [b, .9, 91],
    [w, .8, 87],
  ]);
  assert.ok(s.minds.pell.favour < was);
  assert.ok(s.minds.pell.past.some((e) => e.what === 'soak'));
  assert.equal(g.heard.filter(([t]) => t === 'walkerSoaked').length, 1);
  const told = Object.values(s.facts).filter((f) => f.kind === 'splash');
  assert.equal(told.length, 1);
  assert.equal(told[0].paint, g.car('van').paint);
  assert.ok(s.minds.pell.beliefs[told[0].id]);
  assert.ok(sore(s, 'pell') && sore(s, 'tansy'));
});
test('saying sorry: the kind and the reasonable let it go and stop telling it, the others only hear you out', () => {
  for (const how of ['kind', 'plain', 'cold', 'warden']) {
    const id = CAST.find((p) => temperOf(p.id) === how).id,
      g = wetDay(),
      s = g.state;
    past(g, 12, [[s.npcs[id], .8, 90]]);
    assert.ok(sore(s, id), id);
    assert.ok(options(g, id).some((o) => o.id === 'sorry'));
    const low = s.minds[id].favour,
      r = choose(g, id, 'sorry');
    assert.equal(r.text, `"${SORRY[how]}"`);
    assert.ok(s.minds[id].favour > low);
    assert.ok(!options(g, id).some((o) => o.id === 'sorry'), 'once is enough');
    const lets = how === 'kind' || how === 'plain',
      b = Object.values(s.minds[id].beliefs).find((q) => q.kind === 'splash');
    assert.equal(!!b.hushed, lets);
    assert.equal(
      s.minds[id].past.some((e) => e.what === 'soak'),
      !lets,
    );
  }
});
test("the town's cars soak you and passers-by too, and nobody thinks the less of you for it", () => {
  const g = wetDay(),
    s = g.state,
    c = { id: 't900', kind: 'sedan', x: 95.9, z: 70, a: 0, v: 11 };
  s.traffic = [c];
  Object.assign(s.player, { x: 98.3, z: 90, car: null });
  const minds = JSON.stringify(s.minds);
  for (let k = 0; k < 120; k++) {
    c.z += 11 / 30;
    s.t += 1 / 30;
    soakStep(g, 1 / 30);
  }
  assert.equal(g.heard.filter(([t]) => t === 'youSoaked').length, 1);
  assert.equal(JSON.stringify(s.minds), minds);
});
test('the umbrella: up in the rain with your hands free, down when you run, sit in a car or leave it closed, and it hides your face', () => {
  const g = wetDay(),
    s = g.state,
    p = s.player;
  Object.assign(p, { x: 100, z: 60, room: null, home: null, car: null, vx: 0, vz: 0 });
  assert.ok(!brollyUp(g));
  p.keeps = { umbrella: true };
  assert.ok(brollyUp(g));
  p.vz = 6;
  assert.ok(!brollyUp(g));
  p.vz = 0;
  p.brolly = false;
  assert.ok(!brollyUp(g));
  p.brolly = true;
  p.car = 'van';
  assert.ok(!brollyUp(g));
  p.car = null;
  assert.ok(brollyUp(g));
  const n = s.npcs.pell,
    seen = (up) => {
      p.shade = undefined;
      p.brolly = up;
      soakStep(g, 1 / 30);
      Object.assign(n, { inside: false, x: p.x, z: p.z + 3.4 });
      const { fact } = witness(g, 'shove', p);
      return s.minds.pell.beliefs[fact.id].who;
    };
  assert.equal(seen(false), 'player');
  assert.equal(seen(true), null);
  const back = Game.load(g.save());
  assert.ok(back.state.player.keeps.umbrella);
});
