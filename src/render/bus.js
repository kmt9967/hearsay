// The town bus, built here rather than brought in: a rounded post-war body in teal and cream, seats down both sides, poles, a step
// at the front door and two folding leaves in it. It comes out in the same shape as the models of the other vehicles (assets.js),
// so motors.js gives it its paint, lamps, springs, shadow, wipers and dents.
// Colours are squares on one small picture: its alpha says where the paint is, a second says how rough and how metal each is, and
// a third what shines at night (the lamps along the ceiling, and what they light, and the board over the windscreen).
import * as THREE from 'three';
import { DOOR, FLOOR, SEATS } from '../core/bus.js';

const W = 1.17,
  L = 4,
  SKIRT = .34,
  SILL = 1.32,
  HEAD = 2.14,
  EAVE = 2.38,
  CEIL = 2.56,
  STEP = .36;
/** name: [colour, painted, rough, metal, lit at night] */
const SWATCH = {
  paint: ['#808080', 1, .3, .1, 0],
  cream: ['#e6dcc0', 0, .32, .05, 0],
  chrome: ['#c9cdd0', 0, .18, .95, 0],
  rubber: ['#17181a', 0, .85, 0, 0],
  dark: ['#101214', 0, .7, .1, 0],
  pane: ['#1a2226', 0, .12, .1, .16],
  lens: ['#f1efe2', 0, .15, .1, 0],
  red: ['#8e1c16', 0, .25, .05, 0],
  amber: ['#c9801c', 0, .25, .05, 0],
  lining: ['#b9c4b4', 0, .6, 0, .3],
  ceiling: ['#e9e6d8', 0, .7, 0, .5],
  lino: ['#5a5148', 0, .75, 0, .26],
  seat: ['#6b2a22', 0, .55, 0, .3],
  frame: ['#8d9496', 0, .35, .7, .2],
  bulb: ['#fff3d6', 0, .5, 0, 1],
  wood: ['#7a5636', 0, .5, 0, .28],
};
const NAMES = Object.keys(SWATCH),
  SIZE = 512,
  CELL = 32,
  at = (k) => [(k % 16) * CELL, (k >> 4) * CELL];
const BOARD = [0, 64, 512, 96],
  STRIP = [0, 168, 512, 48]; // where the writing is
const lin = (hex) => new THREE.Color(hex);

function pictures() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#e6dcc0';
  x.fillRect(0, 0, SIZE, SIZE);
  const write = ([a, b, w, h], back, ink, text, px) => {
    x.fillStyle = back;
    x.fillRect(a, b, w, h);
    x.fillStyle = ink;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `800 ${px}px "Bricolage Grotesque Variable", Georgia, serif`;
    x.fillText(text, a + w / 2, b + h / 2 + 3, w - 24);
  };
  write(BOARD, '#14120e', '#f6d98a', 'TOWN LOOP', 74);
  write(STRIP, '#e6dcc0', '#1f4f4d', 'SALTMARROW  TOWN  BUS', 34);
  NAMES.forEach((n, k) => {
    const [a, b] = at(k);
    x.fillStyle = SWATCH[n][0];
    x.fillRect(a, b, CELL, CELL);
  });
  const px = x.getImageData(0, 0, SIZE, SIZE).data,
    map = new Uint8Array(px.length),
    detail = new Uint8Array(px.length),
    glow = new Uint8Array(px.length);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const u = i % SIZE,
      v = (i / SIZE) | 0,
      k = v < CELL * 2 ? ((v / CELL) | 0) * 16 + ((u / CELL) | 0) : -1,
      s = k >= 0 ? SWATCH[NAMES[k]] : null,
      o = i * 4,
      board = v >= BOARD[1] && v < BOARD[1] + BOARD[3],
      lit = s ? s[4] : board ? .85 : 0;
    for (let j = 0; j < 3; j++) {
      map[o + j] = px[o + j];
      glow[o + j] = px[o + j] * lit;
    }
    map[o + 3] = s?.[1] ? 255 : 0;
    detail[o] = 255;
    detail[o + 1] = 255;
    detail[o + 2] = (s ? s[2] : .4) * 255;
    detail[o + 3] = (s ? s[3] : 0) * 255;
    glow[o + 3] = 255;
  }
  const make = (d, colour) => {
    const t = new THREE.DataTexture(d, SIZE, SIZE, THREE.RGBAFormat);
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  return { map: make(map, true), detail: make(detail, false), glow: make(glow, true) };
}

