// The town's traffic, run for ten minutes at a time with nobody at the wheel: it must keep flowing, obey the lights and stop
// signs, take turns at junctions, make way for sirens, get past a car left in the road, and never touch the story's dice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { Rng } from '../src/core/rng.js';
import { PITCH } from '../src/core/city.js';
import { HANDLING, kindOf } from '../src/core/fleet.js';
import { DIR, KERB_LANE, STOP_LINE, rule, light, centre } from '../src/core/roads.js';

const len = (c) => (HANDLING[kindOf(c)] ?? HANDLING.saloon).length;

/** Ten minutes of traffic on seed `seed`, watched car by car. */
function watch(seed, minutes = 10) {
  const g = new Game(seed),
    s = g.state,
    T = s.traffic;
  s.player.hidden = true;
  const r = {
      far: {},
      still: {},
      longest: {},
      reds: [],
      rolled: [],
      touching: 0,
      longestTouch: 0,
      n: 0,
      standing: 0,
      parked: {},
    },
    touch = {},
    seen = {};
  let prev = {};
  /* Cars come and go: people drive to work and park, and fewer are out at some hours. Each is watched while it is on the road. */
  const meet = (c) => {
    r.far[c.id] ??= 0;
    r.still[c.id] = 0;
    r.longest[c.id] ??= 0;
    seen[c.id] ??= 0;
    prev[c.id] = { ...c, low: c.v };
  };
  for (const c of T) meet(c);
  for (let k = 0; k < minutes * 600; k++) {
    g.update(.1, {});
    g.drain();
    prev = Object.fromEntries(T.filter((c) => prev[c.id]).map((c) => [c.id, prev[c.id]]));
    for (const c of T) {
      if (!prev[c.id]) meet(c);
      /* Left at a pump or in a bay of the car park while its driver is out of it: parked, not in the traffic. Timed on its own, so that one which never leaves still shows. */
      if (c.fill?.phase === 'fill' && c.park?.out) {
        r.parked[c.id] = (r.parked[c.id] ?? 0) + .1;
        r.longestParked = Math.max(r.longestParked ?? 0, r.parked[c.id]);
        r.still[c.id] = 0;
        prev[c.id] = { ...c, low: c.v };
        continue;
      }
      r.parked[c.id] = 0;
      seen[c.id] += .1;
      const p = prev[c.id];
      r.n++;
      r.far[c.id] += Math.abs(c.v) * .1;
      if (Math.abs(c.v) < .3) {
        r.standing++;
        r.still[c.id] += .1;
        r.longest[c.id] = Math.max(r.longest[c.id], r.still[c.id]);
      } else r.still[c.id] = 0;
      const low = p.i === c.i && p.j === c.j && p.d === c.d ? Math.min(p.low, c.v) : c.v;
      if (p.i === c.i && p.j === c.j && p.d === c.d) {
        const ni = c.i + DIR[c.d][0],
          nj = c.j + DIR[c.d][1],
          line = PITCH - STOP_LINE - len(c) / 2,
          was = p.u,
          now = c.u,
          what = rule(ni, nj, c.d);
        if (was < line && now >= line && !(c.call > 0) && !(p.force > 0) && !(c.force > 0)) {
          if (what === 'light' && light(ni, nj, c.d, s.t) === 'red') r.reds.push(`${c.id} at ${ni},${nj}, t ${s.t.toFixed(1)}`);
          if (what === 'stop' && low > .6) r.rolled.push(`${c.id} at ${ni},${nj} at ${low.toFixed(1)} m/s, t ${s.t.toFixed(1)}`);
        }
      }
      prev[c.id] = { ...c, low: c.u > PITCH - STOP_LINE - len(c) / 2 - 12 ? low : c.v };
    }
    for (let a = 0; a < T.length; a++)
      for (let b = a + 1; b < T.length; b++) {
        const key = `${T[a].id},${T[b].id}`,
          d = Math.hypot(T[a].x - T[b].x, T[a].z - T[b].z),
          into = d < Math.min(len(T[a]), len(T[b])) * .35;
        touch[key] = into ? (touch[key] ?? 0) + .1 : 0;
        if (into) r.touching++;
        r.longestTouch = Math.max(r.longestTouch, touch[key]);
      }
  }
  for (const id in r.far)
    if (seen[id] < 60) delete r.far[id];
    else
      r.far[id] *=
        (minutes * 60) /
        seen[id]; /* metres in ten minutes at the pace it kept while it was out; less than a minute says nothing */
  r.watched = Object.keys(r.far).length;
  return r;
}
const runs = new Map(),
  run = (seed) => runs.get(seed) ?? runs.set(seed, watch(seed)).get(seed);

