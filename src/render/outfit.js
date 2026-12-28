// What the player has on beyond the coat: shirt, trousers and shoes recolour the model's own cloth; a hat and a haircut are
// small meshes on the head bone. They are built in the model's own measure (the head's top at 1, its pivot at .744) and
// hung from the head through the bone's bind matrix, so they turn and nod with it and fit whatever the head is doing.
import * as THREE from 'three';
import { ITEM, HAIR_TINT } from '../core/wardrobe.js';

const NATURAL = '#2e2118',
  V = new THREE.Vector3();
let strands = null;
/** A small picture of hair: streaks running front to back, so a shell reads as hair and not as a helmet. */
function streaks() {
  if (strands) return strands;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c4c4c4';
  g.fillRect(0, 0, 64, 256);
  for (let k = 0; k < 220; k++) {
    const x = (k * 37.3) % 64,
      w = .6 + (k % 3) * .5,
      l = 40 + ((k * 13) % 120),
      y = (k * 71) % 256,
      v = 150 + ((k * 53) % 105);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, y, w, l);
  }
  for (let x = 0; x < 64; x++)
    g.clearRect(
      x,
      0,
      1,
      10 + ((x * 29) % 17) + ((x * 13) % 11),
    ); /* ragged ends at the hairline (v = 1 is the picture's top): the edge breaks into strands over the hair painted on the scalp */
  strands = new THREE.CanvasTexture(c);
  strands.wrapS = strands.wrapT = THREE.RepeatWrapping;
  strands.colorSpace = THREE.SRGBColorSpace;
  return strands;
}

const A = 48,
  T = 16,
  C = [0, .885, -.006]; // the haircut's grid round the head, and the middle of the skull
/** The way out from the middle of the skull: `az` 0 is the face, `ph` 0 is straight up. */
const way = (az, ph) => [Math.sin(ph) * Math.sin(az), Math.cos(ph), Math.sin(ph) * Math.cos(az)];
/** How far the skin lies from the middle of the skull in every direction, read off the model itself, so a haircut sits on this
 *  head and not on an egg about its size. Loose strands (their own corner of the picture) do not count. */
