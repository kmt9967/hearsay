// Cars that tip, roll over and leave the ground; doors that spring; light things in the street; what Bram does to a car.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { DOORS, groundAt, inWall, NODES } from '../src/core/city.js';
import { dent, handling, HANDLING } from '../src/core/fleet.js';
import { LOOSE, THINGS, thing } from '../src/core/loose.js';
import { box, over, stance, trip } from '../src/core/roll.js';
import { landAt, RIDGE } from '../src/core/land.js';
import { BOX } from '../src/render/bus.js';

const alone = (kind = 'sedan', at = { x: 160, z: 97.2, a: Math.PI / 2 }) => {
  const g = new Game(5),
    s = g.state;
  s.traffic = [];
  s.respawn = [];
  const c = g.car('van');
  Object.assign(c, { kind, v: 0, u: 0, w: 0, ...at });
  s.cars = [c];
  Object.assign(s.player, { car: 'van', x: c.x, z: c.z, hp: 100 });
  return { g, s, c, p: s.player };
};
const run = (o, n, input = {}, each) => {
  for (let k = 0; k < n; k++) {
    o.s.traffic = [];
    o.g.update(1 / 30, typeof input === 'function' ? input(k) : input);
    each?.(k);
  }
};
const CARS = Object.keys(HANDLING).filter((k) => HANDLING[k].mass > 500);

test('steering alone never turns an ordinary car over on a flat road, dry or braking', () => {
  for (const kind of CARS.filter((k) => k !== 'ambulance' && k !== 'boxtruck'))
    for (const gas of [-1, 0, 1]) {
      const o = alone(kind, { x: 28, z: 94, a: 0 });
      o.c.v = HANDLING[kind].top * .95;
      run(o, 120, { x: 1, z: gas }, () => {
        o.c.x = 28;
        o.c.z = 94;
      });
      assert.ok(!o.c.roll && !o.c.over, `${kind} tipped`);
    }
});
test('sideways into a kerb: slowly it stays up, fast it goes over, faster it goes further', () => {
  for (const kind of CARS) {
    const turned = (u) => {
      const o = alone(kind);
      o.c.u = -u;
      let m = 0;
      run(o, 240, {}, () => {
        m = Math.max(m, Math.abs(o.c.roll ?? 0));
        assert.ok(Number.isFinite(o.c.x + o.c.z + (o.c.rv ?? 0)));
      });
      return { m, o };
    };
    const slow = turned(3.5),
      mid = turned(10),
      fast = turned(16);
    assert.ok(!slow.o.c.over && slow.m < 1, `${kind} went over from a nudge`);
    assert.ok(mid.o.c.over && mid.o.c.dents.some((d) => d > 0), `${kind} stayed up`);
    assert.ok(fast.m > mid.m, kind);
    assert.ok(fast.o.p.hp < 100 && fast.o.p.hp >= 12, 'it hurts, and does not knock you out');
    assert.equal(fast.o.c.v, 0);
    const r = Math.abs(fast.o.c.roll ?? 0) / (Math.PI / 2);
    assert.ok(Math.abs(r - Math.round(r)) < .01, `${kind} came to rest on an edge: ${r}`);
  }
});
test('a tall car goes over more easily than a low one, and turning in the air adds up', () => {
  assert.ok(over({ kind: 'boxtruck' }) < over({ kind: 'pickup' }) && over({ kind: 'pickup' }) < over({ kind: 'sedan' }));
  const a = { kind: 'sedan' };
  trip(a, 6);
  const b = { kind: 'sedan' };
  trip(b, -6);
  assert.ok(a.rv > 0 && Math.abs(a.rv + b.rv) < 1e-9, 'the same either way');
  for (const r of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const q = stance({ kind: 'sedan' }, r);
    assert.ok(q.up > .4 && q.up < 1.1, 'it lies on the road, not in it or over it');
  }
});
test('each kind is as tall in the rules as its model is, so it lies on its roof and not in the road', () => {
  const facts = { ...JSON.parse(readFileSync('public/assets/cars/cars.json', 'utf8')), bus: { size: BOX } };
  /* the bus is built by the game itself */ for (const kind of CARS)
    assert.ok(Math.abs(box({ kind }).top - facts[kind].size[1]) < .02, kind);
});
test('an overturned car will not drive, you can get out, and you can heave it back onto its wheels', () => {
  const o = alone();
  o.c.u = -10;
  run(o, 200);
  assert.ok(o.c.over);
  const at = { x: o.c.x, z: o.c.z };
  run(o, 90, { z: -1 });
  assert.ok(Math.hypot(o.c.x - at.x, o.c.z - at.z) < .05, 'it drove on its side');
  assert.ok(o.g.act('exit'));
  run(o, 100);
  /* crawls out and gets up: 2.6 s */ assert.equal(o.p.car, null);
  const list = o.g.actions();
  assert.ok(!list.some((a) => a.id === 'car:van'), 'not while it lies there');
  assert.ok(list.some((a) => a.id === 'right:van' && a.hold));
  assert.ok(o.g.act('right:van'));
  assert.ok(!o.c.over && !o.c.roll);
  assert.ok(o.g.actions().some((a) => a.id === 'car:van'));
  const again = new Game(5, JSON.parse(o.g.save()));
  assert.ok(!again.car('van').over);
});
test('an overturned car is still overturned in a saved game', () => {
  const o = alone();
  o.c.u = -10;
  run(o, 200);
  const again = new Game(5, JSON.parse(o.g.save()));
  assert.ok(again.car('van').over && Math.abs(again.car('van').roll) > 1);
});

