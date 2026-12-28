// Cars and vans. Each kind is drawn in a few calls however many there are; wheels turn and steer, bodies lean and dip,
// and lamps come on at dusk. The models are credited in docs/ASSETS.md.
import { send } from './send.js';
import { stance } from '../core/roll.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundAt } from './figures.js';
import { inside as inPark, level as floor } from '../core/decks.js';
import { grounded, radial, shared } from './materials.js';
import { Beacons, roofLamps, underShade } from './beacons.js';
import { PEDAL } from '../core/ride.js';
import { reach, throws } from '../core/puddles.js';
import { handling, kindOf as kindIn } from '../core/fleet.js';
import { Bikes, bikeKind } from './bikes.js';
import { Marks } from './marks.js';
import { leaves } from './bus.js';
import { Mirrors } from './mirrors.js';
import { FRONT_DRIVE } from '../core/chassis.js';

/** Where the reversing lamp is in each model's tail lamps: how far in from the red one, and how far below it. */
const REVERSE = {
  sedan: [.13, .02],
  boxtruck: [.13, .02],
  bus: [0, .19],
  cruiser: [.13, .02],
  muscle: [.13, .02],
  hatch: [.13, .02],
  saloon: [.04, 0],
  limousine: [.07, 0],
  pickup: [.01, .05],
  scout: [0, .16],
  roadster: [0, .03],
  van: [0, -.09],
};
const TINTS = new Map(),
  tint = (hex) => TINTS.get(hex) ?? (TINTS.set(hex, new THREE.Color(hex)), TINTS.get(hex)); // read from text once, not for every lamp of every picture
/** Each kind's springs: how stiff (the square of how fast it bounces, per second), how damped, and how far the body moves for the
 *  same braking or turn. The big American cars of the fifties to the eighties float and wallow; the muscle car is firmer, the
 *  roadster and the modern hatch firm; the trucks sit between, tall and heavy. */
