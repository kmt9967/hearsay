// The east side's work, the time trials, the postcards, the way to the marker, and the people who live out there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { openFloor } from '../src/core/halls.js';
import { BUILDINGS, NODES, VENUES, collide, groundAt, inWall, roomAt, route, walled } from '../src/core/city.js';
import { CARDS, GATE, PRIZE, TRIALS, medalOf, sideWork, venueDoor } from '../src/core/outings.js';
import { ROOMS } from '../src/core/rooms.js';
import { SOLIDS, overlap } from '../src/core/solids.js';
import { COUNT, OLD, newWalkers } from '../src/core/walkers.js';
import { wayTo } from '../src/ui/way.js';

const start = (seed = 5, hour = 11) => {
  const g = new Game(seed);
  g.state.t = hour * 20;
  g.state.traffic = [];
  g.state.respawn = [];
  g.update(1 / 30, {});
  g.drain();
  return { g, s: g.state, p: g.state.player };
};
const quiet = (g, n) => {
  for (let k = 0; k < n; k++) {
    g.state.traffic = [];
    g.update(1 / 30, {});
  }
};
/** Puts the player at the wheel of the van, standing still, somewhere. */
const driveTo = (g, x, z, a = 0) => {
  const c = g.car('van'),
    p = g.state.player;
  Object.assign(c, { x, z, a, v: 0, u: 0, w: 0 });
  Object.assign(p, { car: 'van', x, z, vx: 0, vz: 0, room: null, board: null });
  return c;
};

test('every postcard can be stood next to, is found once, and the set pays', () => {
  const { g, s, p } = start();
  const money = s.money;
  CARDS.forEach(([x, z, title], n) => {
    const spot = [
      [0, 0],
      [1.2, 0],
      [-1.2, 0],
      [0, 1.2],
      [0, -1.2],
    ]
      .map(([a, b]) => ({ x: x + a, z: z + b }))
      .find((q) => {
        const was = { ...q };
        collide(q, .4);
        return Math.hypot(q.x - was.x, q.z - was.z) < .05 && !SOLIDS.some((o) => overlap(was, .35, o));
      });
    assert.ok(spot, `${title}: nowhere to stand by it`);
    Object.assign(p, { x: spot.x, z: spot.z, vx: 0, vz: 0 });
    g.update(1 / 30, {});
    assert.ok(
      g.actions().some((a) => a.id === `card:${n}`),
      `${title}: not offered`,
    );
    assert.ok(g.act(`card:${n}`));
    assert.ok(!g.actions().some((a) => a.id === `card:${n}`), `${title}: found twice`);
  });
  assert.equal(s.cards.length, CARDS.length);
  assert.ok(g.drain().some((e) => e.type === 'card' && e.all));
  assert.ok(s.money >= money + 5 * CARDS.length + 100);
});

test('a time trial starts on its line, counts its gates in order, gives a medal and keeps your best', () => {
  for (const t of TRIALS) {
    const { g, s } = start();
    const money = s.money,
      c = driveTo(g, t.start.x, t.start.z, t.start.a);
    g.update(1 / 30, {});
    assert.ok(g.act(`trial:${t.id}`), t.id);
    const jump = (q) => {
      Object.assign(c, { x: q.x, z: q.z, v: 0, u: 0 });
      g.update(1 / 30, {});
    };
    jump(t.gates[1]);
    assert.equal(s.trial.gate, 0, `${t.id}: the second gate does not count before the first`);
    t.gates.forEach(jump);
    assert.equal(s.trial, null, t.id);
    const e = g.drain().findLast((q) => q.type === 'trial');
    assert.equal(e.what, 'done');
    assert.equal(e.medal, 'gold');
    assert.equal(s.money, money + PRIZE.gold);
    assert.ok(s.best[t.id] > 0);
    driveTo(g, t.start.x, t.start.z, t.start.a);
    g.update(1 / 30, {});
    g.act(`trial:${t.id}`);
    t.gates.forEach(jump);
    assert.equal(s.money, money + PRIZE.gold, 'a medal is paid once');
    assert.ok(t.gold < t.silver && t.silver < t.bronze);
    assert.equal(medalOf(t, t.bronze + 1), null);
    for (const q of t.gates) assert.ok(!inWall(q, 1.5), `${t.id}: a gate in a wall`);
    assert.ok(GATE >= 8);
  }
});

