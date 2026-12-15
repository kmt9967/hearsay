// Small things that make the streets look lived in. All of it is for the eye only: nothing here blocks anyone's way.
import * as THREE from 'three';
import { BUILDINGS, DOORS, PLACES, SHORE, WIDTH } from '../core/city.js';
import { color } from './builder.js';
import { radial } from './materials.js';

/** A leafy clump: a ball whose points are pushed about, so no two look alike. */
function clump(b, x, y, z, r, col, rng) {
  const g = new THREE.IcosahedronGeometry(r, 1).attributes.position, moved = new Map(), q = [];
  for (let k = 0; k < g.count; k++) {
    const id = `${g.getX(k).toFixed(2)},${g.getY(k).toFixed(2)},${g.getZ(k).toFixed(2)}`;
    if (!moved.has(id)) moved.set(id, rng.range(.82, 1.14));
    const s = moved.get(id); q.push(new THREE.Vector3(x + g.getX(k) * s, y + g.getY(k) * s * .86, z + g.getZ(k) * s));
  }
  for (let k = 0; k < q.length; k += 3) b.tri(q[k], q[k + 1], q[k + 2], color(col).clone().offsetHSL(0, 0, ((q[k].y - y) / r) * .05 + rng.range(-.012, .012)));
}

export function tree(b, x, z, s, col, rng) {
  const lean = rng.range(-.25, .25), top = 2.5 * s;
  for (const [x0, y0, w0, x1, y1, w1] of [[0, 0, .24, lean * .5, top * .6, .17], [lean * .5, top * .6, .17, lean, top * 1.35, .08]]) {
    const at = (cx, y, w) => [[-w, w], [w, w], [w, -w], [-w, -w]].map(([u, v]) => new THREE.Vector3(x + cx + u * s, y, z + v * s)), lo = at(x0, y0, w0), hi = at(x1, y1, w1);
    for (let k = 0; k < 4; k++) b.quad(lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k], color('#5a4434'));
  }
  clump(b, x + lean, 3.7 * s, z, 1.6 * s, col, rng);
  for (let k = 0; k < 4; k++) { const a = k * 1.7 + rng.range(0, 1); clump(b, x + lean + Math.cos(a) * 1.05 * s, (3 + rng.range(-.2, .9)) * s, z + Math.sin(a) * 1.05 * s, rng.range(.85, 1.15) * s, col, rng); }
}

const PROPS = {
  planter(b, x, z, o, rng) { b.box(x - .55, .14, z - .25, x + .55, .6, z + .25, '#8a5a44'); for (let k = -1; k < 2; k++) clump(b, x + k * .32, .74, z, .24, rng.pick(['#5d8054', '#4d7350', '#b5543c', '#d9a441', '#a56a9c']), rng); },
  bench(b, x, z, o) {
    b.box(x - .85, .52, z - .22, x + .85, .59, z + .22, '#7c5f45'); b.box(x - .85, .75, z - o * .24 - .03, x + .85, 1.05, z - o * .24 + .03, '#7c5f45');
    for (const u of [-.75, .67]) { b.box(x + u, .14, z - .2, x + u + .08, .52, z + .2, '#2c3038'); b.box(x + u, .5, z - o * .24 - .03, x + u + .08, 1.05, z - o * .24 + .03, '#2c3038'); }
  },
  crates(b, x, z, o, rng) { b.box(x - .5, .14, z - .3, x + .1, .74, z + .3, '#8a6a48'); b.box(x + .16, .14, z - .25, x + .66, .6, z + .25, '#9a7a52'); if (rng.chance(.6)) b.box(x - .42, .74, z - .24, x + .06, 1.2, z + .24, '#7a5c40'); },
  barrel(b, x, z) {
    for (const u of [-.32, .34]) for (const [r, y0, y1, c] of [[.25, .14, .3, '#6b4a36'], [.27, .3, .36, '#2c3038'], [.29, .36, .68, '#7a553c'], [.27, .68, .74, '#2c3038'], [.25, .74, .9, '#6b4a36']]) b.box(x + u - r, y0, z - r, x + u + r, y1, z + r, c);
  },
  board(b, x, z, o, rng) { b.box(x - .35, .14, z - .06, x + .35, 1.15, z + .06, '#5b4636'); b.box(x - .28, .3, z + o * .06 - .01, x + .28, 1.07, z + o * .06 + .01, rng.pick(['#26302c', '#2b2d3a'])); for (let k = 0; k < 3; k++) b.box(x - .2, .9 - k * .2, z + o * .075 - .005, x + rng.range(0, .2), .95 - k * .2, z + o * .075 + .005, '#d8d2c4'); },
};
const BY = { hill: ['planter', 'bench', 'planter'], terraces: ['bench', 'planter', 'barrel'], market: ['crates', 'board', 'planter', 'barrel'], works: ['crates', 'barrel'], docks: ['barrel', 'crates', 'crates'] };