function skull(g) {
  const p = g.attributes.position,
    uv = g.attributes.uv,
    ix = g.index,
    tri = [],
    at = (i) => [p.getX(i) - C[0], p.getY(i) - C[1], p.getZ(i) - C[2]];
  for (let k = 0; k < ix.count; k += 3) {
    const t = [ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)];
    if (t.some((i) => p.getY(i) < .78 || (uv.getX(i) > .5714 && uv.getY(i) > .75))) continue;
    tri.push(t.map(at));
  }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const far = (d) => {
    let best = 0;
    for (const [a, b, c] of tri) {
      const u = less(b, a),
        v = less(c, a),
        h = cross(d, v),
        det = dot(u, h);
      if (Math.abs(det) < 1e-12) continue;
      const s = [-a[0], -a[1], -a[2]],
        m = dot(s, h) / det,
        q = cross(s, u),
        n = dot(d, q) / det,
        t = dot(v, q) / det;
      if (m > -.001 && n > -.001 && m + n < 1.002 && t > best && t < .16) best = t;
    }
    return best || .1;
  };
  const N = 48,
    M = 24,
    R = Array.from({ length: N }, (_, a) =>
      Array.from({ length: M + 1 }, (_, b) => far(way((a / N) * Math.PI * 2, (b / M) * 2.1))),
    );
  for (let pass = 0; pass < 3; pass++) {
    const S = R.map((c, a) =>
      c.map((r, b) => (R[(a + 1) % N][b] + R[(a + N - 1) % N][b] + c[Math.min(M, b + 1)] + c[Math.max(0, b - 1)] + 2 * r) / 6),
    );
    S.forEach((c, a) =>
      c.forEach((r, b) => {
        R[a][b] = pass < 2 ? Math.max(r, R[a][b]) : r;
      }),
    );
  } /* round off the model's flat faces, outwards */
  return (az, ph) => {
    const x = ((((az / (Math.PI * 2)) % 1) + 1) % 1) * N,
      y = Math.min(M - .001, (ph / 2.1) * M),
      a = Math.floor(x) % N,
      b = Math.floor(y),
      u = x - Math.floor(x),
      v = y - b,
      n = (a + 1) % N;
    return (R[a][b] * (1 - u) + R[n][b] * u) * (1 - v) + (R[a][b + 1] * (1 - u) + R[n][b + 1] * u) * v;
  };
}
/** A shell over the skull, down to a hairline that sits high at the forehead and low at the nape, thinning out towards it. */
function shell(rad, { thick, front, side, back, bump = 0, lift = 0, slick = 0, part = 0 }) {
  const pos = [],
    uv = [],
    nor = [],
    idx = [];
  for (let a = 0; a <= A; a++) {
    const az = (a / A) * Math.PI * 2,
      fz = Math.cos(az),
      fx = Math.sin(az),
      lim = side + ((fz > 0 ? front : back) - side) * fz * fz;
    for (let t = 0; t <= T; t++) {
      const ph = (t / T) * lim,
        d = way(az, ph),
        edge = Math.min(1, (1 - t / T) * 5),
        r =
          rad(az, ph) *
            (1 +
              edge *
                (bump * Math.sin(az * 9) * Math.sin(ph * 7) +
                  lift * Math.cos(ph) +
                  part * Math.max(0, fx) * Math.cos(ph) * .6)) +
          .0012 +
          thick * edge;
      pos.push(C[0] + d[0] * r, C[1] + d[1] * r, C[2] + d[2] * r - slick * edge * Math.sin(ph) * Math.max(0, -fz) * .1);
      uv.push((a / A) * 7, t / T);
      nor.push(d[0] / .85, d[1], d[2]);
    }
  }
  for (let a = 0; a < A; a++)
    for (let t = 0; t < T; t++) {
      const p = a * (T + 1) + t,
        q = p + T + 1;
      idx.push(p, p + 1, q, q, p + 1, q + 1);
    } /* facing out */
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (bump) g.computeVertexNormals();
  else {
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.normalizeNormals();
  }
  return g;
}
const CUTS = {
  // thickness and hairline angles, in the model's measure
  crop: { thick: .004, front: .84, side: 1.28, back: 1.72 },
  side: { thick: .007, front: .84, side: 1.28, back: 1.72, part: .05, lift: .02 },
  slick: { thick: .005, front: .8, side: 1.25, back: 1.75, slick: .08 },
  buzz: { thick: .0008, front: .8, side: 1.2, back: 1.6 },
  curls: { thick: .014, front: .9, side: 1.32, back: 1.75, bump: .025, lift: .02 },
};

/** Hats, turned on a lathe where they are round. */
function hat(id, tint) {
  const g = new THREE.Group(),
    cloth = new THREE.MeshStandardMaterial({ color: tint, roughness: .85, side: THREE.DoubleSide }),
    dark = new THREE.MeshStandardMaterial({
      color: new THREE.Color(tint).multiplyScalar(.45),
      roughness: .7,
      side: THREE.DoubleSide,
    });
  const lathe = (pts, mat, seg = 28) => {
    const m = new THREE.Mesh(
      new THREE.LatheGeometry(
        pts.map(([r, y]) => new THREE.Vector2(r, y)),
        seg,
      ),
      mat,
    );
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const oval = (m, sx = 1, sz = 1.15) => {
    m.scale.set(sx, 1, sz);
    return m;
  };
  if (id === 'fedora') {
    oval(
      lathe(
        [
          [.001, .132],
          [.07, .13],
          [.1, .11],
          [.112, .06],
          [.115, .03],
          [.116, 0],
        ],
        cloth,
      ),
    );
    oval(
      lathe(
        [
          [.117, .03],
          [.117, 0],
          [.118, .028],
        ],
        dark,
      ),
      1,
      1.15,
    );
    oval(
      lathe(
        [
          [.116, 0],
          [.2, -.004],
          [.215, .012],
          [.2, .002],
          [.116, .004],
        ],
        cloth,
      ),
      1,
      1.12,
    );
  } else if (id === 'beanie') {
    oval(
      lathe(
        [
          [.001, .14],
          [.06, .132],
          [.095, .1],
          [.112, .05],
          [.116, 0],
          [.118, -.04],
        ],
        cloth,
      ),
      1,
      1.12,
    );
    oval(
      lathe(
        [
          [.12, -.045],
          [.124, -.02],
          [.124, .02],
          [.12, .03],
        ],
        dark,
      ),
      1,
      1.12,
    );
  } else if (id === 'flat') {
    oval(
      lathe(
        [
          [.001, .075],
          [.09, .07],
          [.122, .04],
          [.12, .01],
          [.115, 0],
        ],
        cloth,
      ),
      1,
      1.18,
    );
    const peak = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .012, 20, 1, false, -Math.PI / 2, Math.PI), cloth);
    peak.scale.set(1, 1, .7);
    peak.position.set(0, .006, .1);
    peak.rotation.x = .12;
    g.add(peak);
  } else if (id === 'cap') {
    oval(
      lathe(
        [
          [.001, .115],
          [.07, .105],
          [.105, .06],
          [.115, .015],
          [.116, 0],
        ],
        cloth,
      ),
      1,
      1.12,
    );
    const bill = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .01, 20, 1, false, -Math.PI / 2, Math.PI), dark);
    bill.scale.set(1, 1, .85);
    bill.position.set(0, .01, .11);
    bill.rotation.x = .38;
    g.add(bill);
  }
  return g;
}

