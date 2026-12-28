// The SHOP's apprentice and the clinic's nurse: somebody serves whenever the door is open. And what belongs in the street stays there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import { Game } from '../src/core/game.js';
import { HANDS, called, counterLine } from '../src/core/counter.js';
import { ROOMS } from '../src/core/rooms.js';
import { BUILDINGS, HOURS, collide, isOpen } from '../src/core/city.js';
import { GRACE } from '../src/core/indoors.js';
import { wayAbout } from '../src/core/shops.js';

const PAIR = { tailor: ['marlo', 'teddy'], clinic: ['osei', 'orla'] };
/** In at the door, as you would, then up to the counter. */
function enter(g, id) {
  const p = g.state.player,
    r = ROOMS[id],
    d = r.door;
  Object.assign(p, { x: d.x, z: d.z + d.out * 5, room: null, car: null, vx: 0, vz: 0 });
  g.step(1 / 30, {});
  Object.assign(p, { x: d.x, z: d.z - d.out * .9 });
  g.step(1 / 30, {});
  Object.assign(p, r.serve);
  g.step(1 / 30, {});
  g.drain();
  assert.equal(p.room, id);
  return p;
}

test('there is always somebody to serve you while the SHOP and the clinic are open, the one in charge first', () => {
  for (const [id, [boss, aide]] of Object.entries(PAIR))
    for (const seed of [44, 3]) {
      const g = new Game(seed),
        seen = new Set();
      g.state.player.hidden = true;
      for (let k = 0; k < 16; k++) {
        g.skip(1.5);
        g.drain();
        if (!isOpen(id, g.hour() % 24)) continue;
        g.state.player.hidden = false;
        const p = enter(g, id),
          n = g.state.npcs[boss];
        for (let q = 0; q < 300; q++) {
          const now = g.server(id);
          assert.ok(now, `${id} at ${g.hour()}: nobody`);
          seen.add(now);
          if (n.indoor?.path?.length > 3) assert.equal(g.server(id), aide, 'not served by somebody still at the door');
          g.step(1 / 30, {});
          if (n.indoor) assert.ok(Number.isFinite(n.indoor.x) && Number.isFinite(n.indoor.z));
        }
        const by = g.server(id);
        if (isOpen(id, g.hour() % 24))
          assert.equal(by, n.inside && n.goal === id && n.indoor?.out == null && !(n.indoor?.path?.length > 1) ? boss : aide);
        seen.add(by);
        Object.assign(p, { x: ROOMS[id].door.x, z: ROOMS[id].door.z + ROOMS[id].door.out * 5 });
        g.step(1 / 30, {});
        p.hidden = true;
      }
      assert.deepEqual([...seen].sort(), [boss, aide].sort(), `${id}, seed ${seed}`);
    }
});

test('the nurse patches you up and the apprentice sells and cuts hair, by name', () => {
  const g = new Game(44),
    s = g.state;
  s.t = 12 * 20;
  for (const id of ['clinic', 'tailor']) Object.defineProperty(s.npcs[PAIR[id][0]], 'inside', { get: () => false, set() {} });
  const p = enter(g, 'clinic');
  p.hp = 40;
  s.money = 60;
  const a = g.actions().find((q) => q.id === 'heal');
  assert.equal(a.label, 'Have Nurse Orla see to you (8)');
  g.act('heal');
  assert.deepEqual([p.hp, s.money, s.custom.orla], [100, 52, 1]);
  enter(g, 'tailor');
  assert.ok(g.actions().some((q) => q.id === 'shop:clothes' && /Teddy/.test(q.label) && !q.off));
  assert.ok(g.wear('coat:mustard'));
  assert.equal(s.custom.teddy, 1);
  Object.assign(p, { x: ROOMS.tailor.chair.x, z: ROOMS.tailor.chair.z + .9 });
  g.step(1 / 30, {});
  assert.ok(g.actions().some((q) => q.id === 'shop:hair' && /Teddy cuts/.test(q.label) && !q.off));
  assert.ok(g.haircut('buzz', 'blond'));
  assert.equal(s.custom.teddy, 2);
  for (const id of ['teddy', 'orla'])
    for (const what of ['first', 'back', 'regular', 'wary', 'sold', 'short']) assert.ok(counterLine(id, what), `${id}: ${what}`);
});