/** Faces, gathered. Each is told roughly which way it looks, so its corners may come in either order. */
class Shape {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.i = [];
  }
  quad(a, b, c, d, sw, out, area = null) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]],
      g = Math.hypot(...f) < 1e-6 ? [c[0] - a[0], c[1] - a[1], c[2] - a[2]] : f,
      q = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]],
      l = Math.hypot(...q) || 1,
      turn = q[0] * out[0] + q[1] * out[1] + q[2] * out[2] < 0 ? -1 : 1,
      o = this.p.length / 3;
    let uv;
    if (area) {
      const [x, y, w, h] = area;
      uv = [
        [x, y + h],
        [x + w, y + h],
        [x + w, y],
        [x, y],
      ];
    } else {
      const [x, y] = at(NAMES.indexOf(sw)),
        m = [x + CELL / 2, y + CELL / 2];
      uv = [m, m, m, m];
    }
    [a, b, c, d].forEach((v, k) => {
      this.p.push(...v);
      this.n.push((q[0] / l) * turn, (q[1] / l) * turn, (q[2] / l) * turn);
      this.u.push(uv[k][0] / SIZE, uv[k][1] / SIZE);
    });
    if (turn > 0) this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    else this.i.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  box(x0, y0, z0, x1, y1, z1, sw) {
    const v = (x, y, z) => [x, y, z];
    this.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), sw, [0, 0, 1]);
    this.quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y1, z0), v(x0, y1, z0), sw, [0, 0, -1]);
    this.quad(v(x1, y0, z0), v(x1, y0, z1), v(x1, y1, z1), v(x1, y1, z0), sw, [1, 0, 0]);
    this.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), sw, [-1, 0, 0]);
    this.quad(v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1), sw, [0, 1, 0]);
    this.quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), sw, [0, -1, 0]);
  }
  /** A round bar between two points. */
  rod(a, b, r, sw, seg = 6) {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      d = B.clone().sub(A).normalize(),
      s = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(),
      t = d.clone().cross(s);
    for (let k = 0; k < seg; k++) {
      const p = (q, o) => {
          const g = (q / seg) * Math.PI * 2;
          return o
            .clone()
            .addScaledVector(s, Math.cos(g) * r)
            .addScaledVector(t, Math.sin(g) * r);
        },
        m = ((k + .5) / seg) * Math.PI * 2,
        n = s.clone().multiplyScalar(Math.cos(m)).addScaledVector(t, Math.sin(m));
      this.quad(p(k, A).toArray(), p(k + 1, A).toArray(), p(k + 1, B).toArray(), p(k, B).toArray(), sw, n.toArray());
    }
  }
  /** A flat disc looking along `axis` (0: across, 2: ahead). */
  disc(x, y, z, r, axis, way, sw, seg = 14, inner = 0) {
    for (let k = 0; k < seg; k++) {
      const p = (q, R) => {
        const g = (q / seg) * Math.PI * 2,
          u = Math.cos(g) * R,
          v = Math.sin(g) * R;
        return axis === 0 ? [x, y + v, z + u] : [x + u, y + v, z];
      };
      this.quad(p(k, r), p(k + 1, r), p(k + 1, inner), p(k, inner), sw, axis === 0 ? [way, 0, 0] : [0, 0, way]);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    return g;
  }
}

const AXLES = [1.85, -2.2],
  R = .46,
  ARCH = .56;
