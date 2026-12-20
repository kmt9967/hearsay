// How cars drive on their tyres (chassis.js) and what a crash does to them: turning, sliding, the handbrake, how the kinds
// differ, and blows that spin a car according to where they land. Measured on open ground (no walls) where the test is
// about the car, and in town where it is about the crash.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { HANDLING } from '../src/core/fleet.js';

/** A car of `kind` alone, driven by the player, starting at v0. `open`: no walls or other cars to hit. */
function road(kind, v0, open = true, rain = false) {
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
  if (open)
    g.move = (q, dt) => {
      q.x += (Math.sin(q.a) * q.v + Math.cos(q.a) * q.u) * dt;
      q.z += (Math.cos(q.a) * q.v - Math.sin(q.a) * q.u) * dt;
      return null;
    };
  const run = (secs, inp) => {
    let most = 0;
    for (let k = 0; k < secs * 30; k++) {
      g.update(1 / 30, inp);
      g.drain();
      most = Math.max(most, Math.abs(c.w));
    }
    return most;
  };
  return { g, s, c, run, turned: (a0) => ((c.a - a0) * 180) / Math.PI };
}
const KINDS = Object.keys(HANDLING);

test('turned hard at speed, every kind of car goes round the corner instead of spinning or stopping dead', () => {
  for (const kind of KINDS) {
    const { c, run, turned } = road(kind, 14),
      a0 = c.a;
    run(1.5, { z: -1, x: -1 });
    const deg = turned(a0),
      sp = Math.hypot(c.v, c.u);
    assert.ok(deg > 30 && deg < 160, `${kind}: turned ${deg.toFixed(0)} degrees in 1.5 s`);
    assert.ok(sp > 5, `${kind}: down to ${sp.toFixed(1)} m/s`);
  }
});

test('steering lets go, the slide settles: no car keeps turning by itself', () => {
  for (const kind of KINDS) {
    const { c, run } = road(kind, 18);
    run(1.2, { z: -1, x: -1 });
    run(3, { z: -.3 });
    assert.ok(Math.abs(c.w) < .25, `${kind}: still turning at ${c.w.toFixed(2)} rad/s three seconds after letting go`);
    assert.ok(Math.abs(c.u) < 1.5, `${kind}: still sliding sideways at ${c.u.toFixed(1)} m/s`);
  }
});

test('the handbrake swings the tail round: a car turns half round or more where steering alone turns much less', () => {
  for (const kind of ['sedan', 'hatch', 'muscle', 'cab']) {
    const a = road(kind, 15),
      b = road(kind, 15),
      a0 = a.c.a,
      b0 = b.c.a;
    a.run(.8, { x: -1, brake: true });
    a.run(1, { z: -.5 });
    b.run(.8, { x: -1 });
    b.run(1, { z: -.5 });
    assert.ok(a.turned(a0) > 90, `${kind}: a handbrake turn swung it only ${a.turned(a0).toFixed(0)} degrees`);
    assert.ok(
      a.turned(a0) > b.turned(b0) + 25,
      `${kind}: handbrake ${a.turned(a0).toFixed(0)} against steering ${b.turned(b0).toFixed(0)} degrees`,
    );
  }
});

test('the kinds handle differently: a light hatch turns tighter than a box truck, and the muscle car slides its tail under power', () => {
  const turn = (kind) => {
    const r = road(kind, 14),
      a0 = r.c.a;
    r.run(1.5, { z: -1, x: -1 });
    return r.turned(a0);
  };
  assert.ok(
    turn('hatch') > turn('boxtruck') + 20,
    `hatch ${turn('hatch').toFixed(0)}, box truck ${turn('boxtruck').toFixed(0)} degrees`,
  );
  const slide = (kind) => {
    const r = road(kind, 12);
    let most = 0;
    for (let k = 0; k < 45; k++) {
      r.run(1 / 30, { z: -1, x: -1 });
      most = Math.max(most, Math.abs(r.c.u));
    }
    return most;
  };
  assert.ok(
    slide('muscle') > slide('sedan') * 1.5,
    `muscle slid ${slide('muscle').toFixed(1)}, sedan ${slide('sedan').toFixed(1)} m/s`,
  );
});

