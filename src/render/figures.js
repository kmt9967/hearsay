// The people of the town: Microsoft Rocketbox bodies (MIT licence) on one shared set of recorded movements.
// Who walks, talks, listens, sits or lies down comes from the game; this file only shows it.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAST } from '../core/cast.js';
import { PITCH } from '../core/city.js';
import { grounded } from './materials.js';
import { CLIPS, ONCE, idling, listening, speaking } from './clips.js';
import { hipsAt } from './bus.js';
import { PACE, RISE as UP, aboard, progress } from '../core/bus.js';
import { KIND, kindOf } from './motors.js';
import { CUE, TABLE } from '../core/pool.js';
import { STOOL, playing, tuneOf } from '../core/tunes.js';
import { LEO, pianist } from '../core/pianist.js';
import { shotCue } from './pool.js';

export const COAT = { grey: '#5f6268', red: '#a32420', navy: '#22386b', mustard: '#b98220', green: '#2c6140' };
const M1 = new THREE.Matrix4(),
  M2 = new THREE.Matrix4(),
  [G1, G2, G3, G4, G5, G6] = Array.from({ length: 6 }, () => new THREE.Vector3()),
  H1 = new THREE.Vector3(),
  H2 = new THREE.Vector3(),
  P1 = new THREE.Vector3(),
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
  iris: ['x9', '#e4ebe6'],
  ned: ['x5', '#4a5a78'],
  pip: ['x7', '#b0382c'],
  teddy: ['x2', '#8a5a3c'],
  leo: ['x2', '#0d0d12'],
  orla: ['tansy', null, ['#a9cbe0', '#6a4a34']],
}; /* the third: a white uniform's dress, dyed under its apron, and the hair */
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
// Gaits from slowest to fastest: the two either side of somebody's speed are mixed, in step. Hurt, they limp or hobble instead.
const LADDER = ['slow', 'walk', 'jog', 'run', 'sprint'],
  HURT = ['limp', 'hobble'],
  GAIT = new Set([...LADDER, ...HURT, 'fast', 'stroll']);
const SIT = .9,
  RISE = .6,
  IDS = [...CAST.map((p) => p.id), 'you'],
  EASE = 7,
  turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

