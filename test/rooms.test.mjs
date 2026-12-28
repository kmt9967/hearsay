// The eight rooms you can walk into, the SHOP's clothes and haircuts, the counters, and what the town makes of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { BUILDINGS, ROOM_IDS as ENTER, VENUES, SHUT, collide, inWall, roomAt, sees } from '../src/core/city.js';
import { FLAT, ROOMS, roomSpot, viewed } from '../src/core/rooms.js';
import { HANDS, counterLine } from '../src/core/counter.js';
import { pointsAtPlayer } from '../src/core/mind.js';
import { SOLIDS, overlap } from '../src/core/solids.js';

const HOUR = 20,
  at = (g, h) => {
    g.state.t = h * HOUR;
    g.update(1 / 30, {});
  };
const walk = (g, x, z, steps = 90) => {
  for (let k = 0; k < steps; k++) g.update(1 / 30, { x, z });
};
/** A game at the given hour, the player on the pavement outside a room's door, facing in. */
function outside(id, hour = 11, seed = 11) {
  const g = new Game(seed),
    r = ROOMS[id],
    p = g.state.player;
  Object.assign(g.state, { traffic: [] });
  at(g, hour);
  Object.assign(p, { x: r.door.x, z: r.door.z + r.door.out * 2.2, vx: 0, vz: 0, car: null });
  g.update(1 / 30, {});
  return { g, r, p };
}
const inward = (r) => -r.door.out;

