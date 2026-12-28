// Working shops: meals eaten at a table, goods off the shelf paid for at the till, what theft costs, and customers who come and go.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { inWall, SHUT } from '../src/core/city.js';
import { DINE, ROOMS } from '../src/core/rooms.js';
import { WARDENS } from '../src/core/law.js';
import { bestFor, GOODS, KEEPS, pocketed, POCKET, total, wayAbout } from '../src/core/shops.js';

const HOUR = 20,
  STEP = 1 / 30;
/** In a room, at (u, v) of its own terms, at some hour. */
function inside(id, hour = 13, seed = 5) {
  const g = new Game(seed),
    s = g.state,
    p = s.player,
    r = ROOMS[id];
  s.t = hour * HOUR;
  s.money = 100;
  Object.assign(p, { x: r.door.x, z: r.door.z - r.door.out * 1, vx: 0, vz: 0 });
  g.update(STEP, {});
  assert.equal(p.room, id);
  g.drain();
  return { g, s, p, r };
}
const stand = (g, at) => {
  Object.assign(g.state.player, { x: at.x, z: at.z, vx: 0, vz: 0 });
  g.update(STEP, {});
};
const ids = (g) =>
  g
    .actions()
    .filter((a) => !a.off)
    .map((a) => a.id);
const run = (g, sec) => {
  const out = [];
  for (let k = 0; k < sec * 30; k++) {
    g.update(STEP, {});
    out.push(...g.drain());
  }
  return out;
};
const away = (g) => {
  for (const n of Object.values(g.state.npcs)) {
    n.inside = true;
    n.goal = 'home';
  }
};
const leave = (g, r) => {
  stand(g, { x: r.door.x, z: r.door.z + r.door.out * 1.2 });
  return g.drain();
};

