// Passers-by: routines, paths, crossings, rain, bumps, cars, what they see and tell, saves, and the story left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { openFloor } from '../src/core/halls.js';
import { inWall, groundAt, roomAt } from '../src/core/city.js';
import { witness } from '../src/core/mind.js';
import { COUNT, MODELS } from '../src/core/walkers.js';

const STEP = 1 / 30,
  HOUR = 20;
const until = (g, h) => {
  while (g.hour() < h) g.update(STEP, {});
};
const run = (g, sec, input = {}) => {
  for (let k = 0; k < sec * 30; k++) g.update(STEP, input);
};

test('twenty passers-by, each their own: looks, voices and paces vary, and the same game gives the same people', () => {
  const a = new Game(3),
    b = new Game(3),
    w = a.state.walkers.filter((q) => !q.local);
  assert.equal(w.length, COUNT);
  assert.equal(new Set(w.map((x) => x.model)).size, MODELS.length);
  assert.ok(new Set(w.map((x) => x.voice)).size === 4);
  assert.ok(Math.max(...w.map((x) => x.pace)) - Math.min(...w.map((x) => x.pace)) > .3, 'some walk faster than others');
  run(a, 120);
  run(b, 120);
  assert.equal(JSON.stringify(a.state.walkers), JSON.stringify(b.state.walkers));
});

test('the story plays out the same with or without them', () => {
  const play = (on) => {
    const g = new Game(7);
    if (!on) g.state.walkers = [];
    run(g, 3 * HOUR);
    return JSON.stringify({ npcs: g.state.npcs, minds: g.state.minds, facts: g.state.facts, rng: g.state.seq });
  };
  assert.equal(play(true), play(false));
});

test('they keep a day: home at night, out by day, on a bench or at a table at lunch', () => {
  const g = new Game(5);
  until(g, 7.2);
  const s = g.state;
  const homeAtNight = new Game(5);
  homeAtNight.state.t = 2.5 * HOUR;
  run(homeAtNight, 20);
  const night = homeAtNight.state.walkers.filter((w) => w.inside).length;
  assert.ok(night >= COUNT * .85, `${night} of ${COUNT} at home at half past two in the morning`);
  until(g, 11);
  const out = s.walkers.filter((w) => w.goal !== 'home').length;
  assert.ok(out >= COUNT * .6, `${out} out and about at eleven`);
  let sat = 0;
  while (g.hour() < 15) {
    g.update(STEP, {});
    sat = Math.max(sat, s.walkers.filter((w) => w.sit).length);
  }
  assert.ok(
    sat >= 2,
    `${sat} sat on a bench over lunch`,
  ); /* an hour of the clock is twenty seconds: a walk to a bench can take two */
});

test('nobody stands stuck, and nobody walks into a wall, over a long day', () => {
  for (const seed of [5, 9]) {
    const g = new Game(seed),
      s = g.state,
      still = {};
    let waited = false;
    for (let k = 0; k < 30 * 8 * HOUR; k++) {
      g.update(STEP, {});
      if (k % 15) continue;
      for (const w of s.walkers) {
        if (w.inside) {
          still[w.id] = null;
          continue;
        }
        assert.ok(!inWall(w, .05) || openFloor(w), `seed ${seed}: ${w.id} in a wall at ${w.x.toFixed(1)}, ${w.z.toFixed(1)}`);
        if (w.wait > 0) waited = true;
        const busy = w.path?.length && !(w.wait > 0) && !(w.chat > 0) && !(w.stare > 0) && !(w.down > 0);
        const o = still[w.id];
        if (!busy) {
          still[w.id] = null;
          continue;
        }
        if (!o || Math.hypot(w.x - o.x, w.z - o.z) > .5) still[w.id] = { x: w.x, z: w.z, t: s.t };
        else
          assert.ok(
            s.t - o.t < 15,
            `seed ${seed}: ${w.id} stuck at ${w.x.toFixed(1)}, ${w.z.toFixed(1)} for ${(s.t - o.t).toFixed(0)} s`,
          );
      }
    }
    assert.ok(waited, 'somebody waited for a gap before crossing');
  }
});

