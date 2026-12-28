// The town map, drawn once and reused by the corner map and the notebook page.
import { isTwo, PEDAL } from '../core/ride.js';
import { kindOf } from '../core/fleet.js';
import { CAST } from '../core/cast.js';
import { LIST } from '../core/homes.js';
import { yours } from '../core/living.js';
import { STOPS, buses } from '../core/bus.js';
import { BUILDINGS, DOORS, NX, NZ, PLACES, SHORE, WIDTH, DEPTH, blockRect, EAST, OLD_NX, VENUES } from '../core/city.js';
import { sees } from '../core/city.js';
import { dist } from '../core/rng.js';
import { TRIALS } from '../core/outings.js';
import { wayTo } from './way.js';
import { owned } from '../core/keep.js';
import { SIGN } from '../render/houses.js';
import { WILD, RIDGE, BRIDGE, RURAL, LOOKOUT, CREEK, FOREST } from '../core/land.js';

/** What the map covers: the town, the harbour below it, and the hills you can walk above it. */
const X0 = WILD.x0,
  Z0 = WILD.z0,
  MW = WILD.x1 - WILD.x0,
  MH = SHORE + 40 - WILD.z0;

const S = 3; // pixels per metre on the stored drawing
let base;
function drawing() {
  if (base) return base;
  base = document.createElement('canvas');
  base.width = MW * S;
  base.height = MH * S;
  const c = base.getContext('2d');
  c.scale(S, S);
  c.translate(-X0, -Z0);
  c.fillStyle = '#27476b';
  c.fillRect(X0, 0, MW, MH + Z0);
  c.fillStyle = '#4d5f45';
  c.fillRect(X0, Z0, MW, -Z0 + SHORE - 30); // the hills and the land either side of the town, and the sea below
  c.fillStyle = '#3f5139';
  for (const [x, z, s] of FOREST) {
    c.beginPath();
    c.arc(x, z, 2.2 * s, 0, 7);
    c.fill();
  }
  c.strokeStyle = '#4f8396';
  c.lineWidth = 3;
  c.beginPath();
  for (let z = -300; z <= -40; z += 4) (z === -300 ? c.moveTo : c.lineTo).call(c, CREEK.x(z), z);
  c.stroke();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const [w, col] of [
    [9.5, '#2a3140'],
    [7.5, '#5d677a'],
  ]) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    RIDGE.forEach((p, k) => (k ? c.lineTo(p.x, p.z) : c.moveTo(p.x, p.z)));
    c.stroke();
  }
  c.strokeStyle = '#a8a298';
  c.lineWidth = 7.5;
  c.beginPath();
  RIDGE.filter((p) => p.s > BRIDGE.from && p.s < BRIDGE.to).forEach((p, k) => (k ? c.lineTo(p.x, p.z) : c.moveTo(p.x, p.z)));
  c.stroke();
  for (const [x0, z0, x1, z1, , kind] of RURAL) {
    c.fillStyle = { farmhouse: '#efe6d2', barn: '#a8382a', silo: '#c8ccc8', cabin: '#8a6a4a' }[kind];
    c.fillRect(x0, z0, x1 - x0, z1 - z0);
  }
  c.fillStyle = '#c9bfa8';
  c.beginPath();
  c.arc(LOOKOUT.x, LOOKOUT.z, 9, 0, 7);
  c.fill();
  c.fillStyle = '#3d4659';
  c.fillRect(0, 0, WIDTH, SHORE);
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const r = blockRect(i, j);
      c.fillStyle = '#5d677a';
      c.fillRect(r.x0 - 2.4, r.z0 - 2.4, 36.8, 36.8);
    }
  const g = blockRect(...PLACES.lantern.at);
  c.fillStyle = '#4f7a5b';
  c.fillRect(g.x0, g.z0, 32, 32);
  const OPEN = { park: '#4f7a5b', square: '#8a8f9a', containers: '#6f6a64', beach: '#c9b98a', site: '#a08c70' };
  for (const [k, what] of Object.entries(EAST)) {
    const [i, j] = k.split(',').map(Number),
      r = blockRect(i, j);
    if (OPEN[what]) {
      c.fillStyle = OPEN[what];
      c.fillRect(r.x0, r.z0, 32, 32);
    }
  }
  c.fillStyle = '#c9b98a';
  c.fillRect((OLD_NX + 3) * 44 + 2.4, DEPTH - 2.4, WIDTH - (OLD_NX + 3) * 44, SHORE - DEPTH + 2.4); // the beach down to the water
  for (const b of BUILDINGS) {
    c.fillStyle = b.place ? (SIGN[b.place] ?? '#ccc') : b.venue ? VENUES[b.venue].sign : '#8a92a3';
    c.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
  }
  c.fillStyle = '#8f7a5f';
  for (const id of ['wreck', 'ferry']) c.fillRect(DOORS[id].x - 4, SHORE, 8, 32);
  return base;
}
/** A two-wheeler on the map: a small diamond, green for the town's free bicycles, orange for motorcycles and the moped. */
const wheels = (c, game, r) => {
  for (const b of game.state.cars)
    if (isTwo(b) && b.id !== game.state.player.car) {
      c.save();
      c.translate(b.x, b.z);
      c.rotate(Math.PI / 4);
      c.fillStyle = PEDAL.has(kindOf(b)) ? '#7ad67a' : '#ff9f43';
      c.strokeStyle = '#0f1830';
      c.lineWidth = r * .4;
      c.fillRect(-r, -r, r * 2, r * 2);
      c.strokeRect(-r, -r, r * 2, r * 2);
      c.restore();
    }
};
const dot = (c, x, z, r, col, ring) => {
  c.beginPath();
  c.arc(x, z, r, 0, 7);
  c.fillStyle = col;
  c.fill();
  if (ring) {
    c.lineWidth = r * 0.45;
    c.strokeStyle = ring;
    c.stroke();
  }
};
function arrow(c, x, z, a, r) {
  c.save();
  c.translate(x, z);
  c.rotate(-a + Math.PI);
  c.beginPath();
  c.moveTo(0, -r * 1.5);
  c.lineTo(r, r);
  c.lineTo(0, r * 0.5);
  c.lineTo(-r, r);
  c.closePath();
  c.fillStyle = '#ffb45c';
  c.fill();
  c.lineWidth = r * 0.25;
  c.strokeStyle = '#0f1830';
  c.stroke();
  c.restore();
}

