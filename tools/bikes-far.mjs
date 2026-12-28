// A light version of each two-wheeler for when it is some way off: node tools/bikes-far.mjs
// The full models have 12,000 to 18,000 triangles in up to 30 pieces, each piece with its own picture. Here the colour is taken from
// the pictures into the corners, the pieces of each part become one, and the shape is simplified. Out: public/assets/bikes/far.glb
// with nodes `<kind>_body`, `<kind>_front` and `<kind>_rear` in the same places as in the full model.
import { readFileSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';

const dir = 'public/assets/bikes',
  AIM = { body: 1300, front: 420, rear: 460 };
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const out = new Document(),
  buffer = out.createBuffer(),
  scene = out.createScene(),
  paint = out.createMaterial('paint').setRoughnessFactor(.55).setMetallicFactor(.25).setDoubleSided(true);
const line = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);

for (const kind of Object.keys(JSON.parse(readFileSync(`${dir}/bikes.json`)))) {
  const doc = await io.read(`${dir}/${kind}.glb`),
    pictures = new Map(),
    say = [];
  const look = async (t) => {
    if (!t) return null;
    if (!pictures.has(t)) {
      const { data, info } = await sharp(t.getImage())
        .resize(256, 256, { fit: 'inside' })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      pictures.set(t, { data, w: info.width, h: info.height });
    }
    return pictures.get(t);
  };
  for (const part of ['body', 'front', 'rear']) {
    const node = doc
      .getRoot()
      .listNodes()
      .find((n) => n.getName() === part);
    if (!node) continue;
    const back = new THREE.Matrix4().fromArray(node.getWorldMatrix()).invert(),
      P = [],
      C = [],
      I = [];
    const all = [];
    const walk = (n) => {
      if (n.getMesh()) all.push(n);
      n.listChildren().forEach(walk);
    };
    walk(node);
    for (const n of all) {
      const M = new THREE.Matrix4().multiplyMatrices(back, new THREE.Matrix4().fromArray(n.getWorldMatrix())),
        v = new THREE.Vector3();
      for (const prim of n.getMesh().listPrimitives()) {
        const pos = prim.getAttribute('POSITION'),
          uv = prim.getAttribute('TEXCOORD_0'),
          col = prim.getAttribute('COLOR_0'),
          idx = prim.getIndices(),
          mat = prim.getMaterial(),
          f = mat?.getBaseColorFactor() ?? [1, 1, 1, 1],
          pic = await look(mat?.getBaseColorTexture()),
          metal = await look(mat?.getMetallicRoughnessTexture()),
          bright = mat?.getMetallicFactor() ?? 0,
          first = P.length / 3,
          e = [0, 0, 0, 1],
          q = [0, 0];
        if (f[3] < .3) continue; // clear glass: not seen from there
        for (let i = 0; i < pos.getCount(); i++) {
          pos.getElement(i, e);
          v.set(e[0], e[1], e[2]).applyMatrix4(M);
          P.push(v.x, v.y, v.z);
          let c = [f[0], f[1], f[2]];
          if (pic && uv) {
            uv.getElement(i, q);
            const x = Math.min(pic.w - 1, Math.floor((((q[0] % 1) + 1) % 1) * pic.w)),
              y = Math.min(pic.h - 1, Math.floor((((q[1] % 1) + 1) % 1) * pic.h)),
              k = (y * pic.w + x) * 4;
            c = c.map((a, j) => a * line(pic.data[k + j] / 255));
          }
          {
            let m = bright;
            if (metal && uv) {
              uv.getElement(i, q);
              const x = Math.min(metal.w - 1, Math.floor((((q[0] % 1) + 1) % 1) * metal.w)),
                y = Math.min(metal.h - 1, Math.floor((((q[1] % 1) + 1) % 1) * metal.h));
              m *= metal.data[(y * metal.w + x) * 4 + 2] / 255;
            }
            c = c.map((a) => a * (1 - .62 * m));
          } // chrome mirrors a darker street than its own colour
          if (col) {
            const w = [1, 1, 1, 1];
            col.getElement(i, w);
            c = c.map((a, j) => a * w[j]);
          }
          C.push(...c);
        }
        const n3 = idx ? idx.getCount() : pos.getCount();
        for (let i = 0; i < n3; i++) I.push(first + (idx ? idx.getScalar(i) : i));
      }
    }
    // corners in the same place and of nearly the same colour become one; a black tyre beside a bright rim keeps its own
    const at = new Map(),
      re = new Uint32Array(P.length / 3),
      sum = [];
    for (let i = 0; i < re.length; i++) {
      const k = `${Math.round(P[i * 3] * 700)},${Math.round(P[i * 3 + 1] * 700)},${Math.round(P[i * 3 + 2] * 700)},${[0, 1, 2].map((j) => Math.round(Math.sqrt(C[i * 3 + j]) * 3)).join()}`;
      let j = at.get(k);
      if (j === undefined) {
        j = sum.length;
        at.set(k, j);
        sum.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0, 0, 0, 0]);
      }
      re[i] = j;
      const s = sum[j];
      s[3] += C[i * 3];
      s[4] += C[i * 3 + 1];
      s[5] += C[i * 3 + 2];
      s[6]++;
    }
    const p2 = new Float32Array(sum.flatMap((s) => s.slice(0, 3))),
      c2 = new Float32Array(sum.flatMap((s) => [s[3] / s[6], s[4] / s[6], s[5] / s[6]]));
    let tri = [];
    for (let i = 0; i < I.length; i += 3) {
      const a = re[I[i]],
        b = re[I[i + 1]],
        c = re[I[i + 2]];
      if (a !== b && b !== c && a !== c) tri.push(a, b, c);
    }
    tri = new Uint32Array(tri);
    const want = AIM[part] * 3,
      [small] = MeshoptSimplifier.simplifyWithAttributes(tri, p2, 3, c2, 3, [.12, .12, .12], null, want, 1, [
        'Prune',
        'Permissive',
      ]);
    // its own corners only, and normals from the simplified shape
    const keep = new Map(),
      p3 = [],
      c3 = [];
    const i3 = Array.from(small, (i) => {
      if (!keep.has(i)) {
        keep.set(i, p3.length / 3);
        p3.push(p2[i * 3], p2[i * 3 + 1], p2[i * 3 + 2]);
        c3.push(c2[i * 3], c2[i * 3 + 1], c2[i * 3 + 2], 1);
      }
      return keep.get(i);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p3), 3));
    g.setIndex(i3);
    g.computeVertexNormals();
    const acc = (type, array) => out.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const prim = out
      .createPrimitive()
      .setMaterial(paint)
      .setAttribute('POSITION', acc('VEC3', new Float32Array(p3)))
      .setAttribute('NORMAL', acc('VEC3', g.attributes.normal.array))
      .setAttribute('COLOR_0', acc('VEC4', new Float32Array(c3)))
      .setIndices(acc('SCALAR', new Uint16Array(i3)));
    const t = new THREE.Vector3(),
      r = new THREE.Quaternion(),
      s = new THREE.Vector3();
    new THREE.Matrix4().fromArray(node.getWorldMatrix()).decompose(t, r, s);
    scene.addChild(
      out
        .createNode(`${kind}_${part}`)
        .setMesh(out.createMesh(`${kind}_${part}`).addPrimitive(prim))
        .setTranslation(t.toArray())
        .setRotation(r.toArray())
        .setScale(s.toArray()),
    );
    say.push(`${part} ${tri.length / 3} to ${i3.length / 3}`);
  }
  console.log(kind, say.join(', '));
}
await out.transform(reorder({ encoder: MeshoptEncoder }), quantize());
out.createExtension(EXTMeshoptCompression).setRequired(true);
await io.write(`${dir}/far.glb`, out);
console.log(`${(readFileSync(`${dir}/far.glb`).length / 1024).toFixed(0)} KB`);
