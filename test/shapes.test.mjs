// The outlines of the buildings (render/shapes.js), the building site and the derelict warehouse in the Yards (render/sites.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, blockRect, collide, EAST } from '../src/core/city.js';
import { SOLIDS } from '../src/core/solids.js';
import { Mesh, Panes } from '../src/render/mesh.js';
import { house } from '../src/render/houses.js';
import { shapeOf } from '../src/render/shapes.js';

const drawn = (k, far) => {
  const m = new Mesh();
  house(k, m, new Panes(), far);
  let top = 0,
    out = 0;
  const b = BUILDINGS[k];
  for (let v = 0; v < m.n; v++) {
    const x = m.p[v * 3],
      y = m.p[v * 3 + 1],
      z = m.p[v * 3 + 2];
    assert.ok(Number.isFinite(x + y + z), `building ${k} has a point nowhere`);
    top = Math.max(top, y);
    if (y > 3) out = Math.max(out, b.x0 - x, x - b.x1, b.z0 - z, z - b.z1);
  }
  return { top, out, n: m.n };
};

test('buildings differ in outline, not only in colour', () => {
  const seen = {};
  for (const b of BUILDINGS) {
    if (['garage', 'parking'].includes(b.kind)) continue;
    const s = shapeOf(
      b,
      { win: 'sash', roof: 'flat' },
      Math.max(1, Math.round((b.h - 4) / 3.25) + 1),
      b.front ? [b.front] : ['s', 'e'],
    );
    const k = `${s.tiers ?? ''}|${!!s.bays}|${!!s.turret}|${!!s.gable}|${!!s.crown}`;
    seen[k] = (seen[k] ?? 0) + 1;
  }
  assert.ok(Object.keys(seen).length >= 9, `only ${Object.keys(seen).length} outlines: ${JSON.stringify(seen)}`);
  const all = Object.values(seen).reduce((a, b) => a + b, 0);
  assert.ok(Math.max(...Object.values(seen)) < all * .6, `most are the same: ${JSON.stringify(seen)}`);
});

test('every building draws whole, near and far, and the two have the same height', () => {
  for (let k = 0; k < BUILDINGS.length; k++) {
    if (BUILDINGS[k].kind === 'parking') continue;
    const a = drawn(k, false),
      b = drawn(k, true);
    assert.ok(
      Math.abs(a.top - b.top) < 2.2,
      `building ${k} (${BUILDINGS[k].kind ?? BUILDINGS[k].district}) is ${a.top.toFixed(1)} m near and ${b.top.toFixed(1)} m far`,
    );
    assert.ok(a.out < 3.4, `building ${k} reaches ${a.out.toFixed(1)} m out over the street`);
    assert.ok(b.n < a.n, `building ${k} is no simpler from afar`);
  }
});

test('the building site can be walked through from the street gate to the back, but not through its fence', () => {
  const [i, j] = Object.entries(EAST)
      .find(([, v]) => v === 'site')[0]
      .split(',')
      .map(Number),
    r = blockRect(i, j);
  const p = { x: r.x0 + 22.4, z: r.z1 + 2 },
    go = (x, z) => {
      for (let k = 0; k < 900; k++) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < .15) return true;
        p.x += ((x - p.x) / d) * .06;
        p.z += ((z - p.z) / d) * .06;
        collide(p, .35);
      }
      return false;
    };
  for (const [x, z] of [
    [22.4, 24],
    [22.4, 2.2],
    [13.8, 2.2],
    [13.8, -2],
  ])
    assert.ok(go(r.x0 + x, r.z0 + z), `stuck at ${(p.x - r.x0).toFixed(1)}, ${(p.z - r.z0).toFixed(1)} on the way to ${x}, ${z}`);
  Object.assign(p, { x: r.x0 + 8, z: r.z1 + 2 });
  assert.ok(!go(r.x0 + 8, r.z1 - 1.4), 'walked through the hoarding');
  for (const kind of ['column', 'hoarding', 'digger', 'crane', 'cabin', 'bricks'])
    assert.ok(
      SOLIDS.some((o) => o.kind === kind && o.x > r.x0 - 1 && o.x < r.x1 + 1 && o.z > r.z0 - 1 && o.z < r.z1 + 1),
      `no solid ${kind} on the site`,
    );
});

test('one warehouse is derelict, and nothing of either block stands on the pavement', () => {
  const d = BUILDINGS.filter((b) => b.derelict);
  assert.equal(d.length, 1);
  assert.equal(d[0].kind, 'warehouse');
  for (const what of ['site', 'derelict']) {
    const [i, j] = Object.entries(EAST)
        .find(([, v]) => v === what)[0]
        .split(',')
        .map(Number),
      r = blockRect(i, j);
    for (const o of SOLIDS) {
      if (
        !['column', 'hoarding', 'gate', 'digger', 'cabin', 'bricks', 'pipes', 'skip', 'rubble', 'sand', 'gravel'].includes(
          o.kind,
        ) ||
        o.x < r.x0 - 3 ||
        o.x > r.x1 + 3 ||
        o.z < r.z0 - 3 ||
        o.z > r.z1 + 3
      )
        continue;
      assert.ok(
        o.x > r.x0 - .6 && o.x < r.x1 + .6 && o.z > r.z0 - .6 && o.z < r.z1 + .6,
        `${o.kind} at ${o.x}, ${o.z} is on the pavement`,
      );
    }
  }
});
