// Cars and vans. Each kind is drawn in a few calls however many there are; wheels turn and steer, bodies lean and dip,
// and lamps come on at dusk. The models are credited in docs/ASSETS.md.
import { stance } from '../core/roll.js';
import * as THREE from 'three';
import { groundAt } from './figures.js';
import { grounded, radial, shared } from './materials.js';
import { kindOf as kindIn } from '../core/fleet.js';
import { Bikes, bikeKind } from './bikes.js';

export const PAINT = {
  white: '#d9d5c9',
  teal: '#24605e',
  orange: '#a04f22',
  black: '#17181b',
  cream: '#cbb67f',
  plum: '#552547',
};
/** Headlamps and tail lamps ([x, y, z]), where the driver's hips go, the middle of the steering wheel and its size, the height of the floor, and how bright the paint is in the picture. */
export const KIND = {
  saloon: {
    head: [.68, .87, 2.25],
    tail: [.7, .72, -2.2],
    seat: [.37, .63, -.1],
    wheel: [.37, 1.0, .36, .19],
    floor: .36,
    shade: .06,
  },
  limousine: {
    head: [.67, .76, 2.5],
    tail: [.79, .78, -2.62],
    seat: [.36, .56, .36],
    wheel: [.36, .88, .8, .19],
    floor: .28,
    shade: .021,
  },
  van: {
    head: [.54, 1.04, 2.06],
    tail: [.8, .73, -2.13],
    seat: [.45, .98, .92],
    wheel: [.45, 1.28, 1.32, .2],
    floor: .62,
    shade: .55,
  },
};
// Which kind each car is comes from the rules (core/fleet.js), which also give each kind its handling. The drawing facts of the
// newer kinds (lamps, seat, steering wheel) are worked out by tools/fleet.mjs and arrive with the models.
/** Called once the models are in. */
export function fleet(cars) {
  for (const [k, a] of Object.entries(cars)) if (a.kind && !KIND[k]) KIND[k] = a.kind;
}
/** The kind to draw: the rules' kind, or the old saloon if that model did not load. */
export const kindOf = (c) => {
  const k = kindIn(c);
  return KIND[k] ? k : 'saloon';
};

/** Paint, chrome, rubber and leather in one material: the picture's alpha says where the paint is. */
function bodywork(a, rich, shade, size = [1.8, 1.5, 4.6]) {
  const m = rich
    ? new THREE.MeshStandardMaterial({ map: a.map, roughness: 1, metalness: 1, envMapIntensity: 1.15, side: THREE.DoubleSide })
    : new THREE.MeshLambertMaterial({ map: a.map, side: THREE.DoubleSide });
  return grounded(m, (s) => {
    s.uniforms.uWear = { value: a.detail };
    s.uniforms.uShade = { value: shade };
    s.uniforms.uSize = { value: new THREE.Vector2(size[0], size[2]) };
    // Knocks push the panels in where they landed ([front, back, left, right] per car), crumpled rather than flat.
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aDent; uniform vec2 uSize;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      { float hz = uSize.y * .5, hx = uSize.x * .5, n = .55 + .45 * sin(transformed.x * 9.1 + transformed.y * 7.3) * sin(transformed.z * 8.7 - transformed.y * 5.1);
        float f = aDent.x * smoothstep(hz - 1.3, hz, transformed.z), b = aDent.y * smoothstep(-hz + 1.1, -hz, transformed.z), l = aDent.z * smoothstep(hx - .75, hx, transformed.x), r = aDent.w * smoothstep(-hx + .75, -hx, transformed.x);
        transformed.z += (b * .24 - f * .3) * n; transformed.x += (r - l) * .17 * n; transformed.y -= (f + b) * .07 * n * step(.55, transformed.y);
        float low = 1. - step(.62, transformed.y);                                         /* a bumper torn off (dent .85 and up, fleet.js): what was below the lamps at that end folds away */
        if (aDent.x >= .85 && transformed.z > hz - .55) transformed.z = mix(transformed.z, hz - .55, low);
        if (aDent.y >= .85 && transformed.z < -hz + .5) transformed.z = mix(transformed.z, -hz + .5, low); }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uWear; uniform float uShade; float paint = 0.;')
      .replace(
        '#include <map_fragment>',
        `
        vec4 tx = texture2D(map, vMapUv); paint = tx.a; float worn = clamp(dot(tx.rgb, vec3(.2126, .7152, .0722)) / uShade, .25, 1.5); diffuseColor.rgb = tx.rgb;
        #ifdef USE_COLOR
          diffuseColor.rgb = mix(tx.rgb, vColor.rgb * mix(1., worn, .55), paint);
        #endif
        diffuseColor.a = 1.; diffuseColor.rgb *= mix(vec3(.72, .68, .62), vec3(1.), smoothstep(.15, .75, vWorld.y));   // road dirt on the sills`,
      )
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <roughnessmap_fragment>',
        'vec4 wear = texture2D(uWear, vMapUv); float roughnessFactor = mix(clamp(wear.b, .08, 1.), .24, paint);',
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(wear.a * .92, .12, paint);');
  });
}

