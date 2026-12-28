// Evenings: friends who call at each other's houses, drivers who go out before they go home, and what is passed on over a table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { homeAt, homeWalls, LIST } from '../src/core/homes.js';
import { on } from '../src/core/decks.js';
import { BY_NUM, gateOf, residentOf } from '../src/core/living.js';
import { atTable, friendsOf, tonight } from '../src/core/calls.js';
import { DRIVERS, carOf, goesOut, hauntOf, spotsOf } from '../src/core/commute.js';
import { atWork } from '../src/core/atwork.js';
const DT = 1 / 30,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  dry = (g) => {
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
    return g;
  };
/** A friend a few steps from the gate of a house whose owner is in, and you across the road. */
function call(num, seed = 9, hour = 18.6) {
  const g = dry(new Game(seed)),
    s = g.state,
    h = BY_NUM[num],
    w = s.walkers.find((q) => q.id === friendsOf(s, h)[0]),
    host = residentOf(s, h),
    G = gateOf(h);
  s.t = hour * 20;
  s.called = 1;
  Object.assign(host, {
    inside: true,
    goal: 'home',
    path: null,
    sit: null,
    lv: undefined,
    at: { phase: 'home', spot: null },
    expects: 1,
  });
  Object.assign(w, {
    x: G.x + 3,
    z: G.z + h.door.out * .4,
    inside: false,
    goal: null,
    path: null,
    at: null,
    shop: null,
    sit: null,
    stay: 0,
    calling: { house: num, day: 1 },
  });
  const stand = () =>
    Object.assign(s.player, { x: G.x + 8, z: G.z + h.door.out * .5, lv: 0, h: 0, vx: 0, vz: 0, hidden: true, hp: 100 });
  stand();
  return { g, s, h, w, host, G, stand };
}
const heard = (s, id) => (s.facts[id] = { id, kind: 'theft', t: s.t, x: 0, z: 0, coat: 'grey', hat: null, paint: null });

test('who calls where is settled a day at a time: nobody at two houses, and nobody out who expects company', () => {
  const s = new Game(5).state;
  let calls = 0;
  for (let day = 1; day <= 20; day++) {
    const q = tonight(s, day),
      who = Object.values(q),
      hosts = Object.keys(q).map((id) => `b${BY_NUM[id].who}`);
    calls += who.length;
    assert.equal(new Set(who).size, who.length);
    assert.ok(!who.some((id) => hosts.includes(id)));
  }
  assert.ok(calls > 30, `${calls} calls in twenty days`);
  for (const h of LIST)
    if (h.who !== undefined)
      for (const id of friendsOf(s, h)) assert.ok(!DRIVERS.some(([k]) => `b${k}` === id) && +id.slice(1) < 40);
});
for (const num of [121, 141, 223])
  test(`a call at number ${num}, seen from the road: a knock, let in, a table, and home, with no jump and no wall walked through`, () => {
    const { g, s, h, w, host, stand } = call(num),
      seen = [],
      ev = [];
    let was = null,
      sat = 0;
    heard(s, 'f901');
    w.saw = { fact: 'f901', t: s.t, conf: .7 };
    for (let n = 0; n < 30 * 110 && !(seen.includes('back') && !w.at); n++) {
      stand();
      g.step(DT, {});
      for (const e of g.drain()) if (/^call|worktalk/.test(e.type)) ev.push(e.type);
      const A = w.at;
      if (A?.phase && seen.at(-1) !== A.phase) seen.push(A.phase);
      const now = { x: w.x, z: w.z, y: (w.lv ?? 0) + (w.h ?? 0), a: A?.phase };
      if (was?.a && now.a) {
        assert.ok(dist(was, now) < .13, `moved ${dist(was, now).toFixed(2)} m at once, ${was.a}`);
        assert.ok(Math.abs(now.y - was.y) < .3, `stepped ${(now.y - was.y).toFixed(2)} m, ${was.a}`);
      }
      was = now;
      if (A && (A.phase === 'home' || A.phase === 'go') && !A.sat && !(A.k > 0) && homeAt(w.x, w.z) === h) {
        const p = { x: w.x, z: w.z };
        on({ lv: w.lv }, () => homeWalls(h, p, .2));
        assert.ok(dist(p, w) < .09, `${dist(p, w).toFixed(2)} m into something at ${w.x.toFixed(1)}, ${w.z.toFixed(1)}`);
      }
      if (atTable(s, num)) {
        sat++;
        assert.ok(dist(w, host) > 1.2 && dist(w, host) < 2.2);
        assert.ok(Math.cos(w.a - host.a) < -.98, 'not face to face');
      }
    }
    assert.deepEqual(seen, ['up', 'knock', 'in', 'home', 'go', 'back']);
    assert.deepEqual(
      ev.filter((e) => e !== 'worktalk'),
      ['callknock', 'calledin', 'calledout'],
    );
    assert.ok(sat > 30 * 20, `sat together ${(sat / 30).toFixed(0)} s`);
    assert.ok(ev.includes('worktalk') && host.knew?.includes('f901') && w.knew.includes('f901'), 'nothing told');
    assert.ok(!host.at.guest && !w.calling && !w.lv);
  });