test('over a crest in the hills at speed a car leaves the ground and comes down; on the road at a sane speed it does not', () => {
  const start = RIDGE[Math.floor(RIDGE.length / 2)];
  assert.ok(landAt(start.x, start.z) > 5);
  let flew = 0,
    most = 0;
  for (let a = 0; a < 6.28; a += .4)
    for (const z of [-150, -110, -80]) {
      const o = alone('sedan', { x: 300, z, a });
      o.c.v = 20;
      run(o, 60, {}, () => {
        if ((o.c.h ?? 0) > .05) {
          flew++;
          most = Math.max(most, o.c.h);
        }
        assert.ok((o.c.h ?? 0) >= 0 && (o.c.h ?? 0) < 4, `flung ${o.c.h} m up`);
      });
      run(o, 120);
      assert.ok(!(o.c.h > .4), 'still up there');
    }
  assert.ok(flew > 20, `${flew} steps in the air`);
  assert.ok(most > .1);
  const n = Math.floor(RIDGE.length / 2),
    q = RIDGE[n],
    r = RIDGE[n + 1],
    o = alone('sedan', { x: q.x, z: q.z, a: Math.atan2(r.x - q.x, r.z - q.z) });
  o.c.v = 9;
  run(o, 20, {}, () => assert.ok(!((o.c.h ?? 0) > .05), 'hopped on Ridge Road'));
  assert.ok(groundAt(o.c.x, o.c.z) > 2);
});

test('a side stove in springs the door there, and Bram shuts it again', () => {
  const o = alone();
  dent(o.c, -Math.cos(o.c.a), Math.sin(o.c.a), 45);
  assert.deepEqual(o.c.doors, [1, 0]);
  Object.assign(o.c, { x: DOORS.garage.x, z: DOORS.garage.z + 5, v: 0 });
  Object.assign(o.p, { car: null, x: DOORS.garage.x, z: DOORS.garage.z + 1.2 });
  o.s.money = 500;
  run(o, 1);
  assert.ok(o.g.act('mend:van'));
  assert.ok(!o.c.doors);
});
test('Bram tunes and paints what is yours and nothing else', () => {
  const o = alone('van', { x: DOORS.garage.x, z: DOORS.garage.z + 5, a: 0 });
  o.s.money = 500;
  Object.assign(o.p, { car: null, x: DOORS.garage.x, z: DOORS.garage.z + 1.2 });
  run(o, 1);
  const was = handling(o.c);
  for (const t of ['tune:engine', 'tune:tyres', 'paint:teal']) {
    assert.ok(o.g.act(t), t);
    run(o, 1);
  }
  const now = handling(o.c);
  assert.ok(now.power > was.power && now.top > was.top && now.tyres > was.tyres);
  assert.equal(o.c.paint, 'teal');
  assert.equal(o.s.money, 500 - 90 - 60 - 30);
  assert.ok(!o.g.actions().some((a) => a.id.startsWith('tune:')), 'once each');
  const far = { ...o.c, id: 'van', x: 28, z: 94 },
    q = alone('sedan', { x: DOORS.garage.x, z: DOORS.garage.z + 5, a: 0 });
  Object.assign(q.c, { id: 'x1', taken: true });
  q.s.cars.push(far);
  assert.equal(q.g.yours().id, 'van', 'not a car you took');
  q.c.bought = 1;
  assert.equal(q.g.yours().id, 'x1', 'but one you bought');
});

test('every loose thing stands somewhere clear, off the road, and not in a doorway', () => {
  assert.ok(THINGS.length > 100);
  for (const o of THINGS) {
    assert.ok(!inWall(o, LOOSE[o.kind].r), `${o.kind} in a wall at ${o.x},${o.z}`);
    if (o.kind !== 'cone') assert.ok(groundAt(o.x, o.z) > .1, `${o.kind} in the road at ${o.x},${o.z}`);
    assert.ok(!Object.values(DOORS).some((d) => Math.hypot(d.x - o.x, d.z - o.z) < 2.5), `${o.kind} in a doorway`);
  }
  for (const n of NODES)
    assert.ok(
      !THINGS.some((o) => Math.hypot(o.x - n.x, o.z - n.z) < LOOSE[o.kind].r + .3),
      `a thing on the footpath at ${n.x},${n.z}`,
    );
});
test('you push a box by walking into it, a car sends a bin flying, a crate hit hard breaks, and all is put back once you are gone', () => {
  const find = (kind) =>
    THINGS.findIndex((o) => o.kind === kind && !inWall({ x: o.x - 4, z: o.z }, 1.2) && !inWall({ x: o.x + 6, z: o.z }, 1.2));
  for (const [kind, v] of [
    ['box', 0],
    ['bin', 12],
    ['crate', 12],
  ]) {
    const n = find(kind),
      t = THINGS[n];
    assert.ok(n >= 0, kind);
    const o = alone('sedan', { x: v ? t.x - 3.2 : 20, z: v ? t.z : 94, a: Math.PI / 2 });
    if (v) o.c.v = v;
    else {
      o.p.car = null;
      Object.assign(o.p, { x: t.x - .4, z: t.z });
    }
    const facts = Object.keys(o.s.facts ?? {}).length;
    run(o, 45);
    const now = thing(o.s, n);
    if (kind === 'crate') assert.ok(now.broken, 'the crate held');
    else {
      assert.ok(Math.hypot(now.x - t.x, now.z - t.z) > .1, `${kind} did not move`);
      assert.ok(!inWall(now, .1));
    }
    assert.equal(Object.keys(o.s.facts ?? {}).length, facts, 'nobody makes a story of it');
    const kept = new Game(5, JSON.parse(o.g.save()));
    assert.deepEqual(thing(kept.state, n), now);
    o.p.car = null;
    Object.assign(o.p, { x: t.x > 300 ? 28 : 540, z: 94 });
    run(o, 30 * 95);
    assert.equal(o.s.loose[n], undefined, `${kind} is still lying there`);
  }
});
