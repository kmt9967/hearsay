// The people of the town: Microsoft Rocketbox bodies (MIT licence) on one shared set of recorded movements.
// Who walks, talks, listens, sits or lies down comes from the game; this file only shows it.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { CAST } from '../core/cast.js';
import { PITCH } from '../core/city.js';
import { grounded } from './materials.js';
import { CLIPS, ONCE, idling, listening, speaking } from './clips.js';
import { KIND, kindOf } from './motors.js';

export const COAT = { grey: '#5f6268', red: '#a32420', navy: '#22386b', mustard: '#b98220', green: '#2c6140' };
const P1 = new THREE.Vector3(),
  P2 = new THREE.Vector3(),
  P3 = new THREE.Vector3();
/** The model and the colour of the clothes of everyone who serves but is not one of the 27 (core/counter.js HANDS). */
const HAND_LOOK = {
  keep: ['wick', '#3a2a22'],
  dot: ['x8', '#c8607a'],
  gus: ['x3', '#3f7a4a'],
  vera: ['x6', '#2a2c3c'],
  sal: ['x2', '#6a4a86'],
  nico: ['x4', '#2f5f86'],
};
const WOMEN = new Set([
  'odile',
  'mercy',
  'vane',
  'sable',
  'juno',
  'nell',
  'tansy',
  'hesper',
  'w1',
  'w3',
  'x6',
  'x7',
  'x8',
  'x9',
  'x10',
]);
const CREW = ['ivo', 'nell', 'dov', 'marlo', 'juno', 'rook', 'lark'],
  HUES = ['#5b4a3a', '#39424e', '#6d6a5e', '#3f5140', '#5d3434', '#4d4d55', '#6b5a3c']; // strangers at the wheel of passing cars
const ramp = (t, a, b) => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const IDS = [...CAST.map((p) => p.id), 'you'],
  EASE = 7,
  turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

import { groundAt } from '../core/city.js';
import { Ragdoll } from './ragdoll.js';
import { ROOMS, roomSpot } from '../core/rooms.js';
import { handIn } from '../core/counter.js';
import { SHUT } from '../core/city.js';
import { Outfit } from './outfit.js';
import { PULL_TIME } from '../core/motorists.js';
import { roomAt } from '../core/city.js';
export { groundAt };

/** Cloth, skin and hair in one material. Where the picture's alpha marks cloth, the coat colour replaces the dye but keeps the weave. */
function worn(p, rich, coat) {
  const m = rich
    ? new THREE.MeshStandardMaterial({ map: p.map, normalMap: p.detail, roughness: .82, metalness: 0, envMapIntensity: .9 })
    : new THREE.MeshLambertMaterial({ map: p.map });
  if (rich) m.normalScale.set(.9, .9);
  m.side = THREE.DoubleSide;
  m.alphaTest = .42;
  m.userData.coat = { value: new THREE.Vector4(1, 1, 1, 0) };
  m.userData.cloth = { value: Math.max(.004, p.cloth) };
  for (const k of ['shirt', 'legs', 'shoes']) m.userData[k] = { value: new THREE.Vector4(1, 1, 1, 0) };
  m.userData.cards = { value: 1 };
  m.userData.hairTint = { value: new THREE.Vector4(1, 1, 1, 0) };
  if (coat) m.userData.coat.value.set(coat.r, coat.g, coat.b, 1);
  grounded(m, (s) => {
    s.uniforms.uCoat = m.userData.coat;
    s.uniforms.uCloth = m.userData.cloth;
    s.uniforms.uShirt = m.userData.shirt;
    s.uniforms.uLegs = m.userData.legs;
    s.uniforms.uShoes = m.userData.shoes;
    s.uniforms.uCards = m.userData.cards;
    s.uniforms.uHairTint = m.userData.hairTint;
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec4 uCoat, uShirt, uLegs, uShoes, uHairTint; uniform float uCloth, uCards; float cloth = 0.;',
      )
      .replace(
        '#include <map_fragment>',
        `
        vec4 tx = texture2D(map, vMapUv); bool loose = vMapUv.x > .5714 && vMapUv.y > .75; cloth = loose ? 0. : tx.a;   // loose hair sits in its own corner of the picture
        float weave = dot(tx.rgb, vec3(.2126, .7152, .0722)) / uCloth; diffuseColor.rgb = mix(tx.rgb, uCoat.rgb * (.22 + .78 * min(weave, 2.4)), cloth * uCoat.a); diffuseColor.a = loose ? tx.a * uCards : 1.;
        /* the player's other clothes, each in its own part of the picture (only the player's model has them set) */
        float lum = dot(tx.rgb, vec3(.2126, .7152, .0722)); vec2 q = vMapUv; bool body = cloth < .5 && q.x < .5714;
        if (uLegs.a > 0. && body && q.y < .43 && (q.x < .165 || q.x > .41)) diffuseColor.rgb = uLegs.rgb * (.25 + .75 * min(lum / .2, 2.4));
        if (uShirt.a > 0. && body && q.y > .4 && q.y < .81 && q.x > .17 && q.x < .41) diffuseColor.rgb = uShirt.rgb * (.25 + .75 * min(lum / .222, 2.4));
        if (uShoes.a > 0. && body && q.y > .81 && q.x > .17 && q.x < .41) diffuseColor.rgb = uShoes.rgb * (.3 + .7 * min(lum / .143, 2.4));
        if (uHairTint.a > 0. && loose) diffuseColor.rgb = uHairTint.rgb * (.35 + .65 * min(lum / .06, 3.));`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = vMapUv.x > .5714 ? (loose ? .62 : .56) : mix(.74, .9, cloth);',
      );
  });
  return m;
}

/** One clip fitted to one body: hips at its own height, and no drifting away from the spot. */
function fitted(clip, hip, from) {
  const c = clip.clone();
  c.name = clip.name;
  for (const t of c.tracks)
    if (t.name === 'Bip01.position') {
      const v = (t.values = Float32Array.from(t.values)),
        n = v.length / 3 - 1,
        k = hip / from,
        dx = (v[n * 3] - v[0]) / n,
        dz = (v[n * 3 + 2] - v[2]) / n;
      let mx = 0,
        mz = 0;
      for (let i = 0; i <= n; i++) {
        v[i * 3] -= dx * i;
        v[i * 3 + 2] -= dz * i;
        mx += v[i * 3];
        mz += v[i * 3 + 2];
      }
      for (let i = 0; i <= n; i++) {
        v[i * 3] = (v[i * 3] - mx / (n + 1)) * k;
        v[i * 3 + 1] *= k;
        v[i * 3 + 2] = (v[i * 3 + 2] - mz / (n + 1)) * k;
      }
    }
  return c;
}

/** Small things people hold. Made in the hand's own directions: x runs to the fingers. */
const THINGS = {};
function thing(kind) {
  if (!THINGS[kind]) {
    const g = new THREE.Group(),
      add = (geo, color, x = 0, y = 0, z = 0) => {
        const m = new THREE.Mesh(geo, grounded(new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })));
        m.position.set(x, y, z);
        m.castShadow = true;
        g.add(m);
        return m;
      };
    if (kind === 'paper') {
      add(new THREE.BoxGeometry(.28, .012, .18), '#cfc8b4', .12, .022, 0);
      add(new THREE.BoxGeometry(.04, .017, .15), '#3c3a35', .01, .022, 0);
      for (let k = 0; k < 9; k++)
        for (const z of [-.045, .045]) add(new THREE.BoxGeometry(.008, .016, .074), '#7d786c', .05 + k * .022, .022, z);
    }
    if (kind === 'drink') {
      add(new THREE.CylinderGeometry(.037, .027, .09, 14).rotateX(Math.PI / 2), '#e9e2d2', .085, .045, 0);
      add(new THREE.CylinderGeometry(.033, .033, .004, 14).rotateX(Math.PI / 2), '#3a2418', .085, .045, .043);
    }
    if (kind === 'parcel') {
      add(new THREE.BoxGeometry(.24, .15, .3), '#a98558', .26, .03, 0);
      add(new THREE.BoxGeometry(.245, .155, .014), '#e0cfa8', .26, .03, 0);
      add(new THREE.BoxGeometry(.014, .155, .305), '#e0cfa8', .26, .03, 0);
      for (const s of [-1, 1])
        add(
          new THREE.CylinderGeometry(.004, .004, .09, 5).rotateZ(Math.PI / 2).rotateY(s * .6),
          '#e0cfa8',
          .1,
          .03,
          s * .022,
        );
    }
    THINGS[kind] = g;
  }
  return THINGS[kind].clone();
}

