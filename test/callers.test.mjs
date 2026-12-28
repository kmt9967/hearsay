// A house of your own has a front door: neighbours who call on you of an evening, and what comes of letting them in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { BY_NUM, gateOf } from '../src/core/living.js';
import { callerOf } from '../src/core/calls.js';
import { homeAt, homeWalls } from '../src/core/homes.js';
import { on } from '../src/core/decks.js';
import { DRIVERS } from '../src/core/commute.js';
import { witness } from '../src/core/mind.js';
const DT = 1 / 30,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  dry = (g) => {
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
    return g;
  };
/** You in your own front room of an evening, and (unless `who` is null) a neighbour a few steps from the gate. */
function own(num, who = 'b18', hour = 18.6, seed = 9) {
  const g = dry(new Game(seed)),
    s = g.state,
    h = BY_NUM[num],
    p = s.player,
    G = gateOf(h),
    q = h.P(...(h.plan === 'side' ? [5, 1.6] : [1.9, 1.2]));
  s.t = hour * 20;
  s.homes ??= { own: {}, safe: 0, can: 0, seen: {} };
  s.homes.own[num] = 'own';
  s.called = 1;
  g.drain();
  Object.assign(p, { x: q.x, z: q.z, lv: .69, h: 0, home: num, hidden: false, car: null, room: null });
  const w = who && s.walkers.find((o) => o.id === who);
  if (w) {
    s.visited = 1;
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
      drive: null,
      calling: { house: num, day: 1, you: true },
    });
  }
  return { g, s, h, p, w, G };
}
const go = (g, sec, until, each) => {
    const ev = [];
    for (let n = 0; n < sec * 30; n++) {
      g.step(DT, {});
      ev.push(...g.drain());
      each?.();
      if (until?.()) break;
    }
    return ev;
  },
  can = (g, id) => g.actions().some((a) => a.id === id);
const seat = (h, p) => {
  const t = h.spots.talk;
  p.x = t.x + Math.cos(t.a) * .6;
  p.z = t.z - Math.sin(t.a) * .6;
};

for (const num of [104, 203, 244])
  test(`number ${num} is yours: a knock, you let them in, they sit at your table, and go home, through no wall and with no jump`, () => {
    const { g, s, h, p, w } = own(num),
      seen = [];
    let was = null,
      sat = false;
    const ev = go(
      g,
      120,
      () => seen.includes('back') && !w.at,
      () => {
        const A = w.at;
        if (A?.phase && seen.at(-1) !== A.phase) seen.push(A.phase);
        const now = { x: w.x, z: w.z, y: (w.lv ?? 0) + (w.h ?? 0), a: A?.phase };
        if (was?.a && now.a)
          assert.ok(dist(was, now) < .13 && Math.abs(now.y - was.y) < .3, `moved ${dist(was, now).toFixed(2)} m, ${was.a}`);
        was = now;
        if (A && (A.phase === 'home' || A.phase === 'go') && !A.sat && !(A.k > 0) && homeAt(w.x, w.z) === h) {
          const q = { x: w.x, z: w.z };
          on({ lv: w.lv }, () => homeWalls(h, q, .2));
          assert.ok(dist(q, w) < .09, `${dist(q, w).toFixed(2)} m into something`);
        }
        if (A?.phase === 'knock' && A.t > 2 && can(g, 'home:letin')) g.act('home:letin');
        if (A?.sat && !sat) {
          seat(h, p);
          if (can(g, 'home:join')) {
            g.act('home:join');
            sat = true;
          }
        }
      },
    );
    assert.deepEqual(seen, ['up', 'knock', 'in', 'home', 'go', 'back']);
    assert.ok(sat && p.sitting?.table);
    const says = ev.filter((e) => e.type === 'home' && e.id === w.id).map((e) => e.say);
    assert.equal(says[0], 'call');
    assert.ok(
      says.includes('gift') && says.includes('leave') && says.some((q) => ['good', 'bad', 'quiet'].includes(q)),
      says.join(),
    );
    assert.equal(p.bag.pie, 1);
    assert.ok(w.fond && ev.some((e) => e.type === 'fond'));
    assert.equal(s.homes.met[w.id], 1);
    assert.ok(!w.calling && !w.lv && !callerOf(s, num));
  });