test('leaving the car, or taking all day, ends a run', () => {
  const t = TRIALS[1],
    { g, s, p } = start();
  driveTo(g, t.start.x, t.start.z, t.start.a);
  g.update(1 / 30, {});
  g.act(`trial:${t.id}`);
  p.car = null;
  quiet(g, 30 * 13);
  assert.equal(s.trial, null);
  assert.equal(s.best, undefined);
  driveTo(g, t.start.x, t.start.z, t.start.a);
  g.update(1 / 30, {});
  g.act(`trial:${t.id}`);
  quiet(g, 30 * (t.bronze * 1.5 + 2));
  assert.equal(s.trial, null, 'too slow');
});

/** A game with one given kind of side work in hand. */
function withWork(kind) {
  for (let seed = 5; seed < 40; seed++) {
    const o = start(seed),
      j = o.s.offers.find((q) => q.kind === kind);
    if (j) {
      assert.ok(o.g.jobs.accept(j.id));
      return { ...o, j: o.s.job };
    }
  }
  throw new Error(`never offered: ${kind}`);
}
test('the diner, the grocer and the hotel have work: each can be done, pays, and is counted as custom, not as a rumour', () => {
  for (const [kind, hand] of [
    ['meal', 'dot'],
    ['supply', 'gus'],
    ['cab', 'vera'],
  ]) {
    const { g, s, p, j } = withWork(kind),
      money = s.money,
      favour = JSON.stringify(Object.fromEntries(Object.entries(s.minds).map(([k, m]) => [k, m.favour])));
    if (kind === 'cab') {
      const w = s.walkers.find((q) => q.id === j.walker);
      assert.ok(!w.inside && w.hired && Math.hypot(w.x - j.start.x, w.z - j.start.z) < 1, 'the guest waits at the door');
      driveTo(g, j.start.x, j.start.z + 4);
    } else Object.assign(p, { x: j.start.x, z: j.start.z });
    g.update(1 / 30, {});
    assert.equal(s.job.stage, 'deliver', kind);
    const stops = j.stops ? [...j.stops] : [j.spot];
    for (const q of stops) {
      if (kind === 'cab') driveTo(g, q.x, q.z + 3);
      else Object.assign(p, { x: q.x, z: q.z, vx: 0, vz: 0 });
      g.update(1 / 30, {});
    }
    assert.equal(s.job, null, `${kind}: done`);
    assert.ok(s.money >= money + j.pay, kind);
    assert.equal(s.custom[hand], 1);
    assert.equal(
      JSON.stringify(Object.fromEntries(Object.entries(s.minds).map(([k, m]) => [k, m.favour]))),
      favour,
      'nobody in the story thinks better or worse of you for it',
    );
    if (kind === 'cab') {
      const w = s.walkers.find((q) => q.id === j.walker);
      assert.ok(!w.hired && !w.inside && Math.hypot(w.x - j.spot.x, w.z - j.spot.z) < 8, 'the guest is out, at the right place');
    }
  }
});
test('every address the side work sends you to can be reached, and giving a job back lets the guest go', () => {
  const s = { seed: 3 };
  for (let n = 0; n < 120; n++) {
    const j = sideWork(s);
    for (const q of [j.start, ...(j.stops ?? [j.spot])]) {
      assert.ok(!inWall(q, .5), `${j.title}: in a wall ${q.x},${q.z}`);
      const w = route({ x: 296, z: 98.8 }, q);
      assert.ok(
        w.length && !w.slice(1).some((b, i) => walled(w[i], b)),
        `${j.title} to ${q.x},${q.z}: the way runs through a building`,
      );
    }
  }
  const { g, s: t, j } = withWork('cab');
  g.jobs.fail('given back');
  assert.equal(t.job, null);
  assert.ok(!t.walkers.find((q) => q.id === j.walker).hired);
});

