// What the tyres tell the road (chassis.js, c.slid): how hard each axle is sliding, locked or spinning, for the marks they
// leave. Ordinary driving leaves nothing; a handbrake turn, a hard turn at speed, wet brakes and a muscle car pulling away
// hard leave rubber; and nothing is left sliding once the wheels leave the road.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';

function road(kind, v0, rain = false) {
  const g = new Game(11),
    s = g.state;
  s.t = 12 * g.HOUR;
  s.traffic.length = 0;
  const c = g.car('van');
  s.cars.forEach((o, i) => {
    if (o !== c) Object.assign(o, { x: -300 - i * 9, z: -300 });
  });
  Object.assign(c, { kind, x: 60, z: 96.2, a: Math.PI / 2, v: v0, u: 0, w: 0, steer: 0 });
  s.player.car = 'van';
  s.player.board = null;
  const real = g.weather.bind(g);
  g.weather = () => ({ ...real(), kind: rain ? 'rain' : 'clear', rain: rain ? 1 : 0 });
  g.move = (q, dt) => {
    q.x += (Math.sin(q.a) * q.v + Math.cos(q.a) * q.u) * dt;
    q.z += (Math.cos(q.a) * q.v - Math.sin(q.a) * q.u) * dt;
    return null;
  }; // open ground
  const run = (secs, inp) => {
    const r = { front: 0, rear: 0, frames: 0 };
    for (let k = 0; k < secs * 30; k++) {
      g.update(1 / 30, inp);
      g.drain();
      if (c.slid) {
        r.frames++;
        r.front = Math.max(r.front, c.slid[0]);
        r.rear = Math.max(r.rear, c.slid[1]);
      }
    }
    return r;
  };
  return { g, c, run };
}

test('cruising, gentle turns and ordinary braking on a dry road leave no marks', () => {
  for (const kind of ['saloon', 'sedan', 'hatch', 'boxtruck']) {
    const { run } = road(kind, 12);
    const r = run(2, { z: -.4 });
    const t = run(2, { z: -.3, x: -.25 });
    const b = run(1.5, { z: .5 });
    assert.equal(r.frames + t.frames + b.frames, 0, `${kind}: ${JSON.stringify({ r, t, b })}`);
  }
});

test('a handbrake turn slides the back wheels, and a hard turn at speed slides the tyres', () => {
  const h = road('saloon', 18).run(1.2, { x: -1, brake: true });
  assert.ok(h.rear > 1.3, JSON.stringify(h));
  const t = road('muscle', 20).run(1.2, { z: -1, x: -1 });
  assert.ok(Math.max(t.front, t.rear) > 1.05 && t.frames > 5, JSON.stringify(t));
});

test("no ABS in this town: hard braking in the rain locks the wheels, and the old saloon's brakes do not on a dry road", () => {
  const wet = road('muscle', 20, true).run(1.5, { z: 1 });
  assert.ok(wet.front > 1, JSON.stringify(wet));
  const dry = road('saloon', 20).run(1.5, { z: 1 });
  assert.equal(dry.frames, 0, JSON.stringify(dry));
});

test('a muscle car pulled away hard spins its back wheels, only at first; a front-wheel-drive hatch spins its front ones', () => {
  const m = road('muscle', 0),
    first = m.run(1, { z: -1 }),
    later = (m.run(2, { z: -1 }), m.run(1, { z: -1 }));
  assert.ok(first.rear > 1.2 && first.front <= 1, JSON.stringify(first));
  assert.equal(later.frames, 0, `still spinning at ${m.c.v.toFixed(1)} m/s`);
  const h = road('hatch', 0).run(1, { z: -1 });
  assert.ok(h.front > 1 && h.rear <= 1, JSON.stringify(h));
});

test('in the air, nothing is left marked as sliding', () => {
  const ground = road('saloon', 15);
  ground.g.update(1 / 30, { brake: true, x: -1 });
  assert.ok(ground.c.slid?.[1] > 1, 'on the road the same handbrake marks');
  const { g, c } = road('saloon', 15);
  Object.assign(c, { z: -40, slid: [3, 3], h: 1.2, vy: 2, gy: undefined });
  /* off a crest on the hill road, where cars can fly */ g.update(1 / 30, { brake: true, x: -1 });
  g.drain();
  assert.ok(c.h > 0, 'still in the air');
  assert.equal(c.slid, undefined);
});
