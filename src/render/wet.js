// Water in the air: spray off the tyres, the splash of a step, drops breaking on the ground round the camera, and lightning.
// One pool of points for all the water (a draw call), and one for a stroke of lightning, only there while it lasts.
import * as THREE from 'three';
import { groundAt, inWall, roomAt } from '../core/city.js';
import { WATER, depthAt } from '../core/bay.js';
import { heave } from './bathing.js';
import { inside as inPark } from '../core/decks.js';
import { flicker, lightning } from '../core/weather.js';
import { dice } from '../core/roads.js';
import { shared } from './materials.js';

const N = 1400,
  SKY = 380,
  WHITE = new THREE.Color('#ffffff');
export class Wet {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3);
    this.look = new Float32Array(N * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aLook', new THREE.BufferAttribute(this.look, 2));
    this.u = { uC: { value: new THREE.Color('#ccd4d8') }, uH: { value: 600 } };
    this.p = Array.from({ length: N }, () => ({ age: 9, life: 1 }));
    this.next = 0;
    this.due = new Map();
    this.paces = new Map();
    this.live = 0;
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        vertexShader:
          'attribute vec2 aLook; uniform float uH; varying float vA; varying float vS; void main() { vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; float px = aLook.x * uH * projectionMatrix[1][1] * .5 / max(.2, -q.z); gl_PointSize = clamp(px, 2., 110.); vA = aLook.y * smoothstep(.5, 2., -q.z) * min(1., px / 2. + .2); vS = step(.2, aLook.x); }',
        fragmentShader:
          'uniform vec3 uC; varying float vA; varying float vS; void main() { vec2 c = gl_PointCoord - .5; float d = length(vS > .5 ? c : c * vec2(3.4, 1.)) * 2.; float a = mix(smoothstep(1., .55, d), (1. - d) * (1. - d) * step(d, 1.), vS); gl_FragColor = vec4(uC, a * vA); }',
      }),
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
    this.bolt = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: '#eef2ff',
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    scene.add(this.bolt);
    this.scene = scene;
  }
  put(x, y, z, vx, vy, vz, life, size, alpha, fall = 9.8) {
    const q = this.p[this.next];
    this.next = (this.next + 1) % N;
    Object.assign(q, { age: 0, x, y, z, vx, vy, vz, life, size, alpha, fall });
  }
  /** Water thrown up behind a wheel at P: `v` metres a second along heading `a`, `wet` 0 to 1. A fine mist, and the drops you can see. */
  spray(key, P, a, v, wet, dt, small = 1) {
    const s = Math.min(1, (Math.abs(v) - 3) / 16);
    if (s <= 0 || wet < .2) return;
    const due = (this.due.get(key) ?? 0) + dt * 95 * s * wet * small;
    this.due.set(key, due % 1);
    if (this.due.size > 300) this.due.clear();
    const f = Math.sign(v),
      fx = Math.sin(a) * f,
      fz = Math.cos(a) * f;
    for (let n = Math.floor(due); n > 0; n--) {
      const r = Math.random(),
        b = Math.random() - .5,
        drop = r < .45,
        back = Math.abs(v) * (drop ? .35 + Math.random() * .3 : .55);
      this.put(
        P.x - fx * .3 + fz * b * .2,
        P.y + .08,
        P.z - fz * .3 - fx * b * .2,
        fx * back + fz * b * 1.6,
        drop ? 1.4 + Math.random() * 2.6 * s : .5 + Math.random() * s,
        fz * back - fx * b * 1.6,
        drop ? .5 : .75,
        drop ? .05 : (.5 + .55 * s) * (.6 + .4 * small),
        drop ? .6 : .3 * wet * (.4 + .6 * s),
        drop ? 9.8 : .4,
      );
    }
  }
  /** A wheel through standing water: a sheet of it thrown out to one side (nx, nz), further and higher the faster and the deeper. */
  sheet(key, x, y, z, nx, nz, fx, fz, v, depth, far, dt) {
    const s = Math.min(1, (v - 5) / 12),
      due = (this.due.get(key) ?? 0) + dt * (520 + 480 * s) * depth;
    this.due.set(key, due % 1);
    for (let n = Math.floor(due); n > 0; n--) {
      const r = Math.random(),
        mist = r < .3,
        up = 2 + Math.random() * (1.8 + 2.4 * s),
        out = (far * (.45 + .7 * Math.random()) * 9.8) / (2 * up + 1),
        on = v * (.25 + .3 * Math.random()),
        q = (Math.random() - .5) * .5;
      this.put(
        x + fx * q + nx * .12,
        y + .05,
        z + fz * q + nz * .12,
        nx * out + fx * on,
        up,
        nz * out + fz * on,
        mist ? .6 : .7,
        mist ? .55 + .5 * s : .06 + .07 * Math.random(),
        mist ? .15 : .7,
        mist ? 5 : 9.8,
      );
    }
  }
  /** Somebody who has just been soaked: it runs off them for a few seconds. */
  drip(p, t, dt) {
    const u = t / 5,
      due = dt * 46 * (1 - u) + Math.random();
    for (let n = Math.floor(due); n > 0; n--) {
      const a = Math.random() * 6.28,
        r = .16 + Math.random() * .1;
      this.put(
        p.x + Math.cos(a) * r,
        (p.y ?? groundAt(p.x, p.z)) + .5 + Math.random() * .9,
        p.z + Math.sin(a) * r,
        0,
        -.4,
        0,
        .42,
        .034,
        .8,
      );
    }
  }
  /** Water thrown up all round, by somebody dropping into it. */
  crown(x, y, z, hard) {
    for (let n = Math.round(40 + 130 * hard); n > 0; n--) {
      const a = Math.random() * 6.28,
        r = .5 + Math.random() * 1.9 * hard,
        mist = Math.random() < .3;
      this.put(
        x + Math.cos(a) * .25,
        y + .03,
        z + Math.sin(a) * .25,
        Math.cos(a) * r,
        (1.2 + Math.random() * 3.2) * (.5 + .6 * hard),
        Math.sin(a) * r,
        .85,
        mist ? .4 : .05 + .05 * Math.random(),
        mist ? .16 : .8,
        mist ? 5 : 9.8,
      );
    }
  }
  /** You in the sea: rings and foam round you (the sea draws them), drops off your legs as you wade, and off your hands and feet as you swim. */
  bathe(p, people, dt) {
    const B = shared.uBody.value,
      l = people.you,
      deep = !l || p.car || p.hidden || p.h > .3 ? 0 : depthAt(p.x, p.z),
      v = l?.s ?? 0,
      on = deep > .06 ? Math.min(1, .25 + v * .5) : 0;
    B.w += (on - B.w) * Math.min(1, dt * 4);
    if (deep > 0 || B.w < .02) {
      const f = .35 * (l?.prone ?? 0);
      B.set((l?.x ?? 0) + Math.sin(l?.a ?? 0) * f, (l?.z ?? 0) + Math.cos(l?.a ?? 0) * f, 0, B.w);
    }
    if (!deep) {
      people.dips.length = 0;
      return;
    }
    const y = WATER + heave(l.x, l.z),
      fx = Math.sin(l.a),
      fz = Math.cos(l.a);
    for (const d of people.dips)
      for (let n = 9; n > 0; n--)
        this.put(
          d.x + (Math.random() - .5) * .2,
          d.y + .02,
          d.z + (Math.random() - .5) * .2,
          fx * .7 + (Math.random() - .5) * 1.1,
          .8 + Math.random() * 1.3,
          fz * .7 + (Math.random() - .5) * 1.1,
          .42,
          .045,
          .8,
        );
    people.dips.length = 0;
    if (p.swim) {
      if (p.stroke && v > 1.2) {
        this.kick = (this.kick ?? 0) + dt * 70;
        for (; this.kick >= 1; this.kick--)
          this.put(
            l.x - fx * .62 + (Math.random() - .5) * .4,
            y + .03,
            l.z - fz * .62 + (Math.random() - .5) * .4,
            (Math.random() - .5) * .9 - fx * .4,
            1 + Math.random() * 1.5,
            (Math.random() - .5) * .9 - fz * .4,
            .45,
            .05,
            .8,
          );
      }
      return;
    }
    this.kick = (this.kick ?? 0) + dt * v * 26 * Math.min(1, deep * 4);
    for (; this.kick >= 1; this.kick--) {
      const s = Math.random() < .5 ? 1 : -1;
      this.put(
        l.x + fz * s * .14 + fx * .15,
        y + .02,
        l.z - fx * s * .14 + fz * .15,
        fx * v * .4 + (Math.random() - .5) * 1.2,
        .7 + Math.random() * .5 * v,
        fz * v * .4 + (Math.random() - .5) * 1.2,
        .42,
        .045,
        .8,
      );
    }
  }
  /** Other people at the water's edge: drops off their legs, and rings round whoever is nearest while you are on dry land. */
  paddlers(people, dt, C) {
    let best = null,
      d = 26;
    for (const [, l] of people) {
      if (l === people.you || !(l.z > 293) || l.off) continue;
      const deep = depthAt(l.x, l.z),
        far = Math.hypot(l.x - C.x, l.z - C.z);
      if (deep < .05 || far > 32) continue;
      if (far < d) {
        d = far;
        best = l;
      }
      if (!(l.s > .3)) continue;
      l.kick = (l.kick ?? 0) + dt * l.s * 22 * Math.min(1, deep * 5);
      const fx = Math.sin(l.a),
        fz = Math.cos(l.a),
        y = WATER + heave(l.x, l.z);
      for (; l.kick >= 1; l.kick--) {
        const s = Math.random() < .5 ? 1 : -1;
        this.put(
          l.x + fz * s * .13 + fx * .15,
          y + .02,
          l.z - fx * s * .13 + fz * .15,
          fx * .5 + (Math.random() - .5) * .9,
          .6 + Math.random() * .7,
          fz * .5 + (Math.random() - .5) * .9,
          .4,
          .04,
          .75,
        );
      }
    }
    if (best && !(depthAt(people.you?.x ?? 0, people.you?.z ?? 0) > .06)) {
      const B = shared.uBody.value;
      if (Math.hypot(B.x - best.x, B.y - best.z) > 1.5) B.w = 0;
      B.set(best.x, best.z, 0, Math.min(.45, B.w + dt));
    }
  }
  /** A foot put down in the wet. */
  foot(x, y, z, hard, wet) {
    for (let n = Math.round((5 + 8 * hard) * wet); n > 0; n--) {
      const a = Math.random() * 6.28,
        r = .3 + Math.random() * .8 * (.6 + hard);
      this.put(
        x + Math.cos(a) * .08,
        y + .02,
        z + Math.sin(a) * .08,
        Math.cos(a) * r,
        .7 + Math.random() * (.7 + hard * .9),
        Math.sin(a) * r,
        .36,
        .04,
        .8,
      );
    }
  }
  update(game, dt, camera, people) {
    const w = game.weather(),
      wet = w.wet ?? w.rain,
      s = game.state,
      C = camera.position,
      height = shared.uScreen.value.y;
    dt = Math.min(dt, .1);
    this.u.uH.value = height > 2 ? height : innerHeight;
    this.u.uC.value.copy(shared.uGlow.value).lerp(WHITE, .35).multiplyScalar(1.45);
    if (w.rain > .1 && !roomAt(C.x, C.z) && !inPark(C.x, C.z)) {
      /* drops breaking on the ground, thickest near the camera and ahead of it */
      const e = camera.matrixWorld.elements,
        yaw = Math.atan2(-e[8], -e[10]);
      this.owed = (this.owed ?? 0) + dt * 1100 * w.rain;
      for (; this.owed >= 1; this.owed--) {
        const r = 1.5 + 15 * Math.random() ** .8,
          a = yaw + (Math.random() - .5) * 1.7,
          x = C.x + Math.sin(a) * r,
          z = C.z + Math.cos(a) * r;
        if (inWall({ x, z }, 0) || roomAt(x, z) || inPark(x, z)) continue;
        const y = groundAt(x, z) + .02;
        this.put(
          x,
          y,
          z,
          (Math.random() - .5) * .6,
          1 + Math.random() * .7,
          (Math.random() - .5) * .6,
          .17,
          .034,
          .55 * w.rain,
        );
      }
    }
    for (const q of [s.player, ...Object.values(s.npcs), ...(s.walkers ?? [])]) {
      const t = s.t - (q.soakedAt ?? -99);
      if (t < 5 && t >= 0 && !q.inside && !q.car && !q.room && !q.home && Math.hypot(q.x - C.x, q.z - C.z) < 30)
        this.drip(q, t, dt);
    }
    if (wet > .35)
      for (const [k, l] of people) {
        const near = Math.hypot(l.x - C.x, l.z - C.z);
        if (near > 16 || !(l.s > .4)) continue;
        const p = (this.paces.get(k) ?? 0) + l.s * dt;
        if (p > (l.s > 2.6 ? 1.4 : .78)) {
          this.paces.set(k, 0);
          if (!roomAt(l.x, l.z) && !inPark(l.x, l.z))
            this.foot(l.x, l.y ?? groundAt(l.x, l.z), l.z, Math.min(1, l.s / 6), Math.min(1, wet * 1.2));
        } else this.paces.set(k, p);
      }
    this.bathe(s.player, people, dt);
    this.paddlers(people, dt, C);
    let live = 0;
    for (let k = 0; k < N; k++) {
      const q = this.p[k],
        u = q.age / q.life;
      if (u >= 1) continue;
      q.age += dt;
      q.vy -= q.fall * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.fall < 1) {
        const d = 1 - Math.min(1, dt * 2.6);
        q.vx *= d;
        q.vz *= d;
      }
      if (q.age >= q.life) continue;
      this.pos[live * 3] = q.x;
      this.pos[live * 3 + 1] = q.y;
      this.pos[live * 3 + 2] = q.z;
      this.look[live * 2] = q.size * (q.fall < 1 ? .5 + u * 1.3 : 1);
      this.look[live * 2 + 1] = q.alpha * (1 - u) * Math.min(1, u * 8 + .3);
      live++;
    }
    this.points.visible = live > 0;
    this.points.geometry.setDrawRange(0, live);
    if (live) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.aLook.needsUpdate = true;
    }
    this.live = live;
    const L = lightning(s.seed, s.t),
      on = L && L.age < .5 && !roomAt(C.x, C.z);
    this.bolt.visible = !!on && L.near > .25;
    if (this.bolt.visible) {
      if (this.shown !== L.n) {
        this.shown = L.n;
        this.strike(L);
      }
      this.bolt.position.set(C.x, 0, C.z);
      this.bolt.material.opacity = Math.min(1, flicker(L.age) * 1.3);
    }
  }
  /** A jagged stroke from the cloud to the hills or the sea, with a branch or two. */
  strike(L) {
    const v = [],
      X = Math.sin(L.a) * SKY,
      Z = Math.cos(L.a) * SKY,
      rx = Math.cos(L.a),
      rz = -Math.sin(L.a),
      line = (u, y, end, wide, seed, depth) => {
        let k = 0;
        while (y > end && k < 40) {
          const nu = u + (dice(L.n, k, seed) - .5) * 26,
            ny = y - 8 - dice(L.n, k, seed + 1) * 14,
            h = wide * (1 - k * .015);
          v.push(
            X + rx * (u - h),
            y,
            Z + rz * (u - h),
            X + rx * (u + h),
            y,
            Z + rz * (u + h),
            X + rx * (nu + h),
            ny,
            Z + rz * (nu + h),
            X + rx * (u - h),
            y,
            Z + rz * (u - h),
            X + rx * (nu + h),
            ny,
            Z + rz * (nu + h),
            X + rx * (nu - h),
            ny,
            Z + rz * (nu - h),
          );
          if (!depth && dice(L.n, k, seed + 2) < .2) line(nu, ny, ny - 50 - 40 * dice(L.n, k, 9), wide * .45, seed + 11 + k, 1);
          u = nu;
          y = ny;
          k++;
        }
      };
    line(0, 230, 6, .55 + .7 * L.near, 21, 0);
    this.bolt.geometry.dispose();
    this.bolt.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  }
}