/** Round the outside, as seen from above: straight pieces, each a window, a post or the doorway. */
function outline(fine) {
  const out = [],
    line = (x0, z0, x1, z1, kind) => out.push({ a: [x0, z0], b: [x1, z1], kind });
  const down = (x, list) => {
    for (const [z0, z1, kind] of list) {
      const n =
        fine && kind !== 'door' && AXLES.some((q) => z1 > q - ARCH && z0 < q + ARCH)
          ? Math.max(1, Math.ceil((z1 - z0) / .12))
          : 1;
      for (let k = 0; k < n; k++) {
        const p = z0 + ((z1 - z0) * k) / n,
          q = z0 + ((z1 - z0) * (k + 1)) / n;
        if (x > 0) line(x, p, x, q, kind);
        else line(x, q, x, p, kind);
      }
    }
  }; /* always with the outside on the same hand */
  const windows = (zs, end) => {
      const l = [];
      let z = -3.7;
      for (const [a, b] of zs) {
        l.push([z, a, 'post'], [a, b, 'win']);
        z = b;
      }
      l.push([z, end, 'post']);
      return l;
    },
    rows = [
      [-3.6, -2.76],
      [-2.66, -1.82],
      [-1.72, -.88],
      [-.78, .06],
      [.16, 1],
      [1.1, 1.94],
    ];
  down(W, windows([...rows, [2.08, 2.5], [2.6, 3.56]], 3.7));
  const corner = (cx, cz, from, kind = 'post') => {
    const n = fine ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const p = (q) => {
          const g = from + ((q / n) * Math.PI) / 2;
          return [cx + Math.cos(g) * .3, cz + Math.sin(g) * .3];
        },
        [a, b] = [p(k), p(k + 1)];
      line(...a, ...b, kind);
    }
  };
  corner(W - .3, 3.7, 0);
  const cross = (z, list) => {
      for (const [x0, x1, kind] of list) line(x0, z, x1, z, kind);
    },
    X = W - .3;
  cross(L, [
    [X, .04, 'screen'],
    [.04, -.04, 'post'],
    [-.04, -X, 'screen'],
  ]);
  corner(-X, 3.7, Math.PI / 2);
  down(-W, [
    ...windows([...rows, [2.04, 2.4]], DOOR.z - .47),
    [DOOR.z - .47, DOOR.z + .47, 'door'],
    [DOOR.z + .47, 3.7, 'post'],
  ]);
  corner(-X, -3.7, Math.PI);
  cross(-L, [
    [-X, -.72, 'post'],
    [-.72, -.06, 'win'],
    [-.06, .06, 'post'],
    [.06, .72, 'win'],
    [.72, X, 'post'],
  ]);
  corner(X, -3.7, Math.PI * 1.5);
  return out;
}
/** The height of the bodywork's foot at a point along the side: it rises over the wheels. */
const foot = (z) => {
  let y = SKIRT;
  for (const q of AXLES) {
    const d = Math.abs(z - q);
    if (d < ARCH) y = Math.max(y, R + Math.sqrt(ARCH * ARCH - d * d) - .04);
  }
  return y;
};

