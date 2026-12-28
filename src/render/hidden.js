// What the houses hide. In a street you see the fronts either side and little of the town behind them, but a graphics chip told
// to draw it all works out every corner of it first. So each picture, looking round from the camera, this notes how high the view
// is blocked in each direction and from how far away, and whatever lies wholly behind that is left out. Only the picture: the
// things left out still cast their shadows (see `without`).

const RAYS = 720,
  DEEP = 12,
  STEP = (Math.PI * 2) / RAYS,
  INSET = .2;
export class Hidden {
  /** `boxes`: { x0, x1, z0, z1, h } solid from the ground to h, with nothing to see through. */
  constructor(boxes) {
    this.boxes = boxes.map((b) => ({ x0: b.x0 + INSET, x1: b.x1 - INSET, z0: b.z0 + INSET, z1: b.z1 - INSET, h: b.h - INSET }));
    this.n = new Uint8Array(RAYS);
    this.d = new Float32Array(RAYS * DEEP);
    this.t = new Float32Array(RAYS * DEEP);
    this.s = new Float32Array(RAYS);
    this.c = new Float32Array(RAYS);
    for (let k = 0; k < RAYS; k++) {
      this.s[k] = Math.sin(k * STEP);
      this.c[k] = Math.cos(k * STEP);
    }
    this.x = this.y = this.z = 0;
  }
  /** Looks round from the eye. */
  look(x, y, z, reach = 260) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.n.fill(0);
    for (const b of this.boxes) {
      const dx = Math.max(b.x0 - x, 0, x - b.x1),
        dz = Math.max(b.z0 - z, 0, z - b.z1),
        near = Math.hypot(dx, dz);
      if (near > reach || near < .3 || (y >= b.h && near > 80)) continue; /* in it, or on it: it hides nothing */
      const [from, many] = this.span(b);
      for (let q = 0; q < many; q++) {
        const k = (from + q) % RAYS,
          hit = this.cross(b, k);
        if (hit) this.note(k, hit[0], (b.h - y) / (y < b.h ? hit[0] : hit[1]));
      }
    }
  }
  /** The directions a box takes up: the first, and how many. */
  span(b, wide = 0) {
    const mid = Math.atan2((b.x0 + b.x1) / 2 - this.x, (b.z0 + b.z1) / 2 - this.z);
    let lo = 0,
      hi = 0;
    for (const px of [b.x0, b.x1])
      for (const pz of [b.z0, b.z1]) {
        let a = Math.atan2(px - this.x, pz - this.z) - mid;
        if (a > Math.PI) a -= Math.PI * 2;
        else if (a < -Math.PI) a += Math.PI * 2;
        if (a < lo) lo = a;
        if (a > hi) hi = a;
      }
    const from = Math.ceil((mid + lo) / STEP) - wide,
      to = Math.floor((mid + hi) / STEP) + wide;
    return [((from % RAYS) + RAYS) % RAYS, Math.min(RAYS, to - from + 1)];
  }
  /** Where a direction goes into a box and comes out, along the ground; null if it misses. */
  cross(b, k) {
    const s = this.s[k],
      c = this.c[k];
    let a = 0,
      e = 1e9;
    if (Math.abs(s) < 1e-6) {
      if (this.x < b.x0 || this.x > b.x1) return null;
    } else {
      const p = (b.x0 - this.x) / s,
        q = (b.x1 - this.x) / s;
      a = Math.max(a, Math.min(p, q));
      e = Math.min(e, Math.max(p, q));
    }
    if (Math.abs(c) < 1e-6) {
      if (this.z < b.z0 || this.z > b.z1) return null;
    } else {
      const p = (b.z0 - this.z) / c,
        q = (b.z1 - this.z) / c;
      a = Math.max(a, Math.min(p, q));
      e = Math.min(e, Math.max(p, q));
    }
    return e > a ? [a, e] : null;
  }
  note(k, d, t) {
    const o = k * DEEP,
      n = this.n[k];
    let m = 0;
    for (let q = 0; q < n; q++) if (this.d[o + q] <= d && this.t[o + q] >= t) return; /* behind something nearer and as high */
    for (let q = 0; q < n; q++)
      if (!(this.d[o + q] >= d && this.t[o + q] <= t)) {
        this.d[o + m] = this.d[o + q];
        this.t[o + m] = this.t[o + q];
        m++;
      }
    if (m < DEEP) {
      this.d[o + m] = d;
      this.t[o + m] = t;
      m++;
    }
    this.n[k] = m;
  }
  /** Is all of a box out of sight? `top` is its highest point. Looks along every direction it takes up and one more either side. */
  behind(x0, x1, z0, z1, top) {
    const b = { x0, x1, z0, z1 },
      dx = Math.max(x0 - this.x, 0, this.x - x1),
      dz = Math.max(z0 - this.z, 0, this.z - z1),
      near = Math.hypot(dx, dz);
    if (near < 2) return false;
    const far = Math.hypot(
      Math.max(Math.abs(x0 - this.x), Math.abs(x1 - this.x)),
      Math.max(Math.abs(z0 - this.z), Math.abs(z1 - this.z)),
    );
    const [from, many] = this.span(b, 1);
    for (let q = 0; q < many; q++) {
      const k = (from + q) % RAYS,
        hit = this.cross(b, k),
        d = hit ? hit[0] : near,
        t = (top - this.y) / (top > this.y ? d : hit ? hit[1] : far);
      let ok = false;
      const o = k * DEEP;
      for (let j = 0; j < this.n[k]; j++)
        if (this.d[o + j] < d && this.t[o + j] > t) {
          ok = true;
          break;
        }
      if (!ok) return false;
    }
    return true;
  }
}

/** Draws with some things left out of the picture but not out of the shadow map. three.js lists what the camera sees first, and
 *  only then asks the sun where its shadow is to be drawn from: that is the moment they are put back. `only` is the other way
 *  round: things that throw a shadow and are not seen. */
export function without(list, sun, draw, only = []) {
  const back = () => {
      for (const o of list) o.visible = true;
    },
    s = sun.shadow,
    own = Object.getPrototypeOf(s).updateMatrices;
  for (const o of list) o.visible = false;
  s.updateMatrices = function (...a) {
    back();
    for (const o of only) o.visible = o.count > 0;
    return own.apply(this, a);
  };
  try {
    draw();
  } finally {
    delete s.updateMatrices;
    back();
    for (const o of only) o.visible = false;
  }
}