test('people are called by the name you would use', () => {
  assert.deepEqual(['Dr. Kofi Osei', 'Warden Ilse Korr', 'Marlo Stitch', 'Rook'].map(called), [
    'Dr. Osei',
    'Warden Korr',
    'Marlo',
    'Rook',
  ]);
});

test('they have a clear place to work and a way to the counter', () => {
  for (const id of Object.keys(PAIR)) {
    const r = ROOMS[id],
      q = { ...r.aide };
    collide(q, .3);
    assert.ok(Math.hypot(q.x - r.aide.x, q.z - r.aide.z) < .02, `${id}: stands in the furniture`);
    const way = wayAbout(r, r.aide, r.staff);
    assert.ok(way?.length, `${id}: no way to the counter`);
    let a = r.aide;
    for (const b of way) {
      for (let k = 0; k <= 20; k++) {
        const o = { x: a.x + ((b.x - a.x) * k) / 20, z: a.z + ((b.z - a.z) * k) / 20 },
          was = { ...o };
        collide(o, .22);
        assert.ok(Math.hypot(o.x - was.x, o.z - was.z) < .06, `${id}: through the furniture`);
      }
      a = b;
    }
  }
  assert.equal(Object.values(HANDS).filter((h) => h.aide).length, 2);
});

test('nothing on wheels goes in at a door made for people, and you can still walk in', () => {
  for (const b of BUILDINGS.filter((q) => q.hollow))
    for (const id of ['k0', 'van']) {
      const g = new Game(44),
        s = g.state,
        p = s.player,
        h = b.hollow,
        d = h.door,
        c = g.car(id);
      s.t = 12 * 20;
      s.traffic = [];
      Object.assign(c, { x: d.x, z: d.z + d.out * 4, a: d.out > 0 ? Math.PI : 0, v: 0, u: 0, w: 0 });
      Object.assign(p, { x: c.x, z: c.z, a: c.a, car: id, room: null, board: null });
      for (let k = 0; k < 100; k++) {
        g.step(1 / 30, { x: 0, z: -1 });
        g.drain();
        assert.ok((c.z - d.z) * d.out > 0, `${id} in at ${b.place ?? b.venue}`);
      }
    }
});

test('the half-size pictures of people still say which part is cloth', async () => {
  const dir = new URL('../public/assets/', import.meta.url),
    share = async (f) => (await sharp(f).ensureAlpha().extractChannel(3).stats()).channels[0].mean;
  for (const f of readdirSync(new URL('people/', dir)).filter((n) => /^[a-z]+\d*\.webp$/.test(n))) {
    const [a, b] = await Promise.all(['people/', 'half/people/'].map((d) => share(readFileSync(new URL(d + f, dir)))));
    assert.ok(Math.abs(a - b) < 3, `${f}: ${a.toFixed(1)} against ${b.toFixed(1)}; run tools/small.py`);
  }
});