test('not tonight, or no answer: they go away again, and nobody comes in', () => {
  for (const no of [true, false]) {
    const { g, w } = own(203),
      seen = new Set();
    go(
      g,
      70,
      () => seen.has('back') && !w.at,
      () => {
        if (w.at) seen.add(w.at.phase);
        if (no && w.at?.phase === 'knock' && can(g, 'home:notnow')) g.act('home:notnow');
      },
    );
    assert.ok(seen.has('knock') && seen.has('back') && !seen.has('in'));
    assert.ok(!w.at && !w.calling && !w.fond);
  }
});
test('a pie comes with the first visit only', () => {
  const { g, s, h, p, w } = own(104);
  s.homes.met = { b18: 1 };
  go(
    g,
    80,
    () => p.sitting?.table,
    () => {
      if (can(g, 'home:letin')) g.act('home:letin');
      if (w.at?.sat) {
        seat(h, p);
        if (can(g, 'home:join')) g.act('home:join');
      }
    },
  );
  assert.ok(p.sitting?.table);
  assert.ok(!p.bag?.pie);
});
test('of an ordinary evening somebody comes of their own accord, but not to a house that is not yours, nor when you are out', () => {
  let came = 0;
  for (const [num, seed] of [
    [104, 9],
    [203, 9],
    [244, 3],
  ]) {
    const { g, s, p, w: none } = own(num, null, 17.3, seed);
    assert.equal(none, null);
    s.called = 0;
    s.visited = undefined;
    go(g, 85, () => callerOf(s, num)?.at.phase === 'knock');
    const w = callerOf(s, num);
    if (w) {
      came++;
      assert.ok(!DRIVERS.some(([k]) => `b${k}` === w.id));
      assert.equal(p.home, num);
    }
  }
  assert.ok(came >= 2, `${came} of 3`);
  {
    const { g, s, p } = own(104, null, 17.3);
    delete s.homes.own[104];
    s.visited = undefined;
    go(g, 60);
    assert.ok(!s.walkers.some((w) => w.calling?.you));
    Object.assign(p, { home: null, lv: 0, x: 90, z: 140, hidden: true });
    s.homes.own[104] = 'own';
    go(g, 20);
    assert.ok(!s.walkers.some((w) => w.calling?.you));
  }
});
test('a neighbour who has sat with you looks the other way once, for something small, and only for a while', () => {
  const told = (fond) => {
    const g = dry(new Game(5)),
      s = g.state,
      p = s.player;
    g.drain();
    const w = s.walkers[18];
    s.walkers = [w];
    for (const n of Object.values(s.npcs)) {
      n.x += 5000;
    }
    Object.assign(p, { x: 90, z: 140, hidden: false });
    Object.assign(w, {
      x: 92,
      z: 140,
      a: Math.atan2(-1, 0),
      inside: false,
      goal: null,
      path: null,
      at: null,
      stay: 5,
      fond: fond === null ? undefined : s.t - fond,
    });
    witness(g, 'theft', { x: 90, z: 140 });
    return { kept: g.drain().some((e) => e.type === 'kept'), saw: !!w.saw, w };
  };
  const a = told(null);
  if (a.saw) {
    const b = told(10);
    assert.ok(b.kept && !b.saw && !b.w.fond);
    const c = told(480 * 4);
    assert.ok(!c.kept && c.saw);
  } else assert.fail('nothing was seen');
});
test('a game saved at your table goes on at your table', () => {
  const { g, s, h, p, w } = own(244);
  go(
    g,
    80,
    () => w.at?.sat && p.sitting?.table,
    () => {
      if (can(g, 'home:letin')) g.act('home:letin');
      if (w.at?.sat) {
        seat(h, p);
        if (can(g, 'home:join')) g.act('home:join');
      }
    },
  );
  assert.ok(p.sitting?.table);
  const k = dry(Game.load(g.save()));
  go(g, 25);
  go(k, 25);
  const v = k.state.walkers.find((q) => q.id === w.id);
  assert.deepEqual(JSON.parse(JSON.stringify([v.x, v.z, v.at])), JSON.parse(JSON.stringify([w.x, w.z, w.at])));
});
