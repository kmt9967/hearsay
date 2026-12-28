// Traffic lights, stop signs and the paint at controlled junctions. The places and the rules come from core/roads.js, so what
// you see is what the traffic obeys. Each light stands on the kerb before its stop line, with a head on the post and another
// on an arm over the lane; the lit lamps are glowing points that change with the game clock.
import * as THREE from 'three';
import { SIGNS, WALKS, DIR, STOP_LINE, CROSS, arms, centre, control, rule, light, walkSign } from '../core/roads.js';

const DARK = '#1c1e1c',
  POST = '#3a3d3a',
  RED = '#c8281e',
  WHITE = '#f2efe6',
  LINE = '#e8e4da';
/** For a sign: the way it faces (towards the cars it governs), the car's left, and the car's right. */
const frame = (s) => {
  const [dx, dz] = DIR[s.d];
  return { fx: -dx, fz: -dz, lx: dz, lz: -dx, rx: -dz, rz: dx };
};
/** Where the lamps of a light are: [x, y, z, which] with which 0 red, 1 amber, 2 green; on the arm and on the post. */
export function lampsOf(s) {
  const { fx, fz, lx, lz } = frame(s),
    out = [],
    over = { x: s.x + lx * 2.45 + fx * .19, z: s.z + lz * 2.45 + fz * .19 },
    near = { x: s.x + fx * .27, z: s.z + fz * .27 };
  for (let k = 0; k < 3; k++) {
    out.push([over.x, 5.2 - k * .3, over.z, k]);
    out.push([near.x, 3.05 - k * .27, near.z, k]);
  }
  return out;
}

/** Draws the signs and lights that belong to junction (i, j), and the stop lines and crossings round it. */
export function junction(m, i, j, far) {
  for (const s of SIGNS)
    if (s.i === i && s.j === j)
      m.hold('post', s.x, s.z, 0, () => (s.kind === 'light' ? signal(m, s, far) : stop(m, s, far)), true);
  for (const w of WALKS)
    if (w.i === i && w.j === j) {
      if (w.own)
        m.hold(
          'post',
          w.x,
          w.z,
          0,
          () =>
            m.turned(
              w.x,
              w.z,
              [
                [.09, 0],
                [.07, .2],
                [.05, .25],
                [.045, 2.9],
                [.06, 2.94],
                [0, 2.99],
              ],
              'iron',
              POST,
              far ? 5 : 8,
              .14,
            ),
          true,
        );
      if (!far) walkHead(m, w);
    }
  if (far || !control(i, j)) return;
  const { x, z } = centre(i, j),
    a = arms(i, j),
    y = .013,
    flat = (x0, z0, x1, z1) =>
      m.quad(
        [Math.min(x0, x1), y, Math.max(z0, z1)],
        [Math.max(x0, x1), y, Math.max(z0, z1)],
        [Math.max(x0, x1), y, Math.min(z0, z1)],
        [Math.min(x0, x1), y, Math.min(z0, z1)],
        'paint',
        LINE,
      );
  DIR.forEach(([dx, dz], arm) => {
    if (!a[arm]) return;
    const along = (t) => [x + dx * t, z + dz * t],
      across = (u) => [-dz * u, dx * u];
    if (arm >= 2)
      for (let k = 0; k < 7; k++) {
        const u = -3.05 + k * .95,
          [ax, az] = along(CROSS[0]),
          [bx, bz] = along(CROSS[1]),
          [ux, uz] = across(u),
          [wx, wz] = across(u + .5);
        flat(ax + ux, az + uz, bx + wx, bz + wz);
      } // east and south arms have theirs already
    const d = (arm + 2) % 4;
    if (!rule(i, j, d)) return; // cars on this arm drive towards the junction heading d
    const [ax, az] = along(STOP_LINE),
      [bx, bz] = along(STOP_LINE + .4),
      [ux, uz] = across(-.1),
      [wx, wz] = across(-3.5); /* the incoming lane is on the car's right: negative across */
    flat(ax + ux, az + uz, bx + wx, bz + wz);
  });
}

