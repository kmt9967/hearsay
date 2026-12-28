// The multi-storey car park, its barriers and fees, and the cars that are yours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, HOUR } from '../src/core/game.js';
import { ARMS, COLUMNS, deckAt, LEVELS, RAMP, ROWS, STAIR, TOP, bayAt, inside } from '../src/core/decks.js';
import { RATE, fee } from '../src/core/parking.js';
import { HOMES, bill, kerb, owned, whereIs, worth } from '../src/core/keep.js';
const STEP = 1 / 30,
  quiet = (seed = 5) => {
    const g = new Game(seed),
      s = g.state;
    s.traffic = [];
    s.money = 300;
    s.t = 11 * HOUR;
    g.log = [];
    const was = g.emit;
    g.emit = function (t, e) {
      this.log.push([t, e]);
      return was.call(this, t, e);
    };
    return g;
  };
const run = (g, sec, input = {}) => {
    for (let k = 0; k < sec * 30; k++) g.step(STEP, input);
  },
  got = (g, t) => g.log.filter((q) => q[0] === t).map((q) => q[1]);
/** Drives `way` as a careful driver would. */
function drive(g, id, way, sec = 90) {
  const c = g.car(id),
    p = g.state.player;
  let n = 0;
  for (let k = 0; k < sec * 30 && n < way.length; k++) {
    const [x, z] = way[n];
    if (Math.hypot(x - c.x, z - c.z) < 2.2) {
      n++;
      continue;
    }
    const to = Math.atan2(x - c.x, z - c.z),
      da = Math.atan2(Math.sin(to - c.a), Math.cos(to - c.a)),
      k2 = g.state.park,
      hold =
        k2 &&
        ((Math.abs(c.x - 405.5) < 2.5 && Math.sin(c.a) > .7 && !k2.in.up && c.z > 171) ||
          (Math.abs(c.x - 413.5) < 2.5 && Math.sin(c.a) < -.7 && !k2.out.up && c.z > 169)),
      vt = hold ? 1.5 : Math.abs(da) > .4 ? 3 : 4.4;
    g.step(STEP, { x: Math.max(-1, Math.min(1, -da * 2.2)), z: c.v < vt ? -1 : c.v > vt + .8 ? 1 : 0 });
  }
  return n;
}
const LOOP = [
  [418, 172.6],
  [430, 172.2],
  [434.5, 170.3],
  [436.7, 165],
  [436.4, 154],
  [433, 149.4],
  [427, 147.8],
  [418, 147.8],
  [413.5, 150],
  [411.4, 154],
  [411.4, 164],
  [413.2, 170],
];
const seat = (g, id, at) => {
  const c = g.car(id),
    p = g.state.player;
  Object.assign(c, { v: 0, u: 0, w: 0, ...at });
  Object.assign(p, { x: c.x, z: c.z, car: id, board: null, lv: c.lv ?? 0 });
  return c;
};