test('traffic keeps flowing: every car gets about town and none stands still for a minute', () => {
  for (const seed of [11, 7, 3]) {
    const r = run(seed),
      slow = Object.entries(r.far).filter(([, m]) => m < 1200),
      stuck = Object.entries(r.longest).filter(([, t]) => t > 60);
    assert.ok(r.watched >= 20, `seed ${seed}: only ${r.watched} cars watched`);
    assert.deepEqual(slow, [], `seed ${seed}: cars that hardly moved in ten minutes`);
    assert.deepEqual(stuck, [], `seed ${seed}: cars stood still more than a minute at a time`);
    assert.ok(
      (r.longestParked ?? 0) < 200,
      `seed ${seed}: a car stood ${r.longestParked?.toFixed(0)} s at the pumps or in the car park with its driver out`,
    );
    // Lights, stop signs, people on crossings and pulling in to the kerb all mean standing: about a fifth of the time. More than
    // a third would be a jam.
    assert.ok(r.standing / r.n < .35, `seed ${seed}: ${Math.round((r.standing / r.n) * 100)}% of the time standing`);
  }
});

test('nobody drives over a stop line on red, or through a stop sign without stopping', () => {
  for (const seed of [11, 7, 3]) {
    const r = run(seed);
    assert.deepEqual(r.reds, [], `seed ${seed}: through a red light`);
    assert.deepEqual(r.rolled, [], `seed ${seed}: rolled through a stop sign`);
  }
});

test('cars take turns at junctions instead of driving into each other', () => {
  for (const seed of [11, 7, 3]) {
    const r = run(seed);
    assert.ok(r.longestTouch <= 1, `seed ${seed}: two cars stayed inside each other for ${r.longestTouch.toFixed(1)} s`);
    assert.ok(r.touching < 30, `seed ${seed}: ${r.touching} frames of cars touching`);
  }
});

test('a car or bicycle does not drift sideways into one standing beside it', () => {
  const g = new Game(11),
    s = g.state;
  s.player.hidden = true;
  const a = s.traffic.find((c) => c.kind === 'bicycle') ?? s.traffic[0],
    b = s.traffic.find((c) => c !== a && kindOf(c) === 'scout') ?? s.traffic[1];
  s.traffic = [a, b];
  s.walkers.length = 0;
  const put = (c, lat) =>
    Object.assign(c, {
      i: 7,
      j: 4,
      d: 2,
      u: 20,
      v: 0,
      lat,
      next: 2,
      park: null,
      call: 0,
      x: 7 * PITCH + 6 - 20,
      z: 4 * PITCH + 6 - lat,
    });
  put(a, .1);
  put(b, 1.5);
  let least = 9;
  for (let k = 0; k < 20; k++) {
    a.v = b.v = 0;
    a.u = b.u = 20;
    g.update(.1, {});
    if (Math.abs(a.x - b.x) < 2) least = Math.min(least, Math.abs(a.z - b.z));
  }
  assert.ok(least > (HANDLING[kindOf(a)].width + HANDLING[kindOf(b)].width) / 2 - .1, `${least.toFixed(2)} m apart`);
});

test("traffic runs the same every time and never rolls the story's dice", () => {
  const a = new Game(19),
    b = new Game(19);
  for (const g of [a, b]) g.state.player.hidden = true;
  for (let k = 0; k < 1200; k++) {
    a.update(.1, {});
    b.update(.1, {});
    a.drain();
    b.drain();
  }
  assert.deepEqual(a.state.traffic, b.state.traffic);
  const g = new Game(19);
  g.state.player.hidden = true;
  let inside = false,
    rolled = 0;
  const own = g.moveTraffic.bind(g);
  g.moveTraffic = (dt) => {
    inside = true;
    try {
      return own(dt);
    } finally {
      inside = false;
    }
  };
  const names = Object.getOwnPropertyNames(Rng.prototype).filter(
      (n) => n !== 'constructor' && typeof Rng.prototype[n] === 'function',
    ),
    saved = names.map((n) => Rng.prototype[n]);
  names.forEach((n, k) => {
    Rng.prototype[n] = function (...x) {
      if (inside) rolled++;
      return saved[k].apply(this, x);
    };
  });
  try {
    for (let k = 0; k < 1200; k++) {
      g.update(.1, {});
      g.drain();
    }
  } finally {
    names.forEach((n, k) => {
      Rng.prototype[n] = saved[k];
    });
  }
  assert.equal(rolled, 0, "traffic used the story's random numbers");
});