function signal(m, s, far) {
  const { fx, fz, lx, lz } = frame(s);
  m.turned(
    s.x,
    s.z,
    [
      [.14, 0],
      [.11, .3],
      [.085, .35],
      [.075, 5.75],
    ],
    'iron',
    POST,
    far ? 5 : 8,
    .14,
  );
  if (far) return;
  const top = [s.x, 5.75, s.z],
    end = [s.x + lx * 2.7, 5.75, s.z + lz * 2.7];
  m.bar(top, end, .06, 'iron', POST);
  m.bar([s.x, 5.0, s.z], [s.x + lx * 1.1, 5.72, s.z + lz * 1.1], .035, 'iron', POST);
  const head = (cx, cz, y0, h) => {
    const w = .17,
      d = .14;
    m.box(
      cx - (Math.abs(fx) ? d : w),
      y0,
      cz - (Math.abs(fz) ? d : w),
      cx + (Math.abs(fx) ? d : w),
      y0 + h,
      cz + (Math.abs(fz) ? d : w),
      'paint',
      DARK,
      '',
    );
  };
  const ox = s.x + lx * 2.45,
    oz = s.z + lz * 2.45;
  head(ox, oz, 4.43, .95);
  m.bar([ox, 5.4, oz], [ox, 5.75, oz], .03, 'iron', POST);
  head(s.x + fx * .1, s.z + fz * .1, 2.3, .9);
}

/** The sign for people on foot: a dark box held out over the kerb, a hood over each word, and the button lower down. */
const FACE = { out: .3, thick: .09, half: .29, low: 2.2, high: 2.84 };
function walkHead(m, w) {
  const fx = Math.sin(w.a),
    fz = Math.cos(w.a),
    box = (o0, o1, y0, y1, h, tint) => {
      const X = [w.x + fx * o0 - fz * h, w.x + fx * o1 + fz * h].sort((p, q) => p - q),
        Z = [w.z + fz * o0 - fx * h, w.z + fz * o1 + fx * h].sort((p, q) => p - q);
      m.box(X[0], y0, Z[0], X[1], y1, Z[1], 'paint', tint, '');
    };
  box(FACE.out - FACE.thick, FACE.out + FACE.thick, FACE.low, FACE.high, FACE.half, DARK);
  for (const y of [FACE.high - .02, 2.41]) box(FACE.out + FACE.thick, FACE.out + FACE.thick + .1, y, y + .02, FACE.half, DARK);
  for (const y of [2.32, 2.72]) box(0, FACE.out - FACE.thick, y, y + .04, .02, POST);
  box(.05, .13, 1.2, 1.4, .06, '#d8b13a');
  box(.13, .145, 1.26, 1.32, .025, '#e8e4da');
}

function stop(m, s, far) {
  const { fx, fz, rx, rz } = frame(s);
  m.turned(
    s.x,
    s.z,
    [
      [.06, 0],
      [.04, .1],
      [.035, 2.85],
    ],
    'iron',
    '#8a8c88',
    far ? 4 : 6,
    .14,
  );
  const c = [s.x + fx * .05, 2.5, s.z + fz * .05],
    at = (u, v, out = 0) => [c[0] + rx * u + fx * out, c[1] + v, c[2] + rz * u + fz * out];
  const oct = (r, out, tint) => {
    for (let k = 0; k < 8; k++) {
      const a = Math.PI / 8 + (k * Math.PI) / 4,
        b = a + Math.PI / 4;
      m.tri(at(0, 0, out), at(Math.cos(a) * r, Math.sin(a) * r, out), at(Math.cos(b) * r, Math.sin(b) * r, out), 'paint', tint);
    }
  };
  oct(.4, .005, WHITE);
  oct(.36, .012, RED);
  if (far) return;
  const back = (r) => {
    for (let k = 0; k < 8; k++) {
      const a = Math.PI / 8 + (k * Math.PI) / 4,
        b = a + Math.PI / 4;
      m.tri(
        at(0, 0, -.005),
        at(Math.cos(b) * r, Math.sin(b) * r, -.005),
        at(Math.cos(a) * r, Math.sin(a) * r, -.005),
        'paint',
        '#9a9c98',
      );
    }
  };
  back(.4);
  // STOP, in strokes: each letter in a box .09 wide and .15 tall, the word centred.
  const S = [
      [0, 1, 1, 1],
      [0, .5, 1, .5],
      [0, 0, 1, 0],
      [0, .5, 0, 1],
      [1, 0, 1, .5],
    ],
    T = [
      [0, 1, 1, 1],
      [.5, 0, .5, 1],
    ],
    O = [
      [0, 0, 1, 0],
      [0, 1, 1, 1],
      [0, 0, 0, 1],
      [1, 0, 1, 1],
    ],
    P = [
      [0, 0, 0, 1],
      [0, 1, 1, 1],
      [0, .5, 1, .5],
      [1, .5, 1, 1],
    ];
  [S, T, O, P].forEach((strokes, n) => {
    const u0 = -.21 + n * .115;
    for (const [a, b, e, f] of strokes)
      m.bar(at(u0 + a * .08, -.075 + b * .15, .02), at(u0 + e * .08, -.075 + f * .15, .02), .024, 'paint', WHITE);
  });
}

