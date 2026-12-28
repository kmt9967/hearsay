// The painted names over the doors, chimney smoke, gulls and rain.
import { banks } from './banks.js';
import * as THREE from 'three';
import { BUILDINGS, PLACES, SHORE, VENUES, WIDTH } from '../core/city.js';
import { TOP, X0, X1, Z0, Z1 } from '../core/decks.js';
import { radial } from './materials.js';

/** The painted names over the doors, all on one picture. */
export function signs(scene, grounded) {
  const list = BUILDINGS.filter((h) => h.place || (h.venue && h.venue !== 'grand')),
    W = 512,
    H = 64,
    c = document.createElement('canvas'),
    n = list.length;
  c.width = W;
  c.height = H * n;
  const x = c.getContext('2d'),
    tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const paint = () => {
    x.clearRect(0, 0, W, H * n);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#f0dfae';
    list.forEach((h, k) => {
      const v = VENUES[h.venue],
        t = v?.board ?? (v ?? PLACES[h.place]).name.replace(/^the /i, '').toUpperCase();
      let px = 46;
      if (v) {
        x.fillStyle = '#23201f';
        x.fillRect(0, H * k, W, H);
        x.fillStyle = v.sign;
        x.fillRect(4, H * k + H - 7, W - 8, 4);
        x.fillStyle = '#f0dfae';
      }
      /* the east side's fronts are pale: their names get a board behind them */ do
        x.font = `700 ${px}px "Bricolage Grotesque Variable", Georgia, serif`;
      while (x.measureText(t).width > W - 30 && (px -= 2) > 16);
      x.fillText(t, W / 2, H * k + H / 2 + 2);
    });
    tex.needsUpdate = true;
  };
  paint();
  document.fonts?.load('700 46px "Bricolage Grotesque Variable"').then(paint, () => {});
  const pos = [],
    uv = [],
    nor = [];
  list.forEach((h, k) => {
    const s = (h.venue ? h.front : PLACES[h.place].door) === 's',
      o = s ? 1 : -1,
      z = (s ? h.z1 : h.z0) + o * .17,
      m = (h.x0 + h.x1) / 2,
      a = m - 3.3 * o,
      e = m + 3.3 * o,
      v0 = 1 - (k + 1) / n,
      v1 = 1 - k / n;
    pos.push(a, 3.27, z, e, 3.27, z, e, 4.03, z, a, 3.27, z, e, 4.03, z, a, 4.03, z);
    uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
    for (let q = 0; q < 6; q++) nor.push(0, 0, o);
  });
  const g = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    .setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  scene.add(
    new THREE.Mesh(
      g,
      grounded(
        new THREE.MeshLambertMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      ),
    ),
  );
}