const SPRINGS = {
  saloon: [43, 4.6, 1.5],
  limousine: [40, 4.4, 1.6],
  sedan: [46, 5.5, 1.4],
  cruiser: [50, 6, 1.3],
  cab: [46, 5, 1.45],
  wagon: [45, 5.2, 1.45],
  muscle: [67, 8.2, 1],
  roadster: [89, 10.4, .8],
  hatch: [77, 11.4, .9],
  pickup: [57, 6, 1.3],
  scout: [57, 6, 1.35],
  van: [48, 5.3, 1.45],
  ambulance: [57, 6.8, 1.25],
  boxtruck: [67, 8.2, 1.1],
  bus: [48, 6.4, .8],
};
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
    seat: [.38, .67, .17],
    wheel: [.39, 1.09, .702, .18],
    floor: .36,
    shade: .06,
  },
  limousine: {
    head: [.67, .76, 2.5],
    tail: [.79, .78, -2.62],
    seat: [.36, .56, .36],
    wheel: [.36, .907, .901, .18],
    floor: .28,
    shade: .021,
  },
  van: {
    head: [.54, 1.04, 2.06],
    tail: [.8, .73, -2.13],
    seat: [.45, .98, .92],
    wheel: [.45, 1.52, 1.36, .19],
    floor: .62,
    shade: .55,
  },
};
// Which kind each car is comes from the rules (core/fleet.js), which also give each kind its handling. The drawing facts of the
// newer kinds (lamps, seat, steering wheel) are worked out by tools/fleet.mjs and arrive with the models.
/** Called once the models are in. */
export function fleet(cars) {
  for (const [k, a] of Object.entries(cars))
    if (a.kind && !KIND[k])
      KIND[k] =
        k === 'hatch'
          ? { ...a.kind, seat: [.36, .56, -.03], wheel: [.358, .946, .387, .17] }
          : k === 'roadster'
            ? { ...a.kind, seat: [a.kind.seat[0], a.kind.seat[1] - .08, a.kind.seat[2]] }
            : a.kind;
} /* the roadster's driver sits nearly on the floor, or their hair comes out of the roof */ /* the hatchback's wheel and seat have no names of their own in the model, so the tool guessed; these are measured */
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
  if (a.glow) {
    m.emissive = new THREE.Color('#ffffff');
    m.emissiveMap = a.glow;
    m.emissiveIntensity = 0;
  } /* lamps inside (the bus) */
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
            forceSinglePass: true,
          })
        : new THREE.MeshLambertMaterial({
            color: '#39454a',
            transparent: true,
            opacity: .55,
            side: THREE.DoubleSide,
            forceSinglePass: true,
          }),
      crazed,
    )); // one pass: see-through and two-sided, three.js drew the inside and then the outside of every window, re-choosing its shader each time (24 times a picture)
    fleet(assets.cars);
    for (const [k, f] of Object.entries(assets.bikes ?? {})) KIND[k] = bikeKind(f, k);
    this.bikes = new Bikes(this.group, assets, n);
    for (const [k, a] of Object.entries(assets.cars)) {
      (this.sizes ??= {})[k] = a.size ?? [1.8, 1.5, 4.6];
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
      if (part.body_far && part.body && !q.corners) {
        const g = part.body_far.geometry,
          h = new THREE.BufferGeometry();
        h.setIndex(g.index);
        for (const [n2, t] of Object.entries(g.attributes)) if (n2 !== 'aDent') h.setAttribute(n2, t);
        const o = (part.shade = new THREE.InstancedMesh(h, m, n));
        h.setAttribute('aDent', (o.dent = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)));
        o.fix = part.body_far.fix;
        o.setColorAt(0, WHITE);
        /* never seen, but without a colour it had a shader of its own built for it */ o.frustumCulled = false;
        o.castShadow = true;
        o.count = 0;
        part.body.castShadow = false;
        this.group.add(o);
        (this.shades ??= []).push(o);
      } /* a car close by throws the shadow of its simpler model: a tenth of the points, the same outline */
      this.sets[k] = { part, wheels: a.wheels, hinge: a.hinge, material: m };
      KIND[k].roof ??= roofOver(part.body, KIND[k].seat);
      this.sets[k].screen = screenOf(part.glass, KIND[k]);
      if (k === 'van') {
        const rim = new THREE.InstancedMesh(rimShape(KIND.van.wheel[3]), new THREE.MeshLambertMaterial({ color: '#1a1917' }), n);
        rim.fix = new THREE.Matrix4();
        rim.frustumCulled = false;
        rim.count = 0;
        part.rim = rim;
        this.group.add(rim);
      } /* the van's model has no steering wheel */
    }
    // Lamps: a soft glow at each, and a pool of light on the road ahead.
    const spots = new THREE.BufferGeometry();
    spots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 24), 3));
    spots.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 24), 3));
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
    this.beacons = new Beacons(this.group);
    if (!q.corners) this.group.add((this.under = underShade(n))); /* the best pictures darken every corner already */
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
    // Wipers: two arms lying along the foot of the windscreen, sweeping it together when it rains.
    this.wipers = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, .016, .026).translate(.5, .008, 0),
      grounded(new THREE.MeshLambertMaterial({ color: '#141516' })),
      n * 2,
    );
    this.wipers.count = 0;
    this.wipers.frustumCulled = false;
    this.group.add(this.wipers);
    this.X = new THREE.Vector3();
    this.Y = new THREE.Vector3();
    this.Z = new THREE.Vector3();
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
    this.marks = new Marks(this.group);
    this.mirrors = new Mirrors(this.group, this.sets, n, q);
    this.clock = 0;
  }
  dispose() {
    this.beacons.dispose();
    if (this.under) {
      this.under.geometry.dispose();
      this.under.material.map.dispose();
      this.under.material.dispose();
      this.under.dispose();
    }
    this.marks.dispose();
    this.mirrors.dispose();
    this.group.removeFromParent();
    this.junk.geometry.dispose();
    this.junk.material.dispose();
    this.junk.dispose();
    this.wipers.geometry.dispose();
    this.wipers.material.dispose();
    this.wipers.dispose();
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
        if (m.dent && !m.isWheel) m.dent.setXYZW(m.count, ...this.dents);
        m.setMatrixAt(m.count++, this.W.multiplyMatrices(M, m.fix));
      };
    if (this.sets.bus) this.sets.bus.material.emissiveIntensity = night * .8;
    this.wipers.count = 0;
    const wet = game.weather?.().rain ?? 0,
      soak = game.weather?.().wet ?? wet;
    if (this.splash && soak > .1)
      for (const c of [...s.cars, ...s.traffic]) {
        /* standing water thrown aside, on the same sums as who it soaks (core/puddles.js) */
        if (Math.abs(c.v ?? 0) < 6.5 || Math.hypot(c.x - camera.position.x, c.z - camera.position.z) > 50 || inPark(c.x, c.z))
          continue;
        const w = throws(c, soak);
        if (!w) continue;
        const { width, length } = handling(c),
          f = Math.sin(c.a),
          g = Math.cos(c.a),
          way = Math.sign(c.v),
          y = groundAt(c.x, c.z);
        for (const [j, side] of [
          [0, 1],
          [1, -1],
        ])
          if (w[j] > .3)
            this.splash.sheet(
              `${c.id}s${j}`,
              c.x + f * length * .3 + g * side * width * .5,
              y,
              c.z + g * length * .3 - f * side * width * .5,
              g * side,
              -f * side,
              f * way,
              g * way,
              Math.abs(c.v),
              w[j],
              reach(c.v, !!KIND[kindOf(c)]?.bike),
              dt,
            );
      }
    this.blinking = (this.clock * 1.6) % 1 < .55; // one relay for every car's indicators, and for the arrows and the tick in the car you drive
    for (const t of Object.values(this.sets)) for (const m of Object.values(t.part)) m.count = 0;
    this.bikes.begin();
    this.mirrors.begin();
    this.beacons.begin(dt, this.calm);
    if (this.under) this.under.count = 0;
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
      floor.y = c.lv ?? 0;
      const at = game.pose ? game.pose(c) : { x: c.x, z: c.z, a: c.a, v: c.v ?? 0, dv: 0, w: 0 };
      l.x = at.x;
      l.z = at.z;
      l.a = at.a;
      const tip = at.roll || at.h,
        town = l.z >= 2;
      if (!town || tip) l.y += (groundAt(l.x, l.z) - l.y) * Math.min(1, dt * 10);
      const off = Math.hypot(l.x - camera.position.x, l.z - camera.position.z);
      if (
        off > 75 &&
        off > this.q.reach * 1.5 &&
        c.id !== s.player.car &&
        !c.loose &&
        (!this.sight.intersectsSphere(this.ball.set(this.P.set(l.x, l.y + 1, l.z), kind === 'bus' ? 5.6 : 4)) ||
          this.hidden?.behind(l.x - 4, l.x + 4, l.z - 4, l.z + 4, l.y + 4))
      ) {
        // far off, and behind you or behind the houses: only where it is
        if (!l.idle) {
          l.idle = true;
          for (let j = 0; j < 8; j++) pos.setY(i * 8 + j, -50);
          this.pool.setMatrixAt(i, this.W.makeScale(0, 0, 0));
          if (l.slid) for (let j = 0; j < set.wheels.length; j++) this.marks.track(`${c.id}${j}`, null, 0);
          l.slid = false;
          l.doors[0] = l.doors[1] = 0;
        }
        l.v = at.v;
        return;
      }
      const woke = l.idle;
      if (woke) {
        l.idle = false;
        l.y = groundAt(l.x, l.z);
        l.dip = l.dipV = l.lean = l.leanV = l.heave = l.heaveV = 0;
        l.y0 = undefined;
      } /* in sight again: standing as it should, not sinking into its springs */
      if (l.z < 2) {
        const fx = Math.sin(l.a),
          fz = Math.cos(l.a),
          L = 1.4,
          W = .8;
        l.pitch = Math.atan2(groundAt(l.x - fx * L, l.z - fz * L) - groundAt(l.x + fx * L, l.z + fz * L), 2 * L);
        l.bank = Math.atan2(groundAt(l.x + fz * W, l.z - fx * W) - groundAt(l.x - fz * W, l.z + fx * W), 2 * W);
        l.sit.fill(0);
      } else
        this.settle(
          l,
          K.bike ? K.bike.hubs : set.wheels,
          tip,
          woke || inPark(l.x, l.z) ? 1 : Math.min(1, dt * (10 + Math.abs(at.v))),
        ); /* on the hills it lies along the ground; in town each wheel finds the road or the pavement */
      const v = at.v,
        turn = at.w,
        pull = at.dv;
      l.v = v;
      if (K.bike) {
        // two wheels: bikes.js draws it; the ones with engines have a lamp at each end
        if (
          this.splash &&
          soak > .2 &&
          Math.abs(v) > 3 &&
          l.z > 2 &&
          !c.fallen &&
          Math.hypot(l.x - camera.position.x, l.z - camera.position.z) < 50
        )
          for (const [j, h] of K.bike.hubs.entries()) {
            this.P.set(l.x + Math.sin(l.a) * h[2], l.y, l.z + Math.cos(l.a) * h[2]);
            this.splash.spray(`${c.id}${j}`, this.P, l.a, v, soak, dt, .35);
          }
        const mine = c.id === s.player.car || c.loose,
          ridden = mine || i >= s.cars.length,
          r = K.bike.hubs[1][3];
        const lean = c.fallen
          ? c.fallen * (c.fellLeft === false ? -1 : 1)
          : ridden || Math.abs(v) > .3
            ? (mine && c.lean !== undefined ? c.lean : Math.max(-.7, Math.min(.7, Math.atan((v * turn) / 9.81)))) *
                (c.down && mine ? .3 : 1) +
              (mine && c.down ? .06 : 0)
            : 0;
        l.prop =
          (l.prop ?? .13) +
          ((ridden || Math.abs(v) > .3 ? 0 : .13) - (l.prop ?? .13)) *
            Math.min(1, dt * 5); /* parked: on its stand, and it comes up off it as you get on */
        l.steer +=
          ((mine && c.steer !== undefined
            ? c.steer
            : Math.abs(v) > .4
              ? Math.max(-.5, Math.min(.5, Math.atan((turn * K.bike.wheelbase) / v)))
              : l.steer) -
            l.steer) *
          Math.min(1, dt * 10);
        l.spin = (l.spin + (v * dt) / r) % (Math.PI * 2);
        const off = Math.hypot(l.x - camera.position.x, l.z - camera.position.z);
        if (
          !(
            off > this.q.far * .8 ||
            (off > this.q.reach * 2 && !this.sight.intersectsSphere(this.ball.set(this.P.set(l.x, l.y + 1, l.z), 3)))
          ) ||
          mine
        )
          this.bikes.draw(kind, l, lean + (c.fallen ? 0 : l.prop), l.steer, l.spin, !mine && off > this.q.crowd * .25 + 10);
        l.lean = lean;
        l.brk = (l.brk ?? 0) + (Math.max(-9, Math.min(5, pull)) - (l.brk ?? 0)) * Math.min(1, dt * 6);
        l.pedal = c.pedal ?? l.spin * .4;
        for (let j = 0; j < 8; j++) {
          pos.setXYZ(i * 8 + j, 0, -50, 0);
          col.setXYZ(i * 8 + j, 0, 0, 0);
        }
        this.pool.setMatrixAt(i, this.W.makeScale(0, 0, 0));
        if (c.id === s.player.car) shared.uBeam.value.w = 0;
        const whole = ridden && !c.fallen && (c.damage ?? 0) < 100,
          engine = !PEDAL.has(kind) && whole,
          on = whole && night > .35 ? night * (engine ? 1 : .55) : 0,
          slows = engine && ((pull < -2 && Math.abs(v) > .3) || (c.id === s.player.car && this.brake && Math.abs(v) > .2));
        if (on || slows) {
          this.M.compose(
            this.P.set(l.x, l.y, l.z),
            this.R.setFromEuler(this.E.set(l.pitch ?? 0, l.a, 0, 'YXZ')),
            this.S,
          ).multiply(this.W.makeRotationZ(-lean));
          const at = (j, q, dz, hex, b) => {
            this.P.set(q[0], q[1], q[2] + dz).applyMatrix4(this.M);
            pos.setXYZ(i * 8 + j, this.P.x, this.P.y, this.P.z);
            this.C.copy(tint(hex)).multiplyScalar(b);
            col.setXYZ(i * 8 + j, this.C.r, this.C.g, this.C.b);
          };
          at(0, K.head, .1, '#ffe0ae', on);
          at(2, K.tail, -.06, '#ff2a16', slows ? .6 + on * .35 : on * .45);
          if (on && c.id === s.player.car) {
            this.P.set(...K.head).applyMatrix4(this.M);
            shared.uBeam.value.set(this.P.x, this.P.y, this.P.z, on * (engine ? 11 : 9));
            shared.uAim.value.set(Math.sin(l.a), Math.cos(l.a));
          } else if (on && engine)
            this.pool.setMatrixAt(
              i,
              this.W.compose(this.P.set(l.x, l.y + .03, l.z), this.R.setFromEuler(this.E.set(0, l.a, 0)), this.S),
            );
        }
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
      const S = SPRINGS[kind] ?? SPRINGS.sedan,
        spring = (n, to) => {
          const q = `${n}V`,
            h = Math.min(dt, .05),
            vel = l[q] ?? 0;
          l[q] = vel + ((to - l[n]) * S[0] - vel * S[1]) * h;
          l[n] ??= 0;
          l[n] += l[q] * h;
          if (!Number.isFinite(l[n])) {
            l[n] = 0;
            l[q] = 0;
          }
        }; /* the body on its springs: it sinks, rolls and settles with a little bounce */
      spring('dip', hold(-pull * .006 * S[2], .05 * S[2]));
      spring('lean', hold(turn * v * .005 * S[2], .045 * S[2]));
      const dy = l.y - (l.y0 ?? l.y),
        jolt = Math.abs(dy) < .3 && dt > 0 ? dy - (l.dy0 ?? dy) : 0;
      l.y0 = l.y;
      l.dy0 = dy;
      l.heaveV = (l.heaveV ?? 0) - (jolt / Math.max(dt, .008)) * .55;
      spring('heave', 0);
      l.heave = hold(l.heave, .08); /* up a kerb or down off one: the wheels go first, the body follows and bounces */
      const r = set.wheels[0][3];
      l.spin = (l.spin + (v * dt) / r) % (Math.PI * 2);
      l.lit = night > .35 && (c.v !== 0 || s.player.car === c.id || i >= s.cars.length);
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
      if (
        this.splash &&
        soak > .2 &&
        !tip &&
        !l.roll &&
        Math.abs(v) > 3 &&
        l.z > 2 &&
        !inPark(l.x, l.z) &&
        Math.hypot(l.x - camera.position.x, l.z - camera.position.z) < 60
      )
        for (const [j, [x, , z]] of set.wheels.entries()) {
          this.P.set(x, 0, z).applyMatrix4(l.F);
          this.splash.spray(`${c.id}${j}`, this.P, l.a, v, soak, dt);
        } /* spray off the tyres */
      if (c.slid && !tip && !l.roll && Math.hypot(l.x - camera.position.x, l.z - camera.position.z) < 90)
        for (const [j, [x, , z]] of set.wheels.entries()) {
          // tyres sliding, locked or spinning: rubber on the road, and smoke when it is hard
          const slide = (z > 0 ? c.slid[0] : c.slid[1]) * (1 - wet * .5);
          this.P.set(x, 0, z).applyMatrix4(l.F);
          this.marks.track(`${c.id}${j}`, this.P, slide, K.tyre ?? .2);
          if (slide > 1.2 && wet < .3 && (Math.abs(v) > 6 || z < 0 === !FRONT_DRIVE.has(kind)))
            this.smoke.tyre(this.P, Math.min(1, (slide - 1.2) * 2.5), dt);
        }
      else if (l.slid) for (let j = 0; j < set.wheels.length; j++) this.marks.track(`${c.id}${j}`, null, 0);
      l.slid = !!c.slid;
      l.M.copy(l.F)
        .multiply(this.W.makeTranslation(0, .35 + l.heave, 0))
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
          pos.setXYZ(i * 8 + j, this.P.x, this.P.y, this.P.z);
          this.C.copy(tint(hex)).multiplyScalar(on);
          col.setXYZ(i * 8 + j, this.C.r, this.C.g, this.C.b);
        },
        on = l.lit ? night : 0;
      const d = this.dents,
        broke = [d[0] > .45 && (d[2] >= d[3] || d[0] > .8), d[0] > .45 && (d[3] > d[2] || d[0] > .8)],
        dead = (c.damage ?? 0) >= 100;
      const braking = (pull < -2 && Math.abs(v) > .3) || (c.id === s.player.car && this.brake && Math.abs(v) > .2),
        stop = braking && !dead ? .55 + on * .35 : on * .4; // brake lamps show by day too
      const me = c.id === s.player.car && this.signal,
        turning = !me && Math.abs(l.steer) > .16 && Math.abs(v) > .8 && i >= s.cars.length;
      if (turning) {
        l.sigOn = Math.sign(l.steer);
        l.sigT = .9;
      } else l.sigT = Math.max(0, (l.sigT ?? 0) - dt);
      l.sig = me
        ? this.signal.side
        : l.sigT > 0
          ? l.sigOn
          : 0; /* and a moment after the turn, no longer */ /* yours: only while you have it on */
      const hazard = (!!c.broke && c.park?.left != null) || (me && this.signal.hazard),
        blink = (l.sig || hazard) && this.blinking ? 1 : 0; /* a breakdown: both sides flash */ // traffic signals as it turns: amber in front, the red lamp flashing behind, the American way
      const rev = REVERSE[kind] ?? [0, .1],
        back = v < -.15 && !dead && (c.id === s.player.car || i >= s.cars.length); // reversing lamps
      [1, -1].forEach((side, j) => {
        const flash = blink && (l.sig === side || hazard);
        lamp(j, K.head[0] * side, K.head[1], K.head[2] + .12, '#ffe0ae', broke[j] || dead ? 0 : on * .9);
        lamp(j + 2, K.tail[0] * side, K.tail[1], K.tail[2] - .08, '#ff2a16', flash ? .9 : stop);
        lamp(j + 6, (K.tail[0] - rev[0]) * side, K.tail[1] - rev[1], K.tail[2] - .08, '#f4f6ff', back ? .5 + on * .3 : 0);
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
      if (c.call > 0 && i >= s.cars.length && !dead)
        this.beacons.put(kind, l.M, (KIND[kind].bar ??= roofLamps(set.part.body)), far, night);
      if (this.under && far < 70 && !l.roll && !tip) {
        const [w, , h] = this.sizes[kind];
        this.under.setMatrixAt(
          this.under.count++,
          this.W.makeScale(w * 1.12, 1, h * 1.04)
            .setPosition(0, .03, 0)
            .premultiply(l.F),
        );
      }
      if (
        far > this.q.far * .8 ||
        (far > this.q.reach * 1.5 && this.hidden?.behind(l.x - 4, l.x + 4, l.z - 4, l.z + 4, l.y + 4)) ||
        (far > this.q.reach * 2 &&
          !this.sight.intersectsSphere(this.ball.set(this.P.set(l.x, l.y + 1, l.z), kind === 'bus' ? 5.6 : 4)))
      ) {
        l.doors[0] = l.doors[1] = 0;
        return;
      } /* too far, or out of view and too far for its shadow to show */
      const ajar = l.doors[0] > .01 || l.doors[1] > .01,
        near = ajar || far < this.q.crowd * .5 + 8,
        name = near ? (ajar ? 'body_open' : 'body') : 'body_far',
        m = set.part[name];
      this.C.copy(tint(PAINT[c.paint]));
      m.setColorAt(m.count, this.C);
      put(m, l.M);
      if (near) this.mirrors.put(kind, l.M, far);
      if (near && !ajar && set.part.shade) put(set.part.shade, l.M);
      if (near || far < 60) put(set.part[ajar ? 'glass_open' : 'glass'], l.M);
      if (near && set.part.leaf)
        for (const q of leaves(c.bus?.open ?? 0)) {
          this.M.makeRotationY(q.a).setPosition(q.x, 0, q.z).premultiply(l.M);
          const d = set.part.leaf;
          d.setColorAt(d.count, this.C);
          put(d, this.M);
          put(set.part.glass_leaf, this.M);
        } /* the folding door of the bus */
      if (near && set.screen)
        this.wipe(
          l,
          set.screen,
          wet > .12 && !dead && (c.id === s.player.car || i >= s.cars.length || c.v !== 0) ? .55 + wet * .5 : 0,
          dt,
        );
      if (near && set.part.rim) {
        const [wx, wy, wz] = K.wheel;
        put(
          set.part.rim,
          this.M.compose(
            this.P.set(wx, wy, wz),
            this.R.setFromEuler(this.E.set(.5, 0, -l.steer * 1.3, 'XYZ')),
            this.S,
          ).premultiply(l.M),
        );
      }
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
      for (const [j, [x, y, z]] of set.wheels.entries()) {
        const bent =
          z > 0 && ((c.bent === 'l' && x > 0) || (c.bent === 'r' && x < 0))
            ? .13 + .05 * Math.sin(l.spin)
            : 0; /* a bent front wheel leans and wobbles */
        const flat =
          z < 0 && ((c.flat === 'l' && x > 0) || (c.flat === 'r' && x < 0)) ? .05 : 0; /* a flat tyre: the rim sits lower */
        this.M.compose(
          this.P.set(x, y - bent * .1 - flat + l.sit[j], z),
          this.R.setFromEuler(this.E.set(x > 0 ? l.spin : -l.spin, (z > 0 ? l.steer : 0) + (x > 0 ? 0 : Math.PI), bent, 'YXZ')),
          this.S,
        ).premultiply(l.F);
        put(w, this.M);
      }
    });
    floor.y = 0;
    this.bikes.end();
    this.mirrors.end();
    for (const t of Object.values(this.sets))
      for (const m of Object.values(t.part)) {
        m.visible = m.count > 0;
        if (m.count) send(m, m.isWheel ? null : m.dent);
      }
    for (const o of this.shades ?? []) o.visible = false; /* shown to the sun only (hidden.js) */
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
    send(this.wipers);
    this.wipers.visible = this.wipers.count > 0;
    this.beacons.end();
    if (this.under) {
      send(this.under);
      this.under.visible = this.under.count > 0;
    }
    pos.needsUpdate = col.needsUpdate = true;
    this.glow.visible = true;
    this.pool.visible = night > .3;
    this.smoke.update(dt);
    this.marks.update(dt);
    this.clock += dt;
    this.pool.material.opacity = night * .3;
    this.pool.instanceMatrix.needsUpdate = true;
  }
  /** Both wipers of one car. `rate` is sweeps a second (0: parked, though a sweep that has started finishes first). They rest
   *  along the foot of the glass pointing to the passenger's side, and rise together, the driver's a little further. */
  wipe(l, w, rate, dt) {
    const was = l.wipe ?? 0;
    l.wipe = rate ? was + rate * dt : was % 1 ? Math.min(Math.ceil(was), was + .9 * dt) : was;
    const u = Math.min(1, (l.wipe % 1) / .82),
      up = (1 - Math.cos(u * Math.PI * 2)) / 2; // up and back down, then a moment at rest
    for (const arm of w.arms) {
      const t = arm.reach * up;
      this.X.set(-Math.cos(t), w.d[1] * Math.sin(t), w.d[2] * Math.sin(t));
      this.Y.set(0, w.n[1], w.n[2]);
      this.Z.crossVectors(this.X, this.Y);
      this.M.makeBasis(this.X, this.Y, this.Z)
        .scale(this.P.set(arm.len, 1, 1))
        .setPosition(arm.x, arm.y, arm.z)
        .premultiply(l.M);
      this.wipers.setMatrixAt(this.wipers.count++, this.M);
    }
  }
  /** Stands a car across a kerb: the height under each wheel, the body on the plane that fits them best, and what is left over in
   *  the springs (`sit`, one for each wheel). On flat ground all of it is nothing. Eased together, so a kerb is climbed and not jumped. */
  settle(l, wheels, tip, k) {
    if (tip) {
      l.pitch -= l.pitch * k;
      l.bank -= l.bank * k;
      l.sit.forEach((h, j) => {
        l.sit[j] -= h * k;
      });
      return;
    } /* tipped over or in the air: core/roll.js has it */
    const s = Math.sin(l.a),
      c = Math.cos(l.a),
      n = wheels.length,
      G = wheels.map(([x, , z]) => groundAt(l.x + x * c + z * s, l.z - x * s + z * c));
    let y = 0,
      mx = 0,
      mz = 0,
      X = 0,
      Z = 0,
      gx = 0,
      gz = 0;
    wheels.forEach(([x, , z], j) => {
      y += G[j] / n;
      mx += x / n;
      mz += z / n;
    });
    wheels.forEach(([x, , z], j) => {
      x -= mx;
      z -= mz;
      X += x * x;
      Z += z * z;
      gx += x * (G[j] - y);
      gz += z * (G[j] - y);
    });
    const bx = X > .01 ? gx / X : 0,
      bz = Z > .01 ? gz / Z : 0,
      y0 = y - bx * mx - bz * mz;
    l.y += (y0 - l.y) * k;
    l.pitch += (-Math.atan(bz) - l.pitch) * k;
    l.bank += (Math.atan(bx) - l.bank) * k;
    wheels.forEach(([x, , z], j) => {
      l.sit[j] += (G[j] - y0 - bx * x - bz * z - l.sit[j]) * k;
    });
  }
  /** Cars move between the parked and the moving (a driver pulled out, traffic refilled): each keeps its own smoothing by name. */
  sync(list) {
    if (list.length === this.ids.length && list.every((c, i) => c.id === this.ids[i])) return;
    const old = new Map(this.ids.map((id, i) => [id, this.at[i]]));
    this.at = list.map((c) => old.get(c.id) ?? fresh(c));
    this.ids = list.map((c) => c.id);
    const pos = this.glow.geometry.attributes.position,
      none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < pos.count; i++) pos.setY(i, -50);
    for (let i = 0; i < this.room; i++)
      this.pool.setMatrixAt(
        i,
        none,
      ); /* every place, not only the spare ones: a car out of sight does not set its lamps, and kept those of whoever had its place before, hanging in the street */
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
  pitch: 0,
  bank: 0,
  sit: [0, 0, 0, 0],
  v: 0,
  spin: 0,
  steer: 0,
  dip: 0,
  lean: 0,
  doors: [0, 0],
  M: new THREE.Matrix4(),
  F: new THREE.Matrix4(),
});
/** Where the wipers go, read off the model: the windscreen is the glass that faces forward, just ahead of the steering wheel.
 *  Its foot gives the line they rest on, its slope the way they rise, and its height how long they can be. */