test('rain sends them indoors', () => {
  const count = (rain) => {
    const g = new Game(4);
    g.weather = () => ({ kind: rain ? 'rain' : 'clear', rain: rain ? 1 : 0, fog: 0, view: rain ? .7 : 1 });
    until(g, 10);
    run(g, 60);
    if (rain)
      assert.deepEqual(
        g.state.walkers.filter((w) => /^bench/.test(w.goal ?? '')).map((w) => w.id),
        [],
        'off to sit on a bench in the rain',
      );
    return g.state.walkers.filter(
      (w) =>
        w.inside || ['cafe', 'bar', 'tailor', 'press', 'clinic', 'diner', 'grocer', 'grand', 'outfit', 'catch'].includes(w.goal),
    ).length;
  }; /* the doors they run to on both sides of town */
  const dry = count(false),
    wet = count(true);
  assert.ok(wet > dry + 4, `${wet} under a roof in the rain, ${dry} in the dry`);
});

/** A game with one passer-by out on the pavement and the player near them. */
function meet(seed = 2) {
  const g = new Game(seed);
  until(g, 10);
  const s = g.state,
    w = s.walkers.find((x) => !x.inside && groundAt(x.x, x.z) > .07) ?? s.walkers[0];
  Object.assign(w, { inside: false, path: null, chat: 999, stare: 0, sit: null }); // held in place: talking to nobody in particular
  return { g, s, w };
}

test('walking into a passer-by: a brush is excused, a charge knocks them down, and a second one is a misdeed', () => {
  {
    const { g, s, w } = meet();
    const seen = [];
    const emit = g.emit.bind(g);
    g.emit = (t, e) => {
      if (t === 'walkerBumped') seen.push(e);
      return emit(t, e);
    };
    Object.assign(s.player, { x: w.x - .9, z: w.z, a: Math.PI / 2, vx: 0, vz: 0, car: null });
    run(g, 1, { x: .3 });
    assert.ok(seen.length, 'no bump');
    assert.equal(seen[0].level, 0, 'a slow brush is a brush');
    assert.ok(!(w.down > 0));
  }
  {
    const { g, s, w } = meet();
    const facts = s.nextFact;
    Object.assign(s.player, { x: w.x - .8, z: w.z, a: Math.PI / 2, vx: 7.5, vz: 0, car: null });
    g.update(STEP, { x: 1, run: true });
    for (let k = 0; k < 10 && !(w.down > 0); k++) {
      s.player.vx = 7.5;
      g.update(STEP, { x: 1, run: true });
    }
    assert.ok(w.down > 0, 'a charge puts them down');
    assert.ok(!Object.values(s.facts).some((f) => f.kind === 'shove' && +f.id.slice(1) >= facts), 'the first one is an accident');
    run(g, 5);
    const v = s.walkers.find(
      (x) => x !== w && !x.inside && !roomAt(x.x, x.z),
    ); /* out in the street, not in a shop, where the game lets you in only by the door */
    Object.assign(v, { path: null, chat: 999, stare: 0, sit: null });
    Object.assign(s.player, { x: v.x - .8, z: v.z, vx: 7.5, vz: 0, move: null });
    for (let k = 0; k < 10 && !(v.down > 0); k++) {
      s.player.vx = 7.5;
      g.update(STEP, { x: 1, run: true });
    }
    assert.ok(v.down > 0, 'the second charge puts them down');
    assert.ok(
      Object.values(s.facts).some((f) => f.kind === 'shove' && +f.id.slice(1) >= facts),
      'a second inside the minute is a misdeed',
    );
  }
});

test('someone running straight at them: they step aside', () => {
  const { g, s, w } = meet(4);
  w.chat = 0;
  w.stay = 60;
  w.path = null;
  const x0 = w.x,
    z0 = w.z;
  Object.assign(s.player, { x: w.x, z: w.z - 6, vx: 0, vz: 6, car: null, move: null });
  for (let k = 0; k < 12; k++) {
    s.player.vz = 6;
    g.update(STEP, { z: 1, run: true });
  }
  assert.ok(Math.hypot(w.x - x0, w.z - z0) > .2, 'stood their ground');
});