/** The story's colours, a little washed out: dyed wool, not plastic. */
const faded = (hex) => {
  const c = new THREE.Color(hex),
    l = c.r * .3 + c.g * .59 + c.b * .11;
  return c.lerp(new THREE.Color(l, l, l), .28).multiplyScalar(.86);
};

// ---- Faces. Each sound has a mouth, each feeling has brows and corners. ----
//            jaw   upper lip  lower lip  corners out  forward
const MOUTHS = [
  [0, -.15, -.1, 0, 0],
  [1, .35, .5, .05, 0],
  [.38, .45, .45, 1, 0],
  [.45, .1, .2, -1, 1],
  [.5, .25, .3, .1, .1],
  [.12, .5, -.7, .1, 0],
  [.32, .3, .35, .25, 0],
  [.12, .45, .5, .45, .35],
];
//              inner brows  smile  eyes narrowed
const MOODS = {
  plain: [0, 0, 0],
  warm: [.25, .7, .15],
  cold: [-.5, -.35, .35],
  angry: [-1, -.6, .4],
  afraid: [1, -.5, -.5],
  sly: [-.3, .35, .5],
  glad: [.5, 1, .2],
  sad: [.8, -.8, .2],
  shock: [1.1, -.1, -.6],
  warn: [-.4, -.2, 0],
  accuse: [-.8, -.4, .25],
  thanks: [.5, .85, .2],
  hush: [-.1, 0, .3],
  shout: [-.3, 0, -.2],
  ask: [.6, .2, -.1],
  doubt: [-.35, -.3, .3],
};
class Face {
  constructor(root, bone, head, i) {
    this.i = i;
    this.mouth = [0, 0, 0, 0, 0];
    this.mood = [0, 0, 0];
    this.beat = 0;
    this.gaze = [0, 0];
    root.updateMatrixWorld(true);
    const part = (n) => {
      const b = bone(`Bip01_${n}`);
      if (!b) return null;
      const turn = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert(),
        k = 1 / b.parent.getWorldScale(new THREE.Vector3()).x,
        ax = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(turn).multiplyScalar(k);
      return { b, p: b.position.clone(), q: b.quaternion.clone(), side: ax(1, 0, 0), up: ax(0, 1, 0), out: ax(0, 0, 1) };
    };
    Object.assign(this, {
      jaw: part('MJaw'),
      top: part('MUpperLip'),
      low: part('MBottomLip'),
      ends: [part('LMouthCorner'), part('RMouthCorner')],
      brows: [part('LInnerEyebrow'), part('RInnerEyebrow')],
      eyes: [part('LEye'), part('REye')],
      lids: [part('LEyeBlinkTop'), part('REyeBlinkTop')],
    });
  }
  move(dt, now, said, mood, glance) {
    const to = MOUTHS[said?.shape ?? 0],
      feel = MOODS[said?.feel ?? mood ?? 'plain'] ?? MOODS.plain,
      quick = 1 - Math.exp(-dt * 26),
      slow = 1 - Math.exp(-dt * 5),
      m = this.mouth,
      f = this.mood,
      was = m[0];
    for (let k = 0; k < 5; k++) m[k] += ((said || k ? to[k] : 0) * (said ? 1 : .4) - m[k]) * quick;
    for (let k = 0; k < 3; k++) f[k] += (feel[k] * (said ? 1 : .6) - f[k]) * slow;
    this.beat += (Math.max(0, m[0] - was) * 3 - this.beat) * (1 - Math.exp(-dt * 7));
    const shift = (o, x, y, z) =>
        o && o.b.position.copy(o.p).addScaledVector(o.side, x).addScaledVector(o.up, y).addScaledVector(o.out, z),
      loud = said?.feel === 'shout' || said?.feel === 'angry' ? 1.35 : said?.feel === 'hush' ? .7 : 1;
    if (this.jaw) this.jaw.b.quaternion.copy(this.jaw.q).multiply(Q.setFromAxisAngle(Z, m[0] * .135 * loud));
    shift(this.top, 0, m[1] * .0035, m[4] * .005);
    shift(this.low, 0, -m[2] * .0035, m[4] * .005);
    this.ends.forEach((o, k) =>
      shift(
        o,
        (k ? -1 : 1) * (m[3] * .0045 + Math.max(0, f[1]) * .003),
        f[1] * .0042 - m[0] * .004,
        m[4] * .003 - Math.max(0, m[3]) * .002,
      ),
    );
    this.brows.forEach((o, k) =>
      shift(o, (k ? -1 : 1) * Math.min(0, f[0]) * .002, f[0] * .0048 + (f[2] > .4 && k ? .002 : 0) + this.beat * .004, 0),
    );
    // Eyes go to where the head is turning, with the small jumps all eyes make. Lids close every few seconds and follow the mood.
    const j = Math.floor(now * .8 + this.i * 3.1),
      r = (n) => (Math.sin(n * 127.1 + this.i * 311.7) * 43758.5) % 1,
      gx = glance * .22 + r(j) * .07,
      gy = r(j + .5) * .03;
    this.gaze[0] += (gx - this.gaze[0]) * (1 - Math.exp(-dt * 30));
    this.gaze[1] += (gy - this.gaze[1]) * (1 - Math.exp(-dt * 30));
    for (const o of this.eyes)
      if (o)
        o.b.quaternion
          .setFromAxisAngle(V[0].copy(o.up).normalize(), this.gaze[0])
          .multiply(Q.setFromAxisAngle(V[0].copy(o.side).normalize(), this.gaze[1]))
          .multiply(o.q);
    const b = (now * .9 + this.i * 1.37) % 3.7,
      shut = Math.max(b < .16 ? Math.sin((b / .16) * Math.PI) : 0, Math.max(0, f[2]) * .22);
    this.lids.forEach((o) => shift(o, 0, -shut * .0115 + Math.max(0, -f[2]) * .0015, 0));
  }
}