function body(fine) {
  const s = new Shape(),
    g = new Shape(),
    O = outline(fine),
    roof = [
      [0, EAVE],
      [.05, 2.5],
      [.16, 2.63],
      [.4, 2.74],
      [.78, 2.82],
      [W, 2.85],
    ],
    ring = ([x, z], [d, y]) => [(x * (W - d)) / W, y, (z * (L - d * .8)) / L];
  for (const { a, b, kind } of O) {
    const n = [b[1] - a[1], 0, -(b[0] - a[0])],
      side = Math.abs(a[0] - b[0]) < 1e-6,
      wall = (y0, y1, sw, k = 0, y0b = y0) => {
        const l = Math.hypot(n[0], n[2]),
          o = [(n[0] / l) * k, (n[2] / l) * k];
        s.quad(
          [a[0] + o[0], y0, a[1] + o[1]],
          [b[0] + o[0], y0b, b[1] + o[1]],
          [b[0] + o[0], y1, b[1] + o[1]],
          [a[0] + o[0], y1, a[1] + o[1]],
          sw,
          k < -.02 ? [-n[0], 0, -n[2]] : n,
        );
      };
    const arch = side && Math.min(...AXLES.map((q) => Math.max(Math.abs(a[1] - q), Math.abs(b[1] - q)))) < ARCH + .09;
    if (kind === 'door') {
      wall(HEAD + .02, EAVE, 'cream');
      if (!fine) {
        wall(STEP, HEAD + .02, 'pane', -.02);
      }
    } else {
      wall(side ? foot(a[1]) : SKIRT, SILL, 'paint', 0, side ? foot(b[1]) : SKIRT);
      wall(HEAD, EAVE, 'cream');
      if (fine) {
        wall(SILL - .09, SILL - .04, 'chrome', .012);
        if (!arch) wall(SKIRT + .5, SKIRT + .54, 'cream', .006);
        wall(arch ? 1.02 : FLOOR, SILL, 'lining', -.05);
        wall(HEAD - .02, 2.34, 'ceiling', -.05);
      }
      if (kind === 'post') {
        wall(SILL, HEAD, 'cream');
        if (fine) wall(SILL, HEAD, 'lining', -.05);
      } else if (fine) {
        const l = Math.hypot(n[0], n[2]),
          k = -.02 / l,
          P = ([x, z], y) => [x + n[0] * k, y, z + n[2] * k];
        g.quad(P(a, SILL), P(b, SILL), P(b, HEAD), P(a, HEAD), 'pane', n);
        const I = ([x, z], y, q = -.05 / l) => [x + n[0] * q, y, z + n[2] * q];
        s.quad([a[0], SILL, a[1]], [b[0], SILL, b[1]], I(b, SILL), I(a, SILL), 'chrome', [0, 1, 0]);
      } else wall(SILL, HEAD, 'pane', -.02);
    }
    for (let k = 0; k + 1 < roof.length; k++)
      s.quad(ring(a, roof[k]), ring(b, roof[k]), ring(b, roof[k + 1]), ring(a, roof[k + 1]), 'cream', [
        n[0] * (k < 3 ? 1 : .1),
        2,
        n[2] * (k < 3 ? 1 : .1),
      ]);
  }
  for (const [z0, z1, x] of [
    [-3.8, AXLES[1] - ARCH, 1.1],
    [AXLES[1] - ARCH, AXLES[1] + ARCH, .7],
    [AXLES[1] + ARCH, AXLES[0] - ARCH, W],
    [AXLES[0] - ARCH, AXLES[0] + ARCH, .7],
    [AXLES[0] + ARCH, 3.8, 1.1],
  ])
    s.quad(
      [-x, SKIRT, z0],
      [x, SKIRT, z0],
      [x, SKIRT, z1],
      [-x, SKIRT, z1],
      'dark',
      [0, -1, 0],
    ); /* underneath, clear of the wheels */
  s.box(-1.05, .4, L - .02, 1.05, .56, L + .1, 'chrome');
  s.box(-1.05, .4, -L - .1, 1.05, .56, -L + .02, 'chrome'); // bumpers
  s.quad(
    [-.62, 2.17, L + .035],
    [.62, 2.17, L + .035],
    [.62, 2.4, L + .035],
    [-.62, 2.4, L + .035],
    'dark',
    [0, 0, 1],
    BOARD,
  );
  for (const q of [1, -1]) {
    const x = q * (W + .008);
    s.quad([x, 2.17, q * 1.3], [x, 2.17, -q * 1.3], [x, 2.35, -q * 1.3], [x, 2.35, q * 1.3], 'cream', [q, 0, 0], STRIP);
  }
  for (const x of [.8, -.8]) {
    s.disc(x, .82, L + .012, .135, 2, 1, 'chrome');
    s.disc(x, .82, L + .02, .1, 2, 1, 'lens');
    s.disc(x, 1.05, L + .012, .045, 2, 1, 'amber', 8);
    s.disc(x, .95, -L - .012, .085, 2, -1, 'red');
    s.disc(x, .76, -L - .012, .05, 2, -1, 'lens', 8);
  }
  if (!fine) return { s, g };
  for (let k = 0; k < 5; k++) s.box(-.5, .68 + k * .09, L, .5, .72 + k * .09, L + .025, 'chrome');
  s.box(-.52, .64, L - .01, .52, 1.12, L + .006, 'dark');
  s.box(-.7, .7, -L - .012, .7, 1.12, -L + .02, 'dark');
  for (let k = 0; k < 6; k++) s.box(-.68, .74 + k * .062, -L - .02, .68, .76 + k * .062, -L, 'frame'); // the grille, and the engine's louvres behind
  s.box(.03, 1.32, L - .02, -.03, 2.14, L + .01, 'chrome');
  for (const q of AXLES)
    for (const x of [1, -1]) {
      // the wheel's box: a hump inside, dark within
      const X = [x * .7, x * (W - .05)],
        z = [q - ARCH, q + ARCH],
        y = 1.02;
      s.quad([X[0], FLOOR, z[0]], [X[0], FLOOR, z[1]], [X[0], y, z[1]], [X[0], y, z[0]], 'lining', [-x, 0, 0]);
      s.quad([X[0], y, z[0]], [X[1], y, z[0]], [X[1], y, z[1]], [X[0], y, z[1]], 'lining', [0, 1, 0]);
      for (const [e, w] of [
        [z[0], -1],
        [z[1], 1],
      ])
        s.quad([X[0], FLOOR, e], [X[1], FLOOR, e], [X[1], y, e], [X[0], y, e], 'lining', [0, 0, w]);
      s.quad(
        [X[0] + x * .01, SKIRT, z[0]],
        [X[0] + x * .01, SKIRT, z[1]],
        [X[0] + x * .01, y, z[1]],
        [X[0] + x * .01, y, z[0]],
        'dark',
        [x, 0, 0],
      );
      s.quad([X[0], y - .01, z[0]], [X[1], y - .01, z[0]], [X[1], y - .01, z[1]], [X[0], y - .01, z[1]], 'dark', [0, -1, 0]);
      for (const [e, w] of [
        [z[0] + .01, 1],
        [z[1] - .01, -1],
      ])
        s.quad([X[0], SKIRT, e], [X[1], SKIRT, e], [X[1], y, e], [X[0], y, e], 'dark', [0, 0, w]);
    }
  // Floor, the step down to the door, and the ceiling with its lamps.
  const F = (x0, z0, x1, z1, y, sw, up = 1) => s.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], sw, [0, up, 0]),
    w0 = DOOR.z - .47,
    w1 = DOOR.z + .47,
    in1 = -.72,
    I = W - .04;
  for (const [z0, z1, x] of [
    [-3.72, AXLES[1] - ARCH, I],
    [AXLES[1] - ARCH, AXLES[1] + ARCH, .71],
    [AXLES[1] + ARCH, AXLES[0] - ARCH, I],
    [AXLES[0] - ARCH, AXLES[0] + ARCH, .71],
    [AXLES[0] + ARCH, w0, I],
  ])
    F(-x, z0, x, z1, FLOOR, 'lino');
  F(-.86, -3.94, .86, -3.72, FLOOR, 'lino');
  F(-.86, 3.72, .86, 3.94, FLOOR, 'lino');
  F(in1, w0, I, w1, FLOOR, 'lino');
  F(-I, w1, I, 3.72, FLOOR, 'lino');
  F(-W, w0, in1, w1, STEP, 'lino');
  s.quad([in1, STEP, w0], [in1, STEP, w1], [in1, FLOOR, w1], [in1, FLOOR, w0], 'frame', [-1, 0, 0]);
  for (const [z, w] of [
    [w0, 1],
    [w1, -1],
  ]) {
    s.quad([-W, STEP, z], [in1, STEP, z], [in1, FLOOR, z], [-W, FLOOR, z], 'lining', [0, 0, w]);
    s.quad([-W, STEP, z], [-W + .05, STEP, z], [-W + .05, HEAD + .02, z], [-W, HEAD + .02, z], 'cream', [0, 0, w]);
  }
  s.box(in1 - .02, FLOOR - .02, w0, in1 + .03, FLOOR + .012, w1, 'chrome');
  F(-.86, -3.8, .86, 3.8, CEIL, 'ceiling', -1);
  for (const x of [1, -1])
    s.quad(
      [x * .86, CEIL, -3.8],
      [x * .86, CEIL, 3.8],
      [x * (W - .05), 2.33, 3.72],
      [x * (W - .05), 2.33, -3.72],
      'ceiling',
      [-x, -1, 0],
    );
  for (let k = 0; k < 6; k++) s.box(-.09, CEIL - .035, -3.2 + k * 1.15, .09, CEIL - .004, -2.75 + k * 1.15, 'bulb');
  // Seats: a cushion and a back on a tube frame; the row along the back wall is one bench.
  for (const [x, z] of SEATS) {
    const w = .2,
      y = FLOOR + .36,
      last = z < -3;
    s.box(x - w, y, z - .2, x + w, y + .09, z + .24, 'seat');
    s.box(x - w, y + .06, z - .3, x + w, y + .58, z - .2, 'seat');
    if (last) continue;
    s.box(x - w, y + .02, z - .325, x + w, y + .56, z - .3, 'wood');
    s.rod([x - w + .03, y + .58, z - .25], [x + w - .03, y + .58, z - .25], .018, 'chrome');
    for (const e of [-1, 1]) s.rod([x + e * (w - .04), FLOOR, z + .14], [x + e * (w - .04), y, z + .14], .014, 'frame', 5);
  }
  s.box(-W + .06, FLOOR, -3.56, W - .06, FLOOR + .36, -3.1, 'lining');
  s.box(-.9, FLOOR + .94, -3.93, .9, FLOOR + .98, -3.45, 'wood');
  s.box(-.9, FLOOR, -3.92, .9, FLOOR + .94, -3.56, 'lining');
  for (const x of [-1, 1]) s.box(x > 0 ? .9 : -W + .06, FLOOR, -3.72, x > 0 ? W - .06 : -.9, FLOOR + .94, -3.56, 'lining');
  // Poles and rails to hold.
  for (const [x, z] of [
    [-.62, w0 - .06],
    [.12, 2.45],
    [.12, -.98],
    [.12, -2.68],
    [-.52, .72],
  ])
    s.rod([x, FLOOR, z], [x, CEIL, z], .017, 'chrome');
  for (const x of [.84, -.84]) {
    s.rod([x, 2.3, -3.3], [x, 2.3, 2.2], .014, 'chrome', 5);
    for (const z of [-3.3, -1.4, .5, 2.2]) s.rod([x, 2.3, z], [x, 2.55, z], .01, 'chrome', 4);
  } /* over the seats: along the aisle they came between you and every face */
  s.rod([in1 + .02, FLOOR + .84, w0 - .06], [-W + .08, FLOOR + .84, w0 - .06], .015, 'chrome');
  // The driver's place: a screen behind, a seat, the panel, the wheel on its column, and the box for the fares.
  s.box(.24, FLOOR, 2.44, W - .06, FLOOR + 1, 2.47, 'lining');
  s.rod([.24, FLOOR + 1.02, 2.455], [W - .06, FLOOR + 1.02, 2.455], .016, 'chrome');
  s.box(.4, FLOOR + .3, 2.66, .84, FLOOR + .4, 3.06, 'seat');
  s.box(.4, FLOOR + .36, 2.54, .84, FLOOR + .98, 2.66, 'seat');
  s.box(.5, FLOOR, 2.7, .74, FLOOR + .3, 2.96, 'dark');
  s.box(-X0, 1.1, 3.72, X0, 1.29, 3.94, 'dark');
  s.box(.3, 1.28, 3.62, .94, 1.36, 3.9, 'dark');
  for (let k = 0; k < 3; k++) s.disc(.47 + k * .15, 1.3, 3.615, .045, 2, -1, 'lens', 10);
  s.box(-.02, FLOOR, 3.02, .18, FLOOR + .86, 3.22, 'frame');
  s.box(-.04, FLOOR + .86, 3, .2, FLOOR + 1.06, 3.24, 'chrome');
  const [wx, wy, wz, wr] = KIND.wheel,
    tilt = .95,
    rim = (q, r = wr) => {
      const a = q * Math.PI * 2;
      return [wx + Math.cos(a) * r, wy + Math.sin(a) * r * Math.cos(tilt), wz + Math.sin(a) * r * Math.sin(tilt)];
    };
  for (let k = 0; k < 18; k++) s.rod(rim(k / 18), rim((k + 1) / 18), .014, 'dark', 5);
  for (const k of [.1, .4, .75]) s.rod(rim(k), [wx, wy - .02, wz + .02], .01, 'chrome', 4);
  s.rod([wx, wy, wz], [wx, FLOOR, wz + .34], .025, 'dark');
  for (const x of [1, -1]) {
    s.rod([x * W, 1.95, 3.66], [x * (W + .2), 1.92, 3.92], .012, 'chrome', 5);
    s.box(x > 0 ? W + .12 : -W - .27, 1.7, 3.9, x > 0 ? W + .27 : -W - .12, 1.98, 3.93, 'frame');
    s.quad(
      [x * (W + .135), 1.715, 3.896],
      [x * (W + .255), 1.715, 3.896],
      [x * (W + .255), 1.965, 3.896],
      [x * (W + .135), 1.965, 3.896],
      'chrome',
      [0, 0, -1],
    );
  }
  return { s, g };
}
const X0 = .98;