/** The player's model, dressed as the save says: cheap to call every frame, it only rebuilds when something changed. */
export class Outfit {
  constructor(person) {
    this.p = person;
    person.material.userData.scalp.value = 1;
    this.key = '';
    this.root = new THREE.Group();
    this.root.matrixAutoUpdate = false;
    person.head.add(this.root);
    let mesh = null;
    person.root.traverse((o) => {
      if (!mesh && o.isSkinnedMesh) mesh = o;
    });
    const k = mesh.skeleton.bones.indexOf(person.head);
    const scale = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox);
    this.root.matrix.copy(mesh.skeleton.boneInverses[k]).multiply(mesh.bindMatrix);
    this.top = scale.max.y;
    this.mesh = mesh; // model space to head space
  }
  wear(p) {
    const w = p.wear ?? {},
      h = p.hair ?? { cut: 'kept', tint: 'natural' },
      key = JSON.stringify([w.shirt, w.trousers, w.shoes, w.hat, h.cut, h.tint]);
    if (key === this.key) return;
    this.key = key;
    const u = this.p.material.userData,
      set = (k, item) => {
        const t = item && ITEM[item]?.tint;
        if (t) {
          const c = new THREE.Color(t);
          u[k].value.set(c.r, c.g, c.b, 1);
        } else u[k].value.w = 0;
      };
    set('shirt', w.shirt && `shirt:${w.shirt}`);
    set('legs', w.trousers && `trousers:${w.trousers}`);
    set('shoes', w.shoes && `shoes:${w.shoes}`);
    const tint = HAIR_TINT.find((t) => t[0] === h.tint)?.[3];
    if (tint) {
      const c = new THREE.Color(tint);
      u.hairTint.value.set(c.r, c.g, c.b, 1);
    } else u.hairTint.value.w = 0;
    u.cards.value = h.cut === 'kept' && !w.hat?.match(/fedora|beanie/) ? 1 : 0; // a new cut (or a close hat) takes the loose strands away
    for (const c of [...this.root.children]) {
      this.root.remove(c);
      c.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose?.();
      });
    }
    const covered = w.hat && w.hat !== 'none';
    if (CUTS[h.cut]) {
      /* flat under a hat */
      const m = new THREE.Mesh(
        shell(
          (this.skull ??= skull(this.mesh.geometry)),
          covered ? { ...CUTS[h.cut], thick: .002, bump: 0, lift: 0, part: 0, slick: 0 } : CUTS[h.cut],
        ),
        new THREE.MeshStandardMaterial({ color: tint ?? NATURAL, map: streaks(), roughness: .74, metalness: 0, alphaTest: .5 }),
      );
      m.material.map.repeat.set(1, 1);
      m.castShadow = true;
      this.root.add(m);
    }
    if (w.hat && w.hat !== 'none') {
      const g = hat(w.hat, ITEM[`hat:${w.hat}`].tint);
      const [y, tilt] = { fedora: [.89, -.12], beanie: [.875, -.2], flat: [.885, -.16], cap: [.87, -.22] }[w.hat];
      g.position.set(0, y * this.top, -.005 * this.top);
      g.rotation.x = tilt;
      /* the front sits higher, on the forehead */ g.scale.setScalar(this.top);
      this.root.add(g);
    }
  }
}
export { V };