test('nobody in: they knock, wait a little, and go home', () => {
  const { g, s, w, host, stand } = call(141);
  Object.assign(host, { at: null, inside: true, goal: 'market', x: -60, z: -200, stay: 1e4 });
  const ev = [];
  for (let n = 0; n < 30 * 40 && (w.at || n < 30 * 15); n++) {
    stand();
    host.goal = 'market';
    host.at = null;
    host.stay = 1e4;
    g.step(DT, {});
    ev.push(
      ...g
        .drain()
        .filter((e) => /^call/.test(e.type))
        .map((e) => e.type),
    );
  }
  assert.deepEqual(ev, ['callknock']);
  assert.ok(!w.at && !w.calling);
  assert.ok(s.t > 0);
});
test('knocked over on the garden path: off the porch, on their own feet again, and the host is not left waiting', () => {
  const { g, w, host, stand } = call(121);
  for (let n = 0; n < 30 * 40 && !host.at?.guest; n++) {
    stand();
    g.step(DT, {});
  }
  assert.ok(host.at.guest);
  w.goal = null;
  w.path = null;
  w.at.t = 0;
  w.calling = null;
  stand();
  g.step(DT, {});
  assert.ok(!w.at && !host.at.guest && !w.lv);
  for (let n = 0; n < 30 * 20; n++) {
    stand();
    g.step(DT, {});
  }
  assert.ok(!w.at?.visit);
});
test('a game saved at the table goes on at the table', () => {
  const { g, s, w, stand } = call(262);
  for (let n = 0; n < 30 * 60 && !atTable(s, 262); n++) {
    stand();
    g.step(DT, {});
  }
  assert.ok(atTable(s, 262));
  const h = dry(Game.load(g.save()));
  for (let n = 0; n < 30 * 40; n++) {
    g.step(DT, {});
    h.step(DT, {});
  }
  const v = h.state.walkers.find((q) => q.id === w.id);
  assert.deepEqual(
    [v.x, v.z, v.goal, v.at],
    [w.x, w.z, w.goal, w.at].map((q) => (q === undefined ? undefined : JSON.parse(JSON.stringify(q)))),
  );
});
test('somebody you wronged in their own home warns a friend who has a house, and that door is shut to you too', () => {
  const { g, s, h, w, host, stand } = call(141);
  w.house = undefined;
  host.cross = s.t;
  let warned = false;
  for (let n = 0; n < 30 * 60 && !warned; n++) {
    stand();
    g.step(DT, {});
    warned ||= g.drain().some((e) => e.type === 'warned' && e.house === h.id && e.to === w.id);
  }
  assert.ok(warned && w.cross === host.cross);
});
test('walk in on two friends and both have it to tell', () => {
  const { g, s, h, w, host, stand } = call(141);
  for (let n = 0; n < 30 * 60 && !atTable(s, 141); n++) {
    stand();
    g.step(DT, {});
  }
  g.drain();
  const q = h.P(3.6, 4.6);
  for (let n = 0; n < 30 * 3; n++) {
    Object.assign(s.player, { x: q.x, z: q.z, lv: h.spots.talk.lv, h: 0, hidden: false, home: 141 });
    g.step(DT, {});
  }
  const f = Object.values(s.facts).find((o) => o.kind === 'trespass');
  assert.ok(f);
  for (const o of [w, host]) assert.ok(o.saw?.fact === f.id || o.knew?.includes(f.id), `${o.id} has nothing to tell`);
});
test('two evenings in five a driver goes out first: parks by the place, stays, and drives home; one car all the way', () => {
  const g = dry(new Game(3)),
    s = g.state,
    day = [1, 2, 3]
      .map((d) => [d, DRIVERS.filter(([k]) => goesOut(k, d) && spotsOf(s)[`b${k}`].out).length])
      .sort((a, b) => b[1] - a[1])[0][0];
  Object.assign(s.player, { x: -60, z: -200, hidden: true });
  s.t = ((day - 1) * 24 + 15.5) * 20;
  const at = spotsOf(s);
  for (const [k] of DRIVERS) {
    const w = s.walkers[k],
      q = at[w.id].work,
      c = s.cars.find((o) => o.id === carOf(k));
    Object.assign(c, { x: q.x, z: q.z, a: q.a });
    Object.assign(w, { x: q.x + 3, z: q.z + 3, goal: w.work, path: null, inside: true, stay: 5, drive: null });
  }
  const out = new Set(),
    inn = new Set(),
    home = new Set();
  for (let n = 0; n < 30 * 20 * 11.5; n++) {
    g.step(DT, {});
    for (const [k] of DRIVERS) {
      const w = s.walkers[k],
        c = [...s.cars, ...s.traffic].filter((o) => o.id === carOf(k));
      assert.equal(c.length, 1);
      if (w.atout && !w.drive && dist(c[0], at[w.id].out) < 3) {
        out.add(k);
        if (w.goal === hauntOf(w, k)) inn.add(k);
      }
      if (out.has(k) && !w.drive && dist(c[0], at[w.id].home) < 3) home.add(k);
    }
  }
  assert.ok(out.size >= 2, `${out.size} went out`);
  assert.ok(inn.size >= out.size - 1, 'and stayed by the car');
  assert.ok(home.size >= out.size - 1, `${home.size} of ${out.size} home again`);
  const all = Object.values(at).flatMap((q) => [q.home, q.work, q.out].filter(Boolean));
  assert.ok(!all.some((a, i) => all.some((b, j) => j > i && dist(a, b) < 7)), 'two in one place');
});
test('what somebody saw goes round in the bar as it does at work', () => {
  const g = dry(new Game(7)),
    s = g.state,
    [a, b] = s.walkers.filter((w) => !w.house && w.work !== 'bar').slice(0, 2);
  s.t = 20 * 20;
  heard(s, 'f902');
  for (const n of Object.values(s.npcs)) if (n.goal === 'bar') n.goal = 'elsewhere';
  for (const w of s.walkers) if (w.goal === 'bar') w.goal = null;
  for (const w of [a, b]) Object.assign(w, { goal: 'bar', path: null, inside: true, drive: null, at: null });
  a.saw = { fact: 'f902', t: s.t, conf: .7 };
  for (let n = 0; n < 30 * 60 && !b.saw; n++) {
    s.t += DT;
    atWork(g, DT);
  }
  assert.ok(b.saw && !a.saw);
  assert.ok(g.drain().some((e) => e.type === 'worktalk' && e.place === 'bar'));
});