test('you drive in from the street, take a ticket, and go up every ramp to the roof without a scratch', () => {
  const g = quiet();
  g.state.cars = g.state.cars.filter((c) => c.id === 'van');
  const c = seat(g, 'van', { x: 399, z: 173.7, a: Math.PI / 2 }),
    way = [[409, 173.7], ...LOOP, ...LOOP, ...LOOP.slice(0, 7)];
  assert.equal(drive(g, 'van', way, 120), way.length);
  assert.ok(Math.abs((c.lv ?? 0) - TOP) < .1, `height ${c.lv}`);
  assert.equal(got(g, 'ticket').length, 1);
  assert.ok((c.damage ?? 0) < 4, `damage ${c.damage}`);
  assert.equal(got(g, 'snapped').length, 0);
});
test('the floors are one above another: standing on one, you do not meet what is on the next', () => {
  const g = quiet(),
    p = g.state.player,
    up = g.state.cars.find((c) => c.lv > 1.5 && c.lv < 4);
  assert.ok(up);
  Object.assign(p, { x: up.x, z: up.z, lv: 0, car: null });
  assert.ok(!g.actions().some((a) => a.id === `car:${up.id}`), 'not from the floor below');
  g.step(STEP, {});
  assert.ok(Math.hypot(p.x - up.x, p.z - up.z) < .3, 'not pushed by it');
  Object.assign(p, { x: up.x - 1.5, z: up.z, lv: up.lv });
  assert.ok(
    g.actions().some((a) => a.id === `car:${up.id}`),
    'from beside it',
  );
});
test('the stairs go all the way, a step at a time', () => {
  for (let f = 0; f < 3; f++) {
    let y = LEVELS[f];
    const x = (STAIR.x0 + STAIR.x1) / 2;
    for (let z = STAIR.z1 + .4; z > STAIR.z0 - .4; z -= .05) {
      const n = deckAt(x, z, y);
      assert.ok(n - y < .3 && n - y > -.05, `${z.toFixed(2)} ${y} ${n}`);
      y = n;
    }
    assert.ok(Math.abs(y - LEVELS[f + 1]) < .05, `${y}`);
  }
});
test('the bays are clear of the columns, and there is a car in some of them on every floor', () => {
  for (let r = 0; r < ROWS.length; r++)
    for (let n = 0; n < 4; n++) {
      const b = bayAt(r, n);
      assert.ok(
        !COLUMNS.some((q) => b.x + .95 > q.x0 && b.x - .95 < q.x1 && b.z + 2.2 > q.z0 && b.z - 2.2 < q.z1),
        `${r} ${n}`,
      );
    }
  const g = new Game(3);
  for (const y of LEVELS)
    assert.ok(
      g.state.cars.some((c) => inside(c.x, c.z) && Math.abs((c.lv ?? .14) - y) < .2),
      `floor ${y}`,
    );
});
test('parking costs nothing for the first hour, then by the time, up to a limit; what you cannot pay is owed', () => {
  assert.equal(fee(0, HOUR * .9, HOUR), 0);
  assert.equal(fee(0, HOUR * 2, HOUR), 1);
  assert.equal(fee(0, HOUR * 5, HOUR), 2);
  assert.equal(fee(0, HOUR * 90, HOUR), RATE.most);
  assert.equal(fee(undefined, 5, HOUR), RATE.lost);
  const out = (money, more = {}) => {
    const g = quiet();
    g.step(STEP, {});
    seat(g, 'van', { x: 417.5, z: 170.4, a: -Math.PI / 2 });
    Object.assign(g.state.park, { tickets: { van: g.state.t - 5 * HOUR }, ...more });
    g.state.money = money;
    drive(
      g,
      'van',
      [
        [410, 170.45],
        [405, 169],
      ],
      25,
    );
    return g;
  };
  let g = out(50);
  assert.equal(g.state.money, 48);
  assert.equal(g.state.park.tickets.van, undefined);
  assert.equal(got(g, 'snapped').length, 0);
  g = out(0);
  assert.equal(g.state.park.owes, 2);
  assert.ok(g.car('van').x < 409, 'let out all the same');
  g.state.money = 9;
  Object.assign(g.state.player, { car: null, x: 411.4, z: 172.1, lv: 0 });
  const a = g.actions().find((q) => q.id === 'park:owes');
  assert.ok(a);
  g.act(a.id);
  assert.equal(g.state.park.owes, 0);
  assert.equal(g.state.money, 7);
  g = out(50, { season: 1e6 });
  assert.equal(g.state.money, 50, 'a season ticket');
});
test('a barrier is solid until it lifts: at speed it snaps, which is seen and owed for; a lorry is turned away', () => {
  let g = quiet(),
    c = seat(g, 'van', { x: 402, z: 173.7, a: Math.PI / 2, v: 9 });
  for (let k = 0; k < 60 && !got(g, 'snapped').length; k++) g.step(STEP, { z: -1 });
  assert.equal(got(g, 'snapped').length, 1);
  assert.ok(g.state.park.owes >= 5);
  assert.ok(Object.values(g.state.facts).some((f) => f.kind === 'kerb'));
  g = quiet();
  c = seat(g, 'van', { x: 404, z: 173.7, a: Math.PI / 2 });
  c.kind = 'boxtruck';
  run(g, 4, {});
  for (let k = 0; k < 150; k++) g.step(STEP, { z: c.v < 1.5 ? -1 : 0 });
  assert.ok(!g.state.park.in.up);
  assert.ok(c.x < 409.5, `${c.x}`);
  assert.ok(got(g, 'tootall').length);
  assert.ok(ARMS.in.z0 < 173.7);
});
test('a townsperson parks, walks over to the clothes shop and back, and drives out by the other barrier', () => {
  const g = new Game(7),
    s = g.state;
  s.player.hidden = true;
  s.t = 12 * HOUR;
  const t = s.traffic.find((q) => !q.kind && !['t12', 't15', 't17'].includes(q.id));
  s.traffic = [t];
  Object.assign(t, {
    i: 9,
    j: 4,
    d: 3,
    u: 0,
    v: 5,
    lat: 1.5,
    x: 403.5,
    z: 182,
    a: Math.PI,
    park: null,
    next: null,
    fill: { at: 2, s: 0, phase: 'up', wait: 0 },
  });
  let shop = false,
    jump = 0,
    was = { x: t.x, z: t.z },
    k = 0;
  for (; k < 30 * 260 && t.fill; k++) {
    g.step(STEP, {});
    shop ||= !!s.motorists?.some((m) => m.car === t.id && m.phase === 'shop');
    jump = Math.max(jump, Math.hypot(t.x - was.x, t.z - was.z));
    was = { x: t.x, z: t.z };
  }
  assert.ok(shop);
  assert.ok(!t.fill && !t.damage && !t.wreck);
  assert.ok(jump < .45);
  assert.equal(s.park.tickets[t.id], undefined);
});
test('a car you bought is brought to your door from wherever it stands, as it was, and is never lost on the way', () => {
  for (const [x, z, lv] of [
    [436.6, 160, TOP],
    [300, 222.5, 0],
  ]) {
    let g = new Game(5);
    const s0 = g.state;
    s0.t = 11 * HOUR;
    s0.money = 300;
    let c = g.car('d1');
    Object.assign(g.state.player, { x: c.x + 1.6, z: c.z });
    g.act('buy:d1');
    assert.ok(c.bought != null);
    Object.assign(c, { x, z, lv, damage: 12, fuel: 20, tune: { tyres: true }, paint: 'teal' });
    Object.assign(s0.player, { x: 116, z: 133.2 });
    const m0 = s0.money,
      a = g.actions().find((q) => q.id === 'bring:d1');
    assert.ok(a, 'offered at your door');
    g.act(a.id);
    assert.equal(s0.money, m0 - bill(c));
    assert.ok(!g.actions().some((q) => q.id.startsWith('bring:')), 'offered, and charged, twice');
    g.act(a.id);
    assert.equal(s0.money, m0 - bill(c));
    assert.match(whereIs(g.state, c), /on its way/);
    let half = false;
    for (let k = 0; k < 30 * 200; k++) {
      const s = g.state;
      Object.assign(s.player, { x: 116, z: 133.2, vx: 0, vz: 0 });
      g.step(STEP, {});
      assert.equal(owned(s).filter((q) => q.id === 'd1').length, 1, 'always one of it');
      if (!half && s.traffic.some((t) => t.bring)) {
        half = true;
        g = new Game(5, JSON.parse(JSON.stringify(s)));
      } else if (half && !s.traffic.some((t) => t.bring)) break;
    }
    c = g.state.cars.find((q) => q.id === 'd1');
    assert.ok(half && c, 'arrived, and across a save');
    assert.ok(HOMES.home && Math.hypot(c.x - kerb(HOMES.home, 16).x, c.z - kerb(HOMES.home, 16).z) < 14, `${c.x} ${c.z}`);
    assert.equal(c.damage, 12);
    assert.equal(c.tune.tyres, true);
    assert.equal(c.paint, 'teal');
    assert.equal(whereIs(g.state, c), 'outside your door');
    assert.ok(!c.owner);
  }
});
test('the dealer buys a car back for less than it cost, and will sell it again; stolen cars are not yours to sell', () => {
  const g = quiet(),
    s = g.state,
    c = g.car('d1');
  Object.assign(s.player, { x: c.x + 1.6, z: c.z, car: null });
  assert.ok(!g.actions().some((a) => a.id === 'sell:d1'));
  g.act('buy:d1');
  assert.equal(s.money, 180);
  const a = g.actions().find((q) => q.id === 'sell:d1');
  assert.ok(a);
  const w = worth(c);
  assert.ok(w > 50 && w < 120);
  g.act('sell:d1');
  assert.equal(s.money, 180 + w);
  assert.ok(g.actions().some((q) => q.id === 'buy:d1'));
});
test('an older save has the car park, with nothing owed', () => {
  const g = new Game(4),
    s = JSON.parse(JSON.stringify(g.state));
  delete s.park;
  s.cars = s.cars.filter((c) => !/^g\d/.test(c.id));
  for (const c of [s.player, ...s.cars]) delete c.lv;
  const h = new Game(4, s);
  run(h, 1);
  assert.equal(h.state.park.owes, 0);
  assert.ok(h.car('g3'));
  assert.ok(RAMP.x0 > 0);
});