function wheel(fine) {
  const s = new Shape(),
    n = fine ? 22 : 10,
    w = .13;
  for (let k = 0; k < n; k++) {
    const p = (q, r, x) => {
        const g = (q / n) * Math.PI * 2;
        return [x, Math.sin(g) * r, Math.cos(g) * r];
      },
      m = ((k + .5) / n) * Math.PI * 2;
    s.quad(p(k, R, -w), p(k + 1, R, -w), p(k + 1, R, w), p(k, R, w), 'rubber', [0, Math.sin(m), Math.cos(m)]);
  }
  for (const q of [1, -1]) {
    s.disc(q * w, 0, 0, R, 0, q, 'rubber', n, .27);
    s.disc(q * (w - .03), 0, 0, .27, 0, q, q > 0 ? 'cream' : 'dark', n, .1);
  }
  s.disc(w + .02, 0, 0, .11, 0, 1, 'chrome', 10);
  if (fine) {
    for (let k = 0; k < 10; k++) {
      const g = (k / 10) * Math.PI * 2;
      s.box(
        w - .035,
        Math.sin(g) * .17 - .014,
        Math.cos(g) * .17 - .014,
        w - .01,
        Math.sin(g) * .17 + .014,
        Math.cos(g) * .17 + .014,
        'chrome',
      );
    }
  }
  return s;
}
/** One of the four panels of the door, hinged at its own edge (x 0), a frame round a tall pane. */
export const LEAF = .235;
function leaf() {
  const s = new Shape(),
    g = new Shape(),
    y0 = STEP + .02,
    y1 = HEAD,
    t = .016;
  s.box(0, y0, -t, LEAF, y0 + .5, t, 'paint');
  s.box(0, y1 - .1, -t, LEAF, y1, t, 'cream');
  s.box(0, y0 + .5, -t, .04, y1 - .1, t, 'cream');
  s.box(LEAF - .04, y0 + .5, -t, LEAF, y1 - .1, t, 'cream');
  g.quad([.04, y0 + .5, 0], [LEAF - .04, y0 + .5, 0], [LEAF - .04, y1 - .1, 0], [.04, y1 - .1, 0], 'pane', [0, 0, 1]);
  return { s, g };
}
/** Lamps, the driver's seat and steering wheel, as for every kind (motors.js). */
export const KIND = {
  head: [.8, .82, 4.02],
  tail: [.8, .95, -4.02],
  seat: [.62, FLOOR + .42, 2.84],
  wheel: [.62, 1.56, 3.3, .23],
  floor: FLOOR,
  shade: lin('#808080').g,
};
/** Where a passenger's hips go. */
export const hipsAt = (seat) => ({ seat: [SEATS[seat][0], FLOOR + .47, SEATS[seat][1]], floor: FLOOR, roof: CEIL, leg: .46 });

