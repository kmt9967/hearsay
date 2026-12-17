// The map of Saltmarrow: a pure description of blocks, buildings, places and walkable corners.
// The same for every game, so players learn the town; only its people and secrets change.
import { Rng } from './rng.js';

export const BLOCK = 32, ROAD = 12, PITCH = BLOCK + ROAD, NX = 7, NZ = 6;
export const WIDTH = NX * PITCH + ROAD, DEPTH = NZ * PITCH + ROAD;
export const SHORE = DEPTH + 10;            // the quay ends here; beyond it is the harbour

const DISTRICTS = ['hill', 'hill', 'terraces', 'market', 'works', 'docks'];
// block "i,j" -> place. Every place has a door on the pavement south or north of its block.
export const PLACES = {
  council:  { name: 'Council House',      at: [3, 0], door: 's', kind: 'civic' },
  lantern:  { name: 'Lantern Gardens',    at: [1, 0], door: 's', kind: 'park' },
  manor:    { name: 'Vane House',         at: [5, 0], door: 's', kind: 'home' },
  chapel:   { name: 'Seamen\'s Chapel',   at: [0, 2], door: 's', kind: 'civic' },
  clinic:   { name: 'Dr. Osei\'s Clinic', at: [5, 2], door: 's', kind: 'work' },
  home:     { name: 'Your Room',          at: [2, 2], door: 's', kind: 'home' },
  market:   { name: 'Gull Market',        at: [3, 3], door: 's', kind: 'plaza' },
  cafe:     { name: 'Odile\'s Café',      at: [2, 3], door: 'n', kind: 'social' },
  press:    { name: 'The Saltmarrow Bell',at: [4, 3], door: 'n', kind: 'work' },
  tailor:   { name: 'SHOP', say: 'the SHOP', at: [1, 3], door: 's', kind: 'wardrobe' },
  warden:   { name: 'Warden Post',        at: [4, 2], door: 's', kind: 'law' },
  garage:   { name: 'Bram\'s Garage',     at: [1, 4], door: 's', kind: 'garage' },
  works:    { name: 'Cable Works',        at: [5, 4], door: 's', kind: 'work' },
  bar:      { name: 'The Drowned Bell',   at: [3, 5], door: 'n', kind: 'social' },
  customs:  { name: 'Harbour Office',     at: [5, 5], door: 's', kind: 'law' },
  wreck:    { name: 'Pier 4 (the wreck)', at: [1, 5], door: 's', kind: 'pier' },
  ferry:    { name: 'Night Ferry',        at: [6, 5], door: 's', kind: 'pier' },
};

/** A place's name inside a sentence. */
export const called = (id) => PLACES[id].say ?? PLACES[id].name;

export const blockRect = (i, j) => ({
  x0: ROAD + i * PITCH, z0: ROAD + j * PITCH, x1: ROAD + i * PITCH + BLOCK, z1: ROAD + j * PITCH + BLOCK,
});

function makeBuildings() {
  const rng = new Rng(4242), out = [];
  const open = new Set(['lantern', 'market', 'wreck', 'ferry'].map((k) => PLACES[k].at.join()));
  const named = new Map(Object.entries(PLACES).map(([id, p]) => [p.at.join(), id]));
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (open.has(`${i},${j}`)) continue;
    const r = blockRect(i, j), d = DISTRICTS[j], id = named.get(`${i},${j}`);
    const tall = { hill: [7, 12], terraces: [8, 14], market: [9, 17], works: [8, 13], docks: [6, 10] }[d];
    const add = (x0, z0, x1, z1, h, place) => out.push({ x0, z0, x1, z1, h, district: d, place: place ?? null });
    if (id) {                                    // a named place fills its street front
      const south = PLACES[id].door === 's', mid = r.z0 + BLOCK / 2;
      add(r.x0 + 2, south ? mid - 2 : r.z0 + 2, r.x1 - 2, south ? r.z1 - 2 : mid + 2, rng.range(...tall) + 2, id);
      const [z0, z1] = south ? [r.z0 + 2, mid - 6] : [mid + 6, r.z1 - 2];
      add(r.x0 + 2, z0, r.x0 + 14, z1, rng.range(...tall));
      add(r.x0 + 18, z0, r.x1 - 2, z1, rng.range(...tall));
    } else {                                     // two rows of houses with an alley to slip through
      const cut = rng.range(12, 20), gap = 4;
      for (const [z0, z1] of [[r.z0 + 2, r.z0 + 14], [r.z0 + 18, r.z1 - 2]]) {
        add(r.x0 + 2, z0, r.x0 + cut - gap / 2, z1, rng.range(...tall));
        add(r.x0 + cut + gap / 2, z0, r.x1 - 2, z1, rng.range(...tall));
      }
    }
  }
  return out;
}
export const BUILDINGS = makeBuildings();

export function doorOf(id) {
  const p = PLACES[id], r = blockRect(...p.at);
  return { x: (r.x0 + r.x1) / 2, z: p.door === 's' ? r.z1 + 1.2 : r.z0 - 1.2 };
}
export const DOORS = Object.fromEntries(Object.keys(PLACES).map((id) => [id, doorOf(id)]));

