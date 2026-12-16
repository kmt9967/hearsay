// Everything that moves. All people share one draw call and all cars two more; limbs swing in the shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAST } from '../core/cast.js';

export const COAT = { grey: '#8b8f96', red: '#c23b36', navy: '#2d4a86', mustard: '#d7a02c', green: '#3f8156' };
export const PAINT = { white: '#e9e6de', teal: '#2f9088', orange: '#dd7433', black: '#2b2d33', cream: '#e3cf9f', plum: '#7b3f6c' };

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const tint = (g, hex) => {
  const n = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), a = []; n.deleteAttribute('uv');
  for (let i = 0; i < n.attributes.position.count; i++) a.push(c.r, c.g, c.b);
  return n.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
};

// What each person looks like beyond their colours. Every option below is a bit in one number per person.
const OPT = { short: 0, long: 1, bun: 2, curls: 3, fringe: 4, beard: 5, glasses: 6, scarf: 7, apron: 8, skirt: 9, cap: 10, brim: 11, bag: 12 };
const STYLE = {
  odile: 'bun apron skirt', bram: 'curls beard', wick: 'fringe brim scarf', mercy: 'curls skirt glasses', osei: 'short glasses', vane: 'bun scarf skirt', pell: 'short beard apron',
  crane: 'fringe beard', dov: 'short beard', sable: 'long glasses', juno: 'long bag', nell: 'long skirt scarf', tansy: 'bun apron skirt', rook: 'short brim', lark: 'curls bag', hesper: 'bun skirt glasses',
  ivo: 'short beard scarf', marlo: 'short glasses scarf', w1: 'long cap', w2: 'short cap', w3: 'bun cap', w4: 'short cap beard', you: 'short bag',
};
const styleOf = (id) => STYLE[id].split(' ').reduce((n, k) => n + (1 << OPT[k]), 0);
// Where a piece hangs (leg, leg, torso, arm, arm, head) and which colour it takes.
const TONE = { coat: 0, trim: 1, skin: 2, hair: 3, trouser: 4, shoe: 5, shirt: 6, ink: 7, brass: 8, accent: 9, lip: 10 };
const SWING = `
  float sp = sin(iMove.x), sw = sp * iMove.y, side = mod(aPart, 2.) < .5 ? 1. : -1.;
  bool shown = aOpt < 0. || ((int(iStyle) >> int(aOpt + .5)) & 1) == 1;
  if (aPart < 1.5) {                                          // hip, then a knee that only bends backwards
    float bend = (.15 + max(0., cos(iMove.x) * -side) * 1.15) * min(iMove.y, 1.);
    if (transformed.y < .42) transformed.yz = vec2(.42, 0.) + turn(bend) * (transformed.yz - vec2(.42, 0.));
    transformed.yz = vec2(.8, 0.) + turn(-side * sw * .62) * (transformed.yz - vec2(.8, 0.));
  } else if (aPart > 2.5 && aPart < 4.5) {                    // shoulder and elbow
    float lift = aPart > 3.5 ? iMove.z : 0.;
    float x0 = aPart > 3.5 ? .265 : -.265;
    if (transformed.y < 1.17) transformed.yz = vec2(1.17, 0.) + turn(-(.18 + .75 * min(iMove.y, 1.2) * .7 + lift * 1.1)) * (transformed.yz - vec2(1.17, 0.));
    transformed.yz = vec2(1.46, 0.) + turn(-side * sw * .55 - lift * .55) * (transformed.yz - vec2(1.46, 0.));
  } else if (aPart > 4.5) {                                   // a head that nods along while talking
    float nod = iMove.z * .1 * sin(uTime * 5. + float(gl_InstanceID));
    transformed.yz = vec2(1.6, 0.) + turn(nod) * (transformed.yz - vec2(1.6, 0.));
  } else if (transformed.y < 1.05) transformed.z += (1.05 - transformed.y) * sin(iMove.x * 2.) * .12 * iMove.y;   // coat tails
  if (aPart > 1.5) transformed.y += abs(cos(iMove.x)) * .045 * iMove.y + (transformed.y > 1.1 ? sin(uTime * 1.7 + float(gl_InstanceID) * 1.3) * .006 : 0.);
  if (!shown) transformed *= 0.;`;

