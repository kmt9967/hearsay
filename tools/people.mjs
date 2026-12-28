// Turns the downloaded people into game models: node tools/people.mjs [id,id]. Needs tools/fetch-people.mjs first.
// Out: public/assets/people/<id>.glb (one skin, three levels of detail), <id>.webp (body, head and loose hair in one picture;
// alpha marks the cloth that takes the coat colour, or the outline of the hair), <id>_n.webp (bumps), and moves.glb (all movements).
import { CLIPS } from '../src/render/clips.js';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { BODY, CLOTH, DYE, SMUDGE } from './people-list.mjs';

globalThis.window = globalThis.self = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const dir = process.env.ROCKETBOX_CACHE ?? '.cache/rocketbox',
  out = 'public/assets/people',
  only = process.argv[2]?.split(',');
mkdirSync(out, { recursive: true });
const parse = (f) => {
  const b = readFileSync(f),
    g = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  g.updateMatrixWorld(true);
  return g;
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const pack = async (doc, file) => {
  await doc.transform(quantize({ quantizePosition: 14, quantizeTexcoord: 13, quantizeNormal: 8, quantizeWeight: 8 }));
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  await io.write(file, doc);
};

// Faces keep what speech and feeling need: jaw, lips, corners of the mouth, brows, eyes and eyelids. Fingers lose their tips; everything else folds into the bone it hangs from.
const KEEP =
    /^Bip01$|Pelvis|Spine|Neck|Head$|MJaw|MUpperLip|MBottomLip|MouthCorner|InnerEyebrow|[LR]Eye$|EyeBlinkTop|Clavicle|Arm|Forearm|Hand|Finger\d1?$|Thigh|Calf|Foot$|Toe0$/,
  keeps = (n) => KEEP.test(n) && !/Nub|Footsteps/.test(n);
/** Lays the three pictures side by side; u and v are in the finished picture, from its top left. */
const W = 1792,
  H = 1024,
  PLACE = { body: [0, 0, 1024, 1024], head: [1024, 0, 768, 768], opacity: [1024, 768, 768, 256], hat: [1024, 768, 768, 256] }; // nobody has both loose hair and a hat of its own
const LEAVE = /glasses|pistol|equipment/;

async function person(id) {
  const name = BODY[id].split('/')[1],
    g = parse(`${dir}/${name}.fbx`);
  let m;
  g.traverse((o) => {
    if (o.isSkinnedMesh && (!m || o.geometry.attributes.position.count > m.geometry.attributes.position.count)) m = o;
  });
  const p = m.geometry,
    mats = [].concat(m.material),
    bones = m.skeleton.bones,
    part = new Array(p.attributes.position.count).fill('body');
  for (const s of p.groups) {
    const n = mats[s.materialIndex].name;
    part.fill(LEAVE.test(n) ? 'none' : (n.match(/body|head|opacity|hat/)?.[0] ?? 'body'), s.start, s.start + s.count);
  }
  if (process.env.PARTS) console.log(id, mats.map((x) => x.name).join(' '));
  // The bones that stay, and where each old one went.
  const all = [];
  g.traverse((o) => {
    if (o.isBone) all.push(o);
  });
  const stay = all.filter((b) => keeps(b.name)),
    near = (b) => {
      const to = {
        RUpperlip: 'MUpperLip',
        LUpperlip: 'MUpperLip',
        RMouthBottom: 'MBottomLip',
        LMouthBottom: 'MBottomLip',
        LOuterEyebrow: 'LInnerEyebrow',
        ROuterEyebrow: 'RInnerEyebrow',
      }[b?.name.replace(/^Bip01_?/, '')];
      return (to && all.find((o) => o.name.endsWith(to))) || b;
    },
    home = (b) => {
      b = near(b);
      while (b && !stay.includes(b)) b = b.parent;
      return stay.indexOf(b);
    },
    to = bones.map(home);
  let off = 0;
  bones.forEach((b, i) => {
    const e = b.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]).multiply(m.bindMatrix).elements,
      f = m.bindMatrix.elements;
    for (let k = 0; k < 16; k++) off = Math.max(off, Math.abs(e[k] - f[k]));
  });
  if (off > .5) console.log(id, 'rest pose differs from the bind pose by', off.toFixed(2));
  const N = p.attributes.position.count,
    S = .01,
    v = new THREE.Vector3(),
    nm = new THREE.Matrix3().getNormalMatrix(m.bindMatrix),
    key = new Map(),
    index = new Uint32Array(N),
    P = [],
    Q = [],
    U = [],
    J = [],
    We = [],
    src = [];
  for (let i = 0; i < N; i++) {
    if (part[i] === 'none') continue;
    const w = {};
    for (let k = 0; k < 4; k++) {
      const x = p.attributes.skinWeight.getComponent(i, k);
      if (x > 0) {
        const b = to[p.attributes.skinIndex.getComponent(i, k)];
        w[b] = (w[b] ?? 0) + x;
      }
    }
    const list = Object.entries(w)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
      sum = list.reduce((s, x) => s + x[1], 0) || 1;
    while (list.length < 4) list.push([0, 0]);
    v.fromBufferAttribute(p.attributes.position, i).applyMatrix4(m.bindMatrix).multiplyScalar(S);
    const pos = v.toArray();
    v.fromBufferAttribute(p.attributes.normal, i).applyMatrix3(nm).normalize();
    const nor = v.toArray();
    const [x, y, pw, ph] = PLACE[part[i]],
      u0 = p.attributes.uv.getX(i),
      v0 = p.attributes.uv.getY(i),
      uv = [(x + 1 + (u0 - Math.floor(u0 - 1e-6)) * (pw - 2)) / W, (y + 1 + (1 - (v0 - Math.floor(v0 - 1e-6))) * (ph - 2)) / H];
    const k = [...pos.map((a) => a.toFixed(5)), ...nor.map((a) => a.toFixed(2)), ...uv.map((a) => a.toFixed(5))].join();
    let at = key.get(k);
    if (at === undefined) {
      key.set(k, (at = src.length));
      src.push(part[i]);
      P.push(...pos);
      Q.push(...nor);
      U.push(...uv);
      J.push(...list.map((x) => +x[0]));
      We.push(...list.map((x) => x[1] / sum));
    }
    index[i] = at;
  }
  const idx = index.filter((_, i) => part[i] !== 'none');
  // Coarser levels share the vertices and only pick fewer triangles.
  const pos = new Float32Array(P),
    attr = new Float32Array(src.length * 5);
  for (let i = 0; i < src.length; i++) {
    attr.set(Q.slice(i * 3, i * 3 + 3), i * 5);
    attr.set(U.slice(i * 2, i * 2 + 2), i * 5 + 3);
  }
  const lod = [idx],
    solid = idx.filter((_, k) => src[idx[k - (k % 3)]] !== 'opacity' || N < 0);
  for (const [share, err, from] of [
    [.34, .02, idx],
    [.085, .06, solid],
  ])
    lod.push(
      MeshoptSimplifier.simplifyWithAttributes(
        from,
        pos,
        3,
        attr,
        5,
        [.5, .5, .5, 1, 1],
        null,
        Math.floor((idx.length * share) / 3) * 3,
        err,
      )[0],
    );

  const doc = new Document(),
    buf = doc.createBuffer(),
    scene = doc.createScene(),
    nodes = stay.map((b) => {
      const q = new THREE.Vector3(),
        r = new THREE.Quaternion(),
        s = new THREE.Vector3(),
        par = home(b.parent),
        L = par < 0 ? b.matrixWorld.clone() : stay[par].matrixWorld.clone().invert().multiply(b.matrixWorld);
      L.decompose(q, r, s);
      return doc.createNode(b.name).setTranslation(q.multiplyScalar(S).toArray()).setRotation(r.toArray());
    });
  stay.forEach((b, i) => {
    const par = home(b.parent);
    if (par < 0) scene.addChild(nodes[i]);
    else nodes[par].addChild(nodes[i]);
  });
  const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf),
    ibm = new Float32Array(stay.length * 16);
  stay.forEach((b, i) => {
    const M = new THREE.Matrix4()
      .copy(nodes[i].getWorldMatrix() && new THREE.Matrix4().fromArray(nodes[i].getWorldMatrix()))
      .invert();
    ibm.set(M.elements, i * 16);
  });
  const skin = doc.createSkin().setInverseBindMatrices(acc('MAT4', ibm));
  nodes.forEach((n) => skin.addJoint(n));
  const A = {
    POSITION: acc('VEC3', pos),
    NORMAL: acc('VEC3', new Float32Array(Q)),
    TEXCOORD_0: acc('VEC2', new Float32Array(U)),
    JOINTS_0: acc('VEC4', new Uint8Array(J)),
    WEIGHTS_0: acc('VEC4', new Float32Array(We)),
  };
  lod.forEach((l, k) => {
    const prim = doc.createPrimitive().setIndices(acc('SCALAR', new Uint16Array(l)));
    for (const [n, a] of Object.entries(A)) prim.setAttribute(n, a);
    scene.addChild(
      doc
        .createNode(`body${k}`)
        .setMesh(doc.createMesh(`body${k}`).addPrimitive(prim))
        .setSkin(skin),
    );
  });
  await pack(doc, `${out}/${id}.glb`);

  // Pictures.
  const read = async (what, w, h, ch) => {
      const f = `${dir}/${name}_${what}.png`;
      return existsSync(f) ? sharp(f).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer() : null;
    },
    C = Buffer.alloc(W * H * 4),
    B = Buffer.alloc(W * H * 3, 128);
  for (let k = 0; k < W * H; k++) B[k * 3 + 2] = 255;
  for (const [what, [x, y, w, h]] of Object.entries(PLACE)) {
    const c = await read(`${what}_color`, w, h),
      n = await read(`${what}_normal`, w, h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const a = (j * w + i) * 4,
          b = (y + j) * W + x + i;
        if (c) {
          C[b * 4] = c[a];
          C[b * 4 + 1] = c[a + 1];
          C[b * 4 + 2] = c[a + 2];
          C[b * 4 + 3] = what === 'opacity' ? c[a + 3] : what === 'hat' ? 255 : 0;
        }
        if (n) {
          B[b * 3] = n[a];
          B[b * 3 + 1] = n[a + 1];
          B[b * 3 + 2] = n[a + 2];
        }
      }
  }
  // Names and badges that do not belong in Saltmarrow are painted over with the cloth around them: [x, y, width, height] in the finished picture.
  for (const [x, y, w, h] of SMUDGE[id] ?? [])
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const t = i / (w - 1),
          l = ((y + j) * W + x - 2) * 4,
          r = ((y + j) * W + x + w + 1) * 4,
          b = ((y + j) * W + x + i) * 4,
          d = ((y - 3 - (j % 9)) * W + x + i) * 4;
        for (let k = 0; k < 3; k++) C[b + k] = (C[l + k] * (1 - t) + C[r + k] * t) * .5 + C[d + k] * .5;
      }
  for (const [x, y, w, h, hex, like] of DYE[id] ?? []) {
    const q = new THREE.Color(hex).convertLinearToSRGB(),
      z = like && new THREE.Color(like).convertLinearToSRGB();
    let s = 0,
      n = 0;
    const hits = [];
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const b = (j * W + i) * 4,
          r = C[b],
          g = C[b + 1],
          c = C[b + 2],
          l = r * .3 + g * .59 + c * .11;
        if (l < 6) continue;
        let f = 1;
        if (z) {
          const zl = (z.r * .3 + z.g * .59 + z.b * .11) * 255,
            gain = l / Math.max(1, zl);
          f = Math.max(
            0,
            Math.min(1, 2 - Math.hypot(r - z.r * 255 * gain, g - z.g * 255 * gain, c - z.b * 255 * gain) / (12 + l * .28)),
          );
          if (Math.max(z.r, z.g, z.b) - Math.min(z.r, z.g, z.b) < .05 && l < 110) f = 0;
          if (l < 42) f = 0;
        }
        if (f > 0) {
          hits.push([b, l, f]);
          s += l * f;
          n += f;
        }
      }
    const mean = s / Math.max(1, n);
    for (const [b, l, f] of hits) {
      const k = Math.min(2.2, .35 + (.65 * l) / mean);
      C[b] = C[b] * (1 - f) + Math.min(255, q.r * 255 * k) * f;
      C[b + 1] = C[b + 1] * (1 - f) + Math.min(255, q.g * 255 * k) * f;
      C[b + 2] = C[b + 2] * (1 - f) + Math.min(255, q.b * 255 * k) * f;
    }
  }
  // Cloth: the parts of the picture worn on chosen bones, where the colour is close to the garment's own.
  const c = CLOTH[id];
  let mean = 0,
    count = 0;
  if (c) {
    const on = new RegExp(c.on ?? 'Spine|Clavicle|UpperArm|Forearm|Pelvis|Neck|Thigh'),
      hit = new Uint8Array(W * H),
      want = c.like.map((x) => new THREE.Color(x).convertLinearToSRGB()).map((q) => [q.r * 255, q.g * 255, q.b * 255]),
      lim = c.within ?? 46;
    for (let t = 0; t < idx.length; t += 3) {
      const q = [idx[t], idx[t + 1], idx[t + 2]];
      if (src[q[0]] === 'opacity' || src[q[0]] === 'hat' || (src[q[0]] === 'head' && !c.head)) continue;
      if (!q.some((a) => on.test(stay[J[a * 4]].name)) && !(c.head && src[q[0]] === 'head')) continue;
      const u = q.map((a) => [U[a * 2] * W, U[a * 2 + 1] * H]),
        x0 = Math.max(0, Math.floor(Math.min(...u.map((a) => a[0])) - 2)),
        x1 = Math.min(W - 1, Math.ceil(Math.max(...u.map((a) => a[0])) + 2)),
        y0 = Math.max(0, Math.floor(Math.min(...u.map((a) => a[1])) - 2)),
        y1 = Math.min(H - 1, Math.ceil(Math.max(...u.map((a) => a[1])) + 2)),
        area = (u[1][0] - u[0][0]) * (u[2][1] - u[0][1]) - (u[2][0] - u[0][0]) * (u[1][1] - u[0][1]),
        e =
          (2.5 *
            Math.max(
              Math.hypot(u[1][0] - u[0][0], u[1][1] - u[0][1]),
              Math.hypot(u[2][0] - u[1][0], u[2][1] - u[1][1]),
              Math.hypot(u[0][0] - u[2][0], u[0][1] - u[2][1]),
            )) /
          Math.max(1, Math.abs(area));
      if (Math.abs(area) < .01) continue;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const f = (a, b) => ((b[0] - a[0]) * (y + .5 - a[1]) - (x + .5 - a[0]) * (b[1] - a[1])) / area;
          if (f(u[0], u[1]) > -e && f(u[1], u[2]) > -e && f(u[2], u[0]) > -e) hit[y * W + x] = 1;
        }
    }
    const M = Buffer.alloc(W * H);
    for (let k = 0; k < W * H; k++)
      if (hit[k] && !c.skip?.some(([x, y, w, h]) => k % W >= x && k % W < x + w && ((k / W) | 0) >= y && ((k / W) | 0) < y + h)) {
        const r = C[k * 4],
          gg = C[k * 4 + 1],
          b = C[k * 4 + 2],
          l = (r + gg + b) / 3;
        let best = 1e9;
        for (const q of want) {
          const ql = (q[0] + q[1] + q[2]) / 3;
          best = Math.min(
            best,
            Math.hypot(r - l - (q[0] - ql), gg - l - (q[1] - ql), b - l - (q[2] - ql)) * 2 +
              Math.max(0, Math.abs(l - ql) - (c.depth ?? 40)),
          );
        }
        M[k] = Math.round(255 * Math.max(0, Math.min(1, ((lim - best) / lim) * 2.2)));
      }
    const soft = await sharp(M, { raw: { width: W, height: H, channels: 1 } })
        .median(5)
        .blur(1.2)
        .toColourspace('b-w')
        .raw()
        .toBuffer(),
      lin = (v) => ((v / 255 + .055) / 1.055) ** 2.4;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const k = y * W + x;
        if (x >= 1024 && y >= 768) continue;
        C[k * 4 + 3] = soft[k];
        if (soft[k] > 200) {
          mean += lin(C[k * 4]) * .2126 + lin(C[k * 4 + 1]) * .7152 + lin(C[k * 4 + 2]) * .0722;
          count++;
        }
      }
  }
  await sharp(C, { raw: { width: W, height: H, channels: 4 } })
    .png({ compressionLevel: 2 })
    .toFile(`${dir}/_${id}.png`);
  await sharp(C, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 84, alphaQuality: 85, effort: 5, exact: true, smartSubsample: true })
    .toFile(`${out}/${id}.webp`);
  await sharp(B, { raw: { width: W, height: H, channels: 3 } })
    .resize(W / 2, H / 2)
    .webp({ quality: 80, effort: 5 })
    .toFile(`${out}/${id}_n.webp`);
  const hip = new THREE.Vector3().setFromMatrixPosition(stay[0].matrixWorld).y * S;
  let top = 0;
  for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]);
  return {
    hip: +hip.toFixed(4),
    tall: +top.toFixed(3),
    cloth: count ? +(mean / count).toFixed(4) : 0,
    share: +(count / W / H).toFixed(3),
    triangles: lod.map((l) => l.length / 3),
    bones: stay.length,
  };
}

