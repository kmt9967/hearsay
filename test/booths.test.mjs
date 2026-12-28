// The changing booths: room to stand in, clothes tried on and paid for in there, customers taking turns, and hiding from the wardens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { collide } from '../src/core/city.js';
import { ROOMS } from '../src/core/rooms.js';
import { WARDENS, chased } from '../src/core/law.js';
import { wayAbout } from '../src/core/shops.js';
import { CHANGE, drawn } from '../src/core/booths.js';

const STEP = 1 / 30,
  SHOPS = Object.values(ROOMS).filter((r) => r.clothes),
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function inside(r, hour = 10.6, seed = 5) {
  const g = new Game(seed),
    s = g.state,
    p = s.player;
  g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
  p.hidden = true;
  while (g.hour() < hour) g.skip(.1);
  p.hidden = false;
  s.money = 100;
  Object.assign(p, { x: r.door.x, z: r.door.z - r.door.out, vx: 0, vz: 0 });
  g.update(STEP, {});
  assert.equal(p.room, r.id);
  g.drain();
  return { g, s, p };
}
const stand = (g, at) => {
  Object.assign(g.state.player, { x: at.x, z: at.z, vx: 0, vz: 0 });
  g.update(STEP, {});
};
const run = (g, sec, input = {}) => {
  const out = [];
  for (let k = 0; k < sec * 30; k++) {
    g.update(STEP, input);
    out.push(...g.drain());
  }
  return out;
};
const offer = (g, verb) => g.actions().find((a) => a.id?.startsWith(verb));
const after = (g, r, away = 9) => {
  const n = g.state.npcs[WARDENS[0]];
  for (const id of WARDENS) Object.assign(g.state.npcs[id], { inside: false, x: 600, z: 20 });
  Object.assign(n, {
    x: r.door.x + 2,
    z: r.door.z + r.door.out * away,
    chase: 9,
    last: { x: r.door.x, z: r.door.z },
    path: null,
    goal: null,
  });
  return n;
};

