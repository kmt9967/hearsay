// What stands at the kerb and gives way: meters, letter boxes, hydrants, news boxes, road signs; and the drinks machines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { DOORS, PARKED, inWall } from '../src/core/city.js';
import { COINS, FIXTURES, FRAIL, NEWS, VENDORS, setFixtures } from '../src/core/fixtures.js';
import { DIGS, THINGS } from '../src/core/loose.js';
import { SOLIDS, nearby } from '../src/core/solids.js';
import { GOODS, POCKET } from '../src/core/shops.js';
const STEP = 1 / 30,
  run = (g, s, input = {}) => {
    for (let k = 0; k < s * 30; k++) g.step(STEP, input);
  };
const clear = (g) => {
  for (const q of [...g.state.cars, ...g.state.traffic])
    if (q.id !== 'van') {
      q.x += 900;
      q.z += 3000;
    }
  g.state.traffic.length = 0;
};
/** The van coming straight at it from the way with most room. */
const aim = (g, f, v, back = 5) => {
  const c = g.car('van'),
    p = g.state.player;
  clear(g);
  Object.assign(p, { car: 'van', board: null });
  c.fuel = 40;
  const way = [0, 2, 4, 6, 1, 3, 5, 7]
    .map((k) => (k * Math.PI) / 4)
    .find((a) => {
      for (let d = -4; d < back + 3; d += .3)
        for (const s of [-1.1, 0, 1.1]) {
          const q = { x: f.x - Math.sin(a) * d + Math.cos(a) * s, z: f.z - Math.cos(a) * d - Math.sin(a) * s };
          if (
            inWall(q, .3) ||
            [...nearby(q.x, q.z, .3)].some((o) => o !== f.solid && Math.hypot(o.x - q.x, o.z - q.z) < o.reach + .3)
          )
            return false;
        }
      return true;
    });
  if (way === undefined) return null;
  Object.assign(c, { x: f.x - Math.sin(way) * back, z: f.z - Math.cos(way) * back, a: way, v, u: 0, w: 0 });
  return c;
};