/** All movements in one file. Each keeps its own speed over the ground. */
async function moves() {
  const doc = new Document(),
    buf = doc.createBuffer(),
    scene = doc.createScene(),
    node = {},
    info = {},
    RATE = {
      walk_neutral: 24,
      walk_stroll_01: 24,
      walk_fast_01: 24,
      run_neutral: 30,
      walk_slow_01: 24,
      run_slow_01: 30,
      run_fast_01: 30,
      walk_bruised: 24,
      run_injured: 30,
      sit_down_chair_01: 15,
      sit_stand_up_chair_01: 15,
      turn_left_90: 15,
      turn_right_90: 15,
      crouch_in: 24,
      crouch_out: 24,
    },
    MOST = 14;
  const { readdirSync } = await import('node:fs');
  const used = new Set(Object.values(CLIPS));
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith('.clip.fbx') && used.has(f.slice(2, -9)))
    .sort()) {
    const name = f.replace('.clip.fbx', ''),
      g = parse(`${dir}/${f}`),
      clip = g.animations[0],
      bones = [];
    g.traverse((o) => {
      if (o.isBone && keeps(o.name) && !/Jaw|EyeBlink|Lip|MouthCorner|Eyebrow|[LR]Eye$/.test(o.name)) bones.push(o);
    });
    const rate = RATE[name.slice(2)] ?? 10,
      len = Math.min(clip.duration, MOST),
      n = Math.max(2, Math.round(len * rate) + 1),
      times = new Float32Array(n).map((_, k) => (k / (n - 1)) * len),
      mixer = new THREE.AnimationMixer(g);
    mixer.clipAction(clip).play();
    const R = bones.map(() => []),
      P = [],
      v = new THREE.Vector3(),
      feet = ['Bip01_L_Foot', 'Bip01_R_Foot'].map((n) => g.getObjectByName(n)),
      ahead = [],
      fv = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      mixer.setTime(Math.min(times[k], clip.duration - 1e-4));
      g.updateMatrixWorld(true);
      bones.forEach((b, i) => {
        const q = (i ? b.quaternion.clone() : b.getWorldQuaternion(new THREE.Quaternion())).normalize(),
          last = R[i].slice(-4);
        if (last.length && q.x * last[0] + q.y * last[1] + q.z * last[2] + q.w * last[3] < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        R[i].push(...q.toArray());
      });
      bones[0].getWorldPosition(v);
      P.push(v.x * .01, v.y * .01, v.z * .01);
      if (feet[0] && feet[1]) {
        feet[0].getWorldPosition(fv);
        const lx = fv.x,
          lz = fv.z;
        feet[1].getWorldPosition(fv);
        ahead.push([lx - fv.x, lz - fv.z]);
      }
    }
    if (len < clip.duration) {
      const blend = Math.round(rate * .8),
        tail = (a, w) => {
          for (let k = 0; k < blend; k++) {
            const t = (k + 1) / blend,
              at = (n - blend + k) * w,
              q = a.slice(at, at + w),
              z = a.slice(0, w),
              s = w === 4 && q.reduce((x, y, i) => x + y * z[i], 0) < 0 ? -1 : 1;
            let l = 0;
            for (let i = 0; i < w; i++) {
              a[at + i] = q[i] * (1 - t) + z[i] * s * t;
              l += a[at + i] ** 2;
            }
            if (w === 4) for (let i = 0; i < 4; i++) a[at + i] /= Math.sqrt(l);
          }
        };
      R.forEach((a) => tail(a, 4));
      tail(P, 3);
    } // cut clips glide back to their start
    const speed = /walk|run/.test(name) ? Math.hypot(P[n * 3 - 3] - P[0], P[n * 3 - 1] - P[2]) / len : 0;
    // When in the cycle the left foot is furthest ahead of the right (0 to 1): the game lines up two gaits by it, or a blend crosses the legs.
    let lead = 0;
    if (speed > 0 && ahead.length) {
      const fx = P[n * 3 - 3] - P[0],
        fz = P[n * 3 - 1] - P[2],
        fl = Math.hypot(fx, fz) || 1;
      let best = -Infinity;
      ahead.forEach(([x, z], k) => {
        const d = (x * fx + z * fz) / fl;
        if (d > best && k < n - 1) {
          best = d;
          lead = k / (n - 1);
        }
      });
    }
    // How many strides the clip holds: the times the left foot comes furthest forward (a long limp is recorded as two).
    let strides = 0;
    if (speed > 0 && ahead.length) {
      const fx = P[n * 3 - 3] - P[0],
        fz = P[n * 3 - 1] - P[2],
        fl = Math.hypot(fx, fz) || 1,
        d = ahead.map(([x, z]) => (x * fx + z * fz) / fl),
        top = Math.max(...d),
        low = Math.min(...d);
      for (let k = 0; k < n - 1; k++) {
        const a = d[(k - 1 + n - 1) % (n - 1)],
          c = d[(k + 1) % (n - 1)];
        if (d[k] >= a && d[k] > c && d[k] > low + (top - low) * .6) strides++;
      }
    }
    const at = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buf),
      anim = doc.createAnimation(name),
      add = (b, path, type, arr) => {
        node[b] ??= doc.createNode(b);
        if (!scene.listChildren().includes(node[b])) scene.addChild(node[b]);
        const s = doc
          .createAnimationSampler()
          .setInput(at)
          .setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buf))
          .setInterpolation('LINEAR');
        anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node[b]).setTargetPath(path).setSampler(s));
      };
    bones.forEach((b, i) => {
      const a = R[i];
      let still = 1;
      for (let k = 4; k < a.length; k++)
        if (Math.abs(a[k] - a[k % 4]) > .0015) {
          still = 0;
          break;
        }
      if (still) {
        const s = doc
          .createAnimationSampler()
          .setInput(one())
          .setOutput(
            doc
              .createAccessor()
              .setType('VEC4')
              .setArray(quat(a.slice(0, 4)))
              .setBuffer(buf),
          );
        node[b.name] ??= doc.createNode(b.name);
        if (!scene.listChildren().includes(node[b.name])) scene.addChild(node[b.name]);
        anim
          .addSampler(s)
          .addChannel(doc.createAnimationChannel().setTargetNode(node[b.name]).setTargetPath('rotation').setSampler(s));
      } else add(b.name, 'rotation', 'VEC4', null_(a));
    });
    add('Bip01', 'translation', 'VEC3', new Float32Array(P));
    info[name] = {
      seconds: +len.toFixed(3),
      hip: +P[1].toFixed(4),
      speed: +speed.toFixed(3),
      ...(speed > 0 ? { lead: +lead.toFixed(3), strides: Math.max(1, strides) } : {}),
    };
    function null_(a) {
      return quat(a);
    }
    function quat(a) {
      return new Int16Array(a.map((x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767)));
    }
    function one() {
      return (doc._one ??= doc
        .createAccessor()
        .setType('SCALAR')
        .setArray(new Float32Array([0]))
        .setBuffer(buf));
    }
  }
  for (const a of doc.getRoot().listAccessors()) if (a.getArray() instanceof Int16Array) a.setNormalized(true);
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(`${out}/moves.glb`, doc);
  return info;
}

const listFile = `${out}/people.json`,
  list = existsSync(listFile) ? JSON.parse(readFileSync(listFile)) : { people: {}, moves: {} };
if (!only || only.includes('moves')) {
  list.moves = await moves();
  console.log(list.moves);
}
for (const id of Object.keys(BODY))
  if ((!only || only.includes(id)) && existsSync(`${dir}/${BODY[id].split('/')[1]}_body_color.png`)) {
    list.people[id] = await person(id);
    console.log(id, JSON.stringify(list.people[id]));
  }
writeFileSync(listFile, JSON.stringify(list));