export class People {
  constructor(scene) {
    const list = [];
    const add = (g, at, tone, opt = -1) => {
      const n = g.index ? g.toNonIndexed() : g, c = n.attributes.position.count, f = (v) => new THREE.Float32BufferAttribute(new Array(c).fill(v), 1);
      n.deleteAttribute('uv'); n.setAttribute('aPart', f(at)); n.setAttribute('aTone', f(TONE[tone])); n.setAttribute('aOpt', f(opt)); list.push(n);
    };
    const cyl = (a, b, hgt, x, y, z = 0, seg = 8) => new THREE.CylinderGeometry(a, b, hgt, seg, 1).translate(x, y, z);
    const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, u = 8, v = 6) => new THREE.SphereGeometry(r, u, v).scale(sx, sy, sz).translate(x, y, z);
    const turned = (pts, seg = 14, flat = .74, from = 0, arc = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, from, arc).scale(1, 1, flat);
    for (const [k, x] of [[0, -.1], [1, .1]]) {
      add(cyl(.088, .07, .42, x, .6), k, 'trouser'); add(cyl(.07, .058, .36, x, .24), k, 'trouser'); add(ball(.072, x, .05, .045, .95, .75, 1.75), k, 'shoe');
    }
    for (const [k, x] of [[3, -.265], [4, .265]]) {
      add(ball(.086, x * .93, 1.455, 0), k, 'coat'); add(cyl(.07, .062, .32, x, 1.31), k, 'coat'); add(cyl(.061, .054, .27, x, 1.045), k, 'coat'); add(cyl(.062, .062, .05, x, .925), k, 'trim'); add(ball(.052, x, .87, .005, .8, 1.15, 1), k, 'skin');
    }
    add(turned([[.315, .6], [.3, .74], [.25, .98], [.208, 1.12], [.232, 1.3], [.243, 1.42], [.2, 1.505], [.1, 1.56]]), 2, 'coat');
    add(turned([[.222, 1.075], [.214, 1.12], [.222, 1.155]]), 2, 'trim'); add(box(.07, .055, .02, 0, 1.115, .163), 2, 'brass');
    add(new THREE.CylinderGeometry(.105, .15, .085, 10, 1, true).scale(1, 1, .86).translate(0, 1.565, -.005), 2, 'trim');
    add(new THREE.ConeGeometry(.075, .2, 3).rotateX(Math.PI).scale(1, 1, .25).rotateX(-.16).translate(0, 1.445, .165), 2, 'shirt');
    for (const x of [-1, 1]) add(box(.05, .24, .018, 0, 0, 0).rotateZ(x * .3).rotateX(-.14).translate(x * .068, 1.425, .175), 2, 'trim');
    for (const y of [1.26, 1.19, 1.0, .9]) add(ball(.014, .035, y, .162 + (1.19 - y) * .11, 1, 1, .6, 6, 4), 2, 'brass');
    add(cyl(.062, .07, .16, 0, 1.61), 5, 'skin');
    add(ball(.17, 0, 1.79, 0, .9, 1.1, .98, 12, 9), 5, 'skin'); add(ball(.115, 0, 1.685, .03, .95, .8, 1, 10, 7), 5, 'skin'); add(new THREE.ConeGeometry(.026, .075, 5).rotateX(-.35).translate(0, 1.775, .172), 5, 'skin');
    for (const x of [-1, 1]) {
      add(ball(.033, x * .155, 1.775, -.005, .5, 1.2, .9, 6, 5), 5, 'skin');
      add(ball(.027, x * .06, 1.806, .143, 1.1, .8, .6, 7, 5), 5, 'shirt'); add(ball(.0165, x * .06, 1.806, .156, 1, 1.15, .6, 6, 5), 5, 'ink'); add(box(.066, .014, .02, 0, 0, 0).rotateZ(x * -.12).translate(x * .06, 1.852, .152), 5, 'hair');
    }
    add(box(.062, .012, .016, 0, 1.69, .145), 5, 'lip');
    const cap = (o) => add(new THREE.SphereGeometry(.185, 14, 7, 0, Math.PI * 2, 0, 1.42).scale(.95, 1.1, 1.03).rotateX(-.42).translate(0, 1.812, -.018), 5, 'hair', o);
    for (const k of ['short', 'long', 'bun']) { cap(OPT[k]); add(ball(.176, 0, 1.79, -.055, .93, .92, .8, 10, 7), 5, 'hair', OPT[k]); }
    add(ball(.18, 0, 1.69, -.075, 1.02, 1.25, .72, 10, 8), 5, 'hair', OPT.long); add(ball(.085, 0, 1.95, -.14), 5, 'hair', OPT.bun);
    add(new THREE.IcosahedronGeometry(.212, 2).scale(1, .95, 1).translate(0, 1.888, -.055), 5, 'hair', OPT.curls);
    add(new THREE.SphereGeometry(.18, 12, 5, Math.PI * .95, Math.PI * 1.1, 1.05, .9).scale(.97, 1.08, 1).translate(0, 1.8, 0), 5, 'hair', OPT.fringe);
    add(ball(.118, 0, 1.672, .04, 1, .82, 1.02, 10, 6), 5, 'hair', OPT.beard);
    for (const x of [-1, 1]) add(new THREE.TorusGeometry(.042, .007, 5, 12).translate(x * .06, 1.803, .172), 5, 'ink', OPT.glasses); add(box(.035, .01, .01, 0, 1.806, .178), 5, 'ink', OPT.glasses);
    add(new THREE.TorusGeometry(.115, .045, 7, 14).rotateX(Math.PI / 2).translate(0, 1.575, .005), 2, 'accent', OPT.scarf); add(box(.085, .34, .03, .07, 1.38, .19), 2, 'accent', OPT.scarf);
    add(turned([[.325, .62], [.262, .98], [.226, 1.13], [.245, 1.36]], 6, .78, -.75, 1.5), 2, 'shirt', OPT.apron);
    add(turned([[.36, .2], [.33, .42], [.29, .66]], 14, .85), 2, 'trim', OPT.skirt);
    add(cyl(.205, .178, .085, 0, 1.955, -.01, 14), 5, 'trim', OPT.cap); add(box(.22, .016, .1, 0, 1.918, .185).rotateX(.0), 5, 'ink', OPT.cap); add(ball(.024, 0, 1.955, .185, 1, 1, .5, 6, 5), 5, 'brass', OPT.cap);
    add(cyl(.145, .178, .15, 0, 1.995, -.01, 12), 5, 'trim', OPT.brim); add(cyl(.295, .295, .018, 0, 1.925, -.01, 16), 5, 'trim', OPT.brim); add(cyl(.181, .183, .03, 0, 1.945, -.01, 12), 5, 'ink', OPT.brim);
    add(box(.1, .2, .24, -.33, .86, 0), 2, 'brass', OPT.bag); add(box(.035, .78, .02, 0, 0, 0).rotateZ(-.62).translate(-.04, 1.22, .187), 2, 'brass', OPT.bag);
    const g = mergeGeometries(list), n = CAST.length + 1, m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    this.attr = {}; this.own = {}; this.time = { value: 0 }; this.seen = 0;
    for (const [k, size] of [['iCoat', 3], ['iSkin', 3], ['iHair', 3], ['iMove', 3], ['iStyle', 1]]) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a); this.attr[k] = a; this.own[k] = new Float32Array(n * size);   // own: by person; attr: by place in the draw list
    }
    const pose = (s) => {                                     // the shadow moves with the body
      s.uniforms.uTime = this.time;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aPart, aTone, aOpt, iStyle; attribute vec3 iCoat, iSkin, iHair, iMove; varying vec3 vC; uniform float uTime;
          mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>${SWING}
          vC = aTone < .5 ? iCoat : aTone < 1.5 ? iCoat * .58 : aTone < 2.5 ? iSkin : aTone < 3.5 ? iHair : aTone < 4.5 ? vec3(.035, .035, .05) : aTone < 5.5 ? vec3(.05, .03, .02)
             : aTone < 6.5 ? vec3(.8, .76, .67) : aTone < 7.5 ? vec3(.012) : aTone < 8.5 ? vec3(.45, .27, .09) : aTone < 9.5 ? mix(iCoat.bgr, vec3(.7, .45, .2), .45) : iSkin * vec3(.6, .4, .4);`);
    };
    m.onBeforeCompile = (s) => {
      pose(s);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vC;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vC;');
    };
    depth.onBeforeCompile = pose;
    this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.customDepthMaterial = depth; this.mesh.castShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
    [...CAST.map((p) => p.id), 'you'].forEach((id, i) => this.own.iStyle.set([styleOf(id)], i));
    this.phase = new Float32Array(n); this.last = Array.from({ length: n }, () => ({ x: 0, z: 0, a: 0, s: 0, off: true }));
    CAST.forEach((p, i) => { this.paint('iCoat', i, p.look[0]); this.paint('iSkin', i, p.look[1]); this.paint('iHair', i, p.look[2]); });
    this.paint('iSkin', n - 1, '#c99a78'); this.paint('iHair', n - 1, '#3a2820');
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(1.06, 1.06, 1.06);
  }

  paint(k, i, hex) {
    const c = new THREE.Color(hex);
    this.own[k].set([c.r, c.g, c.b], i * 3);
  }

  place(i, o, dt, { hide = false, down = false, wave = 0 } = {}) {
    const l = this.last[i];
    if (hide) { l.x = o.x; l.z = o.z; l.off = true; return; }
    if (l.off || Math.hypot(o.x - l.x, o.z - l.z) > 6) { l.x = o.x; l.z = o.z; l.a = o.a; l.off = false; }
    const k = Math.min(1, dt * 14), nx = l.x + (o.x - l.x) * k, nz = l.z + (o.z - l.z) * k, v = Math.hypot(nx - l.x, nz - l.z) / Math.max(dt, .001);
    l.s += (Math.min(v / 3.4, 1.25) - l.s) * Math.min(1, dt * 9); l.x = nx; l.z = nz;
    l.a += Math.atan2(Math.sin(o.a - l.a), Math.cos(o.a - l.a)) * Math.min(1, dt * 9);
    this.phase[i] = (this.phase[i] + v * dt * 2.5) % (Math.PI * 2);
    if (Math.hypot(l.x - this.eye.x, l.z - this.eye.z) > 80) return;
    const slot = this.seen++;
    for (const c of ['iCoat', 'iSkin', 'iHair']) this.attr[c].array.set(this.own[c].subarray(i * 3, i * 3 + 3), slot * 3);
    this.attr.iStyle.array[slot] = this.own.iStyle[i];
    this.attr.iMove.setXYZ(slot, this.phase[i], l.s < .05 ? 0 : l.s, wave);
    this.E.set(down ? -1.45 : 0, l.a, 0, 'YXZ');
    this.mesh.setMatrixAt(slot, this.M.compose(this.P.set(l.x, down ? .3 : .14, l.z), this.Q.setFromEuler(this.E), this.S));
  }

  update(game, dt, now) {
    const s = game.state, me = CAST.length; this.time.value = now % 1000; this.eye = s.player; this.seen = 0;
    CAST.forEach((c, i) => {
      const n = s.npcs[c.id], wave = n.chat > 0 ? .5 + .5 * Math.sin(now * 6 + i) : n.alarm > 0 ? 1 : 0;
      this.place(i, n, dt, { hide: n.inside || !!n.riding, down: n.down > 0, wave });
    });
    if (this.coat !== s.player.coat) this.paint('iCoat', me, COAT[(this.coat = s.player.coat)]);
    this.place(me, s.player, dt, { hide: !!s.player.car || s.player.hidden, wave: s.player.cargo ? .8 : 0 });
    for (const a of Object.values(this.attr)) a.needsUpdate = true;
    this.mesh.count = this.seen; this.mesh.instanceMatrix.needsUpdate = true;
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
    this.M = new THREE.Matrix4(); this.C = new THREE.Color(); this.seen = [];
    this.at = [...game.state.cars, ...game.state.traffic].map(({ x, z, a }) => ({ x, z, a }));   // the camera asks before the first picture, when a saved game starts at the wheel
  }
  update(game, dt) {
    const s = game.state, k = Math.min(1, dt * 18);
    [...s.cars, ...s.traffic].forEach((c, i) => {
      const l = this.at[i];
      if (Math.hypot(c.x - l.x, c.z - l.z) > 8) Object.assign(l, { x: c.x, z: c.z, a: c.a });
      l.x += (c.x - l.x) * k; l.z += (c.z - l.z) * k; l.a += Math.atan2(Math.sin(c.a - l.a), Math.cos(c.a - l.a)) * k;
      this.M.makeRotationY(l.a).setPosition(l.x, 0.02, l.z); this.mesh.setMatrixAt(i, this.M); this.lights.setMatrixAt(i, this.M);
      if (this.seen[i] !== c.paint) { this.mesh.setColorAt(i, this.C.set(PAINT[(this.seen[i] = c.paint)])); this.mesh.instanceColor.needsUpdate = true; }
    });
    this.mesh.instanceMatrix.needsUpdate = this.lights.instanceMatrix.needsUpdate = true;
  }
  where(game, id) { return this.at[game.state.cars.findIndex((c) => c.id === id)]; }
}
