// The mountain bike's model comes without colours. This paints it piece by piece, into the corners: node tools/bikes-paint.mjs
// (run after bikes.mjs, before bikes-far.mjs). Frame and rear triangle blue, fork legs silver, bars, saddle, links and tyres black.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const file = 'public/assets/bikes/mountain.glb';
const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }),
  doc = await io.read(file);
const rgb = (hex) => new THREE.Color(hex).toArray(),
  FRAME = rgb('#1d5c8c'),
  BLACK = rgb('#17181a'),
  RUBBER = rgb('#141414'),
  SILVER = rgb('#8d9297'),
  SPRING = rgb('#c4571d'),
  HUB = rgb('#2a2c2f');
/** Which piece of the body is it, by the box it fills (metres; y up, z forward)? */
const body = (b) =>
  b.max.z > .5 && b.max.y < .75
    ? SILVER
    : b.max.y > .95 && b.min.z > .1
      ? BLACK
      : b.max.y > .95
        ? BLACK
        : b.min.y > .6 && b.max.y < .76 && b.min.z > -.1
          ? SPRING
          : b.max.z - b.min.z > .3
            ? FRAME
            : BLACK;
for (const node of doc.getRoot().listNodes()) {
  if (!node.getMesh()) continue;
  const M = new THREE.Matrix4().fromArray(node.getWorldMatrix());
  for (const prim of node.getMesh().listPrimitives()) {
    const P = prim.getAttribute('POSITION'),
      I = prim.getIndices(),
      up = Array.from({ length: P.getCount() }, (_, i) => i),
      find = (i) => {
        while (up[i] !== i) i = up[i] = up[up[i]];
        return i;
      },
      e = [0, 0, 0],
      V = [],
      at = new Map();
    for (let i = 0; i < P.getCount(); i++) {
      P.getElement(i, e);
      V.push(new THREE.Vector3(...e).applyMatrix4(M));
      const k = V[i]
        .toArray()
        .map((x) => Math.round(x * 2000))
        .join();
      if (at.has(k)) up[find(i)] = find(at.get(k));
      else at.set(k, i);
    }
    for (let i = 0; i < I.getCount(); i += 3) {
      const a = find(I.getScalar(i));
      up[find(I.getScalar(i + 1))] = a;
      up[find(I.getScalar(i + 2))] = find(a);
    }
    const box = new Map(),
      whole = new THREE.Box3();
    V.forEach((v, i) => {
      const r = find(i);
      (box.get(r) ?? box.set(r, new THREE.Box3()).get(r)).expandByPoint(v);
      whole.expandByPoint(v);
    });
    const hub = whole.getCenter(new THREE.Vector3()),
      R = (whole.max.y - whole.min.y) / 2,
      wheel = (v) => {
        const r = Math.hypot(v.y - hub.y, v.z - hub.z) / R;
        return r > .87 ? RUBBER : r < .2 ? HUB : SILVER;
      };
    prim.setAttribute(
      'COLOR_0',
      doc
        .createAccessor()
        .setType('VEC4')
        .setNormalized(true)
        .setArray(
          new Uint8Array(
            V.flatMap((v, i) =>
              [...(node.getName() === 'body' ? body(box.get(find(i))) : wheel(v)), 1].map((c) => Math.round(c * 255)),
            ),
          ),
        )
        .setBuffer(doc.getRoot().listBuffers()[0]),
    );
    prim.getMaterial().setRoughnessFactor(.5).setMetallicFactor(.1);
  }
}
await io.write(file, doc);
console.log('painted', file);
