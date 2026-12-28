// Petrol: what engines burn, running dry, filling up by hand at any pump, the can, and townspeople buying theirs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { HANDLING } from '../src/core/fleet.js';
import { PEDAL, isTwo } from '../src/core/ride.js';
import { CAN, LOW, PRICE, PUMPS, burns, dry, fuelOf, level, tank, thirst } from '../src/core/fuel.js';
import { STATIONS, along } from '../src/core/forecourt.js';
import { SOLIDS } from '../src/core/solids.js';
const STEP = 1 / 30,
  run = (g, s, input = {}) => {
    for (let k = 0; k < s * 30; k++) g.step(STEP, input);
  };
const at = (g, kind, o, dz = 2.5) => {
  const c = g.car('van'),
    p = g.state.player;
  for (const q of [...g.state.cars, ...g.state.traffic])
    if (q !== c && Math.hypot(q.x - o.x, q.z - o.z) < 25) {
      q.x += 900;
      q.z += 3000;
    }
  g.state.traffic.length = 0;
  c.kind = kind;
  Object.assign(c, {
    x: o.x - (HANDLING[kind].length / 2) * .2,
    z: o.z + dz,
    a: Math.PI / 2,
    v: 0,
    u: 0,
    w: 0,
    fuel: 2,
    over: false,
  });
  Object.assign(p, { car: null, board: null, fuel: null, x: o.x - 1.6, z: o.z + Math.sign(dz) * .95, a: 0, vx: 0, vz: 0 });
  return c;
};