/** Cracked glass: a pane on a side that took a hard knock goes white along a web of small cells, the harder the knock the more. */
function crazed(s) {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 aDent; varying vec3 vPane; varying float vCrack;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    { vec3 q = normalize(objectNormal); vec4 side = max(vec4(q.z, -q.z, q.x, -q.x), 0.); float hit = max(max(side.x * aDent.x, side.y * aDent.y), max(side.z * aDent.z, side.w * aDent.w));
      vCrack = smoothstep(.3, .75, hit); vPane = abs(q.z) > abs(q.x) ? vec3(position.xy, 0.) : vec3(position.zy, 0.); }`,
    );
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
    varying vec3 vPane; varying float vCrack;
    vec2 cellHash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
    float cellEdge(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 8., b = 8.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = cellHash(i + g); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    if (vCrack > .001) { float e = 1. - smoothstep(.0, .06 + .05 * vCrack, cellEdge(vPane.xy * (9. + 7. * vCrack))); float k = e * vCrack; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .9), k); diffuseColor.a = max(diffuseColor.a, k * .9 + vCrack * .12); }`,
    );
}

export class Cars {
  constructor(scene, game, assets, q) {
    this.q = q;
    this.sight = new THREE.Frustum();
    this.ball = new THREE.Sphere();
    this.eyeM = new THREE.Matrix4();
    this.group = new THREE.Group();
    scene.add(this.group);
    const all = [...game.state.cars, ...game.state.traffic],
      n = all.length + 8;
    this.sets = {};
    this.room = n; /* room for cars taken from their drivers while traffic refills */
    const glass = (this.glass = grounded(
      q.rich
        ? new THREE.MeshStandardMaterial({
            color: '#1b2124',
            roughness: .05,
            metalness: .2,
            transparent: true,
            opacity: .42,
            envMapIntensity: 1.8,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshLambertMaterial({ color: '#39454a', transparent: true, opacity: .55, side: THREE.DoubleSide }),
      crazed,
    ));
    fleet(assets.cars);
    for (const [k, f] of Object.entries(assets.bikes ?? {})) KIND[k] = bikeKind(f);
    this.bikes = new Bikes(this.group, assets, n);
    for (const [k, a] of Object.entries(assets.cars)) {
      const m = bodywork(a, q.rich, KIND[k].shade, a.size),
        part = {};
      a.scene.updateMatrixWorld(true);
      a.scene.traverse((o) => {
        if (!o.isMesh) return;
        const wheel = o.name.startsWith('wheel'),
          pane = o.name.startsWith('glass'),
          g = o.geometry,
          mesh = new THREE.InstancedMesh(g, pane ? glass : m, wheel ? n * 4 : o.name.includes('open') ? 4 : n);
        mesh.fix = o.matrixWorld.clone();
        mesh.isWheel = wheel;
        mesh.frustumCulled = false;
        mesh.castShadow = !pane;
        mesh.receiveShadow = q.rich;
        mesh.count = 0;
        if (!pane) mesh.setColorAt(0, WHITE);
        g.setAttribute(
          'aDent',
          (mesh.dent = new THREE.InstancedBufferAttribute(
            new Float32Array((mesh.count0 = (wheel ? n * 4 : o.name.includes('open') ? 4 : n) * 4)),
            4,
          )),
        );
        part[o.name] = mesh;
        this.group.add(mesh);
      });
      this.sets[k] = { part, wheels: a.wheels, hinge: a.hinge, material: m };
    }
    // Lamps: a soft glow at each, and a pool of light on the road ahead.
    const spots = new THREE.BufferGeometry();
    spots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 18), 3));
    spots.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 18), 3));
    this.glow = new THREE.Points(
      spots,
      capped(
        new THREE.PointsMaterial({
          map: radial(),
          size: 1.15,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexColors: true,
          fog: true,
        }),
        128,
      ),
    );
    this.glow.frustumCulled = false;
    this.group.add(this.glow);
    this.pool = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(5.4, 12).rotateX(-Math.PI / 2).translate(0, 0, 7.6),
      new THREE.MeshBasicMaterial({
        map: radial(),
        color: '#ffdfae',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
      n,
    );
    this.pool.frustumCulled = false;
    this.group.add(this.pool);
    // Bumpers torn off in crashes, where they fell (game.state.debris): chrome and paint, lying on the road.
    this.junk = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.7, .16, .26).translate(0, .08, 0),
      grounded(new THREE.MeshLambertMaterial({ color: '#ffffff' })),
      12,
    );
    this.junk.count = 0;
    this.junk.castShadow = true;
    this.junk.frustumCulled = false;
    this.group.add(this.junk);
    this.at = all.map(fresh);
    this.ids = []; /* the first picture sorts out the spare slots */ // the camera asks before the first picture, when a saved game starts at the wheel
    this.C = new THREE.Color();
    this.M = new THREE.Matrix4();
    this.W = new THREE.Matrix4();
    this.E = new THREE.Euler();
    this.R = new THREE.Quaternion();
    this.P = new THREE.Vector3();
    this.S = new THREE.Vector3(1, 1, 1);
    this.smoke = new Smoke(this.group);
    this.clock = 0;
  }
  dispose() {
    this.group.removeFromParent();
    this.junk.geometry.dispose();
    this.junk.material.dispose();
    this.junk.dispose();
    for (const s of Object.values(this.sets)) {
      s.material.dispose();
      for (const m of Object.values(s.part)) m.dispose();
    }
    this.glass.dispose();
    this.glow.geometry.dispose();
    this.glow.material.dispose();
    this.pool.geometry.dispose();
    this.pool.material.dispose();
    this.pool.dispose();
  }

  update(game, dt, camera) {
    this.sight.setFromProjectionMatrix(this.eyeM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const s = game.state,
      night = shared.uNight.value,
      pos = this.glow.geometry.attributes.position,
      col = this.glow.geometry.attributes.color,
      put = (m, M) => {
        if (m.dent) m.dent.setXYZW(m.count, ...(m.isWheel ? NONE : this.dents));
        m.setMatrixAt(m.count++, this.W.multiplyMatrices(M, m.fix));
      };
    for (const t of Object.values(this.sets)) for (const m of Object.values(t.part)) m.count = 0;
    this.bikes.begin();
    if (!s.player.car) shared.uBeam.value.w = 0;
    const list = [...s.cars, ...s.traffic].slice(0, this.room);
    this.sync(list);
    list.forEach((c, i) => {
      const l = this.at[i],
        kind = kindOf(c),
        set = this.sets[kind],
        K = KIND[kind];
      this.dents = c.dents ?? NONE;
      if (Math.hypot(c.x - l.x, c.z - l.z) > 8) Object.assign(l, { x: c.x, z: c.z, a: c.a });
      // Drawn where the rules have it, between their last two steps (game.pose): smoothing towards it each picture instead made the car
      // move unevenly when the picture rate and the rules' 30 steps a second beat against each other, and the speed, pull and turn
      // read off those uneven moves shook the body on its springs and the wheels on their axles.
      const at = game.pose ? game.pose(c) : { x: c.x, z: c.z, a: c.a, v: c.v ?? 0, dv: 0, w: 0 };
      l.x = at.x;
      l.z = at.z;
      l.a = at.a;
      l.y += (groundAt(l.x, l.z) - l.y) * Math.min(1, dt * 10);
      if (l.z < 2) {
        const fx = Math.sin(l.a),
          fz = Math.cos(l.a),
          L = 1.4,
          W = .8;
        l.pitch = Math.atan2(groundAt(l.x - fx * L, l.z - fz * L) - groundAt(l.x + fx * L, l.z + fz * L), 2 * L);
        l.bank = Math.atan2(groundAt(l.x + fz * W, l.z - fx * W) - groundAt(l.x - fz * W, l.z + fx * W), 2 * W);
      } else l.pitch = l.bank = 0; /* on the hills it lies along the ground */
      const v = at.v,
        turn = at.w,
        pull = at.dv;
      l.v = v;
      if (K.bike) {
        // two wheels: bikes.js draws it; no lamps or pool of light
        const mine = c.id === s.player.car || c.loose,
          ridden = mine || c.id[0] === 't',
          r = K.bike.hubs[1][3];
        const lean = c.fallen
          ? c.fallen * (c.fellLeft === false ? -1 : 1)
          : ridden || Math.abs(v) > .3
            ? (mine && c.lean !== undefined ? c.lean : Math.max(-.7, Math.min(.7, Math.atan((v * turn) / 9.81)))) *
                (c.down && mine ? .3 : 1) +
              (mine && c.down ? .06 : 0)
            : .13; /* parked: on its stand */
        l.steer +=
          ((mine && c.steer !== undefined
            ? c.steer
            : Math.abs(v) > .4
              ? Math.max(-.5, Math.min(.5, Math.atan((turn * K.bike.wheelbase) / v)))
              : l.steer) -
            l.steer) *
          Math.min(1, dt * 10);
        l.spin = (l.spin + (v * dt) / r) % (Math.PI * 2);
        this.bikes.draw(kind, l, lean, l.steer, l.spin);
        l.lean = lean;
        l.pedal = c.pedal ?? l.spin * .4;
        for (let j = 0; j < 6; j++) {
          pos.setXYZ(i * 6 + j, 0, -50, 0);
          col.setXYZ(i * 6 + j, 0, 0, 0);
        }
        this.pool.setMatrixAt(i, this.W.makeScale(0, 0, 0));
        if (c.id === s.player.car) shared.uBeam.value.w = 0;
        return;
      }
      const ease = (n, to, r) => {
          l[n] += (to - l[n]) * Math.min(1, dt * r);
        },
        hold = (x, m) => Math.max(-m, Math.min(m, x));
      ease(
        'steer',
        c.steer !== undefined && (c.id === s.player.car || c.loose)
          ? c.steer
          : hold(Math.abs(v) > .4 ? Math.atan((turn * 2.7) / v) : l.steer * .9, .6),
        10,
      ); /* a car under the game's own tyre model says where its wheels point */
      const spring = (n, to) => {
        const q = `${n}V`,
          h = Math.min(dt, .05),
          vel = l[q] ?? 0;
        l[q] = vel + ((to - l[n]) * 70 - vel * 10) * h;
        l[n] += l[q] * h;
        if (!Number.isFinite(l[n])) {
          l[n] = 0;
          l[q] = 0;
        }
      }; /* the body on its springs: it sinks, rolls and settles with a little bounce */
      spring('dip', hold(-pull * .006, .05));
      spring('lean', hold(turn * v * .005, .045));
      const r = set.wheels[0][3];
      l.spin = (l.spin + (v * dt) / r) % (Math.PI * 2);
      l.lit = night > .35 && (c.v !== 0 || s.player.car === c.id || c.id[0] === 't');
      l.F.compose(
        this.P.set(l.x, l.y, l.z),
        this.R.setFromEuler(this.E.set(l.pitch, l.a, l.bank, 'YXZ')),
        this.S,
      ); /* the frame the wheels hang from: it turns and lies along the ground, but never leans in a turn */
      l.roll = at.roll ?? 0;
      if (l.roll || at.h) {
        l.F.premultiply(this.W.makeTranslation(0, at.h ?? 0, 0));
        if (l.roll) {
          const q = stance(c, l.roll);
          l.F.multiply(this.W.makeTranslation(0, q.up, 0))
            .multiply(this.W.makeRotationZ(-l.roll))
            .multiply(this.W.makeTranslation(0, -q.mid, 0));
        }
      } /* tipped, rolled over or in the air: core/roll.js */
      l.M.copy(l.F)
        .multiply(this.W.makeTranslation(0, .35, 0))
        .multiply(this.W.makeRotationFromEuler(this.E.set(l.dip, 0, l.lean, 'YXZ')))
        .multiply(this.W.makeTranslation(0, -.35, 0)); /* the body pitches and rolls about a point near the axles */
      const far = Math.hypot(l.x - camera.position.x, l.z - camera.position.z),
        sprung = c.doors;
      if (sprung && far < 45)
        sprung.forEach((on, j) => {
          if (on && (set.part.body_open?.count ?? 9) < 4)
            l.doors[j] = Math.max(
              l.doors[j],
              .2 +
                .16 * Math.min(1, Math.abs(v) / 9) * (1 + Math.sin(this.clock * 8.3 + j * 2)) +
                Math.min(.3, Math.max(0, turn * v * .03 * (j ? 1 : -1))),
            );
        }); /* a sprung door hangs ajar and flaps as you go */
      const lamp = (j, x, y, z, hex, on) => {
          this.P.set(x, y, z).applyMatrix4(l.M);
          pos.setXYZ(i * 6 + j, this.P.x, this.P.y, this.P.z);
          this.C.set(hex).multiplyScalar(on);
          col.setXYZ(i * 6 + j, this.C.r, this.C.g, this.C.b);
        },
        on = l.lit ? night : 0;
      const d = this.dents,
        broke = [d[0] > .45 && (d[2] >= d[3] || d[0] > .8), d[0] > .45 && (d[3] > d[2] || d[0] > .8)],
        dead = (c.damage ?? 0) >= 100;
      const braking = (pull < -2 && Math.abs(v) > .3) || (c.id === s.player.car && this.brake && Math.abs(v) > .2),
        stop = braking && !dead ? .55 + on * .35 : on * .4; // brake lamps show by day too
      l.sig =
        Math.abs(l.steer) > .16 && Math.abs(v) > .8 && c.id[0] === 't'
          ? Math.sign(l.steer)
          : (l.sigT = Math.max(0, (l.sigT ?? 0) - dt)) > 0
            ? l.sigOn
            : 0;
      if (l.sig) {
        l.sigOn = l.sig;
        l.sigT = .9;
      }
      const hazard = !!c.broke && c.park?.left != null,
        blink = (l.sig || hazard) && (this.clock * 1.6) % 1 < .55 ? 1 : 0; /* a breakdown: both sides flash */ // traffic signals as it turns: amber in front, the red lamp flashing behind, the American way
      [1, -1].forEach((side, j) => {
        const flash = blink && (l.sig === side || hazard);
        lamp(j, K.head[0] * side, K.head[1], K.head[2] + .12, '#ffe0ae', broke[j] || dead ? 0 : on * .9);
        lamp(j + 2, K.tail[0] * side, K.tail[1], K.tail[2] - .08, '#ff2a16', flash ? .9 : stop);
        lamp(j + 4, (K.head[0] + .12) * side, K.head[1] - .08, K.head[2] + .05, '#ffa21a', flash ? .85 : 0);
      });
      if (((c.damage ?? 0) > 55 || hazard) && far < 70) {
        this.P.set(0, K.head[1] + .35, K.head[2] - .7).applyMatrix4(l.M);
        this.smoke.from(this.P, hazard ? .35 : (c.damage - 55) / 45, dt);
      }
      this.pool.setMatrixAt(
        i,
        this.W.compose(
          this.P.set(l.x, l.y + .03, l.z),
          this.R.setFromEuler(this.E.set(0, l.a, 0)),
          l.lit && c.id !== s.player.car && Math.abs(l.roll) < .5 ? this.S : ZERO,
        ),
      );
      if (c.id === s.player.car) {
        this.P.set(0, K.head[1], K.head[2]).applyMatrix4(l.M);
        shared.uBeam.value.set(this.P.x, this.P.y, this.P.z, on * 14);
        shared.uAim.value.set(Math.sin(l.a), Math.cos(l.a));
      }
      if (
        far > this.q.far * .8 ||
        (far > this.q.reach * 2 && !this.sight.intersectsSphere(this.ball.set(this.P.set(l.x, l.y + 1, l.z), 4)))
      ) {
        l.doors[0] = l.doors[1] = 0;
        return;
      } /* too far, or out of view and too far for its shadow to show */
      const ajar = l.doors[0] > .01 || l.doors[1] > .01,
        near = ajar || far < this.q.crowd * .5 + 8,
        name = near ? (ajar ? 'body_open' : 'body') : 'body_far',
        m = set.part[name];
      this.C.set(PAINT[c.paint]);
      m.setColorAt(m.count, this.C);
      put(m, l.M);
      if (near || far < 60) put(set.part[ajar ? 'glass_open' : 'glass'], l.M);
      if (ajar)
        ['left', 'right'].forEach((side, j) => {
          // each door swings on its front edge
          const way = j ? -1 : 1,
            [hx, hz] = set.hinge;
          this.M.makeRotationY(-way * l.doors[j] * 1.05)
            .setPosition(hx * way, 0, hz)
            .multiply(this.W.makeTranslation(-hx * way, 0, -hz))
            .premultiply(l.M);
          const d = set.part[`body_open_${side}`];
          d.setColorAt(d.count, this.C);
          put(d, this.M);
          put(set.part[`glass_open_${side}`], this.M);
        });
      l.doors[0] = l.doors[1] = 0;
      const w = set.part[near ? 'wheel' : 'wheel_far'];
      for (const [x, y, z] of set.wheels) {
        const bent =
          z > 0 && ((c.bent === 'l' && x > 0) || (c.bent === 'r' && x < 0))
            ? .13 + .05 * Math.sin(l.spin)
            : 0; /* a bent front wheel leans and wobbles */
        const flat =
          z < 0 && ((c.flat === 'l' && x > 0) || (c.flat === 'r' && x < 0)) ? .05 : 0; /* a flat tyre: the rim sits lower */
        this.M.compose(
          this.P.set(x, y - bent * .1 - flat, z),
          this.R.setFromEuler(this.E.set(x > 0 ? l.spin : -l.spin, (z > 0 ? l.steer : 0) + (x > 0 ? 0 : Math.PI), bent, 'YXZ')),
          this.S,
        ).premultiply(l.F);
        w.setColorAt(w.count, WHITE);
        put(w, this.M);
      }
    });
    this.bikes.end();
    for (const t of Object.values(this.sets))
      for (const m of Object.values(t.part)) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        if (m.dent) m.dent.needsUpdate = true;
      }
    const junk = s.debris ?? [];
    this.junk.count = junk.length;
    junk.forEach((d, j) => {
      this.junk.setMatrixAt(
        j,
        this.W.compose(this.P.set(d.x, groundAt(d.x, d.z) + .01, d.z), this.R.setFromEuler(this.E.set(0, d.a, .08)), this.S),
      );
      this.junk.setColorAt(j, this.C.set(j % 2 ? '#b9bcbe' : (PAINT[d.paint] ?? '#555')));
    });
    this.junk.instanceMatrix.needsUpdate = true;
    if (this.junk.instanceColor) this.junk.instanceColor.needsUpdate = true;
    pos.needsUpdate = col.needsUpdate = true;
    this.glow.visible = true;
    this.pool.visible = night > .3;
    this.smoke.update(dt);
    this.clock += dt;
    this.pool.material.opacity = night * .3;
    this.pool.instanceMatrix.needsUpdate = true;
  }
  /** Cars move between the parked and the moving (a driver pulled out, traffic refilled): each keeps its own smoothing by name. */
  sync(list) {
    if (list.length === this.ids.length && list.every((c, i) => c.id === this.ids[i])) return;
    const old = new Map(this.ids.map((id, i) => [id, this.at[i]]));
    this.at = list.map((c) => old.get(c.id) ?? fresh(c));
    this.ids = list.map((c) => c.id);
    const pos = this.glow.geometry.attributes.position,
      col = this.glow.geometry.attributes.color;
    for (let i = list.length * 6; i < pos.count; i++) {
      pos.setXYZ(i, 0, -50, 0);
      col.setXYZ(i, 0, 0, 0);
    }
    for (let i = list.length; i < this.room; i++) this.pool.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
  }
  /** Holds a door open for this picture: side 1 is the driver's, -1 the passenger's. */
  hold(i, side, amount) {
    const d = this.at[i].doors,
      k = side > 0 ? 0 : 1;
    d[k] = Math.max(d[k], amount);
  }
  tall(id) {
    return id === 'van';
  }
  where(game, id) {
    return this.at[game.state.cars.findIndex((c) => c.id === id)];
  }
}
const fresh = ({ x, z, a }) => ({
  x,
  z,
  a,
  y: 0,
  v: 0,
  spin: 0,
  steer: 0,
  dip: 0,
  lean: 0,
  doors: [0, 0],
  M: new THREE.Matrix4(),
  F: new THREE.Matrix4(),
});
const WHITE = new THREE.Color('#ffffff'),
  ZERO = new THREE.Vector3(0, 0, 0),
  NONE = [0, 0, 0, 0];
