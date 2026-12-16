// Everything that stands still: streets, houses, quay, lamps, sky and sea. Built from code, no model files.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS, DEPTH, DOORS, NODES, NX, NZ, PLACES, SHORE, WIDTH, blockRect } from '../core/city.js';
import { STEP_AT } from '../core/night.js';
import { Rng } from '../core/rng.js';
import { Builder, color } from './builder.js';
import { dress, life, rainfall, signs, tree } from './dressing.js';
import { facade, radial, seaMaterial, shared, skyMaterial } from './materials.js';

const WALLS = {
  hill: ['#c9b8a0', '#b7a9b4', '#a9b5a8'], terraces: ['#b5745a', '#a8685f', '#c18d62', '#8f6a6e'],
  market: ['#c99a5b', '#b98068', '#7f9a92', '#c4a77d'], works: ['#8a8078', '#7b7f86', '#94796a'], docks: ['#6d8189', '#8b7466', '#7a8c7c'],
};
const PAVE = { hill: '#8d8f86', terraces: '#8b8580', market: '#978c7c', works: '#7b7c80', docks: '#80858a' };
const ROWS = ['hill', 'hill', 'terraces', 'market', 'works', 'docks'];
const ROOFS = ['#4b4550', '#5a4246', '#3f4a55', '#6a4a42'];
export const SIGN = {
  council: '#d8c27a', cafe: '#e0704c', bar: '#4fb3a5', market: '#e0b04c', press: '#d8d2c4', tailor: '#b55a9a', garage: '#4c8ec2',
  warden: '#3c6fb0', clinic: '#e8e4da', customs: '#3c6fb0', works: '#c9a23c', chapel: '#bcb4d8', home: '#8fb26a', manor: '#9c5a7c',
};

function streets(b) {
  b.box(-2, -3, -2, WIDTH + 2, 0, SHORE, '#3a3f49');
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const r = blockRect(i, j);
    b.box(r.x0 - 2.4, 0, r.z0 - 2.4, r.x1 + 2.4, 0.14, r.z1 + 2.4, PAVE[ROWS[j]]);
  }
  const open = (q) => (q - 6) % 44 > 8 && (q - 6) % 44 < 40;
  for (let j = 0; j <= NZ; j++) for (let x = 2; x < WIDTH; x += 5) if (open(x)) b.box(x, 0, j * 44 + 5.9, x + 2.2, 0.02, j * 44 + 6.1, '#8f8c80');
  for (let i = 0; i <= NX; i++) for (let z = 2; z < DEPTH; z += 5) if (open(z)) b.box(i * 44 + 5.9, 0, z, i * 44 + 6.1, 0.02, z + 2.2, '#8f8c80');
  b.box(-2, 0, SHORE - 1.2, WIDTH + 2, 0.5, SHORE, '#a39a8a');
}

