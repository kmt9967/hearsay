// Trees: a branching trunk with bark, and leaves as many small pictures of twigs, lit as one soft round crown. The woods on the
// hills are flat pictures of the same trees, taken when the game starts.
import * as THREE from 'three';
import { SHORE, WIDTH, blockRect } from '../core/city.js';
import { Rng } from '../core/rng.js';
import { shared, surfaceMaterial } from './materials.js';
import { Mesh } from './mesh.js';
import { GARDEN_TREES, STREET_TREES, heightAt, FIELD, woodAt, field } from './town.js';
import { FOREST, WILD, onRoad, ROAD_W, RURAL, LOOKOUT } from '../core/land.js';

function grow(seed, leaves) {
  const rng = new Rng(seed),
    m = new Mesh(),
    P = [],
    N = [],
    U = [],
    I = [];
  let n = 0;
  const bark = '#a89a88',
    tips = [];
  const limb = (a, b, r0, r1, seg) => {
    // a tapering round branch from a to b
    const d = new THREE.Vector3().subVectors(b, a).normalize(),
      s = new THREE.Vector3(d.y, -d.x, .01).normalize(),
      t = new THREE.Vector3().crossVectors(d, s);
    if (s.lengthSq() < .5) s.set(1, 0, 0);
    const at = (p, r, k) => {
      const q = (k / seg) * 6.2832;
      return [
        p.x + (s.x * Math.cos(q) + t.x * Math.sin(q)) * r,
        p.y + (s.y * Math.cos(q) + t.y * Math.sin(q)) * r,
        p.z + (s.z * Math.cos(q) + t.z * Math.sin(q)) * r,
      ];
    };
    for (let k = 0; k < seg; k++) m.quad(at(a, r0, k + 1), at(a, r0, k), at(b, r1, k), at(b, r1, k + 1), 'bark', bark);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z),
    top = V(rng.range(-.2, .2), 2.5, rng.range(-.2, .2)),
    mid = V(top.x * .3, 1.2, top.z * .3);
  limb(V(0, -.1, 0), V(0, .25, 0), .27, .17, 8);
  limb(V(0, .25, 0), mid, .17, .14, 8);
  limb(mid, top, .14, .115, 8);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * 6.28 + rng.range(-.4, .4),
      up = rng.range(1.2, 2.2),
      out = rng.range(.9, 1.6),
      b = V(top.x + Math.cos(a) * out, top.y + up, top.z + Math.sin(a) * out);
    limb(top, b, .085, .045, 5);
    tips.push(b);
    for (let i = 0; i < 2; i++) {
      const c = V(
        b.x + Math.cos(a + (i - .5) * 1.7) * rng.range(.5, 1),
        b.y + rng.range(-.1, .8),
        b.z + Math.sin(a + (i - .5) * 1.7) * rng.range(.5, 1),
      );
      limb(b, c, .04, .02, 4);
      tips.push(c);
    }
  }
  tips.push(V(top.x, top.y + 2.7, top.z), V(top.x, top.y + 1.7, top.z));
  const mid2 = V(top.x, top.y + 1.5, top.z);
  for (let k = 0; k < leaves; k++) {
    const t = tips[k % tips.length],
      q = V(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1));
    if (q.lengthSq() > 1) q.normalize();
    const c = V(t.x + q.x * .95, t.y + q.y * .7, t.z + q.z * .95),
      s = rng.range(.42, .72),
      e = new THREE.Euler(rng.range(-.9, .9), rng.range(0, 6.28), rng.range(-.6, .6)),
      o = V().subVectors(c, mid2).normalize(),
      cell = Math.floor(rng.range(0, 4)),
      u0 = (cell % 2) / 2,
      v0 = Math.floor(cell / 2) / 2;
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].forEach(([x, y]) => {
      const p = V(x * s, y * s, 0)
        .applyEuler(e)
        .add(c);
      P.push(p.x, p.y, p.z);
      N.push(o.x, o.y * .8 + .25, o.z);
      U.push(u0 + (x + 1) / 4, v0 + (y + 1) / 4);
    });
    I.push(n, n + 1, n + 2, n, n + 2, n + 3);
    n += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return [m.geometry(), g];
}