export function dress(b, rng) {
  for (const h of BUILDINGS) for (const [z, o] of [[h.z0, -1], [h.z1, 1]]) {
    const m = (h.x0 + h.x1) / 2;
    for (const side of [-1, 1]) if (rng.chance(.55)) PROPS[rng.pick(BY[h.district])](b, m + side * rng.range(3.2, Math.max(3.4, (h.x1 - h.x0) / 2 - 1.2)), z + o * .5, o, rng);
    // A pipe down one corner.
    b.box(h.x0 + .3, .14, Math.min(z, z + o * .12), h.x0 + .42, h.h - .5, Math.max(z, z + o * .12), '#4a4f57');
  }
  // Strings of little flags over the market streets and by the ferry.
  const flags = ['#d06a4a', '#e6dfcf', '#4f9c8f', '#d9a441', '#8c5a94'];
  const string = (x0, z0, x1, z1, y) => {
    const n = 14, sag = (t) => y - Math.sin(t * Math.PI) * .9, dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    for (let k = 0; k < n; k++) {
      const t = (k + .5) / n, x = x0 + dx * t, z = z0 + dz * t, yy = sag(t), A = new THREE.Vector3(x - ux * .22, yy, z - uz * .22), B = new THREE.Vector3(x + ux * .22, yy, z + uz * .22), C = new THREE.Vector3(x, yy - .5, z);
      b.tri(A, C, B, flags[k % 5]); b.tri(B, C, A, flags[k % 5]);
    }
  };
  for (let x = 50; x < WIDTH - 40; x += 22) string(x, 134.4, x + 5, 141.6, 6.2);
  for (const id of ['market', 'cafe', 'bar']) if (DOORS[id]) string(DOORS[id].x - 9, DOORS[id].z, DOORS[id].x + 9, DOORS[id].z, 5.2);
  for (let x = 14; x < WIDTH; x += 11) { b.box(x - .18, .0, SHORE - 2.1, x + .18, .85, SHORE - 1.74, '#2c3038'); b.box(x - .26, .7, SHORE - 2.18, x + .26, .85, SHORE - 1.66, '#3c414b'); }   // bollards along the quay
}

/** The painted names over the doors, all on one picture. */
export function signs(scene) {
  const list = BUILDINGS.filter((h) => h.place), W = 512, H = 64, c = document.createElement('canvas'), n = list.length; c.width = W; c.height = H * n;
  const x = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const paint = () => {
    x.clearRect(0, 0, W, H * n); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#1b1d2a';
    list.forEach((h, k) => { const t = PLACES[h.place].name.replace(/^the /i, '').toUpperCase(); let px = 46; do x.font = `700 ${px}px "Bricolage Grotesque Variable", Georgia, serif`; while (x.measureText(t).width > W - 30 && (px -= 2) > 16); x.fillText(t, W / 2, H * k + H / 2 + 2); });
    tex.needsUpdate = true;
  };
  paint(); document.fonts?.load('700 46px "Bricolage Grotesque Variable"').then(paint, () => {});
  const pos = [], uv = [], nor = [];
  list.forEach((h, k) => {
    const s = PLACES[h.place].door === 's', o = s ? 1 : -1, z = (s ? h.z1 : h.z0) + o * .27, m = (h.x0 + h.x1) / 2, a = m - 3.3 * o, e = m + 3.3 * o, v0 = 1 - (k + 1) / n, v1 = 1 - k / n;
    pos.push(a, 3.4, z, e, 3.4, z, e, 4.225, z, a, 3.4, z, e, 4.225, z, a, 4.225, z); uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1); for (let q = 0; q < 6; q++) nor.push(0, 0, o);
  });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false })));
}