function houses(b, rng) {
  BUILDINGS.forEach((h, k) => {
    const col = color(rng.pick(WALLS[h.district])).offsetHSL(rng.range(-.012, .012), rng.range(-.05, .05), rng.range(-.04, .04)), roof = rng.pick(ROOFS);
    b.box(h.x0, 0, h.z0, h.x1, h.h, h.z1, col, { wall: h.place || h.district === 'market' ? 2 : 1, seed: k * 5 + 1, top: roof });
    b.box(h.x0 - .25, h.h - .5, h.z0 - .25, h.x1 + .25, h.h, h.z1 + .25, col.clone().multiplyScalar(.78), { top: roof });
    if (h.district !== 'works' && rng.chance(.72)) b.gable(h.x0, h.z0, h.x1, h.z1, h.h, rng.range(2, 3.6), roof);
    else for (let n = 0; n < 2; n++) {
      const x = rng.range(h.x0 + 1, h.x1 - 3), z = rng.range(h.z0 + 1, h.z1 - 3);
      b.box(x, h.h, z, x + 1.8, h.h + rng.range(.8, 2), z + 1.8, '#5c5d66');
    }
    const cx = rng.range(h.x0 + 1, h.x1 - 2), cz = rng.range(h.z0 + 1, h.z1 - 2);
    b.box(cx, h.h, cz, cx + .9, h.h + 4.2, cz + .9, '#6b4a44');
    if (!h.place) return;
    // A striped awning, a sign board and a dark door mark the places that matter.
    const s = PLACES[h.place].door === 's', z = s ? h.z1 : h.z0, o = s ? 1 : -1, m = (h.x0 + h.x1) / 2, c = SIGN[h.place] ?? '#cccccc';
    const front = (x0, y0, x1, y1, out, paint) => b.box(x0, y0, Math.min(z, z + o * out), x1, y1, Math.max(z, z + o * out), paint);
    front(m - .9, 0, m + .9, 2.5, .12, '#2e2a2e');
    for (let n = 0; n < 8; n++) front(m - 6 + n * 1.5, 2.95, m - 4.5 + n * 1.5, 3.1, 1.5, n % 2 ? '#e9e2d0' : c);
    front(m - 3.4, 3.35, m + 3.4, 4.3, .25, c);
  });
  // A dome-like council tower and the chapel spire give the skyline something to steer by.
  for (const [id, w, h, c] of [['council', 4, 24, '#c9bd9c'], ['chapel', 2.4, 21, '#b8b0a6']]) {
    const d = DOORS[id], z = d.z - 9;
    b.box(d.x - w, 0, z - w, d.x + w, h, z + w, c, { wall: 1, seed: 900 });
    b.spire(d.x, z, w, h, w * 3, '#4f6f6a');
  }
}

function market(b) {
  const r = blockRect(...PLACES.market.at);
  for (let n = 0; n < 9; n++) {
    const x = r.x0 + 3 + (n % 3) * 10, z = r.z0 + 3 + Math.floor(n / 3) * 10, c = ['#d06a4a', '#4f9c8f', '#d9a441', '#8c5a94'][n % 4];
    b.box(x, .14, z, x + 5, 1.1, z + 2, '#7c5f45'); b.box(x, 1.1, z, x + 5, 1.35, z + 1.9, ['#c8553d', '#d8b24a', '#7fa05a'][n % 3]);
    for (const px of [0, 4.8]) for (const pz of [0, 2.3]) b.box(x + px, .14, z + pz, x + px + .15, 2.8, z + pz + .15, '#5b4636');
    b.gable(x - .2, z - .4, x + 5.2, z + 2.9, 2.7, .9, c);
  }
}

function garden(b, rng) {
  const g = blockRect(...PLACES.lantern.at);
  b.box(g.x0, .14, g.z0, g.x1, .2, g.z1, '#54704f');
  b.box(g.x0 + 14, .2, g.z0, g.x0 + 18, .23, g.z1, '#a3977f'); b.box(g.x0, .2, g.z0 + 14, g.x1, .23, g.z0 + 18, '#a3977f');
  for (let n = 0; n < 20; n++) {
    const x = g.x0 + rng.range(2, 30), z = g.z0 + rng.range(2, 30), s = rng.range(.8, 1.25);
    if (Math.abs(x - g.x0 - 16) < 4 || Math.abs(z - g.z0 - 16) < 4 || Math.hypot(x - g.x0 - 16, z - g.z0 - 16) < 10) continue;
    const c = color(rng.pick(['#4d7350', '#5d8054', '#3f6650', '#b9803f']));
    tree(b, x, z, s, c, rng);
  }
}