test('rain takes grip away: the same hard turn slides more in the wet', () => {
  const slide = (rain) => {
    const r = road('sedan', 16, true, rain);
    let most = 0;
    for (let k = 0; k < 45; k++) {
      r.run(1 / 30, { z: -1, x: -1 });
      most = Math.max(most, Math.abs(r.c.u));
    }
    return most;
  };
  assert.ok(slide(true) > slide(false) * 1.15, `wet ${slide(true).toFixed(2)}, dry ${slide(false).toFixed(2)} m/s sideways`);
});

test('a blow off the middle spins a parked car; one through the middle pushes it straight', () => {
  const hit = (offset) => {
    const { g, s, c } = road('sedan', 0, false),
      o = s.cars.find((q) => q !== c);
    Object.assign(o, { kind: 'sedan', x: 80, z: 96.2 + offset, a: 0, v: 0, u: 0, w: 0, loose: false }); // parked across the road
    Object.assign(c, { x: 70, v: 12 });
    let most = 0,
      moved = 0;
    for (let k = 0; k < 40; k++) {
      c.v = Math.max(c.v, k < 25 ? 12 : 0);
      g.update(1 / 30, {});
      g.drain();
      most = Math.max(most, Math.abs(o.w ?? 0));
      moved = Math.max(moved, Math.hypot(o.x - 80, o.z - 96.2 - offset));
    }
    return { most, moved };
  };
  const middle = hit(0),
    corner = hit(1.7);
  assert.ok(middle.moved > .3 && corner.moved > .3, `pushed ${middle.moved.toFixed(2)} and ${corner.moved.toFixed(2)} m`);
  assert.ok(
    corner.most > middle.most + .3,
    `struck near its end it turned at ${corner.most.toFixed(2)} rad/s, through the middle ${middle.most.toFixed(2)}`,
  );
});

test('a side stove right in punctures the back tyre there: the car is slower and pulls, and Bram mends it', async () => {
  const { dent, handling } = await import('../src/core/fleet.js');
  const { g, c } = road('sedan', 0, false),
    fresh = handling(c);
  for (let k = 0; k < 6; k++) dent(c, Math.cos(c.a) * -1, Math.sin(c.a), 40); // struck again and again on the left
  assert.equal(c.flat, 'l');
  assert.equal(c.bent, 'l');
  const worn = handling(c);
  assert.ok(worn.top < fresh.top * .8 && worn.pull > .3 && worn.tyres < 1, JSON.stringify(worn));
  const { DOORS } = await import('../src/core/city.js');
  Object.assign(c, { x: DOORS.garage.x + 4, z: DOORS.garage.z + 3, v: 0 });
  g.state.player.car = null;
  Object.assign(g.state.player, { x: DOORS.garage.x, z: DOORS.garage.z });
  g.state.money = 500;
  const mend = g.actions().find((a) => a.id.startsWith('mend'));
  assert.ok(mend, 'no mend offered at the garage');
  g.act(mend.id);
  assert.ok(!c.flat && !c.bent, 'still flat or bent after mending');
});

test('a traffic car hit hard is thrown, not stopped where it stood: it slides and spins, then waits as a wreck', async () => {
  const { Game } = await import('../src/core/game.js');
  const g = new Game(11),
    s = g.state;
  s.walkers = [];
  for (let i = 0; i < 60; i++) g.update(1 / 30, {});
  const t = s.traffic.find((q) => q.v > 3 && !q.kind);
  assert.ok(t, 'no traffic moving');
  const c = g.car('a');
  s.player.car = 'a';
  s.player.board = null;
  const side = Math.atan2(Math.cos(t.a), -Math.sin(t.a)); /* into its side */
  Object.assign(c, { x: t.x - Math.sin(side) * 4.2, z: t.z - Math.cos(side) * 4.2, a: side, v: 16, u: 0, w: 0 });
  const a0 = t.a,
    x0 = t.x,
    z0 = t.z;
  for (let i = 0; i < 45; i++) g.update(1 / 30, {});
  assert.ok(t.wreck, 'not knocked out of its lane');
  const moved = Math.hypot(t.x - x0, t.z - z0),
    turned = Math.abs(Math.atan2(Math.sin(t.a - a0), Math.cos(t.a - a0)));
  assert.ok(moved > 1.5, `pushed ${moved.toFixed(2)} m`);
  assert.ok(turned > .15, `spun ${turned.toFixed(2)} rad`);
  for (let i = 0; i < 240; i++) g.update(1 / 30, {});
  assert.equal(t.v, 0);
  assert.ok(s.traffic.includes(t), 'towed while you watch');
});
