// The car models themselves: every wheel stored square (its axle along x, so turning it about x rolls it and the game's own
// steering is the only steering), and the four wheels standing on the ground where cars.json says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { axle } from '../tools/axle.mjs';

const facts = JSON.parse(readFileSync('public/assets/cars/cars.json', 'utf8'));
const load = (k) => {
  const b = readFileSync(`public/assets/cars/${k}.glb`),
    L = new GLTFLoader();
  L.setMeshoptDecoder(MeshoptDecoder);
  return new Promise((res, rej) => L.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej));
};

test('every car model keeps its wheel square, round and on the ground', async () => {
  const kinds = Object.keys(facts);
  assert.ok(kinds.length >= 14, `${kinds.length} models`);
  for (const k of kinds) {
    const g = await load(k);
    g.scene.updateMatrixWorld(true);
    for (const name of ['wheel', 'wheel_far']) {
      const w = g.scene.getObjectByName(name);
      assert.ok(w, `${k}: no ${name}`);
      const p = w.geometry.attributes.position,
        pts = [];
      for (let i = 0; i < p.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(w.matrixWorld));
      const ax = axle(pts),
        tilt = THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.abs(ax.x)))),
        box = new THREE.Box3().setFromPoints(pts),
        c = box.getCenter(new THREE.Vector3()),
        sz = box.getSize(new THREE.Vector3());
      assert.ok(tilt < 1.5, `${k} ${name}: axle ${tilt.toFixed(1)} degrees off square`);
      assert.ok(
        Math.abs(sz.y - sz.z) < .03,
        `${k} ${name}: not round from the side (${sz.y.toFixed(3)} tall, ${sz.z.toFixed(3)} long)`,
      );
      assert.ok(
        Math.abs(c.y) < .02 && Math.abs(c.z) < .02,
        `${k} ${name}: not centred on its axle (${c.y.toFixed(3)}, ${c.z.toFixed(3)})`,
      );
    }
    const W = facts[k].wheels;
    assert.equal(W.length, 4, k);
    for (const [x, y, z, r] of W) {
      assert.ok(Math.abs(y - r) < .05, `${k}: a wheel at ${[x, y, z]} floats or sinks (${(y - r).toFixed(3)} m)`);
    }
    const pair = (f) => W.filter(f).sort((p, q) => q[0] - p[0]);
    for (const [a, b] of [pair((w) => w[2] > 0), pair((w) => w[2] < 0)])
      assert.ok(a && b && Math.abs(a[2] - b[2]) < .05 && Math.abs(a[0] + b[0]) < .06, `${k}: wheels not in matching pairs`);
  }
});