/** The step people speak from, and eight poles with lanterns round it. The lanterns burn on Lantern Night. */
const POLES = Array.from({ length: 8 }, (_, k) => { const a = (k + .5) * Math.PI / 4; return [STEP_AT.x + Math.sin(a) * 8.6, STEP_AT.z + Math.cos(a) * 8.6]; });
function lanterns(scene) {
  const b = new Builder(), c = STEP_AT; b.box(c.x - 1.5, .2, c.z - 1.2, c.x + 1.5, .34, c.z + 1.2, '#7c5f45'); b.box(c.x - 1.1, .34, c.z - .9, c.x + 1.1, .46, c.z + .9, '#8f7052');
  for (const [x, z] of POLES) { b.box(x - .06, .2, z - .06, x + .06, 3.7, z + .06, '#5b4636'); b.box(x - .25, 3.7, z - .25, x + .25, 3.78, z + .25, '#2c3038'); }
  const paper = new Builder(); POLES.forEach(([x, z], k) => { paper.box(x - .26, 3.02, z - .26, x + .26, 3.66, z + .26, ['#ffb45c', '#ff8f6b', '#ffe2a8', '#f7a6c0'][k % 4]); });
  const m = new THREE.Mesh(paper.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), posts = new THREE.Mesh(b.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb45c', transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending, map: radial(), fog: false })); glow.position.set(c.x, .26, c.z);
  scene.add(m, posts, glow); return (on) => { m.visible = glow.visible = on; };
}

function harbour(b, rng) {
  const boat = (x, z, l, w, c, burnt = false) => {
    const big = w > 3, y = big ? 1.5 : .9;                                       // the deck
    b.hull(x, z, l, w, y + .1, c, burnt ? '#1c1817' : '#8a6a48', burnt ? '#3a302c' : '#e6dfcf');
    if (big && burnt) {                                                          // what the fire left: ribs, half a wall, a bent funnel
      for (let n = 0; n < 9; n++) for (const s of [-1, 1]) b.box(x + s * w * .62 - .12, y, z + l * (.16 + n * .06), x + s * w * .62 + .12, y + 1 + ((n * 7 + s) % 5) * .42, z + l * (.16 + n * .06) + .24, '#1d1816');
      b.box(x - w * .6, y, z + l * .14, x + w * .6, y + 1.7, z + l * .16, '#2b2320'); b.box(x - .7, y, z + l * .34, x + .7, y + 2.1, z + l * .34 + 1.4, '#241d1b'); b.box(x - .1, y + 2.1, z + l * .34, x + 1.3, y + 3.2, z + l * .34 + 1.4, '#1d1816');
    } else if (big) {
      b.box(x - w * .66, y, z + l * .14, x + w * .66, y + 2.7, z + l * .6, '#e6dfcf', { wall: 1, seed: 33, top: '#b9ad96' }); b.box(x - w * .5, y + 2.7, z + l * .42, x + w * .5, y + 5, z + l * .58, '#efe6d2', { wall: 1, seed: 35, top: '#b5543c' });
      b.box(x - .8, y + 2.7, z + l * .24, x + .8, y + 6.4, z + l * .24 + 1.6, '#b5543c'); b.box(x - .86, y + 5.6, z + l * .24 - .06, x + .86, y + 6.5, z + l * .24 + 1.66, '#1f2733');
      for (const s of [-1, 1]) { b.box(x + s * w * .8 - .5, y + 1.5, z + l * .2, x + s * w * .8 + .5, y + 2.2, z + l * .33, '#d98a3d'); for (let n = 0; n < 8; n++) b.box(x + s * w * .5 - .04, y + 2.7, z + l * (.15 + n * .035), x + s * w * .5 + .04, y + 3.6, z + l * (.15 + n * .035) + .08, '#dfe3ea'); }
      b.box(x - .08, y, z + l * .8, x + .08, y + 5, z + l * .8 + .16, '#5b4636');
    } else if (w < 3 && rng.next() < .5) b.box(x - w * .5, y, z + l * .18, x + w * .5, y + 1.25, z + l * .42, '#e6dfcf', { top: '#7c4a38' });
    if (!burnt && w < 3) { b.box(x - .07, 1.3, z + l * .7, x + .07, 7.4, z + l * .7 + .14, '#5b4636'); b.box(x - .05, 2.5, z + l * .15, x + .05, 2.6, z + l * .7, '#5b4636'); b.box(x - .12, 2.6, z + l * .18, x + .12, 2.95, z + l * .68, '#d8cfb8'); }
  };
  for (const id of ['wreck', 'ferry']) {
    const r = blockRect(...PLACES[id].at), d = DOORS[id];
    for (let n = 0; n < 9; n++) {
      const x = rng.range(r.x0 + 2, r.x1 - 4), z = rng.range(r.z0 + 2, r.z0 + 18), s = rng.range(1, 2.2);
      b.box(x, .14, z, x + s, .14 + s, z + s, rng.pick(['#8a6a48', '#5f7f86', '#9c5a44']));
    }
    b.box(d.x - 4, -.6, SHORE - 1, d.x + 4, .12, SHORE + 34, '#6b5a48');
    for (let n = 0; n < 7; n++) for (const o of [-4, 3.6]) b.box(d.x + o, -3, SHORE + n * 5, d.x + o + .4, 1.1, SHORE + n * 5 + .4, '#4a3d33');
  }
  boat(DOORS.wreck.x + 9.5, SHORE + 5, 24, 4, '#2a2423', true); boat(DOORS.ferry.x - 10, SHORE + 5, 26, 4.4, '#33566b');
  for (let n = 0; n < 7; n++) boat(90 + n * 19 + rng.range(-4, 4), SHORE + rng.range(4, 16), 7, 1.5, rng.pick(['#b5543c', '#3f7f86', '#d9b45a', '#e6dfcf']));
  const x = WIDTH + 30, z = SHORE + 70;                                         // the lighthouse
  b.box(x, -3, z, x + 22, 2, z + 22, '#4c4f52'); b.box(x + 7, 2, z + 7, x + 15, 30, z + 15, '#e6dfcf', { wall: 1, seed: 71 }); b.box(x + 6, 30, z + 6, x + 16, 34, z + 16, '#b5543c');
  for (let n = 0; n < 26; n++) {                                                 // hills behind the town
    const hx = -90 + n * 20 + rng.range(-6, 6), h = rng.range(8, 30);
    b.box(hx, -4, -60 - h, hx + 26, h, -34, color('#46566a').clone().offsetHSL(0, 0, rng.range(-.02, .03)));
  }
}

function lamps(scene) {
  const spots = NODES.filter((_, k) => k % 2 === 0).map((n) => [n.x, n.z]), M = new THREE.Matrix4();
  for (let x = 20; x < WIDTH; x += 22) spots.push([x, SHORE - 3]);
  const post = mergeGeometries([new THREE.CylinderGeometry(.07, .11, 4.2, 6).translate(0, 2.1, 0), new THREE.CylinderGeometry(.3, .2, .6, 6).translate(0, 4.4, 0)]);
  const lamp = new THREE.InstancedMesh(post, new THREE.MeshLambertMaterial({ color: '#2c3038' }), spots.length);
  const glow = new THREE.MeshBasicMaterial({ color: '#ffb45c', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: radial(), fog: false });
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), glow, spots.length);
  const at = new THREE.Float32BufferAttribute(spots.flatMap(([x, z]) => [x, 4.45, z]), 3);
  const halo = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', at), new THREE.PointsMaterial({ color: '#ffc27a', size: 3.4, map: radial(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  spots.forEach(([x, z], k) => { lamp.setMatrixAt(k, M.makeTranslation(x, 0, z)); pool.setMatrixAt(k, M.makeTranslation(x, .17, z)); });
  lamp.castShadow = true;
  scene.add(lamp, pool, halo);
  return (n) => { glow.opacity = n * .8; halo.material.opacity = n * .85; pool.visible = halo.visible = n > .02; };
}

