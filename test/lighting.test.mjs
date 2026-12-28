// Light at night: signs you can read, what shops throw on the street, and the lamps of a car on a call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NX, NZ, BUILDINGS, isOpen, ROOM_IDS } from '../src/core/city.js';
import { cell } from '../src/render/town.js';
import { Mesh, Panes } from '../src/render/mesh.js';
import { BAKED, shared } from '../src/render/materials.js';
import { burning, castSpill, forget, noted, relight, shopHours, spill } from '../src/render/spill.js';
import { sweep } from '../src/render/beacons.js';

/** Whether anything drawn stands between two points. */
function blocked(tri, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  for (let k = 0; k < tri.length; k += 9) {
    const e = [tri[k + 3] - tri[k], tri[k + 4] - tri[k + 1], tri[k + 5] - tri[k + 2]],
      f = [tri[k + 6] - tri[k], tri[k + 7] - tri[k + 1], tri[k + 8] - tri[k + 2]],
      h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]],
      det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2];
    if (Math.abs(det) < 1e-9) continue;
    const s = [a[0] - tri[k], a[1] - tri[k + 1], a[2] - tri[k + 2]],
      u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
    if (u < 0 || u > 1) continue;
    const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]],
      v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det;
    if (t > 0 && t < 1) return true;
  }
  return false;
}

test('every big sign can be read from the street in front of it: no wall, ledge or beam across it', () => {
  let seen = 0;
  const bad = [];
  for (let j = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++) {
      const m = new Mesh();
      cell(m, new Panes(), i, j, false);
      const signs = m.labels.filter(([, , , , [, y, w]]) => w === 512 && y >= 980 && y < 1236);
      if (!signs.length) continue;
      const g = m.geometry(),
        P = g.attributes.position,
        ix = g.index,
        all = [];
      for (let k = 0; k < (ix ? ix.count : P.count); k++) {
        const n = ix ? ix.getX(k) : k;
        all.push(P.getX(n), P.getY(n), P.getZ(n));
      }
      for (const [a, b, , d, at] of signs) {
        const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]],
          n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
          l = Math.hypot(...n),
          c = [0, 1, 2].map((k) => a[k] + e[k] / 2 + f[k] / 2),
          far = Math.max(13, c[1] * 1.3),
          eyes = [
            [far, 0],
            [8, 0],
            [5, 0],
            [far, 6],
            [far, -6],
          ].map(([o, w]) => [
            c[0] + (n[0] * o + n[2] * w) / l,
            1.7,
            c[2] + (n[2] * o - n[0] * w) / l,
          ]); /* from over the road, nearer, or a few steps to either side */
        if (BUILDINGS.some((h) => eyes[2][0] > h.x0 && eyes[2][0] < h.x1 && eyes[2][2] > h.z0 && eyes[2][2] < h.z1))
          continue; /* the back of a board with a house right behind it: nobody stands there */
        const tri = [];
        for (let k = 0; k < all.length; k += 9)
          if (Math.hypot(all[k] - c[0], all[k + 2] - c[2]) < 24) for (let q = 0; q < 9; q++) tri.push(all[k + q]);
        const tries = 15,
          clear = Math.max(
            ...eyes.map((eye) => {
              let n0 = 0;
              for (const u of [.1, .3, .5, .7, .9])
                for (const v of [.2, .5, .8])
                  if (
                    !blocked(
                      tri,
                      eye,
                      [0, 1, 2].map((k) => a[k] + e[k] * u + f[k] * v + (n[k] / l) * .01),
                    )
                  )
                    n0++;
              return n0;
            }),
          );
        seen++;
        if (clear / tries < .8)
          bad.push(
            `sign ${at[0] / 512 + 4 * ((at[1] - 980) / 64)} at ${c.map((q) => q.toFixed(1))}: ${clear} of ${tries} points`,
          );
      }
    }
  assert.ok(seen > 10, `${seen} signs`);
  assert.deepEqual(bad, []);
});

