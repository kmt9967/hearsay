// Bodies meeting the town: feet on real steps, stairs that slow you, and doors that turn as far as a hand has pushed them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { FLIGHT, LEVELS, RISE, STAIR, deckAt } from '../src/core/decks.js';
import { HIGH, homeFloor, LIST, LOW, STEPS } from '../src/core/homes.js';
import { stepAt } from '../src/core/steps.js';
import { clears, opensAt, pushed } from '../src/render/rooms.js';

const DT = 1 / 30;

test('the step under a foot is never below the slope the rules walk you up, nor a whole rise above it', () => {
  let seen = 0;
  for (const h of LIST) {
    const S = h.stair,
      rise = (HIGH - LOW) / STEPS;
    let y = LOW;
    for (let v = S.v0 + .02; v < S.v1 - .02; v += .03) {
      const q = h.P((S.u0 + S.u1) / 2, v);
      y = homeFloor(h, q.x, q.z, y);
      const on = stepAt(q.x, q.z, y);
      assert.ok(on, `${h.id}: no step at ${v.toFixed(2)}`);
      seen++;
      assert.ok(on.y >= y - .001 && on.y <= y + rise + .001, `${h.id}: step ${on.y.toFixed(2)}, slope ${y.toFixed(2)}`);
    }
    assert.equal(stepAt(...Object.values(h.P(4.2, .9)).slice(0, 2), LOW), null, 'none in the hall');
  }
  const x = (STAIR.x0 + STAIR.x1) / 2,
    rise = RISE / FLIGHT;
  for (let f = 0; f < 3; f++) {
    let y = LEVELS[f];
    for (let z = STAIR.z1 - .02; z > STAIR.z0 + .02; z -= .05) {
      y = deckAt(x, z, y);
      const on = stepAt(x, z, y);
      assert.ok(on, `floor ${f}: none at ${z.toFixed(2)}`);
      seen++;
      assert.ok(on.y >= y - .001 && on.y <= y + rise + .001, `floor ${f}: step ${on.y.toFixed(2)}, slope ${y.toFixed(2)}`);
    }
  }
  assert.ok(seen > 1000, `${seen}`);
  assert.equal(stepAt(0, 0, 0), null);
});

test('stairs slow you to a climb, up and down, and let you go again at the top', () => {
  const h = LIST.find((q) => q.sale && q.plan === 'side') ?? LIST[0],
    S = h.stair,
    u = (S.u0 + S.u1) / 2,
    g = new Game(4),
    p = g.state.player;
  p.guest = h.id;
  g.state.homes ??= {};
  for (const down of [false, true]) {
    const a = h.P(u, down ? S.v1 + .35 : S.v0 - .5),
      b = h.P(u, down ? S.v0 - .6 : S.v1 + .4),
      l = Math.hypot(b.x - a.x, b.z - a.z);
    Object.assign(p, {
      x: a.x,
      z: a.z,
      lv: down ? HIGH : LOW,
      h: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      car: null,
      room: null,
      sitting: null,
      move: null,
      home: h.id,
    });
    let top = 0,
      secs = 0;
    for (let n = 0; n < 300; n++) {
      g.step(DT, { x: (b.x - a.x) / l, z: (b.z - a.z) / l });
      const v = ((h.n ? p.z - h.z0 : h.z1 - p.z) - S.v0) / (S.v1 - S.v0);
      if (v > .15 && v < .85) {
        top = Math.max(top, Math.hypot(p.vx, p.vz));
        secs += DT;
      }
      if (down ? v < -.05 : v > 1.02) break;
    }
    assert.ok(secs > 1 && secs < 5, `${down ? 'down' : 'up'}: ${secs.toFixed(1)} s`);
    assert.ok(top > .8 && top < 2.2, `${down ? 'down' : 'up'}: ${top.toFixed(2)} m/s`);
  }
});

test('a door stays shut until a hand is at it, then turns with the body and never touches it', () => {
  const at = (d, more = {}) => ({ x: 0, z: 10 + d, a: Math.PI, s: 3, ...more }),
    LEAF = .95,
    HINGE = -.55;
  assert.equal(pushed(at(1.1), 0, 10, 1, LEAF), 0);
  let was = 0;
  for (let d = .7; d > -.3; d -= .02) {
    const t = pushed(at(d), 0, 10, 1, LEAF);
    assert.ok(t >= was, `${d.toFixed(2)}`);
    was = t;
    if (t > 1.4) continue;
    for (let r = 0; r <= 1.08; r += .04) {
      const x = HINGE + Math.cos(t) * r,
        z = 10 - Math.sin(t) * r;
      assert.ok(Math.hypot(x, z - (10 + d)) > .2, `the leaf is in the body at ${d.toFixed(2)}`);
    }
  }
  assert.ok(was > 1.3, `open by the time you are through: ${was.toFixed(2)}`);
  assert.equal(pushed(at(.4, { a: Math.PI / 2 }), 0, 10, 1, LEAF), null, 'not for somebody walking past');
  assert.equal(pushed(at(.4, { s: 0 }), 0, 10, 1, LEAF), null, 'nor standing there');
  assert.equal(pushed(at(.4, { x: 1 }), 0, 10, 1, LEAF), null);
  assert.ok(opensAt({ s: 5 }) > opensAt({ s: 1 }));
});

test('walk through the middle of a double door and both leaves turn; keep to one side and the other stays shut', () => {
  const leaf = (k) => ({ r: { door: { x: 5 } }, k });
  for (const x of [4.75, 5, 5.2]) assert.ok(!clears({ x }, leaf(1)) && !clears({ x }, leaf(-1)), `${x}`);
  assert.ok(clears({ x: 5.4 }, leaf(-1)) && !clears({ x: 5.4 }, leaf(1)));
  assert.ok(clears({ x: 4.6 }, leaf(1)) && !clears({ x: 4.6 }, leaf(-1)));
});