/** How wide, high and long it is. */
export const BOX = [W * 2, 2.85, L * 2];
export function busModel() {
  const scene = new THREE.Group(),
    near = body(true),
    far = body(false),
    l = leaf(),
    add = (name, s) => {
      const m = new THREE.Mesh(s.geometry());
      m.name = name;
      scene.add(m);
    };
  add('body', near.s);
  add('glass', near.g);
  add('body_far', far.s);
  add('wheel', wheel(true));
  add('wheel_far', wheel(false));
  add('leaf', l.s);
  add('glass_leaf', l.g);
  return {
    scene,
    ...pictures(),
    wheels: [
      [1, R, AXLES[0], R],
      [1, R, AXLES[1], R],
      [-1, R, AXLES[0], R],
      [-1, R, AXLES[1], R],
    ],
    size: BOX,
    kind: KIND,
  };
}
/** The four panels of the door as they stand when it is this far open (0 to 1): each pair folds back on itself against its post. */
export function leaves(open) {
  const q = open * 1.45,
    out = [];
  for (const w of [1, -1]) {
    const z = DOOR.z + w * .47;
    out.push(
      { x: -W + .03, z, a: w * (Math.PI / 2 - q) },
      { x: -W + .03 + Math.sin(q) * LEAF, z: z - Math.cos(q) * LEAF * w, a: w * (Math.PI / 2 + q) },
    );
  }
  return out;
}
