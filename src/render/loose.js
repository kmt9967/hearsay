// The light things about the street (core/loose.js) as they lie now, the planks of a broken crate, and the bits that fly off
// in a crash: glass that glitters and drops, splinters of wood. All drawn by the game's own code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundAt } from '../core/city.js';
import { LOOSE, THINGS, thing } from '../core/loose.js';

const pic = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const planks = (x, w, h) => {
  x.fillStyle = '#9a7848';
  x.fillRect(0, 0, w, h);
  for (let k = 0; k < 5; k++) {
    x.fillStyle = ['#a5824f', '#8f6e40', '#9d7a49', '#876839', '#a07d4c'][k];
    x.fillRect(0, (k * h) / 5 + 1, w, h / 5 - 2);
    for (let n = 0; n < 9; n++) {
      x.fillStyle = `rgba(60,38,16,${.08 + ((n * 7) % 5) * .02})`;
      x.fillRect((n * 37 + k * 19) % w, (k * h) / 5 + 3 + ((n * 5) % (h / 5 - 6)), 26 + ((n * 11) % 30), 1);
    }
  }
  x.fillStyle = '#7c5e34';
  x.fillRect(0, 0, 10, h);
  x.fillRect(w - 10, 0, 10, h);
  x.fillStyle = '#3a2c1a';
  for (const px of [5, w - 5]) for (let k = 0; k < 5; k++) x.fillRect(px - 1, ((k + .5) * h) / 5 - 1, 3, 3);
};
const card = (x, w, h) => {
  x.fillStyle = '#b08d5e';
  x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(90,62,30,.18)';
  for (let k = 0; k < w; k += 5) x.fillRect(k, 0, 1, h);
  x.fillStyle = '#cdb88c';
  x.fillRect(0, h / 2 - 7, w, 14);
};
const stripes = (x, w, h) => {
  x.fillStyle = '#d9551e';
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#eceae2';
  x.fillRect(0, h * .22, w, h * .16);
  x.fillRect(0, h * .52, w, h * .14);
};
const boards = (x, w, h) => {
  x.fillStyle = '#eceae2';
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#c8321e';
  for (let k = -1; k < 8; k++) {
    x.beginPath();
    x.moveTo(k * 32, h);
    x.lineTo(k * 32 + 16, h);
    x.lineTo(k * 32 + 16 + h * .6, 0);
    x.lineTo(k * 32 + h * .6, 0);
    x.fill();
  }
};
const ribs = (x, w, h) => {
  x.fillStyle = '#3b4640';
  x.fillRect(0, 0, w, h);
  for (let k = 0; k < w; k += 8) {
    x.fillStyle = '#2e3833';
    x.fillRect(k, 0, 3, h);
    x.fillStyle = '#4b5850';
    x.fillRect(k + 4, 0, 1, h);
  }
  x.fillStyle = '#252d29';
  x.fillRect(0, 0, w, 8);
  x.fillRect(0, h * .6, w, 3);
};

