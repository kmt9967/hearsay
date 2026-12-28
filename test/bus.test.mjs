// The town bus: its stops, its round, the people who use it, and your own ride on it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { DOOR, LINES, N, SEATS, STOPS, atBay, buses, doorAt, eta, left, nextStop, riders, trip } from '../src/core/bus.js';
import { SOLIDS, overlap } from '../src/core/solids.js';
import { DOORS, inWall } from '../src/core/city.js';
import { ROOMS } from '../src/core/rooms.js';
import { spotsOf } from '../src/core/commute.js';
const DT = 1 / 30,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  dry = (g) => {
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
    return g;
  },
  can = (g, id) => g.actions().find((a) => a.id === id && !a.off);
/** You on the pavement at a stop, and a bus standing there with its door open. */
function at(n = 1, seed = 5) {
  const g = dry(new Game(seed)),
    s = g.state,
    p = s.player,
    st = STOPS[n],
    c = buses(s).find((q) => q.bus.line === st.line);
  s.traffic = s.traffic.filter((q) => q.bus || dist(q, st.bay) > 30);
  s.money = 20;
  Object.assign(c, {
    i: st.i,
    j: st.j,
    d: st.d,
    u: st.at,
    lat: 2.5,
    x: st.bay.x,
    z: st.bay.z,
    a: st.a,
    v: 0,
    park: { at: st.at, stay: 99, left: 1 },
  });
  Object.assign(c.bus, { leg: st.leg, stop: st.n, open: 1, t: 0, gap: 0, shut: false });
  c.route = [LINES[st.line][(st.leg + 1) % N].d];
  Object.assign(p, { x: st.x, z: st.z, hidden: false, car: null, room: null });
  return { g, s, p, st, c };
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
};