/** Chimney smoke and gulls: two draw calls that move on their own. */
export function life(scene, rng) {
  const group = new THREE.Group(), N = 7, stacks = BUILDINGS.filter((_, k) => k % 3 === 0).slice(0, 26).map((h) => ({ x: rng.range(h.x0 + 2, h.x1 - 2), z: rng.range(h.z0 + 2, h.z1 - 2), y: h.h + 4.4, s: rng.range(0, 1) }));
  const pos = new Float32Array(stacks.length * N * 3), seed = new Float32Array(stacks.length * N);
  stacks.forEach((c, i) => { for (let k = 0; k < N; k++) { pos.set([c.x, c.y, c.z], (i * N + k) * 3); seed[i * N + k] = (k / N + c.s) % 1; } });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const time = { value: 0 }, tint = { value: new THREE.Color() };
  const puff = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: time, uTint: tint, uMap: { value: radial() } },
    vertexShader: `attribute float aSeed; uniform float uT; varying float vA;
      void main() { float k = fract(aSeed + uT * .055); vec3 p = position + vec3(k * 5. + sin(k * 9. + position.x) * .5, k * 9., -k * 2.); vA = (1. - k) * min(1., k * 9.) * .34;
        vec4 e = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; gl_PointSize = (1.2 + k * 3.6) * 620. / max(1., -e.z); }`,
    fragmentShader: 'uniform sampler2D uMap; uniform vec3 uTint; varying float vA; void main() { gl_FragColor = vec4(uTint, texture2D(uMap, gl_PointCoord).r * vA); }',
  }));
  puff.frustumCulled = false;
  const wing = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .5, 0, 0, -.35, 1.5, .0, -.3, 0, 0, .5, -1.5, .0, -.3, 0, 0, -.35], 3));
  const gm = new THREE.MeshBasicMaterial({ color: '#f2f0e8', side: THREE.DoubleSide });
  gm.onBeforeCompile = (s) => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += abs(position.x) * (.25 + .45 * sin(uT * 7. + float(gl_InstanceID) * 2.1) * step(.2, fract(uT * .11 + float(gl_InstanceID) * .37)));'); };
  const birds = new THREE.InstancedMesh(wing, gm, 16); birds.frustumCulled = false;
  const orbit = Array.from({ length: 16 }, () => ({ x: rng.range(50, WIDTH - 30), z: SHORE + rng.range(-25, 45), r: rng.range(9, 30), y: rng.range(13, 30), w: rng.range(.12, .3) * (rng.chance(.5) ? 1 : -1), p: rng.range(0, 6) }));
  const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(.62, .62, .62);
  group.add(puff, birds); scene.add(group);
  return (t, low, night) => {
    time.value = t % 3600; tint.value.copy(low).lerp(new THREE.Color('#ffffff'), .35 * (1 - night)); gm.color.set('#f2f0e8').multiplyScalar(1 - night * .65);
    orbit.forEach((o, i) => { const a = o.p + t * o.w; birds.setMatrixAt(i, M.compose(P.set(o.x + Math.cos(a) * o.r, o.y + Math.sin(t * .4 + i) * 1.4, o.z + Math.sin(a) * o.r), Q.setFromEuler(E.set(0, o.w > 0 ? -a : Math.PI - a, o.w > 0 ? -.3 : .3, 'YXZ')), S)); });
    birds.instanceMatrix.needsUpdate = true;
  };
}

/** Rain round the camera: one draw call, moved in the shader. */
export function rainfall(scene) {
  const N = 3600, pos = new Float32Array(N * 6), end = new Float32Array(N * 2), rng = { next: ((x) => () => (x = (x * 16807) % 2147483647) / 2147483647)(5) };
  for (let k = 0; k < N; k++) { const x = rng.next() * 32, y = rng.next() * 18, z = rng.next() * 32; pos.set([x, y, z, x, y, z], k * 6); end[k * 2 + 1] = 1; }
  const u = { uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uA: { value: 0 }, uC: { value: new THREE.Color() } };
  const m = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('aEnd', new THREE.BufferAttribute(end, 1)), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute float aEnd; uniform float uT; uniform vec3 uEye; varying float vA;
      void main() { vec3 p = position; p.y -= uT * 21.; p.x -= uT * 2.5; p -= uEye; p = mod(p, vec3(32., 18., 32.)) - vec3(16., 9., 16.); vA = (1. - length(p.xz) / 16.) * (1. - aEnd * .55); p += uEye; p.y += aEnd * .62; p.x += aEnd * .07;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: 'uniform float uA; uniform vec3 uC; varying float vA; void main() { gl_FragColor = vec4(uC, vA * uA * .85); }',
  }));
  m.frustumCulled = false; scene.add(m);
  return (t, eye, amount, col) => { m.visible = amount > .02; if (!m.visible) return; u.uT.value = t % 576; u.uEye.value.copy(eye); u.uA.value = amount; u.uC.value.copy(col).lerp(new THREE.Color('#ffffff'), .45); };
}