export class LooseThings {
  constructor(scene, smooth) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const mat = (map, extra) => smooth(new THREE.MeshStandardMaterial({ map, roughness: .85, ...extra })),
      at = (g, y) => g.translate(0, y, 0);
    this.sets = {};
    const cone = new THREE.LatheGeometry(
        [
          [0, .7],
          [.035, .7],
          [.13, .05],
          [.19, .05],
          [.19, 0],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        14,
      ),
      bin = new THREE.LatheGeometry(
        [
          [0, .92],
          [.16, .91],
          [.27, .85],
          [.3, .84],
          [.3, .8],
          [.275, .79],
          [.23, 0],
          [0, 0],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        18,
      );
    const many = {
      crate: [at(new THREE.BoxGeometry(.6, .5, .6), .25), mat(pic(128, 128, planks))],
      box: [at(new THREE.BoxGeometry(.48, .38, .4), .19), mat(pic(64, 64, card))],
      cone: [cone, mat(pic(8, 64, stripes), { side: THREE.DoubleSide })],
      bin: [bin, mat(pic(128, 64, ribs), { roughness: .6, side: THREE.DoubleSide })],
      barrier: [
        mergeGeometries(
          [
            [1, .2, .03, 0, .8, 0],
            [1, .16, .03, 0, .42, 0],
            ...[-.44, .44].flatMap((x) => [
              [.05, .95, .04, x, .475, 0],
              [.05, .05, .5, x, .025, 0],
            ]),
          ].map(([w, h, d, x, y, z]) => {
            const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
            if (w < .1) {
              const u = g.attributes.uv;
              for (let k = 0; k < u.count; k++) u.setXY(k, .14, .5);
            }
            return g;
          }),
        ),
        mat(pic(256, 40, boards)),
      ],
    };
    for (const [k, [g, m]] of Object.entries(many)) {
      const n = THINGS.filter((o) => o.kind === k).length,
        i = (this.sets[k] = new THREE.InstancedMesh(g, m, Math.max(1, n)));
      i.count = 0;
      i.frustumCulled = false;
      i.castShadow = i.receiveShadow = true;
      this.group.add(i);
    }
    const wood = (this.sets.plank = new THREE.InstancedMesh(
      new THREE.BoxGeometry(.58, .025, .1),
      mat(
        pic(64, 16, (x, w, h) => {
          x.fillStyle = '#9a7848';
          x.fillRect(0, 0, w, h);
          x.fillStyle = 'rgba(60,38,16,.2)';
          for (let k = 0; k < 5; k++) x.fillRect(k * 13, 2 + ((k * 3) % h), 22, 1);
        }),
      ),
      160,
    ));
    wood.count = 0;
    wood.frustumCulled = false;
    wood.receiveShadow = true;
    this.group.add(wood);
    const N = (this.N = 110);
    this.bits = Array.from({ length: N }, () => ({ age: 9 }));
    this.next = 0; /* flying bits: the first half glass, the rest wood */
    this.glass = new THREE.InstancedMesh(
      new THREE.TetrahedronGeometry(.035).scale(1, .3, 1),
      new THREE.MeshStandardMaterial({
        color: '#cfe4e2',
        roughness: .08,
        metalness: .1,
        emissive: '#5d7474',
        emissiveIntensity: .35,
      }),
      N,
    );
    this.glass.frustumCulled = false;
    this.group.add(this.glass);
    this.M = new THREE.Matrix4();
    this.T = new THREE.Matrix4();
    this.P = new THREE.Vector3();
    this.Q = new THREE.Quaternion();
    this.E = new THREE.Euler();
    this.S = new THREE.Vector3();
    this.C = new THREE.Color();
  }
  /** Bits thrown from a knock: at {x, y, z}, going the way (dx, dz), `n` of them, of glass or wood. */
  burst(at, dx, dz, n, wood = false) {
    for (; n > 0; n--) {
      const b = this.bits[this.next];
      this.next = (this.next + 1) % this.N;
      const t = Math.random() * 6.3,
        r = .6 + Math.random() * 2;
      Object.assign(b, {
        age: 0,
        wood,
        x: at.x + (Math.random() - .5) * .5,
        y: at.y + Math.random() * .4,
        z: at.z + (Math.random() - .5) * .5,
        vx: dx * .35 + Math.cos(t) * r,
        vy: 1 + Math.random() * 2.6,
        vz: dz * .35 + Math.sin(t) * r,
        s: wood ? 1.6 + Math.random() * 2 : .6 + Math.random() * 1.1,
        r: t,
      });
    }
  }
  update(game, dt, camera) {
    const s = game.state;
    for (const m of Object.values(this.sets)) m.count = 0;
    THINGS.forEach((was, n) => {
      const o = thing(s, n),
        x = o.x - camera.position.x,
        z = o.z - camera.position.z;
      if (x * x + z * z > 4900) return;
      const y = groundAt(o.x, o.z) + (o.h ?? 0),
        K = LOOSE[was.kind];
      if (o.broken) {
        const m = this.sets.plank;
        for (let k = 0; k < 9 && m.count < 160; k++) {
          const a = was.a + k * 2.4,
            r = .12 + ((k * 37) % 11) * .07;
          m.setMatrixAt(
            m.count++,
            this.M.compose(
              this.P.set(o.x + Math.cos(a) * r, y + .015 + k * .012, o.z + Math.sin(a) * r),
              this.Q.setFromEuler(this.E.set(((k % 3) - 1) * .1, a * 1.7, (k % 2) * .12)),
              this.S.set(k % 4 === 3 ? .5 : 1, 1, 1),
            ),
          );
        }
        return;
      }
      const m = this.sets[was.kind],
        tip = o.tip ?? 0,
        flat = (tip * tip * (3 - 2 * tip) * Math.PI) / 2,
        round = was.kind === 'bin' || was.kind === 'cone';
      if (round) {
        this.M.makeRotationY(o.a ?? 0);
        if (tip) {
          this.T.makeTranslation(0, K.r * Math.sin(flat) * .82, 0);
          this.M.multiply(this.T)
            .multiply(this.T.makeRotationZ(flat))
            .multiply(this.T.makeTranslation(0, -K.h * .5 * Math.sin(flat), 0));
          if (o.spin) this.M.multiply(this.T.makeRotationY(-o.spin));
        }
      } /* on its side across the way it went, and rolling */
      else if (was.kind === 'barrier') {
        this.M.makeRotationY(o.a ?? 0);
        if (tip) this.M.multiply(this.T.makeRotationX(flat));
      } /* a barrier goes flat on its face */
      else {
        this.M.makeRotationY(o.a ?? 0);
        if (o.h > .02) this.M.multiply(this.T.makeRotationX(o.spin ?? 0));
      }
      this.M.premultiply(this.T.makeTranslation(o.x, y, o.z));
      m.setMatrixAt(m.count++, this.M);
    });
    for (const m of Object.values(this.sets)) m.instanceMatrix.needsUpdate = true;
    let live = 0;
    this.bits.forEach((b) => {
      if (b.age > 5) return;
      b.age += dt;
      const g = groundAt(b.x, b.z) + .012;
      if (b.y > g || b.vy > 0) {
        b.vy -= 9.81 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.r += dt * 11;
        if (b.y <= g) {
          b.y = g;
          b.vy = b.vy < -2 ? -b.vy * .25 : 0;
          b.vx *= .4;
          b.vz *= .4;
        }
      }
      this.glass.setMatrixAt(
        live,
        this.M.compose(
          this.P.set(b.x, b.y, b.z),
          this.Q.setFromEuler(this.E.set(b.y > g + .01 ? b.r : 0, b.r * .7, 0)),
          this.S.setScalar(b.s * Math.min(1, (5.2 - b.age) * 2)),
        ),
      );
      this.glass.setColorAt(live++, this.C.set(b.wood ? '#8a6a3c' : '#ffffff'));
    });
    this.glass.count = live;
    this.glass.instanceMatrix.needsUpdate = true;
    if (this.glass.instanceColor) this.glass.instanceColor.needsUpdate = true;
    this.glass.visible = live > 0;
  }
  dispose() {
    this.group.removeFromParent();
    for (const m of [...Object.values(this.sets), this.glass]) {
      m.geometry.dispose();
      m.material.map?.dispose();
      m.material.dispose();
      m.dispose();
    }
  }
}
