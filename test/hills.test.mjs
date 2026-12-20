// The hills north of the town (core/land.js): you can walk and drive up Ridge Road, over the bridge and back down; the
// ground is the same height for the rules as it is drawn; the road is never steeper than 12%; nothing solid stands on it;
// the wall along the top of town lets you through only where the roads go; and a car on a hill feels the slope.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { collide, groundAt, WIDTH } from '../src/core/city.js';
import { RIDGE, ROAD_W, BRIDGE, FOREST, LOOKOUT, RURAL, WILD, onRoad } from '../src/core/land.js';
import { SOLIDS, nearby, overlap } from '../src/core/solids.js';

test('Ridge Road runs from the top of Middle Street into the hills and back down to the top of Seaview Avenue', () => {
  assert.ok(
    Math.hypot(RIDGE[0].x - 138, RIDGE[0].z - 6) < 1 && Math.hypot(RIDGE.at(-1).x - 446, RIDGE.at(-1).z - 6) < 1,
    'it starts and ends on town streets',
  );
  const top = Math.max(...RIDGE.map((p) => p.y));
  assert.ok(top > 25, `it climbs ${top.toFixed(1)} m`);
  assert.ok(RIDGE.at(-1).s > 600, `it is ${RIDGE.at(-1).s.toFixed(0)} m long`);
  for (let k = 1; k < RIDGE.length; k++) {
    const a = RIDGE[k - 1],
      b = RIDGE[k],
      g = Math.abs(b.y - a.y) / (b.s - a.s);
    assert.ok(g <= .121, `grade ${(g * 100).toFixed(1)}% at ${a.s.toFixed(0)} m`);
  }
});

test('the ground under the road is the road: level across it and as high as it is drawn, the bridge deck included', () => {
  for (const p of RIDGE) {
    if (p.z > -3) continue;
    const want = p.y + .02;
    assert.ok(
      Math.abs(groundAt(p.x, p.z) - want) < .05,
      `${groundAt(p.x, p.z).toFixed(2)} in the middle of the road where it is ${want.toFixed(2)}, at ${p.s.toFixed(0)} m`,
    );
    for (const o of [-(ROAD_W / 2 - .4), ROAD_W / 2 - .4]) {
      const x = p.x - p.dz * o,
        z = p.z + p.dx * o,
        y = groundAt(x, z);
      assert.ok(
        Math.abs(y - want) < .5,
        `${y.toFixed(2)} at the edge where the middle is ${want.toFixed(2)}, at ${p.s.toFixed(0)} m: a road on a bend leans no more than that`,
      );
    }
  }
  for (let t = 20; t < RIDGE.at(-1).s - 20; t += .5) {
    // driven along, the road climbs evenly: no steps
    const k = RIDGE.findIndex((q) => q.s >= t),
      a = RIDGE[k - 1],
      b = RIDGE[k],
      f = (t - a.s) / (b.s - a.s),
      x = a.x + (b.x - a.x) * f,
      z = a.z + (b.z - a.z) * f,
      x2 = x + a.dx * .5,
      z2 = z + a.dz * .5;
    if (z > -3 || z2 > -3) continue;
    const g = Math.abs(groundAt(x2, z2) - groundAt(x, z)) / .5;
    assert.ok(g < .14, `a ${(g * 100).toFixed(0)}% step in the road at ${t} m`);
  }
  const mid = RIDGE.find((p) => p.s > (BRIDGE.from + BRIDGE.to) / 2),
    below = groundAt(mid.x - mid.dz * 7, mid.z + mid.dx * 7);
  assert.ok(mid.y - below > 3, `beside the bridge the ravine is ${(mid.y - below).toFixed(1)} m down`);
});

test('nothing solid stands on the road, and the woods, farms and lookout are solid where they should be', () => {
  for (const p of RIDGE)
    for (const o of nearby(p.x, p.z, ROAD_W / 2)) {
      if (o.top < groundAt(p.x, p.z) + .3) continue;
      const hit = overlap(p, ROAD_W / 2 - .5, o);
      assert.ok(!hit, `a ${o.kind} on Ridge Road at ${p.s.toFixed(0)} m`);
    }
  assert.ok(FOREST.length > 500, `${FOREST.length} trees in the woods`);
  const trees = SOLIDS.filter((o) => o.kind === 'tree' && o.z < -5).length;
  assert.ok(trees >= FOREST.length, `${trees} of the woods' trees are solid`);
  for (const r of RURAL) {
    const p = { x: (r[0] + r[2]) / 2, z: (r[1] + r[3]) / 2 };
    collide(p, .35, groundAt(p.x, p.z) + .25);
    assert.ok(
      p.x < r[0] - .2 || p.x > r[2] + .2 || p.z < r[1] - .2 || p.z > r[3] + .2,
      `you cannot stand inside the ${r[5]}`,
    );
  }
  assert.ok(
    Math.abs(groundAt(LOOKOUT.x, LOOKOUT.z) - LOOKOUT.y) < .05 &&
      Math.abs(groundAt(LOOKOUT.x + 6, LOOKOUT.z) - LOOKOUT.y) < .05,
    'the lookout is level',
  );
});

test('the wall along the top of town lets you through only where the roads go up', () => {
  const through = (x) => {
    const p = { x, z: 1 };
    for (let k = 0; k < 40; k++) {
      p.z -= .2;
      collide(p, .35, groundAt(p.x, p.z) + .25);
    }
    return p.z < -4;
  };
  assert.ok(through(138), 'up Middle Street');
  assert.ok(through(446), 'up Seaview Avenue');
  for (const x of [20, 100, 200, 300, 400, 520]) assert.ok(!through(x), `over the wall at x ${x}`);
  const far = { x: WILD.x1 + 30, z: -100 };
  collide(far, .35, 0);
  assert.ok(far.x <= WILD.x1, 'the hills end at their fence');
});