test('the way to the marker keeps to the streets when you drive, and uses Ridge Road in the hills', () => {
  const on = (a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
    for (let k = 0; k <= n; k++) {
      const q = { x: a.x + ((b.x - a.x) * k) / Math.max(1, n), z: a.z + ((b.z - a.z) * k) / Math.max(1, n) };
      if (inWall(q, .5)) return false;
    }
    return true;
  };
  const spots = [
    { x: 138, z: 50 },
    { x: 350, z: 94 },
    { x: 490, z: 200 },
    { x: 94, z: 226 },
    { x: 570, z: 10 },
  ];
  for (const a of spots)
    for (const b of spots)
      if (a !== b) {
        const w = wayTo(a, b, true);
        for (let k = 1; k < w.length; k++) assert.ok(on(w[k - 1], w[k]), `${a.x},${a.z} to ${b.x},${b.z}: through a house`);
      }
  const up = wayTo({ x: 138, z: 50 }, { x: 377, z: -161 }, true);
  assert.ok(up.length > 20 && up.filter((q) => q.z < -4).length > 15, 'up the road, not straight over the hill');
});
test('out of a room by its door, and out of a forecourt by the side that is open', () => {
  for (const id of Object.keys(VENUES)) {
    const r = ROOMS[id],
      inside = { x: (r.x0 + r.x1) / 2 + 2, z: (r.z0 + r.z1) / 2 };
    assert.equal(roomAt(inside.x, inside.z), id);
    const w = route(inside, { x: 296, z: 98.8 });
    assert.ok(
      w.some((q) => Math.hypot(q.x - r.door.x, q.z - r.door.z) < 2),
      `${id}: not by the door`,
    );
    const d = venueDoor(id);
    for (const n of [NODES[0], NODES.at(-1), NODES[150]]) {
      const out = [d, ...route(d, n)];
      for (let k = 1; k < out.length; k++) assert.ok(!walled(out[k - 1], out[k]), `${id}: the way out runs through a building`);
    }
  }
});

test('the east has people of its own: they work there, some run, and nobody gets stuck all evening', () => {
  assert.equal(newWalkers().length, COUNT);
  const { g, s } = start(1, 8),
    was = {},
    held = {},
    seen = new Set();
  let stuck = null;
  for (let k = 0; k < 14 * 20 * 30; k++) {
    s.traffic = [];
    g.update(1 / 30, {});
    for (const w of s.walkers) if (!w.inside && w.x > 320) seen.add(w.id);
    if (k % 900 === 899)
      for (const w of s.walkers) {
        const p = was[w.id];
        held[w.id] = p && !w.inside && w.moving && Math.hypot(p.x - w.x, p.z - w.z) < 2 ? (held[w.id] ?? 0) + 1 : 0;
        if (held[w.id] >= 2) stuck ??= `${w.id} at ${w.x.toFixed(0)},${w.z.toFixed(0)}`;
        was[w.id] = { x: w.x, z: w.z };
      }
    if (k % 60 === 0) for (const w of s.walkers) if (!w.inside) assert.ok(!inWall(w, .1) || openFloor(w), `${w.id} in a wall`);
  }
  assert.equal(stuck, null);
  assert.ok(seen.size >= COUNT - OLD - 3, `${seen.size} out and about in the east`);
  assert.ok(s.walkers.filter((w) => w.run != null && w.lap >= 1).length >= 3, 'the runners ran');
});
test('getting up from a bench in a courtyard works, with the bench in the way', () => {
  const { g, s } = start(1),
    w = s.walkers[33];
  Object.assign(w, { x: 554, z: 72.4, inside: false, goal: null, path: null, sit: null, stay: 0 });
  quiet(g, 600);
  assert.ok(Math.hypot(w.x - 554, w.z - 72.4) > 8, 'still there');
});
test('a game saved before all this loads, with the new people in it', () => {
  const { g } = start(),
    old = JSON.parse(JSON.stringify(g.state));
  old.walkers.length = OLD;
  for (const k of ['custom', 'cards', 'best', 'trial', 'side', 'flat']) delete old[k];
  const n = new Game(5, old);
  quiet(n, 60);
  assert.equal(n.state.walkers.filter((w) => !w.local).length, COUNT);
  assert.ok(groundAt(1, 1) >= 0 && BUILDINGS.length > 100);
});
test('behind a garden fence, people find the way out instead of walking on the spot against it', () => {
  for (const [x, z] of [
    [60, 60],
    [59.1, 58.8],
    [104, 60],
    [148, 104],
  ]) {
    // in front gardens, with a fence between them and the street
    const { g, s } = start(1),
      n = s.npcs.odile;
    for (const q of Object.values(s.npcs)) q.inside = true;
    s.walkers.length = 0;
    s.gossipClock = 1e9;
    if (inWall({ x, z }, .4)) continue;
    Object.assign(n, { x, z, inside: false, path: null, goal: null, chat: 0 });
    let far = 0;
    for (let k = 0; k < 30 * 25; k++) {
      s.traffic = [];
      g.update(1 / 30, {});
      far = Math.max(far, Math.hypot(n.x - x, n.z - z));
    }
    assert.ok(far > 8 || n.inside, `still at ${n.x.toFixed(1)}, ${n.z.toFixed(1)}`);
  }
});
