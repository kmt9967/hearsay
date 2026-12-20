// Nobody walks through a car. The story's people and the passers-by stay outside every car body, parked or moving, through
// ordinary days in town; a person put inside one is back out the next step; people walk round a parked car rather than
// through it; your car crawling into someone moves them aside (and they say so); and a fast car cannot slip past a person
// between one step and the next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { half } from '../src/core/fleet.js';
import { overlap } from '../src/core/solids.js';
import { THEM } from '../src/core/crowd.js';
import { R as WALKER } from '../src/core/walkers.js';

/** How far a person reaches into the nearest car body (0 when clear). */
function inside(s, p, r) {
  let most = 0;
  for (const c of [...s.cars, ...s.traffic]) {
    if (Math.abs(p.x - c.x) > 5 || Math.abs(p.z - c.z) > 5) continue;
    const b = half(c),
      h = overlap(p, r, { x: c.x, z: c.z, c: Math.cos(c.a), s: Math.sin(c.a), w: b.w, d: b.d });
    if (h) most = Math.max(most, h.depth);
  }
  return most;
}
const outdoors = (s) => [
  ...Object.values(s.npcs)
    .filter((n) => !n.inside && !n.riding)
    .map((n) => [n, THEM]),
  ...(s.walkers ?? []).filter((w) => !w.inside).map((w) => [w, WALKER]),
];

test('through ordinary hours in town nobody stands inside a car, parked or passing', () => {
  for (const [seed, hour] of [
    [11, 9],
    [12, 12.5],
    [13, 17],
  ]) {
    const g = new Game(seed),
      s = g.state;
    s.t = hour * g.HOUR;
    s.player.hidden = true;
    let worst = 0,
      who = '',
      checks = 0;
    for (let k = 0; k < 30 * 240; k++) {
      // four minutes of play
      g.update(1 / 30, {});
      g.drain();
      if (k % 3) continue;
      for (const [p, r] of outdoors(s)) {
        const d = inside(s, p, r);
        checks++;
        if (d > worst) {
          worst = d;
          who = `${p.id ?? Object.keys(s.npcs).find((k) => s.npcs[k] === p)} at ${p.x.toFixed(1)},${p.z.toFixed(1)}, t ${s.t.toFixed(1)}`;
        }
      }
    }
    assert.ok(checks > 20000, `only ${checks} checks`);
    assert.ok(worst < .06, `seed ${seed}: ${who} was ${worst.toFixed(2)} m inside a car`);
  }
});

test('someone who finds themself inside a car body is outside it after one step', () => {
  const g = new Game(11),
    s = g.state;
  s.t = 12 * g.HOUR;
  s.player.hidden = true;
  g.update(1 / 30, {});
  g.drain();
  const van = g.car('van');
  const w = s.walkers.find((q) => !q.inside);
  Object.assign(w, { x: van.x + .2, z: van.z + .3, path: null, goal: null, stay: 30, sit: null, chat: 0 });
  const n = s.npcs.odile;
  Object.assign(n, { x: van.x - .3, z: van.z - .4, inside: false, riding: null });
  assert.ok(inside(s, w, WALKER) > .5 && inside(s, n, THEM) > .5);
  g.update(1 / 30, {});
  g.drain();
  assert.ok(inside(s, w, WALKER) < .02, `passer-by still ${inside(s, w, WALKER).toFixed(2)} m in`);
  assert.ok(inside(s, n, THEM) < .02, `Odile still ${inside(s, n, THEM).toFixed(2)} m in`);
});