test('every stop stands on open pavement: room to wait, to get to the door and to pull in', () => {
  assert.ok([0, 1].every((l) => STOPS.filter((q) => q.line === l).length >= 8));
  const g = new Game(3),
    cars = [...Object.values(spotsOf(g.state)).flatMap((q) => [q.home, q.work, q.out].filter(Boolean)), ...g.state.cars];
  for (const st of STOPS) {
    assert.ok(st.leg >= 0, st.name);
    for (const q of [...st.queue, st]) {
      assert.ok(!inWall(q, .3), `${st.name}: in a wall`);
      const hit = SOLIDS.find((o) => overlap(q, .3, o));
      assert.ok(!hit, `${st.name}: a ${hit?.kind} stands where people wait`);
    }
    for (const o of cars) assert.ok(!atBay(o.x, o.z), `${st.name}: ${o.id ?? 'a car'} stands in the bay`);
    assert.ok(
      SOLIDS.some((o) => o.kind === 'shelter' && dist(o, st.shelter) < 2) &&
        SOLIDS.some((o) => o.kind === 'bench' && dist(o, st.shelter) < 1),
      `${st.name}: no shelter`,
    );
  }
});
test('no stop blocks a door, and a person fits past its shelter on every side', () => {
  const doors = [
      ...Object.entries(DOORS).map(([id, d]) => ({ id, x: d.x, z: d.z })),
      ...Object.values(ROOMS)
        .filter((r) => r.door)
        .map((r) => ({ id: r.id, x: r.door.x, z: r.door.z })),
    ],
    own = (o) =>
      o.kind === 'shelter' || o.kind === 'busstop' || (o.kind === 'bench' && STOPS.some((q) => dist(o, q.shelter) < 1)),
    S = SOLIDS.filter((o) => !own(o));
  for (const st of STOPS) {
    const P = (u, l) => st.P(st.at + u, l);
    for (const d of doors)
      for (const p of [P(-1.9, 7.2), P(0, 7.2), P(1.6, 7.2), st.post])
        assert.ok(dist(d, p) > 2.6, `${st.name}, line ${st.line}: ${dist(d, p).toFixed(1)} m from the door of ${d.id}`);
    for (let u = -2.9; u <= 2.5; u += .3)
      for (let l = 5.3; l <= 8; l += .3) {
        const o = S.find((q) => overlap(P(u, l), .32, q));
        assert.ok(!o, `${st.name}, line ${st.line}: a ${o?.kind} against its shelter`);
      }
  }
});
test('a day of it: the buses keep going round, people ride to where they are going, each on their own seat, and none is left aboard', () => {
  const g = new Game(3),
    s = g.state,
    legs = {},
    on = {},
    longest = {};
  let got = 0,
    off = 0,
    still = {},
    worst = 0;
  s.player.hidden = true;
  while (s.t < 480 * 1.7) {
    s.player.hidden = true;
    g.step(DT, {});
    g.drain();
    for (const c of buses(s)) {
      (legs[c.id] ??= new Set()).add(c.bus.leg);
      assert.ok(!c.wreck, `${c.id} was wrecked`);
      still[c.id] = Math.abs(c.v) < .3 && c.bus.stop == null ? (still[c.id] ?? 0) + DT : 0;
      worst = Math.max(worst, still[c.id]);
      const r = riders(s, c).map((w) => w.ride.seat);
      assert.equal(new Set(r).size, r.length, 'two on one seat');
    }
    for (const w of s.walkers) {
      const now = w.ride?.phase === 'on';
      if (now && !on[w.id]) {
        got++;
        on[w.id] = s.t;
      }
      if (!now && on[w.id]) {
        off++;
        const st = STOPS.find((q) => dist(q, w) < 16);
        assert.ok(st, `${w.id} got off where there is no stop`);
        on[w.id] = 0;
      }
      if (now) longest[w.id] = Math.max(longest[w.id] ?? 0, s.t - on[w.id]);
    }
  }
  assert.ok(
    Object.values(legs).filter((q) => q.size >= 20).length >= 3,
    `streets covered: ${Object.entries(legs).map(([k, q]) => `${k} ${q.size}`)}`,
  );
  assert.ok(got >= 12, `only ${got} rode`);
  const aboard = s.walkers.filter((w) => w.ride && w.ride.phase !== 'go').length;
  assert.ok(Math.abs(got - off - aboard) <= 2, `${got} on, ${off} off, ${aboard} still riding`);
  assert.ok(Math.max(...Object.values(longest)) < 420, `aboard for ${Math.max(...Object.values(longest)).toFixed(0)} s`);
  assert.ok(worst < 90, `stood ${worst.toFixed(0)} s in the road`);
});
test('your own ride: on by the door, a crown, down the aisle to a seat, the bell, and off at the next stop', () => {
  const { g, s, p, st, c } = at(1),
    a = g.actions().find((q) => q.id === `bus:${c.id}`);
  assert.match(a.label, /Get on/);
  g.act(a.id);
  let was = null;
  const seen = [];
  const smooth = () => {
    const ph = p.ride?.phase ?? 'street';
    if (seen.at(-1) !== ph) seen.push(ph);
    const now = { x: p.x, z: p.z };
    if (was) assert.ok(dist(was, now) < .5, `jumped ${dist(was, now).toFixed(2)} m while ${ph}`);
    was = now;
  };
  const ev = go(g, 20, () => p.ride?.phase === 'on', smooth);
  assert.ok(ev.some((e) => e.type === 'fare'));
  assert.equal(s.money, 19);
  assert.ok(p.hidden && SEATS[p.ride.seat]);
  assert.ok(!g.actions().some((q) => /^(car|jack|door)/.test(q.id)), 'nothing in the street is in reach from your seat');
  assert.ok(can(g, 'bus:bell'));
  g.act('bus:bell');
  const to = STOPS[p.ride.to];
  assert.equal(to.name, 'the Square');
  go(g, 120, () => !p.ride, smooth);
  assert.deepEqual(seen, ['go', 'in', 'on', 'out', 'street']);
  assert.ok(!p.hidden && dist(p, to) < 3 && dist(to, st) > 60 && !inWall(p, .3));
  assert.equal(s.money, 19);
  const x = p.x;
  for (let k = 0; k < 20; k++) g.step(DT, { x: 1, z: 0 });
  assert.ok(Math.abs(p.x - x) > .3 || p.vx || p.vz, 'and you can walk away');
});
test('changing your mind: the bell can be taken back, and then you ride past', () => {
  const { g, p, c } = at(1);
  g.act(`bus:${c.id}`);
  go(g, 20, () => p.ride?.phase === 'on');
  g.act('bus:bell');
  assert.notEqual(p.ride.to, 1);
  g.act('bus:stay');
  assert.equal(p.ride.to, null);
  go(g, 60, () => c.bus.leg >= 8);
  assert.equal(p.ride?.phase, 'on');
});
test('waiting: the time goes by until the bus is there with its door open; at night there is none', () => {
  const g = dry(new Game(5)),
    s = g.state,
    p = s.player,
    st = STOPS[4];
  Object.assign(p, { x: st.shelter.x, z: st.shelter.z, hidden: false });
  for (const c of buses(s)) if (c.bus.stop === st.n) c.bus.shut = true;
  g.step(DT, {});
  const t0 = s.t,
    a = can(g, 'bus:wait');
  assert.ok(
    a,
    g
      .actions()
      .map((q) => q.id)
      .join(),
  );
  assert.ok(eta(s, st) > 9);
  g.act(a.id);
  const e = g.drain().find((q) => q.type === 'waited');
  assert.ok(e?.came, 'no bus');
  assert.ok(s.t - t0 < 240 && !p.hidden && p.waiting == null);
  assert.ok(g.actions().some((q) => /^bus:u9/.test(q.id)) || buses(s).some((c) => c.bus.stop === st.n && c.bus.open > .5));
  s.traffic = s.traffic.filter((c) => !c.bus);
  s.t = 480 + 3 * 20;
  assert.ok(!can(g, 'bus:wait'));
  assert.match(g.actions().find((q) => /^bus/.test(q.id)).label, /until five/);
});
test('not with a parcel, not without a crown, and nobody takes the bus itself', () => {
  for (const why of ['cargo', 'money']) {
    const { g, s, p, c } = at(1);
    if (why === 'cargo') p.cargo = { kind: 'parcel' };
    else s.money = 0;
    const a = g.actions().find((q) => q.id === `bus:${c.id}`);
    assert.ok(a?.off, why);
  }
  const { g, c } = at(1);
  assert.ok(!g.actions().some((a) => a.id.includes(c.id) && !a.id.startsWith('bus:')));
});
test('news goes by bus: somebody who saw something tells whoever rides with them, and it weakens', () => {
  const { g, s, c } = at(1),
    [a, b] = s.walkers.filter((w) => !w.local && !w.drive && !w.at);
  s.facts.zz = { id: 'zz', kind: 'theft', x: 0, z: 0, t: s.t, coat: 'grey' };
  for (const [w, seat] of [
    [a, 1],
    [b, 4],
  ])
    Object.assign(w, {
      ride: { bus: c.id, seat, to: 5, for: 'x', phase: 'on', t: 0 },
      inside: true,
      saw: null,
      path: null,
      down: 0,
      flee: 0,
      drive: null,
    });
  a.saw = { fact: 'zz', t: s.t, conf: .8, hops: 0 };
  const ev = go(g, 60, () => b.saw || b.knew?.includes('zz'));
  assert.ok(b.knew?.includes('zz'), 'never told');
  const e = ev.find((q) => q.type === 'worktalk' && q.fact === 'zz');
  assert.equal(e.place, c.id);
  assert.ok(!b.saw || b.saw.conf < .8);
});
test('a wrecked bus puts everybody out on the street, and later another runs', () => {
  const { g, s, p, c } = at(1),
    w = s.walkers.find((q) => !q.local && !q.drive);
  g.act(`bus:${c.id}`);
  go(g, 20, () => p.ride?.phase === 'on');
  w.ride = { bus: c.id, seat: 9, to: 5, for: 'x', phase: 'on', t: 0 };
  w.inside = true;
  c.wreck = 1;
  c.damage = 100;
  g.step(DT, {});
  assert.ok(!p.ride && !p.hidden && !w.ride && !w.inside);
  assert.ok(!inWall(p, .3));
  s.traffic.splice(s.traffic.indexOf(c), 1);
  go(g, 40, () => buses(s).length === 4);
  assert.equal(buses(s).length, 4);
});
test('older games get their buses, a car you took stays where you left it, and a ride goes on after loading', () => {
  for (const name of ['on-a-job', 'in-a-yard']) {
    const g = Game.load(readFileSync(new URL(`./saves/1.0.1-${name}.json`, import.meta.url), 'utf8'));
    assert.ok(buses(g.state).length >= 3, name);
    go(g, 5);
  }
  const { g, s, p, c } = at(1);
  g.act(`bus:${c.id}`);
  go(g, 20, () => p.ride?.phase === 'on');
  const st = STOPS[7];
  s.cars.push(
    { id: 'p777', kind: 'sedan', paint: 'teal', x: st.bay.x, z: st.bay.z, a: st.a, v: 0, taken: 1 },
    { id: 'p778', kind: 'sedan', paint: 'teal', x: STOPS[5].bay.x, z: STOPS[5].bay.z, a: st.a, v: 0 },
  );
  const h = Game.load(g.save()),
    q = h.state;
  assert.equal(q.player.ride?.phase, 'on');
  assert.ok(q.cars.some((o) => o.id === 'p777') && !q.cars.some((o) => o.id === 'p778'));
  h.act('bus:bell');
  go(h, 120, () => !q.player.ride);
  assert.ok(!q.player.ride && !q.player.hidden);
});
test('nobody takes the bus for a short way, or one that goes the long way round', () => {
  assert.equal(trip({ x: 100, z: 140 }, { x: 180, z: 140 }), null);
  const t = trip(STOPS[7], STOPS[2]);
  assert.ok(t && t.a !== t.b);
  assert.ok(DOOR.x < 0, 'the door is on the pavement side');
});
test('the bell always means the next stop, even with the doors still open; getting off again here is asked for by name', () => {
  const { g, p, c } = at(1);
  g.act(`bus:${c.id}`);
  go(g, 20, () => p.ride?.phase === 'on');
  Object.assign(c.bus, { stop: 1, shut: false, t: 0 });
  const said = (id) => g.actions().find((a) => a.id === id)?.label ?? '';
  assert.match(said('bus:bell'), /the Square/);
  assert.ok(said('bus:off').includes(STOPS[1].name));
  assert.ok(g.act('bus:off'));
  assert.equal(p.ride.to, 1);
  go(g, 30, () => !p.ride);
  assert.ok(!p.ride && dist(p, STOPS[1]) < 4);
});
test('a bus that pulled up short of its post does not name the stop it has just left', () => {
  const { g, p, c } = at(1),
    st = STOPS[1];
  g.act(`bus:${c.id}`);
  go(g, 20, () => p.ride?.phase === 'on');
  c.u = st.at - 9;
  Object.assign(c.bus, { stop: 1, shut: true });
  assert.equal(nextStop(c).name, 'the Square');
  left(c);
  assert.equal(nextStop(c).name, 'the Square');
  assert.ok(!g.act('bus:off') || p.ride.to == null);
});
