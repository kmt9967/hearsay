// The flashing lights on a patrol car or an ambulance answering a call: two lamps on the roof that sweep round in turn, and
// the colour they throw on the street, walls and people near the closest one. With the calm camera on they glow and do not flash.
import * as THREE from 'three';
import { radial, shared } from './materials.js';

const ROOM = 4,
  TINT = { cruiser: ['#ff2418', '#2a5cff'], ambulance: ['#ff2418', '#fff1dc'] };
/** How bright lamp 0 or 1 is at a moment: it sweeps past you once a turn, the other half a turn later. */
export const sweep = (t, k) => Math.max(0, Math.cos((t * 1.5 + k * .5) * Math.PI * 2)) ** 5;

/** Where the roof lamps are: the top of the body, a little in from its sides. */
export function roofLamps(mesh) {
  const P = mesh.geometry.attributes.position,
    v = new THREE.Vector3();
  let top = -9,
    z = 0,
    n = 0,
    x = 0;
  for (let k = 0; k < P.count; k++) top = Math.max(top, v.fromBufferAttribute(P, k).applyMatrix4(mesh.fix).y);
  for (let k = 0; k < P.count; k++)
    if (v.fromBufferAttribute(P, k).applyMatrix4(mesh.fix).y > top - .05) {
      z += v.z;
      n++;
      x = Math.max(x, Math.abs(v.x));
    }
  return [Math.max(.22, Math.min(.5, x * .7)), top, z / Math.max(1, n)];
}

export class Beacons {
  constructor(group) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROOM * 6), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ROOM * 6), 3));
    this.dots = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        map: radial(),
        size: 3.2,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
        fog: true,
      }),
    );
    this.dots.frustumCulled = false;
    group.add(this.dots);
    this.P = new THREE.Vector3();
    this.C = new THREE.Color();
    this.t = 0;
    this.begin(0);
  }
  begin(dt, calm) {
    this.t += dt;
    this.calm = calm;
    this.n = 0;
    this.best = Infinity;
    shared.uFlash.value.w = 0;
  }
  /** A car on a call: its frame, its roof lamps and how far off it is. */
  put(kind, M, [x, y, z], far, night) {
    if (this.n >= ROOM || far > 260) return;
    const pos = this.dots.geometry.attributes.position,
      col = this.dots.geometry.attributes.color,
      tint = TINT[kind] ?? TINT.cruiser,
      on = [0, 1].map((k) => (this.calm ? .4 : sweep(this.t, k)));
    for (const k of [0, 1]) {
      this.P.set(k ? -x : x, y + .04, z).applyMatrix4(M);
      const o = this.n * 2 + k,
        v = on[k] * (.75 + night * .6);
      this.C.set(tint[k]);
      pos.setXYZ(o, this.P.x, this.P.y, this.P.z);
      col.setXYZ(o, this.C.r * v, this.C.g * v, this.C.b * v);
    }
    this.n++;
    if (far < this.best && far < 90) {
      this.best = far;
      const k = on[0] >= on[1] ? 0 : 1;
      this.P.set(0, y + .1, z).applyMatrix4(M);
      shared.uFlash.value.set(this.P.x, this.P.y, this.P.z, on[k] * (.1 + night * 1.9));
      shared.uFlashTint.value.set(tint[k]);
    }
  }
  end() {
    const g = this.dots.geometry;
    g.setDrawRange(0, this.n * 2);
    this.dots.visible = this.n > 0;
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
  }
  dispose() {
    this.dots.geometry.dispose();
    this.dots.material.dispose();
    shared.uFlash.value.w = 0;
  }
}

/** The soft dark patch under a car, so that it stands on the road in flat light too. */
export function underShade(room) {
  const N = 48,
    data = new Uint8Array(N * N * 4),
    edge = (t) => {
      const q = Math.min(1, Math.min(t, 1 - t) / .24);
      return q * q * (3 - 2 * q);
    };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) data[(j * N + i) * 4 + 3] = 255 * edge((i + .5) / N) * edge((j + .5) / N);
  const map = new THREE.DataTexture(data, N, N);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const m = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map,
      color: '#000000',
      transparent: true,
      opacity: .62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    room,
  );
  m.frustumCulled = false;
  m.count = 0;
  m.renderOrder = -1;
  return m;
}