class Person {
  constructor(id, i, assets, q, coat) {
    const p = assets.people[id];
    this.id = id;
    this.i = i;
    this.facts = p;
    this.root = clone(p.scene);
    this.material = worn(p, q.rich, coat);
    this.levels = [];
    this.root.traverse((o) => {
      if (o.isSkinnedMesh) {
        o.material = this.material;
        o.castShadow = true;
        o.receiveShadow = q.rich;
        o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.5);
        o.visible = false;
        this.levels[+o.name.slice(4)] = o;
      }
    });
    const bone = (n) => this.root.getObjectByName(n);
    this.hips = bone('Bip01_Pelvis');
    this.hipRest = this.hips.position.clone();
    /* the recorded movements turn the hips but never move them: only a limp body does, and it must put them back */ this.limbs =
      Object.fromEntries(
        ['L', 'R'].flatMap((s) =>
          [
            [`arm${s}`, ['UpperArm', 'Forearm', 'Hand']],
            [`leg${s}`, ['Thigh', 'Calf', 'Foot']],
          ].map(([k, v]) => [k, v.map((n) => bone(`Bip01_${s}_${n}`))]),
        ),
      );
    this.head = bone('Bip01_Head');
    this.neck = bone('Bip01_Neck');
    this.spine = bone('Bip01_Spine1');
    this.stoop = 0;
    this.jaw = bone('Bip01_MJaw');
    this.lids = ['L', 'R'].map((s) => bone(`Bip01_${s}EyeBlinkTop`));
    this.rest = { jaw: this.jaw?.quaternion.clone(), lids: this.lids.map((l) => l?.position.clone()) };
    this.face = new Face(this.root, bone, this.head, i);
    this.mixer = new THREE.AnimationMixer(this.root);
    this.weights = {};
    this.acts = {};
    this.sex = WOMEN.has(id) ? 'f' : 'm';
    this.assets = assets;
    this.late = 0;
    this.glance = 0;
    this.phase = (i * 7.31) % 5;
    this.at = { x: 0, z: 0, a: 0, s: 0, off: true, y: 0 };
  }
  act(name) {
    if (this.acts[name]) return this.acts[name];
    const full = `${this.sex}_${CLIPS[name]}`,
      clip = this.assets.moves.find((c) => c.name === full),
      a = this.mixer.clipAction(fitted(clip, this.facts.hip, this.sex === 'f' ? .9194 : .8952));
    a.play();
    a.setEffectiveWeight(0);
    a.time = this.phase % clip.duration;
    a.pace = (this.assets.paces[full].speed * this.facts.hip) / .9;
    return (this.acts[name] = a);
  }
  /** Moves towards the wanted mixture of movements and poses the body. */
  /** Start the mix afresh from `w`: every movement not in it is stopped outright, so none plays on unseen (a leftover sit bent the knees). */
  restart(w = {}) {
    for (const [n, a] of Object.entries(this.acts))
      if (!(n in w)) {
        a.enabled = false;
        a.setEffectiveWeight(0);
      }
    this.weights = w;
  }
  pose(want, v, dt, now, { look = null, mouth = null, mood = null } = {}) {
    let sum = 0;
    for (const n of new Set([...Object.keys(want), ...Object.keys(this.weights)])) {
      const w = this.weights[n] ?? (Object.keys(this.weights).length ? 0 : want[n]),
        to = want[n] ?? 0;
      if (to && !this.weights[n] && ONCE.has(n)) this.act(n).time = 0;
      const nw = w + (to - w) * Math.min(1, dt * EASE);
      this.weights[n] = nw < .004 && !to ? 0 : nw;
      sum += this.weights[n];
    }
    for (const [n, w] of Object.entries(this.weights)) {
      const a = this.act(n);
      a.enabled = w > 0;
      a.setEffectiveWeight(w / (sum || 1));
      if (n === 'walk' || n === 'run') a.setEffectiveTimeScale(Math.max(.55, Math.min(1.9, v / a.pace)));
    }
    if (this.weights.walk > 0 && this.weights.run > 0)
      this.acts.run.time = (this.acts.walk.time / this.acts.walk.getClip().duration) * this.acts.run.getClip().duration;
    if (this.plain) {
      this.neck.quaternion.copy(this.plain[0]);
      this.head.quaternion.copy(this.plain[1]);
    }
    this.mixer.update(dt);
    this.plain = [this.neck.quaternion.clone(), this.head.quaternion.clone()];
    // Eyes follow whoever they talk to, mouths move with speech, and everyone blinks.
    const aim = look === null ? 0 : Math.max(-1, Math.min(1, look));
    this.glance += (aim - this.glance) * Math.min(1, dt * 4);
    if (Math.abs(this.glance) > .01) {
      this.neck.quaternion.multiply(Q.setFromAxisAngle(X, this.glance * .35));
      this.head.quaternion.multiply(Q.setFromAxisAngle(X, this.glance * .45));
    }
    const near = this.levels[0]?.visible || this.levels[1]?.visible;
    if (near) this.face.move(dt, now, mouth, mood, this.glance);
    if (mouth && near) {
      const n = this.face.beat;
      this.head.quaternion
        .multiply(Q.setFromAxisAngle(Z, n * .05))
        .multiply(Q.setFromAxisAngle(X, Math.sin(now * 1.3 + this.i) * .04));
    } // small nods on the stressed sounds
  }
  /** Puts something in the right hand, or takes it away: the morning paper, a cup, a parcel. */
  give(kind) {
    if (this.holds === kind) return;
    this.holds = kind;
    this.thing?.removeFromParent();
    this.thing = null;
    if (!kind) return;
    this.thing = thing(kind);
    const hand = this.limbs.armR[2],
      k = hand.getWorldScale(P1).x / this.root.getWorldScale(P2).x;
    this.thing.scale.setScalar(1 / k);
    this.thing.position.multiplyScalar(1 / k);
    hand.add(this.thing);
  }
  /** Bends an arm or a leg so that the hand or foot gets to a spot in the world; `pole` is the way the elbow or knee points. */
  reach(limb, to, pole, w = 1) {
    const [a, b, c] = this.limbs[limb],
      A = a.getWorldPosition(V[0]),
      B = b.getWorldPosition(V[1]),
      C = c.getWorldPosition(V[2]),
      T = V[3].copy(C).lerp(to, w),
      up = A.distanceTo(B),
      low = B.distanceTo(C),
      d = Math.max(Math.abs(up - low) + .01, Math.min(up + low - .006, A.distanceTo(T)));
    const way = V[4].copy(T).sub(A).normalize(),
      side = V[5].copy(pole).addScaledVector(way, -pole.dot(way)).normalize(),
      cos = (up * up + d * d - low * low) / (2 * up * d),
      knee = V[6]
        .copy(A)
        .addScaledVector(way, cos * up)
        .addScaledVector(side, Math.sqrt(Math.max(0, 1 - cos * cos)) * up);
    T.copy(A).addScaledVector(way, d);
    const bend = (bone, from, goal) => {
      bone.parent.getWorldQuaternion(Q2);
      bone.getWorldQuaternion(Q3);
      Q.setFromUnitVectors(from.normalize(), goal.normalize());
      bone.quaternion.copy(Q2.invert()).multiply(Q).multiply(Q3);
      bone.updateWorldMatrix(false, true);
    };
    bend(a, V[7].copy(B).sub(A), V[8].copy(knee).sub(A));
    b.getWorldPosition(B);
    c.getWorldPosition(C);
    bend(b, V[7].copy(C).sub(B), V[8].copy(T).sub(B));
  }
  show(level) {
    this.levels.forEach((m, k) => {
      m.visible = k === level;
    });
  }
  dispose() {
    this.root.removeFromParent();
    this.mixer.stopAllAction();
    this.material.dispose();
    this.levels.forEach((m) => m.skeleton.dispose());
  }
}
const Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  Q3 = new THREE.Quaternion(),
  Q4 = new THREE.Quaternion(),
  V = Array.from({ length: 9 }, () => new THREE.Vector3()),
  Y = new THREE.Vector3(0, 1, 0),
  X = new THREE.Vector3(1, 0, 0),
  Z = new THREE.Vector3(0, 0, 1);

