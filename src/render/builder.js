// A small mesh builder: boxes and roofs with a flat colour, plus wall coordinates in metres for the window shader.
import * as THREE from 'three';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
export const color = (c) => (c.isColor ? c : new THREE.Color(c));

export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.f = []; this.s = []; }

  push(q, n, col, fu, fv, wall, w, seed) {
    this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.c.push(col.r, col.g, col.b); this.f.push(fu, fv, wall, w); this.s.push(seed);
  }

  quad(a, b, c, d, col, wall = 0, seed = 0) {
    const u = v().subVectors(b, a), h = v().subVectors(d, a), n = v().crossVectors(u, h).normalize(), w = u.length(), t = h.length();
    for (const [q, fu, fv] of [[a, 0, 0], [b, w, 0], [c, w, t], [a, 0, 0], [c, w, t], [d, 0, t]]) this.push(q, n, col, fu, fv, wall, w, seed);
  }

  tri(a, b, c, col) {
    const n = v().crossVectors(v().subVectors(b, a), v().subVectors(c, a)).normalize();
    for (const q of [a, b, c]) this.push(q, n, color(col), 0, 0, 0, 1, 0);
  }

  /** An axis-aligned box. wall: 0 plain, 1 windows, 2 windows with a shop front. */
  box(x0, y0, z0, x1, y1, z1, col, { wall = 0, seed = 0, top = null } = {}) {
    const c = color(col), t = top ? color(top) : c;
    this.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), c, wall, seed);
    this.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), c, wall, seed + 1);
    this.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), c, wall, seed + 2);
    this.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), c, wall, seed + 3);
    this.quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), t);
  }

  gable(x0, z0, x1, z1, y, h, col) {
    const c = color(col), o = 0.4;
    if (x1 - x0 > z1 - z0) {
      const m = (z0 + z1) / 2;
      this.quad(v(x0 - o, y, z1 + o), v(x1 + o, y, z1 + o), v(x1 + o, y + h, m), v(x0 - o, y + h, m), c);
      this.quad(v(x1 + o, y, z0 - o), v(x0 - o, y, z0 - o), v(x0 - o, y + h, m), v(x1 + o, y + h, m), c);
      this.tri(v(x1, y, z1), v(x1, y, z0), v(x1, y + h, m), c);
      this.tri(v(x0, y, z0), v(x0, y, z1), v(x0, y + h, m), c);
    } else {
      const m = (x0 + x1) / 2;
      this.quad(v(x1 + o, y, z1 + o), v(x1 + o, y, z0 - o), v(m, y + h, z0 - o), v(m, y + h, z1 + o), c);
      this.quad(v(x0 - o, y, z0 - o), v(x0 - o, y, z1 + o), v(m, y + h, z1 + o), v(m, y + h, z0 - o), c);
      this.tri(v(x0, y, z1), v(x1, y, z1), v(m, y + h, z1), c);
      this.tri(v(x1, y, z0), v(x0, y, z0), v(m, y + h, z0), c);
    }
  }

  /** A four-sided spire standing on a square. */
  spire(x, z, w, y, h, col) {
    const t = v(x, y + h, z), q = [v(x - w, y, z + w), v(x + w, y, z + w), v(x + w, y, z - w), v(x - w, y, z - w)];
    for (let k = 0; k < 4; k++) this.tri(q[k], q[(k + 1) % 4], t, col);
  }

  /** A boat's hull, stern at z and bow at z + l: full amidships, pointed and raised at the bow, with a rail and a deck. */
  hull(x, z, l, w, h, col, deck, rail = '#e6dfcf') {
    const N = 10, low = color('#5a2f28'), c = color(col), r = color(rail), dk = color(deck);
    const at = (i) => { const t = i / N, half = w * (t < .45 ? .8 + .2 * Math.sin(t / .45 * Math.PI / 2) : Math.cos((t - .45) / .55 * Math.PI / 2) ** .75), top = h + w * (.1 * (1 - t) ** 3 + .34 * t ** 3); return { z: z + l * t, half: i === N ? 0 : half, top }; };
    const band = (p, q, y0, y1, k0, k1, tone) => {                              // one strip of planks on each side
      const P = (s, o, y, k) => v(x + s * o.half * k, y(o), o.z - (1 - k) * (o.z - z) * .12);
      this.quad(P(1, q, y0, k0), P(1, p, y0, k0), P(1, p, y1, k1), P(1, q, y1, k1), tone); this.quad(P(-1, p, y0, k0), P(-1, q, y0, k0), P(-1, q, y1, k1), P(-1, p, y1, k1), tone);
    };
    for (let i = 0; i < N; i++) {
      const p = at(i), q = at(i + 1), water = () => -.72, top = (o) => o.top, edge = (o) => o.top + .16;
      band(p, q, () => -1.8, water, .6, .88, low); band(p, q, water, top, .88, 1, c); band(p, q, top, edge, 1.03, 1.03, r);
      this.quad(v(x - p.half, p.top - .12, p.z), v(x - q.half, q.top - .12, q.z), v(x + q.half, q.top - .12, q.z), v(x + p.half, p.top - .12, p.z), dk);
    }
    const s = at(0), W = s.half, back = (y0, k0, y1, k1, tone) => this.quad(v(x + W * k0, y0, z), v(x - W * k0, y0, z), v(x - W * k1, y1, z), v(x + W * k1, y1, z), tone);
    back(-1.8, .6, -.72, .88, low); back(-.72, .88, s.top, 1, c); back(s.top, 1.03, s.top + .16, 1.03, r);
  }

  /** The same triangles sorted into squares of the town, so whatever is out of sight is never drawn. */
  pieces(size) {
    const out = new Map();
    for (let t = 0; t < this.s.length; t += 3) {
      let x = 0, z = 0, X = -1e9, Z = -1e9; x = z = 1e9;
      for (let k = t; k < t + 3; k++) { x = Math.min(x, this.p[k * 3]); X = Math.max(X, this.p[k * 3]); z = Math.min(z, this.p[k * 3 + 2]); Z = Math.max(Z, this.p[k * 3 + 2]); }
      const id = X - x > size * 1.5 || Z - z > size * 1.5 ? 'wide' : `${Math.floor((x + X) / 2 / size)},${Math.floor((z + Z) / 2 / size)}`;
      if (!out.has(id)) out.set(id, new Builder());
      const b = out.get(id);
      for (let k = t; k < t + 3; k++) { for (const [a, n] of [['p', 3], ['n', 3], ['c', 3], ['f', 4], ['s', 1]]) for (let q = 0; q < n; q++) b[a].push(this[a][k * n + q]); }
    }
    return [...out.values()].map((b) => b.geometry());
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['aFace', this.f, 4], ['aSeed', this.s, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    return g;
  }
}