test('a passer-by whose way runs through a parked car walks round it', () => {
  const g = new Game(11),
    s = g.state;
  s.t = 12 * g.HOUR;
  s.player.hidden = true;
  g.update(1 / 30, {});
  g.drain();
  const van = g.car('van'),
    fx = Math.sin(van.a),
    fz = Math.cos(van.a);
  const w = s.walkers.find((q) => !q.inside),
    to = { x: van.x - fx * 7, z: van.z - fz * 7 };
  Object.assign(w, {
    x: van.x + fx * 7,
    z: van.z + fz * 7,
    path: [to],
    stay: 0,
    sit: null,
    chat: 0,
    flee: 0,
    stare: 0,
    reel: null,
    down: 0,
  });
  w.goal = 'test';
  w.want = { key: 'test' };
  let deepest = 0,
    closest = 99; // the plan would send them elsewhere: hold it on this one walk
  const plan = () => {
    if (w.goal !== 'test') {
      w.goal = 'test';
      w.path = [to];
    }
  };
  for (let k = 0; k < 30 * 25 && Math.hypot(w.x - to.x, w.z - to.z) > 1; k++) {
    plan();
    g.update(1 / 30, {});
    g.drain();
    deepest = Math.max(deepest, inside(s, w, WALKER));
    closest = Math.min(closest, Math.hypot(w.x - to.x, w.z - to.z));
  }
  assert.ok(deepest < .06, `went ${deepest.toFixed(2)} m into the van`);
  assert.ok(closest < 2, `never got round: still ${closest.toFixed(1)} m short`);
});

test('your car crawling into someone standing in the road moves them aside, and they let you know', () => {
  const g = new Game(11),
    s = g.state;
  s.t = 12 * g.HOUR;
  g.update(1 / 30, {});
  g.drain();
  const van = g.car('van');
  s.player.car = 'van';
  s.player.board = null;
  const fx = Math.sin(van.a),
    fz = Math.cos(van.a),
    w = s.walkers.find((q) => !q.inside);
  Object.assign(w, {
    x: van.x + fx * 3.4,
    z: van.z + fz * 3.4,
    path: null,
    goal: null,
    sit: null,
    chat: 99,
    flee: 0,
    stare: 0,
    down: 0,
    reel: null,
  }); // stopped for a word in the road
  let deepest = 0,
    said = null;
  for (let k = 0; k < 30 * 3; k++) {
    van.v = 2;
    g.update(1 / 30, {});
    for (const e of g.drain()) if (e.type === 'walkerBumped' && e.id === w.id) said ??= e;
    deepest = Math.max(deepest, inside(s, w, WALKER));
    if (!said) w.chat = Math.max(w.chat, 50);
  }
  assert.ok(deepest < .06, `they were ${deepest.toFixed(2)} m inside the van`);
  assert.ok(said, 'they said nothing about it');
  assert.ok(!(w.down > 0), 'a walking-pace nudge knocked them down');
});

test('a fast car cannot pass through a person between steps: at speed, whoever is in its way is knocked down', () => {
  for (const off of [0, .5, -.7])
    for (const v of [18, 32, 45]) {
      const g = new Game(11),
        s = g.state;
      s.t = 12 * g.HOUR;
      const van = g.car('van');
      s.player.car = 'van';
      s.player.board = null;
      s.traffic.length = 0;
      s.cars.forEach((c, i) => {
        if (c !== van) Object.assign(c, { x: -300 - i * 9, z: -300 });
      });
      Object.assign(van, { x: 150, z: 2 * 44 + 6 + 2.2, a: Math.PI / 2 }); /* alone on a straight stretch of road */
      const fx = Math.sin(van.a),
        fz = Math.cos(van.a),
        rx = fz,
        rz = -fx,
        n = s.npcs.dov;
      Object.assign(n, {
        x: van.x + fx * 14 + rx * off,
        z: van.z + fz * 14 + rz * off,
        inside: false,
        riding: null,
        path: null,
        goal: null,
        down: 0,
      });
      n.stay = 99;
      let down = false;
      for (let k = 0; k < 30 && !down; k++) {
        van.v = v;
        van.u = 0;
        g.carFrom = null;
        g.update(1 / 30, {});
        g.drain();
        down = n.down > 0;
      }
      assert.ok(
        down,
        `at ${v} m/s, ${off} m off the middle: Dov was not knocked down (now ${n.x.toFixed(1)},${n.z.toFixed(1)}, van ${van.x.toFixed(1)},${van.z.toFixed(1)})`,
      );
    }
});