test('each kind stands about town, off the roads, clear of doors and of parked cars', () => {
  for (const kind of Object.keys(FRAIL))
    assert.ok(
      FIXTURES.some((f) => f.kind === kind),
      kind,
    );
  assert.equal(new Set(FIXTURES.map((f) => f.id)).size, FIXTURES.length);
  const bad = [];
  for (const o of SOLIDS) {
    if (!['meter', 'mailbox', 'news', 'speed', 'vend', 'cabinet', 'rack', 'picnic', 'plates'].includes(o.kind)) continue;
    const u = ((o.x % 44) + 44) % 44,
      w = ((o.z % 44) + 44) % 44;
    if ((u > 2.4 && u < 9.6) || (w > 2.4 && w < 9.6)) bad.push(['in the road', o.kind, o.x, o.z]);
    for (const [id, d] of Object.entries(DOORS)) if (Math.hypot(d.x - o.x, d.z - o.z) < 1.4) bad.push(['at a door', id, o.kind]);
    for (const c of PARKED) if (Math.hypot(c.x - o.x, c.z - o.z) < 1.2) bad.push(['under a car', o.kind, o.x, o.z]);
  }
  assert.deepEqual(bad, []);
});
test('hit hard it comes down and the car goes on; hit gently it holds', () => {
  for (const kind of Object.keys(FRAIL)) {
    let tried = 0;
    for (const f of FIXTURES.filter((q) => q.kind === kind)) {
      const g = new Game(3),
        c = aim(g, f, 13);
      if (!c) continue;
      g.drain();
      run(g, .5, { z: -1 });
      const e = g.drain();
      assert.ok(
        e.some((q) => q.type === 'felled' && q.kind === kind),
        `${f.id} stood`,
      );
      assert.ok(c.v > 7, `${f.id} stopped the van: ${c.v}`);
      assert.ok(f.solid.off);
      assert.ok(![...nearby(f.x, f.z, .5)].includes(f.solid));
      const h = new Game(3),
        d = aim(h, f, 1.6, 3.4);
      if (d) {
        h.drain();
        run(h, 1.4, {});
        assert.ok(!h.state.felled[f.id], `${f.id} fell to a nudge`);
      }
      if (++tried > 2) break;
    }
    assert.ok(tried, `${kind} never tried`);
  }
});
test('what falls settles on the ground, a meter leaves its coins, and it is put back once you are well away', () => {
  const g = new Game(3),
    f = FIXTURES.find((q) => q.kind === 'meter' && aim(new Game(3), q, 13)),
    c = aim(g, f, 13),
    p = g.state.player;
  run(g, .6, { z: -1 });
  const o = g.state.felled[f.id];
  assert.ok(o);
  run(g, 5, { z: 1 });
  assert.ok(o.h === 0 && !o.vx && !o.vz && o.tip === 1);
  Object.assign(c, { v: 0 });
  Object.assign(p, { car: null, x: o.x + .5, z: o.z });
  const money = g.state.money;
  run(g, .2);
  assert.equal(g.state.money, money + COINS);
  run(g, 1);
  assert.equal(g.state.money, money + COINS, 'only once');
  const back = JSON.parse(JSON.stringify(g.state)),
    h = new Game(3, back);
  run(h, .1);
  assert.ok(f.solid.off, 'a saved game keeps it down');
  const other = new Game(5);
  run(other, .1);
  assert.ok(!f.solid.off, 'and another game has it standing');
  Object.assign(h.state.player, { x: f.x > 280 ? 20 : 540, z: 135 });
  Object.assign(h.car('van'), { x: f.x > 280 ? 30 : 530, z: 138 });
  h.state.felled[f.id].t = 100;
  run(h, .2);
  assert.ok(!h.state.felled[f.id] && !f.solid.off);
});
test('a game saved before there were any still opens', () => {
  const g = new Game(3),
    s = JSON.parse(JSON.stringify(g.state));
  delete s.felled;
  delete s.loose;
  const h = new Game(3, s);
  run(h, 1);
  assert.deepEqual(h.state.felled, {});
});
test('a machine sells you something you can carry, and stops when your pockets are full', () => {
  for (const v of VENDORS) {
    const g = new Game(3),
      p = g.state.player;
    clear(g);
    Object.assign(p, { x: v.x + Math.sin(v.a) * .95, z: v.z + Math.cos(v.a) * .95 });
    g.state.money = 200;
    setFixtures(g.state);
    const was = { x: p.x, z: p.z };
    g.step(STEP, {});
    assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < .3, 'there is room to stand');
    assert.ok(g.act('vend:lemonade'));
    assert.equal(g.state.money, 200 - GOODS.lemonade[0]);
    assert.equal(p.bag.lemonade, 1);
    for (let k = 0; k < 20; k++) g.act('vend:crisps');
    assert.equal(
      Object.values(p.bag).reduce((a, b) => a + b, 0),
      POCKET,
    );
    assert.ok(g.actions().find((a) => a.id === 'vend:crisps').off);
  }
  const g = new Game(3),
    p = g.state.player,
    n = NEWS[0];
  clear(g);
  Object.assign(p, { x: n.x + Math.sin(n.a) * .8, z: n.z + Math.cos(n.a) * .8 });
  assert.ok(g.actions().find((a) => a.id === 'bell').off, 'no paper on the first day');
  g.state.papers = [{ day: 2 }];
  g.drain();
  assert.ok(g.act('bell'));
  assert.ok(g.drain().some((e) => e.type === 'bell'));
});
test('the pavement repairs leave a way past, and their barriers move when struck', () => {
  assert.ok(DIGS.length >= 5);
  const list = THINGS.map((o, n) => [o, n]).filter(([o]) => o.kind === 'barrier');
  assert.equal(list.length, DIGS.length * 2);
  for (const [o] of list) {
    const w = ((o.z % 44) + 44) % 44,
      off = w > 22 ? 44 - w : w - 12;
    assert.ok(off > -.3 || w > 22, `${o.x},${o.z}`);
  }
  const [o, n] = list[0],
    g = new Game(3),
    c = g.car('van');
  clear(g);
  Object.assign(g.state.player, { car: 'van', board: null });
  c.fuel = 40;
  const s = DIGS[0].side === 's' ? 1 : -1;
  Object.assign(c, { x: o.x, z: o.z + s * 6, a: s > 0 ? Math.PI : 0, v: 9, u: 0, w: 0 });
  run(g, .6, { z: -1 });
  assert.ok(g.state.loose[n] && Math.hypot(g.state.loose[n].x - o.x, g.state.loose[n].z - o.z) > .5);
});
test('you can sit at the tables outside and get up again without being caught', () => {
  const sets = SOLIDS.filter((o) => o.kind === 'picnic');
  assert.ok(sets.length >= 4);
  for (const t of sets) {
    const mine = SOLIDS.map((o, n) => [o, n]).filter(([o]) => o.kind === 'bench' && Math.hypot(o.x - t.x, o.z - t.z) < 1.5);
    assert.equal(mine.length, 2);
    for (const [b, n] of mine) {
      const g = new Game(3),
        p = g.state.player;
      clear(g);
      Object.assign(p, { x: b.x + Math.sin(b.a) * .6, z: b.z + Math.cos(b.a) * .6 });
      run(g, .1);
      assert.ok(g.act(`sit:${n}`), `${t.x} ${n}`);
      run(g, 1);
      assert.ok(g.act('stand'));
      run(g, 1);
      const from = { x: p.x, z: p.z };
      let far = 0;
      for (const [x, z] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        Object.assign(p, from);
        run(g, 1.5, { x, z });
        far = Math.max(far, Math.hypot(p.x - from.x, p.z - from.z));
      }
      assert.ok(far > 1.2, `stuck at ${b.x},${b.z}: ${far}`);
    }
  }
});

test('street furniture stands in the street: whatever is inside a room is marked as belonging to it', async () => {
  const { SOLIDS: all } = await import('../src/core/solids.js'),
    { ROOMS: rooms } = await import('../src/core/rooms.js');
  let fittings = 0,
    stands = 0;
  for (const o of all) {
    const r = Object.values(rooms).find((q) => o.x > q.x0 && o.x < q.x1 && o.z > q.z0 && o.z < q.z1);
    if (o.room) fittings++;
    if (o.kind === 'rack' && !o.room) {
      stands++;
      assert.ok(!r, `a bicycle stand in ${r?.id}`);
    }
    if (r) assert.equal(o.room, r.id, `${o.kind} in ${r.id}`);
  }
  assert.ok(fittings > 50 && stands > 3, `${fittings} fittings, ${stands} stands`);
});
