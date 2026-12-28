// A mesh builder for textured surfaces. Every corner carries a place, a direction, texture coordinates in metres of the real
// surface, a tint, and the number of its texture. One material then draws the whole town.
import * as THREE from 'three';

/** Textures in the order they sit in the texture array, and how many metres one picture covers. */
export const SURFACE = {
  brick: 2.1,
  brickOld: 1.9,
  plaster: 3,
  stone: 3,
  concrete: 3,
  asphalt: 5,
  cobble: 2.6,
  paving: 2.6,
  slate: 2.4,
  tile: 2.4,
  planks: 2,
  metal: 2.2,
  grass: 3,
  bark: 1.2,
  paint: 2.5,
  iron: 1.2,
};
export const SURFACES = Object.keys(SURFACE);
const LAYER = Object.fromEntries(SURFACES.map((n, i) => [n, i]));
const cache = new Map();
/** A colour as three numbers in linear light. */
export function rgb(c) {
  if (Array.isArray(c)) return c;
  if (!cache.has(c)) {
    const k = new THREE.Color(c);
    cache.set(c, [k.r, k.g, k.b]);
  }
  return cache.get(c);
}
export const shade = (c, k) => rgb(c).map((v) => v * k);
export const blend = (a, b, k) => {
  const p = rgb(a),
    q = rgb(b);
  return p.map((v, i) => v + (q[i] - v) * k);
};
const WHITE = [1, 1, 1];
// Tints are stored as square roots, so dark colours keep their steps; the shader squares them again.
const byte = (v) => Math.max(0, Math.min(255, Math.round(Math.sqrt(Math.max(0, v)) * 255)));

export class Mesh {
  constructor() {
    this.sprigs = [];
    this.labels = [];
    this.n = 0;
    this.m = 0;
    this.room(2048, 3072);
  }
  /** A little foliage, or a bloom, to be planted here by trees.js: size in metres, colour 0 for leaves or 1 to 4 for flowers. */
  sprig(p, size, bloom = 0) {
    this.sprigs.push([p[0], p[1], p[2], size, bloom]);
  }
  /** Something written: four corners from the lower left round, and its place on the picture of letters (lettering.js). */
  label(a, b, c, d, place) {
    this.labels.push([a, b, c, d, place]);
  }
  room(v, i) {
    const grow = (a, T, n) => {
      const b = new T(n);
      if (a) b.set(a);
      return b;
    };
    this.p = grow(this.p, Float32Array, v * 3);
    this.d = grow(this.d, Int8Array, v * 4);
    this.t = grow(this.t, Float32Array, v * 2);
    this.c = grow(this.c, Uint8Array, v * 4);
    this.i = grow(this.i, Uint32Array, i);
    this.capV = v;
    this.capI = i;
  }
  vert(x, y, z, nx, ny, nz, u, v, c, layer) {
    if (this.n + 1 > this.capV) this.room(this.capV * 2, this.capI);
    const k = this.n++;
    this.p[k * 3] = x;
    this.p[k * 3 + 1] = y + (this.lift ?? 0);
    this.p[k * 3 + 2] = z;
    this.d[k * 4] = nx * 127;
    this.d[k * 4 + 1] = ny * 127;
    this.d[k * 4 + 2] = nz * 127;
    this.t[k * 2] = u;
    this.t[k * 2 + 1] = v;
    this.c[k * 4] = byte(c[0]);
    this.c[k * 4 + 1] = byte(c[1]);
    this.c[k * 4 + 2] = byte(c[2]);
    this.c[k * 4 + 3] = layer;
    return k;
  }
  /** Marks what `fn` draws as one thing you cannot walk through, standing at x, z and turned by a as props are. Only when
   *  `this.solids` is a list, which tools/solids.mjs gives it: the outline at body height (30 cm to 1.9 m above its foot)
   *  becomes a box, or a circle when `round`. Anything lower can be stepped over; anything higher is overhead. */
  hold(kind, x, z, a, fn, round = false) {
    const from = this.n,
      fromI = this.m;
    fn();
    if (!this.solids || this.n === from) return;
    const c = Math.cos(a),
      s = Math.sin(a),
      P = this.p;
    let foot = Infinity,
      top = -Infinity;
    for (let k = from; k < this.n; k++) {
      const y = P[k * 3 + 1];
      foot = Math.min(foot, y);
      top = Math.max(top, y);
    }
    let r0 = Infinity,
      r1 = -Infinity,
      f0 = Infinity,
      f1 = -Infinity;
    const lo = foot + .3,
      hi = foot + 1.9;
    const keep = (px, pz) => {
      const dx = px - x,
        dz = pz - z,
        r = dx * c - dz * s,
        f = dx * s + dz * c;
      r0 = Math.min(r0, r);
      r1 = Math.max(r1, r);
      f0 = Math.min(f0, f);
      f1 = Math.max(f1, f);
    };
    for (let k = fromI; k < this.m; k += 3)
      for (let e = 0; e < 3; e++) {
        // every edge, cut to the band: a tall post has corners only at its ends
        const u = this.i[k + e] * 3,
          v = this.i[k + ((e + 1) % 3)] * 3,
          yu = P[u + 1],
          yv = P[v + 1];
        if (yu >= lo && yu <= hi) keep(P[u], P[u + 2]);
        for (const y of [lo, hi])
          if ((yu - y) * (yv - y) < 0) {
            const t = (y - yu) / (yv - yu);
            keep(P[u] + (P[v] - P[u]) * t, P[u + 2] + (P[v + 2] - P[u + 2]) * t);
          }
      }
    if (r0 > r1) return;
    const mr = (r0 + r1) / 2,
      mf = (f0 + f1) / 2,
      cx = x + mr * c + mf * s,
      cz = z - mr * s + mf * c;
    this.solids.push(
      round
        ? { kind, x: cx, z: cz, r: Math.max(r1 - r0, f1 - f0) / 2, top: Math.min(top, foot + 1.9) }
        : { kind, x: cx, z: cz, a, w: (r1 - r0) / 2, d: (f1 - f0) / 2, top: Math.min(top, foot + 1.9) },
    );
  }
  face(a, b, c) {
    if (this.m + 3 > this.capI) this.room(this.capV, this.capI * 2);
    this.i[this.m++] = a;
    this.i[this.m++] = b;
    this.i[this.m++] = c;
  }

