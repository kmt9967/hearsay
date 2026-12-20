// Trees: a branching trunk with bark, and leaves as many small pictures of twigs, lit as one soft round crown. The woods on the
// hills are flat pictures of the same trees, taken when the game starts.
import * as THREE from 'three';
import { SHORE, WIDTH } from '../core/city.js';
import { Rng } from '../core/rng.js';
import { shared, surfaceMaterial } from './materials.js';
import { Mesh } from './mesh.js';
import { GARDEN_TREES, STREET_TREES, heightAt, FIELD, woodAt } from './town.js';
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

export function plantTrees(scene, assets, q, grounded) {
  const wood = surfaceMaterial(assets, q.rich),
    sway = (s) => {
      s.vertexShader = s.vertexShader
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
      { float ph = instanceMatrix[3].x * .7 + instanceMatrix[3].z; transformed.x += (sin(uT * 1.3 + ph) * .05 + sin(uT * 3.1 + position.x * 3. + ph) * .018) * max(0., position.y - 2.); transformed.z += sin(uT * 1.7 + ph + position.y) * .03 * max(0., position.y - 2.); }`,
        )
        .replace('#include <common>', '#include <common>\nuniform float uT;');
      s.uniforms.uT = shared.uTime;
    };
  const leaf = grounded(new THREE.MeshLambertMaterial({ map: assets.leaves, alphaTest: .42, side: THREE.DoubleSide }), (s) => {
    sway(s);
    /* leaves right at the camera thin out to nothing, so it never sits inside a crown */ s.fragmentShader = s.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        'float nearBy = length(vViewPosition); if (nearBy < 4.2 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > smoothstep(1.8, 4.2, nearBy)) discard;\nvec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb *= .62 + .5 * smoothstep(2., 5., vWorld.y);',
      );
  });
  const depth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: assets.leaves,
    alphaTest: .42,
    side: THREE.DoubleSide,
  });
  depth.onBeforeCompile = sway;
  const spots = [...GARDEN_TREES, ...STREET_TREES],
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0),
    P = new THREE.Vector3(),
    S = new THREE.Vector3(),
    C = new THREE.Color(),
    kinds = [1, 2, 3].map((k) => grow(k * 7, q.rich ? 300 : 130));
  const tile = ([x, z]) => `${Math.floor(x / 132)},${Math.floor(z / 132)}`,
    tiles = [
      ...new Set(spots.map(tile)),
    ]; /* planted by area, so the ones behind you or too far to throw a shadow here are skipped */
  kinds.forEach(([trunk, crown], kind) =>
    tiles.forEach((t) => {
      const mine = spots.filter((o, k) => k % 3 === kind && tile(o) === t);
      if (!mine.length) return;
      const a = new THREE.InstancedMesh(trunk, wood, mine.length),
        b = new THREE.InstancedMesh(crown, leaf, mine.length);
      b.customDepthMaterial = depth;
      a.castShadow = b.castShadow = a.receiveShadow = true;
      mine.forEach(([x, z, s], k) => {
        M.compose(P.set(x, .12, z), Q.setFromAxisAngle(Y, x * 3.1 + z), S.set(s, s * 1.05, s));
        a.setMatrixAt(k, M);
        b.setMatrixAt(k, M);
        b.setColorAt(k, C.setHSL(.2 + ((x * 7.3) % 1) * .07, .22, .74 + ((z * 3.7) % 1) * .2));
      });
      a.computeBoundingSphere();
      b.computeBoundingSphere();
      scene.add(a, b);
    }),
  );
  return { kinds, leaf, wood };
}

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
/** The woods behind the town: pictures of a real tree on two crossed cards. */
export function plantWoods(scene, gl, trees, q) {
  const size = 256,
    stage = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-2.9, 2.9, 5.9, 0, .1, 20),
    target = new THREE.WebGLRenderTarget(size * 3, size, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      colorSpace: THREE.NoColorSpace,
    });
  cam.position.set(0, 0, 10);
  trees.kinds.forEach(([trunk, crown], k) => {
    const lit = trees.leaf.map,
      a = new THREE.Mesh(crown, new THREE.MeshLambertMaterial({ map: lit, alphaTest: .4, side: THREE.DoubleSide })),
      b = new THREE.Mesh(trunk, new THREE.MeshLambertMaterial({ color: '#4a3c30' }));
    a.position.x = b.position.x = 0;
    const g = new THREE.Group();
    g.add(a, b);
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
  target.viewport.set(0, 0, size * 3, size);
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
      v.push(a * 2.9 * x, b * 5.9, a * 2.9 * z);
      u.push((a + 1) / 2, b);
      nn.push(0, 1, 0);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  const m = new THREE.MeshLambertMaterial({ map: target.texture, alphaTest: .35, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv = vec2((uv.x + mod(float(gl_InstanceID), 3.)) / 3., uv.y);',
    );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
  };
  const hedge = Math.round(many * .9),
    mesh = new THREE.InstancedMesh(g, m, many + hedge + FOREST.length),
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0),
    P = new THREE.Vector3(),
    S = new THREE.Vector3(),
    C = new THREE.Color();
  let n = 0;
  for (let k = 0; k < many * 12 && n < many; k++) {
    const x = rng.range(-290, WIDTH + 290),
      z = rng.range(-320, SHORE - 30),
      out = Math.max(-z, -x, x - WIDTH);
    if (wild(x, z)) continue;
    if (out < 9 || heightAt(x, z) < .4) continue;
    if (woodAt(x, z) < rng.next() * .3) continue;
    const s = rng.range(1, 1.75);
    M.compose(P.set(x, heightAt(x, z) - 1.5 * s, z), Q.setFromAxisAngle(Y, rng.range(0, 3.14)), S.set(s * 1.2, s, s * 1.2));
    mesh.setMatrixAt(n, M);
    mesh.setColorAt(n, C.setHSL(rng.range(.17, .28), .2, rng.range(.4, .85)));
    n++;
  }
  // In the hills you can walk, the woods are the ones the rules know (core/land.js), each solid at its trunk.
  for (const [x, z, s] of FOREST) {
    M.compose(P.set(x, heightAt(x, z) - 1.5 * s, z), Q.setFromAxisAngle(Y, x * 1.7 + z), S.set(s, s, s));
    mesh.setMatrixAt(n, M);
    mesh.setColorAt(n, C.setHSL(.22, .2, .55 + ((x * 3.1) % 1) * .2));
    n++;
  }
  // Hedges along the edges of the fields: the same trees, small and deep in the ground.
  for (const [step, along] of [
    [FIELD[0], 0],
    [FIELD[1], 1],
  ])
    for (let u = -9; u < 14; u++)
      for (let t = -420; t < 480 && n < many + hedge; t += rng.range(2.6, 4.4)) {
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
        const s = rng.chance(.07) ? rng.range(.8, 1.2) : rng.range(.42, .62),
          deep = s > .7 ? .9 : 1.5;
        M.compose(
          P.set(x, heightAt(x, z) - deep * s * 1.5, z),
          Q.setFromAxisAngle(Y, rng.range(0, 3.14)),
          S.set(s * 1.5, s, s * 1.5),
        );
        mesh.setMatrixAt(n, M);
        mesh.setColorAt(n, C.setHSL(.23, .14, rng.range(.4, .62)));
        n++;
      }
  mesh.count = n;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}