export class People {
  constructor(scene, assets, q) {
    this.q = q;
    this.facing = new Map();
    this.list = IDS.map((id, i) => {
      if (!assets.people[id]) return null;
      const c = CAST[i]?.look[0],
        p = new Person(id, i, assets, q, assets.people[id].cloth ? faded(c ?? COAT.grey) : null);
      scene.add(p.root);
      return p;
    });
    this.last = this.list.map((p) => p?.at ?? { x: 0, z: 0, a: 0, s: 0, off: true });
    this.frame = 0;
    this.crew = CREW.map((id, k) => {
      const p = new Person(id, 40 + k, assets, q, new THREE.Color(HUES[k]));
      p.root.traverse((o) => {
        o.castShadow = false;
      });
      scene.add(p.root);
      return p;
    });
    this.scene = scene;
    this.assets = assets;
    this.extras = new Map();
    this.passers = new Map();
    this.cap = Math.min(
      20,
      Math.round(q.crowd / 3.2),
    ); /* strangers who step out of the traffic: drivers you pull from their cars */
    this.servers = {};
    this.handFor = (id) => {
      if (id in this.servers) return this.servers[id];
      const [model, cloth] = HAND_LOOK[id];
      if (!assets.people[model]) return (this.servers[id] = null);
      const p = new Person(model, 60, assets, q, new THREE.Color(cloth));
      p.root.traverse((o) => {
        if (o.isMesh) o.frustumCulled = false;
      });
      scene.add(p.root);
      return (this.servers[id] = { p, at: { x: 0, z: 0, a: 0, s: 0, off: true } });
    }; /* whoever serves in a room but is not one of the 27: made the first time you walk in */
  }
  dispose() {
    this.list.forEach((p) => p?.dispose());
    this.crew.forEach((p) => p.dispose());
    for (const h of Object.values(this.servers)) h?.p.dispose();
    for (const e of this.extras.values()) e.p.dispose();
    for (const e of this.passers.values()) e.p.dispose();
  }
  set coat(c) {
    if (c !== this.worn) {
      this.worn = c;
      const k = new THREE.Color(COAT[c]);
      this.list[CAST.length]?.material.userData.coat.value.set(k.r, k.g, k.b, 1);
    }
  }

  place(p, i, o, dt, now, camera, { hide, down, want, look, mouth, mood }) {
    const l = this.last[i];
    if (hide) {
      l.x = o.x;
      l.z = o.z;
      l.off = true;
      p?.show(-1);
      return;
    }
    if (l.off || Math.hypot(o.x - l.x, o.z - l.z) > 6) {
      l.x = o.x;
      l.z = o.z;
      l.a = o.a;
      l.y = groundAt(o.x, o.z);
      l.off = false;
      if (p) p.restart();
    }
    const k = Math.min(1, dt * 14),
      nx = l.x + (o.x - l.x) * k,
      nz = l.z + (o.z - l.z) * k,
      v = Math.hypot(nx - l.x, nz - l.z) / Math.max(dt, .001);
    l.s += (v - l.s) * Math.min(1, dt * 9);
    l.x = nx;
    l.z = nz;
    const spin = turnTo(l.a, o.a) * Math.min(1, dt * 8);
    l.a += spin;
    l.turn = (l.turn ?? 0) + (Math.abs(spin) / Math.max(dt, .001) - (l.turn ?? 0)) * Math.min(1, dt * 8);
    const air = o.h ?? 0;
    if (air > 0) l.y = groundAt(nx, nz) + air;
    else l.y += (groundAt(nx, nz) - l.y) * Math.min(1, dt * 12);
    l.still = l.s < .12 ? (l.still ?? 0) + dt : 0;
    if (!p) return;
    const far = Math.hypot(l.x - camera.position.x, l.z - camera.position.z);
    if (far > this.q.crowd * 1.6 + 30) {
      p.show(-1);
      return;
    }
    p.show(far < this.q.crowd * .14 + 2 ? 0 : far < this.q.crowd * .55 + 6 ? 1 : 2);
    p.root.position.set(l.x, l.y, l.z);
    p.root.rotation.set(0, l.a, 0);
    p.root.rotation.order = 'YXZ';
    if (this.limp(p, l, o, down, far, dt)) {
      p.late = 0;
      return;
    }
    if (!l.rag) p.hips.position.copy(p.hipRest); // up again (or never down): the hips where they belong, or the legs sink into the street                // lying limp: the ragdoll has the body
    const old = down && !l.rag && !l.getup;
    if (old) {
      p.root.rotation.set(-1.5, l.a, 0, 'YXZ');
      p.root.position.y += .12;
    } // far off: the plain lying pose
    p.late += dt;
    const every = far < 22 || l.getup || o.move || o.reel ? 1 : far < 50 ? 2 : 4;
    if ((this.frame + i) % every && Object.keys(p.weights).length) return;
    const s = l.s,
      run = Math.max(0, Math.min(1, (s - 2.3) / .9)),
      go = Math.max(Math.min(.7, Math.max(0, l.turn - .6) * .35), Math.min(1, (s - .12) / .5));
    let mix = { walk: go * (1 - run), run: go * run };
    for (const [n, w] of Object.entries(want)) mix[n] = w * (1 - go);
    if (old) for (const n of Object.keys(mix)) mix[n] = n === 'idle' ? 1 : 0;
    if ((o.h ?? 0) > .04 && !o.move) for (const n of Object.keys(mix)) mix[n] = n === 'run' ? 1 : 0; // in the air: legs in a stride
    mix = this.moves(p, l, o, mix, dt);
    p.pose(mix, s, p.late, now, { mouth: down ? null : mouth, mood, look: look === null ? null : turnTo(l.a, look) });
    p.late = 0;
    if (l.getup) {
      const u = Math.min(1, l.getup.t / .6);
      l.rag.blend(1 - u * u * (3 - 2 * u));
      this.floor(p, true);
      /* eased, and held at 1 once there: past its end the curve turns back and flung the hips through the street */ if (
        (l.getup.t += dt) > 1.35
      ) {
        l.rag = null;
        l.getup = null;
      }
    } else this.hands(p, l, o);
    if (p.stoop > .01) this.kneel(p, l, p.stoop, now);
    if (old) {
      p.root.updateMatrixWorld(true);
      const at = (x, y, z) =>
        P2.set(x, y, z)
          .applyAxisAngle(Y, l.a)
          .add(P1.set(l.x, l.y, l.z));
      p.reach('armL', at(.62, .06, -1.35), P3.set(0, 1, 0));
      p.reach('armR', at(-.34, .22, -1.0), P3.set(0, .4, 1));
      p.reach('legR', at(-.16, .08, -.28), P3.set(-.4, 1, 0));
    }
  }

  /** Keeps a body that is lying or getting up out of the street: each part that touches the ground (feet, knees, hands, head,
   *  hips) must stay its own thickness above the street under it, and the whole body rises by what the worst one lacks. */
  /** Keeps the body out of the street. `settle`, while getting up: also down onto it, since halfway between lying and crouching
   *  nothing may touch the ground for a moment, and pushing up alone left the body hanging in the air. */
  floor(p, settle = false) {
    p.root.updateMatrixWorld(true);
    let lift = settle ? -Infinity : 0;
    for (const [bone, r] of (p.contacts ??= [
      [p.limbs.legL[2], .07],
      [p.limbs.legR[2], .07],
      [p.limbs.legL[1], .06],
      [p.limbs.legR[1], .06],
      [p.limbs.armL[2], .035],
      [p.limbs.armR[2], .035],
      [p.head, .09],
      [p.hips, .09],
    ])) {
      bone.getWorldPosition(P1);
      lift = Math.max(lift, groundAt(P1.x, P1.z) + r - P1.y);
    }
    if (lift > 0 || (settle && lift > -Infinity && lift < 0)) {
      p.root.position.y += lift;
      p.root.updateMatrixWorld(true);
    }
    return lift;
  }