/** Needles: four sprays of a fir's branchlets, drawn here (no photograph), laid out like the leaf picture: one in each quarter,
 *  the twig running from the left edge (the trunk end) to the right. */
export function needlePicture() {
  const S = 512,
    c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'),
    rng = new Rng(808),
    H = S / 2;
  const needle = (x, y, a, l, w, col) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  };
  const tone = () => {
    const k = rng.range(0, 1);
    return `rgb(${Math.round(38 + k * 34)},${Math.round(66 + k * 40)},${Math.round(40 + k * 22)})`;
  };
  for (let q = 0; q < 4; q++) {
    const ox = (q % 2) * H,
      oy = Math.floor(q / 2) * H,
      mid = oy + H / 2,
      bend = rng.range(-.08, .08);
    const twig = (x0, y0, a, len, depth) => {
      // a twig with needles both sides, and smaller twigs off it
      g.strokeStyle = '#4a3a2a';
      g.lineWidth = depth ? 1.2 : 2.2;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
      g.stroke();
      for (let t = 4; t < len; t += depth ? 2.2 : 2.6) {
        const x = x0 + Math.cos(a) * t,
          y = y0 + Math.sin(a) * t,
          l = (depth ? 7 : 9) * (1 - (.35 * t) / len) * rng.range(.8, 1.15);
        for (const s of [-1, 1]) needle(x, y, a + s * rng.range(.75, 1.15), l, rng.range(1.1, 1.7), tone());
      }
      if (!depth)
        for (let t = 14; t < len - 12; t += rng.range(13, 19))
          for (const s of [-1, 1]) {
            const x = x0 + Math.cos(a) * t,
              y = y0 + Math.sin(a) * t,
              l = (len - t) * rng.range(.42, .6);
            if (l > 10 && Math.abs(y - mid + Math.sin(a + s * .8) * l) < H * .44)
              twig(x, y, a + s * rng.range(.55, .8), l, 1);
          }
    };
    twig(ox + 6, mid, bend, H - 18, 0);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A fir: a straight trunk and tiers of drooping branches, widest near the ground and narrowing to a point. */
function fir(seed, cards) {
  const rng = new Rng(seed),
    m = new Mesh(),
    P = [],
    N = [],
    U = [],
    I = [];
  let n = 0;
  const H = rng.range(5.5, 5.8),
    base = rng.range(.7, 1);
  const seg = 7,
    at = (y, r, k) => {
      const q = (k / seg) * 6.2832;
      return [Math.cos(q) * r, y, Math.sin(q) * r];
    };
  for (let k = 0; k < seg; k++) {
    m.quad(at(-.1, .2, k + 1), at(-.1, .2, k), at(H * .55, .09, k), at(H * .55, .09, k + 1), 'bark', '#8a7462');
    m.quad(at(H * .55, .09, k + 1), at(H * .55, .09, k), at(H, .015, k), at(H, .015, k + 1), 'bark', '#8a7462');
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z),
    tiers = Math.round(cards / 9),
    R = (y) => .25 + 2.15 * Math.pow(Math.max(0, (H - y) / (H - base)), .95);
  for (let t = 0; t < tiers; t++) {
    const y = base + (H - .25 - base) * (t / (tiers - 1)) ** 1.05,
      r = R(y),
      many = Math.max(3, Math.round((cards / tiers) * (r / 1.5) ** .5)),
      spin = rng.range(0, 6.28);
    for (let k = 0; k < many; k++) {
      const a = spin + (k / many) * 6.2832 + rng.range(-.25, .25),
        L = r * rng.range(.85, 1.1),
        w = Math.max(.32, L * .5),
        droop = rng.range(.25, .55),
        roll = rng.range(-.7, .7);
      const d = V(Math.cos(a), -droop, Math.sin(a)).normalize(),
        side = V(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(d, roll),
        up = V(0, 1, 0),
        root = V(Math.cos(a) * .08, y + rng.range(-.08, .08), Math.sin(a) * .08);
      const cell = Math.floor(rng.range(0, 4)),
        u0 = (cell % 2) / 2,
        v0 = Math.floor(cell / 2) / 2,
        o = V(d.x, .55, d.z).normalize();
      [
        [0, -1],
        [1, -1],
        [1, 1],
        [0, 1],
      ].forEach(([s, h]) => {
        const p = root
          .clone()
          .addScaledVector(d, s * L)
          .addScaledVector(side, h * w * .5)
          .addScaledVector(up, s * s * -.12 * L);
        P.push(p.x, p.y, p.z);
        N.push(o.x, o.y, o.z);
        U.push(u0 + .01 + s * .48, v0 + .25 + h * .22);
      });
      I.push(n, n + 1, n + 2, n, n + 2, n + 3);
      n += 4;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return [m.geometry(), g];
}

export function plantTrees(scene, assets, q, grounded) {
  /* What stands between the camera and you thins out, in a cone that widens towards you, and so does wood right at the camera: a trunk and its boughs once hid a third of the street. Shadows are left alone. */
  const thin = (s, near) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uYou;').replace(
      'void main() {',
      `void main() {
      { vec3 way = uYou.xyz - cameraPosition, to = vWorld - cameraPosition; float along = dot(to, way) / max(.01, dot(way, way)), off = length((to - way * along) * vec3(1., vWorld.y < uYou.y ? .5 : 1., 1.)), wide = uYou.w * (.3 + .7 * along), keep = along > 0. && along < .94 ? smoothstep(wide * .7, wide * 1.15, off) : 1.;
      ${near ? 'keep = min(keep, smoothstep(1.4, 3.2, length(to)));' : ''} keep = smoothstep(.12, .8, keep); if (uYou.w > 0. && keep < 1. && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) >= keep) discard; }`,
    );
  };
  const wood = surfaceMaterial(assets, q.rich),
    solid = wood.onBeforeCompile;
  wood.onBeforeCompile = (s, gl) => {
    solid(s, gl);
    thin(s, true);
  };
  wood.customProgramCacheKey = () => 'wood';
  const sway = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      { float ph = instanceMatrix[3].x * .7 + instanceMatrix[3].z; transformed.x += (sin(uT * 1.3 + ph) * .05 + sin(uT * 3.1 + position.x * 3. + ph) * .018) * max(0., position.y - 2.); transformed.z += sin(uT * 1.7 + ph + position.y) * .03 * max(0., position.y - 2.); }`,
      )
      .replace('#include <common>', '#include <common>\nuniform float uT;');
    s.uniforms.uT = shared.uTime;
  };
  const needles = needlePicture(),
    crownOf = (map) =>
      grounded(new THREE.MeshLambertMaterial({ map, alphaTest: .42, side: THREE.DoubleSide }), (s) => {
        sway(s);
        thin(s, false);
        /* leaves right at the camera thin out to nothing, so it never sits inside a crown */ s.fragmentShader = s.fragmentShader
          .replace(
            '#include <normal_fragment_begin>',
            'float nearBy = length(vViewPosition); if (nearBy < 4.2 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > smoothstep(1.8, 4.2, nearBy)) discard;\nvec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
          )
          .replace('smoothstep(1.8, 4.2, nearBy)', 'smoothstep(2.3, 4.2, nearBy)')
          .replace(
            '#include <color_fragment>',
            '#include <color_fragment>\ndiffuseColor.rgb *= .62 + .5 * smoothstep(2., 5., vWorld.y);',
          );
      });
  const leaf = crownOf(assets.leaves),
    pine = crownOf(needles),
    depthOf = (map) => {
      const d = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map,
        alphaTest: .42,
        side: THREE.DoubleSide,
      });
      d.onBeforeCompile = sway;
      return d;
    },
    depth = [depthOf(assets.leaves), depthOf(needles)];
  const spots = [...GARDEN_TREES, ...STREET_TREES],
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0),
    P = new THREE.Vector3(),
    S = new THREE.Vector3(),
    C = new THREE.Color(),
    kinds = [...[1, 2, 3].map((k) => grow(k * 7, q.rich ? 300 : 130)), fir(5, q.rich ? 260 : 150)],
    maps = [assets.leaves, assets.leaves, assets.leaves, needles];
  const park = blockRect(10, 1),
    kindOf = (o, k) =>
      (
        k < GARDEN_TREES.length
          ? k % 4 === 3
          : o[0] > park.x0 && o[0] < park.x1 && o[1] > park.z0 && o[1] < park.z1 && k % 3 === 0
      )
        ? 3
        : k % 3; /* a few firs among the garden and park trees; the street trees stay broad-leaved */
  const tile = ([x, z]) => `${Math.floor(x / PLOT)},${Math.floor(z / PLOT)}`,
    tiles = [
      ...new Set(spots.map(tile)),
    ]; /* planted by area, so the ones behind you or too far to throw a shadow here are skipped */
  kinds.forEach(([trunk, crown], kind) =>
    tiles.forEach((t) => {
      const mine = spots.filter((o, k) => kindOf(o, k) === kind && tile(o) === t);
      if (!mine.length) return;
      const a = new THREE.InstancedMesh(trunk, wood, mine.length),
        b = new THREE.InstancedMesh(crown, kind === 3 ? pine : leaf, mine.length);
      b.customDepthMaterial = depth[kind === 3 ? 1 : 0];
      a.castShadow = b.castShadow = a.receiveShadow = true;
      mine.forEach(([x, z, s], k) => {
        M.compose(P.set(x, .12, z), Q.setFromAxisAngle(Y, x * 3.1 + z), S.set(s, s * 1.05, s));
        a.setMatrixAt(k, M);
        b.setMatrixAt(k, M);
        b.setColorAt(
          k,
          kind === 3
            ? C.setHSL(.3, .12, .8 + ((z * 3.7) % 1) * .12)
            : C.setHSL(.2 + ((x * 7.3) % 1) * .07, .22, .74 + ((z * 3.7) % 1) * .2),
        );
      });
      a.computeBoundingSphere();
      b.computeBoundingSphere();
      scene.add(a, b);
      a.name = b.name = 'tree';
    }),
  );
  return { kinds, maps, leaf, pine, wood, depth };
}

const PLOT = 66,
  BUSHY = 1.5; /* BUSHY: how much a bush is magnified to fill its picture */
const BLOOM = [null, [7, .5, .5], [8, 4.2, .7], [7, 5, 7], [5.5, .9, 4.5]];
/** Flower beds, planters and window boxes: the same twigs, small and close together, some of them in bloom. */
export function plantSprigs(list, material) {
  const rng = new Rng(21),
    v = [],
    n = [],
    u = [],
    c = [];
  list.forEach(([x, y, z, s, bloom], k) => {
    const t = rng.range(0, 6.28),
      tip = rng.range(-.9, .9),
      g = rng.range(.7, 1.15),
      tint = BLOOM[bloom] ?? [g, g, g * .9],
      w = bloom ? .08 : .25,
      cu = (k % 2) / 2 + .25,
      cv = ((k >> 1) % 2) / 2 + .25;
    for (const [p, r] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      v.push(
        x + (Math.cos(t) * p - Math.sin(t) * Math.sin(tip) * r) * s,
        y + Math.cos(tip) * r * s,
        z + (Math.sin(t) * p + Math.cos(t) * Math.sin(tip) * r) * s,
      );
      n.push(0, 1, 0);
      u.push(cu + p * w, cv + r * w);
      c.push(...tint);
    }
  });
  const g = new THREE.BufferGeometry();
  for (const [name, a, size] of [
    ['position', v, 3],
    ['normal', n, 3],
    ['uv', u, 2],
    ['color', c, 3],
  ])
    g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}
export const sprigMaterial = (assets, grounded) =>
  grounded(
    new THREE.MeshLambertMaterial({ map: assets.leaves, alphaTest: .4, side: THREE.DoubleSide, vertexColors: true }),
    (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
      );
    },
  );

const wild = (x, z) => x > WILD.x0 - 4 && x < WILD.x1 + 4 && z > WILD.z0 - 4 && z < 0;
/** Keep the hedges off Ridge Road, the farmyards and the lookout. */
const clear = (x, z) => {
  const r = onRoad(x, z);
  return (
    (r && Math.abs(r.d) < ROAD_W / 2 + 3) ||
    Math.hypot(x - LOOKOUT.x, z - LOOKOUT.z) < 15 ||
    RURAL.some(([x0, z0, x1, z1]) => x > x0 - 8 && x < x1 + 8 && z > z0 - 8 && z < z1 + 8)
  );
};
/** A round bush, thick to the ground: what the hedges are made of. Only ever seen as a picture. */
function bush(seed, leaves) {
  const rng = new Rng(seed),
    P = [],
    N = [],
    U = [],
    I = [];
  let n = 0;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (let k = 0; k < leaves; k++) {
    const a = rng.range(0, 6.28),
      h = Math.pow(rng.next(), .8),
      r = Math.sqrt(1 - h * h * .9) * rng.range(.55, 1.05),
      c = V(Math.cos(a) * r * 2, h * 1.75 + .1, Math.sin(a) * r * 2),
      s = rng.range(.36, .6),
      e = new THREE.Euler(rng.range(-.9, .9), rng.range(0, 6.28), rng.range(-.6, .6)),
      o = V(c.x, c.y + .3, c.z).normalize(),
      cell = Math.floor(rng.range(0, 4)),
      u0 = (cell % 2) / 2,
      v0 = Math.floor(cell / 2) / 2;
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].forEach(([x, y]) => {
      const p = V(x * s, y * s, 0)
        .applyEuler(e)
        .add(c);
      P.push(p.x, Math.max(-.02, p.y), p.z);
      N.push(o.x, o.y * .8 + .25, o.z);
      U.push(u0 + (x + 1) / 4, v0 + (y + 1) / 4);
    });
    I.push(n, n + 1, n + 2, n, n + 2, n + 3);
    n += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

let grove = null;
/** Called every frame with where the camera is. */
export const walkWoods = (x, z) => grove?.(x, z);
/** The woodland trees nearest you, as the same models the town's trees are; their pictures are left out meanwhile. */
function groveOf(scene, trees, known, around, q) {
  const most = q.rich ? 34 : 12,
    reach = q.rich ? 42 : 24,
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0),
    P = new THREE.Vector3(),
    S = new THREE.Vector3(),
    C = new THREE.Color();
  let sets = null,
    cx = 1e9,
    cz = 0;
  return (x, z) => {
    if (Math.hypot(x - cx, z - cz) < 4) return;
    cx = x;
    cz = z;
    const near = known
      .map((t) => [Math.hypot(t[0] - x, t[1] - z), t])
      .filter(([d]) => d < reach)
      .sort((a, b) => a[0] - b[0]);
    around.value.set(x, z, near.length > most ? near[most][0] : reach);
    if (!near.length && !sets) return;
    sets ??= trees.kinds.map(([trunk, crown], k) => {
      const a = new THREE.InstancedMesh(trunk, trees.wood, most),
        b = new THREE.InstancedMesh(crown, k === 3 ? trees.pine : trees.leaf, most);
      b.customDepthMaterial = trees.depth[k === 3 ? 1 : 0];
      a.castShadow = b.castShadow = a.receiveShadow = true;
      a.frustumCulled = b.frustumCulled = false;
      a.name = b.name = 'grove';
      scene.add(a, b);
      return [a, b];
    });
    for (const [a, b] of sets) a.count = b.count = 0;
    for (const [, [tx, tz, s, k]] of near.slice(0, most)) {
      const [a, b] = sets[k],
        j = a.count++;
      b.count++;
      M.compose(P.set(tx, heightAt(tx, tz) - .8 * s, tz), Q.setFromAxisAngle(Y, tx * 1.7 + tz), S.set(s, s, s));
      a.setMatrixAt(j, M);
      b.setMatrixAt(j, M);
      b.setColorAt(
        j,
        C.setHSL(k === 3 ? .27 : .22, k === 3 ? .1 : .22, (k === 3 ? .4 : .56) + Math.abs((tx * 3.1) % 1) * .12),
      );
    }
    for (const [a, b] of sets) {
      a.visible = b.visible = a.count > 0;
      a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
  };
}

/** The woods behind the town: pictures of a real tree on two crossed cards. */
export function plantWoods(scene, gl, trees, q) {
  const shrub = bush(3, q.rich ? 320 : 170),
    kinds = [...trees.kinds, [null, shrub]],
    maps = [...trees.maps, trees.maps[0]],
    MANY = kinds.length,
    SHRUB = MANY - 1;
  let R = 0,
    T = 0;
  for (const [, crown] of trees.kinds) {
    crown.computeBoundingBox();
    const { min, max } = crown.boundingBox;
    R = Math.max(R, -min.x, max.x, -min.z, max.z);
    T = Math.max(T, max.y);
  }
  R += .12;
  T += .12; /* a frame every tree fits in, twigs and all */
  const size = q.rich ? 512 : 256,
    stage = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-R, R, T, 0, .1, 20),
    target = new THREE.WebGLRenderTarget(size * MANY, size, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      colorSpace: THREE.NoColorSpace,
    });
  cam.position.set(0, 0, 10);
  const flat = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      'if (abs(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))).z) < .34) discard;      // a twig seen edge-on would be one long smear\n#include <map_fragment>',
    );
  };
  kinds.forEach(([trunk, crown], k) => {
    const a = new THREE.Mesh(crown, new THREE.MeshLambertMaterial({ map: maps[k], alphaTest: .4, side: THREE.DoubleSide }));
    a.material.onBeforeCompile = flat;
    const g = new THREE.Group();
    g.add(a);
    if (trunk) g.add(new THREE.Mesh(trunk, new THREE.MeshLambertMaterial({ color: '#4a3c30' })));
    else g.scale.setScalar(BUSHY);
    g.visible = false;
    g.userData.k = k;
    stage.add(g);
  });
  stage.add(new THREE.HemisphereLight('#ffffff', '#445038', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.8);
  sun.position.set(2, 4, 3);
  stage.add(sun);
  const was = gl.getRenderTarget(),
    tone = gl.toneMapping,
    auto = gl.autoClear;
  gl.toneMapping = THREE.NoToneMapping;
  gl.setRenderTarget(target);
  gl.setClearColor('#2c3a20', 0);
  gl.clear();
  gl.autoClear = false;
  stage.children
    .filter((g) => g.isGroup)
    .forEach((g) => {
      stage.children.forEach((o) => {
        if (o.isGroup) o.visible = o === g;
      });
      target.viewport.set(g.userData.k * size, 0, size, size);
      gl.setRenderTarget(target);
      gl.render(stage, cam);
    });
  target.viewport.set(0, 0, size * MANY, size);
  shrub.dispose();
  gl.setRenderTarget(was);
  gl.toneMapping = tone;
  gl.autoClear = auto;
  const rng = new Rng(77),
    many = { 22: 900, 34: 1500, 60: 2600, 120: 3800 }[q.crowd] ?? 1500,
    g = new THREE.BufferGeometry(),
    v = [],
    u = [],
    nn = [];
  for (const [x, z] of [
    [1, 0],
    [0, 1],
  ])
    for (const [a, b] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      v.push(a * R * x, b * T, a * R * z);
      u.push((a + 1) / 2, b);
      nn.push(0, 1, 0);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  const around = { value: new THREE.Vector3(0, 0, 0) }; /* the ring round you where the woods stand as real trees */
  const m = new THREE.MeshLambertMaterial({ map: target.texture, alphaTest: .35, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2((uv.x + floor(aCell)) / ${MANY}., uv.y);`)
      .replace('#include <common>', '#include <common>\nattribute float aCell; uniform vec3 uGrove;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nif (fract(aCell) > .1 && distance(instanceMatrix[3].xz, uGrove.xy) < uGrove.z) gl_Position = vec4(2., 2., 2., 1.);',
      );
    s.uniforms.uGrove = around;
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        'if (abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))) < .3) discard;      // the card at right angles to this one is the one to look at\n#include <map_fragment>',
      )
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  const hedge = Math.round(many * 1.25),
    mesh = new THREE.InstancedMesh(g, m, many + hedge + FOREST.length),
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0),
    P = new THREE.Vector3(),
    S = new THREE.Vector3(),
    C = new THREE.Color();
  let n = 0;
  const cell = new Float32Array(many + hedge + FOREST.length),
    firs = (y, r) =>
      r < Math.min(.7, Math.max(.1, (y - 10) / 34)); /* which of the four pictures: firs more often the higher up the hill */
  for (let k = 0; k < many * 12 && n < many; k++) {
    const x = rng.range(-290, WIDTH + 290),
      z = rng.range(-320, SHORE - 30),
      out = Math.max(-z, -x, x - WIDTH);
    if (wild(x, z)) continue;
    if (out < 9 || heightAt(x, z) < .4) continue;
    if (woodAt(x, z) < rng.next() * .3) continue;
    const s = rng.range(.9, 1.5);
    M.compose(P.set(x, heightAt(x, z) - .8 * s, z), Q.setFromAxisAngle(Y, rng.range(0, 3.14)), S.set(s, s, s));
    mesh.setMatrixAt(n, M);
    const f = firs(heightAt(x, z), rng.next());
    cell[n] = f ? 3 : n % 3;
    mesh.setColorAt(
      n,
      f
        ? C.setHSL(rng.range(.24, .32), .14, rng.range(.5, .85))
        : C.setHSL(rng.range(.17, .28), .2, rng.range(.4, .85)),
    );
    n++;
  }
  const known = [];
  // In the hills you can walk, the woods are the ones the rules know (core/land.js), each solid at its trunk.
  for (const [x, z, s] of FOREST) {
    M.compose(P.set(x, heightAt(x, z) - .8 * s, z), Q.setFromAxisAngle(Y, x * 1.7 + z), S.set(s, s, s));
    mesh.setMatrixAt(n, M);
    const f = firs(heightAt(x, z), (((x * 7.7 + z * 3.3) % 1) + 1) % 1);
    cell[n] = (f ? 3 : n % 3) + .5;
    mesh.setColorAt(n, C.setHSL(f ? .28 : .22, f ? .14 : .2, .55 + ((x * 3.1) % 1) * .2));
    known.push([x, z, s, f ? 3 : n % 3]);
    n++;
  }
  grove = groveOf(scene, trees, known, around, q);
  // Hedges along the edges of the fields: bushes growing into each other, and here and there a tree.
  for (const [step, along] of [
    [FIELD[0], 0],
    [FIELD[1], 1],
  ])
    for (let u = -9; u < 14; u++)
      for (let t = -420; t < 480 && n < many + hedge; t += rng.range(1.9, 3.1)) {
        const a = along ? t : u * step,
          b = along ? u * step : t,
          x = a * .94 - b * .34,
          z = a * .34 + b * .94,
          out = Math.max(-z, -x, x - WIDTH);
        if (
          out < 8 ||
          out > 170 ||
          z > SHORE - 34 ||
          heightAt(x, z) < .4 ||
          woodAt(x, z) > -.05 ||
          rng.chance(.12) ||
          (wild(x, z) && clear(x, z))
        )
          continue;
        const tree = rng.chance(.05),
          s = tree ? rng.range(.75, 1.1) : rng.range(.38, .6);
        M.compose(
          P.set(x, heightAt(x, z) - (tree ? .7 : .35) * s, z),
          Q.setFromAxisAngle(Y, rng.range(0, 3.14)),
          S.set(s, s * (tree ? 1 : rng.range(.75, 1.1)), s),
        );
        mesh.setMatrixAt(n, M);
        cell[n] = tree ? n % 3 : SHRUB;
        mesh.setColorAt(n, C.setHSL(.23, .14, rng.range(.4, .62)));
        n++;
      }
  g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1));
  mesh.count = n;
  mesh.computeBoundingSphere();
  mesh.name = 'woods';
  scene.add(mesh);
  plantMeadow(scene, q);
}

