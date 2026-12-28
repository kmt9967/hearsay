// The car models themselves: every wheel stored square (its axle along x, so turning it about x rolls it and the game's own
// steering is the only steering), and the four wheels standing on the ground where cars.json says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { axle } from '../tools/axle.mjs';
import { alike } from '../src/render/bikes.js';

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
test('every two-wheeler is packed, and its named parts hold their mesh one level down', () => {
  for (const kind of Object.keys(JSON.parse(readFileSync('public/assets/bikes/bikes.json')))) {
    const b = readFileSync(`public/assets/bikes/${kind}.glb`),
      j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
    assert.ok(j.extensionsRequired?.includes('EXT_meshopt_compression'), `${kind} is not packed: run node tools/bikes-pack.mjs`);
    assert.ok(b.length < 450e3, `${kind} is ${(b.length / 1e3).toFixed(0)} KB`);
    for (const name of ['body', 'front', 'rear']) {
      const n = j.nodes.find((q) => q.name === name);
      assert.ok(
        n && n.mesh === undefined && n.children?.length,
        `${kind}: ${name} must keep its own place, with the mesh under it (render/bikes.js)`,
      );
    }
  }
});

test('two-wheelers: whatever a surface came with, all ask for one shader, or one more if lacquered, and what they look like is not touched', () => {
  const pic = () => new THREE.DataTexture(new Uint8Array(4), 1, 1),
    M = THREE.MeshStandardMaterial,
    P = THREE.MeshPhysicalMaterial,
    maps = ['map', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'normalMap'];
  const came = [
    new M({ roughness: .3, color: '#a01010' }),
    new M({ map: pic() }),
    new M({ map: pic(), normalMap: pic(), roughnessMap: pic(), metalnessMap: pic(), metalness: .7 }),
    new M({ map: pic(), emissiveMap: pic(), aoMap: pic() }),
    new P({ clearcoat: .8, map: pic() }),
    new P({ clearcoat: .5 }),
  ];
  const kept = came.map((m) => ({
      color: m.color.getHex(),
      roughness: m.roughness,
      metalness: m.metalness,
      emissive: m.emissive.getHex(),
      coat: m.clearcoat ?? 0,
      own: maps.filter((k) => m[k]).map((k) => [k, m[k]]),
    })),
    now = came.map(alike);
  const asks = (m) =>
    JSON.stringify([
      m.type,
      m.defines,
      m.transparent,
      m.vertexColors,
      m.clearcoat > 0,
      m.sheen > 0,
      m.transmission > 0,
      m.iridescence > 0,
      maps.map((k) => !!m[k]),
    ]);
  assert.equal(new Set(now.slice(0, 4).map(asks)).size, 1);
  assert.equal(new Set(now.slice(4).map(asks)).size, 1);
  assert.ok(!now[0].isMeshPhysicalMaterial, 'plain surfaces do not pay for lacquer');
  const clear = [new M({ transparent: true }), new P({ transparent: true, clearcoat: 1, map: pic() })].map(alike);
  assert.equal(new Set(clear.map(asks)).size, 1);
  now.forEach((m, i) => {
    const w = kept[i];
    assert.deepEqual(
      [m.color.getHex(), m.roughness, m.metalness, m.emissive.getHex()],
      [w.color, w.roughness, w.metalness, w.emissive],
    );
    assert.ok(Math.abs((m.clearcoat ?? 0) - w.coat) < .001);
    for (const [k, t] of w.own) assert.equal(m[k], t, `${k} replaced`);
  });
  assert.ok(
    alike(new M({ transparent: true })).forceSinglePass,
    'see-through: drawn once, not back and front with a shader each',
  );
  const tinted = new M({ vertexColors: true });
  assert.equal(alike(tinted), tinted);
});