const KINDS = Object.keys(HANDLING).filter((k) => k !== 'bus'); // the town's bus fills up at its depot: nobody drives it but its driver, and it is never offered a pump
test('every engine burns petrol and no bicycle does; a tank lasts, and a big engine drinks more than a small one', () => {
  assert.ok(!burns({ id: 'u90', kind: 'bus' }) && !dry({ id: 'u90', kind: 'bus' }));
  for (const kind of KINDS) {
    const c = { id: 'q', kind, v: 12 };
    if (PEDAL.has(kind)) {
      assert.equal(burns(c), false);
      assert.equal(dry(c), false);
      continue;
    }
    assert.ok(burns(c), kind);
    const min = tank(c) / thirst(c, .6) / 60;
    assert.ok(min > 10 && min < 45, `${kind} ${min.toFixed(1)} minutes`);
    assert.ok(thirst({ ...c, v: 0 }, 0) > 0 && thirst({ ...c, v: 0 }, 0) < thirst(c, 0) && thirst(c, 0) < thirst(c, 1), kind);
  }
  assert.ok(thirst({ kind: 'muscle', v: 12 }, 1) > thirst({ kind: 'hatch', v: 12 }, 1) * 2);
});
test('driving uses it up, the warning comes once, and a dry car rolls to a stop but still brakes', () => {
  const g = new Game(3),
    c = g.car('van'),
    p = g.state.player;
  Object.assign(p, { car: 'van', board: null });
  c.fuel = tank(c) * LOW + .02;
  Object.assign(c, { x: 150, z: 50, a: Math.PI / 2, v: 0 });
  g.drain();
  run(g, 1.5, { z: -1 });
  assert.equal(g.drain().filter((e) => e.type === 'lowfuel').length, 1);
  c.fuel = .001;
  run(g, .3, { z: -1 });
  assert.ok(dry(c));
  assert.equal(g.drain().filter((e) => e.type === 'dry').length, 1);
  const v = c.v;
  assert.ok(v > 2);
  run(g, .4, { z: 1 });
  assert.ok(c.v < v - 1, 'the brakes work');
  run(g, 6, { z: -1 });
  assert.ok(Math.abs(c.v) < .5, `still moving ${c.v}`);
  assert.ok(g.actions().some((a) => a.id === 'fuel:call'));
  const money = g.state.money;
  g.act('fuel:call');
  assert.ok(!dry(c) && g.state.money === money - 10);
  run(g, 1.5, { z: -1 });
  assert.ok(c.v > 1, 'it goes again');
});
test('any vehicle can be filled from either face of any pump, you never walk through it, and you pay for what went in', () => {
  const bad = [];
  for (const [n, o] of PUMPS.entries())
    for (const kind of KINDS)
      for (const dz of [2.5, -2.5]) {
        if (PEDAL.has(kind) || (n % 4 && !['van', 'boxtruck', 'sport'].includes(kind))) continue;
        const g = new Game(3),
          c = at(g, kind, o, isTwo({ kind }) ? dz * .75 : dz),
          p = g.state.player;
        g.state.money = 500;
        c.fuel = tank(c) - 6;
        const a = g.actions().find((q) => q.id === 'fuel:van');
        if (!a || !g.act(a.id)) {
          bad.push([n, kind, dz, a ? 'refused' : 'no offer']);
          continue;
        }
        let k = 0,
          deep = 0;
        while (p.fuel && k++ < 30 * 40) {
          g.step(STEP, {});
          const q = { x: p.x, z: p.z };
          g.bodyOut(q, .25, c);
          deep = Math.max(deep, Math.hypot(q.x - p.x, q.z - p.z));
        }
        const e = g.drain().find((q) => q.type === 'filled');
        if (
          !e ||
          e.why !== 'full' ||
          level(c) < .99 ||
          e.cost !== Math.ceil(e.litres * PRICE - 1e-6) ||
          g.state.money !== 500 - e.cost ||
          deep > .12
        )
          bad.push([n, kind, dz, e?.why, level(c).toFixed(2), 'deep', deep.toFixed(2)]);
      }
  assert.deepEqual(bad, []);
});
test('a wide truck close to the pump: filled where a person fits between them, and where they do not you are told so', () => {
  for (const gap of [2.2, 2.4, 2.6]) {
    const g = new Game(3),
      c = at(g, 'boxtruck', PUMPS[3], -gap);
    Object.assign(c, { x: 506, a: -Math.PI / 2, fuel: 100 });
    Object.assign(g.state.player, { x: 505.6, z: 167.5 });
    const a = g.actions().find((q) => q.id === 'fuel:van');
    assert.ok(a);
    g.drain();
    g.act(a.id);
    run(g, 25);
    const said = g.drain().some((e) => e.type === 'blocked' || (e.type === 'filled' && e.why === 'blocked'));
    assert.ok(gap < 2.3 ? said || c.fuel > 109 : c.fuel > 109, `${gap} m: ${c.fuel}`);
    assert.equal(g.state.player.fuel ?? null, null);
  }
});
test('you can stop early, cannot spend what you do not have, and an empty purse buys nothing', () => {
  const g = new Game(3),
    c = at(g, 'saloon', PUMPS[0]);
  g.state.money = 3;
  assert.match(g.actions().find((q) => q.id === 'fuel:van').label, /15 litres/);
  g.act('fuel:van');
  run(g, 20);
  assert.equal(g.state.money, 0);
  assert.ok(Math.abs(c.fuel - 17) < .2, c.fuel);
  assert.ok(!g.actions().some((q) => q.id === 'fuel:van'));
  at(g, 'saloon', PUMPS[0]);
  g.state.money = 100;
  g.act('fuel:van');
  for (let k = 0; k < 600 && !(g.state.player.fuel.litres > 5); k++) g.step(STEP, {});
  assert.deepEqual(
    g.actions().map((q) => q.id),
    ['fuel:stop'],
  );
  g.act('fuel:stop');
  assert.equal(g.state.player.fuel, null);
  assert.ok(g.state.money < 100 && g.state.money > 97);
  at(g, 'saloon', PUMPS[0]);
  g.act('fuel:van');
  run(g, .5);
  g.step(STEP, { z: 1 });
  assert.equal(g.state.player.fuel, null, 'a push on the stick ends it');
});
test('a can: bought at a pump, poured into a dry car anywhere, and refilled for less', () => {
  const g = new Game(3),
    c = at(g, 'hatch', PUMPS[0]),
    p = g.state.player;
  g.state.money = 50;
  g.act('fuel:can');
  assert.equal(p.can, CAN.litres);
  assert.equal(g.state.money, 45);
  Object.assign(c, { x: 200, z: 50.5, a: Math.PI / 2, fuel: 0 });
  Object.assign(p, { x: 199, z: 48 });
  const a = g.actions().find((q) => q.id === 'fuel:pour:van');
  assert.ok(a);
  g.act(a.id);
  run(g, 12);
  assert.ok(Math.abs(c.fuel - CAN.litres) < .1, c.fuel);
  assert.equal(p.can, 0);
  assert.ok(!g.actions().some((q) => q.id.startsWith('fuel:pour')));
  at(g, 'hatch', PUMPS[0]);
  assert.ok(g.actions().some((q) => q.id === 'fuel:can' && /Refill/.test(q.label)));
});
test('saves: petrol is kept, an older save has some in every tank, and a taken car keeps what it had', () => {
  const g = new Game(5);
  for (const c of [...g.state.cars, ...g.state.traffic]) {
    assert.equal(c.fuel, undefined);
    if (burns(c)) assert.ok(level(c) >= .3 && level(c) <= .9, c.id);
  }
  g.car('van').fuel = 7.5;
  const h = new Game(5, JSON.parse(JSON.stringify(g.state)));
  assert.equal(fuelOf(h.car('van')), 7.5);
  run(h, 2);
  assert.equal(h.car('van').fuel, 7.5, 'parked: it burns nothing');
});
test('the way through each forecourt is clear of everything solid', () => {
  for (const st of STATIONS)
    for (let s = 0; s < st.len; s += .25) {
      const q = along(st, s);
      for (const o of SOLIDS) {
        if (Math.abs(o.x - q.x) > 6 || Math.abs(o.z - q.z) > 6) continue;
        const dx = o.x - q.x,
          dz = o.z - q.z,
          f = dx * Math.sin(q.a) + dz * Math.cos(q.a),
          l = Math.abs(dx * Math.cos(q.a) - dz * Math.sin(q.a));
        assert.ok(
          !(Math.abs(f) < 1.5 && l < 1.05 + (o.r ?? Math.min(o.w, o.d) / 2)),
          `${o.kind} at ${o.x},${o.z}, car at ${q.x.toFixed(1)},${q.z.toFixed(1)}`,
        );
      }
    }
});
test('a townsperson turns in, fills up, and drives on without a jump or a scrape', () => {
  for (const [n, st] of STATIONS.entries()) {
    if (st.park) continue; /* the car park: test/parking.test.mjs */
    const g = new Game(7),
      s = g.state;
    s.player.hidden = true;
    const t = s.traffic.find((q) => !q.kind && !['t12', 't15', 't17'].includes(q.id));
    s.traffic = [t];
    Object.assign(t, {
      i: st.i,
      j: st.j,
      d: 2,
      u: 6,
      v: 5,
      lat: 1.5,
      x: st.i * 44,
      z: st.j * 44 + 4.5,
      a: -Math.PI / 2,
      park: null,
      next: null,
      fill: { at: n, s: 0, phase: 'up', wait: 0 },
    });
    let out = false,
      jump = 0,
      turn = 0,
      was = { x: t.x, z: t.z, a: t.a },
      k = 0;
    for (; k < 30 * 70 && t.fill; k++) {
      g.step(STEP, {});
      if (s.motorists?.some((m) => m.car === t.id && m.phase === 'shop')) out = true;
      jump = Math.max(jump, Math.hypot(t.x - was.x, t.z - was.z));
      turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(t.a - was.a), Math.cos(t.a - was.a))));
      was = { x: t.x, z: t.z, a: t.a };
    }
    assert.ok(out, 'the driver got out at the pump');
    assert.ok(!t.fill && !t.wreck && !t.damage, `station ${n} still there`);
    assert.equal(t.d, 3);
    assert.ok(jump < .45 && turn < .13, `${jump.toFixed(2)} ${turn.toFixed(2)}`);
    run(g, 4);
    assert.ok(t.v > 1 && Math.abs(t.x - (t.i * 44 + 7.5)) < 2.5, 'back in lane');
  }
});
test("in a new game, and one saved before, nothing of the town's own stands on the way through a station or into the car park", () => {
  for (const seed of [1, 7, 44]) {
    const g = new Game(seed),
      s = g.state,
      stuck = (q) =>
        STATIONS.flatMap((st, n) =>
          q.cars
            .filter((o) => !(o.lv > 1.5) && st.P.some(([x, z]) => Math.hypot(o.x - x, o.z - z) < (st.park ? 2.4 : 3)))
            .map((o) => `${o.id} at ${n}`),
        );
    assert.deepEqual(stuck(s), []);
    const old = JSON.parse(g.save()),
      a = old.state ?? old;
    const st = STATIONS[0];
    a.cars.push({ ...a.cars.find((o) => /^p\d/.test(o.id)), id: 'p169', x: st.P.at(-1)[0], z: st.P.at(-1)[1] });
    assert.deepEqual(stuck(Game.load(JSON.stringify(old)).state), []);
    a.cars.at(-1).taken = true;
    assert.deepEqual(
      stuck(Game.load(JSON.stringify(old)).state),
      ['p169 at 0'],
      'one you drove there yourself stays where you left it',
    );
  }
});
test('a townsperson low on petrol stops on the way home, fills up as themselves, and still gets home in the same car', () => {
  const g = new Game(3),
    s = g.state;
  g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
  for (const c of s.cars) if (/^o4\d|^o5\d|^o6\d|^o7\d/.test(c.id) && burns(c)) c.fuel = tank(c) * .2;
  const filled = new Set(),
    who = new Set();
  let twice = 0;
  while (s.t < 480 + 180) {
    s.player.hidden = true;
    g.step(STEP, {});
    g.drain();
    for (const c of s.traffic)
      if (c.commute && c.fill?.phase === 'off' && !filled.has(c.id)) {
        filled.add(c.id);
        assert.ok(level(c) > .9, `${c.id} ${level(c).toFixed(2)}`);
      }
    for (const m of s.motorists ?? [])
      if (m.who && s.traffic.find((q) => q.id === m.car)?.fill) {
        who.add(m.who);
        assert.equal(m.model, s.walkers.find((w) => w.id === m.who).model);
      }
    if (Math.round(s.t * 30) % 300 === 0) {
      const ids = [...s.cars, ...s.traffic].map((c) => c.id);
      twice += ids.length - new Set(ids).size;
    }
  }
  assert.ok(filled.size >= 4, `${filled.size} filled up`);
  assert.ok(who.size >= 4);
  assert.equal(twice, 0);
  for (const id of filled)
    assert.ok(
      [...s.cars, ...s.traffic].some((c) => c.id === id),
      `${id} is gone`,
    );
});