  /** Falls, tumbles and knock-downs: the ragdoll's turn while the body is limp, and the start of getting up. True when it posed the body. */
  limp(p, l, o, down, far, dt) {
    const mv = o.move,
      want = (mv?.kind === 'tumble' && !mv.up) || (down && !o.riding);
    if (want && far < 45) {
      if (!l.rag || l.getup) {
        const f = o.fell,
          v = f
            ? { x: f.x * (f.how === 'car' ? .55 : .45), y: f.how === 'car' ? 2 : .6, z: f.z * (f.how === 'car' ? .55 : .45) }
            : { x: o.vx ?? 0, y: Math.max(0, o.vy ?? 0), z: o.vz ?? 0 };
        const sp = Math.hypot(v.x, v.z),
          spin =
            sp > .2
              ? new THREE.Vector3(v.z / sp, 0, -v.x / sp).multiplyScalar(Math.min(7, 1.6 + sp * .45))
              : new THREE.Vector3(Math.cos(l.a), 0, -Math.sin(l.a)).multiplyScalar(-1.5); // topples over the feet, the way it was going
        l.rag = new Ragdoll(p, v.x, v.y, v.z, spin);
        l.getup = null;
      }
      l.rag.step(dt, l.x, l.z);
      l.rag.pose();
      this.floor(p);
      return true;
    }
    if (l.rag && !l.getup) {
      // up again: from lying, through a crouch, to standing
      l.a = l.rag.facing();
      l.y = groundAt(l.x, l.z);
      p.root.position.set(l.x, l.y, l.z);
      p.root.rotation.set(0, l.a, 0);
      p.root.updateMatrixWorld(true);
      l.rag.pose();
      l.rag.snapshot();
      l.getup = { t: 0 };
      p.restart({ crouchOut: 1 });
      const a = p.act('crouchOut');
      a.setLoop(THREE.LoopOnce);
      a.clampWhenFinished = true;
      a.reset();
      a.setEffectiveTimeScale(a.getClip().duration / 1.25);
    }
    return false;
  }
  /** Landing on bent knees, a roll, a stumble, a vault or a climb; and a bump that makes somebody stagger. Tilts the body, and says which movements to mix. */
  moves(p, l, o, mix, dt) {
    if (l.getup) return { crouchOut: 1 };
    const mv = o.move,
      r = o.reel;
    if (r && r.t < r.len) {
      // pushed: lean the way the push went, and take a step or two
      const u = r.t / r.len,
        d = Math.hypot(r.x, r.z) || 1,
        lean = Math.sin(Math.PI * Math.min(1, u * 1.4)) * (r.kind === 'shove' ? .34 : r.kind === 'bump' ? .18 : .07);
      p.root.quaternion.setFromAxisAngle(P3.set(r.z / d, 0, -r.x / d), lean).multiply(Q.setFromAxisAngle(Y, l.a));
      return r.kind === 'brush' ? mix : { walk: .6, idle: .4 };
    }
    if (!mv) return mix;
    const u = Math.min(1, mv.t / (mv.len || 1)),
      bump = Math.sin(Math.PI * u),
      base = { ...mix };
    if (mv.kind === 'knees') {
      const k = bump * Math.min(.75, .35 + mv.len * .5);
      for (const n of Object.keys(base)) base[n] *= 1 - k;
      base.crouch = k;
      return base;
    }
    if (mv.kind === 'roll') {
      const x = u * Math.PI * 2,
        c = .45,
        a = l.a;
      p.root.rotation.x = x;
      p.root.position.x -= c * Math.sin(x) * Math.sin(a);
      p.root.position.y += c - c * Math.cos(x);
      p.root.position.z -= c * Math.sin(x) * Math.cos(a);
      return { crouch: 1 };
    }
    if (mv.kind === 'stumble') {
      p.root.rotation.x = .32 * bump;
      return { run: .7 * (1 - u) + .1, idle: .3 * u };
    }
    if (mv.kind === 'vault') {
      p.root.rotation.z = .45 * bump;
      p.root.rotation.x = .15 * bump;
      return { run: .5, crouch: .5 * bump };
    }
    if (mv.kind === 'climb') {
      p.root.rotation.x = .3 * bump;
      return { crouch: .7 * bump, idle: 1 - .7 * bump };
    }
    return mix;
  }
  /** A hand on the thing you vault, both on the ledge you climb. */
  hands(p, l, o) {
    const mv = o.move;
    if (!mv || (mv.kind !== 'vault' && mv.kind !== 'climb')) return;
    const u = mv.t / mv.len;
    if (u > .75) return;
    p.root.updateMatrixWorld(true);
    const g = groundAt(l.x, l.z),
      d = Math.hypot(mv.to.x - mv.from.x, mv.to.z - mv.from.z) || 1,
      fx = (mv.to.x - mv.from.x) / d,
      fz = (mv.to.z - mv.from.z) / d;
    const at =
        mv.kind === 'vault' ? mv.from.x + (fx * d * ((mv.over?.[0] ?? .3) + (mv.over?.[1] ?? .7))) / 2 : mv.to.x - fx * .2,
      az = mv.kind === 'vault' ? mv.from.z + (fz * d * ((mv.over?.[0] ?? .3) + (mv.over?.[1] ?? .7))) / 2 : mv.to.z - fz * .2,
      w = Math.min(1, (.75 - u) * 5);
    for (const [arm, side] of mv.kind === 'vault'
      ? [['armL', .12]]
      : [
          ['armL', .22],
          ['armR', -.22],
        ])
      p.reach(arm, P2.set(at + fz * side, g + mv.top - .02, az - fx * side), P3.set(0, 1, 0), w);
  }

