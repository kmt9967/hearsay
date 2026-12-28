// What the houses hide (render/hidden.js): nothing may be left out that could be seen. Checked against lines of sight worked out the slow way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Hidden, without } from '../src/render/hidden.js';
import { BUILDINGS } from '../src/core/city.js';
import { Rng } from '../src/core/rng.js';

const solid = BUILDINGS.filter((b) => !b.home && !b.derelict && b.kind !== 'parking').map(({ x0, x1, z0, z1, h }) => ({
  x0,
  x1,
  z0,
  z1,
  h,
}));
/** Does the straight line from a to b pass through a house? */
const blocked = (a, b) =>
  solid.some((q) => {
    let lo = 0,
      hi = 1;
    for (const [p, d, n, x] of [
      [a[0], b[0] - a[0], q.x0, q.x1],
      [a[1], b[1] - a[1], 0, q.h],
      [a[2], b[2] - a[2], q.z0, q.z1],
    ]) {
      if (Math.abs(d) < 1e-9) {
        if (p < n || p > x) return false;
      } else {
        const u = (n - p) / d,
          v = (x - p) / d;
        lo = Math.max(lo, Math.min(u, v));
        hi = Math.min(hi, Math.max(u, v));
      }
    }
    return hi > lo;
  });
const inside = (x, z, r = 0) => solid.some((q) => x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r);

test('nothing is left out that has a clear line to the eye', () => {
  const H = new Hidden(solid),
    rng = new Rng(4);
  let left = 0,
    asked = 0;
  for (let k = 0; k < 120; k++) {
    const x = rng.range(0, 570),
      z = rng.range(0, 260),
      y = rng.chance(.2) ? rng.range(6, 24) : rng.range(1.2, 4);
    if (inside(x, z, .5)) continue;
    H.look(x, y, z);
    for (let j = 0; j < 60; j++) {
      const cx = x + rng.range(-120, 120),
        cz = z + rng.range(-120, 120),
        w = rng.pick([.6, 2, 6, 16]),
        d = rng.pick([.6, 2, 6, 16]),
        top = rng.range(1, 14);
      asked++;
      if (!H.behind(cx - w, cx + w, cz - d, cz + d, top)) continue;
      left++;
      for (let i = 0; i < 30; i++) {
        const p = [cx + rng.range(-w, w), rng.chance(.4) ? top : rng.range(0, top), cz + rng.range(-d, d)];
        assert.ok(
          inside(p[0], p[2]) || blocked([x, y, z], p),
          `from ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)} a spot at ${p.map((q) => q.toFixed(1))} can be seen`,
        );
      }
    }
  }
  assert.ok(left > asked * .3, `and it is worth doing: ${left} of ${asked} left out`);
});

test('a house hides nothing from inside it, from its roof, or taller than itself', () => {
  const H = new Hidden([{ x0: 0, x1: 10, z0: 0, z1: 10, h: 8 }]);
  H.look(5, 2, 5);
  assert.equal(H.behind(18, 20, 4, 6, 2), false, 'inside');
  H.look(-10, 2, 5);
  assert.equal(H.behind(18, 20, 4, 6, 2), true, 'behind it');
  assert.equal(H.behind(18, 20, 4, 6, 40), false, 'a tower behind it');
  assert.equal(H.behind(-6, -4, 4, 6, 2), false, 'in front of it');
  assert.equal(H.behind(18, 20, 4, 40, 2), false, 'sticking out at the side');
  H.look(5, 9.5, 5);
  assert.equal(H.behind(14, 16, 4, 6, 2), false, 'on the roof');
});

test('what is left out of the picture is put back for the shadows', () => {
  class Shadow {
    updateMatrices() {
      seen = things.map((o) => o.visible);
    }
  }
  let seen = null;
  const things = [{ visible: true }, { visible: true }],
    only = [
      { visible: false, count: 2 },
      { visible: false, count: 0 },
    ],
    sun = { shadow: new Shadow() };
  without(
    things,
    sun,
    () => {
      assert.deepEqual(
        things.map((o) => o.visible),
        [false, false],
      );
      assert.equal(only[0].visible, false);
      sun.shadow.updateMatrices();
      assert.equal(only[0].visible, true);
      assert.equal(only[1].visible, false);
    },
    only,
  );
  assert.deepEqual(seen, [true, true]);
  assert.deepEqual(
    things.map((o) => o.visible),
    [true, true],
  );
  assert.equal(only[0].visible, false);
  assert.ok(!Object.hasOwn(sun.shadow, 'updateMatrices'));
  assert.throws(() =>
    without(things, sun, () => {
      throw new Error('lost');
    }),
  );
  assert.deepEqual(
    things.map((o) => o.visible),
    [true, true],
    'and after an error',
  );
});
