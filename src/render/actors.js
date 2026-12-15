// Everything that moves. All people share one draw call and all cars two more; limbs swing in the shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAST } from '../core/cast.js';

export const COAT = { grey: '#8b8f96', red: '#c23b36', navy: '#2d4a86', mustard: '#d7a02c', green: '#3f8156' };
export const PAINT = { white: '#e9e6de', teal: '#2f9088', orange: '#dd7433', black: '#2b2d33', cream: '#e3cf9f', plum: '#7b3f6c' };

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Marks every vertex with the body part it belongs to, so the shader can colour and swing it. */
const part = (g, id) => {
  const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv');
  return n.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n.attributes.position.count).fill(id), 1));
};
const tint = (g, hex) => {
  const n = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), a = []; n.deleteAttribute('uv');
  for (let i = 0; i < n.attributes.position.count; i++) a.push(c.r, c.g, c.b);
  return n.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
};

export class People {
  constructor(scene) {
    const g = mergeGeometries([                              // parts: 0-1 legs, 2 torso, 3-4 arms, 5 skin, 6 hair, 7 hat
      part(box(.17, .78, .2, -.12, .39, 0), 0), part(box(.17, .78, .2, .12, .39, 0), 1),
      part(new THREE.CylinderGeometry(.2, .33, .92, 8).translate(0, 1.12, 0), 2), part(box(.44, .14, .28, 0, 1.52, 0), 2),
      part(box(.13, .62, .16, -.31, 1.24, 0), 3), part(box(.13, .62, .16, .31, 1.24, 0), 4),
      part(new THREE.IcosahedronGeometry(.2, 1).translate(0, 1.79, 0), 5), part(box(.05, .05, .07, 0, 1.77, .2), 5),
      part(new THREE.SphereGeometry(.225, 8, 5, 0, 6.3, 0, 1.5).translate(0, 1.83, -.03), 6),
      part(new THREE.CylinderGeometry(.16, .25, .13, 8).translate(0, 2.02, 0), 7), part(new THREE.CylinderGeometry(.32, .32, .03, 8).translate(0, 1.96, 0), 7),
    ]);
    const n = CAST.length + 1, m = new THREE.MeshLambertMaterial();
    this.attr = {};
    for (const k of ['iCoat', 'iSkin', 'iHair', 'iMove']) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a); this.attr[k] = a;
    }
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aPart; attribute vec3 iCoat, iSkin, iHair, iMove; varying vec3 vC;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float sw = sin(iMove.x) * iMove.y, an = 0., py = 0.;
          if (aPart < .5) { an = sw * .75; py = .78; }
          else if (aPart < 1.5) { an = -sw * .75; py = .78; }
          else if (aPart > 2.5 && aPart < 3.5) { an = -sw * .7; py = 1.52; }
          else if (aPart > 3.5 && aPart < 4.5) { an = sw * .7 - iMove.z * 1.2; py = 1.52; }
          float cs = cos(an), sn = sin(an);
          transformed.yz = vec2(py, 0.) + mat2(cs, sn, -sn, cs) * (transformed.yz - vec2(py, 0.));
          transformed.y += abs(cos(iMove.x)) * .05 * iMove.y * step(1.5, aPart);
          if (aPart > 6.5 && iHair.r >= 0.) transformed *= 0.;
          vC = aPart < 1.5 ? vec3(.03, .03, .045) : aPart < 4.5 ? iCoat : aPart < 5.5 ? iSkin : aPart < 6.5 ? abs(iHair) : iCoat * .6;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vC;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vC;');
    };
    this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.castShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.phase = new Float32Array(n); this.last = Array.from({ length: n }, () => ({ x: 0, z: 0, a: 0, s: 0, off: true }));
    CAST.forEach((p, i) => { this.paint('iCoat', i, p.look[0]); this.paint('iSkin', i, p.look[1]); this.paint('iHair', i, p.look[2], p.warden); });
    this.paint('iSkin', n - 1, '#c99a78'); this.paint('iHair', n - 1, '#3a2820');
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(1.06, 1.06, 1.06);
    this.none = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  /** A negative hair colour tells the shader to keep the warden's hat. */
  paint(k, i, hex, hat = false) {
    const c = new THREE.Color(hex), s = hat ? -1 : 1;
    this.attr[k].setXYZ(i, s * Math.max(c.r, .004), s * c.g, s * c.b); this.attr[k].needsUpdate = true;
  }

  place(i, o, dt, { hide = false, down = false, wave = 0 } = {}) {
    const l = this.last[i];
    if (hide) { this.mesh.setMatrixAt(i, this.none); l.x = o.x; l.z = o.z; l.off = true; return; }
    if (l.off || Math.hypot(o.x - l.x, o.z - l.z) > 6) { l.x = o.x; l.z = o.z; l.a = o.a; l.off = false; }
    const k = Math.min(1, dt * 14), nx = l.x + (o.x - l.x) * k, nz = l.z + (o.z - l.z) * k, v = Math.hypot(nx - l.x, nz - l.z) / Math.max(dt, .001);
    l.s += (Math.min(v / 3.4, 1.25) - l.s) * Math.min(1, dt * 9); l.x = nx; l.z = nz;
    l.a += Math.atan2(Math.sin(o.a - l.a), Math.cos(o.a - l.a)) * Math.min(1, dt * 9);
    this.phase[i] = (this.phase[i] + v * dt * 2.5) % (Math.PI * 2);
    this.attr.iMove.setXYZ(i, this.phase[i], l.s < .05 ? 0 : l.s, wave);
    this.E.set(down ? -1.45 : 0, l.a, 0, 'YXZ');
    this.mesh.setMatrixAt(i, this.M.compose(this.P.set(l.x, down ? .3 : .14, l.z), this.Q.setFromEuler(this.E), this.S));
  }

  update(game, dt, now) {
    const s = game.state, me = CAST.length;
    CAST.forEach((c, i) => {
      const n = s.npcs[c.id], wave = n.chat > 0 ? .5 + .5 * Math.sin(now * 6 + i) : n.alarm > 0 ? 1 : 0;
      this.place(i, n, dt, { hide: n.inside || !!n.riding, down: n.down > 0, wave });
    });
    if (this.coat !== s.player.coat) this.paint('iCoat', me, COAT[(this.coat = s.player.coat)]);
    this.place(me, s.player, dt, { hide: !!s.player.car, wave: s.player.cargo ? .8 : 0 });
    this.attr.iMove.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Cars {
  constructor(scene, game) {
    const n = game.state.cars.length + game.state.traffic.length;
    const wheel = (x, z) => tint(new THREE.CylinderGeometry(.38, .38, .26, 10).rotateZ(Math.PI / 2).translate(x, .38, z), '#14151a');
    const cab = new THREE.CylinderGeometry(.98, 1.28, .68, 4, 1).rotateY(Math.PI / 4).scale(.98, 1, 1.45).translate(0, 1.3, -.2);
    const body = mergeGeometries([
      tint(box(1.72, .52, 3.9, 0, .7, 0), '#fff'), tint(box(1.6, .2, 1.1, 0, 1.02, 1.35), '#f2f2f2'), tint(cab, '#33414c'), tint(box(1.32, .08, 1.8, 0, 1.66, -.2), '#fff'),
      tint(box(1.8, .16, .14, 0, .55, 1.98), '#999'), tint(box(1.8, .16, .14, 0, .55, -1.98), '#999'), wheel(-.8, 1.2), wheel(.8, 1.2), wheel(-.8, -1.2), wheel(.8, -1.2),
    ]);
    const lamp = (x, z, c) => tint(box(.32, .16, .06, x, .8, z), c);
    const lights = mergeGeometries([lamp(-.6, 1.97, '#ffe2a8'), lamp(.6, 1.97, '#ffe2a8'), lamp(-.6, -1.97, '#d22'), lamp(.6, -1.97, '#d22')]);
    this.mesh = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial({ vertexColors: true }), n); this.mesh.castShadow = true;
    this.lights = new THREE.InstancedMesh(lights, new THREE.MeshBasicMaterial({ vertexColors: true }), n);
    this.mesh.frustumCulled = this.lights.frustumCulled = false;
    scene.add(this.mesh, this.lights);
    this.M = new THREE.Matrix4(); this.C = new THREE.Color(); this.seen = []; this.at = [];
  }
  update(game, dt) {
    const s = game.state, k = Math.min(1, dt * 18);
    [...s.cars, ...s.traffic].forEach((c, i) => {
      const l = (this.at[i] ??= { x: c.x, z: c.z, a: c.a });
      if (Math.hypot(c.x - l.x, c.z - l.z) > 8) Object.assign(l, { x: c.x, z: c.z, a: c.a });
      l.x += (c.x - l.x) * k; l.z += (c.z - l.z) * k; l.a += Math.atan2(Math.sin(c.a - l.a), Math.cos(c.a - l.a)) * k;
      this.M.makeRotationY(l.a).setPosition(l.x, 0.02, l.z); this.mesh.setMatrixAt(i, this.M); this.lights.setMatrixAt(i, this.M);
      if (this.seen[i] !== c.paint) { this.mesh.setColorAt(i, this.C.set(PAINT[(this.seen[i] = c.paint)])); this.mesh.instanceColor.needsUpdate = true; }
    });
    this.mesh.instanceMatrix.needsUpdate = this.lights.instanceMatrix.needsUpdate = true;
  }
  where(game, id) { return this.at[game.state.cars.findIndex((c) => c.id === id)]; }
}