  /** Corners in order round the face, seen from outside. `tint2` colours the last two corners, for dirt and shade that fade out. */
  quad(a, b, c, d, mat, tint = WHITE, tint2 = tint) {
    let x1 = b[0] - a[0],
      y1 = b[1] - a[1],
      z1 = b[2] - a[2];
    const x2 = d[0] - a[0],
      y2 = d[1] - a[1],
      z2 = d[2] - a[2];
    if (x1 * x1 + y1 * y1 + z1 * z1 < 1e-9) {
      x1 = c[0] - d[0];
      y1 = c[1] - d[1];
      z1 = c[2] - d[2];
    }
    let nx = y1 * z2 - z1 * y2,
      ny = z1 * x2 - x1 * z2,
      nz = x1 * y2 - y1 * x2;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const s = 1 / SURFACE[mat],
      layer = LAYER[mat],
      p = rgb(tint),
      q = rgb(tint2),
      o = this.n;
    for (let k = 0; k < 4; k++) {
      const e = k === 0 ? a : k === 1 ? b : k === 2 ? c : d,
        w = this.map(e, nx, ny, nz, s);
      this.vert(e[0], e[1], e[2], nx, ny, nz, w[0], w[1], k < 2 ? p : q, layer);
    }
    this.face(o, o + 1, o + 2);
    this.face(o, o + 2, o + 3);
  }
  /** Open ground: four corners, each with its own normal and colour, so a hillside is round and its colours run into each other. */
  ground(corners, normals, tints, mat) {
    const s = 1 / SURFACE[mat],
      o = this.n;
    corners.forEach((e, k) => this.vert(e[0], e[1], e[2], ...normals[k], e[0] * s, -e[2] * s, tints[k], LAYER[mat]));
    this.face(o, o + 1, o + 2);
    this.face(o, o + 2, o + 3);
  }
  tri(a, b, c, mat, tint = WHITE) {
    this.quad(a, b, c, c, mat, tint);
    this.m -= 3;
  }
  /** Texture coordinates follow the surface: along it and up it, so bricks line up from wall to wall. */
  map(e, nx, ny, nz, s) {
    if (Math.abs(ny) > 0.98) return [e[0] * s, -e[2] * s * Math.sign(ny)];
    const h = Math.hypot(nx, nz),
      tx = nz / h,
      tz = -nx / h,
      vx = (-ny * nx) / h,
      vy = h,
      vz = (-ny * nz) / h;
    return [(e[0] * tx + e[2] * tz) * s, (e[0] * vx + e[1] * vy + e[2] * vz) * s];
  }
  /** A box along the axes. `skip` names faces nobody sees: any of n s e w t b. */
  box(x0, y0, z0, x1, y1, z1, mat, tint = WHITE, skip = 'b') {
    const has = (f) => !skip.includes(f);
    if (has('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], mat, tint);
    if (has('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], mat, tint);
    if (has('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], mat, tint);
    if (has('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], mat, tint);
    if (has('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], mat, tint);
    if (has('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], mat, tint);
  }
  /** Something soft: a box along the axes with rounded edges, its sides swelling a little (`puff`) as a stuffed cushion's do. */
  soft(x0, y0, z0, x1, y1, z1, r, puff, mat, tint = WHITE, skip = '') {
    const lo = [x0, y0, z0],
      hi = [x1, y1, z1],
      mid = lo.map((v, k) => (v + hi[k]) / 2),
      half = lo.map((v, k) => (hi[k] - v) / 2),
      R = Math.min(r, ...half.map((v) => v * .98)),
      s = 1 / SURFACE[mat],
      layer = LAYER[mat],
      c = rgb(tint),
      steps = (k) => {
        const h = half[k],
          i = h - R;
        const mid = h > R * 2.5 && puff ? [0] : [];
        return R > .06 ? [-h, -i - R * .38, -i, ...mid, i, i + R * .38, h] : [-h, -i - R * .2, ...mid, i + R * .2, h];
      };
    for (const [axis, sign, name] of [
      [0, 1, 'e'],
      [0, -1, 'w'],
      [1, 1, 't'],
      [1, -1, 'b'],
      [2, 1, 's'],
      [2, -1, 'n'],
    ]) {
      if (skip.includes(name)) continue;
      const a = (axis + 1) % 3,
        b = (axis + 2) % 3,
        A = steps(a),
        B = steps(b),
        o = this.n,
        w = A.length;
      for (const q of B)
        for (const e of A) {
          const v = [0, 0, 0];
          v[axis] = half[axis] * sign;
          v[a] = e;
          v[b] = q;
          const core = v.map((g, k) => Math.max(-half[k] + R, Math.min(half[k] - R, g))),
            n = v.map((g, k) => g - core[k]),
            l = Math.hypot(...n) || 1,
            full = puff * Math.max(0, 1 - (e / half[a]) ** 2) * Math.max(0, 1 - (q / half[b]) ** 2);
          for (let k = 0; k < 3; k++) n[k] /= l;
          const at = core.map((g, k) => mid[k] + g + n[k] * R);
          at[axis] += full * sign;
          n[a] += ((2 * puff * e) / half[a] ** 2) * (1 - (q / half[b]) ** 2);
          n[b] += ((2 * puff * q) / half[b] ** 2) * (1 - (e / half[a]) ** 2);
          const m = Math.hypot(...n);
          this.vert(
            ...at,
            n[0] / m,
            n[1] / m,
            n[2] / m,
            (axis === 0 ? at[2] : at[0]) * s,
            (axis === 1 ? at[2] : at[1]) * s,
            c,
            layer,
          );
        }
      for (let j = 0; j + 1 < B.length; j++)
        for (let i = 0; i + 1 < w; i++) {
          const p = o + j * w + i,
            q = p + 1,
            t = p + w,
            u = t + 1;
          if (sign > 0) {
            this.face(p, q, u);
            this.face(p, u, t);
          } else {
            this.face(p, u, q);
            this.face(p, t, u);
          }
        }
    }
  }
  /** A round post, smooth all the way round. rings: [radius, height] from the bottom up. */
  turned(x, z, rings, mat, tint = WHITE, seg = 8, y = 0) {
    const s = 1 / SURFACE[mat],
      layer = LAYER[mat],
      c = rgb(tint);
    for (let r = 0; r + 1 < rings.length; r++) {
      const [r0, y0] = rings[r],
        [r1, y1] = rings[r + 1],
        l = Math.hypot(y1 - y0, r0 - r1) || 1,
        up = (r0 - r1) / l,
        out = (y1 - y0) / l,
        o = this.n;
      const round = Math.max(1, Math.round(6.28 * Math.max(r0, r1) * s));
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2,
          ca = Math.cos(a),
          sa = Math.sin(a),
          u = (k / seg) * round;
        this.vert(x + ca * r0, y + y0, z + sa * r0, ca * out, up, sa * out, u, (y + y0) * s, c, layer);
        this.vert(x + ca * r1, y + y1, z + sa * r1, ca * out, up, sa * out, u, (y + y1) * s, c, layer);
      }
      for (let k = 0; k < seg; k++) {
        const q = o + k * 2;
        this.face(q, q + 1, q + 3);
        this.face(q, q + 3, q + 2);
      }
    }
  }
  /** A bar of square section between two points, for rails, masts, rigging and struts. */
  bar(a, b, w, mat, tint = WHITE) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(...d) || 1,
      up = Math.abs(d[1]) / l > .95 ? [1, 0, 0] : [0, 1, 0];
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
      size = (v) => {
        const n = Math.hypot(...v);
        return v.map((e) => ((e / n) * w) / 2);
      };
    const S = size(cross(d, up)),
      T = size(cross(S, d)),
      at = (p, i, j) => [p[0] + S[0] * i + T[0] * j, p[1] + S[1] * i + T[1] * j, p[2] + S[2] * i + T[2] * j],
      q = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
    for (let k = 0; k < 4; k++) {
      const [i, j] = q[k],
        [m, n] = q[(k + 1) % 4];
      this.quad(at(a, m, n), at(a, i, j), at(b, i, j), at(b, m, n), mat, tint);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, this.n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.d.slice(0, this.n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.t.slice(0, this.n * 2), 2));
    g.setAttribute('aTint', new THREE.BufferAttribute(this.c.slice(0, this.n * 4), 4, false));
    g.setIndex(
      new THREE.BufferAttribute(this.n > 65535 ? this.i.slice(0, this.m) : new Uint16Array(this.i.subarray(0, this.m)), 1),
    );
    g.computeBoundingSphere();
    this.p = this.d = this.t = this.c = this.i = null;
    return g;
  }
}

/** Window panes. Each corner knows where it is on its pane, the pane's size, and what is behind it. */
export class Panes {
  constructor() {
    this.p = [];
    this.d = [];
    this.t = [];
    this.s = [];
    this.i = [];
    this.n = 0;
  }
  /** kind: 0 a room, 1 a shop, 2 always dark. seed: 0 to 1, one per window. hours: when a shop is lit (shopHours in spill.js). */
  quad(a, b, c, d, nx, nz, kind, seed, hours = [0, 48, 1]) {
    const w = Math.hypot(b[0] - a[0], b[2] - a[2]),
      h = d[1] - a[1],
      o = this.n;
    [
      [a, 0, 0],
      [b, w, 0],
      [c, w, h],
      [d, 0, h],
    ].forEach(([e, u, v]) => {
      this.p.push(...e);
      this.d.push(nx * 127, 0, nz * 127, 0);
      this.t.push(u, v, w, h);
      this.s.push(kind, seed, hours[0] + (hours[2] > 0 ? 100 : 0), hours[1]);
      this.n++;
    });
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.d), 4, true));
    g.setAttribute('aPane', new THREE.Float32BufferAttribute(this.t, 4));
    g.setAttribute('aRoom', new THREE.Float32BufferAttribute(this.s, 4));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}