test('a meal is carried to a table and does you good as you eat it, no more and no less than the menu says', () => {
  const { g, s, p, r } = inside('diner');
  p.hp = 40;
  stand(g, r.serve);
  assert.ok(g.act('eat:burger'));
  assert.equal(s.money, 95);
  assert.ok(p.hp < 40.5, 'nothing yet');
  assert.ok(p.tray);
  assert.ok(!ids(g).some((i) => i.startsWith('eat:')), 'one plate at a time');
  const q = r.places.find((o) => {
    stand(g, o.out);
    return ids(g).some((i) => i.startsWith('dine:'));
  });
  assert.ok(q, 'a free table');
  const id = ids(g).find((i) => i.startsWith('dine:'));
  assert.ok(g.act(id));
  assert.ok(p.sitting && p.tray.at);
  const at = p.hp;
  run(g, 4.5);
  assert.ok(p.hp > at + 8 && p.hp < at + 13, `half way: ${p.hp - at}`);
  const seen = run(g, 6);
  assert.ok(seen.some((e) => e.type === 'eaten'));
  assert.ok(Math.abs(p.hp - at - 20) < 1.5, `${p.hp - at}`);
  assert.equal(p.tray, null);
  assert.ok(p.empty, 'an empty plate is left');
  assert.ok(g.act('stand'));
  assert.equal(p.sitting, null);
  assert.ok(!inWall(p, .3));
  leave(g, r);
  assert.equal(p.empty, null, 'and cleared away');
});
test('getting up early leaves the rest, and a plate does not go out of the door', () => {
  const { g, p, r } = inside('catch');
  p.hp = 30;
  stand(g, r.serve);
  g.act('eat:chowder');
  leave(g, r);
  assert.equal(p.tray, null);
  const o = inside('catch');
  o.p.hp = 30;
  stand(o.g, o.r.serve);
  o.g.act('eat:fishplate');
  o.r.places.some((q) => {
    stand(o.g, q.out);
    return ids(o.g).some((i) => i.startsWith('dine:'));
  });
  o.g.act(ids(o.g).find((i) => i.startsWith('dine:')));
  run(o.g, 3);
  o.g.act('stand');
  const hp = o.p.hp;
  run(o.g, 2);
  assert.equal(o.p.tray, null);
  assert.ok(hp > 35 && hp < 50 && o.p.hp - hp < 1, `${hp}`);
});
test('every table place can be reached from the door, and two people never share one', () => {
  for (const id of DINE) {
    const r = ROOMS[id];
    assert.ok(r.places.length >= 8, id);
    for (const q of r.places) {
      const w = wayAbout(r, { x: r.door.x, z: r.door.z - r.door.out }, q.out);
      assert.ok(w, `${id}: no way`);
      const e = w[w.length - 1];
      assert.ok(Math.hypot(e.x - q.out.x, e.z - q.out.z) < .6, `${id}: ${Math.hypot(e.x - q.out.x, e.z - q.out.z)}`);
    }
    for (const a of r.places) for (const b of r.places) assert.ok(a === b || Math.hypot(a.x - b.x, a.z - b.z) > .7, id);
  }
});
test('goods come off the shelves, are paid for at the till and then used from your pockets', () => {
  for (const id of ['grocer', 'chemist', 'kiosk']) {
    const { g, s, p, r } = inside(id);
    assert.ok(g.server(id), `${id} is served`);
    const q = r.picks.find((o) => o.goods.length);
    stand(g, q);
    const k = q.goods[0];
    assert.ok(ids(g).includes(`pick:${k}`), `${id}: ${ids(g)}`);
    assert.ok(g.act(`pick:${k}`));
    g.act(`pick:${k}`);
    assert.equal(s.money, 100, 'not paid yet');
    assert.equal(pocketed(p), 0);
    stand(g, r.serve);
    assert.ok(g.act('till:pay'));
    assert.equal(s.money, 100 - 2 * GOODS[k][0]);
    assert.equal(p.bag[k], 2);
    assert.equal(p.basket, null);
    assert.ok(!leave(g, r).some((e) => e.type === 'stole'));
    p.hp = 30;
    p.wind = .1;
    assert.ok(g.use(k));
    assert.equal(p.bag[k], 1);
    run(g, 3);
    assert.ok(p.hp >= 30 + GOODS[k][1] - .5);
  }
});
test('you can put it all back, cannot pay with what you have not got, and carry only so much', () => {
  const { g, s, p, r } = inside('grocer');
  stand(g, r.picks[0]);
  for (let k = 0; k < POCKET + 3; k++) g.act('pick:apple');
  assert.equal(p.basket.goods.apple, POCKET);
  s.money = 2;
  stand(g, r.serve);
  assert.ok(!g.act('till:pay'));
  stand(g, r.picks[0]);
  assert.ok(g.act('till:back'));
  assert.ok(!leave(g, r).some((e) => e.type === 'stole'));
  assert.equal(pocketed(p), 0);
});
test('the best of your pockets is chosen: a bandage when badly hurt, an apple for a scratch, nothing when well', () => {
  const bag = { apple: 1, bandage: 1, pills: 1, tonic: 1 };
  assert.equal(bestFor({ hp: 40, wind: 1, bag }), 'pills');
  assert.equal(bestFor({ hp: 62, wind: 1, bag }), 'bandage');
  assert.equal(bestFor({ hp: 95, wind: 1, bag }), 'apple');
  assert.equal(bestFor({ hp: 100, wind: 1, bag }), null);
  assert.equal(bestFor({ hp: 100, wind: .1, bag }), 'tonic');
});
test('walking out without paying: only the shop knows, you are not served until you settle, and settling squares the wardens', () => {
  const { g, s, p, r } = inside('chemist', 14);
  away(g);
  run(g, 6);
  stand(g, r.picks[0]);
  g.act('pick:pills');
  const cost = total(p.basket.goods),
    minds = Object.fromEntries(
      Object.entries(s.minds)
        .filter(([k]) => !WARDENS.includes(k))
        .map(([k, m]) => [k, Object.keys(m.beliefs).length]),
    );
  stand(g, { x: r.door.x, z: r.door.z - r.door.out * 1.4 });
  assert.ok(
    g.drain().some((e) => e.type === 'unpaid'),
    'a warning first',
  );
  const buyers = s.walkers.filter((w) => w.shop?.room === 'chemist' && !w.shop.hid).length,
    e = leave(g, r).find((q) => q.type === 'stole');
  assert.ok(e);
  assert.equal(e.cost, cost);
  assert.equal(e.seen.length, buyers);
  const f = s.shops.owe.chemist.fact;
  assert.equal(s.facts[f].kind, 'shoplift');
  for (const [k, n] of Object.entries(minds))
    assert.equal(Object.keys(s.minds[k].beliefs).length, n, `${k} was not there and does not know`);
  assert.ok(WARDENS.some((w) => s.minds[w].beliefs[f]) || WARDENS.every((w) => s.npcs[w].inside), 'the wardens were told');
  const again = Game.load(g.save());
  assert.equal(again.state.shops.owe.chemist.cost, cost * 2, 'kept in the save');
  stand(g, { x: r.door.x, z: r.door.z - r.door.out });
  stand(g, r.picks[0]);
  assert.ok(!ids(g).some((i) => i.startsWith('pick:')));
  stand(g, r.serve);
  const was = s.money;
  assert.ok(g.act('till:owe'));
  assert.equal(s.money, was - cost * 2);
  assert.equal(s.shops.owe.chemist, undefined);
  for (const w of WARDENS) {
    const b = s.minds[w].beliefs[f];
    assert.ok(!b || b.settled);
  }
  stand(g, r.picks[0]);
  assert.ok(ids(g).some((i) => i.startsWith('pick:')));
});
test('a customer who saw it tells the first person they know', () => {
  for (let seed = 1; seed < 9; seed++) {
    const { g, s, r } = inside('grocer', 12, seed);
    run(g, 8);
    const w = s.walkers.find((q) => q.shop?.room === 'grocer' && !q.shop.hid);
    if (!w) continue;
    stand(g, r.picks[0]);
    g.act('pick:apple');
    const e = leave(g, r).find((q) => q.type === 'stole');
    if (!e?.seen.includes(w.id)) continue;
    const f = w.saw.fact,
      n = s.npcs.nell;
    for (let k = 0; k < 90 * 30; k++) {
      if (!w.inside && !w.shop) Object.assign(n, { inside: false, riding: null, x: w.x + 1, z: w.z });
      g.update(STEP, {});
      if (s.minds.nell.beliefs[f]) break;
      if (!w.saw) break;
    }
    const b =
      s.minds.nell.beliefs[f] ??
      Object.values(s.minds)
        .map((m) => m.beliefs[f])
        .find((q) => q?.src === 'passer');
    assert.ok(b, 'told');
    assert.equal(b.sev, 1);
    return;
  }
  assert.fail('no customer saw it');
});
test('the torch, the radio and the umbrella are yours for good, and sold once', () => {
  const sold = { electric: ['torch', 'scanner'], grocer: ['umbrella'] };
  assert.deepEqual(Object.values(sold).flat().sort(), [...KEEPS].sort());
  for (const [id, list] of Object.entries(sold)) {
    const { g, p, r } = inside(id);
    for (const k of list) {
      const q = r.picks.find((o) => o.goods.includes(k));
      stand(g, q);
      assert.ok(g.act(`pick:${k}`), k);
      assert.ok(!g.act(`pick:${k}`), `one ${k}`);
    }
    stand(g, r.serve);
    assert.ok(g.act('till:pay'));
    assert.deepEqual(p.keeps, Object.fromEntries(list.map((k) => [k, true])));
    assert.equal(pocketed(p), 0);
    assert.deepEqual(Game.load(g.save()).state.player.keeps, p.keeps);
  }
});
test('customers come, browse or eat, pay and go, without jumping about or walking through anything', () => {
  for (const [id, hour] of [
    ['grocer', 10],
    ['diner', 12],
    ['cafe', 12],
    ['electric', 14],
  ]) {
    const { g, s, p, r } = inside(id, hour),
      was = {},
      who = new Set();
    let most = 0,
      out = 0;
    const spot = { x: r.x0 + .6, z: r.side === 's' ? r.z1 - .6 : r.z0 + .6 };
    for (let k = 0; k < 100 * 30; k++) {
      Object.assign(p, { ...spot, vx: 0, vz: 0, hp: 100 });
      g.update(STEP, {});
      g.drain();
      let here = 0;
      for (const w of s.walkers) {
        const A = w.shop;
        if (!A || A.hid) {
          if (was[w.id]) out++;
          delete was[w.id];
          continue;
        }
        here++;
        who.add(w.id);
        if (was[w.id]) assert.ok(Math.hypot(w.x - was[w.id].x, w.z - was[w.id].z) < .75, `${id}: ${w.id} jumped, ${A.phase}`);
        was[w.id] = { x: w.x, z: w.z };
        if (A.path?.length) assert.ok(!inWall(w, .15), `${id}: in a wall`);
      }
      most = Math.max(most, here);
      const sat = s.walkers.filter((w) => w.shop?.phase === 'at' && !w.shop.hid && w.shop.to);
      for (const a of sat)
        for (const b of sat) assert.ok(a === b || Math.hypot(a.x - b.x, a.z - b.z) > .5, `${id}: two in one place`);
    }
    assert.ok(most >= 2, `${id}: ${most} at once`);
    assert.ok(who.size > most || out > 0, `${id}: they come and go`);
  }
});
test('a shut shop has nobody in it, and a save from before the shops opens as it was', () => {
  const g = new Game(5),
    s = g.state,
    r = ROOMS.chemist;
  s.t = 23 * HOUR;
  Object.assign(s.player, { x: r.door.x, z: r.door.z + 6 });
  run(g, 8);
  assert.ok(SHUT.has('chemist'));
  assert.equal(s.walkers.filter((w) => w.shop?.room === 'chemist' && !w.shop.hid).length, 0);
  const old = JSON.parse(new Game(6).save());
  delete old.shops;
  old.walkers = old.walkers.slice(0, 36);
  const n = Game.load(JSON.stringify(old));
  run(n, 2);
  assert.equal(n.state.walkers.filter((w) => !w.local).length, 48);
  assert.equal(n.state.walkers.filter((w) => w.local).length, 42);
  assert.equal(pocketed(n.state.player), 0);
});