  /** Down on one knee, hands busy with something on the ground. `k` runs from 0 to 1. */
  kneel(p, l, k, now) {
    p.root.position.y -= .4 * k;
    p.spine?.quaternion.multiply(Q.setFromAxisAngle(Z, .55 * k));
    p.root.updateMatrixWorld(true);
    const at = (x, y, z) =>
        P2.set(x, y, z)
          .applyAxisAngle(Y, l.a)
          .add(P1.set(l.x, l.y, l.z)),
      ahead = P3.set(0, 0, 1).applyAxisAngle(Y, l.a).clone(),
      out = (s) => P3.set(s, .3, -.4).applyAxisAngle(Y, l.a);
    p.reach('legL', at(.13, .09, .22), ahead);
    p.reach('legR', at(-.13, .12, -.42), ahead);
    if (k > .5) {
      const t = now * 3.1;
      p.reach(
        'armL',
        at(.14 + Math.sin(t) * .09, .3 + Math.max(0, Math.sin(t * 1.3)) * .12, .56 + Math.cos(t) * .06),
        out(1),
      );
      p.reach(
        'armR',
        at(-.12 + Math.sin(t * .8 + 2) * .1, .28 + Math.max(0, Math.sin(t * 1.1 + 3)) * .14, .6 + Math.sin(t * .9) * .07),
        out(-1),
      );
    }
  }
  /** Sat on a chair, a stool or a bench: the hips just above its seat, the feet on the floor in front. */
  perch(p, sp) {
    if (!p) return;
    p.root.updateMatrixWorld(true);
    p.hips.getWorldPosition(P2);
    const sa = Math.sin(sp.a),
      ca = Math.cos(sp.a),
      y = .14 + sp.top + .1;
    p.root.position.x += sp.x - sa * .06 - P2.x;
    p.root.position.z += sp.z - ca * .06 - P2.z;
    p.root.position.y += y - P2.y;
    p.root.updateMatrixWorld(true);
    const foot = Math.min(.5, .2 + sp.top * .5),
      up = P3.set(sa * .25, 1, ca * .25).normalize();
    for (const [leg, o] of [
      ['legL', .13],
      ['legR', -.13],
    ])
      p.reach(leg, P2.set(sp.x + sa * foot + ca * o, .14 + .09, sp.z + ca * foot - sa * o), up, 1);
    for (const [arm, o] of [
      ['armL', .2],
      ['armR', -.2],
    ])
      p.reach(
        arm,
        P2.set(sp.x + sa * .3 + ca * o, y + .06, sp.z + ca * .3 - sa * o),
        P3.set(ca * Math.sign(o), -.4, -sa * Math.sign(o)),
        1,
      ); // hands on the knees
  }
  /** A barber at work: scissors and comb about the sitter's head, never quite still. */
  snip(b, sitter, now) {
    if (!b || !sitter) return;
    sitter.head.getWorldPosition(P1);
    const t = now * 5;
    b.reach(
      'armR',
      P2.set(P1.x + Math.sin(t) * .06, P1.y + .14 + Math.sin(t * 1.7) * .03, P1.z + Math.cos(t * .8) * .06),
      P3.set(0, -1, 0),
      1,
    );
    b.reach('armL', P2.set(P1.x - Math.sin(t * .6) * .05, P1.y + .1, P1.z + .08), P3.set(0, -1, 0), .8);
  }
  /** Puts somebody in a car seat, or part of the way there: `s` runs from 0, standing at `stand`, to 1, sitting. */
  seated(p, at, kind, side, s, stand, dt, now, { walk = 0, look = null, mouth = null, steer = true } = {}) {
    const K = KIND[kind],
      spot = (x, y, z, out) => out.set(x, y, z).applyMatrix4(at.M),
      hips = spot(K.seat[0] * side, K.seat[1], K.seat[2], P1);
    p.root.quaternion.setFromAxisAngle(Y, stand?.a ?? 0).slerp(Q4.setFromRotationMatrix(at.M), s);
    if (s > 0 && s < 1) p.root.quaternion.multiply(Q4.setFromAxisAngle(X, .5 * Math.sin(Math.PI * s)));
    p.pose({ sit: s, idle: (1 - s) * (1 - walk), walk: (1 - s) * walk }, walk * 1.5, dt, now, { look, mouth });
    if (stand) hips.lerp(P2.set(stand.x, stand.y + p.facts.hip, stand.z), 1 - s);
    p.root.position.set(0, 0, 0);
    p.hips.getWorldPosition(P2);
    p.root.position.copy(hips).sub(P2);
    p.root.updateMatrixWorld(true);
    const hold = ramp(s, .75, 1);
    if (hold <= 0) return;
    if (K.bike) {
      // astride: feet on the pegs, or round on the pedals; hands on the grips, turning with the bars
      const b = K.bike,
        crank = .17,
        cz = b.feet[2],
        cy = b.feet[1];
      for (const [leg, o, ph] of [
        ['legL', 1, 0],
        ['legR', -1, Math.PI],
      ]) {
        const t = (at.pedal ?? 0) + ph,
          foot = b.motor
            ? spot(b.feet[0] * o, b.feet[1] + .04, b.feet[2], P2)
            : spot(.1 * o, cy + Math.sin(t) * crank + .03, cz + Math.cos(t) * crank, P2);
        p.reach(leg, foot, P3.set(o * .25, .3, 1).transformDirection(at.M), hold);
      }
      if (steer)
        for (const [arm, o] of [
          ['armL', 1],
          ['armR', -1],
        ]) {
          const [bx, by, bz] = b.bars,
            t = at.steer ?? 0,
            pz = bz + .1,
            hx = bx * o * .92,
            hz = bz - pz;
          p.reach(
            arm,
            spot(hx * Math.cos(t) + hz * Math.sin(t), by + .02, pz - hx * Math.sin(t) + hz * Math.cos(t), P2),
            P3.set(o * .7, -1, -.3).transformDirection(at.M),
            hold,
          );
        }
      return;
    }
    const up = P3.set(0, 1, .25).transformDirection(at.M),
      x = K.seat[0] * side;
    for (const [leg, o] of [
      ['legL', .1],
      ['legR', -.1],
    ])
      p.reach(leg, spot(x + o, K.floor + .1, K.seat[2] + .62, P2), up, hold);
    if (steer)
      for (const [arm, o] of [
        ['armL', 1],
        ['armR', -1],
      ]) {
        const [wx, wy, wz, r] = K.wheel,
          t = at.steer * 1.3,
          c = Math.cos(t) * o,
          q = Math.sin(t) * o;
        p.reach(
          arm,
          spot(wx + c * r, wy + q * r * .85 + .03, wz - .05 - q * r * .4, P2),
          P3.set(o * .6, -1, -.2).transformDirection(at.M),
          hold,
        );
      }
  }
  /** The passers-by nearest the camera, as many as the picture settings allow; in a room with you, at its free seats. */
  walkers(game, dt, now, camera) {
    const s = game.state,
      list = s.walkers ?? [],
      you = s.player,
      room = you.room,
      base = this.list.length + 12,
      cx = camera.position.x,
      cz = camera.position.z;
    const inRoom = room ? list.filter((w) => w.inside && w.goal === room) : [],
      seats = room ? [...(ROOMS[room]?.seats ?? [])].reverse() : [];
    const spot = new Map(inRoom.slice(0, Math.max(0, seats.length - 3)).map((w, j) => [w.id, { ...seats[j], sit: true }]));
    const show = list
      .filter((w) => spot.has(w.id) || (!w.inside && Math.hypot(w.x - cx, w.z - cz) < this.q.crowd * 1.6 + 30))
      .sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))
      .slice(0, this.cap);
    const on = new Set(show.map((w) => w.id));
    for (const [id, e] of this.passers)
      if (!on.has(id)) {
        e.p.show(-1);
        this.last[e.i].off = true;
      }
    show.forEach((w) => {
      if (!this.assets.people[w.model]) return;
      let e = this.passers.get(w.id);
      if (!e) {
        const k = +w.id.slice(1);
        e = { i: base + k, p: new Person(w.model, 90 + k, this.assets, this.q, null) };
        e.p.root.traverse((o) => {
          o.castShadow = false;
        });
        this.scene.add(e.p.root);
        this.passers.set(w.id, e);
        this.last[e.i] = { x: w.x, z: w.z, a: w.a, s: 0, off: true };
      }
      const k = +w.id.slice(1),
        sp = spot.get(w.id) ?? (w.sit ? { ...w.sit, top: .36, sit: true } : null),
        talking = w.chat > 0 && w.with;
      const want = sp
        ? { sit: 1 }
        : talking
          ? { [Math.floor(now / 3 + k) % 2 ? speaking('warm', k, false) : listening(null, k, now)]: 1 }
          : w.stare > 0 || w.flee > 0
            ? { angry: 1 }
            : { [idling(k, now)]: 1 };
      const at = sp ? { x: sp.x, z: sp.z, a: sp.a } : w;
      this.place(e.p, e.i, at, dt, now, camera, { hide: false, down: w.down > 0, want, look: null, mouth: null, mood: null });
      if (sp) this.perch(e.p, sp);
    });
  }
  /** Drivers pulled from their cars: sat at the wheel, hauled out by the door, down on the street, then up and off. */
  motorists(game, dt, now, camera, cars, voices) {
    const s = game.state,
      list = s.motorists ?? [],
      base = this.list.length + 4;
    for (const [id, e] of this.extras)
      if (!list.some((m) => m.id === id)) {
        e.p.dispose();
        e.p.root.removeFromParent();
        this.extras.delete(id);
        delete this.last[e.i];
      }
    list.slice(0, 4).forEach((m) => {
      let e = this.extras.get(m.id);
      if (!e) {
        const used = new Set([...this.extras.values()].map((x) => x.i));
        let i = base;
        while (used.has(i)) i++;
        const id = CREW[m.look % CREW.length];
        e = { i, p: new Person(id, 70 + i, this.assets, this.q, new THREE.Color(HUES[(m.look >> 3) % HUES.length])) };
        e.p.root.traverse((o) => {
          o.castShadow = false;
        });
        this.scene.add(e.p.root);
        this.extras.set(m.id, e);
        this.last[i] = { x: m.x, z: m.z, a: m.a, s: 0, off: true };
      }
      const p = e.p,
        l = this.last[e.i],
        n = s.cars.findIndex((c) => c.id === m.car),
        at = n >= 0 ? cars.at[n] : null,
        kind = m.kind;
      if (m.phase === 'wait' || m.phase === 'pulled') {
        if (!at) return p.show(-1);
        const far = Math.hypot(at.x - camera.position.x, at.z - camera.position.z);
        if (far > 60) return p.show(-1);
        p.show(far < 12 ? 0 : 1);
        const f = m.phase === 'wait' ? 0 : Math.min(1, m.t / PULL_TIME),
          sit = 1 - ramp(f, .15, .75),
          stand = { x: m.x, z: m.z, a: m.a + Math.PI * (1 - ramp(f, .5, 1)) * .5, y: groundAt(m.x, m.z) };
        this.seated(p, at, kind, 1, sit, stand, dt, now, { steer: f === 0, mouth: voices?.mouth(m.voice) ?? null });
        if (f > 0 && f < .9)
          p.reach(
            m.side > 0 ? 'armL' : 'armR',
            P2.set(m.side * 1.1, 1.0, KIND[kind].seat[2] - .2).applyMatrix4(at.M),
            P3.set(0, -1, 0),
            Math.sin(Math.PI * f) * .8,
          ); // a hand on the door frame, holding on
        Object.assign(l, { x: m.x, z: m.z, a: m.a, y: groundAt(m.x, m.z), off: false });
        return;
      }
      const mood = m.phase === 'shout' ? { angry: 1 } : m.phase === 'report' ? { idle: 1 } : { idle: 1 };
      this.place(p, e.i, m, dt, now, camera, {
        hide: false,
        down: m.down > 0,
        want: mood,
        look: m.phase === 'shout' ? Math.atan2(s.player.x - m.x, s.player.z - m.z) : null,
        mouth: voices?.mouth(m.voice) ?? null,
        mood: m.phase === 'shout' ? 'cold' : null,
      });
    });
  }
  /** Getting in, riding and getting out. Returns true while a car has this person. */
  board(p, i, o, id, side, cars, game, dt, now, camera, talk) {
    const l = this.last[i],
      list = game.state.cars;
    if (id && l.car !== id) {
      l.trip = { in: true, t: l.off ? 9 : 0, x: l.x, z: l.z, a: l.a, side: o.board?.side ?? side };
      l.car = id;
    } else if (!id && l.car) {
      if (o.move) {
        const n = list.findIndex((c) => c.id === l.car);
        this.flap = { n, side, t: 0 };
        l.trip = null;
        l.car = null;
        Object.assign(l, { x: o.x, z: o.z, a: o.a, y: groundAt(o.x, o.z) + (o.h ?? 0), s: 0, off: false });
        return false;
      } // jumped from a moving car: the door swings, no walk round
      l.trip = { in: false, t: 0, car: l.car, side: o.board?.side ?? side };
      l.car = null;
    }
    if (this.flap && this.flap.t < 1.2) {
      this.flap.t += dt;
      if (cars.at[this.flap.n]) cars.hold(this.flap.n, this.flap.side, Math.max(0, 1 - Math.max(0, this.flap.t - .35) * 1.4));
    }
    const trip = l.trip;
    if (!trip) return false;
    const n = list.findIndex((c) => c.id === (l.car ?? trip.car)),
      at = cars.at[n];
    if (!at) {
      l.trip = null;
      return false;
    }
    const kind = kindOf(list[n]),
      K = KIND[kind],
      yaw = at.a,
      hw = K.bike ? .62 : .98 + (kind === 'van' ? .2 : 0);
    const walked = trip.in ? 0 : Math.hypot(o.x - (trip.ox ??= o.x), o.z - (trip.oz ??= o.z));
    trip.t += dt * (trip.in ? (Math.abs(at.v) > 1.5 ? 2.4 : 1) : walked > .5 ? 2.6 : 1);
    // The player's way in and out keeps the rules' time (core board()): the walk to the door, then the door, the seat, the door again.
    const b = o === game.state.player ? o.board : undefined,
      f =
        b === undefined
          ? trip.t / (trip.in ? 1.5 : 1.1)
          : !b
            ? 1
            : b.out
              ? b.t / b.len
              : b.t < b.walk
                ? (.36 * b.t) / b.walk
                : b.pull
                  ? b.t - b.walk < b.pull
                    ? .36 + .07 * ramp(b.t - b.walk, 0, .4)
                    : .43 + (.57 * (b.t - b.walk - b.pull)) / (b.len - b.walk - b.pull)
                  : .36 + (.64 * (b.t - b.walk)) / (b.len - b.walk);
    /* someone at the wheel: the door held open while they are hauled out */ if (
      !trip.in &&
      (f >= 1 || Math.hypot(o.x - at.x, o.z - at.z) > 6)
    ) {
      l.trip = null;
      Object.assign(l, { x: o.x, z: o.z, a: f >= 1 ? l.a : o.a, y: groundAt(o.x, o.z), s: 0, off: false });
      return false;
    }
    const by = trip.side ?? side,
      door = P1.set(hw * by, 0, K.seat[2] - .12).applyMatrix4(at.M),
      dx = door.x,
      dz = door.z,
      face = yaw - by * 1.1;
    let s = 1,
      walk = 0,
      stand = null;
    const across = side > 0 && by < 0,
      seat = across ? (trip.in ? -1 + 2 * ramp(f, .72, .9) : 1 - 2 * ramp(f, .04, .2)) : side; // in by the passenger's door: over to the wheel once sat
    if (f < 1) {
      if (trip.in) {
        const g = ramp(f, 0, .36);
        s = across ? ramp(f, .4, .7) : ramp(f, .4, .82);
        walk = f < .34 ? Math.min(1, Math.hypot(trip.x - dx, trip.z - dz)) : 0;
        stand = {
          x: trip.x + (dx - trip.x) * g,
          z: trip.z + (dz - trip.z) * g,
          a: trip.a + turnTo(trip.a, face) * ramp(f, .04, .3),
        };
        cars.hold(n, by, ramp(f, .3, .44) * (1 - ramp(f, .84, 1)));
      } else {
        const g = ramp(f, .5, 1);
        s = 1 - ramp(f, .12, .56);
        walk = f > .55 ? .8 : 0;
        stand = {
          x: dx + (o.x - dx) * g,
          z: dz + (o.z - dz) * g,
          a: yaw + side * .5 + turnTo(yaw + side * .5, o.a) * ramp(f, .75, 1),
        };
        cars.hold(n, by, ramp(f, 0, .16) * (1 - ramp(f, .72, 1)));
      }
      stand.y = groundAt(stand.x, stand.z);
      l.a = stand.a;
    }
    l.x = stand ? stand.x : at.x;
    l.z = stand ? stand.z : at.z;
    l.off = false;
    l.s = 0;
    if (!p) return true;
    const far = Math.hypot(at.x - camera.position.x, at.z - camera.position.z);
    if (far > 70) {
      p.show(-1);
      return true;
    }
    p.show(far < this.q.crowd * .14 + 2 ? 0 : far < 24 ? 1 : 2);
    this.seated(p, at, kind, seat, s, stand, dt, now, { walk, steer: seat > .95, ...talk });
    const hauling = b?.pull && b.t > b.walk && b.t < b.walk + b.pull ? Math.sin((Math.PI * (b.t - b.walk)) / b.pull) : 0; // both hands in at the door, pulling the driver out
    if (hauling > 0 && stand)
      for (const [arm, o] of [
        ['armL', .18],
        ['armR', -.18],
      ])
        p.reach(
          arm,
          P2.set(by * (hw - .35 + .3 * (1 - hauling)), K.floor + .95, K.seat[2] + o).applyMatrix4(at.M),
          P3.set(0, -1, 0),
          hauling,
        );
    const grab = trip.in && !hauling ? ramp(f, .26, .33) * (1 - ramp(f, .44, .5)) : 0; // a hand to the handle before the door swings
    if (grab > 0 && stand)
      p.reach(
        by > 0 ? 'armR' : 'armL',
        P2.set(by * (hw + .02), K.floor + .98, K.seat[2] - .3).applyMatrix4(at.M),
        P3.set(0, -1, 0),
        grab,
      );
    return true;
  }

  update(game, dt, now, camera, cars) {
    const s = game.state,
      me = CAST.length,
      you = s.player,
      partner = game.talkingTo,
      voices = this.voices;
    this.frame++;
    this.coat = you.coat;
    if (this.list[me]) (this.outfit ??= new Outfit(this.list[me])).wear(you);
    CAST.forEach((c, i) => {
      const n = s.npcs[c.id],
        cutting = this.chair && roomSpot(s, c.id) && c.id === 'marlo',
        sp = cutting ? ROOMS.tailor.barber : roomSpot(s, c.id),
        at = sp ?? n,
        mine = partner === c.id,
        chat = n.chat > 0;
      let want = { [idling(i, now)]: 1 },
        look = null;
      const pal = this.facing.get(c.id),
        to = pal && s.npcs[pal]; // talking with a neighbour
      const mouth = voices?.mouth(c.id) ?? null,
        say = mouth && speaking(mouth.feel, mouth.turn + i, c.warden);
      if (mine) {
        want = { [say ?? listening(this.temper, i, now)]: 1 };
        look = Math.atan2(you.x - at.x, you.z - at.z);
      } else if (this.wave?.id === c.id && now < this.wave.until) want = { wave: 1 };
      else if (mouth) want = { [say]: 1 };
      else if (n.alarm > 0) want = { angry: 1 };
      else if (chat || pal) want = { [listening(to && voices?.mouth(pal)?.feel, i, now)]: 1 };
      const still = this.last[i].still ?? 0,
        habit = c.warden ? null : [null, 'paper', 'drink', null][(i * 5 + Math.floor(now / 50)) % 4],
        busy = habit && !mine && !mouth && !chat && !pal && !(n.alarm > 0) && still > 2.5;
      if (busy) want = { [habit]: 1 };
      this.list[i]?.give(busy ? habit : null); // something to do while standing about
      if (to) look = Math.atan2(to.x - n.x, to.z - n.z);
      if (!mine && !chat && !pal && Math.hypot(you.x - at.x, you.z - at.z) < 4.5 && !you.car) {
        const a = Math.atan2(you.x - at.x, you.z - at.z);
        if (Math.abs(turnTo(n.a, a)) < 1.4) look = a;
      } // a passing glance
      if (
        this.board(this.list[i], i, n, n.inside ? null : n.riding, -1, cars, game, dt, now, camera, {
          mouth,
          look: n.riding && Math.floor(now / 6) % 3 === 0 ? this.last[i].a + .9 : null,
        })
      )
        return;
      if (sp) {
        this.place(this.list[i], i, { x: sp.x, z: sp.z, a: sp.sit ? sp.a : (look ?? sp.a) }, dt, now, camera, {
          hide: false,
          down: false,
          want: sp.sit ? { sit: 1 } : want,
          look,
          mouth,
          mood: mine ? this.temper : null,
        });
        if (sp.sit) this.perch(this.list[i], sp);
        if (cutting) this.snip(this.list[i], this.list[me], now);
        return;
      } // in the room you are in: at the counter or in a seat
      this.place(this.list[i], i, to ? { x: n.x, z: n.z, a: look } : n, dt, now, camera, {
        hide: n.inside,
        down: n.down > 0,
        want,
        look,
        mouth,
        mood: mine ? this.temper : null,
      });
    });
    s.traffic.forEach((c, k) => {
      const p = this.crew[k % this.crew.length],
        at = cars.at[s.cars.length + k];
      if (!at) return p.show(-1);
      const far = Math.hypot(at.x - camera.position.x, at.z - camera.position.z);
      if (far > 48) return p.show(-1);
      p.show(far < 12 ? 1 : 2);
      this.seated(p, at, kindOf(c), 1, 1, null, dt, now);
    });
    this.motorists(game, dt, now, camera, cars, voices);
    this.walkers(game, dt, now, camera);
    const serving = you.room && !SHUT.has(you.room) ? handIn(you.room) : null;
    for (const [id, h] of Object.entries(this.servers))
      if (h && id !== serving) {
        h.p.show(-1);
        h.at.off = true;
      }
    const hand = serving && this.handFor(serving);
    if (hand) {
      const k = hand.p,
        cutting = this.chair && ROOMS[you.room].barber,
        sp = cutting || ROOMS[you.room].staff;
      {
        const i = this.list.length,
          m = voices?.mouth(serving) ?? null;
        this.last[i] = hand.at;
        this.place(k, i, { x: sp.x, z: sp.z, a: cutting ? sp.a : Math.atan2(you.x - sp.x, you.z - sp.z) }, dt, now, camera, {
          hide: false,
          down: false,
          want: m ? { [speaking(m.feel, m.turn)]: 1 } : { idle: 1 },
          mouth: m,
        });
      }
    }
    const mine = voices?.mouth('you') ?? null;
    if (this.board(this.list[me], me, you, you.car, 1, cars, game, dt, now, camera, { mouth: mine })) return;
    this.list[me]?.give(you.cargo ? 'parcel' : null);
    const other = partner && s.npcs[partner];
    if (this.list[me]) {
      const b = this.list[me];
      b.stoop += ((this.work && !you.hidden ? 1 : 0) - b.stoop) * Math.min(1, dt * 5);
    }
    const mineNow = this.work?.to ? { ...you, a: Math.atan2(this.work.to.x - you.x, this.work.to.z - you.z) } : you;
    this.place(this.list[me], me, mineNow, dt, now, camera, {
      hide: you.hidden,
      down: false,
      want: other
        ? { [mine ? speaking(mine.feel, mine.turn) : listening(voices?.mouth(partner)?.feel, me, now)]: 1 }
        : you.cargo
          ? { hold: 1 }
          : { idle: 1 },
      mouth: mine,
      look: other ? Math.atan2((roomSpot(s, partner) ?? other).x - you.x, (roomSpot(s, partner) ?? other).z - you.z) : null,
    });
    if (you.sitting && this.list[me] && !you.car) {
      const b = you.sitting.bench;
      this.place(this.list[me], me, { x: b.x, z: b.z, a: b.a }, dt, now, camera, {
        hide: false,
        down: false,
        want: { sit: 1 },
        mouth: mine,
      });
      this.perch(this.list[me], b);
    } // on a street bench
    if (this.chair && this.list[me] && !you.car) {
      this.place(this.list[me], me, { x: this.chair.x, z: this.chair.z, a: this.chair.a }, dt, now, camera, {
        hide: false,
        down: false,
        want: { sit: 1 },
        mouth: mine,
      });
      this.perch(this.list[me], this.chair);
    } // in the barber's chair
  }
}