test('you walk up Ridge Road from town to the lookout, your feet on the ground all the way', () => {
  const g = new Game(5),
    s = g.state,
    p = s.player;
  s.t = 12 * g.HOUR;
  s.traffic.length = 0;
  Object.assign(p, { x: 138, z: 8, car: null, room: null });
  const to = RIDGE.findIndex((q) => q.s >= LOOKOUT.s);
  let k = 0,
    steps = 0;
  while (k < to && steps < 30 * 600) {
    const q = RIDGE[Math.min(k + 3, to)],
      dx = q.x - p.x,
      dz = q.z - p.z;
    if (Math.hypot(dx, dz) < 2.5) {
      k += 2;
      continue;
    }
    const d = Math.hypot(dx, dz);
    g.update(1 / 30, { x: dx / d, z: dz / d });
    g.drain();
    steps++;
    if (steps % 30 === 0)
      assert.ok(
        (p.h ?? 0) < .6,
        `${(p.h ?? 0).toFixed(2)} m off the ground at ${RIDGE[k].s.toFixed(0)} m: walking up a road is not falling`,
      );
  }
  assert.ok(
    k >= to,
    `got ${RIDGE[k].s.toFixed(0)} m up the road in ${(steps / 30).toFixed(0)} s (the lookout is at ${LOOKOUT.s.toFixed(0)} m)`,
  );
  assert.ok(groundAt(p.x, p.z) > 20, `${groundAt(p.x, p.z).toFixed(1)} m above the harbour`);
});

test('a car feels the hill: it climbs slower than it runs down, and one left on a steep slope rolls', () => {
  const run = (from, dir) => {
    const g = new Game(5),
      s = g.state;
    s.t = 12 * g.HOUR;
    s.traffic.length = 0;
    const c = g.car('van');
    s.cars.forEach((o, i) => {
      if (o !== c) Object.assign(o, { x: -300 - i * 9, z: -300 });
    });
    const k = RIDGE.findIndex((q) => q.s >= from),
      q = RIDGE[k];
    Object.assign(c, { x: q.x, z: q.z, a: Math.atan2(q.dx * dir, q.dz * dir), v: 6, u: 0, w: 0, steer: 0 });
    s.player.car = 'van';
    s.player.board = null;
    let y0 = groundAt(c.x, c.z);
    for (let n = 0; n < 60; n++) {
      g.update(1 / 30, { z: 0, x: 0 });
      g.drain();
    }
    return { v: c.v, climb: groundAt(c.x, c.z) - y0, c, g };
  };
  const steep = RIDGE.reduce(
    (b, q, k) =>
      k && (q.y - RIDGE[k - 1].y) / (q.s - RIDGE[k - 1].s) > b.g
        ? { g: (q.y - RIDGE[k - 1].y) / (q.s - RIDGE[k - 1].s), s: q.s }
        : b,
    { g: 0, s: 0 },
  );
  assert.ok(steep.g > .08, `the steepest climb is ${(steep.g * 100).toFixed(1)}%`);
  const up = run(steep.s - 20, 1),
    down = run(steep.s + 20, -1);
  assert.ok(up.climb > 0 && down.climb < 0, 'one went up and one went down');
  assert.ok(down.v > up.v + 1, `coasting: ${up.v.toFixed(1)} m/s uphill, ${down.v.toFixed(1)} m/s downhill`);
  const g = new Game(5),
    st = g.state;
  st.t = 12 * g.HOUR;
  st.traffic.length = 0;
  const c = g.car('van'),
    q = RIDGE.find((o) => o.s >= steep.s - 1);
  st.cars.forEach((o, i) => {
    if (o !== c) Object.assign(o, { x: -300 - i * 9, z: -300 });
  });
  Object.assign(st.player, { car: null, x: 300, z: 100 });
  Object.assign(c, { x: q.x, z: q.z, a: Math.atan2(q.dx, q.dz), v: .5, u: 0, w: 0, steer: 0, hand: false });
  for (let n = 0; n < 3; n++) {
    g.update(1 / 30, {});
    g.drain();
  }
  Object.assign(c, { v: 0, x: q.x, z: q.z }); /* a step to learn the slope, then left standing */
  for (let n = 0; n < 90; n++) {
    g.update(1 / 30, {});
    g.drain();
  }
  const r = { c };
  const held = new Game(5);
  held.state.traffic.length = 0;
  const h = held.car('van');
  held.state.cars.forEach((o, i) => {
    if (o !== h) Object.assign(o, { x: -300 - i * 9, z: -300 });
  });
  Object.assign(held.state.player, { car: null, x: 300, z: 100 });
  Object.assign(h, { x: q.x, z: q.z, a: c.a, v: 0, u: 0, w: 0, slope: c.slope, hand: true });
  for (let n = 0; n < 90; n++) {
    held.update(1 / 30, {});
    held.drain();
  }
  assert.ok(
    Math.abs(h.v) < .01 && Math.hypot(h.x - q.x, h.z - q.z) < .05,
    'with the handbrake on (as when you stop and get out) it stays put',
  );
  assert.ok(
    Math.abs(r.c.v) > .3,
    `left on a ${(steep.g * 100).toFixed(0)}% hill with the brake off, it rolls (${r.c.v.toFixed(2)} m/s)`,
  );
});

test('the map grew: the hills add more ground you can walk than the whole town had', () => {
  const town = WIDTH * 296,
    hills = (WILD.x1 - WILD.x0) * -WILD.z0;
  assert.ok(hills > town, `${hills} m² of hills, ${town} m² of town`);
  assert.ok(onRoad(LOOKOUT.x, LOOKOUT.z), 'the lookout is beside the road');
});