test('every room can be walked into through its door, and out again', () => {
  for (const id of ENTER) {
    const { g, r, p } = outside(id);
    walk(g, 0, inward(r), 75);
    assert.equal(p.room, id, `${id}: in (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    assert.ok(!inWall(p, .3), id);
    walk(g, 0, -inward(r), 120);
    assert.equal(p.room ?? null, null, `${id}: out again`);
  }
});

test('the walls, shop windows and closed doors keep you out', () => {
  for (const id of ENTER) {
    const { g, r, p } = outside(id);
    p.x = r.door.x + 5;
    walk(g, 0, inward(r), 90); // at a shop window: glass, not a gap
    assert.equal(p.room ?? null, null, `${id}: not through the window`);
    const b = outside(id, 2);
    walk(b.g, 0, inward(b.r), 90);
    if (['home', 'warden', 'diner', 'grand', 'flat'].includes(id)) {
      assert.equal(b.p.room, id, `${id} never shuts`);
      assert.ok(!SHUT.has(id), id);
      continue;
    } // your own room, and the wardens' desk at any hour
    assert.equal(b.p.room ?? null, null, `${id}: shut at two in the morning`);
    assert.ok(SHUT.has(id) || id === 'bar', id);
  }
  const { g, r, p } = outside('cafe', 20.9);
  walk(g, 0, inward(r), 60);
  assert.equal(p.room, 'cafe'); // in just before closing...
  at(g, 21.5);
  walk(g, 0, -inward(r), 150);
  assert.equal(p.room ?? null, null, 'never locked in'); // ...and still let out after
});

test('a hard tumble against a shop front never lands you inside', () => {
  for (const id of ENTER) {
    const { g, r, p } = outside(id);
    Object.assign(p, {
      x: r.door.x + 4,
      z: r.door.z + r.door.out * 1.2,
      vx: 0,
      vz: inward(r) * 26,
      h: .3,
      vy: 0,
      fall: { v: 26 },
    });
    for (let k = 0; k < 60; k++) g.update(1 / 30, {});
    assert.equal(p.room ?? null, null, id);
    assert.ok(!inWall(p, .3), id);
  }
});

test('a car cannot be driven into a room, door or no door', () => {
  for (const id of ENTER) {
    const r = ROOMS[id],
      q = { x: r.door.x, z: r.door.z - r.door.out * .4 };
    collide(q, .9, 0, true);
    assert.ok(!roomAt(q.x, q.z), id);
  }
});

test('the furniture is solid, and the gaps between it can be walked', () => {
  const kinds = new Set(Object.values(ROOMS).flatMap((r) => r.things.map((t) => t.kind)));
  for (const k of ['counter', 'table', 'rack', 'shelf', 'desk', 'bed']) assert.ok(kinds.has(k), k);
  const { g, r, p } = outside('cafe');
  walk(g, 0, inward(r), 60);
  const c = r.things.find((t) => t.kind === 'counter');
  Object.assign(p, { x: r.serve.x, z: r.serve.z });
  walk(g, 0, inward(r), 60);
  assert.ok(!SOLIDS.some((o) => o.kind === 'counter' && (overlap(p, .4, o)?.depth ?? 0) > .05), 'not into the counter');
  assert.ok(Math.abs(p.z - c.z0) < 1.2 || Math.abs(p.z - c.z1) < 1.2, 'stopped at it');
  for (const s of r.seats)
    assert.ok(
      !SOLIDS.some((o) => !['stool', 'bench', 'bed'].includes(o.kind) && (overlap(s, .25, o)?.depth ?? 0) > .05),
      `seat ${s.x},${s.z} is free`,
    );
});

test('whoever works there is behind the counter, and can be talked to and served by', () => {
  for (let h = 8.5; h < 18; h += .5) {
    const { g, p } = outside('tailor', h);
    walk(g, 0, -1, 75);
    if (p.room !== 'tailor') continue;
    if (!roomSpot(g.state, 'marlo')) continue;
    for (let k = 0; k < 600 && g.server('tailor') !== 'marlo'; k++) walk(g, 0, 0, 1);
    walk(g, 0, 0, 60);
    const sp = roomSpot(g.state, 'marlo');
    assert.ok(sp && !sp.walk); /* in at the door behind you and round the counter */
    Object.assign(p, { x: ROOMS.tailor.serve.x, z: ROOMS.tailor.serve.z });
    g.update(1 / 30, {});
    const acts = g.actions().map((a) => a.id);
    assert.ok(acts.includes('shop:clothes'), acts.join());
    assert.ok(
      acts.some((a) => a.startsWith('talk:') || a === 'talk'),
      'Marlo can be talked to',
    );
    return;
  }
  assert.fail('Marlo was never in the SHOP between 8.30 and 6 in the evening');
});

/** The player at the SHOP's counter with Marlo in. */
function atCounter(seed = 11) {
  for (let h = 8.5; h < 18; h += .5) {
    const { g, p } = outside('tailor', h, seed);
    walk(g, 0, -1, 75);
    if (!roomSpot(g.state, 'marlo')) continue;
    for (let k = 0; k < 600 && g.server('tailor') !== 'marlo'; k++) walk(g, 0, 0, 1);
    if (g.server('tailor') !== 'marlo') continue;
    Object.assign(p, { x: ROOMS.tailor.serve.x, z: ROOMS.tailor.serve.z });
    g.update(1 / 30, {});
    return { g, p, s: g.state };
  }
  throw new Error('no Marlo');
}

test('buying clothes: money, the wardrobe, nothing without enough, nothing away from the counter', () => {
  const { g, p, s } = atCounter();
  s.money = 20;
  assert.ok(g.wear('shirt:check'));
  assert.equal(s.money, 12);
  assert.equal(p.wear.shirt, 'check');
  assert.ok(p.owned.includes('shirt:check'));
  assert.ok(g.wear('shirt:white'));
  assert.equal(s.money, 12, 'what you own is free to put back on');
  s.money = 10;
  assert.ok(!g.wear('hat:fedora'), 'ten crowns will not buy a fedora');
  assert.equal(s.money, 10);
  assert.equal(p.wear.hat, 'none');
  s.money = 100;
  assert.ok(g.wear('outfit:sunday'));
  assert.equal(s.money, 56);
  assert.deepEqual([p.wear.coat, p.wear.hat, p.coat, p.hat], ['grey', 'fedora', 'grey', 'fedora']);
  Object.assign(p, { x: ROOMS.tailor.x0 + 20, z: ROOMS.tailor.z0 + 4 });
  g.update(1 / 30, {});
  assert.ok(!g.wear('coat:red'), 'only at the counter');
});

test('a haircut, and everything you bought, survive a save', () => {
  const { g, p, s } = atCounter();
  s.money = 50;
  const c = ROOMS.tailor.chair;
  Object.assign(p, { x: c.x, z: c.z + 1.1 });
  g.update(1 / 30, {});
  assert.ok(g.actions().some((a) => a.id === 'shop:hair'));
  assert.ok(g.haircut('buzz', 'blond'));
  assert.equal(s.money, 39);
  assert.ok(!g.haircut('curls', 'black') || s.money >= 0);
  Object.assign(p, { x: ROOMS.tailor.serve.x, z: ROOMS.tailor.serve.z });
  g.update(1 / 30, {});
  g.wear('hat:cap');
  const b = Game.load(g.save());
  assert.deepEqual(b.state.player.hair, p.hair);
  assert.deepEqual(b.state.player.wear, p.wear);
  assert.deepEqual(b.state.player.owned, p.owned);
  const old = JSON.parse(g.save());
  delete old.player.wear;
  delete old.player.owned;
  delete old.player.hair;
  old.player.coat = 'navy';
  const c2 = Game.load(JSON.stringify(old));
  assert.equal(c2.state.player.wear.coat, 'navy');
  assert.deepEqual(c2.state.player.hair, { cut: 'kept', tint: 'natural' }, 'an older save gets plain hair and its own coat');
});

test('a hat half hides you from a description; the coat still matters most', () => {
  const b = { who: null, coat: 'grey', hat: null };
  assert.equal(pointsAtPlayer(b, { coat: 'grey', hat: null }), .8);
  assert.equal(pointsAtPlayer(b, { coat: 'grey', hat: 'fedora' }), .5);
  assert.equal(pointsAtPlayer(b, { coat: 'red', hat: null }), 0);
  assert.equal(
    pointsAtPlayer({ who: null, coat: 'grey' }, { coat: 'grey', hat: 'cap' }),
    .8,
    'an old belief with no hat in it is unchanged',
  );
});

test('the shopkeeper remembers a regular, once, and the visits are counted', () => {
  const { g, s } = atCounter();
  s.money = 80;
  g.wear('shirt:blue');
  g.wear('shirt:black');
  g.wear('trousers:khaki');
  assert.equal(s.minds.marlo.past.filter((e) => e.what === 'custom').length, 1);
  assert.equal(s.visits.tailor, 1);
});

test('people in the same room see each other; through the walls nobody does', () => {
  const r = ROOMS.bar,
    a = { x: r.x0 + 2, z: r.z0 + 2 },
    b = { x: r.x1 - 2, z: r.z1 - 2 };
  assert.ok(sees(a, b));
  const out = { x: r.door.x + 6, z: r.door.z + r.door.out * 3 };
  assert.ok(!sees(out, { x: r.x0 + 2, z: r.door.z - r.door.out * 3 }));
});

test('food at the café and the Bell, and the doctor, help and cost', () => {
  for (let h = 9; h < 19; h += .5) {
    const { g, r, p } = outside('cafe', h);
    walk(g, 0, inward(r), 60);
    walk(g, 0, 0, 480);
    if (!g.server('cafe')) continue; // in, then time for whoever was outside to follow and walk round the counter
    Object.assign(p, { x: r.serve.x, z: r.serve.z, hp: 50 });
    g.state.money = 10;
    g.update(1 / 30, {});
    assert.ok(g.actions().some((a) => a.id === 'eat:meal'));
    g.act('eat:meal');
    assert.equal(g.state.money, 4);
    {
      const q = r.places.find((o) => {
        Object.assign(p, { x: o.out.x, z: o.out.z, vx: 0, vz: 0 });
        g.update(1 / 30, {});
        return g.actions().some((a) => a.id.startsWith('dine:'));
      });
      assert.ok(q);
      g.act(g.actions().find((a) => a.id.startsWith('dine:')).id);
      for (let k = 0; k < 300; k++) g.update(1 / 30, {});
    }
    assert.ok(Math.abs(p.hp - 75) < 1.5, `${p.hp}`); /* carried to a table and eaten there (core/shops.js) */
    const bar = outside('bar', 13);
    walk(bar.g, 0, inward(bar.r), 60);
    Object.assign(bar.p, { x: bar.r.serve.x, z: bar.r.serve.z });
    bar.g.update(1 / 30, {});
    assert.ok(
      bar.g.actions().some((a) => a.id === 'eat:drink' && !a.off),
      'the landlord serves',
    );
    return;
  }
  assert.fail('Odile never in');
});

test('rooms change nothing in a game that never goes in: the same seed plays the same', () => {
  const play = () => {
    const g = new Game(7);
    for (let k = 0; k < 900; k++) g.update(1 / 30, { x: .3, z: 1 });
    return g.save();
  };
  assert.equal(play(), play());
});

/** Inside a room, standing at one of its spots. */
function inside(id, spot, hour = 11) {
  const { g, r, p } = outside(id, hour);
  walk(g, 0, inward(r), 75);
  assert.equal(p.room, id);
  Object.assign(p, { x: spot(r).x, z: spot(r).z });
  return { g, r, p, s: g.state };
}

test('your own room: the wardrobe has only what you own, nothing is charged, and the bed is for sleeping', () => {
  const { g, s, p } = inside('home', (r) => r.wardrobe),
    money = s.money;
  assert.ok(g.actions().some((a) => a.id === 'home:wardrobe'));
  assert.ok(g.act('home:wardrobe'));
  assert.equal(g.wear('hat:fedora'), false, 'put on a hat you never bought');
  assert.equal(p.wear.hat, 'none');
  p.owned.push('hat:flat');
  assert.ok(g.wear('hat:flat'));
  assert.equal(p.wear.hat, 'flat');
  assert.equal(s.money, money, 'charged at home');
  Object.assign(p, ROOMS.home.bed);
  const t = s.t;
  assert.ok(g.actions().some((a) => a.id === 'sleep:8'));
  g.act('sleep:8');
  assert.ok(s.t - t >= 8 * HOUR - 1, 'did not sleep');
  for (const c of ['nell'])
    assert.equal(
      roomSpot({ ...s, npcs: { ...s.npcs, [c]: { ...s.npcs[c], inside: true, goal: 'home' } } }, c),
      null,
      'a lodger in your room',
    );
});

test('the Warden Post: the desk tells you what they have on you, and owning up settles it for less than being caught', () => {
  const { g, s, p } = inside('warden', (r) => r.serve, 8);
  const off = () => ['w1', 'w2', 'w3', 'w4'].find((id) => s.npcs[id].inside && s.npcs[id].goal === 'warden');
  for (let k = 0; k < 30 * 240 && !off(); k++) g.update(1 / 30, {}); // the night pair walk back in
  const w = off();
  assert.ok(w, 'no warden off their beat at eight in the morning');
  assert.equal(g.server('warden'), w);
  s.facts.fx = { id: 'fx', kind: 'theft', t: s.t };
  s.minds.w1.beliefs.fx = { who: 'player', conf: 1, sev: 2 };
  s.money = 100;
  const ask = g.actions().find((a) => a.id === 'desk:ask');
  assert.ok(ask && !ask.off);
  const owed = g.fines();
  assert.equal(owed.causes.length, 1);
  assert.equal(owed.fine, 40);
  assert.ok(owed.fine < 20 + 25 * 2, 'dearer than being caught');
  g.act('desk:ask');
  assert.ok(g.events.some((e) => e.type === 'desk' && e.what === 'ask' && e.causes.length === 1));
  g.act('desk:settle');
  assert.equal(s.money, 60);
  assert.ok(s.minds.w1.beliefs.fx.settled);
  assert.equal(g.fines().causes.length, 0);
  assert.ok(
    s.minds[w].past.some((e) => e.what === 'owned'),
    'the desk warden does not remember it',
  );
  s.money = 5;
  s.minds.w2.beliefs.fy = { who: 'player', conf: 1, sev: 3 };
  s.facts.fy = { id: 'fy', kind: 'knock', t: s.t };
  assert.ok(g.actions().find((a) => a.id === 'desk:settle').off, 'settled without the money');
});

test("an old save with you in the street still loads, and the new rooms are in the town's plan of rooms", () => {
  assert.ok(ROOMS.home && ROOMS.warden);
  const g = new Game(5),
    b = Game.load(g.save());
  assert.equal(b.state.player.room ?? null, null);
  for (const id of ['home', 'warden']) {
    const h = BUILDINGS.find((q) => q.place === id);
    assert.ok(h.hollow, id);
    assert.equal(roomAt((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2), id);
  }
});

/** Walks in from the street and up to the counter. */
function served(id, hour = 13) {
  const o = outside(id, hour);
  walk(o.g, 0, inward(o.r), 60);
  Object.assign(o.p, { x: o.r.serve.x, z: o.r.serve.z, vx: 0, vz: 0 });
  o.g.state.money = 100;
  o.g.update(1 / 30, {});
  o.g.drain();
  return o;
}
test('the east side: every counter can be walked to from the door, and somebody serves at it', () => {
  for (const id of Object.keys(VENUES)) {
    const { g, r, p } = outside(id, 13);
    walk(g, 0, inward(r), 45);
    assert.equal(p.room, id);
    const goal = r.serve ?? r.bed,
      STEP = .3,
      key = (a, b) => `${a},${b}`,
      from = { x: p.x, z: p.z },
      seen = new Set([key(0, 0)]),
      todo = [[0, 0]];
    let near = 99; // flood the floor with a person's width
    while (todo.length) {
      const [a, b] = todo.shift(),
        x = from.x + a * STEP,
        z = from.z + b * STEP;
      near = Math.min(near, Math.hypot(x - goal.x, z - goal.z));
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const q = { x: x + i * STEP, z: z + j * STEP },
          k = key(a + i, b + j);
        if (seen.has(k) || q.x < r.x0 || q.x > r.x1 || q.z < r.z0 || q.z > r.z1) continue;
        const was = { ...q };
        collide(q, .3);
        if (Math.hypot(q.x - was.x, q.z - was.z) > .02) continue;
        seen.add(k);
        todo.push([a + i, b + j]);
      }
    }
    assert.ok(near < (r.serve ? 1 : 2), `${id}: the way to the counter is blocked, ${near.toFixed(2)} m short`);
    if (r.serve) assert.ok(g.server(id), `${id}: nobody serves`);
  }
});
test('the diner and the Oyster Shack sell food over the counter: it costs money, and a plate is put in your hands', () => {
  /* the grocery sells off its shelves now: shops.test.mjs */
  for (const id of ['diner', 'catch']) {
    const { g, p } = served(id);
    p.hp = 40;
    const all = g.roomActions(),
      food = (l) => l.filter((a) => a.id.startsWith('eat:')),
      list = food(all);
    assert.equal(list.length, 3, id);
    assert.ok(
      all.every((a) => a.id.startsWith('eat:') || a.id.startsWith('job:')),
      `${id}: food, and perhaps some work, and nothing else`,
    );
    assert.ok(
      list.every((a) => !a.off && /\(\d+\)$/.test(a.label)),
      id,
    );
    const was = g.state.money;
    assert.ok(g.act(list[0].id));
    assert.ok(g.state.money < was && p.tray, id);
    p.tray = null;
    g.state.money = 0;
    g.update(1 / 30, {});
    assert.ok(food(g.roomActions()).length === 3 && food(g.roomActions()).every((a) => a.off), `${id}: no credit`);
  }
});
test('the Grand Hotel lets you sleep for a price, and the flat is yours once you pay', () => {
  const { g, p } = served('grand');
  const t = g.state.t,
    was = g.state.money;
  p.hp = 50;
  assert.ok(g.act('stay:8'));
  assert.equal(g.state.money, was - 25);
  assert.ok(g.state.t - t >= 8 * HOUR - 1, 'eight hours on');
  assert.ok(p.hp > 50);
  const o = outside('flat', 13);
  walk(o.g, 0, inward(o.r), 45);
  o.g.state.money = 100;
  Object.assign(o.p, { x: o.r.bed.x, z: o.r.bed.z });
  o.g.update(1 / 30, {});
  assert.deepEqual(
    o.g.roomActions().map((a) => a.id),
    ['lease:flat'],
    'not yours yet',
  );
  assert.ok(o.g.act('lease:flat'));
  assert.equal(o.g.state.money, 40);
  assert.ok(o.g.roomActions().some((a) => a.id === 'sleep:8'));
  Object.assign(o.p, { x: o.r.wardrobe.x, z: o.r.wardrobe.z });
  o.g.update(1 / 30, {});
  assert.ok(o.g.roomActions().some((a) => a.id === 'home:wardrobe'));
  const again = new Game(11, JSON.parse(JSON.stringify(o.g.state)));
  assert.ok(again.state.flat, 'kept in the save');
});
test('the Strip Outfitters sells clothes and cuts hair, and counts what a regular buys', () => {
  const { g, r, p } = served('outfit');
  assert.ok(g.wear('coat:red') || g.wear('coat:mustard'));
  assert.equal(g.state.custom.sal, 1);
  Object.assign(p, { x: r.chair.x, z: r.chair.z - .9 * -1 });
  g.update(1 / 30, {});
  assert.ok(g.roomActions().some((a) => a.id === 'shop:hair' && !a.off));
  assert.ok(g.haircut('buzz', 'blond'));
  assert.equal(g.state.custom.sal, 2);
});
test('everyone who serves in the east has something to say, and buying there never touches the story', () => {
  for (const [id, h] of Object.entries(HANDS)) {
    const keys = h.piano
      ? ['tip', 'asked', 'news', 'loud', 'quiet']
      : [
          'first',
          'back',
          'sold',
          'short',
          ...(id === 'keep' ? [] : ['regular', 'wary']),
          ...(id === 'sal' ? ['chair', 'cut'] : []),
        ];
    for (const k of keys) assert.ok(counterLine(id, k), `${id}: ${k}`);
    assert.ok(ROOMS[h.room].staff, id);
  }
  const { g } = served('diner'),
    minds = JSON.stringify(g.state.minds);
  g.act('eat:burger');
  assert.equal(JSON.stringify(g.state.minds), minds);
});
test('the flat has eight rooms, and you can walk from the front door into every one of them', () => {
  const r = ROOMS.flat,
    R = .36,
    G = .1,
    solid = r.things.filter((t) => !FLAT.has(t.kind) && t.kind !== 'mirror'),
    free = (x, z) =>
      x > r.x0 + R &&
      x < r.x1 - R &&
      z > r.z0 + R &&
      z < r.z1 - R &&
      !solid.some((t) => Math.hypot(x - Math.max(t.x0, Math.min(t.x1, x)), z - Math.max(t.z0, Math.min(t.z1, z))) < R);
  const seen = new Set(),
    key = (i, j) => `${i},${j}`,
    at = (i, j) => [r.x0 + i * G, r.z0 + j * G],
    i0 = Math.round((r.door.x - r.x0) / G),
    j0 = Math.round((r.z1 - .6 - r.z0) / G),
    queue = [[i0, j0]];
  seen.add(key(i0, j0));
  while (queue.length) {
    const [i, j] = queue.shift();
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const k = key(i + a, j + b);
      if (!seen.has(k) && free(...at(i + a, j + b))) {
        seen.add(k);
        queue.push([i + a, j + b]);
      }
    }
  }
  assert.equal(r.cells.length, 8);
  const spots = [...seen].map((k) => at(...k.split(',').map(Number)));
  for (const [n, c] of r.cells.entries())
    assert.ok(
      spots.filter(([x, z]) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1).length * G * G > 5,
      `room ${n} has too little floor you can stand on`,
    );
  for (const k of ['bed', 'wardrobe', 'cook', 'safe', 'sofa'])
    assert.ok(
      spots.some(([x, z]) => Math.hypot(x - r[k].x, z - r[k].z) < 1.1),
      `the ${k} is out of reach`,
    );
  const list = r.things.filter((t) => t.piece);
  for (const t of list)
    for (const w of r.walls)
      assert.ok(
        Math.min(t.x1, w.x1) - Math.max(t.x0, w.x0) < .001 || Math.min(t.z1, w.z1) - Math.max(t.z0, w.z0) < .001,
        `${t.kind} stands in a wall`,
      );
});
test('at the flat you can cook, use the strongbox and watch television, once it is yours', () => {
  const o = outside('flat', 13);
  walk(o.g, 0, inward(o.r), 45);
  const { g, p, r } = o,
    s = g.state,
    stand = (q) => {
      Object.assign(p, { x: q.x, z: q.z, vx: 0, vz: 0 });
      g.update(1 / 30, {});
    },
    ids = () => g.roomActions().map((a) => a.id);
  s.money = 30;
  stand(r.cook);
  assert.deepEqual(ids(), ['lease:flat'], 'nothing works in a flat that is not yours');
  s.flat = true;
  p.hp = 40;
  assert.ok(ids().includes('flat:cook'));
  assert.ok(g.act('flat:cook'));
  assert.equal(s.money, 26);
  assert.ok(p.hp >= 65);
  stand(r.safe);
  assert.ok(g.act('flat:put'));
  assert.equal(s.money, 0);
  assert.ok(g.act('flat:take'));
  assert.equal(s.money, 26);
  stand({ x: r.sofa.x + Math.sin(r.sofa.a) * .8, z: r.sofa.z + Math.cos(r.sofa.a) * .8 });
  assert.ok(g.act('flat:sit'));
  assert.ok(p.sitting);
  g.update(1 / 30, {});
  assert.ok(ids().includes('flat:tv'));
  assert.ok(g.act('flat:tv'));
  assert.equal(p.watching?.id, 'flat');
  assert.ok(g.act('stand'));
  g.update(1 / 30, {});
  assert.ok(!p.sitting);
  Object.assign(p, { x: r.door.x, z: r.door.z - r.door.out * .8 });
  g.update(1 / 30, {});
  walk(g, 0, -inward(r), 60);
  assert.ok(!p.room, 'did not get out');
  assert.ok(!p.watching, 'still watching in the street');
});
test('a game saved in the old one-room flat, where a wall stands now, puts you beside it', () => {
  for (const [u, v] of [
    [12.2, 5],
    [15.2, 5.6],
    [21.6, 7],
    [5, 5.9],
    [7.4, 8],
    [26.3, 9.6],
    [3.9, 10],
  ]) {
    const { g } = outside('flat', 13),
      old = JSON.parse(JSON.stringify(g.state)),
      q = ROOMS.flat.at(u, v);
    old.flat = true;
    Object.assign(old.player, { x: q.x, z: q.z, room: 'flat' });
    const n = new Game(11, old),
      p = n.state.player;
    for (let i = 0; i < 30; i++) n.update(1 / 30, {});
    assert.equal(p.room, 'flat', `${u},${v}: thrown out`);
    for (const w of ROOMS.flat.things)
      if (!FLAT.has(w.kind))
        assert.ok(
          Math.hypot(p.x - Math.max(w.x0, Math.min(w.x1, p.x)), p.z - Math.max(w.z0, Math.min(w.z1, p.z))) > .3,
          `${u},${v}: still in the ${w.kind}`,
        );
  }
});
test('after sleeping or cooking you are still in the room, and can walk away', () => {
  for (const [id, spot, what] of [
    ['home', 'bed', 'sleep:8'],
    ['home', 'bed', 'sleep:4'],
    ['flat', 'bed', 'sleep:8'],
    ['flat', 'cook', 'flat:cook'],
    ['grand', 'serve', 'stay:8'],
  ]) {
    const { g, p, r } = outside(id, 13);
    walk(g, 0, inward(r), 45);
    g.state.flat = true;
    g.state.money = 60;
    Object.assign(p, { x: r[spot].x, z: r[spot].z, vx: 0, vz: 0 });
    g.update(1 / 30, {});
    assert.ok(g.act(what), `${id}: ${what} not on offer`);
    g.drain();
    walk(g, 0, 0, 3);
    assert.equal(p.room, id, `${id}: forgotten after ${what}`);
    assert.ok(!g.drain().some((e) => e.type === 'outroom'), id);
    const from = { x: p.x, z: p.z };
    let far = 0;
    for (const [x, z] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      walk(g, x, z, 25);
      far = Math.max(far, Math.hypot(p.x - from.x, p.z - from.z));
    }
    assert.ok(far > .8, `${id}: stuck after ${what} (${far.toFixed(2)} m)`);
  }
});

const { wayAbout } = await import('../src/core/shops.js'),
  box = (t) => (t.round ? [t.x - t.r, t.z - t.r, t.x + t.r, t.z + t.r] : [t.x0, t.z0, t.x1, t.z1]);
const doorOf = (r) => ({ x: r.door.x, z: r.door.z - r.door.out * .85 }),
  clear = (p, by = .3) => {
    const q = { ...p };
    collide(q, by);
    return Math.hypot(q.x - p.x, q.z - p.z) < .03;
  };

test("the furniture stands inside its room, in front of nobody's door, and no piece runs into another", () => {
  const ok = new Set(['bars bars', 'counter case', 'lift lifted']); // the corner of the cell, the cakes on the counter, the car on Bram's lift
  for (const r of Object.values(ROOMS)) {
    const T = r.things.filter((t) => !FLAT.has(t.kind) && !['partition', 'stall', 'mirror'].includes(t.kind));
    T.forEach((t, i) => {
      const a = box(t);
      assert.ok(
        a[0] > r.x0 - .06 && a[2] < r.x1 + .06 && a[1] > r.z0 - .06 && a[3] < r.z1 + .06,
        `${r.id}: the ${t.kind} sticks out of the room`,
      );
      for (const o of T.slice(i + 1)) {
        const b = box(o),
          over = Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > .02 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > .02;
        assert.ok(
          !over || ok.has(`${t.kind} ${o.kind}`) || ok.has(`${o.kind} ${t.kind}`),
          `${r.id}: ${t.kind} and ${o.kind} run into each other`,
        );
      }
    });
    for (let d = .6; d < 2; d += .2)
      assert.ok(
        clear({ x: r.door.x, z: r.door.z - r.door.out * d }),
        `${r.id}: something stands ${d.toFixed(1)} m inside the door`,
      );
  }
});

test('every place in a room that somebody uses can be walked to from the door', () => {
  for (const r of Object.values(ROOMS)) {
    const S = {
      staff: r.staff,
      serve: r.serve,
      help: r.help,
      aide: r.aide,
      wardrobe: r.wardrobe,
      till: r.till,
      cook: r.cook,
      safe: r.safe,
      barber: r.barber,
    };
    (r.picks ?? []).forEach((p, i) => (S[`shelf ${i}`] = p));
    (r.places ?? []).forEach((p, i) => (S[`place ${i}`] = p.out));
    (r.booths ?? []).forEach((p, i) => (S[`booth ${i}`] = p.front));
    r.easy.forEach((p, i) => (S[`soft seat ${i}`] = p.out));
    for (const [k, p] of Object.entries(S))
      if (p) {
        const e = wayAbout(r, doorOf(r), p)?.at(-1),
          d = e ? Math.hypot(e.x - p.x, e.z - p.z) : 99;
        assert.ok(d < (k.startsWith('soft') ? .6 : .45), `${r.id}: ${k} is ${d.toFixed(2)} m from anywhere you can walk to`);
      }
    r.seats.forEach((p, i) => {
      const e = wayAbout(r, doorOf(r), p)?.at(-1),
        d = e ? Math.hypot(e.x - p.x, e.z - p.z) : 99;
      assert.ok(d < 1.8, `${r.id}: seat ${i} is ${d.toFixed(2)} m from anywhere you can walk to`);
    });
  }
});

test('you can sit down on any free sofa or armchair, get up clear of the furniture, and nobody sits on you', () => {
  let n = 0;
  for (const r of Object.values(ROOMS))
    r.easy.forEach((q, i) => {
      const { g, p } = outside(r.id, 11);
      if (r.lease) g.state.flat = true;
      walk(g, 0, inward(r), 60);
      assert.equal(p.room, r.id);
      assert.ok(clear(q.out, .3), `${r.id} ${i}: nowhere to put your feet`);
      g.state.walkers = [];
      Object.assign(p, { x: q.out.x, z: q.out.z, vx: 0, vz: 0 });
      g.update(1 / 30, {});
      const o = g.actions().find((a) => a.id === `lounge:${i}`);
      if (!o && g.actions().some((a) => a.id.startsWith('lounge:'))) return;
      assert.ok(o, `${r.id} ${i}: not offered`);
      g.act(o.id);
      g.update(1 / 30, {});
      assert.deepEqual([p.sitting.bench.x, p.sitting.bench.z, p.a], [q.x, q.z, q.a]);
      assert.ok(!g.actions().some((a) => a.id.startsWith('lounge:')), 'already sitting');
      g.act('stand');
      g.update(1 / 30, {});
      assert.equal(p.sitting, null);
      assert.equal(p.room, r.id);
      assert.ok(Math.hypot(p.x - q.out.x, p.z - q.out.z) < .1, 'where your feet were');
      n++;
    });
  assert.ok(n >= 12, `${n} seats tried`);
});

test('a game saved standing where furniture has since been put is set down beside it', () => {
  for (const [id, kind] of [
    ['garage', 'sheeted'],
    ['bar', 'pool'],
    ['grand', 'piano'],
    ['home', 'armchair'],
    ['clinic', 'desk'],
  ]) {
    const { g, r, p } = outside(id),
      t = r.things.find((q) => q.kind === kind);
    walk(g, 0, inward(r), 60);
    Object.assign(p, { x: (t.x0 + t.x1) / 2, z: (t.z0 + t.z1) / 2, vx: 0, vz: 0 });
    const h = Game.load ? Game.load(g.save()) : g;
    for (let k = 0; k < 20; k++) h.update(1 / 30, {});
    const q = h.state.player;
    assert.equal(q.room, id, `${id}: put out of the room`);
    assert.ok(clear(q, .25), `${id}: still in the ${kind}`);
  }
});

test('from the street you see who is in: they keep their places as you step out, and come and go by the door', () => {
  const { g, r, p } = outside('tailor', 10),
    s = g.state,
    S = 1 / 30,
    still = () => {
      Object.assign(p, { x: r.door.x + 5, z: r.door.z + r.door.out * 3, vx: 0, vz: 0 });
      s.walkers = [];
      g.step(S, {});
      g.drain();
    };
  walk(g, 0, inward(r), 75);
  assert.equal(p.room, 'tailor');
  walk(g, 0, 0, 30 * 15);
  const inside = Object.keys(s.npcs).filter((id) => roomSpot(s, id)),
    was = inside.map((id) => ({ ...roomSpot(s, id) }));
  assert.ok(inside.includes('marlo') && !was.some((q) => q.walk), 'everybody in their places');
  walk(g, 0, -inward(r), 100);
  assert.ok(!p.room);
  assert.equal(viewed(s), 'tailor');
  inside.forEach((id, k) => {
    const q = roomSpot(s, id, 'tailor');
    assert.ok(q && Math.hypot(q.x - was[k].x, q.z - was[k].z) < .05, `${id} moved when you stepped out`);
    assert.equal(roomSpot(s, id), null, 'but nobody in there is in the room with you');
  });
  s.t = 11.8 * HOUR;
  let last = null,
    seen = 0,
    out = false;
  for (let i = 0; i < 30 * 40 && !out; i++) {
    still();
    const n = s.npcs.marlo,
      q = n.inside ? roomSpot(s, 'marlo', 'tailor') : n;
    if (last) assert.ok(Math.hypot(q.x - last.x, q.z - last.z) < .45, 'marlo jumped');
    if (q.walk) seen++;
    last = { x: q.x, z: q.z };
    out = !n.inside;
  }
  assert.ok(out && seen > 60, 'walks out by the door while you watch');
  Object.assign(p, { x: r.door.x + 60, z: r.door.z + 30 });
  assert.notEqual(viewed(s), 'tailor');
});
