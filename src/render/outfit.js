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
  strands = new THREE.CanvasTexture(c);
  strands.wrapS = strands.wrapT = THREE.RepeatWrapping;
  strands.colorSpace = THREE.SRGBColorSpace;
  return strands;
}

/** A shell over the skull, down to a hairline that sits high at the forehead and low at the nape. */
function shell({ thick, front, side, back, bump = 0, lift = 0, slick = 0, part = 0 }) {
  const A = 40,
    T = 14,
    pos = [],
    uv = [],
    idx = [],
    C = [0, .885, .0],
    R = [.096, .118, .113];
  for (let a = 0; a <= A; a++) {
    const az = (a / A) * Math.PI * 2,
      fz = Math.cos(az),
      fx = Math.sin(az),
      lim = fz > 0 ? side + (front - side) * fz * fz : side + (back - side) * fz * fz; // az 0 is the face
    for (let t = 0; t <= T; t++) {
      const ph = (t / T) * lim,
        r =
          1 +
          thick / .1 +
          bump * Math.sin(az * 9) * Math.sin(ph * 7) +
          lift * Math.cos(ph) +
          part * Math.max(0, fx) * Math.cos(ph) * .6;
      const x = Math.sin(ph) * fx * R[0] * r,
        y = Math.cos(ph) * R[1] * r,
        z = Math.sin(ph) * fz * R[2] * r - slick * Math.sin(ph) * Math.max(0, -fz) * .3;
      pos.push(C[0] + x, C[1] + y, C[2] + z);
      uv.push((a / A) * 3, t / T);
    }
  }
  for (let a = 0; a < A; a++)
    for (let t = 0; t < T; t++) {
      const p = a * (T + 1) + t,
        q = p + T + 1;
      idx.push(p, q, p + 1, q, q + 1, p + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const CUTS = {
  // thickness and hairline angles, in the model's measure
  crop: { thick: .004, front: 1.0, side: 1.5, back: 1.95 },
  side: { thick: .007, front: .95, side: 1.45, back: 1.9, part: .05, lift: .02 },
  slick: { thick: .005, front: .85, side: 1.4, back: 1.9, slick: .08 },
  buzz: { thick: .0015, front: 1.05, side: 1.5, back: 1.95 },
  curls: { thick: .014, front: 1.05, side: 1.5, back: 1.9, bump: .025, lift: .02 },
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
    this.top = scale.max.y; // model space to head space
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
    if (CUTS[h.cut]) {
      const m = new THREE.Mesh(
        shell(CUTS[h.cut]),
        new THREE.MeshStandardMaterial({ color: tint ?? NATURAL, map: streaks(), roughness: .62, metalness: 0 }),
      );
      m.material.map.repeat.set(1, 1);
      m.castShadow = true;
      m.scale.setScalar(this.top);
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