/** Chimney smoke and gulls: two draw calls that move on their own. */
export function life(scene, rng) {
  const group = new THREE.Group(),
    N = 14,
    stacks = BUILDINGS.filter((_, k) => k % 3 === 0)
      .slice(0, 26)
      .map((h) => ({ x: rng.range(h.x0 + 2, h.x1 - 2), z: rng.range(h.z0 + 2, h.z1 - 2), y: h.h + 4.4, s: rng.range(0, 1) }));
  const pos = new Float32Array(stacks.length * N * 3),
    seed = new Float32Array(stacks.length * N);
  stacks.forEach((c, i) => {
    for (let k = 0; k < N; k++) {
      pos.set([c.x, c.y, c.z], (i * N + k) * 3);
      seed[i * N + k] = (k / N + c.s) % 1;
    }
  });
  const g = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(pos, 3))
    .setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const time = { value: 0 },
    tint = { value: new THREE.Color() };
  const puff = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: time, uTint: tint, uMap: { value: radial() }, fogBank: { value: banks } },
      vertexShader: `attribute float aSeed; uniform float uT; uniform vec4 fogBank; varying float vA;
      void main() { float k = fract(aSeed + uT * .055); vec3 p = position + vec3(k * 6. + sin(k * 9. + position.x) * .6 + sin(aSeed * 40.) * k, k * 8. + cos(aSeed * 57.) * k * .8, -k * 2.); vA = (1. - k) * min(1., k * 6.) * .3;
        vec4 e = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; gl_PointSize = (1.6 + k * 6.) * 620. / max(1., -e.z); vA *= mix(1., smoothstep(90., 15., -e.z), fogBank.w); }` /* smoke is lost in fog like anything else */,
      fragmentShader:
        'uniform sampler2D uMap; uniform vec3 uTint; varying float vA; void main() { gl_FragColor = vec4(uTint, texture2D(uMap, gl_PointCoord).r * vA); }',
    }),
  );
  puff.frustumCulled = false;
  // A gull: a slim body, a tail, and long bent wings with dark tips.
  const V = [],
    C = [],
    tri = (...q) => {
      for (const [p, d] of q) {
        V.push(...p);
        C.push(...(d ? [.16, .17, .19] : [1, 1, 1]));
      }
    },
    nose = [0, .02, .52],
    tail = [0, .03, -.5],
    top = [0, .13, .05],
    low = [0, -.1, .08];
  for (const s of [1, -1]) {
    const side = [s * .11, .02, .05],
      a = [s * .1, .06, .22],
      b = [s * .1, .06, -.12],
      c = [s * .72, .2, .3],
      d = [s * .74, .2, -.04],
      e = [s * 1.22, .13, .08],
      f = [s * 1.2, .13, -.1],
      g2 = [s * 1.62, .04, -.22];
    tri([nose], [side], [top]);
    tri([top], [side], [tail]);
    tri([nose], [low], [side]);
    tri([side], [low], [tail]);
    tri([a], [c], [d]);
    tri([a], [d], [b]);
    tri([c], [e], [f]);
    tri([c], [f], [d]);
    tri([e, 1], [g2, 1], [f, 1]);
    tri([tail], [[s * .13, .03, -.72]], [[0, .03, -.7]]);
  }
  const wing = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(V, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  wing.computeVertexNormals();
  const gm = new THREE.MeshLambertMaterial({ color: '#f2f0e8', side: THREE.DoubleSide, vertexColors: true });
  gm.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed.y += abs(position.x) * (.25 + .45 * sin(uT * 7. + float(gl_InstanceID) * 2.1) * step(.2, fract(uT * .11 + float(gl_InstanceID) * .37)));',
      );
  };
  const birds = new THREE.InstancedMesh(wing, gm, 16);
  birds.frustumCulled = false;
  const orbit = Array.from({ length: 16 }, () => ({
    x: rng.range(50, WIDTH - 30),
    z: SHORE + rng.range(-25, 45),
    r: rng.range(9, 30),
    y: rng.range(13, 30),
    w: rng.range(.12, .3) * (rng.chance(.5) ? 1 : -1),
    p: rng.range(0, 6),
  }));
  const M = new THREE.Matrix4(),
    E = new THREE.Euler(),
    Q = new THREE.Quaternion(),
    P = new THREE.Vector3(),
    S = new THREE.Vector3(.62, .62, .62);
  group.add(puff, birds);
  scene.add(group);
  return (t, low, night) => {
    time.value = t % 3600;
    tint.value.copy(low).lerp(new THREE.Color('#ffffff'), .35 * (1 - night));
    orbit.forEach((o, i) => {
      const a = o.p + t * o.w;
      birds.setMatrixAt(
        i,
        M.compose(
          P.set(o.x + Math.cos(a) * o.r, o.y + Math.sin(t * .4 + i) * 1.4, o.z + Math.sin(a) * o.r),
          Q.setFromEuler(E.set(0, o.w > 0 ? -a : Math.PI - a, o.w > 0 ? -.3 : .3, 'YXZ')),
          S,
        ),
      );
    });
    birds.instanceMatrix.needsUpdate = true;
  };
}

/** Rain round the camera: one draw call, moved in the shader. */
export function rainfall(scene) {
  const N = 3600,
    pos = new Float32Array(N * 6),
    end = new Float32Array(N * 2),
    rng = {
      next: (
        (x) => () =>
          (x = (x * 16807) % 2147483647) / 2147483647
      )(5),
    };
  for (let k = 0; k < N; k++) {
    const x = rng.next() * 32,
      y = rng.next() * 18,
      z = rng.next() * 32;
    pos.set([x, y, z, x, y, z], k * 6);
    end[k * 2 + 1] = 1;
  }
  const u = { uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uA: { value: 0 }, uC: { value: new THREE.Color() } };
  const m = new THREE.LineSegments(
    new THREE.BufferGeometry()
      .setAttribute('position', new THREE.BufferAttribute(pos, 3))
      .setAttribute('aEnd', new THREE.BufferAttribute(end, 1)),
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float aEnd; uniform float uT; uniform vec3 uEye; varying float vA;
      void main() { vec3 p = position; p.y -= uT * 21.; p.x -= uT * 2.5; p -= uEye; p = mod(p, vec3(32., 18., 32.)) - vec3(16., 9., 16.); vA = (1. - length(p.xz) / 16.) * (1. - aEnd * .55); p += uEye; if (p.x > ${X0.toFixed(1)} && p.x < ${X1.toFixed(1)} && p.z > ${Z0.toFixed(1)} && p.z < ${Z1.toFixed(1)} && p.y < ${TOP.toFixed(1)}) vA = 0.;      /* none under the decks of the car park */
        p.y += aEnd * .62; p.x += aEnd * .07;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader:
        'uniform float uA; uniform vec3 uC; varying float vA; void main() { gl_FragColor = vec4(uC, vA * uA * .85); }',
    }),
  );
  m.frustumCulled = false;
  scene.add(m);
  return (t, eye, amount, col) => {
    m.visible = amount > .02;
    if (!m.visible) return;
    u.uT.value = t % 576;
    u.uEye.value.copy(eye);
    u.uA.value = amount;
    u.uC.value.copy(col).lerp(new THREE.Color('#ffffff'), .45);
  };
}