test('whoever works here comes in at the door behind you, walks round the counter, and leaves the same way', () => {
  const g = new Game(44),
    s = g.state,
    p = s.player,
    r = ROOMS.tailor,
    n = s.npcs.marlo,
    d = r.door;
  p.hidden = true;
  while (g.hour() < 11.1) g.skip(.1);
  g.drain();
  p.hidden = false; /* an hour when the day has him on the step outside */
  Object.assign(n, {
    x: d.x + 3,
    z: d.z + d.out * 2,
    goal: 'tailor',
    inside: false,
    path: null,
    moving: false,
    chat: 0,
    rest: 99,
  });
  enter(g, 'tailor');
  assert.ok(n.inside && n.indoor);
  /* at most a step indoors and one in the street, in the same moment */ let was = { x: n.indoor.x, z: n.indoor.z },
    inDoor = false,
    far = 0;
  const watch = (stop) => {
    for (let k = 0; k < 900 && !stop(); k++) {
      g.step(1 / 30, {});
      const q = n.indoor ?? n,
        a = { x: q.x, z: q.z };
      far = Math.max(far, Math.hypot(a.x - was.x, a.z - was.z));
      was = a;
      if (Math.abs(q.x - d.x) < .75 && Math.abs(q.z - d.z) < .2) inDoor = true;
      if (n.indoor?.path?.length && Math.abs(q.z - d.z) > .8) {
        const c = { x: q.x, z: q.z };
        collide(c, .2);
        assert.ok(Math.hypot(c.x - q.x, c.z - q.z) < .12, `into something at ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`);
      }
    }
  };
  watch(() => g.server('tailor') === 'marlo' && !n.indoor.path);
  assert.equal(g.server('tailor'), 'marlo');
  assert.ok(inDoor, 'not by the door');
  assert.ok(far < .21, `a jump of ${far.toFixed(2)} m`);
  assert.ok(Math.hypot(n.indoor.x - r.staff.x, n.indoor.z - r.staff.z) < .05);
  inDoor = false;
  n.sent = { x: d.x + 30, z: d.z + d.out * 3 };
  watch(() => !n.inside);
  assert.ok(!n.inside && inDoor);
  assert.ok(far < .21, `a jump of ${far.toFixed(2)} m`);
  assert.equal(g.server('tailor'), 'teddy');
});

test('at closing time you are told, served a little longer, told again, and then they go home', () => {
  for (const id of ['tailor']) {
    const g = new Game(44),
      s = g.state,
      p = s.player,
      shut = HOURS[id][1];
    p.hidden = true;
    while (g.hour() < shut - .3) g.skip(.1);
    p.hidden = false;
    Object.defineProperty(s.npcs.marlo, 'inside', { get: () => false, set() {} });
    enter(g, id);
    const heard = [],
      hand = g.server(id);
    assert.ok(hand);
    for (let k = 0; k < 30 * 80; k++) {
      g.step(1 / 30, {});
      for (const e of g.drain()) if (e.type === 'closing') heard.push([e.id, e.n, +(g.hour() - shut).toFixed(1)]);
      const since = g.hour() - shut;
      if (since > 0 && since < GRACE - .05) assert.equal(g.server(id), hand);
      if (since > GRACE) assert.equal(g.server(id), null);
    }
    assert.deepEqual(heard, [
      [hand, 1, 0],
      [hand, 2, 1.8],
      [hand, 3, 3],
    ]);
    assert.ok(counterLine(hand, 'closing', 0) !== counterLine(hand, 'closing', 1));
    assert.equal(p.room, id, 'nobody is locked in or thrown out');
    Object.assign(p, { x: ROOMS[id].door.x, z: ROOMS[id].door.z + ROOMS[id].door.out * 5 });
    g.step(1 / 30, {});
    assert.equal(p.room, null);
  }
});

test('people keep their seats when somebody else gets up', () => {
  const g = new Game(3),
    s = g.state,
    p = s.player,
    r = ROOMS.bar;
  p.hidden = true;
  while (g.hour() < 19) g.skip(.1);
  p.hidden = false;
  const ids = ['tansy', 'wick', 'dov'].filter((id) => s.npcs[id]);
  for (const id of ids) Object.assign(s.npcs[id], { goal: 'bar', inside: true, came: 'bar', path: null, rest: 99 });
  enter(g, 'bar');
  for (const id of ids) Object.assign(s.npcs[id], { goal: 'bar', inside: true, came: 'bar' });
  const at = () => ids.map((id) => s.npcs[id].indoor?.k);
  g.step(1 / 30, {});
  const before = at();
  assert.equal(new Set(before).size, ids.length);
  s.npcs[ids[0]].inside = false;
  s.npcs[ids[0]].indoor = null;
  s.npcs[ids[0]].goal = null;
  s.npcs[ids[0]].x += 60;
  g.step(1 / 30, {});
  for (const id of ids.slice(1))
    if (s.npcs[id].inside && s.npcs[id].goal === 'bar') assert.equal(s.npcs[id].indoor.k, before[ids.indexOf(id)]);
});
