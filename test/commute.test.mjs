// People who drive to work, traffic by the hour, the crew on the building site, and what is said at work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { half, kindOf } from '../src/core/fleet.js';
import { Game } from '../src/core/game.js';
import { brolly } from '../src/core/walkers.js';
import { CAST } from '../src/core/cast.js';
import { DOORS, PARKED } from '../src/core/city.js';
import { DRIVERS, carOf, driverOf, flow, rank, spotsOf } from '../src/core/commute.js';
import { CREW, atSite } from '../src/core/crew.js';
import { spotAt } from '../src/core/doors.js';
const STEP = 1 / 30,
  near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  about = (s, id) => [...s.cars, ...s.traffic].filter((c) => c.id === id);
const start = (seed, hour, day = 1) => {
  const g = new Game(seed),
    s = g.state;
  s.t = ((day - 1) * 24 + hour) * 20;
  g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
  Object.assign(s.player, { x: -60, z: -200, hidden: true });
  return { g, s };
};

test('every commuter has a clear place at the kerb at both ends, and one car', () => {
  const { s } = start(2, 5),
    all = Object.values(spotsOf(s)).flatMap((q) => [q.home, q.work]);
  for (const [i, a] of all.entries()) {
    assert.ok(!PARKED.some((c) => near(c, a) < 7), 'on top of a parked car');
    assert.ok(!all.some((b, j) => j !== i && near(a, b) < 7), 'two in one place');
  }
  for (const [k] of DRIVERS) assert.equal(about(s, carOf(k)).length, 1);
  assert.ok(DRIVERS.every(([k]) => k < 40 && s.walkers[k].house === undefined));
});
test('they walk to the car, drive to work, park, and go in: one car all the way, and never a jump', () => {
  const { g, s } = start(3, 5.5),
    seen = {},
    was = {};
  for (let n = 0; n < 30 * 20 * 8.5; n++) {
    g.step(STEP, {});
    for (const [k] of DRIVERS) {
      const w = s.walkers[k],
        c = about(s, carOf(k));
      assert.equal(c.length, 1, `${carOf(k)}: ${c.length} of it`);
      if (was[k]) assert.ok(near(was[k], c[0]) < 1.2, `${carOf(k)} jumped ${near(was[k], c[0]).toFixed(1)} m`);
      was[k] = { x: c[0].x, z: c[0].z };
      if (w.drive) (seen[k] ??= new Set()).add(w.drive.phase);
      else if (seen[k]?.has('out')) seen[k].add('done');
    }
  }
  const whole = Object.values(seen).filter((q) => ['in', 'road', 'out', 'done'].every((p) => q.has(p))).length;
  assert.ok(whole >= 6, `${whole} of ${DRIVERS.length} drove to work and got out`);
  for (const [k] of DRIVERS)
    if (seen[k]?.has('done')) {
      const w = s.walkers[k],
        c = about(s, carOf(k))[0];
      assert.ok(
        near(c, spotsOf(s)[w.id].work) < 4,
        `${carOf(k)} is ${near(c, spotsOf(s)[w.id].work).toFixed(1)} m from its place`,
      );
    }
});
test('across a save in the middle of the drive', () => {
  let { g, s } = start(3, 5.5);
  const on = () => DRIVERS.find(([k]) => g.state.walkers[k].drive?.phase === 'road');
  for (let n = 0; n < 30 * 20 * 4 && !on(); n++) g.step(STEP, {});
  const [k] = on();
  for (let n = 0; n < 90; n++) g.step(STEP, {});
  const h = Game.load(g.save());
  h.weather = g.weather;
  for (let n = 0; n < 30 * 60; n++) {
    g.step(STEP, {});
    h.step(STEP, {});
  }
  assert.deepEqual(
    about(h.state, carOf(k)).map((c) => [c.x, c.z]),
    about(g.state, carOf(k)).map((c) => [c.x, c.z]),
  );
});
test('an older save gets the cars once, and its crew', () => {
  const { g, s } = start(4, 9);
  const old = JSON.parse(g.save());
  old.cars = old.cars.filter((c) => c.id[0] !== 'o');
  old.walkers[22].work = 'yards';
  const h = Game.load(JSON.stringify(old));
  for (const [k] of DRIVERS) assert.equal(about(h.state, carOf(k)).length, 1);
  assert.equal(h.state.walkers[22].work, 'site');
});
test('take the car from the kerb and its owner goes on foot; it is back in the small hours', () => {
  const { g, s } = start(3, 5.2),
    [k] = DRIVERS[0],
    w = s.walkers[k],
    c = about(s, carOf(k))[0];
  Object.assign(c, { x: -60, z: -190, taken: true, damage: 40 });
  for (let n = 0; n < 30 * 20 * 7; n++) {
    g.step(STEP, {});
    assert.ok(!w.drive, 'drove a car that is not there');
  }
  s.t = (24 + 2.4) * 20;
  Object.assign(s.player, { x: -60, z: -400 });
  Object.assign(w, { drive: null, x: w.home.x, z: w.home.z, inside: true, goal: 'home', path: null });
  for (let n = 0; n < 30 * 40; n++) g.step(STEP, {});
  const d = about(s, carOf(k));
  assert.equal(d.length, 1);
  assert.ok(near(d[0], spotsOf(s)[w.id].home) < 1, 'not back');
  assert.ok(!d[0].taken && !d[0].damage);
});
test('pull a commuter out: they are the one on the ground, with one car and no double', () => {
  const { g, s } = start(3, 5.5);
  let k;
  for (let n = 0; n < 30 * 20 * 5 && k === undefined; n++) {
    g.step(STEP, {});
    k = DRIVERS.find(
      ([q, kind]) =>
        s.walkers[q].drive?.phase === 'road' &&
        !/bike|cycle|scooter/.test(kind) &&
        !s.traffic.find((t) => t.id === carOf(q)).park,
    )?.[0];
  }
  const w = s.walkers[k],
    t = s.traffic.find((c) => c.id === carOf(k));
  t.v = 0;
  const p = spotAt(t, 1);
  Object.assign(s.player, { x: p.x, z: p.z, hidden: false });
  assert.ok(g.enter('jack', t.id));
  for (let n = 0; n < 30 * 6; n++) {
    if (s.player.approach || s.player.board) t.v = 0;
    g.step(STEP, {});
  }
  assert.equal(s.motorists.filter((m) => m.who === w.id).length, 1);
  assert.ok(w.held && w.inside, 'drawn twice');
  assert.equal(about(s, t.id).length, 0);
  for (let n = 0; n < 30 * 80; n++) g.step(STEP, {});
  assert.ok(!w.held && !w.drive);
});
test('the roads are quiet at night and full at five', () => {
  assert.ok(flow(3) < .35 && flow(8.5) === 1 && flow(17.5) === 1);
  for (const n of [12, 15, 17]) assert.equal(rank(n), 0);
  const count = (hour) => {
    const { g, s } = start(5, hour);
    for (let n = 0; n < 30 * 40; n++) g.step(STEP, {});
    return s.traffic.filter((c) => c.id[0] === 't').length;
  };
  const night = count(1.5),
    five = count(16.5);
  assert.ok(night <= 14, `${night} cars at half past two`);
  assert.ok(five >= 24, `${five} at five`);
});
test('no car leaves the road in front of you', () => {
  const { g, s } = start(6, 22);
  Object.assign(s.player, { x: 230, z: 141.5 });
  let ids = new Map(s.traffic.map((c) => [c.id, c]));
  for (let n = 0; n < 30 * 60; n++) {
    g.step(STEP, {});
    const now = new Map(s.traffic.map((c) => [c.id, { x: c.x, z: c.z }]));
    for (const [id, c] of ids)
      if (!now.has(id) && id[0] === 't')
        assert.ok(near(c, s.player) > 100, `${id} vanished ${near(c, s.player).toFixed(0)} m away`);
    for (const [id, c] of now) if (!ids.has(id) && id[0] === 't') assert.ok(near(c, s.player) > 60, `${id} appeared`);
    ids = now;
  }
});
test('the crew work on the site by day, inside the hoarding, and are gone at night', () => {
  const { g, s } = start(4, 10.2),
    crew = s.walkers.filter((w) => w.work === 'site'),
    did = new Set();
  assert.equal(crew.length, 3);
  for (const w of crew)
    Object.assign(w, { x: 429.8, z: 222.4, inside: false, goal: null, path: null, drive: null, at: undefined });
  for (let n = 0; n < 30 * 40; n++) {
    g.step(STEP, {});
    for (const w of crew)
      if (w.stay > 0 && w.task) {
        did.add(w.task);
        assert.ok(w.x > 408 && w.x < 440 && w.z > 188 && w.z < 220.5, `${w.id} at work at ${w.x.toFixed(0)}, ${w.z.toFixed(0)}`);
      }
  }
  for (const t of ['load', 'dig', 'plans']) assert.ok(did.has(t), `nobody did: ${t}`);
  s.t = 23.5 * 20;
  for (let n = 0; n < 30 * 60; n++) g.step(STEP, {});
  assert.ok(crew.every((w) => !atSite(w) && !w.task));
});
test('what somebody saw on the way in is told at work: weaker each time, once each, and to one of the 27 who works there', () => {
  const { g, s } = start(7, 10),
    one = CAST.find((c) => c.work === 'works'),
    [a, b] = s.walkers.filter((w) => !w.house).slice(0, 2);
  for (const w of s.walkers) if (w.work === 'works') w.work = 'press';
  for (const w of [a, b]) Object.assign(w, { work: 'works', goal: 'works', path: null, inside: true, drive: null, stay: 60 });
  s.facts.f900 = { id: 'f900', kind: 'theft', t: s.t, x: 0, z: 0, coat: 'grey', hat: null, paint: null };
  a.saw = { fact: 'f900', t: s.t, conf: .7 };
  const npc = one && s.npcs[one.id];
  if (npc) npc.goal = 'elsewhere';
  return import('../src/core/atwork.js').then(({ atWork }) => {
    for (let n = 0; n < 30 * 60 && !b.saw; n++) {
      s.t += STEP;
      atWork(g, STEP);
    }
    assert.ok(b.saw && !a.saw, 'not told');
    assert.ok(Math.abs(b.saw.conf - .56) < 1e-9);
    assert.equal(b.saw.hops, 1);
    assert.ok(a.knew.includes('f900'), 'would be told it back');
    if (npc) {
      Object.assign(npc, { goal: 'works', path: null, riding: false, down: 0 });
      delete s.minds[one.id].beliefs.f900;
      for (let n = 0; n < 30 * 60 && b.saw; n++) {
        s.t += STEP;
        atWork(g, STEP);
      }
      const f = s.minds[one.id].beliefs.f900;
      assert.ok(f && f.conf < .5 && f.hops === 2 && f.src === 'passer', 'one of the 27 did not hear it');
    }
  });
});
test('nobody is fetched to a shop from the building site, or away from where their car stands', () => {
  const { g, s } = start(4, 10.2),
    d = DOORS.cafe,
    crew = s.walkers.filter((w) => w.work === 'site');
  for (const w of crew)
    Object.assign(w, { x: 429.8, z: 222.4, inside: false, goal: null, path: null, drive: null, at: undefined });
  Object.assign(s.player, { x: d.x, z: d.z + 3 });
  const was = new Map();
  for (let n = 0; n < 30 * 25; n++) {
    g.step(STEP, {});
    for (const w of s.walkers) {
      const q = was.get(w.id);
      if (q && (CREW[w.id] ? n > 300 : driverOf(w.id)))
        assert.ok(near(q, w) < 95, `${w.id} was fetched ${near(q, w).toFixed(0)} m`);
      was.set(w.id, { x: w.x, z: w.z });
    }
  }
  assert.ok(
    crew.some((w) => w.task),
    'nobody at work',
  );
  assert.ok(
    s.walkers.some((w) => w.shop?.room === 'cafe'),
    'the cafe is empty',
  );
});
test('in the rain about half have an umbrella and carry on; most of the others make for a doorway', () => {
  const { g, s } = start(6, 14.6);
  g.weather = () => ({ kind: 'rain', rain: .8, fog: 0, view: .8 });
  const has = s.walkers.filter((w, k) => !w.local && brolly(k, 1));
  assert.ok(has.length > 14 && has.length < 34, `${has.length} umbrellas`);
  const out = s.walkers
    .map((w, k) => [w, brolly(k, 1)])
    .filter(([w]) => !w.local && !w.inside && !w.drive && !w.house && w.run == null);
  for (let n = 0; n < 30 * 45; n++) g.step(STEP, {});
  const wet = out.filter(([w, b]) => !b && !w.inside && !w.path).length,
    dry = out.filter(([, b]) => !b).length;
  assert.ok(wet <= dry * .4, `${wet} of ${dry} stand about in it without one`);
});

test('nobody parks on top of another vehicle: not where a story begins, and at no hour of the day', () => {
  const g = new Game(11),
    s = g.state;
  s.player.hidden = true;
  let worst = '';
  const over = () => {
    const L = s.cars.filter((c) => !(c.lv > 1.5));
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i],
          b = L[j],
          d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d > 6) continue;
        const c = Math.abs(Math.cos(a.a - b.a));
        if (c < .9) continue;
        const x = b.x - a.x,
          z = b.z - a.z,
          along = Math.abs(x * Math.sin(a.a) + z * Math.cos(a.a)),
          across = Math.abs(x * Math.cos(a.a) - z * Math.sin(a.a)),
          A = half(a),
          B = half(b);
        if (along < A.d + B.d - .05 && across < A.w + B.w - .05)
          worst ||= `${a.id} (${kindOf(a)}) and ${b.id} (${kindOf(b)}) at ${a.x.toFixed(1)}, ${a.z.toFixed(1)}, hour ${g.hour().toFixed(1)}`;
      }
  };
  over();
  assert.equal(worst, '', 'at the start');
  for (let k = 0; k < 4800; k++) {
    g.update(.1, {});
    g.drain();
    if (k % 50 === 0) over();
  }
  assert.equal(worst, '');
});