test('shops, signs, the pumps and the yards throw light in front of them, and none of it is inside a house', () => {
  forget();
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) cell(new Mesh(), new Panes(), i, j, true);
  const { lights } = noted();
  assert.ok(lights.length > 60, `${lights.length} lights`);
  for (const l of lights) {
    const x = l.x + l.nx * 1.2,
      z = l.z + l.nz * 1.2,
      h = BUILDINGS.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
    assert.ok(!h, `a light at ${l.x.toFixed(1)}, ${l.z.toFixed(1)} shines into the ${h?.kind || 'house'}`);
  }
});

test('light falls in front of a window, fades with distance and does not go through the wall', () => {
  forget();
  spill(100, 100, 0, 1, '#ffffff', 1, 5, 1);
  castSpill();
  const { data, width } = shared.uSpill.value.image,
    at = (x, z) => data[(Math.floor(z - BAKED.z) * width + Math.floor(x - BAKED.x)) * 4];
  assert.ok(at(100, 101) > at(100, 103) && at(100, 103) > at(100, 106));
  assert.equal(at(100, 97), 0);
  assert.equal(at(100, 107), 0);
  assert.ok(at(100, 101) > 60);
});

test('a shop is lit while it is open, in the window and on the street alike, and the shops you can enter keep the hours on their door', () => {
  for (const id of ROOM_IDS)
    for (let h = 0; h < 24; h += .25) {
      const full = burning(shopHours(id, 10, 20), h) === 1;
      assert.equal(full, isOpen(id, h), `${id} at ${h}`);
    }
  forget();
  const panes = new Panes();
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) cell(new Mesh(), panes, i, j, true);
  const fronts = noted().lights.filter((l) => l.hours),
    lit = (h) => fronts.filter((l) => burning(l.hours, h) === 1).length;
  assert.ok(fronts.length > 40, `${fronts.length} fronts`);
  assert.ok(
    lit(12) === fronts.length && lit(18) > fronts.length * .8 && lit(3) < fronts.length * .2,
    [12, 18, 3].map(lit).join(' '),
  );
  const key = (a, b) => `${a.toFixed(2)} ${b.toFixed(2)}`,
    windows = new Set();
  for (let k = 0; k < panes.n; k += 4)
    if (panes.s[k * 4] >= 1 && panes.s[k * 4] < 1.5) windows.add(key(panes.s[k * 4 + 2], panes.s[k * 4 + 3]));
  for (const l of fronts)
    assert.ok(windows.has(key(l.hours[0] + (l.hours[2] ? 100 : 0), l.hours[1])), `no window keeps the hours ${l.hours}`);
});

test('as shops shut one by one the map of their light ends as it would be painted afresh', () => {
  castSpill(17);
  let turns = 0;
  for (let h = 17; h < 31; h += .25) while (relight(h % 24)) turns++;
  const step = shared.uSpill.value.image.data;
  assert.ok(turns > 40, `${turns} changes`);
  castSpill(6.75);
  const fresh = shared.uSpill.value.image.data;
  let off = 0;
  for (let k = 0; k < fresh.length; k++) off = Math.max(off, Math.abs(fresh[k] - step[k]));
  assert.ok(off <= 1, `${off} of 255 apart`);
});

test('the two roof lamps sweep in turn, and never flash more than three times a second', () => {
  let peaks = 0,
    both = 0;
  for (let k = 1; k < 999; k++) {
    const t = k / 100,
      [a, b, c] = [t - .01, t, t + .01].map((q) => Math.max(sweep(q, 0), sweep(q, 1)));
    if (b > a && b >= c && b > .5) peaks++;
    if (sweep(t, 0) > .3 && sweep(t, 1) > .3) both++;
  }
  assert.equal(both, 0);
  assert.ok(peaks <= 30, `${peaks} flashes in ten seconds`);
  assert.ok(peaks > 10);
});
