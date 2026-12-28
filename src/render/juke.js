// The jukebox while a record plays: its two tubes and the glass over the titles light up, the colours climb the tubes, and
// some of it falls on the floor in front. Off, it is the painted thing furniture.js builds. Two draws, only while it plays.
import * as THREE from 'three';
import { ROOMS } from '../core/rooms.js';
import { playing } from '../core/tunes.js';

const RUNGS = 9,
  FAR = 40,
  C = new THREE.Color(),
  D = new THREE.Color();
export class Jukebox {
  constructor(scene) {
    const q = (this.q = ROOMS.bar.things.find((t) => t.kind === 'juke').piece),
      w = q.wide,
      d = q.deep,
      P = [],
      I = [];
    const quad = (x0, y0, x1, y1, z, z1 = z) => {
        const n = P.length / 3;
        P.push(x0, y0, z, x1, y0, z1, x1, y1, z1, x0, y1, z);
        I.push(n, n + 1, n + 2, n, n + 2, n + 3);
      },
      f = d / 2 + .004,
      back = d / 2 - .062;
    for (const x of [-1, 1])
      for (let k = 0; k < RUNGS; k++) {
        const l = x * (w / 2 - .045) - .038,
          r = l + .076,
          y = .1 + k / RUNGS,
          e = y + 1 / RUNGS;
        quad(l, y, r, e, f);
        quad(l, y, l, e, back, f);
        quad(r, y, r, e, f, back);
      } /* front and both sides of a tube */
    for (let c = 0; c < 6; c++)
      for (let r = 0; r < 4; r++)
        quad(
          -w / 2 + .143 + c * .1,
          .996 + r * .09,
          -w / 2 + .237 + c * .1,
          1.054 + r * .09,
          d / 2 - .036,
        ); /* the titles, lit from behind */
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(1), 3));
    g.setIndex(I);
    this.lamps = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
    const s = document.createElement('canvas');
    s.width = s.height = 64;
    {
      const x = s.getContext('2d'),
        k = x.createRadialGradient(32, 32, 2, 32, 32, 31);
      k.addColorStop(0, 'rgba(255,255,255,.55)');
      k.addColorStop(.5, 'rgba(255,255,255,.26)');
      k.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = k;
      x.fillRect(0, 0, 64, 64);
    }
    this.pool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.2).rotateX(-Math.PI / 2).translate(0, .012, d / 2 + .42),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(s),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    this.group = new THREE.Group();
    this.group.add(this.lamps, this.pool);
    this.group.position.set(q.x, .16, q.z);
    this.group.rotation.y = q.a;
    this.group.visible = false;
    scene.add(this.group);
    this.lit = 0;
  }
  update(game, dt, camera, calm) {
    const s = game.state,
      u = playing(s),
      on = u?.room === 'bar' ? 1 : 0;
    this.lit += (on - this.lit) * Math.min(1, dt * 4);
    const v = (this.group.visible =
      this.lit > .02 && Math.hypot(camera.position.x - this.q.x, camera.position.z - this.q.z) < FAR);
    if (!v) return;
    const a = this.lamps.geometry.attributes.color,
      t = s.t * (calm ? .12 : .45),
      put = (n, c, k, e = c) => {
        for (let j = 0; j < 4; j++) {
          const q = j < 2 ? c : e;
          a.setXYZ(n * 4 + j, q.r * k, q.g * k, q.b * k);
        }
      },
      hue = (x) => ((x % 1) + 1) % 1;
    for (let k = 0; k < RUNGS * 2; k++) {
      const at = (y) => hue(y * .55 - t * .5),
        y = (k % RUNGS) / RUNGS;
      C.setHSL(at(y), .85, .5);
      D.setHSL(at(y + 1 / RUNGS), .85, .5);
      for (let q = 0; q < 3; q++) put(k * 3 + q, C, this.lit * 1.5, D);
    }
    const back = D.setHSL(hue(.12 - t * .15), .55, .72);
    for (let k = RUNGS * 6; k < a.count / 4; k++) put(k, k % 3 ? back : C.setRGB(1, .42, .3), this.lit * (k % 3 ? 1.25 : 1));
    a.needsUpdate = true;
    this.pool.material.color.setHSL(hue(.27 - t * .5), .7, .5).multiplyScalar(this.lit * .3);
  }
}
