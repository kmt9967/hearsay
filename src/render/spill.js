// The light that shops, signs and forecourts throw on the street at night. Every shop window, lit sign and lamp under a
// canopy is noted here as the town is drawn; then they are painted together on one small map of the town, a metre to the
// dot, which every material reads. However many there are, they cost one look-up. A shop's light goes out when the shop
// shuts, in the window and on the street alike: then only its own patch of the map is painted again.
import * as THREE from 'three';
import { HOURS } from '../core/city.js';
import { BAKED, shared } from './materials.js';

const LIGHTS = [],
  TUBES = [],
  C = new THREE.Color();
export function forget() {
  LIGHTS.length = TUBES.length = 0;
}
/** What has been noted so far, for the tests. */
export const noted = () => ({ lights: LIGHTS, tubes: TUBES });
/** A light at x, z facing nx, nz (0, 0 for one that shines all round): its colour, how strong, how far it reaches, half its width. */
export const spill = (x, z, nx, nz, color, power = 1, reach = 5, half = 0, hours = null) =>
  LIGHTS.push({ x, z, nx, nz, color, power, reach, half, hours });
/** When a shop front is lit: [opens, shuts, what is left burning after that]. The shops with a room behind the door keep the hours on
 *  the door (core/city.js); the others keep hours of their own, by where they stand. One in four leaves a small lamp on all night. */
export function shopHours(id, x, z) {
  const d = (n) => {
      const v = Math.sin(Math.round(x * 2) * 12.9898 + Math.round(z * 2) * 78.233 + n * 37.719) * 43758.5453;
      return v - Math.floor(v);
    },
    own = HOURS[id];
  return [own ? own[0] : 7 + Math.floor(d(1) * 5) / 2, own ? own[1] : 17.5 + Math.floor(d(2) * 11) / 2, d(3) < .25 ? .3 : 0];
}
/** How much of its light a front gives at an hour (paneMaterial in materials.js says the same of the window). */
export const burning = (h, hour) => (!h || (hour >= h[0] && hour < h[1]) || hour + 24 < h[1] ? 1 : h[2]);
/** A lit tube or panel: middle, size, heading, colour. */
export const tube = (x, y, z, w, h, d, a, color) => TUBES.push({ x, y, z, w, h, d, a, color });

const W = Math.round(BAKED.w),
  D = Math.round(BAKED.d);
let sum = null,
  data = null;
/** Adds a light to the sums, or takes it away again: the corners of the patch it changed. */
function add(l, share) {
  C.set(l.color);
  const R = l.reach + l.half,
    px = -l.nz,
    pz = l.nx,
    round = !l.nx && !l.nz;
  for (let j = Math.max(0, Math.floor(l.z - R - BAKED.z)); j < Math.min(D, l.z + R - BAKED.z); j++)
    for (let i = Math.max(0, Math.floor(l.x - R - BAKED.x)); i < Math.min(W, l.x + R - BAKED.x); i++) {
      const dx = i + .5 + BAKED.x - l.x,
        dz = j + .5 + BAKED.z - l.z,
        out = round ? 1 : dx * l.nx + dz * l.nz;
      if (out < -.8) continue;
      const along = round ? 0 : Math.max(0, Math.abs(dx * px + dz * pz) - l.half),
        d = round ? Math.hypot(dx, dz) : Math.hypot(along, Math.max(0, out)),
        k = Math.max(0, 1 - d / l.reach);
      if (!k) continue;
      const v = share * l.power * k * k * Math.min(1, (out + .8) / .8),
        o = (j * W + i) * 3;
      sum[o] += C.r * v;
      sum[o + 1] += C.g * v;
      sum[o + 2] += C.b * v;
    }
  return [
    Math.max(0, Math.floor(l.x - R - BAKED.x)),
    Math.max(0, Math.floor(l.z - R - BAKED.z)),
    Math.min(W, Math.ceil(l.x + R - BAKED.x)),
    Math.min(D, Math.ceil(l.z + R - BAKED.z)),
  ];
}
function put([i0, j0, i1, j1]) {
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      const k = j * W + i;
      for (let c = 0; c < 3; c++)
        data[k * 4 + c] = Math.min(255, Math.sqrt(Math.min(1, Math.max(0, sum[k * 3 + c]) / 2)) * 255 + 1e-3);
      data[k * 4 + 3] = 255;
    }
}

/** Paints the map, as it is at some hour. */
export function castSpill(hour = 20) {
  sum = new Float32Array(W * D * 3);
  data = new Uint8Array(W * D * 4);
  for (const l of LIGHTS) {
    l.on = burning(l.hours, hour);
    if (l.on) add(l, l.on);
  }
  put([0, 0, W, D]);
  const map = new THREE.DataTexture(data, W, D);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  if (shared.uSpill.value.image.width > 1) shared.uSpill.value.dispose();
  shared.uSpill.value = map;
}
/** A shop opens or shuts: its patch, and no more than one in a picture. True when something changed. */
export function relight(hour) {
  if (!sum) return false;
  const l = LIGHTS.find((q) => q.hours && burning(q.hours, hour) !== q.on);
  if (!l) return false;
  const on = burning(l.hours, hour);
  put(add(l, on - l.on));
  l.on = on;
  shared.uSpill.value.needsUpdate = true;
  return true;
}

/** The tubes themselves. Returns what sets them for the hour: n is 0 by day and 1 at night. */
export function tubes(scene) {
  if (!TUBES.length) return () => {};
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, TUBES.length),
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0);
  TUBES.forEach((t, k) => {
    mesh.setMatrixAt(
      k,
      M.compose(new THREE.Vector3(t.x, t.y, t.z), Q.setFromAxisAngle(Y, t.a), new THREE.Vector3(t.w, t.h, t.d)),
    );
    mesh.setColorAt(k, C.set(t.color));
  });
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return (n) => {
    mat.color.setScalar(.42 + 2.2 * n);
  };
}
