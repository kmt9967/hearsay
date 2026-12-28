// Tyre marks: black rubber laid on the road wherever a tyre slid sideways, locked under the brakes or spun under the throttle
// (core/chassis.js says how hard, axle by axle, in c.slid). Each wheel draws its own strip, piece by piece, and the oldest
// pieces fade over a minute and a half and are reused. One draw for every mark in town.
import * as THREE from 'three';
import { groundAt } from './figures.js';

const N = 1600,
  LIFE = 90,
  STEP = .3;

export class Marks {
  constructor(group) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // one piece: a metre each way, laid flat, stretched to fit
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
    g.setAttribute('aMark', this.info); // when it was laid, and how dark
    const now = (this.now = { value: 0 }),
      m = new THREE.MeshBasicMaterial({
        color: '#0d0c0b',
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
    m.onBeforeCompile = (s) => {
      s.uniforms.uNow = now;
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nattribute vec2 aMark; uniform float uNow; varying float vMark; varying float vEdge;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvMark = aMark.y * (1. - smoothstep(${(LIFE * .55).toFixed(1)}, ${LIFE.toFixed(1)}, uNow - aMark.x)); vEdge = position.x;`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vMark; varying float vEdge;')
        .replace(
          '#include <opaque_fragment>',
          'diffuseColor.a *= vMark * (1. - smoothstep(.22, .5, abs(vEdge)));\n#include <opaque_fragment>',
        ); // soft along both edges, as rubber smears
    };
    this.mesh = new THREE.InstancedMesh(g, m, N);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    group.add(this.mesh);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, zero);
    this.next = 0;
    this.trail = new Map();
    this.clock = 0;
    this.laid = 0;
    this.by = new Map();
    this.M = new THREE.Matrix4();
    this.X = new THREE.Vector3();
    this.Y = new THREE.Vector3();
    this.Z = new THREE.Vector3();
    this.U = new THREE.Vector3(0, 1, 0);
  }
  /** One wheel this picture: where its tyre meets the road (`at`, world), how hard it is sliding (1 and up), and the tyre's width.
   *  Below 1 it grips and the strip it was drawing ends. */
  track(key, at, slide, width) {
    const was = this.trail.get(key);
    if (!(slide > 1)) {
      if (was) this.trail.delete(key);
      return;
    }
    const y = groundAt(at.x, at.z) + .015,
      here = { x: at.x, y, z: at.z, t: this.clock };
    if (!was || this.clock - was.t > .25 || Math.hypot(at.x - was.x, at.z - was.z) > 3) {
      this.trail.set(key, here);
      return;
    } // a new strip
    const len = Math.hypot(at.x - was.x, at.z - was.z);
    if (len < STEP) {
      was.t = this.clock;
      return;
    }
    this.Z.set(at.x - was.x, y - was.y, at.z - was.z).normalize();
    this.X.crossVectors(this.U, this.Z).normalize();
    this.Y.crossVectors(this.Z, this.X);
    this.M.makeBasis(this.X.multiplyScalar(width), this.Y, this.Z.multiplyScalar(len + .04)).setPosition(
      (at.x + was.x) / 2,
      (y + was.y) / 2,
      (at.z + was.z) / 2,
    );
    const i = this.next;
    this.next = (this.next + 1) % N;
    this.mesh.setMatrixAt(i, this.M);
    this.info.setXY(i, this.clock, Math.min(.62, .2 + (slide - 1) * .45));
    this.laid++;
    this.by.set(key, (this.by.get(key) ?? 0) + 1); /* how many pieces each wheel has laid */
    this.mesh.instanceMatrix.needsUpdate = true;
    this.info.needsUpdate = true;
    this.trail.set(key, here);
  }
  update(dt) {
    this.clock += dt;
    this.now.value = this.clock;
    if (this.trail.size > 200) for (const [k, v] of this.trail) if (this.clock - v.t > 1) this.trail.delete(k);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