/** Long grass: tufts of blades with a few seed heads and wild flowers, drawn here (no photograph). */
function tuftPicture() {
  const W = 256,
    H = 128,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    rng = new Rng(64);
  for (let k = 0; k < 150; k++) {
    const x = W / 2 + rng.range(-1, 1) * rng.range(.2, 1) * W * .42,
      h = H * rng.range(.35, .98),
      lean = rng.range(-.35, .35) + ((x - W / 2) / W) * .9,
      t = rng.range(0, 1);
    g.strokeStyle = `rgb(${Math.round(120 + t * 105)},${Math.round(150 + t * 95)},${Math.round(100 + t * 80)})`;
    /* pale: each tuft takes the colour of the field it grows in */ g.lineWidth = rng.range(1.4, 2.6);
    g.beginPath();
    g.moveTo(x, H);
    g.quadraticCurveTo(x + lean * h * .3, H - h * .6, x + lean * h * .75, H - h);
    g.stroke();
    if (rng.chance(.08)) {
      g.fillStyle = '#c9b98a';
      g.beginPath();
      g.ellipse(x + lean * h * .75, H - h, 2, 6, lean, 0, 6.3);
      g.fill();
    }
  }
  for (let k = 0; k < 7; k++) {
    const x = W / 2 + rng.range(-.36, .36) * W,
      y = H * rng.range(.15, .5);
    g.fillStyle = rng.pick(['#f4f0e0', '#f0d04a', '#c890d8', '#f4f0e0']);
    g.beginPath();
    g.arc(x, y, rng.range(2.2, 3.6), 0, 6.3);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Outside the town wall: long grass, wild flowers, bushes and rocks, thickest by the wall and the field edges, so the
 *  ground between the town and the woods is not bare. None of it is in the way: rocks lie only where nobody can walk. */
function plantMeadow(scene, q) {
  const rng = new Rng(515),
    many = { 12: 1600, 22: 3200, 34: 6000, 60: 8000, 120: 10000 }[q.crowd] ?? 6000,
    g = new THREE.BufferGeometry(),
    v = [],
    u = [],
    nn = [];
  for (const [x, z] of [
    [1, 0],
    [.5, .866],
    [-.5, .866],
  ])
    for (const [a, h] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      v.push(a * .5 * x, h * .5, a * .5 * z);
      u.push((a + 1) / 2, h);
      nn.push(0, 1, 0);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  const m = new THREE.MeshLambertMaterial({ map: tuftPicture(), alphaTest: .4, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
  };
  const mesh = new THREE.InstancedMesh(g, m, many),
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0),
    P = new THREE.Vector3(),
    S = new THREE.Vector3(),
    C = new THREE.Color();
  let n = 0;
  for (let k = 0; k < many * 8 && n < many; k++) {
    const x = rng.range(-130, WIDTH + 130),
      z = rng.range(-150, SHORE - 34),
      out = Math.max(-z, -x, x - WIDTH);
    if (out < 1.6 || out > 70 || clear(x, z)) continue;
    if (rng.next() > Math.max(.06, 1 - out / 30)) continue;
    const y = heightAt(x, z);
    if (y < .2 && z > 0) continue;
    const s = rng.range(1.1, 2.1);
    M.compose(
      P.set(x, y - .06, z),
      Q.setFromAxisAngle(Y, rng.range(0, 3.14)),
      S.set(s * rng.range(1, 1.6), s * rng.range(.55, .9), s),
    );
    mesh.setMatrixAt(n, M);
    mesh.setColorAt(n, C.setRGB(...field(x, z, y)).multiplyScalar(rng.range(.34, .5)));
    /* the ground's own picture darkens the fields by about half */ n++;
  }
  mesh.count = n;
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  mesh.name = 'meadow';
  scene.add(mesh);
  // Rocks, half sunk, on the slopes beside the town where nobody walks (the hills you can walk have their own ground).
  const rock = new THREE.IcosahedronGeometry(1, 1),
    pos = rock.attributes.position,
    r2 = new Rng(9);
  for (let k = 0; k < pos.count; k++) {
    const f = r2.range(.78, 1.12);
    pos.setXYZ(k, pos.getX(k) * f, pos.getY(k) * f * .7, pos.getZ(k) * f);
  }
  rock.computeVertexNormals();
  const stones = new THREE.InstancedMesh(rock, new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), 160);
  let s = 0;
  for (let k = 0; k < 4000 && s < 160; k++) {
    const x = rng.range(-140, WIDTH + 140),
      z = rng.range(-20, SHORE - 40),
      out = Math.max(-x, x - WIDTH);
    if (out < 4 || out > 130 || wild(x, z) || z < 2) continue;
    const y = heightAt(x, z);
    if (y < .3) continue;
    const big = rng.chance(.15) ? rng.range(1.2, 2.2) : rng.range(.3, .9);
    M.compose(
      P.set(x, y - big * .35, z),
      Q.setFromEuler(new THREE.Euler(rng.range(-.3, .3), rng.range(0, 6.3), rng.range(-.3, .3))),
      S.set(big * rng.range(.8, 1.4), big, big),
    );
    stones.setMatrixAt(s, M);
    stones.setColorAt(s, C.set('#6e695f').multiplyScalar(rng.range(.42, .66)));
    s++;
  }
  stones.count = s;
  stones.computeBoundingSphere();
  stones.receiveShadow = true;
  stones.name = 'rocks';
  scene.add(stones);
}