/** People you can actually see from where you stand. The map never shows more than your eyes do. */
export const inSight = (game) =>
  CAST.filter((p) => {
    const n = game.state.npcs[p.id],
      y = game.state.player;
    return !n.inside && !n.riding && dist(n, y) < 46 && sees(y, n);
  });

/** The way to the marker, worked out twice a second. */
let way = { at: 0, list: null };
function wayLine(c, game, goal, w) {
  const p = game.state.player;
  if (!goal || p.room || dist(goal, p) < 14) return;
  const now = performance.now();
  if (now - way.at > 500 || way.goal !== goal.x + goal.z * 1e3)
    way = { at: now, goal: goal.x + goal.z * 1e3, list: wayTo({ x: p.x, z: p.z }, { x: goal.x, z: goal.z }, !!p.car) };
  c.lineJoin = c.lineCap = 'round';
  for (const [k, col] of [
    [w * 1.9, '#0f1830'],
    [w, '#ffb45c'],
  ]) {
    c.lineWidth = k;
    c.strokeStyle = col;
    c.beginPath();
    c.moveTo(p.x, p.z);
    way.list.slice(1).forEach((q) => c.lineTo(q.x, q.z));
    c.stroke();
  }
}
/** A small chequered square where each time trial starts. */
const flags = (c, r) => {
  for (const t of TRIALS)
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      c.fillStyle = (i + j) % 2 ? '#14151a' : '#f1efe8';
      c.fillRect(t.start.x + (i - 1) * r, t.start.z + (j - 1) * r, r, r);
    }
};
export function drawMini(canvas, game, yaw, goal) {
  const c = canvas.getContext('2d', { willReadFrequently: true }),
    n = canvas.width,
    p = game.state.player,
    k = n / 110; // 110 m across
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#27476b';
  c.fillRect(0, 0, n, n);
  c.translate(n / 2, n / 2);
  c.rotate(yaw - Math.PI);
  c.scale(k, k);
  c.translate(-p.x, -p.z);
  c.drawImage(drawing(), X0, Z0, MW, MH);
  wayLine(c, game, goal, 1.5);
  flags(c, 2.2);
  wheels(c, game, 1.6);
  roofs(c, game.state, 2.2, false);
  for (const car of owned(game.state)) if (p.car !== car.id) dot(c, car.x, car.z, 2, '#efe6d2', '#0f1830');
  for (const q of inSight(game)) {
    const o = game.state.npcs[q.id];
    dot(
      c,
      o.x,
      o.z,
      q.warden ? (o.chase > 0 ? 3.4 : 2.4) : 1.6,
      q.warden ? (o.chase > 0 ? '#ff6f59' : '#7db4ff') : '#efe6d2',
      '#0f1830',
    );
  }
  if (p.keeps?.scanner)
    for (const q of CAST) {
      const n = q.warden && game.state.npcs[q.id];
      if (n && !n.inside && dist(n, p) < 160 && !(dist(n, p) < 46 && sees(p, n))) {
        const d = dist(n, p),
          m = Math.min(1, 48 / d);
        dot(c, p.x + (n.x - p.x) * m, p.z + (n.z - p.z) * m, 1.8, n.chase > 0 ? '#ff6f59' : '#7db4ff', '#efe6d2');
      }
    } /* the radio from Brightwave: wardens you cannot see */
  if (goal) {
    const d = dist(goal, p),
      m = Math.min(1, 50 / d);
    dot(c, p.x + (goal.x - p.x) * m, p.z + (goal.z - p.z) * m, 3, '#ffb45c', '#0f1830');
  }
  arrow(c, p.x, p.z, p.a, 2.8);
}
/** The houses to let and yours: a little roof, green when it is yours. */
function roofs(c, s, k, all) {
  for (const h of LIST) {
    const mine = yours(s, h.id);
    if (!h.sale || (!mine && !all)) continue;
    const { x, z } = h.door;
    c.beginPath();
    c.moveTo(x - k, z);
    c.lineTo(x - k, z - k * .9);
    c.lineTo(x - k * 1.35, z - k * .9);
    c.lineTo(x, z - k * 2.2);
    c.lineTo(x + k * 1.35, z - k * .9);
    c.lineTo(x + k, z - k * .9);
    c.lineTo(x + k, z);
    c.closePath();
    c.fillStyle = mine ? '#6fd08c' : '#efe6d2';
    c.strokeStyle = '#0f1830';
    c.lineWidth = k * .5;
    c.stroke();
    c.fill();
  }
}
export function drawMap(canvas, game, goal, pin) {
  const w = canvas.clientWidth,
    k = w / MW,
    r = Math.min(2, devicePixelRatio || 1),
    hgt = (MH - 14) * k;
  canvas.width = w * r;
  canvas.height = hgt * r;
  canvas.style.height = `${hgt}px`;
  const c = canvas.getContext('2d'),
    p = game.state.player;
  c.setTransform(k * r, 0, 0, k * r, -X0 * k * r, -Z0 * k * r);
  c.drawImage(drawing(), X0, Z0, MW, MH);
  const taken = [],
    name = (t, x, z, px, fill, bold = 700) => {
      /* a name where there is room for it: a line up or down if another is in the way, and left out rather than written over one */
      c.font = `${bold} ${px / k}px "Atkinson Hyperlegible", sans-serif`;
      const w2 = c.measureText(t).width / 2 + 2 / k,
        hh = (px * .56) / k;
      x = Math.max(X0 + w2, Math.min(X0 + MW - w2, x));
      for (const o of [0, 1, -1, 2, -2]) {
        const q = z + o * hh * 1.15;
        if (taken.some((r) => Math.abs(r.x - x) < r.w + w2 && Math.abs(r.z - q) < r.h + hh)) continue;
        taken.push({ x, z: q, w: w2, h: hh });
        c.lineWidth = 4 / k;
        c.strokeStyle = '#0f1830';
        c.strokeText(t, x, q);
        c.fillStyle = fill;
        c.fillText(t, x, q);
        return;
      }
    };
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const old = Object.entries(PLACES).map(([id, q]) => {
    const b = blockRect(...q.at);
    return [id, q.name, Math.max(24, Math.min(WIDTH - 24, (b.x0 + b.x1) / 2)), q.door === 's' ? b.z1 - 8 : b.z0 + 8];
  });
  for (const [id, t, x, z] of old) if (pin === id) name(t, x, z, 11.5, '#ffb45c');
  for (const [t, x, z] of HILLS) name(t, x, z, 11.5, '#d8e2f0');
  for (const [t, i, j] of AREAS) {
    const r = blockRect(i, j);
    name(t, r.x1 + 6, r.z0 - 6, 11.5, '#d8e2f0');
  }
  for (const [id, t, x, z] of old) if (pin !== id) name(t, x, z, 10.5, '#fff');
  for (const [t, x, z] of HILL_SPOTS) name(t, x, z, 9.5, '#fff4dc', 600);
  for (const [t, i, j] of SPOTS) {
    const r = blockRect(i, j);
    name(t, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2 + (i % 2 ? 8 : -7), 9.5, '#fff4dc', 600);
  }
  for (const [t, x, z] of SHOPS) name(t, x, z, 9.5, '#fff4dc', 600);
  for (const q of STOPS) halt(c, q.bay, 1.7);
  for (const b of buses(game.state)) dot(c, b.x, b.z, 2.6, '#3fa79c', '#0f1830');
  wayLine(c, game, goal, 2.4);
  flags(c, 3.6);
  wheels(c, game, 2.4);
  roofs(c, game.state, 3.4, true);
  for (const car of owned(game.state)) if (p.car !== car.id) dot(c, car.x, car.z, 2.6, '#efe6d2', '#0f1830');
  if (goal) dot(c, goal.x, goal.z, 3.4, '#ffb45c', '#0f1830');
  arrow(c, p.x, p.z, p.a, 4);
  return (x, y) => ({ x: x / k + X0, z: y / k + Z0 });
}
/** A bus stop: a small teal square. */
function halt(c, p, r) {
  c.fillStyle = '#efe8d2';
  c.fillRect(p.x - r, p.z - r, r * 2, r * 2);
  c.fillStyle = '#24807a';
  c.fillRect(p.x - r * .72, p.z - r * .72, r * 1.44, r * 1.44);
}
/** The hills: their name, the road, and what is along it. */
const HILLS = [
  ['THE HILLS', 290, -250],
  ['RIDGE ROAD', 200, -150],
];
const HILL_SPOTS = [
  ['Lookout', LOOKOUT.x, LOOKOUT.z + 16],
  ['Creek bridge', 420, -190],
  ['Hollis Farm', 50, -140],
  ['Marsh Farm', 540, -110],
  ['Cabin', 257, -212],
];
/** The new districts' names, and what is worth finding in them. */
const SHOPS = [
  ['Brightwave', 344, 124],
  ['Chemist', 521, 211],
  ['Provisions', 519, 151],
];
const AREAS = [
  ['THE HEIGHTS', 9, 0],
  ['THE AVENUE', 7, 2],
  ['THE STRIP', 10, 2],
  ['THE YARDS', 7, 4],
  ['THE BEACH', 10, 4],
];
const SPOTS = [
  ['Union Bank', 7, 2],
  ['Grand Hotel', 8, 2],
  ['Moonlight Diner', 10, 2],
  ['Freshway Grocery', 11, 2],
  ['Seaview Motel', 12, 2],
  ['Union Square', 8, 3],
  ['Parking', 9, 3],
  ['Clothes & Barber', 10, 3],
  ['Flat to rent', 8, 1],
  ['Petrol', 11, 3],
  ['Petrol', 2, 4],
  ['Tyres & Repairs', 12, 3],
  ['Linden Park', 10, 1],
  ['Factory', 8, 4],
  ['Sandpiper Hotel', 10, 4],
  ['Oyster Shack', 11, 4],
  ['Container quay', 7, 5],
  ['Beach', 11, 5],
];
export const placeAt = (p) =>
  Object.keys(PLACES).find((id) => {
    const b = blockRect(...PLACES[id].at);
    return p.x > b.x0 - 4 && p.x < b.x1 + 4 && p.z > b.z0 - 4 && p.z < b.z1 + 4;
  });
