// Turns the downloaded American cars (docs/ASSETS.md, all CC BY 4.0) into game models: node tools/fleet.mjs [name]
// These models come in named parts (Door_FL, Wheel_RR, Steering_wheel...), so doors, wheels and lamps are found by name.
// Out, like tools/cars.mjs: public/assets/cars/<name>.glb, <name>.webp (colour, alpha = paint), <name>_d.webp, and an entry in cars.json
// that also carries where the lamps, the driver's seat and the steering wheel are.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { axle } from './axle.mjs';

const BASE = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/',
  dir = '.cache/cars-new',
  out = 'public/assets/cars';
mkdirSync(dir, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

/** length in metres; paint: false keeps the colours of the picture (a livery); near: how many triangles close up. */
export const FLEET = {
  cruiser: {
    file: '000-024/61766c1e6e1e4b2b803c174f33433a74',
    length: 5.3,
    paint: false,
    title: "Fairheaven LT '80 Cop Cruiser",
  },
  cab: { file: '000-142/9e8f92a215784f3d8aaaaeab1bef54c4', length: 5.05, paint: false, title: "Canyon '75 Taxi" },
  ambulance: { file: '000-046/2856dd3c61f940909dced9a5c0379484', length: 5.2, paint: false, title: "Shvan '92 Ambulance" },
  sedan: { file: '000-148/8509a7f82665442592627940b7a1cfab', length: 4.9, paint: true, title: "Riverside '88" },
  muscle: { file: '000-071/955edc733c6d44fabc0ad7c246a15896', length: 4.85, paint: true, title: "Phoenix 455 '71" },
  roadster: { file: '000-010/a6840c4f4b4b45ca805d0f76e809f042', length: 4.25, paint: true, title: "Duntov '57" },
  pickup: { file: '000-089/6c48c94be8974dc7a5932f697c0ba68f', length: 4.9, paint: true, title: "Conquer '89 Pickup" },
  scout: { file: '000-110/22015d1863d6455aa31cfd738b972c50', length: 4.3, paint: true, title: "Bokaroo '67" },
  hatch: { file: '000-125/055ff8a21b8d4d279debca089e2fafcd', length: 3.95, paint: false, title: "Ace '11" },
  wagon: { file: '000-124/aa0becb6e854422596cac6b21bf79787', length: 5.2, paint: true, title: "Fairheaven SW '84" },
  boxtruck: { file: '000-119/663a0953c038434a918cb85725c88ffa', length: 5.6, paint: true, title: "LCT 3000 '95" },
};
const DROP = /suspension|engine|transfer|brake(?!light)|badge|numberplate|exhaust|spare_tire|frame_ub|bottom_stuff/i; // hidden underneath, or a maker's mark
const W = 2048,
  H = 1024,
  BIG = 512,
  MID = 256,
  FLAT = 32;
const g2s = (v) => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;

/** Which part a node is: wheel corner, front door side, glass, or body. */
function sortOut(node, mat) {
  const n = node.toLowerCase();
  if (DROP.test(n) || DROP.test(mat)) return { drop: true };
  const corner = /^wheel_?(fl|fr|rl|rr)/i.exec(node)?.[1]?.toLowerCase();
  if (corner) return { wheel: corner };
  const glass = /glass/i.test(mat) && !/light/i.test(mat) && !/light|signal|lamp/i.test(n);
  let door = 0;
  if (/door/.test(n) && !/trunk|cargo|rear_door|_r[lr](_|$)/.test(n)) {
    if (/_fl(_|$)|(^|_)left(_|$)|_innerl_left/.test(n)) door = 1;
    else if (/_fr(_|$)|(^|_)right(_|$)/.test(n)) door = -1;
  }
  return {
    glass,
    door,
    steer: /steering_wheel/.test(n),
    seat: /seat/.test(n),
    head: (/headlight/.test(n) && !/glass/.test(n)) || /headlight.*glass|headlights_glass/.test(n),
    tail: /taillight|stoplight|brakelight|stioplight/.test(n),
  };
}

async function make(name, c) {
  const raw = `${dir}/${c.file.split('/')[1]}.glb`;
  if (!existsSync(raw)) {
    const r = await fetch(`${BASE}${c.file}.glb`, { headers: { 'user-agent': 'asset-check/1.0' } });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
  }
  const doc = await io.read(raw),
    mats = doc.getRoot().listMaterials(),
    tris = [],
    use = new Map();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = new THREE.Matrix4().fromArray(node.getWorldMatrix()),
      N = new THREE.Matrix3().getNormalMatrix(M);
    for (const p of mesh.listPrimitives()) {
      const m = p.getMaterial(),
        what = sortOut(node.getName(), m?.getName() ?? '');
      if (what.drop) continue;
      const P = p.getAttribute('POSITION'),
        Q = p.getAttribute('NORMAL'),
        U = p.getAttribute('TEXCOORD_0'),
        I = p.getIndices(),
        count = I ? I.getCount() : P.getCount();
      for (let t = 0; t < count; t += 3) {
        const tri = { m, ...what, v: [] };
        for (let k = 0; k < 3; k++) {
          const i = I ? I.getScalar(t + k) : t + k,
            q = new THREE.Vector3(...P.getElement(i, [])).applyMatrix4(M),
            no = Q ? new THREE.Vector3(...Q.getElement(i, [])).applyMatrix3(N).normalize() : new THREE.Vector3(0, 1, 0);
          tri.v.push({ q, no, u: U ? U.getElement(i, []) : [.5, .5] });
        }
        tris.push(tri);
        if (!what.glass) use.set(m, (use.get(m) ?? 0) + 1);
      }
    }
  }
  // Nose to +z, wheels on the ground, the driver's (left) side at +x, true length.
  const box = new THREE.Box3();
  for (const t of tris) for (const v of t.v) box.expandByPoint(v.q);
  const size = box.getSize(new THREE.Vector3()),
    along = size.x > size.z ? 'x' : 'z',
    centre = (f) => {
      const b = new THREE.Box3();
      for (const t of tris) if (f(t)) for (const v of t.v) b.expandByPoint(v.q);
      return b.isEmpty() ? null : b.getCenter(new THREE.Vector3());
    };
  const R = new THREE.Matrix4();
  if (along === 'x') R.makeRotationY(Math.PI / 2);
  const head = centre((t) => t.head)?.applyMatrix4(R),
    mid = box.getCenter(new THREE.Vector3()).applyMatrix4(R);
  if (head && head.z < mid.z) R.premultiply(new THREE.Matrix4().makeRotationY(Math.PI));
  for (const t of tris)
    for (const v of t.v) {
      v.q.applyMatrix4(R);
      v.no.transformDirection(R);
    }
  const fl = centre((t) => t.wheel === 'fl') ?? centre((t) => t.door === 1);
  let mirror = false;
  if (fl && fl.x < centre(() => true).x) {
    mirror = true;
    for (const t of tris) {
      for (const v of t.v) {
        v.q.x = -v.q.x;
        v.no.x = -v.no.x;
      }
      t.v.reverse();
    }
  }
  const b2 = new THREE.Box3();
  for (const t of tris) for (const v of t.v) b2.expandByPoint(v.q);
  const s = c.length / (b2.max.z - b2.min.z),
    m2 = b2.getCenter(new THREE.Vector3());
  for (const t of tris) for (const v of t.v) v.q.set((v.q.x - m2.x) * s, (v.q.y - b2.min.y) * s, (v.q.z - m2.z) * s);
  const dims = b2.getSize(new THREE.Vector3()).multiplyScalar(s);

  // The picture: six big squares, then middling ones, then little flat patches for parts without a picture of their own.
  const order = [...use.entries()]
      .filter(([m]) => m?.getBaseColorTexture())
      .sort((a, b) => b[1] - a[1])
      .map(([m]) => m),
    slot = new Map();
  const MIDS = [
    [1024, 512],
    [1280, 512],
    [1024, 768],
    [1280, 768],
    [1536, 512],
    [1792, 512],
  ];
  order.forEach((m, k) => {
    if (k < 6) slot.set(m, [(k % 4) * BIG, (k >> 2) * BIG, BIG, BIG]);
    else if (k < 12) slot.set(m, [...MIDS[k - 6], MID, MID]);
    else slot.set(m, null);
  });
  for (const [m, v] of [...slot]) if (!v) slot.delete(m); // past twelve pictures, a part is drawn in its average colour
  let flats = 0;
  const PAINTED = (m) =>
    c.paint && /body/i.test(m?.getName() ?? '') && !m.getBaseColorTexture() && !/bottom|ucb/i.test(m.getName());
  for (const m of use.keys())
    if (!slot.has(m)) {
      const k = flats++;
      slot.set(m, [1536 + (k % 16) * FLAT, 768 + (k >> 4) * FLAT, FLAT, FLAT, true]);
    }
  if (flats > 128) throw new Error(`${name}: too many flat parts`);
  for (const t of tris) {
    if (t.glass) {
      for (const v of t.v) v.u = [0, 0];
      continue;
    }
    const [x, y, w, h, flat] = slot.get(t.m);
    if (flat) {
      for (const v of t.v) v.u = [(x + w / 2) / W, (y + h / 2) / H];
      continue;
    }
    const fu = Math.floor(Math.min(...t.v.map((v) => v.u[0])) + 1e-4),
      fv = Math.floor(Math.min(...t.v.map((v) => v.u[1])) + 1e-4);
    for (const v of t.v)
      v.u = [
        (x + .5 + Math.min(1, Math.max(0, v.u[0] - fu)) * (w - 1)) / W,
        (y + .5 + Math.min(1, Math.max(0, v.u[1] - fv)) * (h - 1)) / H,
      ];
  }
  const C = Buffer.alloc(W * H * 4),
    D = Buffer.alloc(W * H * 4);
  for (let k = 0; k < W * H; k++) {
    D[k * 4] = D[k * 4 + 1] = 128;
    D[k * 4 + 2] = 200;
  }
  const px = async (t, w, h) =>
    t ? sharp(Buffer.from(t.getImage())).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer() : null;
  let shade = .5;
  for (const [m, [x, y, w, h, flat]] of slot) {
    const f = m?.getBaseColorFactor() ?? [.5, .5, .5, 1],
      col = flat ? null : await px(m.getBaseColorTexture(), w, h),
      nor = flat ? null : await px(m.getNormalTexture(), w, h),
      mr = flat ? null : await px(m.getMetallicRoughnessTexture(), w, h),
      paint = PAINTED(m);
    const rough = m?.getRoughnessFactor() ?? .6,
      metal = m?.getMetallicFactor() ?? 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const a = (j * w + i) * 4,
          b = ((y + j) * W + x + i) * 4,
          q = paint
            ? [200, 200, 200]
            : col
              ? [0, 1, 2].map((n) => col[a + n] * Math.min(1, g2s(f[n]) / 255 + (f[n] > .99 ? 0 : 0)))
              : [0, 1, 2].map((n) => g2s(f[n]));
        for (let n = 0; n < 3; n++) C[b + n] = Math.round(q[n]);
        C[b + 3] = paint ? 255 : 0;
        if (nor) {
          D[b] = nor[a];
          D[b + 1] = nor[a + 1];
        }
        D[b + 2] = paint ? 60 : Math.max(14, Math.min(255, (mr ? mr[a + 1] : 255) * rough));
        D[b + 3] = paint ? 40 : Math.min(255, (mr ? mr[a + 2] : rough < .35 ? 200 : 0) * metal);
      }
    if (paint) shade = lum(...[200, 200, 200].map((v) => (v / 255) ** 2.2));
  }

  // Wheels: one, centred, and where the four are.
  const wheels = [],
    corners = ['fl', 'rl', 'fr', 'rr'];
  for (const k of corners) {
    const b = new THREE.Box3();
    for (const t of tris) if (t.wheel === k) for (const v of t.v) b.expandByPoint(v.q);
    if (!b.isEmpty()) {
      const cc = b.getCenter(new THREE.Vector3()),
        sz = b.getSize(new THREE.Vector3());
      wheels.push({ k, x: cc.x, y: cc.y, z: cc.z, r: sz.y / 2 });
    }
  }
  if (wheels.length !== 4) throw new Error(`${name}: ${wheels.length} wheels`);
  // Several of these models were posed with the front wheels steered (20-30 degrees). The game turns one wheel about its own
  // axle and steers it itself, so the wheel kept must have its axle along x: find the axle (the direction the tyre is thinnest
  // in) and turn the wheel square before it is stored.
  const W0 = wheels.find((w) => w.k === 'fl'),
    at = new THREE.Vector3(W0.x, W0.y, W0.z),
    front = tris.filter((t) => t.wheel === 'fl'),
    ax = axle(front.flatMap((t) => t.v.map((v) => v.q))),
    square = new THREE.Quaternion().setFromUnitVectors(ax.x < 0 ? ax.negate() : ax, new THREE.Vector3(1, 0, 0));
  const wheel = front.map((t) => ({
    ...t,
    v: t.v.map((v) => ({ ...v, q: v.q.clone().sub(at).applyQuaternion(square), no: v.no.clone().applyQuaternion(square) })),
  }));
  const turned = THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(square.w))));
  if (turned > .5) console.log(`${name}: front wheel turned ${turned.toFixed(1)} degrees square`);
  const body = tris.filter((t) => !t.wheel && !t.glass),
    glass = tris.filter((t) => !t.wheel && t.glass);

  // Into a model.
  const d2 = new Document(),
    buf = d2.createBuffer(),
    scene = d2.createScene(),
    acc = (type, a) => d2.createAccessor().setType(type).setArray(a).setBuffer(buf),
    count = {};
  const key = (v) =>
    `${v.q.x.toFixed(4)},${v.q.y.toFixed(4)},${v.q.z.toFixed(4)},${v.no.toArray().map((x) => x.toFixed(2))},${v.u.map((x) => x.toFixed(5))}`;
  for (const [part, list, near, far] of [
    ['body', body, 9000, .1],
    ['glass', glass, 0, 0],
    ['wheel', wheel, 900, .25],
  ]) {
    const at = new Map(),
      P = [],
      N = [],
      U = [];
    let I = [];
    for (const t of list)
      for (const v of t.v) {
        const k = key(v);
        let i = at.get(k);
        if (i === undefined) {
          at.set(k, (i = P.length / 3));
          P.push(...v.q.toArray());
          N.push(...v.no.toArray());
          U.push(...v.u);
        }
        I.push(i);
      }
    const n = P.length / 3,
      A = {
        POSITION: acc('VEC3', new Float32Array(P)),
        NORMAL: acc('VEC3', new Float32Array(N)),
        TEXCOORD_0: acc('VEC2', new Float32Array(U)),
      };
    const put = (nm, idx) => {
      if (!idx.length) idx = [0, 0, 0];
      const p = d2.createPrimitive().setIndices(acc('SCALAR', n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)));
      for (const [k, a] of Object.entries(A)) p.setAttribute(k, a);
      scene.addChild(d2.createNode(nm).setMesh(d2.createMesh(nm).addPrimitive(p)));
      count[nm] = idx.length / 3;
    };
    const fewer = (idx, target, err) =>
      idx.length
        ? [
            ...MeshoptSimplifier.simplify(new Uint32Array(idx), new Float32Array(P), 3, Math.floor(target / 3) * 3, err, [
              'LockBorder',
            ])[0],
          ]
        : [];
    const door = list.map((t) => t.door ?? 0),
      keep = (d) => I.filter((_, k) => door[Math.floor(k / 3)] === d);
    if (near && I.length / 3 > near) {
      const parts = [0, 1, -1].map((d) => keep(d)),
        total = I.length / 3;
      I = [];
      const kept = new Map();
      parts.forEach((idx, j) => {
        const q = fewer(idx, (idx.length * near) / total, .004);
        kept.set([0, 1, -1][j], q);
        I.push(...q);
      });
      door.length = 0;
      for (const [d, q] of kept) for (let k = 0; k < q.length / 3; k++) door.push(d);
    }
    put(part, I);
    if (part !== 'wheel')
      for (const [nm, d] of [
        ['', 0],
        ['_left', 1],
        ['_right', -1],
      ])
        put(
          `${part}_open${nm}`,
          I.filter((_, k) => door[Math.floor(k / 3)] === d),
        );
    if (far) {
      const attr = new Float32Array(n * 5);
      for (let i = 0; i < n; i++) {
        attr.set(N.slice(i * 3, i * 3 + 3), i * 5);
        attr.set(U.slice(i * 2, i * 2 + 2), i * 5 + 3);
      }
      put(`${part}_far`, [
        ...MeshoptSimplifier.simplifyWithAttributes(
          new Uint32Array(I),
          new Float32Array(P),
          3,
          attr,
          5,
          [.3, .3, .3, .6, .6],
          null,
          Math.floor((I.length * far) / 3) * 3,
          .08,
          ['Permissive'],
        )[0],
      ]);
    }
  }
  await d2.transform(quantize({ quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 8, quantizationVolume: 'scene' }));
  d2.createExtension(KHRMeshQuantization).setRequired(true);
  d2.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(`${out}/${name}.glb`, d2);
  // Shrunk colour and alpha apart: sharp would otherwise multiply the colour by the alpha first, and the parts with no paint would go black.
  const shrink = async (B, w, h) => {
    const raw = { raw: { width: W, height: H, channels: 4 } },
      rgb = await sharp(await sharp(B, raw).removeAlpha().raw().toBuffer(), { raw: { width: W, height: H, channels: 3 } })
        .resize(w, h)
        .raw()
        .toBuffer(), // two steps: sharp shrinks before it drops the alpha
      a = await sharp(B, raw).extractChannel(3).resize(w, h).raw().toBuffer();
    const o = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      o[i * 4] = rgb[i * 3];
      o[i * 4 + 1] = rgb[i * 3 + 1];
      o[i * 4 + 2] = rgb[i * 3 + 2];
      o[i * 4 + 3] = a[i];
    }
    return sharp(o, { raw: { width: w, height: h, channels: 4 } });
  };
  await (
    await shrink(C, W / 2, H / 2)
  )
    .webp({ quality: 86, alphaQuality: 85, effort: 5, exact: true, smartSubsample: true })
    .toFile(`${out}/${name}.webp`);
  await (
    await shrink(D, W / 4, H / 4)
  )
    .webp({ quality: 82, alphaQuality: 80, effort: 5, exact: true })
    .toFile(`${out}/${name}_d.webp`);
  await sharp(C, { raw: { width: W, height: H, channels: 4 } })
    .removeAlpha()
    .png()
    .toFile(`${dir}/${name}_flat.png`);

  // Where things are, for the drawing code: lamps, seat, steering wheel, hinge.
  const spot = (f) => {
    const b = new THREE.Box3();
    for (const t of tris) if (f(t)) for (const v of t.v) b.expandByPoint(v.q);
    return b.isEmpty() ? null : b;
  };
  const hb = spot((t) => t.head && t.v[0].q.x > 0) ?? spot((t) => t.head),
    tb = spot((t) => t.tail && t.v[0].q.x > 0) ?? spot((t) => t.tail),
    sb = spot((t) => t.steer),
    lb = spot((t) => t.door === 1);
  const hc = hb ? hb.getCenter(new THREE.Vector3()) : new THREE.Vector3(.65, .8, dims.z / 2 - .1),
    tc = tb ? tb.getCenter(new THREE.Vector3()) : new THREE.Vector3(.7, .8, -dims.z / 2 + .1);
  const sc = sb ? sb.getCenter(new THREE.Vector3()) : new THREE.Vector3(.36, dims.y * .56, lb.max.z - .5),
    sr = sb ? Math.max(...sb.getSize(new THREE.Vector3()).toArray()) / 2 : .19,
    r3 = (v) => +v.toFixed(3); // no steering wheel modelled: where one would be
  const seat = [sc.x, sc.y - .36, sc.z - .45],
    floor = sc.y - .63;
  return {
    hinge: [r3(lb.max.x), r3(lb.max.z)],
    size: dims.toArray().map(r3),
    wheels: wheels.map((w) => [w.x, w.y, w.z, w.r].map(r3)),
    triangles: count,
    mirror,
    kind: {
      head: [r3(Math.abs(hc.x)), r3(hc.y), r3(hb ? hb.max.z : hc.z)],
      tail: [r3(Math.abs(tc.x)), r3(tc.y), r3(tb ? tb.min.z : tc.z)],
      seat: seat.map(r3),
      wheel: [r3(sc.x), r3(sc.y), r3(sc.z), r3(Math.min(.21, Math.max(.17, sr)))],
      floor: r3(Math.max(.25, floor)),
      shade: r3(shade),
      paint: c.paint,
    },
  };
}

const only = process.argv[2],
  facts = JSON.parse(readFileSync(`${out}/cars.json`, 'utf8'));
for (const [name, c] of Object.entries(FLEET)) {
  if (only && only !== name) continue;
  try {
    facts[name] = await make(name, c);
    console.log(name, JSON.stringify({ ...facts[name], triangles: undefined }), facts[name].triangles.body, 'tris');
  } catch (e) {
    console.log(name, 'FAILED', e.stack);
  }
}
writeFileSync(`${out}/cars.json`, JSON.stringify(facts));
