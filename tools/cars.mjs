// Turns three downloaded cars into game models: node tools/cars.mjs. Sources and licences: docs/ASSETS.md.
// Out: public/assets/cars/<name>.glb (body, far body, glass, wheel), <name>.webp (colour; alpha marks the painted parts), <name>_d.webp (red, green: bumps, blue: roughness, alpha: metal), cars.json.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const BASE = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/',
  dir = '.cache/cars',
  out = 'public/assets/cars';
mkdirSync(dir, { recursive: true });
mkdirSync(out, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
// The finished picture: a big square on the left, two smaller ones above each other on the right, and plain patches in the corner of the lower one.
const W = 1536,
  H = 1024,
  SPOT = { main: [0, 0, 1024, 1024], top: [1024, 0, 512, 512], low: [1024, 512, 256, 256], side: [1280, 512, 256, 256] },
  PATCH = (k) => [1024 + (k % 8) * 64, 800 + (k >> 3) * 64, 64, 64];
const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
const CARS = {
  saloon: {
    file: '000-000/12c336887d8d4abd908a464fc656cdfd',
    length: 4.6,
    turn: 0,
    glass: /^GlassCar$/,
    spots: { lambert2: 'main', GlassCar: 'main' },
    flat: { mirror: ['#dfe3e6', .12, 1], lamp: ['#e9e4d2', .1, .3], Glass: ['#cfd6da', .06, .4] },
    painted: (r, g, b) => Math.max(0, Math.min(1, (r - Math.max(g, b) * 1.9 - 18) / 30)) * (r > 78 ? 1 : 0),
    drop: [],
  },
  limousine: {
    file: '000-018/2935f8faa5f64ce4a3bd65af0f925c21',
    length: 5.3,
    turn: 0,
    glass: /^Glass$/,
    spots: { Body: 'main', Interior: 'top', Glass: 'main' },
    flat: {},
    painted: (r, g, b, x, y) => (x < 615 && lum(r, g, b) < 92 ? Math.min(1, (92 - lum(r, g, b)) / 30) : 0),
    drop: [],
  },
  van: {
    file: '000-053/a350a422d200485ea57778dc42139edc',
    length: 4.4,
    turn: Math.PI / 2,
    glass: /^glass$/,
    spots: { body: 'main', light: 'main', chrome: 'main', rims: 'top', tire: 'low', Material_361: 'side', glass: 'main' },
    flat: { chrome: ['#c9cdd0', .18, 1], void: ['#0c0c0d', .9, 0] },
    painted: (r, g, b, x, y) => {
      const l = lum(r, g, b),
        s = Math.max(r, g, b) - Math.min(r, g, b);
      return s < 16 && l > 95 ? Math.min(1, (l - 95) / 40) : 0;
    },
    drop: ['Material_362'],
  },
};
// Real number plates, emblems and makers' names do not belong in Saltmarrow: [x, y, width, height, colour, lean], painted over before packing.
const COVER = {
  saloon: [
    [639, 40, 14, 68, '#c9c3ae'],
    [820, 235, 20, 23, '#9db5b9'],
    [263, 441, 21, 22, '#8d7758'],
    [38, 494, 70, 12, '#760000'],
  ],
  limousine: [
    [762, 662, 184, 44, '#cbc5b0'],
    [499, 196, 8, 62, '#272727', .147],
    [102, 208, 9, 58, '#272727', -.163],
  ],
};
// The front doors, cut out along their gaps so they can open: [z, y] round the edge, and how far out from the middle the skin begins.
const DOOR = {
  saloon: {
    skin: .56,
    edge: [
      [.76, .36],
      [.76, 1.06],
      [.44, 1.455],
      [-.1, 1.465],
      [-.1, .36],
    ],
  },
  limousine: {
    skin: .56,
    edge: [
      [1.23, .33],
      [1.23, .85],
      [1.12, .97],
      [.87, 1.31],
      [.243, 1.31],
      [.243, .33],
    ],
  },
  van: {
    skin: .7,
    edge: [
      [1.734, .766],
      [1.59, 1.44],
      [1.436, 1.913],
      [.667, 1.92],
      [.667, .894],
      [1.173, .894],
      [1.36, .836],
      [1.446, .718],
      [1.558, .683],
    ],
  },
};
const within = (edge, z, y) => {
  let hit = false;
  edge.forEach(([z1, y1], k) => {
    const [z2, y2] = edge[(k + 1) % edge.length];
    if (y1 > y !== y2 > y && z < ((z2 - z1) * (y - y1)) / (y2 - y1) + z1) hit = !hit;
  });
  return hit;
};
/** Splits triangles wherever a door edge crosses them and says which door each belongs to: 1 left, -1 right, 0 neither. */
function cutDoors(list, { skin, edge }) {
  const out = [],
    mix = (a, b, f) => ({
      q: a.q.clone().lerp(b.q, f),
      no: a.no.clone().lerp(b.no, f).normalize(),
      u: [a.u[0] + (b.u[0] - a.u[0]) * f, a.u[1] + (b.u[1] - a.u[1]) * f],
    }),
    mid = (t, n) => (t.v[0].q[n] + t.v[1].q[n] + t.v[2].q[n]) / 3;
  for (const t of list) {
    let parts = [t];
    if (Math.max(...t.v.map((v) => Math.abs(v.q.x))) > skin)
      for (let k = 0; k < edge.length; k++) {
        const [z1, y1] = edge[k],
          [z2, y2] = edge[(k + 1) % edge.length],
          next = [];
        for (const p of parts) {
          const Z = p.v.map((v) => v.q.z),
            Y = p.v.map((v) => v.q.y);
          if (
            Math.max(...Z) < Math.min(z1, z2) - .002 ||
            Math.min(...Z) > Math.max(z1, z2) + .002 ||
            Math.max(...Y) < Math.min(y1, y2) - .002 ||
            Math.min(...Y) > Math.max(y1, y2) + .002
          ) {
            next.push(p);
            continue;
          }
          const L = Math.hypot(z2 - z1, y2 - y1),
            d = p.v.map((v) => ((v.q.z - z1) * (y2 - y1) - (v.q.y - y1) * (z2 - z1)) / L);
          if (d.every((x) => x > -.002) || d.every((x) => x < .002)) {
            next.push(p);
            continue;
          }
          for (const side of [1, -1]) {
            const poly = [];
            for (let i = 0; i < 3; i++) {
              const j = (i + 1) % 3,
                a = d[i] * side,
                b = d[j] * side;
              if (a >= 0) poly.push(p.v[i]);
              if (a * b < 0) poly.push(a > 0 ? mix(p.v[i], p.v[j], a / (a - b)) : mix(p.v[j], p.v[i], b / (b - a)));
            }
            for (let i = 2; i < poly.length; i++) next.push({ mat: p.mat, v: [poly[0], poly[i - 1], poly[i]] });
          }
        }
        parts = next;
      }
    for (const p of parts) {
      const x = mid(p, 'x');
      p.door = Math.abs(x) > skin && within(edge, mid(p, 'z'), mid(p, 'y')) ? Math.sign(x) : 0;
      out.push(p);
    }
  }
  return out;
}
const facts = {};
for (const [name, c] of Object.entries(CARS)) {
  const raw = `${dir}/${c.file.split('/')[1]}.glb`;
  if (!existsSync(raw)) {
    const r = await fetch(`${BASE}${c.file}.glb`);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
  }
  const doc = await io.read(raw),
    tris = [],
    clean = (m) => (m?.getName() ?? '').replace(/[^\w]+/g, '_'),
    flats = Object.keys(c.flat);
  for (const n of doc.getRoot().listNodes())
    if (n.getMesh())
      for (const p of n.getMesh().listPrimitives()) {
        const mat = clean(p.getMaterial());
        if (c.drop.some((d) => mat.startsWith(d))) continue;
        const M = new THREE.Matrix4().fromArray(n.getWorldMatrix()),
          N = new THREE.Matrix3().getNormalMatrix(M),
          P = p.getAttribute('POSITION'),
          Q = p.getAttribute('NORMAL'),
          U = p.getAttribute('TEXCOORD_0'),
          I = p.getIndices(),
          count = I ? I.getCount() : P.getCount(),
          spot = flats.includes(mat)
            ? PATCH(flats.indexOf(mat))
            : SPOT[c.spots[mat] ?? Object.entries(c.spots).find(([k]) => mat.startsWith(k))?.[1]];
        if (!spot) throw new Error(`${name}: no place for ${mat}`);
        for (let t = 0; t < count; t += 3) {
          const tri = { mat, v: [] };
          for (let k = 0; k < 3; k++) {
            const i = I ? I.getScalar(t + k) : t + k,
              q = new THREE.Vector3(...P.getElement(i, [])).applyMatrix4(M),
              no = new THREE.Vector3(...Q.getElement(i, [])).applyMatrix3(N).normalize(),
              u = U && !flats.includes(mat) ? U.getElement(i, []) : [.5, .5];
            tri.v.push({ q, no, u });
          }
          const fu = Math.floor(Math.min(...tri.v.map((v) => v.u[0])) + 1e-4),
            fv = Math.floor(Math.min(...tri.v.map((v) => v.u[1])) + 1e-4);
          for (const v of tri.v)
            v.u = [
              (spot[0] + Math.min(1, Math.max(0, v.u[0] - fu)) * spot[2]) / W,
              (spot[1] + Math.min(1, Math.max(0, v.u[1] - fv)) * spot[3]) / H,
            ];
          tris.push(tri);
        }
      }
  // Nose towards +z, wheels on the ground, true length.
  const box = new THREE.Box3(),
    R = new THREE.Matrix4().makeRotationY(c.turn);
  for (const t of tris)
    for (const v of t.v) {
      v.q.applyMatrix4(R);
      v.no.transformDirection(R);
      box.expandByPoint(v.q);
    }
  const s = c.length / (box.max.z - box.min.z),
    mid = box.getCenter(new THREE.Vector3());
  for (const t of tris) for (const v of t.v) v.q.set((v.q.x - mid.x) * s, (v.q.y - box.min.y) * s, (v.q.z - mid.z) * s);
  // Pieces that hang together; the round ones near the ground are wheels.
  const root = new Map(),
    find = (k) => {
      while (root.get(k) !== k) {
        root.set(k, root.get(root.get(k)));
        k = root.get(k);
      }
      return k;
    },
    key = (v) => `${v.q.x.toFixed(3)},${v.q.y.toFixed(3)},${v.q.z.toFixed(3)}`;
  for (const t of tris) {
    const k = t.v.map(key);
    k.forEach((x) => root.has(x) || root.set(x, x));
    root.set(find(k[1]), find(k[0]));
    root.set(find(k[2]), find(k[0]));
  }
  const bits = new Map();
  for (const t of tris) {
    const k = find(key(t.v[0]));
    let b = bits.get(k);
    if (!b) bits.set(k, (b = { tris: [], box: new THREE.Box3() }));
    b.tris.push(t);
    t.v.forEach((v) => b.box.expandByPoint(v.q));
  }
  const size = new THREE.Vector3(),
    cen = new THREE.Vector3(),
    tyres = [];
  for (const b of bits.values()) {
    b.box.getSize(size);
    b.box.getCenter(cen);
    if (b.box.min.y < .06 && size.y > .5 && size.y < .95 && Math.abs(size.y - size.z) < .12 && size.x < .46)
      tyres.push({ x: cen.x, y: cen.y, z: cen.z, r: size.y / 2, w: size.x });
  }
  const wheels = [];
  for (const t of tyres) {
    const w = wheels.find((q) => Math.hypot(q.x - t.x, q.z - t.z) < .4);
    if (!w) wheels.push(t);
    else if (t.r > w.r) Object.assign(w, t);
  }
  const best = wheels.filter((w) => w.x > 0).sort((a, b) => a.w - b.w)[0];
  if (wheels.length < 4)
    console.log(
      name,
      'wheels found:',
      wheels.length,
      [...bits.values()]
        .map((b) =>
          [b.tris.length, b.box.min.toArray().map((v) => +v.toFixed(2)), b.box.max.toArray().map((v) => +v.toFixed(2))].join('|'),
        )
        .slice(0, 60),
    );
  const body = [],
    glass = [],
    wheel = [];
  for (const b of bits.values()) {
    b.box.getSize(size);
    b.box.getCenter(cen);
    const w = wheels.find(
      (q) =>
        Math.hypot(q.y - cen.y, q.z - cen.z) < q.r * .3 &&
        size.y <= q.r * 2.04 &&
        size.z <= q.r * 2.12 &&
        Math.abs(q.x - cen.x) < .24 &&
        size.x < .5,
    );
    if (w) {
      if (w === best)
        for (const t of b.tris) {
          for (const v of t.v) v.q.set(v.q.x - w.x, v.q.y - w.y, v.q.z - w.z);
          wheel.push(t);
        }
    } else for (const t of b.tris) (c.glass.test(t.mat) ? glass : body).push(t);
  }
  const skin = cutDoors(body, DOOR[name]),
    panes = cutDoors(glass, DOOR[name]);
  // Into a model.
  const d2 = new Document(),
    buf = d2.createBuffer(),
    scene = d2.createScene(),
    acc = (type, a) => d2.createAccessor().setType(type).setArray(a).setBuffer(buf),
    count = {};
  for (const [part, list, far] of [
    ['body', skin, .12],
    ['glass', panes],
    ['wheel', wheel, .2],
  ]) {
    const at = new Map(),
      P = [],
      N = [],
      U = [],
      I = [];
    for (const t of list)
      for (const v of t.v) {
        const k = `${key(v)},${v.no.toArray().map((x) => x.toFixed(2))},${v.u.map((x) => x.toFixed(4))}`;
        let i = at.get(k);
        if (i === undefined) {
          at.set(k, (i = P.length / 3));
          P.push(...v.q.toArray());
          N.push(...v.no.toArray());
          U.push(...v.u);
        }
        I.push(i);
      }
    const A = {
        POSITION: acc('VEC3', new Float32Array(P)),
        NORMAL: acc('VEC3', new Float32Array(N)),
        TEXCOORD_0: acc('VEC2', new Float32Array(U)),
      },
      put = (n, idx) => {
        const p = d2
          .createPrimitive()
          .setIndices(acc('SCALAR', P.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)));
        for (const [k, a] of Object.entries(A)) p.setAttribute(k, a);
        scene.addChild(d2.createNode(n).setMesh(d2.createMesh(n).addPrimitive(p)));
        count[n] = idx.length / 3;
      };
    put(part, I);
    if (part !== 'wheel')
      for (const [n, d] of [
        ['', 0],
        ['_left', 1],
        ['_right', -1],
      ])
        put(
          `${part}_open${n}`,
          I.filter((_, k) => list[Math.floor(k / 3)].door === d),
        );
    if (far) {
      const attr = new Float32Array((P.length / 3) * 5);
      for (let i = 0; i < P.length / 3; i++) {
        attr.set(N.slice(i * 3, i * 3 + 3), i * 5);
        attr.set(U.slice(i * 2, i * 2 + 2), i * 5 + 3);
      }
      put(
        `${part}_far`,
        MeshoptSimplifier.simplifyWithAttributes(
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
      );
    }
  }
  await d2.transform(quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 8, quantizationVolume: 'scene' }));
  d2.createExtension(KHRMeshQuantization).setRequired(true);
  d2.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(`${out}/${name}.glb`, d2);
  // Pictures.
  const C = Buffer.alloc(W * H * 4),
    D = Buffer.alloc(W * H * 4),
    done = new Set();
  for (let k = 0; k < W * H; k++) {
    D[k * 4] = D[k * 4 + 1] = 128;
    D[k * 4 + 2] = 160;
  }
  const px = async (t, w, h) =>
    t ? sharp(Buffer.from(t.getImage())).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer() : null;
  for (const m of doc.getRoot().listMaterials()) {
    const mat = clean(m),
      k = flats.indexOf(mat),
      spot = k >= 0 ? PATCH(k) : SPOT[c.spots[mat] ?? Object.entries(c.spots).find(([q]) => mat.startsWith(q))?.[1]];
    if (!spot || c.drop.some((d) => mat.startsWith(d)) || (k < 0 && (done.has(spot) || c.glass.test(mat)))) continue;
    done.add(spot);
    const [x, y, w, h] = spot,
      col = k < 0 ? await px(m.getBaseColorTexture(), w, h) : null,
      nor = k < 0 ? await px(m.getNormalTexture(), w, h) : null,
      rm = k < 0 ? await px(m.getMetallicRoughnessTexture(), w, h) : null,
      f = m.getBaseColorFactor(),
      g = (v) => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055),
      hex = k >= 0 ? new THREE.Color(c.flat[mat][0]).convertLinearToSRGB() : null;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const a = (j * w + i) * 4,
          b = ((y + j) * W + x + i) * 4;
        let q = hex
          ? [hex.r * 255, hex.g * 255, hex.b * 255]
          : col
            ? [0, 1, 2].map((n) => col[a + n] * Math.min(1, g(f[n]) / 255))
            : [0, 1, 2].map((n) => g(f[n]));
        if (name === 'van' && mat === 'body') q = [0, 1, 2].map((n) => col[a + n]);
        if (mat === 'rims') q = q.map((v) => 40 + v * .75);
        for (let n = 0; n < 3; n++) C[b + n] = Math.round(q[n]);
        C[b + 3] = spot === SPOT.main ? Math.round(255 * c.painted(q[0], q[1], q[2], i, j)) : 0;
        if (nor) {
          D[b] = nor[a];
          D[b + 1] = nor[a + 1];
        }
        D[b + 2] = hex
          ? c.flat[mat][1] * 255
          : rm
            ? Math.max(14, rm[a + 1] * m.getRoughnessFactor())
            : mat === 'body'
              ? 70
              : mat === 'rims'
                ? 90
                : 190;
        D[b + 3] = hex ? c.flat[mat][2] * 255 : rm ? rm[a + 2] * m.getMetallicFactor() : mat === 'rims' ? 200 : 0;
      }
  }
  for (const [x, y, w, h, hex, lean = 0] of COVER[name] ?? []) {
    const q = new THREE.Color(hex).convertLinearToSRGB();
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w + Math.max(0, lean) * j; i++) {
        const b = ((y + j) * W + Math.round(x + i + Math.min(0, lean) * j)) * 4;
        C[b] = q.r * 255;
        C[b + 1] = q.g * 255;
        C[b + 2] = q.b * 255;
        C[b + 3] = Math.round(255 * c.painted(C[b], C[b + 1], C[b + 2], x + i, y + j));
      }
  }
  await sharp(C, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toFile(`${dir}/${name}_flat.png`);
  await sharp(C, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 86, alphaQuality: 85, effort: 5, exact: true, smartSubsample: true })
    .toFile(`${out}/${name}.webp`);
  await sharp(D, { raw: { width: W, height: H, channels: 4 } })
    .resize(W / 2, H / 2)
    .webp({ quality: 82, alphaQuality: 80, effort: 5, exact: true })
    .toFile(`${out}/${name}_d.webp`);
  if (process.env.SIDE) {
    // a flat view of the near side with a line every quarter of a metre, to find the door edges
    const K = 400,
      w = Math.ceil(c.length * K),
      h = (2.4 * K) | 0,
      pic = Buffer.alloc(w * h * 3, 255),
      deep = new Float32Array(w * h).fill(-9);
    for (const t of [...body, ...glass]) {
      const [a, b, e] = t.v,
        X = (v) => (c.length / 2 - v.q.z) * K,
        Y = (v) => h - 20 - v.q.y * K,
        ar = (X(b) - X(a)) * (Y(e) - Y(a)) - (X(e) - X(a)) * (Y(b) - Y(a));
      if (Math.abs(ar) < 1e-6) continue;
      for (let j = Math.max(0, Math.floor(Math.min(Y(a), Y(b), Y(e)))); j <= Math.min(h - 1, Math.max(Y(a), Y(b), Y(e))); j++)
        for (let i = Math.max(0, Math.floor(Math.min(X(a), X(b), X(e)))); i <= Math.min(w - 1, Math.max(X(a), X(b), X(e))); i++) {
          const g = ((X(b) - X(a)) * (j - Y(a)) - (i - X(a)) * (Y(b) - Y(a))) / ar,
            f = ((i - X(a)) * (Y(e) - Y(a)) - (X(e) - X(a)) * (j - Y(a))) / ar,
            o = 1 - f - g;
          if (f < 0 || g < 0 || o < 0) continue;
          const x = a.q.x * o + b.q.x * f + e.q.x * g,
            n = j * w + i;
          if (x < deep[n]) continue;
          deep[n] = x;
          const u = ((a.u[0] * o + b.u[0] * f + e.u[0] * g) * W) | 0,
            v = ((a.u[1] * o + b.u[1] * f + e.u[1] * g) * H) | 0,
            q = (Math.min(H - 1, v) * W + Math.min(W - 1, u)) * 4,
            lit = glass.includes(t) ? .6 : 1;
          for (let m = 0; m < 3; m++) pic[n * 3 + m] = Math.min(255, (30 + C[q + m] * 1.5) * lit);
        }
    }
    for (let q = -2.5; q <= 2.5; q += .25)
      for (let j = 0; j < h; j++) {
        const i = Math.round((c.length / 2 - q) * K);
        if (i >= 0 && i < w) {
          pic[(j * w + i) * 3] = 255;
          pic[(j * w + i) * 3 + 1] = q === 0 ? 0 : 190;
        }
      }
    for (let q = 0; q < 2.3; q += .25)
      for (let i = 0; i < w; i++) {
        const j = Math.round(h - 20 - q * K);
        pic[(j * w + i) * 3 + 2] = 255;
      }
    await sharp(pic, { raw: { width: w, height: h, channels: 3 } })
      .jpeg()
      .toFile(`${dir}/${name}_side.jpg`);
  }
  facts[name] = {
    hinge: [
      +Math.max(...skin.filter((t) => t.door > 0).flatMap((t) => t.v.map((v) => v.q.x))).toFixed(3),
      DOOR[name].edge.reduce((m, e) => Math.max(m, e[0]), -9),
    ],
    size: [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z].map((v) => +(v * s).toFixed(3)),
    wheels: wheels.map((w) => [w.x, w.y, w.z, w.r].map((v) => +v.toFixed(3))),
    triangles: count,
  };
  console.log(name, JSON.stringify(facts[name]));
}
writeFileSync(`${out}/cars.json`, JSON.stringify(facts));