/** The lamps: a round lens per lamp, facing the cars it governs, bright in the colour it shows now and dull when off. */
export class Signals {
  constructor(scene) {
    this.list = SIGNS.filter((s) => s.kind === 'light').flatMap((s) => lampsOf(s).map((l) => ({ s, l })));
    const lens = new THREE.CircleGeometry(.1, 14),
      mat = new THREE.MeshBasicMaterial({ toneMapped: false, fog: true });
    this.mesh = new THREE.InstancedMesh(lens, mat, this.list.length);
    this.mesh.frustumCulled = false;
    const o = new THREE.Object3D();
    this.list.forEach(({ s, l }, k) => {
      const [dx, dz] = DIR[s.d];
      o.position.set(l[0] - dx * .15, l[1], l[2] - dz * .15);
      o.rotation.set(0, Math.atan2(-dx, -dz), 0);
      o.updateMatrix();
      this.mesh.setMatrixAt(k, o.matrix);
      this.mesh.setColorAt(k, new THREE.Color('#111'));
    });
    scene.add(this.mesh);
    const lit = (c, f) => new THREE.Color(c).multiplyScalar(f);
    this.tint = {
      red: [lit('#ff2a12', 2.2), lit('#3a0c08', 1)],
      amber: [lit('#ffa514', 2.2), lit('#3a2808', 1)],
      green: [lit('#2cff78', 2.2), lit('#0b3018', 1)],
    };
    this.was = [];
    this.signs(scene);
  }
  /** The words on the signs for people on foot: one picture, an upper part and a lower one, each lit or dark by itself. */
  signs(scene) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 288;
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, 256, 288);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '800 92px "Arial Narrow", Arial, sans-serif';
    x.fillStyle = '#ff5a34';
    x.fillText("DON'T", 128, 50, 236);
    x.fillText('WALK', 128, 142, 236);
    x.fillStyle = '#d8ffe8';
    x.fillText('WALK', 128, 242, 236);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map, toneMapped: false }),
      o = new THREE.Object3D(),
      W = FACE.half * 2 - .04;
    this.words = [
      [2.62, .4, 1 / 3, 1],
      [2.31, .2, 0, 1 / 3],
    ].map(([y, h, v0, v1]) => {
      const g = new THREE.PlaneGeometry(W, h),
        uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) ? v1 : v0);
      const mesh = new THREE.InstancedMesh(g, mat, WALKS.length);
      mesh.frustumCulled = false;
      WALKS.forEach((w, k) => {
        const out = FACE.out + FACE.thick + .004;
        o.position.set(w.x + Math.sin(w.a) * out, y, w.z + Math.cos(w.a) * out);
        o.rotation.set(0, w.a, 0);
        o.updateMatrix();
        mesh.setMatrixAt(k, o.matrix);
        mesh.setColorAt(k, (this.dark ??= new THREE.Color(.07, .07, .07)));
      });
      scene.add(mesh);
      return mesh;
    });
    this.bright = new THREE.Color(1.8, 1.8, 1.8);
    this.said = [];
  }
  update(game) {
    const t = game.state.t;
    let changed = false;
    this.list.forEach(({ s, l }, k) => {
      const shown = light(s.i, s.j, s.d, t),
        name = ['red', 'amber', 'green'][l[3]],
        on = name === shown ? 0 : 1;
      if (this.was[k] === on) return;
      this.was[k] = on;
      this.mesh.setColorAt(k, this.tint[name][on]);
      changed = true;
    });
    if (changed) this.mesh.instanceColor.needsUpdate = true;
    let turned = false;
    WALKS.forEach((w, k) => {
      const says = walkSign(w.i, w.j, w.arm, t),
        now = says === 'walk' ? 2 : says === 'wait' || t % 1 < .55 ? 1 : 0;
      if (this.said[k] === now) return;
      this.said[k] = now;
      this.words[0].setColorAt(k, now === 1 ? this.bright : this.dark);
      this.words[1].setColorAt(k, now === 2 ? this.bright : this.dark);
      turned = true;
    });
    if (turned) for (const m of this.words) m.instanceColor.needsUpdate = true;
  }
}