test('a car coming fast: they jump out of the way, and if they are hit they go down and it is a misdeed', () => {
  {
    const { g, s, w } = meet(3);
    const van = g.car('van');
    Object.assign(van, { x: w.x, z: w.z - 14, a: 0, v: 9 });
    s.player.car = 'van';
    let dodged = false;
    const emit = g.emit.bind(g);
    g.emit = (t, e) => {
      if (t === 'dodge') dodged = true;
      return emit(t, e);
    };
    for (let k = 0; k < 45; k++) {
      van.v = 9;
      g.update(STEP, {});
    }
    assert.ok(dodged, 'never saw it coming');
  }
  {
    const { g, s, w } = meet(3);
    const van = g.car('van'),
      n = s.nextFact;
    Object.assign(van, { x: w.x, z: w.z - 3, a: 0, v: 12 });
    s.player.car = 'van';
    w.dodged = true;
    const keep = w.x;
    for (let k = 0; k < 20 && !(w.down > 0); k++) {
      w.x = keep;
      van.v = 12;
      g.update(STEP, {});
    }
    assert.ok(w.down > 0, 'not knocked down');
    assert.ok(Object.values(s.facts).some((f) => f.kind === 'knock' && +f.id.slice(1) >= n));
    assert.ok(!inWall(w, .05));
  }
});

test('what a passer-by sees, they stop and stare at, and pass on to the next person they meet', () => {
  const { g, s, w } = meet(6);
  const fact = witness(g, 'theft', { x: w.x + 4, z: w.z }).fact;
  assert.ok(w.stare > 0 || w.flee > 0, 'they did not react');
  assert.equal(w.saw?.fact, fact.id);
  const id = Object.keys(s.npcs).find((x) => !s.minds[x].beliefs[fact.id] && !s.npcs[x].inside);
  const n = s.npcs[id];
  Object.assign(n, { x: w.x + 1.2, z: w.z, chat: 0 });
  w.stare = 0;
  w.flee = 0;
  w.chat = 0;
  g.update(STEP, {});
  Object.assign(n, { x: w.x + 1.2, z: w.z });
  for (let k = 0; k < 3 && !s.minds[id].beliefs[fact.id]; k++) g.update(STEP, {});
  const b = s.minds[id].beliefs[fact.id];
  assert.ok(b, `${id} heard nothing`);
  assert.equal(b.src, 'passer');
  assert.ok(b.conf < .8);
  assert.equal(w.saw, null, 'told once');
});

test('saved and loaded with the rest; an older save gets its passers-by', () => {
  const g = new Game(8);
  run(g, 200);
  const b = Game.load(g.save());
  assert.equal(JSON.stringify(b.state.walkers), JSON.stringify(g.state.walkers));
  const old = JSON.parse(g.save());
  delete old.walkers;
  const c = Game.load(JSON.stringify(old));
  assert.equal(c.state.walkers.filter((w) => !w.local).length, COUNT);
});

test('walking along the pavement past a car that is pulling in: nobody stops for it, and it is not kept waiting', () => {
  const g = new Game(3),
    s = g.state;
  s.t = 11 * HOUR;
  g.step(1 / 30, {});
  const w = s.walkers.find((q) => !q.inside && !q.house && !q.drive);
  s.walkers = [w];
  Object.assign(s.player, { x: 300, z: 45 });
  const H = { x: 121.4, z: 133.1 };
  Object.assign(w, {
    ...H,
    goal: 'way3',
    want: { key: 'way3', to: { x: 133.2, z: 133.2 } },
    path: [{ x: 133.2, z: 133.2 }],
    stay: 0,
    wait: 0,
    sit: null,
    inside: false,
  });
  const c = s.traffic[0];
  s.traffic = [c];
  const hold = () => Object.assign(c, { i: 3, j: 3, d: 2, u: 15, x: 123, z: 134.6, a: -Math.PI / 2, v: 0, kept: 9 });
  hold();
  const from = w.x;
  for (let k = 0; k < 90; k++) {
    g.step(1 / 30, {});
    hold();
  }
  assert.ok(w.x - from > 1.5, `${(w.x - from).toFixed(2)} m along the pavement in three seconds`);
});