test('cars pull over for an ambulance on a call, and the ambulance gets through', () => {
  const g = new Game(11),
    s = g.state;
  s.player.hidden = true;
  for (let k = 0; k < 300; k++) {
    g.update(.1, {});
    g.drain();
  }
  const amb = s.traffic.find((c) => kindOf(c) === 'ambulance');
  assert.ok(amb, 'there is an ambulance');
  // Put another car twenty metres ahead of it on the same road, then switch on the siren.
  const o = s.traffic.find((c) => c !== amb && kindOf(c) !== 'cruiser');
  Object.assign(amb, { u: 2, v: 6, next: amb.d, call: 60 });
  Object.assign(o, { i: amb.i, j: amb.j, d: amb.d, next: amb.d, u: 22, v: 6, park: null, round: 0 });
  let pulled = false,
    passed = false,
    gone = 0;
  const [dx, dz] = DIR[amb.d];
  for (let k = 0; k < 300 && !passed; k++) {
    g.update(.1, {});
    g.drain();
    gone += amb.v * .1;
    if (o.lat > KERB_LANE - .6) pulled = true;
    if (k > 2 && (amb.x - o.x) * dx + (amb.z - o.z) * dz > 3) passed = true;
  } /* positions are worked out on the next step */
  assert.ok(pulled, 'the car ahead did not pull over');
  assert.ok(passed, `the ambulance is still behind it (went ${gone.toFixed(0)} m)`);
});

test('a car left standing in the road is driven round, not queued behind for ever', () => {
  const g = new Game(11),
    s = g.state;
  s.player.hidden = true;
  for (let k = 0; k < 50; k++) {
    g.update(.1, {});
    g.drain();
  }
  // Put a car of traffic at the start of a long road and leave the van in its lane seventeen metres on.
  const t = s.traffic[0],
    c = s.cars.find((q) => q.id === 'van'),
    [dx, dz] = DIR[t.d],
    n0 = centre(t.i, t.j);
  Object.assign(t, { u: 2, v: 0, next: t.d });
  Object.assign(c, { x: n0.x + dx * 19 - dz * 1.5, z: n0.z + dz * 19 + dx * 1.5, a: Math.atan2(dx, dz), v: 0, u: 0 });
  const along = () => (t.x - c.x) * dx + (t.z - c.z) * dz,
    road = [t.i, t.j, t.d].join();
  let passed = false;
  for (let k = 0; k < 900 && !passed; k++) {
    g.update(.1, {});
    g.drain();
    if ([t.i, t.j, t.d].join() !== road || along() > 4) passed = true;
  }
  assert.ok(passed, `still behind the van after ninety seconds (${along().toFixed(1)} m)`);
});

test('the lights along Main Street change in turn and show every colour', () => {
  const seen = new Set();
  for (let t = 0; t < 30; t += .5) seen.add(light(3, 3, 0, t));
  assert.deepEqual([...seen].sort(), ['amber', 'green', 'red']);
  for (let t = 0; t < 30; t += .5)
    assert.ok(!(light(3, 3, 0, t) === 'green' && light(3, 3, 1, t) === 'green'), 'both ways green at once');
  assert.ok(centre(3, 3).x > 0);
});

test('a breakdown now and then: it waits at the kerb with smoke and hazards, traffic gets round it, and helping is a good deed seen', async () => {
  const g = new Game(13),
    s = g.state;
  let broke = null;
  for (let k = 0; k < 30 * 60 * 12 && !broke; k++) {
    g.update(1 / 30, {});
    broke = s.traffic.find((c) => c.broke && c.park?.left > 0);
  }
  assert.ok(broke, 'no breakdown in twelve minutes of traffic');
  const others = s.traffic.filter((c) => c !== broke),
    moved = others.map((c) => c.n);
  Object.assign(s.player, { x: broke.x + 2.2, z: broke.z, car: null, hidden: false });
  const help = g.actions().find((a) => a.id === `help:${broke.id}`);
  assert.ok(
    help,
    g
      .actions()
      .map((a) => a.id)
      .join(),
  );
  const facts = Object.keys(s.facts).length;
  g.act(help.id);
  assert.equal(broke.broke, false);
  assert.ok(
    Object.values(s.facts)
      .slice(facts)
      .some((f) => f.kind === 'kindness'),
  );
  assert.ok(g.events.some((e) => e.type === 'helped'));
  for (let k = 0; k < 30 * 90; k++) g.update(1 / 30, {});
  assert.ok(broke.park == null, 'still parked after being helped');
  assert.ok(others.filter((c, i) => c.n > moved[i]).length >= others.length - 2, 'traffic stuck behind it');
});