// Buildings by grid cell, so a collision or sight test looks at one block instead of all.
const cells = new Map();
for (const b of BUILDINGS) {
  const k = `${Math.floor((b.x0 - ROAD) / PITCH)},${Math.floor((b.z0 - ROAD) / PITCH)}`;
  (cells.get(k) ?? cells.set(k, []).get(k)).push(b);
}
const cellAt = (x, z) => cells.get(`${Math.floor((x - ROAD + 1) / PITCH)},${Math.floor((z - ROAD + 1) / PITCH)}`) ?? [];

/** Push a circle out of walls and keep it on the island. Returns true when it touched something. */
export function collide(p, r) {
  let hit = false;
  for (const b of [...new Set([...cellAt(p.x - r, p.z - r), ...cellAt(p.x + r, p.z + r)])]) {
    const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1));
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    hit = true;
    if (d > 1e-6) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; continue; }
    const out = [[p.x - b.x0, -1, 0], [b.x1 - p.x, 1, 0], [p.z - b.z0, 0, -1], [b.z1 - p.z, 0, 1]].sort((a, c) => a[0] - c[0])[0];
    p.x += out[1] * (out[0] + r); p.z += out[2] * (out[0] + r);
  }
  const x = Math.max(r, Math.min(WIDTH - r, p.x)), z = Math.max(r, Math.min(SHORE - r, p.z));
  if (x !== p.x || z !== p.z) { p.x = x; p.z = z; hit = true; }
  return hit;
}

/** Can a see b, with no building between? Samples the line every 1.5 m. */
export function sees(a, b) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 1.5);
  for (let i = 1; i < n; i++) {
    const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
    for (const w of cellAt(x, z)) if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1) return false;
  }
  return true;
}

export function districtAt(z) { return DISTRICTS[Math.max(0, Math.min(NZ - 1, Math.floor((z - ROAD / 2) / PITCH)))]; }

// Pavement corners, four per block, joined along each block side and across each road.
export const NODES = [], EDGES = [];
const nodeId = (i, j, c) => (j * NX + i) * 4 + c;   // corners: 0 nw, 1 ne, 2 sw, 3 se
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const r = blockRect(i, j), o = 1.2;
  NODES.push({ x: r.x0 - o, z: r.z0 - o }, { x: r.x1 + o, z: r.z0 - o }, { x: r.x0 - o, z: r.z1 + o }, { x: r.x1 + o, z: r.z1 + o });
  EDGES.push([nodeId(i, j, 0), nodeId(i, j, 1)], [nodeId(i, j, 2), nodeId(i, j, 3)], [nodeId(i, j, 0), nodeId(i, j, 2)], [nodeId(i, j, 1), nodeId(i, j, 3)]);
  if (i + 1 < NX) EDGES.push([nodeId(i, j, 1), nodeId(i + 1, j, 0)], [nodeId(i, j, 3), nodeId(i + 1, j, 2)]);
  if (j + 1 < NZ) EDGES.push([nodeId(i, j, 2), nodeId(i, j + 1, 0)], [nodeId(i, j, 3), nodeId(i, j + 1, 1)]);
}
const near = NODES.map(() => []);
for (const [a, b] of EDGES) {
  const d = Math.hypot(NODES[a].x - NODES[b].x, NODES[a].z - NODES[b].z);
  near[a].push([b, d]); near[b].push([a, d]);
}
// NEXT[t][a]: the corner to walk to from a on the shortest way to t.
const NEXT = NODES.map((_, t) => {
  const best = new Float64Array(NODES.length).fill(Infinity), next = new Int16Array(NODES.length).fill(-1), open = new Set([t]);
  best[t] = 0;
  while (open.size) {
    let u = -1; for (const n of open) if (u < 0 || best[n] < best[u]) u = n;
    open.delete(u);
    for (const [v, d] of near[u]) if (best[u] + d < best[v] - 1e-9) { best[v] = best[u] + d; next[v] = u; open.add(v); }
  }
  return next;
});
/** A walkable way between two pavement points. Both must be on a block side, as doors and corners are. */
export function route(from, to) {
  const side = (p) => NODES.map((n, i) => [Math.hypot(n.x - p.x, n.z - p.z), i])
    .filter(([, i]) => Math.abs(NODES[i].x - p.x) < 1.6 || Math.abs(NODES[i].z - p.z) < 1.6).sort((a, b) => a[0] - b[0]);
  const closest = (p) => (side(p)[0] ?? NODES.map((n, i) => [Math.hypot(n.x - p.x, n.z - p.z), i]).sort((a, b) => a[0] - b[0])[0])[1];
  const a = closest(from), b = closest(to), out = [];
  for (let n = a; n !== b; n = NEXT[b][n]) out.push({ ...NODES[n] });
  out.push({ ...NODES[b] }, { x: to.x, z: to.z });
  while (out.length > 1 && Math.hypot(out[1].x - from.x, out[1].z - from.z) < Math.hypot(out[1].x - out[0].x, out[1].z - out[0].z)) out.shift();
  return out;
}