/** Sprites never larger than this many pixels, and fading as they come within a couple of metres of the camera: a puff drifting
 *  past the lens would otherwise fill the screen many times over, which some laptop graphics chips draw very slowly. */
function capped(material, px) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <fog_vertex>',
        `gl_PointSize = min(gl_PointSize, ${px.toFixed(1)}); vNear = smoothstep(.8, 2.6, -mvPosition.z);\n#include <fog_vertex>`,
      )
      .replace('#include <common>', '#include <common>\nvarying float vNear;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vNear;')
      .replace('#include <premultiplied_alpha_fragment>', 'gl_FragColor.a *= vNear;\n#include <premultiplied_alpha_fragment>');
  };
  material.customProgramCacheKey = () => `capped${px}`;
  return material;
}

/** Smoke from a damaged engine: grey wisps from the bonnet, thick and dark once the car is done for. */
class Smoke {
  constructor(group) {
    const N = (this.N = 160),
      g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 4), 4));
    this.p = Array.from({ length: N }, () => ({ age: 9, x: 0, y: -99, z: 0, k: 0 }));
    this.next = 0;
    this.due = new Map();
    this.points = new THREE.Points(
      g,
      capped(
        new THREE.PointsMaterial({
          map: radial(),
          size: 1.6,
          transparent: true,
          depthWrite: false,
          vertexColors: true,
          fog: true,
        }),
        96,
      ),
    );
    this.points.frustumCulled = false;
    group.add(this.points);
  }
  /** Road dust and grit thrown up where two cars or a car and a wall met: a pale burst, the harder the knock the bigger. */
  dust(at, k) {
    for (let n = Math.round(6 + 14 * k); n > 0; n--) {
      const q = this.p[this.next];
      this.next = (this.next + 1) % this.N;
      const r = Math.random() * 1.2 * (.5 + k),
        t = Math.random() * 6.3;
      Object.assign(q, {
        age: Math.random() * .4,
        x: at.x + Math.cos(t) * r,
        y: at.y + Math.random() * .4,
        z: at.z + Math.sin(t) * r,
        k: -.4,
      });
    }
  }
  /** Puffs from this spot, more and darker the worse the damage (0 to 1). */
  from(at, k, dt) {
    const key = `${at.x.toFixed(0)},${at.z.toFixed(0)}`,
      t = (this.due.get(key) ?? 0) + dt * (2 + k * 9);
    this.due.set(key, t % 1);
    for (let n = Math.floor(t); n > 0; n--) {
      const q = this.p[this.next];
      this.next = (this.next + 1) % this.N;
      Object.assign(q, { age: 0, x: at.x + (Math.random() - .5) * .3, y: at.y, z: at.z + (Math.random() - .5) * .3, k });
    }
  }
  update(dt) {
    const pos = this.points.geometry.attributes.position,
      col = this.points.geometry.attributes.color;
    if (this.due.size > 40) this.due.clear();
    this.p.forEach((q, i) => {
      q.age += dt;
      const life = 2.2 + q.k * 1.5,
        u = q.age / life;
      if (u >= 1) {
        pos.setXYZ(i, 0, -99, 0);
        col.setXYZW(i, 0, 0, 0, 0);
        return;
      }
      q.y += dt * (.7 + q.k * .5);
      q.x += dt * .25;
      pos.setXYZ(i, q.x, q.y, q.z);
      const g = .55 - q.k * .45;
      col.setXYZW(i, g, g, g, (1 - u) * (.35 + q.k * .4) * Math.min(1, u * 6));
    });
    pos.needsUpdate = col.needsUpdate = true;
  }
}
