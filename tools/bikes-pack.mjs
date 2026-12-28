// Packs the two-wheelers as the cars and people are packed: node tools/bikes-pack.mjs
// (run last, after bikes.mjs, bikes-paint.mjs and bikes-far.mjs). bikes.mjs writes every corner as 32-bit numbers; here places become
// 14-bit, normals 8-bit, and the lot is compressed. No corner moves by more than 0.14 mm. Packing moves and scales
// each mesh, so a mesh hangs under its named part (body, front, rear) and the part itself stays where render/bikes.js expects it.
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const dir = 'public/assets/bikes';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const kind of Object.keys(JSON.parse(readFileSync(`${dir}/bikes.json`)))) {
  const file = `${dir}/${kind}.glb`,
    was = readFileSync(file).length,
    doc = await io.read(file);
  if (
    doc
      .getRoot()
      .listExtensionsUsed()
      .some((e) => e.extensionName === 'EXT_meshopt_compression')
  ) {
    console.log(kind, 'is packed already');
    continue;
  }
  for (const name of ['body', 'front', 'rear']) {
    const n = doc
        .getRoot()
        .listNodes()
        .find((q) => q.getName() === name),
      m = n?.getMesh();
    if (m) {
      n.setMesh(null);
      n.addChild(doc.createNode(`${name}_mesh`).setMesh(m));
    }
  }
  await doc.transform(
    reorder({ encoder: MeshoptEncoder }),
    quantize({ quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 8 }),
  );
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(file, doc);
  console.log(kind, `${(was / 1024).toFixed(0)} KB -> ${(readFileSync(file).length / 1024).toFixed(0)} KB`);
}