import { groundAt } from '../core/city.js';
import { inBay } from '../core/bay.js';
import { heave, swimming } from './bathing.js';
import { level as floor } from '../core/decks.js';
import { Ragdoll } from './ragdoll.js';
import { stepAt } from '../core/steps.js';
import { homeAt } from '../core/homes.js';
import { ROOMS, roomSpot, viewed } from '../core/rooms.js';
import { HANDS } from '../core/counter.js';
import { onDuty } from '../core/indoors.js';
import { wayAbout } from '../core/shops.js';
import { DOORS, isOpen, route } from '../core/city.js';
import { atSite } from '../core/crew.js';
import { brolly } from '../core/walkers.js';
import { brollyUp } from '../core/puddles.js';
import { dice } from '../core/roads.js';
import { Outfit } from './outfit.js';
import { PULL_TIME } from '../core/motorists.js';
import { PUMPS, capAt } from '../core/fuel.js';
import { SPOUT, canParts, hookOf, nozzleParts } from './pumps.js';
import { roomAt } from '../core/city.js';
import { DOOR, TIME, spotAt, skirt } from '../core/doors.js';
import { HANDLING } from '../core/fleet.js';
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
  m.userData.scalp = { value: 0 };
  m.userData.hairTint = { value: new THREE.Vector4(1, 1, 1, 0) };
  if (coat) m.userData.coat.value.set(coat.r, coat.g, coat.b, 1);
  grounded(m, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.uniforms.uCoat = m.userData.coat;
    s.uniforms.uCloth = m.userData.cloth;
    s.uniforms.uShirt = m.userData.shirt;
    s.uniforms.uLegs = m.userData.legs;
    s.uniforms.uShoes = m.userData.shoes;
    s.uniforms.uCards = m.userData.cards;
    s.uniforms.uScalp = m.userData.scalp;
    s.uniforms.uHairTint = m.userData.hairTint;
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRest; uniform vec4 uCoat, uShirt, uLegs, uShoes, uHairTint; uniform float uCloth, uCards, uScalp; float cloth = 0., scalp = 0.;',
      )
      .replace(
        '#include <map_fragment>',
        `
        vec4 tx = texture2D(map, vMapUv); bool loose = vMapUv.x > .5714 && vMapUv.y > .75; cloth = loose ? 0. : tx.a;   // loose hair sits in its own corner of the picture
        float weave = dot(tx.rgb, vec3(.2126, .7152, .0722)) / uCloth; diffuseColor.rgb = mix(tx.rgb, uCoat.rgb * (.22 + .78 * min(weave, 2.4)), cloth * uCoat.a); diffuseColor.a = loose ? tx.a * uCards : 1.;
        /* the player's other clothes, each in its own part of the picture (only the player's model has them set) */
        float lum = dot(tx.rgb, vec3(.2126, .7152, .0722)); vec2 q = vMapUv; bool body = cloth < .5 && q.x < .5714;
        if (uLegs.a > 0. && body && (uLegs.a > 1.5 ? q.y > .515 && (q.x < .17 || q.x > .402) : q.y < .43 && (q.x < .165 || q.x > .41))) diffuseColor.rgb = uLegs.rgb * (.25 + .75 * min(lum / .2, 2.4));
        if (uShirt.a > 1.5 && q.x < .5714 && q.y < .604) { float most = max(tx.r, max(tx.g, tx.b)); diffuseColor.rgb = mix(diffuseColor.rgb, uShirt.rgb * lum * 1.15, smoothstep(.74, .86, min(tx.r, min(tx.g, tx.b)) / max(most, .001)) * smoothstep(.08, .16, lum)); }      // white linen above the apron, dyed (the nurse)
        if (uShirt.a > 1.5 && q.x > .5714 && q.y < .42) diffuseColor.rgb = mix(diffuseColor.rgb, uHairTint.rgb * (.3 + 9. * lum), 1. - smoothstep(.045, .09, lum));
        if (uShirt.a > 0. && uShirt.a < 1.5 && body && q.y > .4 && q.y < .81 && q.x > .17 && q.x < .41) diffuseColor.rgb = uShirt.rgb * (.25 + .75 * min(lum / .222, 2.4));
        if (uShoes.a > 0. && body && q.y > .81 && q.x > .17 && q.x < .41) diffuseColor.rgb = uShoes.rgb * (.3 + .7 * min(lum / .143, 2.4));
        if (uHairTint.a > 0. && loose) diffuseColor.rgb = uHairTint.rgb * (.35 + .65 * min(lum / .06, 3.));
        /* hair painted on the scalp of the player's model: dark, in the head's part of the picture, above the forehead, or behind the temples and clear of the ears */
        if (uScalp > 0. && !loose && q.x > .5714) scalp = (1. - smoothstep(.03, .09, lum)) * max(smoothstep(.925, .94, vRest.y), (1. - smoothstep(.058, .072, vRest.z)) * smoothstep(.765, .785, vRest.y) * (1. - step(.0885, abs(vRest.x)) * step(vRest.y, .9)));
        if (uHairTint.a > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, uHairTint.rgb * (.5 + .35 * min(lum / .025, 1.6)), scalp);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = vMapUv.x > .5714 ? (loose ? .86 : mix(.56, .96, scalp)) : mix(.74, .9, cloth);',
      );
  });
  return m;
}

/** The same person as their shadow sees them. In the picture alpha means cloth, except for loose hair, where it is the outline: read as an outline everywhere, trousers, hands and faces threw no shadow. */
function shadowed(m) {
  const d = new THREE.MeshDepthMaterial();
  d.customProgramCacheKey = () => 'person';
  d.onBeforeCompile = (s) => {
    s.uniforms.uCards = m.userData.cards;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCards;')
      .replace(
        '#include <map_fragment>',
        'diffuseColor.a = vMapUv.x > .5714 && vMapUv.y > .75 ? texture2D(map, vMapUv).a * uCards : 1.;',
      );
  };
  return d;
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
/** One of each thing people carry, for the loading screen to build their shaders before anyone picks one up. */
export const carried = () =>
  ['paper', 'drink', 'parcel', 'basket', 'bite', 'fork', 'torch', 'bucket', 'shovel', 'umbrella0'].map(thing);
const CLOTHS = ['#23272b', '#6f2c2a', '#27405a', '#2f4a3a', '#8a7a4c', '#3a3346'];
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
    if (kind === 'basket') {
      add(new THREE.CylinderGeometry(.009, .009, .3, 8).rotateX(Math.PI / 2), '#8a2a22', .085, .03, 0);
      for (const z of [-.15, .15]) add(new THREE.BoxGeometry(.17, .014, .014), '#8a2a22', .165, .03, z);
      for (const y of [-.12, .18]) add(new THREE.BoxGeometry(.17, .008, .4), '#b8443a', .335, y, 0);
      for (const z of [-.2, .2]) add(new THREE.BoxGeometry(.17, .3, .008), '#b8443a', .335, .03, z);
      add(new THREE.BoxGeometry(.008, .3, .4), '#a83c32', .42, .03, 0);
      for (const [y, z, c] of [
        [-.03, -.1, '#d8b03a'],
        [.08, .02, '#f0ece0'],
        [-.04, .1, '#5a8a4a'],
        [.1, -.11, '#c86a3a'],
      ])
        add(new THREE.BoxGeometry(.13, .09, .1), c, .33, y, z);
    }
    if (kind === 'torch') {
      add(new THREE.CylinderGeometry(.016, .016, .15, 10).rotateX(Math.PI / 2), '#2c3034', .085, .035, .01);
      add(new THREE.CylinderGeometry(.03, .018, .05, 12).rotateX(Math.PI / 2), '#8a2a22', .085, .035, .1);
      add(new THREE.CylinderGeometry(.026, .026, .006, 12).rotateX(Math.PI / 2), '#fff2c8', .085, .035, .126);
    }
    if (kind === 'bite') {
      add(new THREE.BoxGeometry(.09, .05, .06), '#c89a58', .1, .04, 0);
      add(new THREE.BoxGeometry(.05, .054, .064), '#efe8d8', .075, .04, 0);
    }
    if (kind === 'fork') {
      add(new THREE.CylinderGeometry(.005, .004, .15, 6).rotateZ(Math.PI / 2), '#c9ccca', .125, .022, .018);
      add(new THREE.BoxGeometry(.045, .004, .02), '#c9ccca', .215, .022, .018);
    }
    if (kind === 'bucket') {
      add(new THREE.CylinderGeometry(.13, .1, .24, 14, 1, true).rotateZ(Math.PI / 2), '#3c4144', .34, .03, 0);
      add(new THREE.CylinderGeometry(.125, .125, .01, 14).rotateZ(Math.PI / 2), '#a39d92', .25, .03, 0);
      add(new THREE.CylinderGeometry(.1, .1, .01, 14).rotateZ(Math.PI / 2), '#34383a', .46, .03, 0);
      add(
        new THREE.TorusGeometry(.13, .005, 6, 14, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2),
        '#8d9296',
        .215,
        .03,
        0,
      );
    }
    if (kind === 'shovel') {
      add(new THREE.CylinderGeometry(.015, .017, 1.05, 8).rotateZ(Math.PI / 2), '#b08a56', .16, .03, 0);
      add(new THREE.CylinderGeometry(.013, .013, .13, 8).rotateX(Math.PI / 2), '#2f3234', -.37, .03, 0);
      add(new THREE.BoxGeometry(.3, .012, .22), '#7d8588', .82, .025, 0);
      add(new THREE.BoxGeometry(.05, .03, .06), '#5f676a', .67, .03, 0);
    }
    if (kind.startsWith('umbrella')) {
      add(
        new THREE.SphereGeometry(.64, 8, 4, 0, Math.PI * 2, 0, .95).toNonIndexed().rotateX(Math.PI / 2),
        CLOTHS[+kind.slice(8)],
        .085,
        .035,
        .3,
      ).geometry.computeVertexNormals();
      add(new THREE.CylinderGeometry(.007, .007, 1.1, 6).rotateX(Math.PI / 2), '#8d9296', .085, .035, .43);
      add(new THREE.CylinderGeometry(.014, .014, .16, 8).rotateX(Math.PI / 2), '#5a3f2a', .085, .035, -.03);
    } /* the canopy first: it folds */
    if (kind === 'nozzle') nozzleParts(add);
    if (kind === 'can') canParts(add);
    THINGS[kind] = g;
  }
  return THINGS[kind].clone();
}

/** Passers-by share ten bodies: the first of each wears what it came in, the rest have a top and trousers of their own, always the same ones. */
const TOPS = [
    '#7d2f2b',
    '#2f4a63',
    '#c9c2b0',
    '#4c5a3c',
    '#8a6a3a',
    '#33363c',
    '#5d7f8c',
    '#a4553a',
    '#6a4a62',
    '#d8d5cc',
    '#2f5a50',
    '#b08d3e',
    '#8f8f8c',
    '#39425e',
  ],
  TROUSERS = ['#2e3440', '#4a4032', '#5a5a56', '#3c4a5e', '#6d6048', '#262628'];
const PLAIN = [
  '#c2baa6',
  '#8b8b86',
  '#647d88',
  '#5a6350',
  '#454c60',
  '#766a52',
  '#3c3f45',
]; /* for a garment from neck to ankle */
const topOf = (k, model, cloth) => {
  const L = model === 'x5' ? PLAIN : TOPS;
  return k >= 10 && cloth ? faded(L[(k * 5 + ((k / 10) | 0) * 3) % L.length]) : null;
};
const LONG = new Set(['x2', 'x3', 'x4', 'x6', 'x7', 'x8', 'x9']); /* the others wear shorts, or one long garment */
function dressed(p, k) {
  if (k < 10 || k % 5 === 1 || !LONG.has(p.id)) return;
  const c = new THREE.Color(TROUSERS[(k * 7 + ((k / 10) | 0)) % TROUSERS.length]);
  p.material.userData.legs.value.set(c.r, c.g, c.b, p.sex === 'f' ? 2 : 1);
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
    const depth = shadowed(this.material);
    this.levels = [];
    this.root.traverse((o) => {
      if (o.isSkinnedMesh) {
        o.material = this.material;
        o.customDepthMaterial = depth;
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
    // Sixty joints each: worked out only for somebody you see, or whose shadow you may (view.js says who is not).
    this.root.updateMatrixWorld = function (force) {
      if (!this.unseen) THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
    };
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
    a.lead = this.assets.paces[full].lead ?? 0;
    a.strides = this.assets.paces[full].strides ?? 1;
    return (this.acts[name] = a);
  }
  /** How much of each gait for a speed v, out of `go`. Some people walk briskly and some dawdle by nature. */
  gaits(go, v, hurt = false) {
    const L = hurt
        ? HURT
        : (this.ladder ??= LADDER.map((n) =>
            n === 'walk' && this.i % 4 === 1 ? 'fast' : n === 'slow' && this.i % 4 === 3 ? 'stroll' : n,
          )),
      P = L.map((n) => this.act(n).pace);
    if (v <= P[0]) return { [L[0]]: go };
    for (let k = 1; k < L.length; k++)
      if (v <= P[k]) {
        const w = (v - P[k - 1]) / (P[k] - P[k - 1]);
        return { [L[k - 1]]: go * (1 - w), [L[k]]: go * w };
      }
    return { [L.at(-1)]: go };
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
    let G = 0,
      gp = 0,
      gd = 0,
      lead = null;
    for (const [n, w] of Object.entries(this.weights)) {
      const a = this.act(n);
      a.enabled = w > 0;
      a.setEffectiveWeight(w / (sum || 1));
      if (w > 0 && GAIT.has(n)) {
        G += w;
        gp += w * a.pace;
        gd += (w * a.getClip().duration) / a.strides;
        if (!lead || w > lead.w) lead = { a, w };
      }
    }
    if (G > 0) {
      // one shared step: the mixed gaits take the same time over a stride, as long as the speed asks for, each at its own point of the stride
      const cycle = ((gd / G) * (gp / G)) / Math.max(v, .05),
        m = lead.a,
        md = m.getClip().duration / m.strides,
        phase = (((m.time / md - m.lead * m.strides) % 1) + 1) % 1; // a stride: some clips hold two
      for (const [n, w] of Object.entries(this.weights))
        if (w > 0 && GAIT.has(n)) {
          const a = this.acts[n],
            d = a.getClip().duration / a.strides;
          a.setEffectiveTimeScale(this.air ? .12 : Math.max(.5, Math.min(2, d / cycle)));
          if (a !== m) a.time = ((phase + a.lead * a.strides) % 1) * d;
        }
    }
    if (this.plain) {
      this.neck.quaternion.copy(this.plain[0]);
      this.head.quaternion.copy(this.plain[1]);
    }
    this.mixer.update(dt);
    this.plain = [this.neck.quaternion.clone(), this.head.quaternion.clone()];
    // Eyes follow whoever they talk to, mouths move with speech, and everyone blinks.
    const aim = !Number.isFinite(look) ? 0 : Math.max(-1, Math.min(1, look));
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
  /** Closes a hand round something (0 open, 1 closed). Either hand's palm faces its own +y, so fingers bend about z. The next pose opens it again. */
  fist(arm, w) {
    const f = ((this.fingers ??= {})[arm] ??= (() => {
      const out = [];
      this.limbs[arm][2].traverse((b) => {
        const m = b.name.match(/Finger(\d)(\d?)$/);
        if (!m) return;
        const sk = this.levels.find(Boolean).skeleton,
          at = (q) => M1.copy(sk.boneInverses[sk.bones.indexOf(q)]).invert();
        const up = at(b.parent).clone().invert();
        out.push([b, m[1] === '0', new THREE.Quaternion().setFromRotationMatrix(up.multiply(at(b)).extractRotation(up.clone()))]);
      });
      return out;
    })());
    for (const [b, thumb, rest] of f) b.quaternion.copy(rest).multiply(Q.setFromAxisAngle(Z, (thumb ? .25 : 1.25) * w));
  }
  /** Takes hold of a grip, a rim or a handle at `at`: fingers pointing along `way`, palm facing `palm` (world directions), elbow towards `pole`. */
  grasp(arm, at, way, palm, pole, w = 1) {
    if (w <= 0) return;
    const h = this.limbs[arm][2],
      x = G1.copy(way).normalize(),
      y = G2.copy(palm).addScaledVector(x, -palm.dot(x)).normalize(),
      z = G3.crossVectors(x, y);
    this.reach(arm, G4.copy(at).addScaledVector(x, -.085).addScaledVector(y, -.022), pole, w);
    h.parent.getWorldQuaternion(Q2).invert();
    Q3.setFromRotationMatrix(M2.makeBasis(x, y, z));
    h.quaternion.slerp(Q2.multiply(Q3), w);
    this.fist(arm, w);
    h.updateMatrixWorld(true);
  }
  /** From the head's joint to the top of the hair. */
  crown() {
    return (this.tall ??= (() => {
      const m = this.levels.find(Boolean),
        b = m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox),
        k = m.skeleton.bones.indexOf(this.head),
        rest = M1.copy(m.skeleton.boneInverses[k]).invert();
      return Math.max(.1, b.max.y - rest.elements[13]) * this.root.scale.y;
    })());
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
    this.thing.visible = this.levels.some((m) => m.visible);
    const cast = this.levels.find(Boolean).castShadow;
    this.thing.traverse((o) => {
      o.castShadow = cast;
    }); // whoever casts no shadow themselves must not leave a lone one of their cup or bucket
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
  /** A hard hat, made the first time it is wanted: hung from the head as the player's hats are (outfit.js). */
  helmet(on, color = '#e2b52c') {
    this.capped = on;
    if (!on) {
      if (this.hard) this.hard.visible = false;
      return;
    }
    if (!this.hard) {
      let mesh = null;
      this.root.traverse((o) => {
        if (!mesh && o.isSkinnedMesh) mesh = o;
      });
      const k = mesh.skeleton.bones.indexOf(this.head);
      mesh.geometry.computeBoundingBox();
      const top = mesh.geometry.boundingBox.max.y,
        g = (this.hard = new THREE.Group());
      g.matrixAutoUpdate = false;
      g.matrix.copy(mesh.skeleton.boneInverses[k]).multiply(mesh.bindMatrix);
      const mat = grounded(new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })),
        shell = new THREE.Group(),
        put = (geo, x, y, z) => {
          const m = new THREE.Mesh(geo, mat);
          m.position.set(x, y, z);
          shell.add(m);
        };
      put(new THREE.SphereGeometry(.0665, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .98, 1.2), 0, 0, 0);
      put(new THREE.CylinderGeometry(.071, .073, .006, 20).scale(1, 1, 1.2), 0, .001, 0);
      put(
        new THREE.CylinderGeometry(.052, .052, .006, 18, 1, false, -Math.PI / 2, Math.PI).scale(1.15, 1, 1),
        0,
        -.001,
        .058,
      );
      put(new THREE.BoxGeometry(.014, .008, .13), 0, .064, 0);
      shell.position.set(0, .885 * top, -.005 * top);
      shell.rotation.x = -.14;
      shell.scale.setScalar(top * 1.8);
      g.add(shell);
      this.head.add(g);
    }
    this.hard.visible = true;
  }
  casts(on) {
    if (this.casting === on) return;
    this.casting = on;
    for (const m of this.levels) if (m) m.castShadow = on;
    this.thing?.traverse((o) => {
      o.castShadow = on;
    });
  }
  show(level) {
    this.shown = level >= 0;
    this.levels.forEach((m, k) => {
      m.visible = k === level;
    });
    if (this.thing) this.thing.visible = level >= 0;
    if (this.hard) this.hard.visible = level >= 0 && this.capped;
  } /* what they hold and wear goes with them */
  dispose() {
    this.root.removeFromParent();
    this.mixer.stopAllAction();
    this.material.dispose();
    this.levels.forEach((m) => m.skeleton.dispose());
  }
}
const SHADE = new THREE.Matrix4(),
  C1 = new THREE.Quaternion(),
  C2 = new THREE.Quaternion(),
  Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  Q3 = new THREE.Quaternion(),
  Q4 = new THREE.Quaternion(),
  V = Array.from({ length: 9 }, () => new THREE.Vector3()),
  Y = new THREE.Vector3(0, 1, 0),
  X = new THREE.Vector3(1, 0, 0),
  Z = new THREE.Vector3(0, 0, 1);

/** A plain standing figure, for the sun only: the shadow of everybody but the few nearest you, all of them in one go. */
function dummy() {
  const g = [],
    put = (r, len, x, y, z = 0) => g.push(new THREE.CapsuleGeometry(r, len, 2, 6).translate(x, y, z));
  put(.075, .62, -.1, .42, .05);
  put(.075, .62, .1, .42, -.05);
  put(.17, .34, 0, 1.13);
  put(.05, .46, -.24, 1.1);
  put(.05, .46, .24, 1.1);
  put(.1, .08, 0, 1.6);
  const m = new THREE.InstancedMesh(
    mergeGeometries(g),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    40,
  );
  m.count = 0;
  m.castShadow = true;
  m.frustumCulled = false;
  return m;
}
const REAL = 4; // how many passers-by throw a shadow of their own shape

export class People {
  constructor(scene, assets, q) {
    if (q.shadow) {
      this.shade = dummy();
      this.shades = [this.shade];
      scene.add(this.shade);
    }
    this.held = [];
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
      28,
      Math.round(q.crowd / 2.2),
    ); /* strangers who step out of the traffic: drivers you pull from their cars */
    this.servers = {};
    this.handFor = (id) => {
      if (id in this.servers) return this.servers[id];
      const [model, cloth, linen] = HAND_LOOK[id];
      if (!assets.people[model]) return (this.servers[id] = null);
      const p = new Person(model, 60, assets, q, cloth && new THREE.Color(cloth));
      if (linen)
        for (const [n, hex] of [
          ['shirt', linen[0]],
          ['hairTint', linen[1]],
        ]) {
          const c = new THREE.Color(hex);
          p.material.userData[n].value.set(c.r, c.g, c.b, 2);
        }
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

  /** The apprentice or the nurse: at their own work while the one in charge is at the counter, and over there on foot when nobody is. */
  helper(h, r, needed, cutting, you, dt) {
    const to = cutting || (needed ? r.staff : r.aide),
      w = (h.way ??= {});
    if (h.at.off || (cutting && w.to !== cutting) || w.room !== r.id) {
      Object.assign(w, { room: r.id, x: to.x, z: to.z, a: to.a, to, path: [], t: 0 });
      h.at.off = true;
    }
    if (w.to !== to) {
      w.to = to;
      w.path = wayAbout(r, w, to) ?? [];
      w.path.push({ x: to.x, z: to.z });
      w.t = 0;
    }
    let left = 1.25 * dt;
    while (left > 0 && w.path.length) {
      const q = w.path[0],
        dx = q.x - w.x,
        dz = q.z - w.z,
        d = Math.hypot(dx, dz);
      if (d > .02) w.a = Math.atan2(dx, dz);
      if (d <= left) {
        w.x = q.x;
        w.z = q.z;
        w.path.shift();
        left -= d;
      } else {
        w.x += (dx / d) * left;
        w.z += (dz / d) * left;
        left = 0;
      }
    }
    const there = !w.path.length;
    if (there) {
      w.t += dt;
      if (!needed) w.a = to.a;
    }
    return { x: w.x, z: w.z, a: w.a, busy: !there || !needed, tidy: there && !needed ? w.t : 0 };
  }
  /** Somebody who serves, after closing time: out at the door and along the street to the nearest door that is not this one. */
  homeward(h, id, you, dt) {
    const r = ROOMS[HANDS[id].room],
      at = h.at,
      w = (h.home ??= {
        x: at.x,
        z: at.z,
        a: at.a,
        t: 0,
        path: (() => {
          const out = { x: r.door.x, z: r.door.z + r.door.out * 1.4 },
            to = Object.values(DOORS)
              .filter((d) => Math.hypot(d.x - out.x, d.z - out.z) > 14)
              .sort((a, b) => Math.hypot(a.x - out.x, a.z - out.z) - Math.hypot(b.x - out.x, b.z - out.z))[0];
          return [
            ...(wayAbout(r, at, { x: r.door.x, z: r.door.z - r.door.out * .85 }) ?? []),
            { x: r.door.x, z: r.door.z - r.door.out * .85 },
            out,
            ...route(out, to),
          ];
        })(),
      });
    const q = w.path[0];
    if (!q || Math.hypot(w.x - you.x, w.z - you.z) > 90) return null;
    const dx = q.x - w.x,
      dz = q.z - w.z,
      d = Math.hypot(dx, dz),
      ox = you.x - w.x,
      oz = you.z - w.z,
      step = 1.45 * dt;
    if (Math.hypot(ox, oz) < .8 && ox * dx + oz * dz > 0 && !you.hidden && (w.t += dt) < 4) return w;
    if (Math.hypot(ox, oz) > 1) w.t = 0; /* you are in the way */
    if (d <= step) {
      w.x = q.x;
      w.z = q.z;
      w.path.shift();
    } else {
      w.x += (dx / d) * step;
      w.z += (dz / d) * step;
      w.a = Math.atan2(dx, dz);
    }
    return w;
  }
  place(p, i, o, dt, now, camera, { hide, down, want, look = null, mouth = null, mood = null }) {
    /* no `look` given means straight ahead: it once became no number at all, and the eyes were gone from their sockets for good */
    const l = this.last[i];
    if (hide) {
      l.x = o.x;
      l.z = o.z;
      l.off = true;
      if (l.rag) {
        l.rag = l.getup = null;
        p.restart();
      }
      /* gone in at a door half risen: next seen standing, not rising again */ p?.show(-1);
      return;
    }
    if (l.off || Math.hypot(o.x - l.x, o.z - l.z) > 6) {
      l.x = o.x;
      l.z = o.z;
      l.a = o.a;
      l.y = groundAt(o.x, o.z);
      l.off = false;
      if (p) {
        p.restart();
        p.fresh = this.frame;
      }
    }
    const k = Math.min(1, dt * 14),
      nx = l.x + (o.x - l.x) * k,
      nz = l.z + (o.z - l.z) * k,
      v = Math.hypot(nx - l.x, nz - l.z) / Math.max(dt, .001);
    l.s += (v - l.s) * Math.min(1, dt * 9);
    l.x = nx;
    l.z = nz;
    const spin = l.getup ? 0 : turnTo(l.a, o.a) * Math.min(1, dt * (o.reel && o.reel.t < o.reel.len ? 2.5 : 8));
    /* knocked: stagger first, then turn to see who it was (it spun them round on the spot); getting up, the way the body lay (it swung round on the ground) */ l.a +=
      spin;
    l.bank =
      (l.bank ?? 0) +
      (Math.max(-.2, Math.min(.2, (-spin / Math.max(dt, .001)) * l.s * .03)) * ((o.h ?? 0) > .04 ? 0 : 1) - (l.bank ?? 0)) *
        Math.min(1, dt * 6);
    l.turn = (l.turn ?? 0) + (Math.abs(spin) / Math.max(dt, .001) - (l.turn ?? 0)) * Math.min(1, dt * 8);
    const air = o.h ?? 0,
      level =
        homeAt(nx, nz) === homeAt(o.x, o.z)
          ? groundAt(nx, nz)
          : groundAt(
              o.x,
              o.z,
            ); /* drawn a little behind where the rules have them: over the doorstep of a house, by the floor they are really on */
    if (air > 0) l.y = level + air + (air > 1 && inBay(nx, nz) ? heave(nx, nz) : 0); /* on the raft, which rides on the swell */
    else l.y += (level - l.y) * Math.min(1, dt * (floor.y ? 26 : 12));
    l.still = l.s < .12 ? (l.still ?? 0) + dt : 0;
    if (!p) return;
    const far = Math.hypot(l.x - camera.position.x, l.z - camera.position.z);
    if (far > this.q.crowd * 1.6 + 30) {
      if (l.rag && !down) {
        l.rag = l.getup = null;
        p.restart();
      }
      p.show(-1);
      return;
    }
    l.near =
      far < (l.near ? .8 : .6) &&
      !down &&
      camera.position.y > l.y + .3 &&
      camera.position.y <
        l.y +
          2.1; /* the camera is all but inside them: somebody passing behind you filled the picture with the back of their head */
    p.show(l.near ? -1 : far < this.q.crowd * .14 + 2 ? 0 : far < this.q.crowd * .55 + 6 ? 1 : 2);
    p.root.position.set(l.x, l.y, l.z);
    p.root.rotation.order = 'YXZ';
    p.root.rotation.set(0, l.a, down ? 0 : l.bank); // leaning into a turn, more the faster you go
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
    const every = far < 22 || l.getup || o.move || o.reel ? 1 : p.away ? 6 : far < 50 ? 2 : 4;
    if ((this.frame + i) % every && Object.keys(p.weights).length) return;
    const s = l.s,
      go = Math.max(Math.min(.7, Math.max(0, l.turn - .6) * .35), Math.min(1, (s - .12) / .5));
    let mix = p.gaits(go, Math.max(s, .5), (o.hp ?? 100) < 30);
    for (const [n, w] of Object.entries(want)) mix[n] = w * (1 - go);
    if (old) for (const n of Object.keys(mix)) mix[n] = n === 'idle' ? 1 : 0;
    p.air = (o.h ?? 0) > .04 && !!(o.vy ?? 1) && !o.move;
    /* off the ground, not standing on a crate */ if (p.air) {
      const t = Math.min(1, s / 3);
      mix = { run: .45 + .3 * t, crouch: .55 - .3 * t };
    } // in the air: knees drawn up, more so from a standing jump, legs held in a stride (the mix may hold no run: standing still, it did not, and the body froze in the air)
    const sw = this.seatW(p);
    if (sw < 1 && (sw > 0 || mix.sit)) {
      let rest = 0;
      for (const n of Object.keys(mix))
        if (n !== 'sit') {
          mix[n] *= 1 - sw;
          rest += mix[n];
        }
      mix.sit = sw;
      if (!rest) mix.idle = 1 - sw;
    } // half-way down, half sat
    mix = this.moves(p, l, o, mix, dt);
    if (o.swim || l.afloat > .5) mix = { idle: 1 };
    p.pose(mix, s / (1 - .3 * (l.climb ?? 0)), p.late, now, {
      mouth: down ? null : mouth,
      mood,
      look: look === null ? null : turnTo(l.a, look),
    });
    p.passed = p.late;
    p.late = 0;
    if (l.getup) {
      const u = Math.min(1, l.getup.t / .75);
      l.rag.blend(1 - u * u * (3 - 2 * u));
      this.pushUp(p, l, l.getup.t);
      this.floor(p, true);
      /* eased, and held at 1 once there: past its end the curve turns back and flung the hips through the street */ if (
        (l.getup.t += dt) > 1.35
      ) {
        l.rag = null;
        l.getup = null;
      }
    } else if (o.swim || l.afloat > 0) {
      const dip = swimming(p, l, o, p.passed ?? dt);
      if (dip) (this.dips ??= []).push(dip);
      if (!o.swim) this.hands(p, l, o);
    } else {
      this.hands(p, l, o);
      if (!down && !p.air && far < 16) this.door(p, l, dt);
      if (!down && !p.air && far < 22) this.steps(p, l, dt);
    }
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

  /** A hand to the door you walk through: the nearer one goes out to the leaf, follows it as it swings and lets go. */
  door(p, l, dt) {
    let best = null,
      near = 1.3;
    if (l.s > .2)
      for (const g of this.grips ?? []) {
        const x = g.x - l.x,
          z = g.z - l.z,
          d = Math.hypot(x, z),
          f = x * Math.sin(l.a) + z * Math.cos(l.a);
        if (f > .12 && d < near && Math.abs(g.y - l.y - 1) < .5) {
          near = d;
          best = g;
        }
      }
    if (best) {
      (l.latch ??= new THREE.Vector3()).copy(best);
      l.arm ??= (best.x - l.x) * Math.cos(l.a) - (best.z - l.z) * Math.sin(l.a) > 0 ? 'armL' : 'armR';
    }
    l.push = Math.max(0, Math.min(1, (l.push ?? 0) + (best ? dt * 8 : -dt * 4)));
    if (!l.push) {
      l.arm = null;
      return;
    }
    const w = l.push * l.push * (3 - 2 * l.push),
      k = l.arm === 'armL' ? 1 : -1;
    p.root.updateMatrixWorld(true);
    p.reach(
      l.arm,
      P2.set(l.latch.x - Math.sin(l.a) * .07, l.latch.y, l.latch.z - Math.cos(l.a) * .07),
      P3.set(Math.cos(l.a) * k * .6, -1, -Math.sin(l.a) * k * .6),
      w,
    );
  }
  /** On stairs: each foot on a step, not on the slope the rules walk you up. The movement says how far a foot is off the
   *  ground; the step under it says where the ground is. The body rides half a step above the slope. */
  steps(p, l, dt) {
    const by = (d) => stepAt(l.x + Math.sin(l.a) * d, l.z + Math.cos(l.a) * d, l.y),
      on = l.y > .1 ? (by(0) ?? by(.45) ?? by(-.35)) : null,
      near = on ?? (l.climb > 0 ? { rise: l.rise } : null);
    l.climb = Math.max(0, Math.min(1, (l.climb ?? 0) + (on ? dt : -dt) * 8));
    if (!near || l.climb <= 0) {
      l.soles = null;
      return;
    }
    l.rise = near.rise;
    const root = p.root.position,
      base = l.y,
      fx = Math.sin(l.a),
      fz = Math.cos(l.a);
    root.y = base + l.rise * .42 * l.climb;
    p.root.updateMatrixWorld(true);
    const soles = (l.soles ??= { legL: null, legR: null });
    l.down = Math.max(
      0,
      Math.min(1, (l.down ?? 0) + (base < (l.stood ?? base) - 1e-4 ? dt : base > (l.stood ?? base) + 1e-4 ? -dt : 0) * 6),
    );
    l.stood = base;
    for (const leg of ['legL', 'legR']) {
      const foot = p.limbs[leg][2],
        at = foot.getWorldPosition(P2);
      {
        const ahead = ((at.x - root.x) * fx + (at.z - root.z) * fz) * .3 * l.climb;
        at.x -= fx * ahead;
        at.z -= fz * ahead;
      } /* shorter strides, and quicker ones (place), so a planted foot stays where it is */
      const high = at.y - root.y,
        up = high - Math.max(0, high - .1) * .62 * l.down,
        /* going down, a foot only just clears the edge it leaves */ under = (d) =>
          stepAt(at.x + fx * d, at.z + fz * d, base)?.y ?? groundAt(at.x + fx * d, at.z + fz * d),
        held = Math.max(under(.12), under(-.06)),
        want =
          high > .115
            ? Math.max(held, under(.24), under(.38))
            : held; /* toe and heel: the higher of the two holds the foot; in the air it rises for the step it is going to */
      soles[leg] =
        soles[leg] === null ? want : soles[leg] + (want - soles[leg]) * Math.min(1, dt * (want > soles[leg] ? 20 : 13));
      at.y = Math.max(held - .03, soles[leg]) + up;
      at.y += (base + up - at.y) * (1 - l.climb);
      foot.getWorldQuaternion(C1);
      p.reach(leg, at, P3.set(fx, .35, fz));
      foot.quaternion.copy(foot.parent.getWorldQuaternion(C2).invert()).multiply(C1);
      foot.updateWorldMatrix(false, true);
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
      w = Math.min(1, u * 7, (.75 - u) * 5); /* onto the rail over a few frames: at once, the hand leapt to it */
    for (const [arm, side] of mv.kind === 'vault'
      ? [['armL', .12]]
      : [
          ['armL', .22],
          ['armR', -.22],
        ])
      p.reach(arm, P2.set(at + fz * side, g + mv.top - .02, az - fx * side), P3.set(0, 1, 0), w);
  }

  /** A drink bought at a counter: set down in front of you, picked up, sipped twice, put back, and left there until you go.
   *  Starts from `this.meal` (main.js, when a coffee, a pint or a milkshake is sold). Says what the hand is doing now. */
  cuppa(you, now) {
    const m = this.meal;
    if (!m) return null;
    const t = now - m.t0,
      c = ROOMS[m.room]?.things?.find((o) => o.kind === 'counter');
    const moving = Math.hypot(you.vx ?? 0, you.vz ?? 0) >= .3;
    if (t > .55 && t < 10.3 && moving) m.carried = true; // walked off with it: it stays in the hand
    if (!c || you.car || (you.room !== m.room && !m.carried && !(t > .55 && t < 10.3)) || t > 60 || t < 0) {
      this.cupOn?.removeFromParent();
      this.meal = null;
      return null;
    } // gone out, or long since finished
    if (!m.at) {
      const fx = Math.sin(you.a),
        fz = Math.cos(you.a),
        x = Math.max(c.x0 + .09, Math.min(c.x1 - .09, you.x + fx * .45 - fz * .18)),
        z = Math.max(c.z0 + .09, Math.min(c.z1 - .09, you.z + fz * .45 + fx * .18));
      let ax = x,
        az = z;
      for (const o of ROOMS[m.room].things)
        if (o !== c && o.x0 !== undefined && ax > o.x0 - .08 && ax < o.x1 + .08 && az > o.z0 - .08 && az < o.z1 + .08) {
          const way = [
            [o.x0 - .1 - ax, 0],
            [o.x1 + .1 - ax, 0],
            [0, o.z0 - .1 - az],
            [0, o.z1 + .1 - az],
          ]
            .filter(([dx, dz]) => ax + dx > c.x0 && ax + dx < c.x1 && az + dz > c.z0 && az + dz < c.z1)
            .sort((u, v) => Math.hypot(...u) - Math.hypot(...v))[0];
          if (way) {
            ax += way[0];
            az += way[1];
          }
        } // not inside the glass case that stands on the counter
      m.at = new THREE.Vector3(ax, c.top, az);
    }
    if (!this.cupOn) {
      const g = (this.cupOn = new THREE.Group()),
        add = (geo, color, y) => {
          const k = new THREE.Mesh(geo, grounded(new THREE.MeshLambertMaterial({ color })));
          k.position.y = y;
          k.castShadow = true;
          g.add(k);
        };
      add(new THREE.CylinderGeometry(.037, .027, .09, 14), '#e9e2d2', .045);
      add(new THREE.CylinderGeometry(.033, .033, .004, 14), '#3a2418', .088);
    }
    const hold = (t > .55 && t < 10.3) || !!m.carried;
    if (!hold) {
      if (!this.cupOn.parent) this.scene.add(this.cupOn);
      this.cupOn.position.copy(m.at);
    } else this.cupOn.removeFromParent();
    const near = you.room === m.room && !moving && !m.carried,
      d = Math.hypot(m.at.x - you.x, m.at.z - you.z) || 1,
      go = near ? Math.max(0, Math.min(.75, d - .24)) / d : 0; // a step up to the counter: where you stand to be served is most of an arm short of it
    return { t, hold, at: m.at, still: near && t < 11, x: you.x + (m.at.x - you.x) * go, z: you.z + (m.at.z - you.z) * go };
  }
  /** The right hand with the cup: to the counter for it, up to the mouth for a sip, back down to the counter with it. */
  sip(p, l, { t, at, still }) {
    if (!still) return;
    p.root.updateMatrixWorld(true);
    const fx = Math.sin(l.a),
      fz = Math.cos(l.a),
      rx = -fz,
      rz = fx,
      bump = (a, b) => (t > a && t < b ? Math.sin((Math.PI * (t - a)) / (b - a)) : 0),
      hold = (a, b) => ramp(t, a, a + .5) * (1 - ramp(t, b - .5, b));
    const take = Math.max(bump(0, 1.1), bump(9.75, 10.85)),
      drink = Math.max(hold(2.6, 4.2), hold(6, 7.6));
    if (take <= 0 && drink <= 0) return;
    if (take > 0) {
      p.spine?.quaternion.multiply(Q.setFromAxisAngle(Z, .55 * take));
      p.root.updateMatrixWorld(true);
    } // lean in over the counter
    if (take > 0) {
      const pole = P3.set(rx, -.6, rz),
        aim = H2.set(at.x - fx * .03 + rx * .02, at.y - .03, at.z - fz * .03 + rz * .02);
      for (let k = 0; k < 2; k++) {
        p.reach('armR', aim, pole, take);
        if (!p.thing) break;
        p.thing.updateMatrixWorld(true);
        const c = p.thing.children[0].getWorldPosition(P2);
        aim.x += (at.x - c.x) * take;
        aim.y += (at.y + .045 - c.y) * take;
        aim.z += (at.z - c.z) * take;
      }
    } // twice: the second time so that the cup in the hand, not the wrist, meets the cup on the counter
    else {
      const h = p.head.getWorldPosition(G5),
        lip = G6.set(h.x + fx * .15, h.y - .01, h.z + fz * .15),
        aim = H2.set(h.x + fx * .1 + rx * .07, h.y - .07, h.z + fz * .1 + rz * .07),
        pole = P3.set(rx, -1, rz);
      for (let k = 0; k < 2; k++) {
        p.reach('armR', aim, pole, drink);
        if (!p.thing) break;
        p.thing.updateMatrixWorld(true);
        const c = p.thing.children[0].getWorldPosition(P2);
        aim.x += (lip.x - c.x) * drink;
        aim.y += (lip.y - c.y) * drink;
        aim.z += (lip.z - c.z) * drink;
      }
      /* the cup's rim to the lips, not into the face */ p.head.quaternion.multiply(Q.setFromAxisAngle(Z, -.18 * drink));
    } // the head tips back a little
  }
  /** The right arm at a pump: `take` 0 to 1 reaching for the nozzle on its hook. */
  lift(p, pump, l, take) {
    if (take <= 0) return;
    p.root.updateMatrixWorld(true);
    const o = PUMPS[pump],
      side = l.z > o.z ? 1 : -1,
      fx = Math.sin(l.a),
      fz = Math.cos(l.a);
    p.grasp(
      'armR',
      hookOf(pump, side),
      G5.set(fx * .3, -1, fz * .3),
      G6.set(fz, 0, -fx),
      P3.set(-fz * .6, -1, fx * .6),
      take,
    );
  }
  /** Filling up: the spout in the filler, or the can tipped over it. `w` 0 to 1 as the arm comes up. */
  pour(p, cap, l, w, can) {
    if (w <= 0) return;
    p.spine?.quaternion.multiply(Q.setFromAxisAngle(Z, (can ? .22 : .16) * w));
    p.root.updateMatrixWorld(true);
    const dx = cap.x - l.x,
      dz = cap.z - l.z,
      d = Math.hypot(dx, dz) || 1,
      fx = dx / d,
      fz = dz / d,
      left = G6.set(fz, 0, -fx),
      low = P3.set(-fz * .8, -.7, fx * .8);
    if (!can) {
      const way = G5.set(fx, -.35, fz).normalize();
      p.grasp(
        'armR',
        P2.set(cap.x, cap.y, cap.z)
          .addScaledVector(way, -SPOUT + .13)
          .add(G4.set(0, -.04, 0)),
        way,
        left,
        low,
        w,
      );
      return;
    }
    const at = P2.set(cap.x - fx * .2, cap.y + .24, cap.z - fz * .2);
    p.grasp('armR', at, G5.set(-fx * .7, -.7, -fz * .7), left, low, w);
    p.reach('armL', G4.set(at.x - fx * .2 + fz * .06, at.y - .24, at.z - fz * .2 - fx * .06), P3.set(fz, -.6, -fx), w);
  }
  /** Getting up off the street: both hands flat under the shoulders, pushing, until the body is up on its knees. Without them
   *  the body rose like a plank with nothing under it but its toes. */
  pushUp(p, l, t) {
    const w = Math.min(1, t / .12) * (1 - ramp(t, .32, .68));
    if (w <= 0) return;
    p.root.updateMatrixWorld(true);
    const fx = Math.sin(l.a),
      fz = Math.cos(l.a);
    for (const [arm, k] of [
      ['armL', 1],
      ['armR', -1],
    ]) {
      const s = p.limbs[arm][0].getWorldPosition(P2),
        x = s.x + fx * .12 + fz * k * .06,
        z = s.z + fz * .12 - fx * k * .06;
      p.reach(arm, P1.set(x, groundAt(x, z) + .04, z), P3.set(-fx + fz * k * .6, .4, -fz - fx * k * .6), w);
    }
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
    if (!p.seat || p.seat.out != null || p.seat.frame < this.frame - 1)
      p.seat = { t0: p.fresh === this.frame ? this.now - SIT : this.now, frame: this.frame, out: null }; // just sat down; or seated already when they came into view
    p.seat.frame = this.frame;
    p.seat.sp = sp;
    this.sitAt(p, sp, this.seatW(p));
  }
  /** How far somebody is down on their seat, 0 standing to 1 sat: they lower themselves over SIT seconds and rise over RISE. */
  seatW(p) {
    const e = p.seat;
    if (!e) return 0;
    const u = e.out != null ? 1 - (this.now - e.out) / RISE : (this.now - e.t0) / SIT,
      c = Math.max(0, Math.min(1, u));
    return c * c * (3 - 2 * c);
  }
  /** Those who left a seat this step rise from it; called once everybody is placed. */
  rise() {
    for (const p of [...this.list, ...[...this.passers.values()].map((e) => e.p)]) {
      const e = p?.seat;
      if (!e || e.frame === this.frame) continue;
      e.out ??= this.now;
      const w = this.seatW(p);
      if (w <= 0 || !p.root.visible) p.seat = null;
      else this.sitAt(p, e.sp, w);
    }
  }
  sitAt(p, sp, w) {
    if (sp.lie) return this.recline(p, sp, w);
    p.root.updateMatrixWorld(true);
    p.hips.getWorldPosition(P2);
    const sa = Math.sin(sp.a),
      ca = Math.cos(sp.a),
      base = sp.base ?? .14,
      y = base + sp.top + .1;
    p.root.position.x += (sp.x - sa * .06 - P2.x) * w;
    p.root.position.z += (sp.z - ca * .06 - P2.z) * w;
    p.root.position.y += (y - P2.y) * w;
    p.root.updateMatrixWorld(true);
    const foot = Math.min(.5, .2 + sp.top * .5),
      up = P3.set(sa * .25, 1, ca * .25).normalize();
    for (const [leg, o] of [
      ['legL', .13],
      ['legR', -.13],
    ])
      p.reach(leg, P2.set(sp.x + sa * foot + ca * o, base + .09, sp.z + ca * foot - sa * o), up, w);
    for (const [arm, o] of [
      ['armL', .2],
      ['armR', -.2],
    ])
      p.reach(
        arm,
        P2.set(sp.x + sa * .3 + ca * o, y + .06, sp.z + ca * .3 - sa * o),
        P3.set(ca * Math.sign(o), -.4, -sa * Math.sign(o)),
        w * w,
      ); // hands on the knees, once down
  }
  /** Lying back on a lounger: down onto its edge from beside it, round, and the legs up last. */
  recline(p, sp, w) {
    p.root.updateMatrixWorld(true);
    p.hips.getWorldPosition(P2);
    const sa = Math.sin(sp.a),
      ca = Math.cos(sp.a),
      y = .14 + sp.top + .085,
      down = Math.min(1, w * 1.6),
      up = Math.max(0, w * 1.6 - .6),
      back = (b, a) => b?.quaternion.multiply(Q.setFromAxisAngle(Z, a * up));
    p.root.position.x += (sp.x - P2.x) * down;
    p.root.position.z += (sp.z - P2.z) * down;
    p.root.position.y += (y - P2.y) * down;
    back(p.spine, -.88);
    back(p.neck, .2);
    back(p.head, .26);
    p.root.updateMatrixWorld(true);
    const at = (v, r, h, f) => v.set(sp.x + ca * r + sa * f, y + h, sp.z - sa * r + ca * f);
    for (const [leg, o, f, h] of [
      ['legL', .1, .84, -.02],
      ['legR', -.1, .8, .0],
    ])
      p.reach(
        leg,
        at(
          P2,
          o + (sp.side ?? 1) * .5 * (1 - Math.min(1, up * 1.7)),
          h + .12 * Math.sin(Math.PI * up) - Math.max(0, 1 - up * 2.4) * .4,
          .34 + (f + .08 - .34) * up,
        ),
        P3.set(sa * .2, 1, ca * .2).normalize(),
        down,
      );
    for (const [arm, o] of [
      ['armL', .07],
      ['armR', -.07],
    ])
      p.reach(
        arm,
        at(P2, o, .17, .02),
        P3.set(ca * Math.sign(o), -.35, -sa * Math.sign(o)),
        up,
      ); /* hands folded on the stomach */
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
  /** Under a low roof people sit lower and lean back, the taller the more; `w` is how far sat they are. */
  duckIn(p, at, K, w) {
    if (!(K.roof < 9) || w <= 0) return;
    p.head.getWorldPosition(P2);
    const top = H2.copy(P2).applyMatrix4(M1.copy(at.M).invert()).y + p.crown(),
      over = top - (K.roof - .05);
    if (over <= 0) return;
    const low = Math.min(.1, over),
      rest = Math.max(0, over - low);
    p.root.position.y -= low * w;
    if (rest > 0) {
      const a = Math.min(.5, Math.acos(Math.max(.85, 1 - rest / .72))) * w;
      p.root.position.addScaledVector(P2.set(0, 0, 1).transformDirection(at.M), a * .22);
      p.spine?.quaternion.multiply(Q.setFromAxisAngle(Z, -a));
      p.neck.quaternion.multiply(Q.setFromAxisAngle(Z, a * .45));
      p.head.quaternion.multiply(Q.setFromAxisAngle(Z, a * .45));
    }
    p.root.updateMatrixWorld(true);
  }
  /** A rider's back: down to the bars, lower with speed on a motorcycle, upright against the brakes. */
  crouch(p, b, at, w) {
    if (w <= 0) return;
    const back = (a) => {
      p.spine?.quaternion.multiply(Q.setFromAxisAngle(Z, a));
      p.neck.quaternion.multiply(Q.setFromAxisAngle(Z, -a * .45));
      p.head.quaternion.multiply(Q.setFromAxisAngle(Z, -a * .4));
      p.root.updateMatrixWorld(true);
    };
    back(
      Math.max(
        -.05,
        Math.min(.6, (b.lean ?? 0) + (b.motor ? Math.min(.14, Math.abs(at.v ?? 0) * .007) : 0) + (at.brk ?? 0) * .018),
      ) * w,
    );
    const [up, low, hand] = p.limbs.armL,
      arm = (p.arm ??= up.getWorldPosition(H1).distanceTo(low.getWorldPosition(H2)) + H2.distanceTo(hand.getWorldPosition(G1)));
    G2.set(...b.bars).applyMatrix4(at.M); /* and as far forward as it takes to reach the bars with bent arms */
    for (let k = 0; k < 4; k++) {
      const far = up.getWorldPosition(H1).distanceTo(G2) - .06 - arm * .95;
      if (far < .005) break;
      back(Math.min(.3, far * 1.8) * w);
    }
  }
  /** Puts somebody in a car seat, or part of the way there: `s` runs from 0, standing at `stand`, to 1, sitting. */
  seated(p, at, kind, side, s, stand, dt, now, { walk = 0, look = null, mouth = null, steer = true, K = KIND[kind] } = {}) {
    const spot = (x, y, z, out) => out.set(x, y, z).applyMatrix4(at.M),
      hips = spot(K.seat[0] * side, K.seat[1], K.seat[2], P1),
      stop = K.bike && !K.bike.motor ? 1 - ramp(Math.abs(at.v ?? 0), .25, 1.6) : 0;
    if (stop > 0) {
      const g = spot(0, 0, K.seat[2] + .2, H1);
      g.y = groundAt(g.x, g.z) + Math.min(p.facts.hip - .01, K.seat[1]);
      hips.lerp(g, stop);
    } /* a bicycle's saddle is too high to sit on with your feet down: you stand over the frame */
    p.root.quaternion.setFromAxisAngle(Y, stand?.a ?? 0).slerp(Q4.setFromRotationMatrix(at.M), s);
    if (s > 0 && s < 1) p.root.quaternion.multiply(Q4.setFromAxisAngle(X, .5 * Math.sin(Math.PI * s)));
    p.pose({ sit: s, idle: (1 - s) * (1 - walk), walk: (1 - s) * walk }, walk * 1.5, dt, now, { look, mouth });
    if (stand) hips.lerp(P2.set(stand.x, stand.y + p.facts.hip, stand.z), 1 - s);
    p.root.position.set(0, 0, 0);
    p.hips.getWorldPosition(P2);
    p.root.position.copy(hips).sub(P2);
    p.root.updateMatrixWorld(true);
    if (!K.bike) this.duckIn(p, at, K, ramp(s, .2, .65));
    const hold = ramp(s, .75, 1);
    if (hold <= 0) return;
    if (K.bike) {
      this.crouch(p, K.bike, at, hold * (1 - stop * .5)); // astride: feet on the pegs, or round on the pedals; hands on the grips, turning with the bars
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
            : spot(.1 * o, cy + Math.sin(t) * crank + .03, cz + Math.cos(t) * crank, P2),
          still = 1 - ramp(Math.abs(at.v ?? 0), .25, 1.6);
        if (still > 0) {
          const g = spot(.24 * o, 0, K.seat[2] + .11, H2);
          g.y = groundAt(g.x, g.z) + .1;
          foot.lerp(g, still);
        }
        p.reach(leg, foot, P3.set(o * .25, .3, 1).transformDirection(at.M), hold);
      } /* at a stand, feet down */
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
          p.grasp(
            arm,
            spot(hx * Math.cos(t) + hz * Math.sin(t), by + .01, pz - hx * Math.sin(t) + hz * Math.cos(t), P2),
            G5.set(-o * .25, -.25, 1).transformDirection(at.M),
            G6.set(0, -1, -.1).transformDirection(at.M),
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
      p.reach(leg, spot(x + o, K.floor + .1, K.seat[2] + (K.leg ?? .62), P2), up, hold);
    if (steer)
      for (const [arm, o] of [
        ['armL', 1],
        ['armR', -1],
      ]) {
        const [wx, wy, wz, r] = K.wheel,
          t = at.steer * 1.3,
          c = Math.cos(t) * o,
          q = -Math.sin(t) * o;
        p.grasp(
          arm,
          spot(wx + c * r, wy + q * r * .85 + .03, wz - .02 + q * r * .45, P2),
          G5.set(-o * .2, .35, 1).transformDirection(at.M),
          G6.set(-o, -.25, .1).transformDirection(at.M),
          P3.set(o * .6, -1, -.2).transformDirection(at.M),
          hold,
        );
      }
  }
  /** On the bus, or getting on or off: up the step, along the aisle, turned and sat down, all of it carried along with the bus. */
  bused(p, i, w, game, cars, dt, now, camera, { mouth = null, k = 0, you = false } = {}) {
    const l = this.last[i],
      s = game.state,
      at = cars.at[cars.ids.indexOf(w.ride.bus)];
    if (!at || at.idle) {
      p.show(-1);
      l.off = true;
      return;
    }
    const r = w.ride,
      g = progress(r),
      q = aboard(r.seat, g.m, r.phase === 'out'),
      far = Math.hypot(at.x - camera.position.x, at.z - camera.position.z),
      pt = V[7].set(q.x, q.y, q.z).applyMatrix4(at.M),
      a = at.a + q.a;
    if (l.off || !l.bus) {
      l.x = pt.x;
      l.y = pt.y;
      l.z = pt.z;
      l.a = a;
      l.off = false;
      l.bx = q.x;
      l.by = q.y;
      l.bz = q.z;
      l.ba = q.a;
    }
    l.bus = true;
    const e = Math.min(1, dt * 16);
    l.bx += (q.x - l.bx) * e;
    l.by += (q.y - l.by) * Math.min(1, dt * 11);
    l.bz += (q.z - l.bz) * e;
    l.ba += turnTo(l.ba, g.sit > 0 ? 0 : q.a) * Math.min(1, dt * 7);
    pt.set(l.bx, l.by, l.bz).applyMatrix4(at.M);
    l.x = pt.x;
    l.y = pt.y;
    l.z = pt.z;
    l.a = at.a + l.ba;
    l.s = 0;
    p.show(far < this.q.crowd * .14 + 4 ? 0 : far < 24 ? 1 : 2);
    p.give(null);
    const look =
      you || g.sit < 1
        ? null
        : Math.floor(now / 5 + k * 1.7) % 3 === 0
          ? l.a + (r.seat % 3 === 1 ? -.9 : .9)
          : null; /* out of the window now and then */
    if (g.sit > 0)
      this.seated(p, at, 'bus', 1, g.sit * g.sit * (3 - 2 * g.sit), { x: l.x, y: l.y, z: l.z, a: l.a }, dt, now, {
        steer: false,
        look,
        mouth,
        K: hipsAt(r.seat),
      });
    else {
      const going = r.phase === 'in' || r.t > UP ? 1 : 0;
      p.root.position.copy(pt);
      p.root.rotation.order = 'YXZ';
      p.root.rotation.set(0, l.a, 0);
      p.pose({ walk: going, idle: 1 - going }, PACE, dt, now, { look: null, mouth });
    }
  }
  /** The passers-by nearest the camera, as many as the picture settings allow; in a room with you, at its free seats. */
  walkers(game, dt, now, camera, cars) {
    const rain = game.weather().rain ?? 0,
      day = game.day(),
      s = game.state,
      list = s.walkers ?? [],
      you = s.player,
      room = viewed(s),
      base = this.list.length + 12,
      cx = camera.position.x,
      cz = camera.position.z;
    const inRoom = room && !ROOMS[room].places && !ROOMS[room].picks ? list.filter((w) => w.inside && w.goal === room) : [],
      seats = room ? [...(ROOMS[room]?.seats ?? [])].reverse() : [];
    const spot = new Map(inRoom.slice(0, Math.max(0, seats.length - 3)).map((w, j) => [w.id, { ...seats[j], sit: true }]));
    const about = (w) =>
      w.at &&
      (w.at.phase === 'home' || (w.at.visit && w.inside)) &&
      Math.hypot(w.x - cx, w.z - cz) < 22; /* at home, and you near enough to see in */
    const shopping = (w) => w.shop && !w.shop.hid && Math.hypot(w.x - cx, w.z - cz) < 34; /* a customer (core/shops.js) */
    const show = list
      .filter(
        (w) =>
          spot.has(w.id) ||
          about(w) ||
          shopping(w) ||
          (w.inside && w.cab) ||
          (w.ride && w.ride.phase !== 'go' && Math.hypot(w.x - cx, w.z - cz) < 46) ||
          (w.drive && !w.drive.fill && Math.hypot(w.x - cx, w.z - cz) < 72) ||
          (!w.inside && Math.hypot(w.x - cx, w.z - cz) < this.q.crowd * 1.6 + 30),
      )
      .sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))
      .slice(0, this.cap);
    const on = new Set(show.map((w) => w.id));
    for (const [id, e] of this.passers)
      if (!on.has(id)) {
        e.p.show(-1);
        e.p.give(null);
        this.last[e.i].off = true;
      }
    show.forEach((w) => {
      if (!this.assets.people[w.model]) return;
      let e = this.passers.get(w.id);
      if (!e) {
        const k = +w.id.slice(1);
        e = {
          i: base + k,
          p: new Person(w.model, 90 + k, this.assets, this.q, topOf(k, w.model, this.assets.people[w.model].cloth)),
        };
        e.p.root.traverse((o) => {
          o.castShadow = false;
        });
        this.scene.add(e.p.root);
        dressed(e.p, k);
        this.passers.set(w.id, e);
        this.last[e.i] = { x: w.x, z: w.z, a: w.a, s: 0, off: true };
      }
      if (w.ride && w.ride.phase !== 'go') {
        this.bused(e.p, e.i, w, game, cars, dt, now, camera, {
          mouth: this.street?.says === w.id ? (this.voices?.mouth(w.voice) ?? null) : null,
          k: +w.id.slice(1),
        });
        return;
      }
      this.last[e.i].bus = false;
      const rest = w.at?.sat ? (w.at.up?.spot ?? w.at.spot) : null,
        set = w.at?.k ?? 1;
      floor.y = w.at ? (w.lv ?? 0) : 0;
      if (rest === 'sleep') {
        this.asleep(e, w, dt, now);
        return;
      }
      const k = +w.id.slice(1),
        sp =
          spot.get(w.id) ??
          (rest && rest !== 'cook' && set > .45
            ? { x: w.x, z: w.z, a: w.a, top: rest === 'sofa' ? .4 : .42, base: w.lv, sit: true }
            : w.sit
              ? w.sit.lie
                ? { ...w.sit.lie, a: w.sit.a, top: .39, lie: true, sit: true }
                : {
                    x: w.sit.x - Math.sin(w.sit.a) * .42,
                    z: w.sit.z - Math.cos(w.sit.a) * .42,
                    a: w.sit.a,
                    top: .36,
                    sit: true,
                  }
              : w.shop?.phase === 'at' && w.shop.to?.top
                ? { ...w.shop.to, sit: true }
                : null),
        talking = w.chat > 0 && w.with;
      const S = this.street?.all.has(w.id) ? this.street : null,
        mouth = S?.says === w.id || w.at?.you ? (this.voices?.mouth(w.voice) ?? null) : null;
      const want = sp
        ? { sit: 1 }
        : talking && S
          ? { [mouth ? speaking(mouth.feel, mouth.turn + k, false) : listening(null, k, now)]: 1 }
          : talking
            ? { [Math.floor(now / 3 + k) % 2 ? speaking('warm', k, false) : listening(null, k, now)]: 1 }
            : w.stare > 0 || w.flee > 0
              ? { angry: 1 }
              : { [idling(k, now)]: 1 };
      if (
        !sp &&
        this.board(
          e.p,
          e.i,
          w,
          w.drive ? (w.drive.phase === 'out' ? null : w.drive.car) : w.inside && w.cab ? w.cab : null,
          w.drive ? 1 : -1,
          cars,
          game,
          dt,
          now,
          camera,
          {},
        )
      )
        return; // a cab job's guest: round to the passenger's door, in, and out again at the other end
      const at = sp
        ? w.sit && !spot.has(w.id)
          ? { x: w.sit.x, z: w.sit.z, a: sp.a }
          : { x: sp.x, z: sp.z, a: sp.a }
        : w; /* out of doors they stand in front of the seat, and perch() takes them down and back onto it */
      const task = w.stay > 0 && !w.path && !(w.down > 0) ? w.task : null,
        on = atSite(w);
      if (w.work === 'site') e.p.helmet(on || !!task);
      this.place(e.p, e.i, at, dt, now, camera, {
        hide: false,
        down: w.down > 0,
        want: task === 'plans' ? { paper: 1 } : want,
        look: S?.known && talking ? Math.atan2(s.player.x - w.x, s.player.z - w.z) : null,
        mouth,
        mood: null,
      });
      if (on && !talking && !(w.down > 0)) {
        e.p.give(task === 'dig' ? 'shovel' : task === 'plans' ? 'paper' : task === 'load' ? 'bucket' : w.load);
        if (task === 'dig') this.dig(e.p, this.last[e.i], w.doing + k);
        else if (task === 'load') this.load(e.p, this.last[e.i], w.doing, w.want?.site?.stay ?? 3);
        return;
      }
      if (sp) this.perch(e.p, sp);
      else if (rest === 'cook') this.stir(e.p, w, now);
      if (sp && (rest === 'guest' || (rest === 'talk' && w.at.guest)) && set >= 1) {
        e.p.give('drink');
        this.company(e.p, this.last[e.i], w.lv ?? 0, now + k * 2.7, !!mouth);
        return;
      }
      if (w.at?.phase === 'knock' && w.at.t - (w.at.rap ?? 0) < 1.5) this.knock(e.p, this.last[e.i], w.at.t - (w.at.rap ?? 0));
      const wet =
        rain > .18 && !sp && !w.inside && !w.shop && !w.at && !w.want?.run && !(w.flee > 0) && !(w.down > 0) && brolly(k, day);
      if ((wet || e.p.wet > 0) && !w.shop && !w.at && this.umbrella(e.p, this.last[e.i], wet, k, dt)) return;
      if (w.shop?.phase === 'pool' && s.pool?.on) {
        e.p.give(null);
        this.cue(e.p, this.last[e.i], s.pool, w.id, dt, now);
        return;
      }
      {
        const A = w.shop,
          r = A && ROOMS[A.room],
          dine = sp && A?.to?.plate && A.t > 1.2;
        e.p.give(
          dine && A.t < 24
            ? 'fork'
            : r?.picks &&
                r.till &&
                !A.hid &&
                A.to !== r.help &&
                !/clothes/.test(r.id) &&
                !r.clothes &&
                r.id !== 'electric' &&
                A.phase !== 'out'
              ? 'basket'
              : null,
        );
        if (dine && A.t < 24) this.eat(e.p, A.to.plate, this.last[e.i], A.t + k * .7);
        else if (A?.phase === 'at' && !sp && r?.picks && A.to.booth === undefined && A.t > 1.5)
          this.browse(e.p, this.last[e.i], A.t + k);
      }
    });
    floor.y = 0;
    if (this.shade) this.shadows(show, you);
  }
  /** The nearest few in their own shape, the rest as a plain figure, as far as shadows reach. */
  shadows(show, you) {
    let real = REAL,
      n = 0;
    for (const w of show) {
      const e = this.passers.get(w.id),
        l = e && this.last[e.i];
      if (!l) continue;
      const out = !w.inside && !w.shop && !w.at && !w.drive && !w.ride && !l.off && e.p.shown >= 0,
        d = Math.hypot(l.x - you.x, l.z - you.z),
        own = out && d < 18 && real > 0;
      if (own) real--;
      e.p.casts(own);
      if (!out || own || w.down > 0 || d > this.q.reach + 6 || n >= 40) continue;
      const b = w.sit ? .72 : 1;
      this.shade.setMatrixAt(
        n++,
        SHADE.makeRotationY(l.a)
          .scale(V[8].set(1, b, 1))
          .setPosition(l.x, l.y, l.z),
      );
    }
    this.shade.count = n;
    this.shade.visible = false;
    if (n) {
      this.shade.instanceMatrix.clearUpdateRanges();
      this.shade.instanceMatrix.addUpdateRange(0, n * 16);
      this.shade.instanceMatrix.needsUpdate = true;
    } /* shown to the sun only (hidden.js) */
  }
  /** Eating at a table: the fork down to the plate, up to the mouth, and a moment's chewing; the left hand by the plate. */
  eat(p, plate, l, t) {
    const u = t % 3.1,
      up = ramp(u, .75, 1.4) * (1 - ramp(u, 1.75, 2.4)),
      w = Math.min(1, t * 2),
      s = Math.sin(l.a),
      c = Math.cos(l.a),
      dig = Math.max(0, Math.sin(u * 8)) * .02 * (1 - up);
    p.root.updateMatrixWorld(true);
    p.spine?.quaternion.multiply(
      Q.setFromAxisAngle(Z, (.2 + 2.2 * Math.max(0, Math.hypot(plate.x - l.x, plate.z - l.z) - .66)) * (1 - .3 * up)),
    );
    p.root.updateMatrixWorld(true);
    const h = p.head.getWorldPosition(G5).clone();
    const down = G5.set(s * .62 + c * .3, -.72, c * .62 - s * .3),
      home = G6.set(-s * .5 + c * .72, .3, -c * .5 - s * .72),
      way = down.lerp(home, up).normalize(),
      tip = H2.set(plate.x - c * .02, plate.y + .035 - dig, plate.z + s * .02).lerp(
        P1.set(h.x + s * .125, h.y + .015, h.z + c * .125),
        up,
      );
    tip.y +=
      .04 *
      Math.sin(up * Math.PI); /* the fork's end: on the plate, or at the lips; the hand is as far behind it as the fork is long */
    p.grasp(
      'armR',
      H1.copy(tip).addScaledVector(way, -.12),
      way,
      G4.set(c * .75, -.5 + up * .3, -s * .75),
      P3.set(-c * .8, -.8, s * .8),
      w,
    );
    p.grasp(
      'armL',
      H1.set(plate.x + c * .17 - s * .07, plate.y + .03, plate.z - s * .17 - c * .07),
      G5.set(s * .8 - c * .5, -.05, c * .8 + s * .5).normalize(),
      G6.set(0, -1, 0),
      P3.set(c * .9, -.5, -s * .9),
      w,
    );
  }
  /** Across a table from a friend: a cup in the right hand on the table, now and then up to the lips; the other arm lies on the table and moves with what they say. */
  company(p, l, base, t, says) {
    const u = t % 13,
      up = says ? 0 : ramp(u, 1, 1.9) * (1 - ramp(u, 3, 3.9)),
      s = Math.sin(l.a),
      c = Math.cos(l.a),
      at = (f, r, y, v) => v.set(l.x + s * f - c * r, y, l.z + c * f + s * r),
      top = base + .75;
    p.root.updateMatrixWorld(true);
    const h = p.head.getWorldPosition(G5).clone(),
      say = says ? .5 + .5 * Math.sin(t * 3.1) * Math.sin(t * 1.3) : 0;
    const cup = at(.5, .19, top + .05, H1).lerp(P1.set(h.x + s * .15, h.y - .045, h.z + c * .15), up);
    cup.y += .03 * Math.sin(up * Math.PI);
    p.grasp('armR', cup, G5.set(s, .5 * up, c), G6.set(c, 0, -s), P3.set(-c * .9, -.7, s * .9), 1);
    const way = G5.set(s * .75 - c * .6, .1 * say, c * .75 + s * .6);
    p.reach('armL', at(.44, -.13 - .07 * say, top + .045 + .13 * say, H2), P3.set(c * .9, -.5, -s * .9), 1);
    {
      const hand = p.limbs.armL[2],
        x = G1.copy(way).normalize(),
        y = G2.set(-c * say, -1 + .5 * say, s * say).addScaledVector(x, 0);
      y.addScaledVector(x, -y.dot(x)).normalize();
      const z = G3.crossVectors(x, y);
      hand.parent.getWorldQuaternion(Q2).invert();
      Q3.setFromRotationMatrix(M2.makeBasis(x, y, z));
      hand.quaternion.copy(Q2.multiply(Q3));
    }
  }
  /** Three knocks on a door in front of them. */
  knock(p, l, t) {
    const w = ramp(t, 0, .3) * (1 - ramp(t, 1.15, 1.5)),
      s = Math.sin(l.a),
      c = Math.cos(l.a),
      hit = t > .3 && t < 1.15 ? Math.abs(Math.cos(((t - .3) / .85) * Math.PI * 3)) : 1;
    p.root.updateMatrixWorld(true);
    const f = .5 - .07 * (1 - hit),
      q = H1.set(l.x + s * f - c * .16, l.y + 1.42, l.z + c * f + s * .16);
    p.reach('armR', q, P3.set(-c, -.9, s), w);
    p.fist('armR', w);
  }
  /** An umbrella up in the rain and down after it, in the right hand, above the head and a little forward. */
  umbrella(p, l, on, k, dt) {
    const o = (p.wet = Math.max(0, Math.min(1, (p.wet ?? 0) + (on ? dt : -dt) * 1.8))),
      w = ramp(o, 0, .55),
      open = ramp(o, .4, 1);
    if (o <= 0) return false;
    p.give(`umbrella${k % CLOTHS.length}`);
    const s = Math.sin(l.a),
      c = Math.cos(l.a);
    p.thing.children[0].scale.set(.12 + .88 * open, .12 + .88 * open, 1.5 - .5 * open);
    p.root.updateMatrixWorld(true);
    p.grasp(
      'armR',
      H1.set(l.x + s * .24 - c * .1, l.y + 1.2, l.z + c * .24 + s * .1),
      G5.set(s, .1, c).normalize(),
      G6.set(c, .06, -s),
      P3.set(-c * .5, -1, s * .5),
      w,
    );
    return true;
  }
  /** Shovelling: in, up, a turn of the shoulders to throw it aside, and back. The shovel lies along the right hand, the left has its end. */
  dig(p, l, t) {
    const u = t % 3.3,
      into = ramp(u, .15, .6) * (1 - ramp(u, .85, 1.35)),
      up = ramp(u, .85, 1.4) * (1 - ramp(u, 2.15, 2.8)),
      aside = ramp(u, 1.35, 1.8) * (1 - ramp(u, 2.2, 2.9)),
      s = Math.sin(l.a),
      c = Math.cos(l.a),
      at = (r, f, h, v) => v.set(l.x + s * f + c * r, l.y + h, l.z + c * f - s * r);
    p.root.updateMatrixWorld(true);
    p.spine?.quaternion.multiply(Q.setFromAxisAngle(Z, .8 + .3 * into - .28 * up));
    p.root.updateMatrixWorld(true);
    const way = G5.set(
        s * .8 - c * (.3 + .55 * aside),
        -.62 - .08 * into + .56 * up,
        c * .8 + s * (.3 + .55 * aside),
      ).normalize(),
      hand = at(.22, .31 + .05 * into, .93 + .1 * up, H1).addScaledVector(
        way,
        .455,
      ); /* held across the body: the end of the handle by the left hip, clear of the belly */
    p.grasp('armR', hand, way, G6.set(0, 1, 0), P3.set(-c * .9, -.6, s * .9), 1);
    p.thing.updateWorldMatrix(true, true);
    p.grasp(
      'armL',
      p.thing.children[1].getWorldPosition(H2),
      way,
      G6.set(0, -1, 0) /* the crossbar, wherever the right hand really got it to */,
      P3.set(c * .9, -.1, -s * .9),
      1,
    );
  }
  /** Bending to a pallet with a bucket: down to it, a few moments' work with the free hand, and up. */
  load(p, l, t, len) {
    const w = ramp(t, .2, .9) * (1 - ramp(t, len - .8, len - .1)),
      s = Math.sin(l.a),
      c = Math.cos(l.a),
      k = Math.sin(t * 4.2);
    if (w <= 0) return;
    p.root.updateMatrixWorld(true);
    p.spine?.quaternion.multiply(Q.setFromAxisAngle(Z, .95 * w));
    p.root.updateMatrixWorld(true);
    p.reach(
      'armL',
      H1.set(l.x + s * (.55 + .06 * k) + c * .12, l.y + .95 + .06 * Math.abs(k), l.z + c * (.55 + .06 * k) - s * .12),
      P3.set(c * .8, -.6, -s * .8),
      w,
    );
  }
  /** At a shelf: every so often a hand goes out to something on it. */
  browse(p, l, t) {
    const u = t % 5.5,
      w = ramp(u, .4, 1) * (1 - ramp(u, 1.7, 2.4));
    if (w <= 0) return;
    const s = Math.sin(l.a),
      c = Math.cos(l.a),
      y = [1.25, .95, 1.45][Math.floor(t / 5.5) % 3];
    p.root.updateMatrixWorld(true);
    p.reach('armL', H1.set(l.x + s * .52 + c * .12, y, l.z + c * .52 - s * .12), P3.set(c * .8, -.7, -s * .8), w);
  }
  /** The nurse at a bedside: both hands over the sheet, smoothing it out from the middle, then a moment's rest. */
  tend(p, l, t) {
    const u = t % 9,
      w = ramp(u, .3, 1.1) * (1 - ramp(u, 6, 7));
    if (w <= 0) return;
    const s = Math.sin(l.a),
      c = Math.cos(l.a),
      out = .1 + .14 * (.5 - .5 * Math.cos(u * 2.1));
    this.bend(p, l, .42 * w);
    for (const [arm, k] of [
      ['armL', 1],
      ['armR', -1],
    ])
      p.reach(
        arm,
        H1.set(l.x + s * .7 + c * k * out, groundAt(l.x, l.z) + .79, l.z + c * .7 - s * k * out),
        P3.set(c * k * .8, .1, -s * k * .8),
        w,
      );
  }
  /** Leaning forward from the hips by `by` radians, whatever else the body is doing. */
  bend(p, l, by) {
    p.root.updateMatrixWorld(true);
    const b = p.spine;
    b.getWorldQuaternion(Q2);
    Q3.setFromAxisAngle(H2.set(Math.cos(l.a), 0, -Math.sin(l.a)), by).multiply(Q2);
    b.quaternion.copy(b.parent.getWorldQuaternion(Q2).invert()).multiply(Q3);
    p.root.updateMatrixWorld(true);
  }
  /** A plate carried in front of you in both hands. Leaves where it is in `plateAt`, for render/shops.js. */
  carry(p, l) {
    const s = Math.sin(l.a),
      c = Math.cos(l.a);
    p.root.updateMatrixWorld(true);
    const b = p.hips.getWorldPosition(G5),
      at = (this.plateAt = { x: l.x + s * .4, y: b.y + .17, z: l.z + c * .4 });
    for (const [arm, o] of [
      ['armL', 1],
      ['armR', -1],
    ])
      p.reach(
        arm,
        H1.set(at.x + c * o * .135 - s * .05, at.y - .01, at.z - s * o * .135 - c * .05),
        P3.set(c * o * .7, -1, -s * o * .7),
        1,
      );
  }
  /** Playing pool: the cue stood beside you while you wait or walk; down over it for a shot, the front hand on the cloth for a bridge,
   *  the back one drawing it. Leaves where the cue is in `cues`, for render/pool.js. Right-handed, unless the table is in the way. */
  cue(p, l, f, id, dt, now) {
    const k = f.men.findIndex((m) => m.id === id),
      m = f.men[k];
    if (k < 0 || !p) return;
    const up = f.men[f.turn] === m && (f.phase === 'aim' || (f.phase === 'roll' && f.t < .75));
    p.over = Math.max(0, Math.min(1, (p.over ?? 0) + (up ? dt : -dt) * 2.6));
    const w = p.over * p.over * (3 - 2 * p.over),
      s = Math.sin(l.a),
      c = Math.cos(l.a),
      A = (this.cues[k] = { tip: new THREE.Vector3(), dir: new THREE.Vector3() });
    if (up || !p.shot) p.shot = shotCue(f, { tip: new THREE.Vector3(), dir: new THREE.Vector3() }, now);
    const q = p.shot,
      floorY = l.y,
      tall = floorY + CUE + .02;
    A.tip.set(l.x + s * .2 - c * .3, tall, l.z + c * .2 + s * .3).lerp(q.tip, w);
    A.dir.set(0, -1, 0).lerp(q.dir, w).normalize();
    if (w > 0) {
      /* down over the table, looking along it */
      const bx = TABLE.x + q.white.x + q.dir.x * .26,
        bz = TABLE.z + q.white.z + q.dir.z * .26,
        far = Math.hypot(bx - l.x, bz - l.z);
      p.root.position.x -= s * .1 * w;
      p.root.position.z -= c * .1 * w;
      this.bend(p, l, Math.max(.82, Math.min(1.24, .82 + (far - .55) * .6)) * w);
      for (const b of [p.neck, p.head]) b?.quaternion.multiply(Q.setFromAxisAngle(Z, -.44 * w));
      p.root.updateMatrixWorld(true);
    }
    const lefty =
        w > .02 && (l.x - TABLE.x - q.white.x) * -Math.cos(f.aim) + (l.z - TABLE.z - q.white.z) * Math.sin(f.aim) > .12,
      back = lefty ? 'armL' : 'armR',
      front = lefty ? 'armR' : 'armL',
      o = lefty ? 1 : -1,
      hold = H1.copy(A.tip).addScaledVector(A.dir, .42 + .74 * w),
      pole = P3.set(c * o * (1 - .4 * w), -1 + 1.9 * w, -s * o * (1 - .4 * w));
    p.grasp(
      back,
      hold,
      G5.copy(A.dir)
        .multiplyScalar(-1)
        .lerp(H2.set(s, .15, c), 1 - w)
        .normalize(),
      G6.set(-c * o, 0, s * o),
      pole,
      1,
    );
    if (w > 0) {
      /* the bridge: under the cue, as near the white as that arm reaches; on the cushion if it is over it */
      const B = p.limbs[front],
        S0 = B[0].getWorldPosition(G4),
        long = S0.distanceTo(B[1].getWorldPosition(H1)) + B[1].getWorldPosition(H1).distanceTo(B[2].getWorldPosition(H2)) + .07,
        at = H2;
      let u = .16;
      for (; u < 1; u += .02) {
        at.set(TABLE.x + q.white.x + q.dir.x * u, TABLE.y + .03, TABLE.z + q.white.z + q.dir.z * u);
        if (at.distanceTo(S0) < long) break;
      }
      const over = Math.abs(at.x - TABLE.x) > TABLE.l || Math.abs(at.z - TABLE.z) > TABLE.w;
      at.y = Math.min(q.tip.y + q.dir.y * u - .028, over ? TABLE.y + .085 : TABLE.y + .06);
      if (over) at.y = Math.max(at.y, TABLE.y + .072);
      this.flat(p, front, at, G5.copy(q.dir).multiplyScalar(-1).setY(0).normalize(), P3.set(-c * o, -.5, s * o), w);
    }
  }
  /** A hand laid palm down at `at`, the fingers along `way`. */
  flat(p, arm, at, way, pole, w) {
    p.reach(arm, H1.copy(at).addScaledVector(way, -.09), pole, w);
    const h = p.limbs[arm][2],
      x = G1.copy(way).normalize(),
      y = G2.set(0, -1, 0).addScaledVector(x, x.y).normalize(),
      z = G3.crossVectors(x, y);
    h.parent.getWorldQuaternion(Q2).invert();
    Q3.setFromRotationMatrix(M2.makeBasis(x, y, z));
    h.quaternion.slerp(Q2.multiply(Q3), w);
    h.updateMatrixWorld(true);
  }
  /** Leo: in at the door, down on the stool, and playing. */
  pianist(s, dt, now, camera, voices) {
    const L = pianist(s),
      h = L ? this.handFor(LEO) : this.servers[LEO];
    if (!h) return;
    if (!L) {
      if (!h.at.off) {
        h.p.show(-1);
        h.at.off = true;
      }
      return;
    }
    const i = this.list.length + 5,
      at = L.phase === 'at',
      m = voices?.mouth(LEO) ?? null,
      u = playing(s);
    this.last[i] = h.at;
    this.place(h.p, i, at ? STOOL : L, dt, now, camera, {
      hide: false,
      down: false,
      want: at ? { sit: 1 } : { idle: 1 },
      mouth: m,
      look: m && at ? Math.atan2(s.player.x - STOOL.x, s.player.z - STOOL.z) : null,
    });
    if (at) {
      this.perch(h.p, STOOL);
      if (this.seatW(h.p) > .8)
        this.piano(h.p, { x: STOOL.x, z: STOOL.z, a: STOOL.a, y: h.at.y }, u?.room === 'grand' ? u : null, u ? s.t - u.t0 : 0);
    }
  }
  /** At the piano: each hand goes to the keys that sound, the right to the tune and the left to what is under it, and drops as they are struck. */
  piano(p, l, u, t) {
    const T = u && tuneOf(u.k),
      s = Math.sin(l.a),
      c = Math.cos(l.a),
      sway = u ? Math.sin(t * 1.7) * .03 : 0;
    this.bend(p, l, .16 + sway);
    this.keys ??= { armL: -.25, armR: .2 };
    for (const arm of ['armL', 'armR']) {
      const R = arm === 'armR';
      let last = null,
        next = null;
      if (T)
        for (const n of T.notes) {
          if (R !== (n[4] === 'lead') || n[4] === 'brush') continue;
          if (n[0] <= t) last = n;
          else {
            next = n;
            break;
          }
        }
      const x = (n) => Math.max(-.58, Math.min(.58, ((n[1] - 64) / 30) * .6)),
        soon = next && last ? ramp(t, next[0] - Math.min(.3, (next[0] - last[0]) * .7), next[0]) : 1,
        want = !T ? (R ? .2 : -.25) : last && next ? x(last) + (x(next) - x(last)) * soon : last ? x(last) : next ? x(next) : 0;
      this.keys[arm] += (want - this.keys[arm]) * .4;
      const k = this.keys[arm],
        hit = last ? Math.max(0, 1 - (t - last[0]) / .16) : 0,
        lift = last && next ? Math.sin(Math.PI * soon) * .035 : .01;
      this.flat(
        p,
        arm,
        H2.set(l.x + s * .57 - c * k, l.y + .775 + lift - .014 * hit, l.z + c * .57 + s * k),
        G5.set(s, -.18, c).normalize(),
        P3.set(c * (R ? -1 : 1), -.7, -s * (R ? -1 : 1)),
        1,
      );
      p.fist(arm, .3 + .12 * hit);
    }
  }
  /** Something out of a pocket: up to the mouth and down, twice. */
  snack(p, l, t) {
    const w = Math.max(ramp(t, .25, .7) * (1 - ramp(t, 1.15, 1.45)), ramp(t, 1.5, 1.85) * (1 - ramp(t, 2.2, 2.6)));
    if (w <= 0) return;
    const s = Math.sin(l.a),
      c = Math.cos(l.a);
    p.root.updateMatrixWorld(true);
    const h = p.head.getWorldPosition(G5);
    p.reach('armR', H2.set(h.x + s * .15 - c * .06, h.y - .07, h.z + c * .15 + s * .06), P3.set(-c, -1, s), w);
  }
  /** In bed: on their back under the quilt, the head on the pillow. */
  asleep(e, w, dt, now) {
    const p = e.p,
      l = this.last[e.i],
      s = Math.sin(w.a),
      c = Math.cos(w.a),
      side = .38;
    p.show(0);
    l.off = true;
    p.hips.position.copy(p.hipRest);
    p.pose({ idle: 1 }, 0, dt, now * .4, {});
    p.root.rotation.order = 'YXZ';
    const k = w.at?.k ?? 1,
      q = k * k * (3 - 2 * k);
    p.root.rotation.set((-Math.PI / 2) * q, w.a, 0);
    p.root.position.set(
      w.x + (s * .92 + c * side) * q,
      (w.lv ?? 0) + .6 * Math.sin((q * Math.PI) / 2),
      w.z + (c * .92 - s * side) * q,
    );
  }
  /** At the stove: one hand stirs, the other holds the pan. */
  stir(p, w, now) {
    const s = Math.sin(w.a),
      c = Math.cos(w.a),
      t = now * 2.6,
      y = (w.lv ?? 0) + 1.08,
      at = (r, f, h, v) => v.set(w.x + s * f + c * r, y + h, w.z + c * f - s * r);
    p.root.updateMatrixWorld(true);
    p.reach('armR', at(-.12 + Math.sin(t) * .05, .42 + Math.cos(t) * .04, .06, P2), P3.set(-c * .5, -1, s * .5), .95);
    p.reach('armL', at(.2, .4, .02, P1), P3.set(c * .5, -1, -s * .5), .8);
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
    const cx = camera.position.x,
      cz = camera.position.z;
    [...list]
      .sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))
      .slice(0, 6)
      .forEach((m) => {
        let e = this.extras.get(m.id);
        if (!e) {
          const used = new Set([...this.extras.values()].map((x) => x.i));
          let i = base;
          while (used.has(i)) i++;
          const seat = m.slot != null ? (this.faces?.get(m.car) ?? m.slot) % CREW.length : null,
            id = m.model ?? CREW[(seat ?? m.look) % CREW.length];
          e = {
            i,
            p: new Person(
              id,
              70 + i,
              this.assets,
              this.q,
              m.who
                ? topOf(+m.who.slice(1), m.model, this.assets.people[m.model].cloth)
                : m.model
                  ? null
                  : new THREE.Color(seat != null ? HUES[seat] : HUES[(m.look >> 3) % HUES.length]),
            ),
          };
          /* a driver out on an errand looks as they did at the wheel */ e.p.root.traverse((o) => {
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
        if (m.errand) {
          // a driver out of their car for a moment: getting out, round the front, at the shop, back and in
          const k = s.traffic.findIndex((c) => c.id === m.car),
            n = s.cars.length + k,
            car = cars.at[n],
            E = m.errand;
          const hose =
            E.pump != null &&
            (((m.phase === 'go' || m.phase === 'back') && E.way?.length === (m.phase === 'go' ? 1 : 2)) || m.phase === 'shop');
          p.give(
            hose
              ? 'nozzle'
              : m.phase === 'back' || m.phase === 'board'
                ? E.has
                : m.phase === 'go' || (m.phase === 'shop' && m.t < E.wait * .45)
                  ? E.drop
                  : null,
          ); /* a paper bought, or a parcel taken to the door */
          if (k >= 0 && car && (m.phase === 'alight' || m.phase === 'board')) {
            const far = Math.hypot(car.x - camera.position.x, car.z - camera.position.z);
            if (far > 70) {
              p.show(-1);
              return;
            }
            p.show(far < this.q.crowd * .14 + 2 ? 0 : far < 24 ? 1 : 2);
            const K = KIND[kind] ?? KIND.saloon,
              u = m.phase === 'alight' ? TIME.in * (1 - Math.min(1, m.t / TIME.out)) : Math.min(TIME.in, m.t);
            if (u >= TIME.in) this.seated(p, car, kind, 1, 1, null, dt, now, { steer: true });
            else this.climb(p, car, n, K, kind, 1, u, 1, false, null, cars, dt, now, {});
            Object.assign(l, { x: m.x, z: m.z, a: m.a, y: groundAt(m.x, m.z), s: 0, off: false });
            return;
          }
          this.place(p, e.i, m, dt, now, camera, {
            hide: m.phase === 'shop' && E.inside,
            down: false,
            want: { idle: 1 },
            look: null,
            mouth: null,
            mood: null,
          });
          if (hose) {
            if (m.phase === 'shop' && k >= 0)
              this.pour(p, capAt(s.traffic[k], 1), l, ramp(m.t, .1, .6) * (1 - ramp(m.t, E.wait - .5, E.wait)), false);
            this.held.push({ pump: E.pump, side: m.z > PUMPS[E.pump].z ? 1 : -1, hand: p.thing });
          }
          return; /* in at a shop door: indoors till they come out */
        }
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
  /** Getting in, riding and getting out. Returns true while a car has this person. The rules say when each thing happens (core
   *  boarding: the last step, the door, the seat) for you; for the others, whom the rules just place, the drawing walks them round. */
  board(p, i, o, id, side, cars, game, dt, now, camera, talk) {
    const l = this.last[i],
      list = game.state.cars,
      you = o === game.state.player;
    if (id && l.car !== id) {
      l.trip = { in: true, t: 0, walk: !l.off, done: l.off, side: o.board?.side ?? side };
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
    if (you && this.flap && this.flap.t < 1.2) {
      this.flap.t += dt;
      /* once a frame, from the player's own call: the door of the car you jumped from */ if (cars.at[this.flap.n])
        cars.hold(this.flap.n, this.flap.side, Math.max(0, 1 - Math.max(0, this.flap.t - .35) * 1.4));
    }
    const trip = l.trip;
    if (!trip) return false;
    const its = l.car ?? trip.car;
    let n = list.findIndex((c) => c.id === its),
      c = list[n];
    if (n < 0 && !you) {
      const k = game.state.traffic.findIndex((q) => q.id === its);
      if (k >= 0) {
        n = list.length + k;
        c = game.state.traffic[k];
      }
    } /* somebody driving their own car is out in the traffic */
    const at = cars.at[n];
    if (!at || !c) {
      l.trip = null;
      return false;
    }
    const kind = kindOf(c),
      K = KIND[kind],
      two = !!K.bike,
      by = trip.side ?? side,
      over = side > 0 && by < 0 && !two,
      full = two ? TIME.mount : TIME.in + (over ? TIME.across : 0),
      spot = spotAt({ kind, x: at.x, z: at.z, a: at.a }, by);
    // How far into it: `u` runs from 0, a hand going to the door, to `full`, sat and ready. Getting out is the same run backwards.
    let u = full,
      from = null,
      go = 1;
    const b = you ? o.board : null;
    if (b?.crawl) return this.crawl(p, l, at, K, kind, o, b, camera, dt, now);
    if (you) {
      if (b && !b.out) {
        const t = b.t - b.walk;
        if (t < 0) {
          from = b.from;
          go = b.t / b.walk;
          u = 0;
        } else u = !b.pull || t < .8 ? t : t < .8 + b.pull ? .8 : t - b.pull;
      } else if (b) u = full * (1 - b.t / b.len);
      else if (!trip.in) u = 0;
    } else if (trip.in && !trip.done) {
      if (trip.walk) {
        // on their way round to the door
        const q = skirt({ ...c, x: at.x, z: at.z, a: at.a }, l, spot),
          d = Math.hypot(q.x - l.x, q.z - l.z),
          pace = 2.1 * dt;
        l.s += (2.1 - l.s) * Math.min(1, dt * 8);
        trip.t += dt;
        if (Math.hypot(spot.x - l.x, spot.z - l.z) < pace + .03 || trip.t > 9 || Math.abs(at.v) > 1.5) {
          trip.walk = false;
          trip.t = Math.abs(at.v) > 1.5 ? 9 : 0;
        } else {
          l.x += ((q.x - l.x) / d) * pace;
          l.z += ((q.z - l.z) / d) * pace;
          l.a += turnTo(l.a, Math.atan2(q.x - l.x, q.z - l.z)) * Math.min(1, dt * 9);
          l.y = groundAt(l.x, l.z);
          return this.stroll(p, l, at, dt, now, camera, talk);
        }
      }
      trip.t += dt * (Math.abs(at.v) > 1.5 ? 2.4 : 1);
      u = Math.min(full, trip.t);
      if (u >= full) trip.done = true;
    } else if (!trip.in) {
      trip.t += dt;
      u = full * (1 - trip.t / (two ? TIME.dismount : TIME.out));
    }
    if (!trip.in && u <= 0) {
      // out, and the door shut: the rest of the way on foot, round the car if it stands between
      if (!trip.out) {
        trip.out = true;
        Object.assign(l, {
          x: spot.x,
          z: spot.z,
          a: at.a - by * (two ? .5 : 1.35),
          y: groundAt(spot.x, spot.z),
          s: 0,
          off: false,
        });
      }
      const d = Math.hypot(o.x - l.x, o.z - l.z);
      if (you || d < .5 || d > 9 || (trip.t += dt) > 12) {
        l.trip = null;
        return false;
      }
      const q = skirt({ ...c, x: at.x, z: at.z, a: at.a }, l, o),
        e = Math.hypot(q.x - l.x, q.z - l.z) || 1,
        v = 2.1 + d * .25;
      l.s = v;
      l.x += ((q.x - l.x) / e) * Math.min(e, v * dt);
      l.z += ((q.z - l.z) / e) * Math.min(e, v * dt);
      l.a += turnTo(l.a, Math.atan2(q.x - l.x, q.z - l.z)) * Math.min(1, dt * 9);
      l.y = groundAt(l.x, l.z);
      return this.stroll(p, l, at, dt, now, camera, talk);
    }
    l.off = false;
    l.s = 0;
    const seat = over ? -1 + 2 * ramp(u, TIME.in - .1, full - .15) : side;
    if (u >= full) {
      l.x = at.x;
      l.z = at.z;
    } else if (!from) {
      l.x = spot.x;
      l.z = spot.z;
      l.a = at.a - by * 1.35;
    }
    if (!p) return true;
    const far = Math.hypot(at.x - camera.position.x, at.z - camera.position.z);
    if (far > 70) {
      p.show(-1);
      return true;
    }
    p.show(far < this.q.crowd * .14 + 2 ? 0 : far < 24 ? 1 : 2);
    if (u >= full) {
      this.seated(p, at, kind, seat, 1, null, dt, now, { steer: seat > .95, ...talk });
      return true;
    }
    if (from) {
      // the last step to the door, turning to it
      const k = go,
        d = Math.hypot(spot.x - from.x, spot.z - from.z),
        head = d > .25 ? Math.atan2(spot.x - from.x, spot.z - from.z) : from.a,
        face = at.a - by * (two ? .5 : 1.35),
        a = head + turnTo(head, face) * ramp(k, .55, 1);
      l.x = from.x + (spot.x - from.x) * k;
      l.z = from.z + (spot.z - from.z) * k;
      l.y = groundAt(l.x, l.z);
      l.a += turnTo(l.a, a) * Math.min(1, dt * 12);
      l.s = d > .25 ? 1.9 : 0;
      return this.stroll(p, l, at, dt, now, camera, talk);
    }
    if (two) this.mount(p, at, K, kind, by, u, dt, now, talk);
    else this.climb(p, at, n, K, kind, by, u, seat, over, b, cars, dt, now, talk);
    return true;
  }
  /** Somebody on foot whom the drawing moves itself: on the way to a car door, or away from one. */
  stroll(p, l, at, dt, now, camera, { look = null, mouth = null } = {}) {
    l.off = false;
    if (!p) return true;
    const far = Math.hypot(l.x - camera.position.x, l.z - camera.position.z);
    if (far > 70) {
      p.show(-1);
      return true;
    }
    p.show(far < this.q.crowd * .14 + 2 ? 0 : far < 24 ? 1 : 2);
    const w = Math.min(1, l.s / 1.2);
    p.root.position.set(l.x, l.y, l.z);
    p.root.rotation.order = 'YXZ';
    p.root.rotation.set(0, l.a, 0);
    p.pose({ walk: w, idle: 1 - w }, l.s, dt, now, { look, mouth });
    return true;
  }
  /** Into a car seat, `u` seconds after a hand goes to the handle: the door opens on its hinge with the hand on it, a step into the
   *  gap, the near foot over the sill, down and in with the head low, the other foot, the door pulled to, hands to the wheel.
   *  By the passenger's door (`over`) you then slide across. Points are each model's own (core/doors.js, KIND). */
  climb(p, at, n, K, kind, by, u, seat, over, b, cars, dt, now, { look = null, mouth = null } = {}) {
    const D = DOOR[kind] ?? DOOR.saloon,
      hip = p.facts.hip,
      sn = Math.sin(at.a),
      cs = Math.cos(at.a),
      arc = (t, a, e) => Math.sin(Math.PI * Math.max(0, Math.min(1, (t - a) / (e - a))));
    const street = (x, z, up, v) => {
        v.set(at.x + cs * x + sn * z, 0, at.z - sn * x + cs * z);
        v.y = groundAt(v.x, v.z) + up;
        return v;
      },
      inside = (x, y, z, v) => v.set(x, y, z).applyMatrix4(at.M);
    const open = ramp(u, .28, .8) * (1 - ramp(u, 1.74, 2.02)),
      phi = -by * open * 1.05,
      swing = (x, z) => {
        const dx = x - by * D[0],
          dz = z - D[1];
        return [by * D[0] + dx * Math.cos(phi) + dz * Math.sin(phi), D[1] - dx * Math.sin(phi) + dz * Math.cos(phi)];
      };
    if (open > 0) cars.hold(n, by, open);
    const step = ramp(u, .72, 1.12),
      down = ramp(u, 1.0, 1.52),
      move = ramp(u, 1.06, 1.66),
      turn = ramp(u, .8, 1.55),
      sx = K.seat[0] * seat,
      gapZ = (D[2] + K.seat[2]) / 2 + .1;
    const T = b?.pull ? b.t - b.walk : 0,
      aside = b?.pull ? .42 * ramp(T, .4, .85) * (1 - ramp(T, .6 + b.pull, 1.0 + b.pull)) : 0; // pulling somebody out, you step back to let them by
    const hips = H1.copy(street(by * (D[0] + .5 - .2 * step + aside), D[2] + .06 + (gapZ - D[2] - .06) * step, hip, P1)),
      sat = inside(sx, K.seat[1] + (over ? .07 * arc(u, TIME.in - .1, TIME.in + TIME.across - .15) : 0), K.seat[2], P2);
    hips.x += (sat.x - hips.x) * move;
    hips.z += (sat.z - hips.z) * move;
    hips.y += (sat.y - hips.y) * down;
    p.root.quaternion.setFromAxisAngle(Y, at.a - by * 1.35 * (1 - turn)).slerp(Q4.setFromRotationMatrix(at.M), move);
    const duck = arc(u, .95, 1.75);
    if (duck > 0)
      p.root.quaternion.multiply(Q4.setFromAxisAngle(X, .3 * duck)).multiply(Q4.setFromAxisAngle(Z, by * .3 * duck));
    p.pose({ sit: down, idle: 1 - down }, 0, dt, now, { look: u > 1.8 ? look : null, mouth });
    if (duck > 0) p.spine?.quaternion.multiply(Q.setFromAxisAngle(Z, .35 * duck));
    p.root.position.set(0, 0, 0);
    p.root.updateMatrixWorld(true);
    p.hips.getWorldPosition(P2);
    p.root.position.copy(hips).sub(P2);
    p.root.updateMatrixWorld(true);
    this.duckIn(p, at, K, ramp(u, 1.25, 1.6));
    // Feet: planted where they stand, then over the sill one after the other, and along the floor if you slide across.
    const firm = ramp(u, .72, .95),
      near = by > 0 ? 'legR' : 'legL',
      late = by > 0 ? 'legL' : 'legR',
      foot = (leg, x0, z0, t0, t1) => {
        const t = ramp(u, t0, t1),
          o = leg === 'legL' ? .1 : -.1,
          lag = over
            ? -1 + 2 * ramp(u, TIME.in + (leg === 'legL' ? -.1 : .25), TIME.in + TIME.across - (leg === 'legL' ? .45 : .1))
            : seat,
          into = ramp(t, 0, .6),
          on = t * t,
          a = street(x0 + by * aside, z0, .1, P1),
          e = inside(K.seat[0] * lag + o, K.floor + .1, K.seat[2] + .62, P2);
        {
          const X = (e.x - a.x) * cs - (e.z - a.z) * sn,
            Zz = (e.x - a.x) * sn + (e.z - a.z) * cs;
          a.x += cs * X * into + sn * Zz * on;
          a.z += -sn * X * into + cs * Zz * on;
          a.y += (e.y - a.y) * into;
        }
        /* in over the sill first, then forward: clear of the open door */ a.y +=
          .16 * arc(u, t0, t1) + (over ? .06 * Math.abs(Math.sin((Math.PI * (lag + 1)) / 2)) : 0);
        p.reach(leg, a, P3.set(by * .35 * (1 - t), .7, 1 - .5 * t).transformDirection(at.M), firm);
      };
    foot(near, by * (D[0] + .26), gapZ - .12, .92, 1.36);
    foot(late, by * (D[0] + .4), gapZ + .16, 1.4, 1.78);
    // Hands: the one nearer the hinge works the door, from outside and then from the seat; the other goes to the wheel, or steadies you.
    const arm = by > 0 ? 'armL' : 'armR',
      other = by > 0 ? 'armR' : 'armL',
      grip = ramp(u, .02, .24) * (1 - ramp(u, .5, .72)),
      shut = ramp(u, 1.52, 1.74) * (1 - ramp(u, 2.0, 2.16)),
      low = P3.set(by * .6, -1, -.2)
        .transformDirection(at.M)
        .clone();
    if (grip > 0) {
      const [hx, hz] = swing(by * (D[0] + .04), D[2] + .07);
      p.grasp(
        arm,
        inside(hx, D[3], hz, P2),
        G5.set(-by * .8, .25, .25).transformDirection(at.M),
        G6.set(-by * .3, 1, 0).transformDirection(at.M),
        low,
        grip,
      );
    }
    if (shut > 0) {
      const [hx, hz] = swing(by * (D[0] - .2), D[2] + .34);
      p.grasp(
        arm,
        inside(hx, D[3] - .12, hz, P2),
        G5.set(by * .6, .1, .8).transformDirection(at.M),
        G6.set(by, -.2, 0).transformDirection(at.M),
        low,
        shut,
      );
    }
    const brace = ramp(u, 1.1, 1.4) * (over ? 1 - ramp(u, TIME.in + .3, TIME.in + .6) : 1),
      wheelAt = (arm, o, w) => {
        const [wx, wy, wz, r] = K.wheel;
        p.grasp(
          arm,
          inside(wx + o * r, wy + .03, wz - .02, P2),
          G5.set(-o * .2, .35, 1).transformDirection(at.M),
          G6.set(-o, -.25, .1).transformDirection(at.M),
          low,
          w,
        );
      };
    if (brace > 0) {
      if (by > 0) wheelAt(other, -1, brace);
      else p.reach(other, inside(-.05, K.seat[1] + .02 + .4 * (1 - ramp(u, 1.6, 2)), K.seat[2] + .12, P2), low, brace * .8);
    }
    if (over) {
      const a = ramp(u, TIME.in + .15, TIME.in + .6),
        e = ramp(u, TIME.in + .6, TIME.in + TIME.across - .05);
      wheelAt('armL', 1, a);
      wheelAt('armR', -1, e);
    } else if (by > 0) {
      wheelAt('armL', 1, ramp(u, 2.02, 2.2));
    }
    if (b?.pull && b.t > b.walk + .8 && b.t < b.walk + .8 + b.pull) {
      const h = Math.sin((Math.PI * (b.t - b.walk - .8)) / b.pull);
      for (const [q, o] of [
        ['armL', .18],
        ['armR', -.18],
      ])
        p.reach(q, inside(by * (D[0] - .3 + .3 * (1 - h) + aside), K.floor + .9, K.seat[2] + o, P2), P3.set(0, -1, 0), h);
    } // both hands in at the door, pulling the driver out
  }
  /** Out of a car that lies on its roof or its side: along the ground on the elbows, through the window, then up by way of one knee. */
  crawl(p, l, at, K, kind, o, b, camera, dt, now) {
    l.off = false;
    l.s = 0;
    l.x = o.x;
    l.z = o.z;
    l.a = o.a;
    l.y = groundAt(o.x, o.z);
    if (!p) return true;
    const far = Math.hypot(l.x - camera.position.x, l.z - camera.position.z);
    if (far > 70) {
      p.show(-1);
      return true;
    }
    p.show(far < this.q.crowd * .14 + 2 ? 0 : far < 24 ? 1 : 2);
    const hip = p.facts.hip,
      up = ramp(b.t, 1.55, b.len - .1),
      k = 1 - Math.pow(1 - Math.min(1, b.t / 1.6), 1.4),
      fx = Math.sin(o.a),
      fz = Math.cos(o.a),
      pull = b.t * 7,
      kneel = Math.sin(Math.PI * up);
    const back = 1.75 * (1 - k),
      hx = o.x - fx * (back + .25 * (1 - up)),
      hz = o.z - fz * (back + .25 * (1 - up)),
      y = groundAt(hx, hz),
      on = (fw, sd, h, v) => {
        v.set(hx + fx * fw + fz * sd, 0, hz + fz * fw - fx * sd);
        v.y = groundAt(v.x, v.z) + h;
        return v;
      };
    p.root.quaternion
      .setFromAxisAngle(Y, o.a)
      .multiply(Q4.setFromAxisAngle(X, 1.42 * (1 - ramp(b.t, 1.6, b.len - .3))))
      .multiply(Q4.setFromAxisAngle(Z, .09 * Math.sin(pull) * (1 - up)));
    p.pose({ idle: 1 }, 0, dt, now, {});
    p.neck.quaternion.multiply(Q.setFromAxisAngle(Z, -.45 * (1 - up)));
    p.head.quaternion.multiply(Q.setFromAxisAngle(Z, -.45 * (1 - up)));
    if (kneel > 0) p.spine?.quaternion.multiply(Q.setFromAxisAngle(Z, .35 * kneel));
    p.root.position.set(0, 0, 0);
    p.root.updateMatrixWorld(true);
    p.hips.getWorldPosition(P2);
    p.root.position.set(hx, y + .2 + (hip - .2) * up + .02 * Math.abs(Math.sin(pull)), hz).sub(P2);
    p.root.updateMatrixWorld(true);
    for (const [arm, sd] of [
      ['armL', 1],
      ['armR', -1],
    ]) {
      const w = 1 - ramp(b.t, 1.9, 2.25),
        go = Math.sin(pull) * sd;
      if (w > 0)
        p.reach(
          arm,
          on(.62 + .2 * go - .15 * up, sd * .3, .06 + .06 * Math.max(0, Math.cos(pull) * sd), P2),
          P3.set(fz * sd, .5, -fx * sd),
          w,
        );
    } // pulling along on the forearms, then pushing up off the hands
    for (const [leg, sd] of [
      ['legL', 1],
      ['legR', -1],
    ]) {
      const go = Math.sin(pull) * -sd,
        first = sd > 0 ? ramp(b.t, 1.6, 2.0) : ramp(b.t, 1.9, 2.4),
        a = on(-.72 + .16 * go, sd * .16, .1, P1),
        e = on(.25 * (1 - up), sd * .11, .1, P2);
      a.lerp(e, first);
      a.y += .07 * Math.sin(Math.PI * first);
      p.reach(
        leg,
        a,
        P3.set(fz * sd * .8 * (1 - up) + fx * (.2 + up), .35 * (1 - up), -fx * sd * .8 * (1 - up) + fz * (.2 + up)),
        1,
      );
    }
    return true;
  }
  /** Onto a motorcycle or a bicycle, `u` from 0 to TIME.mount: close up to it, hands to the grips, the far leg swung over behind the saddle, weight down, the near foot last. */
  mount(p, at, K, kind, by, u, dt, now, { look = null, mouth = null } = {}) {
    const B = K.bike,
      hip = p.facts.hip,
      sn = Math.sin(at.a),
      cs = Math.cos(at.a),
      arc = (a, e) => Math.sin(Math.PI * Math.max(0, Math.min(1, (u - a) / (e - a)))),
      w = B.bars[0],
      wide = (HANDLING[kind] ?? HANDLING.roadbike).width / 2 + .49;
    const street = (x, z, up, v) => {
        v.set(at.x + cs * x + sn * z, 0, at.z - sn * x + cs * z);
        v.y = groundAt(v.x, v.z) + up;
        return v;
      },
      on = (x, y, z, v) => v.set(x, y, z).applyMatrix4(at.M);
    const close = ramp(u, 0, .38),
      across = ramp(u, .5, 1.0),
      settle = ramp(u, .85, 1.22),
      lie = ramp(u, .7, 1.25),
      z0 = -.12 + (K.seat[2] + .02 + .12) * close;
    const hips = H1.copy(street(by * (wide + (.3 - wide) * close), z0, hip + .03 * arc(.45, 1.0), P1)),
      sat = on(K.seat[0], K.seat[1], K.seat[2], P2);
    if (!B.motor) {
      street(0, K.seat[2] + .2, Math.min(hip - .01, K.seat[1]), sat);
    }
    hips.x += (sat.x - hips.x) * across;
    hips.z += (sat.z - hips.z) * across;
    hips.y += (Math.min(hips.y, sat.y + .16) - hips.y) * across;
    hips.y += (sat.y - hips.y) * settle;
    p.root.quaternion
      .setFromAxisAngle(Y, at.a - by * .5 * (1 - ramp(u, .2, .7)))
      .slerp(Q4.setFromRotationMatrix(at.M), settle);
    p.root.quaternion
      .multiply(Q4.setFromAxisAngle(X, .22 * arc(.1, 1.2)))
      .multiply(Q4.setFromAxisAngle(Z, by * .16 * arc(.4, 1.05)));
    p.pose({ sit: lie, idle: 1 - lie }, 0, dt, now, { look, mouth });
    p.root.position.set(0, 0, 0);
    p.root.updateMatrixWorld(true);
    p.hips.getWorldPosition(P2);
    p.root.position.copy(hips).sub(P2);
    p.root.updateMatrixWorld(true);
    this.crouch(p, B, at, ramp(u, .9, 1.3) * (B.motor ? 1 : .5));
    const firm = ramp(u, .3, .5),
      swing = by > 0 ? 'legR' : 'legL',
      stay = by > 0 ? 'legL' : 'legR',
      t = ramp(u, .45, 1.08),
      top = Math.max(K.seat[1] - .02, .66);
    // the far foot: off the ground, up behind the saddle, down on the other side
    const a = street(by * .2, z0 - .12, .1, H2),
      m = on(-by * .02, top, K.seat[2] - .5, P2),
      e = t < 1 ? street(-by * .24, K.seat[2] + .12, .1, P1) : street(-by * .24, K.seat[2] + .12, .1, P1),
      q = 1 - t;
    a.set(
      a.x * q * q + 2 * m.x * q * t + e.x * t * t,
      a.y * q * q + (4 * m.y - a.y - e.y) * q * t + e.y * t * t,
      a.z * q * q + 2 * m.z * q * t + e.z * t * t,
    );
    p.reach(swing, a, P3.set(-by * (.5 + .5 * arc(.45, 1.08)), .25, 1).transformDirection(at.M), firm);
    p.reach(stay, street(by * .24, K.seat[2] + .1, .1, P2), P3.set(by * .3, .2, 1).transformDirection(at.M), firm);
    for (const [arm, o] of [
      ['armL', 1],
      ['armR', -1],
    ]) {
      const k = o === by ? ramp(u, .05, .36) : ramp(u, .16, .5);
      p.grasp(
        arm,
        on(w * o * .92, B.bars[1] + .01, B.bars[2], P2),
        G5.set(-o * .25, -.25, 1).transformDirection(at.M),
        G6.set(0, -1, -.1).transformDirection(at.M),
        P3.set(o * .7, -1, -.3).transformDirection(at.M),
        k,
      );
    }
  }

  update(game, dt, now, camera, cars) {
    this.everyone(game, dt, now, camera, cars);
    this.rise();
    floor.y = 0;
  }
  everyone(game, dt, now, camera, cars) {
    floor.y = 0;
    const rain = game.weather().rain ?? 0,
      s = game.state,
      me = CAST.length,
      you = s.player,
      partner = game.talkingTo,
      voices = this.voices,
      sight = viewed(s);
    this.frame++;
    this.now = now;
    this.cues = [];
    this.coat = you.coat;
    if (this.list[me]) (this.outfit ??= new Outfit(this.list[me])).wear(you);
    CAST.forEach((c, i) => {
      const n = s.npcs[c.id],
        spot = roomSpot(s, c.id, sight),
        cutting = this.chair && c.id === 'marlo' && spot && !spot.walk,
        sp = cutting ? ROOMS.tailor.barber : spot,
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
        wet =
          rain > .18 &&
          !c.warden &&
          !sp &&
          !n.inside &&
          !n.riding &&
          !(n.alarm > 0) &&
          !(n.down > 0) &&
          dice(i + 60, game.day(), 83) < .6,
        habit = c.warden || wet ? null : [null, 'paper', 'drink', null][(i * 5 + Math.floor(now / 50)) % 4],
        busy = habit && !mine && !mouth && !chat && !pal && !(n.alarm > 0) && still > 2.5;
      if (busy) want = { [habit]: 1 };
      if (!(this.list[i]?.wet > 0)) this.list[i]?.give(busy ? habit : null); // something to do while standing about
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
        this.place(this.list[i], i, { x: sp.x, z: sp.z, a: sp.sit || sp.walk ? sp.a : (look ?? sp.a) }, dt, now, camera, {
          hide: false,
          down: false,
          want: sp.sit ? { sit: 1 } : want,
          look,
          mouth,
          mood: mine ? this.temper : null,
        });
        if (sp.sit) this.perch(this.list[i], sp);
        if (sp.cue && s.pool?.on) this.cue(this.list[i], this.last[i], s.pool, c.id, dt, now);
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
      if ((wet || this.list[i]?.wet > 0) && !n.inside) this.umbrella(this.list[i], this.last[i], wet, i, dt);
    });
    /* There are only a few figures for the drivers of the whole town: the nearest cars have them, and a car keeps its own for as long as it is near. */
    const face = (this.faces ??= new Map()),
      by = s.traffic
        .map((c, k) => ({ c, at: cars.at[s.cars.length + k] }))
        .filter((q) => q.at && !q.c.park?.out && !q.c.commute)
        .map((q) => ({
          c: q.c,
          d: Math.hypot(q.at.x - camera.position.x, q.at.z - camera.position.z) - (face.has(q.c.id) ? 3 : 0),
        }))
        .filter((q) => q.d < 48)
        .sort((a, b) => a.d - b.d)
        .slice(0, this.crew.length); /* out on an errand: motorists() draws them; at the wheel of their own: walkers() */
    for (const id of [...face.keys()]) if (!by.some((q) => q.c.id === id)) face.delete(id);
    for (const { c } of by)
      if (!face.has(c.id)) {
        const used = new Set(face.values()),
          first = +c.id.slice(1) % this.crew.length;
        let f = first;
        while (used.has(f)) f = (f + 1) % this.crew.length;
        face.set(c.id, f);
      }
    {
      const used = new Set(face.values());
      this.crew.forEach((p, k) => {
        if (!used.has(k)) p.show(-1);
      });
    }
    s.traffic.forEach((c, k) => {
      const f = face.get(c.id),
        at = cars.at[s.cars.length + k];
      if (f === undefined || !at) return;
      const p = this.crew[f],
        far = Math.hypot(at.x - camera.position.x, at.z - camera.position.z);
      p.show(far < 12 ? 1 : 2);
      this.seated(p, at, kindOf(c), 1, 1, null, dt, now);
    });
    this.held = [];
    this.motorists(game, dt, now, camera, cars, voices);
    this.walkers(game, dt, now, camera, cars);
    const serving = sight ? onDuty(s, sight, game.hour()) : null;
    Object.entries(this.servers).forEach(([id, h], k) => {
      if (!h || HANDS[id].piano) return;
      if (id === serving) {
        h.home = null;
        return;
      }
      const w =
        !h.at.off && (h.home || (HANDS[id].room === sight && !isOpen(sight, game.hour()))) ? this.homeward(h, id, you, dt) : null;
      if (!w) {
        h.home = null;
        h.p.show(-1);
        h.at.off = true;
        return;
      }
      const i = this.list.length + 1 + (k % 3),
        m = voices?.mouth(id) ?? null;
      this.last[i] = h.at;
      this.place(h.p, i, w, dt, now, camera, { hide: false, down: false, want: { idle: 1 }, mouth: m }); /* on the way home */
    });
    this.pianist(s, dt, now, camera, voices);
    const hand = serving && this.handFor(serving);
    if (hand) {
      const k = hand.p,
        cutting = this.chair && game.server(sight) === serving && ROOMS[sight].barber,
        sp = HANDS[serving].aide
          ? this.helper(hand, ROOMS[sight], game.server(sight) === serving, cutting, you, dt)
          : cutting || ROOMS[sight].staff;
      {
        const i = this.list.length,
          m = voices?.mouth(serving) ?? null;
        this.last[i] = hand.at;
        this.place(
          k,
          i,
          { x: sp.x, z: sp.z, a: cutting || sp.busy || you.room !== sight ? sp.a : Math.atan2(you.x - sp.x, you.z - sp.z) },
          dt,
          now,
          camera,
          { hide: false, down: false, want: m ? { [speaking(m.feel, m.turn)]: 1 } : { idle: 1 }, mouth: m },
        );
        if (cutting && this.list[me]) this.snip(k, this.list[me], now);
        else if (sp.tidy > 1.5) {
          if (sight === 'clinic') this.tend(k, hand.at, sp.tidy);
          else this.browse(k, hand.at, sp.tidy);
        }
      }
    }
    floor.y = you.lv ?? 0;
    const mine = voices?.mouth('you') ?? null;
    if (you.ride && you.ride.phase !== 'go' && this.list[me]) {
      this.bused(this.list[me], me, you, game, cars, dt, now, camera, { mouth: mine, you: true });
      const l = this.last[me];
      if (Math.hypot(camera.position.x - l.x, camera.position.z - l.z) < .75) this.list[me].show(-1);
      return;
    }
    this.last[me].bus = false;
    if (this.board(this.list[me], me, you, you.car, 1, cars, game, dt, now, camera, { mouth: mine })) return;
    const open = brollyUp(game),
      dryer =
        !!this.list[me] &&
        !you.car &&
        !you.room &&
        !you.home &&
        !you.sitting &&
        !you.tray &&
        !you.snack &&
        !you.fuel &&
        !you.basket &&
        !(you.can > 0) &&
        (open || this.list[me].wet > 0);
    const cup = this.cuppa(you, now),
      sip = cup && cup.t < 10.85 && cup.still;
    const F = you.fuel,
      inHand =
        F &&
        F.pump !== null &&
        (F.phase === 'over' ||
          F.phase === 'pour' ||
          F.phase === 'back' ||
          (F.phase === 'take' && F.t > .4) ||
          (F.phase === 'hang' && F.t < .35));
    this.list[me]?.give(
      inHand
        ? 'nozzle'
        : (you.can > 0 || F?.pump === null) && !you.cargo && !you.room && (!F || F.pump === null)
          ? 'can'
          : you.cargo
            ? 'parcel'
            : dryer
              ? 'umbrella1'
              : you.light && you.keeps?.torch && !you.snack && !you.basket && !you.tray
                ? 'torch'
                : you.snack
                  ? /milk|lemonade|tonic/.test(you.snack.k)
                    ? 'drink'
                    : 'bite'
                  : you.basket
                    ? 'basket'
                    : you.tray?.at && you.sitting
                      ? 'fork'
                      : sip || cup?.hold || you.sitting?.table
                        ? 'drink'
                        : null,
    );
    if (this.list[me]?.thing && this.list[me].holds === 'drink') this.list[me].thing.visible = !!cup?.hold;
    /* in the hand all along, seen only once it is picked up: the hand can then aim so the cup in it meets the one on the counter */ const other =
      partner && s.npcs[partner];
    if (this.list[me]) {
      const b = this.list[me];
      b.stoop += ((this.work && !you.hidden ? 1 : 0) - b.stoop) * Math.min(1, dt * 5);
    }
    const mineNow = this.work?.to
      ? { ...you, a: Math.atan2(this.work.to.x - you.x, this.work.to.z - you.z) }
      : cup
        ? { ...you, x: cup.x, z: cup.z }
        : you;
    this.place(this.list[me], me, mineNow, dt, now, camera, {
      hide: you.hidden,
      down: false,
      want: other
        ? { [mine ? speaking(mine.feel, mine.turn) : listening(voices?.mouth(partner)?.feel, me, now)]: 1 }
        : you.cargo
          ? { hold: 1 }
          : cup?.still
            ? { drink: 1 }
            : { idle: 1 },
      mouth: mine,
      look: other ? Math.atan2((roomSpot(s, partner) ?? other).x - you.x, (roomSpot(s, partner) ?? other).z - you.z) : null,
    });
    if (cup && this.list[me]) this.sip(this.list[me], this.last[me], cup);
    if (this.list[me]) {
      if (dryer) this.umbrella(this.list[me], this.last[me], open, 1, dt);
      else this.list[me].wet = 0;
    }
    if (you.tray && !you.sitting && this.list[me]) this.carry(this.list[me], this.last[me]);
    else this.plateAt = null;
    if (you.snack && this.list[me]) {
      const b = this.list[me];
      if (b.thing) b.thing.visible = true;
      this.snack(b, this.last[me], you.snack.t);
    }
    if (s.pool?.on && this.list[me]) this.cue(this.list[me], this.last[me], s.pool, 'you', dt, now);
    if (F && this.list[me]) {
      // at the pump
      const p = this.list[me],
        l = this.last[me],
        c = s.cars.find((q) => q.id === F.car);
      if (F.phase === 'take') this.lift(p, F.pump, l, ramp(F.t, 0, .4) * (1 - ramp(F.t, .5, .8)));
      else if (F.phase === 'hang') this.lift(p, F.pump, l, ramp(F.t, 0, .3) * (1 - ramp(F.t, .35, .6)));
      else if (F.phase === 'pour' && c) this.pour(p, capAt(c, F.side), l, ramp(F.t, 0, .5), F.pump === null);
      if (inHand && p.thing) this.held.push({ pump: F.pump, side: F.lift.z > PUMPS[F.pump].z ? 1 : -1, hand: p.thing });
    }
    if (s.t - (you.rapped ?? -9) < 1.5 && s.t >= you.rapped && !you.car && !you.sitting && this.list[me])
      this.knock(this.list[me], this.last[me], s.t - you.rapped); /* at somebody's front door */
    if (you.sitting && this.list[me] && !you.car) {
      const b = you.sitting.bench;
      this.place(this.list[me], me, b.lie ? { x: you.x, z: you.z, a: b.a } : { x: b.x, z: b.z, a: b.a }, dt, now, camera, {
        hide: false,
        down: false,
        want: { sit: 1 },
        mouth: mine,
      });
      this.perch(this.list[me], b);
      if (you.sitting.piano && this.seatW(this.list[me]) > .8) {
        const u = playing(s);
        this.piano(this.list[me], { x: b.x, z: b.z, a: b.a, y: this.last[me].y }, u, u ? s.t - u.t0 : 0);
      }
      if (you.sitting.table && this.list[me].thing) {
        this.list[me].thing.visible = true;
        this.company(this.list[me], this.last[me], b.base ?? 0, now, !!mine);
      }
      if (you.tray?.at && you.tray.t > .9) this.eat(this.list[me], you.tray.at, this.last[me], you.tray.t);
    } // on a street bench, a sofa, or at a table with a plate
    if (this.chair && this.list[me] && !you.car) {
      this.place(this.list[me], me, { x: this.chair.x, z: this.chair.z, a: this.chair.a }, dt, now, camera, {
        hide: false,
        down: false,
        want: { sit: 1 },
        mouth: mine,
      });
      this.perch(this.list[me], this.chair);
    } // in the barber's chair
    if (!you.car && !you.sitting && this.list[me]) {
      const l = this.last[me],
        near = Math.hypot(camera.position.x - l.x, camera.position.y - (you.lv ?? 0) - 1.45, camera.position.z - l.z);
      this.close = near < (this.close ? 1.15 : .95);
      if (this.close) this.list[me].show(-1);
    } /* a wall right behind you, in a room or an alley: you see with your own eyes, not past your own ear */
  }
}
