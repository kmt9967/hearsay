// Turns the downloaded two-wheelers (docs/ASSETS.md, all CC BY 4.0) into game models: node tools/bikes.mjs [name]
// Most come as one merged mesh, so the wheels are found by shape: a round, thin piece standing on the ground near either end is a
// tyre, and every piece that lies wholly inside that tyre's disc (rim, spokes, brake disc) turns with it. Each model is turned so it
// faces +z with y up and scaled to its real length. Out: public/assets/bikes/<name>.glb with three meshes, `body`, `front` and
// `rear` (the wheels centred on their hubs), and an entry in bikes.json with the hubs, the wheel sizes, and where the rider sits,
// holds the bars and puts their feet.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, simplify, weld, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const BASE = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/',
  src = '.cache/bikes-src',
  out = 'public/assets/bikes';
mkdirSync(src, { recursive: true });
mkdirSync(out, { recursive: true });
/** turn: [x, y, z] Euler degrees that bring the model to +z forward, y up. length in metres. motor: an engine; else pedals. */
export const BIKES = {
  roadbike: {
    file: '000-054/fab401e6e0a14c88a3f3bc994627e313',
    turn: [0, 0, 0],
    length: 2.1,
    motor: true,
    title: 'Motorcycle',
    author: 'Jenna-W',
  },
  scooter: {
    file: '000-143/fe75689a108744b7acf5003d677d4c8e',
    turn: [0, -90, 0],
    length: 1.8,
    motor: true,
    title: 'Vintage scooter (renamed; the original title names a maker)',
    author: 'Tomasoo',
  },
  bicycle: {
    file: '000-019/e559f6bccecf44a2b73e1da8ffce6b66',
    turn: [0, -90, 0],
    length: 1.78,
    motor: false,
    title: 'bicycle',
    author: 'CvO',
  },
  mountain: {
    file: '000-059/605ad79beee1414da64f7f012a394610',
    turn: [0, 180, 0],
    length: 1.85,
    motor: false,
    title: 'Mountain Bike',
    author: 'sflyds',
  },
  sport: {
    file: '000-112/f121301624174b179ca4d50158797b03',
    turn: [0, 0, 0],
    length: 2.14,
    motor: true,
    title: '1970 super sport (renamed; the original title names a maker)',
    author: 'Alex.Ka.',
  },
  chopper: {
    file: '000-013/a38557914e324e418a407071eaedf6ec',
    turn: [0, 0, 0],
    length: 2.4,
    motor: true,
    title: '1990 cruiser (renamed; the original title names a maker)',
    author: 'alpha_0816',
  },
};
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** Pieces of a mesh that share corners (corners at the same place count as shared), as lists of triangle numbers. */
function pieces(tris) {
  const key = (v) => `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`,
    up = new Map(),
    parent = tris.map((_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  tris.forEach((t, i) => {
    for (const v of t.q) {
      const k = key(v);
      if (up.has(k)) {
        const a = find(i),
          b = find(up.get(k));
        if (a !== b) parent[a] = b;
      } else up.set(k, i);
    }
  });
  const groups = new Map();
  tris.forEach((_, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(i);
  });
  return [...groups.values()].map((list) => {
    const b = new THREE.Box3();
    for (const i of list) for (const v of tris[i].q) b.expandByPoint(v);
    return { list, b };
  });
}

async function make(name, c) {
  const raw = `${src}/${c.file.split('/')[1]}.glb`;
  if (!existsSync(raw)) {
    const r = await fetch(`${BASE}${c.file}.glb`);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
  }
  const doc = await io.read(raw),
    root = doc.getRoot(),
    R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...c.turn.map((d) => (d * Math.PI) / 180), 'YXZ'));
  // every triangle in the model's own frame, with what it needs to be rebuilt
  const tris = [];
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = new THREE.Matrix4().fromArray(node.getWorldMatrix()).premultiply(R),
      N = new THREE.Matrix3().getNormalMatrix(M);
    for (const p of mesh.listPrimitives()) {
      if (p.getMode() !== 4) continue;
      const P = p.getAttribute('POSITION'),
        Q = p.getAttribute('NORMAL'),
        U = p.getAttribute('TEXCOORD_0'),
        I = p.getIndices(),
        n = I ? I.getCount() : P.getCount();
      for (let t = 0; t + 2 < n; t += 3) {
        const tri = { m: p.getMaterial(), q: [], no: [], uv: [] };
        for (let k = 0; k < 3; k++) {
          const i = I ? I.getScalar(t + k) : t + k;
          tri.q.push(new THREE.Vector3(...P.getElement(i, [])).applyMatrix4(M));
          tri.no.push(Q ? new THREE.Vector3(...Q.getElement(i, [])).applyMatrix3(N).normalize() : null);
          tri.uv.push(U ? U.getElement(i, []) : [0, 0]);
        }
        tris.push(tri);
      }
    }
  }
  // to real size, standing on y = 0, centred in x and z
  const box = new THREE.Box3();
  for (const t of tris) for (const v of t.q) box.expandByPoint(v);
  const s = c.length / (box.max.z - box.min.z),
    mid = box.getCenter(new THREE.Vector3());
  for (const t of tris) for (const v of t.q) v.set((v.x - mid.x) * s, (v.y - box.min.y) * s, (v.z - mid.z) * s);
  for (const t of tris)
    if (!t.no[0]) {
      const n = new THREE.Vector3().subVectors(t.q[1], t.q[0]).cross(new THREE.Vector3().subVectors(t.q[2], t.q[0])).normalize();
      t.no = [n, n, n];
    }
  // the tyres: round, thin across, standing on the ground, one in each half
  const all = pieces(tris),
    size = (b) => b.getSize(new THREE.Vector3()),
    L = c.length;
  const tyre = (front) =>
    all
      .filter(({ b }) => {
        const d = size(b);
        return (
          d.y > .22 * L &&
          Math.abs(d.y - d.z) < .16 * d.y &&
          d.x < .45 * d.y &&
          b.min.y < .03 * L &&
          (front ? b.min.z > -.1 * L : b.max.z < .1 * L)
        );
      })
      .sort((a, b) => size(b.b).y - size(a.b).y)[0];
  // a tyre made of several pieces (tread in strips): everything in that half whose material is called a tyre or a wheel
  const named = (front) => {
    const b = new THREE.Box3();
    tris.forEach((t) => {
      if (/tire|tyre|wheel|whell|band|reifen/i.test(t.m?.getName() ?? '') && t.q.every((v) => (front ? v.z > 0 : v.z < 0)))
        for (const v of t.q) b.expandByPoint(v);
    });
    return b.isEmpty() ? null : { b };
  };
  const hubs = [tyre(true) ?? named(true), tyre(false) ?? named(false)].map((p) => {
    if (!p) throw new Error(`${name}: no tyre found`);
    const m = p.b.getCenter(new THREE.Vector3()),
      d = size(p.b);
    return { x: m.x, y: m.y, z: m.z, r: (d.y + d.z) / 4, w: d.x };
  });
  const inDisc = (h, v) => Math.abs(v.x - h.x) < Math.max(.09, h.w * .75) && Math.hypot(v.y - h.y, v.z - h.z) < h.r * 1.03;
  const part = new Array(tris.length).fill('body');
  for (const p of all)
    for (const [k, h] of [
      ['front', hubs[0]],
      ['rear', hubs[1]],
    ])
      if (p.list.every((i) => tris[i].q.every((v) => inDisc(h, v)))) for (const i of p.list) part[i] = k;
  // where a rider goes: the seat is the top of the body between the wheels' middle and the back hub; the bars are the highest
  // points in front of the middle; the feet go low, a little ahead of the seat.
  const body = tris.filter((_, i) => part[i] === 'body'),
    wb = hubs[0].z - hubs[1].z;
  let seat = { y: 0, z: 0 };
  for (const t of body)
    for (const v of t.q)
      if (v.z > hubs[1].z + wb * .2 && v.z < hubs[1].z + wb * .55 && Math.abs(v.x) < .12 && v.y > seat.y)
        seat = { y: v.y, z: v.z };
  let top = 0;
  for (const t of body) for (const v of t.q) if (v.z > hubs[0].z - wb * .45 && v.z < hubs[0].z + .1) top = Math.max(top, v.y);
  let bar = { x: 0, y: 0, z: 0 };
  for (const t of body)
    for (const v of t.q)
      if (v.z > hubs[0].z - wb * .5 && v.y > top - .12 && Math.abs(v.x) > bar.x) bar = { x: Math.abs(v.x), y: v.y, z: v.z };
  const feet = c.motor
    ? { x: .2, y: Math.max(.3, hubs[1].r * .95), z: hubs[1].z + wb * .45 }
    : { x: .14, y: hubs[1].r * .95, z: hubs[1].z + wb * .58 };
  // rebuild: three meshes, wheels about their hubs
  for (const n of root.listNodes()) n.setMesh(null);
  for (const sc of root.listScenes()) for (const n of sc.listChildren()) sc.removeChild(n);
  const scene = root.listScenes()[0] ?? doc.createScene(),
    buffer = root.listBuffers()[0] ?? doc.createBuffer();
  for (const k of ['body', 'front', 'rear']) {
    const at = k === 'body' ? { x: 0, y: 0, z: 0 } : hubs[k === 'front' ? 0 : 1],
      mesh = doc.createMesh(k),
      byMat = new Map();
    tris.forEach((t, i) => {
      if (part[i] !== k) return;
      if (!byMat.has(t.m)) byMat.set(t.m, []);
      byMat.get(t.m).push(t);
    });
    for (const [m, list] of byMat) {
      const P = new Float32Array(list.length * 9),
        Nn = new Float32Array(list.length * 9),
        U = new Float32Array(list.length * 6);
      list.forEach((t, j) => {
        for (let k2 = 0; k2 < 3; k2++) {
          const v = t.q[k2],
            o = j * 3 + k2;
          P.set([v.x - at.x, v.y - at.y, v.z - at.z], o * 3);
          Nn.set([t.no[k2].x, t.no[k2].y, t.no[k2].z], o * 3);
          U.set(t.uv[k2], o * 2);
        }
      });
      const prim = doc
        .createPrimitive()
        .setMaterial(m)
        .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(buffer))
        .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(Nn).setBuffer(buffer))
        .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(U).setBuffer(buffer));
      mesh.addPrimitive(prim);
    }
    scene.addChild(doc.createNode(k).setMesh(mesh).setTranslation([at.x, at.y, at.z]));
  }
  const count = (k) => part.filter((p) => p === k).length;
  await doc.transform(
    prune(),
    dedup(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, 14000 / tris.length), error: .01 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512] }),
    prune(),
  );
  await io.write(`${out}/${name}.glb`, doc);
  const r3 = (x) => +x.toFixed(3);
  return {
    title: c.title,
    author: c.author,
    uid: c.file.split('/')[1],
    motor: c.motor,
    length: L,
    wheelbase: r3(wb),
    hubs: hubs.map((h) => [r3(h.x), r3(h.y), r3(h.z), r3(h.r)]),
    seat: [0, r3(seat.y), r3(seat.z)],
    bars: [r3(bar.x), r3(bar.y), r3(bar.z)],
    feet: [feet.x, r3(feet.y), r3(feet.z)],
    triangles: { body: count('body'), front: count('front'), rear: count('rear') },
  };
}

const only = process.argv[2],
  list = existsSync(`${out}/bikes.json`) ? JSON.parse(readFileSync(`${out}/bikes.json`, 'utf8')) : {};
for (const [name, c] of Object.entries(BIKES)) {
  if (only && only !== name) continue;
  try {
    list[name] = await make(name, c);
    console.log(name, JSON.stringify(list[name]));
  } catch (e) {
    console.log(name, 'FAILED', e.message);
  }
}
writeFileSync(`${out}/bikes.json`, JSON.stringify(list, null, 1));