test('both clothes shops have two booths, with room to stand and a clear way to each', () => {
  assert.equal(SHOPS.length, 2);
  for (const r of SHOPS) {
    assert.equal(r.booths.length, 2, r.id);
    for (const b of r.booths) {
      for (const at of [b, b.front]) {
        const q = { x: at.x, z: at.z };
        collide(q, .34);
        assert.ok(dist(q, at) < .01, `${r.id} ${b.booth}`);
      }
      const w = wayAbout(r, { x: r.door.x, z: r.door.z - r.door.out }, b.front);
      assert.ok(w && dist(w[w.length - 1], b.front) < .4, r.id);
      assert.ok(Math.cos(b.a - Math.atan2(b.front.x - b.x, b.front.z - b.z)) > .999, 'you face out');
    }
  }
});
test('you walk in, turn round, buy there what you like, and step out again', () => {
  for (const r of SHOPS)
    for (const b of r.booths) {
      const { g, s, p } = inside(r);
      stand(g, { x: b.front.x - .5, z: b.front.z + (b.booth ? .35 : -.35) });
      assert.equal(g.wear('coat:red'), false, 'not from the floor');
      const a = offer(g, 'booth:try');
      assert.equal(a.id, `booth:try:${b.booth}`);
      assert.ok(g.act(a.id));
      let last = { x: p.x, z: p.z },
        fast = 0;
      const seen = [];
      for (let k = 0; k < 150 && p.booth?.phase !== 'in'; k++) {
        g.update(STEP, {});
        seen.push(...g.drain());
        fast = Math.max(fast, dist(p, last));
        last = { x: p.x, z: p.z };
        const q = { x: p.x, z: p.z };
        collide(q, .2);
        assert.ok(dist(q, p) < .02, 'through a side');
      }
      assert.equal(p.booth?.phase, 'in');
      assert.ok(fast < .06, `never jumps: ${fast}`);
      assert.ok(dist(p, b) < .05 && Math.cos(p.a - b.a) > .99);
      assert.ok(seen.some((e) => e.type === 'shop' && e.kind === 'booth'));
      assert.ok(g.wear('coat:red'));
      assert.equal(p.coat, 'red');
      assert.equal(s.money, 85);
      run(g, 1, { x: -1, z: 0 });
      assert.equal(p.booth, null);
      assert.equal(p.coat, 'red');
    }
});
test('with nobody serving there is nothing to try on', () => {
  const r = ROOMS.tailor,
    { g, s } = inside(r);
  stand(g, { x: r.booths[0].front.x, z: r.booths[0].front.z });
  s.npcs.marlo.inside = false;
  s.npcs.marlo.goal = 'cafe';
  const b = offer(g, 'booth:try');
  assert.ok(!b.off, 'the apprentice serves while Marlo is out');
  assert.equal(g.server('tailor'), 'teddy');
  s.t = Math.floor(s.t / 480) * 480 + 22 * 20;
  assert.equal(g.server('tailor'), null);
  const a = offer(g, 'booth:try');
  assert.ok(a.off);
  assert.equal(g.act(a.id), false);
});
test('behind the curtain and not seen going in, you wait until the wardens give up', () => {
  for (const r of SHOPS) {
    const { g, s, p } = inside(r),
      b = r.booths[0];
    stand(g, { x: b.front.x - .4, z: b.front.z });
    after(g, r);
    const a = offer(g, 'booth:hide');
    assert.ok(a, r.id);
    assert.ok(!offer(g, 'booth:try'));
    g.act(a.id);
    const out = run(g, 30);
    assert.ok(out.some((e) => e.type === 'behind' && !e.seen));
    assert.ok(out.some((e) => e.type === 'lost'));
    assert.ok(!out.some((e) => e.type === 'caught'));
    assert.ok(!chased(s));
    assert.ok(drawn(s, r, 0) && !drawn(s, r, 1));
    assert.ok(g.act('booth:out'));
    run(g, 1);
    assert.equal(p.booth, null);
    assert.ok(!drawn(s, r, 0));
    assert.ok(!p.hidden);
  }
});
test('a warden who watches you go in is not fooled, and the booth does not follow you to the wardens\u2019 door', () => {
  const r = ROOMS.tailor,
    { g, p } = inside(r),
    b = r.booths[0];
  stand(g, { x: b.front.x - .4, z: b.front.z });
  const n = after(g, r);
  assert.ok(g.act(offer(g, 'booth:hide').id));
  run(g, .7);
  Object.assign(n, { x: b.front.x - 5, z: b.front.z, path: null });
  const out = run(g, 6);
  assert.ok(out.some((e) => e.type === 'caught'));
  assert.equal(p.booth, null);
  Object.assign(p, { x: r.door.x, z: r.door.z - r.door.out });
  g.update(STEP, {});
  stand(g, { x: b.front.x - .4, z: b.front.z });
  Object.assign(after(g, r), { x: b.front.x - 6, z: b.front.z });
  assert.ok(!offer(g, 'booth:hide'), 'not while one is looking at you');
});
test('customers try things on too: one to a booth, behind the curtain, and out again', () => {
  let used = 0,
    shut = 0;
  for (const r of SHOPS)
    for (const seed of [5, 8]) {
      const { g, s, p } = inside(r, 10.6, seed),
        held = {};
      stand(g, { x: r.x0 + 14, z: (r.z0 + r.z1) / 2 });
      for (let k = 0; k < 30 * 150; k++) {
        g.update(STEP, {});
        g.drain();
        if (r.id === 'tailor') {
          s.npcs.marlo.inside = true;
          s.npcs.marlo.goal = 'tailor';
        }
        const at = s.walkers.filter((w) => w.shop?.room === r.id && !w.shop.hid && w.shop.to?.booth !== undefined);
        assert.equal(new Set(at.map((w) => w.shop.to.booth)).size, at.length, 'two for one booth');
        for (const w of at) {
          const n = w.shop.to.booth;
          if (w.shop.phase !== 'at') continue;
          if (!held[w.id]) used++;
          held[w.id] = (held[w.id] ?? 0) + STEP;
          assert.ok(dist(w, r.booths[n]) < .05);
          if (drawn(s, r, n)) shut++;
          assert.ok(w.shop.t < CHANGE + 14, 'stays in there');
        }
      }
      assert.ok(p.room === r.id);
    }
  assert.ok(used >= 3, `${used} customers`);
  assert.ok(shut > 30 * 5);
});
test('a booth somebody is in is not offered to you, and a game saved in one goes on', () => {
  const r = ROOMS.outfit,
    { g, s, p } = inside(r),
    b = r.booths[1];
  const w = s.walkers.find((q) => !q.shop && !q.local);
  Object.assign(w, {
    inside: true,
    goal: 'outfit',
    x: b.x,
    z: b.z,
    shop: { room: 'outfit', phase: 'at', to: b, t: 1, left: 1, until: 1e9 },
  });
  Object.assign(p, { x: b.front.x - .2, z: b.front.z });
  assert.equal(offer(g, 'booth:try')?.id, 'booth:try:0');
  Object.assign(w, { shop: null, inside: false, x: 700, z: 20 });
  stand(g, { x: b.front.x, z: b.front.z });
  g.act('booth:try:1');
  run(g, 4);
  assert.equal(p.booth?.phase, 'in');
  const o = new Game(5);
  o.state = JSON.parse(JSON.stringify(s));
  run(o, .5);
  assert.equal(o.state.player.booth.phase, 'in');
  assert.ok(offer(o, 'booth:look'));
  run(o, 1, { x: -1, z: 0 });
  assert.equal(o.state.player.booth, null);
  delete o.state.player.booth;
  run(o, .5);
});
test('standing behind a counter or a table does not keep a warden off: they walk round it', () => {
  for (const [id, spots] of [
    [
      'clinic',
      [
        [1, 1],
        [1, 4],
        [4, 1],
        [4, 4],
        [3, 3],
      ],
    ],
    [
      'electric',
      [
        [1, 1],
        [1, 4],
        [4, 1],
        [4, 4],
      ],
    ],
    [
      'tailor',
      [
        [1, 1],
        [1, 4],
        [4, 1],
        [4, 4],
      ],
    ],
    [
      'bar',
      [
        [1, 1],
        [1, 3],
        [4, 1],
        [4, 4],
      ],
    ],
  ]) {
    const r = ROOMS[id],
      kept = inside(r).g.save(),
      door = { x: r.door.x, z: r.door.z - r.door.out };
    let tried = 0;
    for (const [i, j] of spots) {
      const c = { x: r.x0 + ((r.x1 - r.x0) * i) / 5, z: r.z0 + ((r.z1 - r.z0) * j) / 5 };
      collide(c, .34);
      const way = wayAbout(r, door, c);
      if (!way?.length || dist(way.at(-1), c) > .4) continue; /* only where you can walk to yourself */
      const g = Game.load(kept),
        s = g.state;
      g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
      stand(g, c);
      for (const w of WARDENS) Object.assign(s.npcs[w], { inside: false, x: 600, z: 20 });
      Object.assign(s.npcs[WARDENS[0]], { ...door, chase: 9, last: { ...c }, path: null, goal: null });
      tried++;
      const out = run(g, 8);
      assert.ok(
        out.some((e) => e.type === 'caught'),
        `${id}: a warden never reached you at ${c.x.toFixed(1)}, ${c.z.toFixed(1)}`,
      );
    }
    assert.ok(tried >= 3, `${id}: ${tried} spots`);
  }
});