// Sky through the day: hour, top, horizon, sun colour, sun strength, ambient strength.
const KEYS = [
  [0, '#0d1630', '#2a3f68', '#9db4ea', .95, 1.15], [5, '#1b2a50', '#4a5478', '#9db4ea', .9, 1.1], [6.6, '#5b7fb0', '#f0a878', '#ffb27a', 1.7, .95],
  [9, '#5f9cc9', '#cfe0dc', '#fff0d6', 2.5, 1.2], [15, '#5a96c6', '#d6e2d8', '#ffeccc', 2.5, 1.2], [18, '#50689e', '#f2a56c', '#ff9d5c', 2.1, 1],
  [20, '#27346a', '#c46a6a', '#d98a8a', 1.1, 1.05], [21.5, '#111c3c', '#33466f', '#9db4ea', .95, 1.15], [24.01, '#0d1630', '#2a3f68', '#9db4ea', .95, 1.15],
].map(([h, a, c, s, i, m]) => ({ h, a: color(a), c: color(c), s: color(s), i, m }));

export function buildWorld(scene) {
  const b = new Builder(), rng = new Rng(99);
  streets(b); houses(b, rng); market(b); garden(b, rng); harbour(b, rng); dress(b, new Rng(7));
  const town = new THREE.Group(), walls = facade();
  for (const g of b.pieces(66)) { const m = new THREE.Mesh(g, walls); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; town.add(m); }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 700, 60, 46).rotateX(-Math.PI / 2).translate(WIDTH / 2, -1.1, SHORE + 349), seaMaterial());
  const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 12), skyMaterial());
  const lampLight = lamps(scene), party = lanterns(scene), alive = life(scene, new Rng(8)), rain = rainfall(scene), wet = color('#8d949c'), hemi = new THREE.HemisphereLight('#fff', '#556', 1), sun = new THREE.DirectionalLight('#fff', 2);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0012; sun.shadow.normalBias = .06;
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 190 });
  scene.fog = new THREE.Fog('#8aa', 70, 330);
  scene.add(town, sea, sky, hemi, sun, sun.target); signs(scene);
  const top = new THREE.Color(), low = new THREE.Color(), white = color('#ffffff');

  return {
    sun,
    update(hour, t, focus, eye, sky0, festive) {
      party(festive);
      let k = 0; while (KEYS[k + 1].h <= hour) k++;
      const A = KEYS[k], B = KEYS[k + 1], f = (hour - A.h) / (B.h - A.h), mix = (n) => A[n] + (B[n] - A[n]) * f;
      top.lerpColors(A.a, B.a, f); low.lerpColors(A.c, B.c, f);
      const w = sky0 ?? { rain: 0, fog: 0 }, dull = Math.min(1, w.rain * .6 + w.fog * .8), lum = (low.r + low.g + low.b) / 3;
      const grey = wet.clone().multiplyScalar(Math.min(1.1, lum * 1.5 + .04)); top.lerp(grey, dull); low.lerp(grey, dull);
      scene.fog.near = 70 - 64 * w.fog - 36 * w.rain; scene.fog.far = 330 - 262 * w.fog - 120 * w.rain;
      sky.material.uniforms.uTop.value.copy(top); sky.material.uniforms.uLow.value.copy(low); scene.fog.color.copy(low);
      sea.material.uniforms.uSky.value.copy(low); sea.material.uniforms.uDeep.value.copy(top).multiplyScalar(.42);
      sun.color.lerpColors(A.s, B.s, f); sun.intensity = mix('i') * (1 - .78 * dull);
      hemi.color.copy(top).lerp(low, .4).lerp(white, .45); hemi.groundColor.copy(low).multiplyScalar(.5); hemi.intensity = mix('m') * 1.5;
      const n = hour < 5 || hour > 20.5 ? 1 : hour < 7 ? 1 - (hour - 5) / 2 : hour > 17.8 ? (hour - 17.8) / 2.7 : 0;
      shared.uNight.value = n; shared.uTime.value = t; lampLight(n); alive(t, low, n); if (eye) rain(t, eye, w.rain, low);
      const day = hour > 5.5 && hour < 20.5, q = day ? (hour - 5.5) / 15 : ((hour + 3.5) % 24) / 9, a = Math.PI * (.1 + .8 * q);
      const sx = Math.round(focus.x / 2) * 2, sz = Math.round(focus.z / 2) * 2;
      sun.target.position.set(sx, 0, sz); sun.position.set(sx + Math.cos(a) * 75, 32 + Math.sin(a) * 55, sz + 42);
      sky.position.set(focus.x, 0, focus.z);
    },
  };
}