function screenOf(glass, K) {
  if (!glass) return null;
  const p = glass.geometry.attributes.position,
    nm = glass.geometry.attributes.normal,
    v = new THREE.Vector3(),
    n = new THREE.Vector3(),
    pts = [],
    [, wy, wz] = K.wheel;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(glass.fix);
    n.fromBufferAttribute(nm, i).transformDirection(glass.fix);
    if (n.z > .35 && v.y > wy - .2 && v.z > wz - .3 && v.z < wz + 1.8) pts.push(v.clone());
  }
  if (pts.length < 6) return null;
  let lo = Infinity,
    hi = -Infinity;
  for (const q of pts) {
    lo = Math.min(lo, q.y);
    hi = Math.max(hi, q.y);
  }
  const foot = pts.filter((q) => q.y < lo + .06),
    head = pts.filter((q) => q.y > hi - .06),
    mean = (a) => a.reduce((t, q) => t + q.z, 0) / a.length;
  const z0 = mean(foot),
    z1 = mean(head),
    hw = Math.max(...foot.map((q) => Math.abs(q.x))),
    L = Math.hypot(hi - lo, z1 - z0),
    d = [0, (hi - lo) / L, (z1 - z0) / L],
    out = [0, -d[2], d[1]];
  const at = (x, lift) => ({ x, y: lo + .02 + d[1] * lift + out[1] * .012, z: z0 + d[2] * lift + out[2] * .012 }),
    len = Math.min(hw * .82, L * .9);
  return {
    d,
    n: out,
    arms: [
      { ...at(hw * .62, .035), len, reach: 2 },
      { ...at(-hw * .04, 0), len: Math.min(hw * .78, L * .9), reach: 1.75 },
    ],
  };
}
/** How high the roof is over the front seat, read off the model (an open car has none), so that nobody's head goes through it. */
function roofOver(mesh, [sx, sy, sz]) {
  if (!mesh) return Infinity;
  const g = mesh.geometry,
    P = g.attributes.position,
    ix = g.index,
    v = [0, 1, 2].map(() => new THREE.Vector3());
  let low = Infinity;
  for (let k = 0; k < (ix ? ix.count : P.count); k += 3) {
    for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(P, ix ? ix.getX(k + j) : k + j).applyMatrix4(mesh.fix);
    if (Math.max(v[0].y, v[1].y, v[2].y) < sy + .6) continue;
    for (const x of [sx - .09, sx, sx + .09])
      for (const z of [sz - .22, sz - .08, sz + .08]) {
        const d = (v[1].z - v[2].z) * (v[0].x - v[2].x) + (v[2].x - v[1].x) * (v[0].z - v[2].z);
        if (Math.abs(d) < 1e-9) continue;
        const a = ((v[1].z - v[2].z) * (x - v[2].x) + (v[2].x - v[1].x) * (z - v[2].z)) / d,
          b = ((v[2].z - v[0].z) * (x - v[2].x) + (v[0].x - v[2].x) * (z - v[2].z)) / d;
        if (a < 0 || b < 0 || a + b > 1) continue;
        const y = a * v[0].y + b * v[1].y + (1 - a - b) * v[2].y;
        if (y > sy + .6) low = Math.min(low, y);
      }
  }
  return low;
}
/** A thin three-spoked wheel on its column, middle at the origin, facing the driver (-z). */
function rimShape(r) {
  const parts = [
    new THREE.TorusGeometry(r, .012, 6, 24),
    new THREE.CylinderGeometry(.04, .04, .03, 10).rotateX(Math.PI / 2),
    new THREE.CylinderGeometry(.018, .018, .22, 8).rotateX(Math.PI / 2).translate(0, 0, .12),
  ];
  for (const a of [0, 2.2, -2.2]) parts.push(new THREE.BoxGeometry(.022, r, .01).translate(0, r / 2, 0).rotateZ(a + Math.PI));
  return mergeGeometries(parts);
}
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
    const N = (this.N = 240),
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
  /** Pale tyre smoke where rubber is burning off on the road: `k` 0 to 1. */
  tyre(at, k, dt) {
    this.burn = (this.burn ?? 0) + dt * 22 * k;
    for (; this.burn >= 1; this.burn--) {
      const q = this.p[this.next];
      this.next = (this.next + 1) % this.N;
      Object.assign(q, {
        age: 0,
        x: at.x + (Math.random() - .5) * .5,
        y: at.y + .12,
        z: at.z + (Math.random() - .5) * .5,
        k: -.32,
      });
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
