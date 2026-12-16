// The town map, drawn once and reused by the corner map and the notebook page.
import { CAST } from '../core/cast.js';
import { BUILDINGS, DOORS, NX, NZ, PLACES, SHORE, WIDTH, blockRect } from '../core/city.js';
import { sees } from '../core/city.js';
import { dist } from '../core/rng.js';
import { SIGN } from '../render/world.js';

const S = 3;                                  // pixels per metre on the stored drawing
let base;
function drawing() {
  if (base) return base;
  base = document.createElement('canvas'); base.width = WIDTH * S; base.height = (SHORE + 40) * S;
  const c = base.getContext('2d'); c.scale(S, S);
  c.fillStyle = '#27476b'; c.fillRect(0, 0, WIDTH, SHORE + 40); c.fillStyle = '#3d4659'; c.fillRect(0, 0, WIDTH, SHORE);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const r = blockRect(i, j); c.fillStyle = '#5d677a'; c.fillRect(r.x0 - 2.4, r.z0 - 2.4, 36.8, 36.8); }
  const g = blockRect(...PLACES.lantern.at); c.fillStyle = '#4f7a5b'; c.fillRect(g.x0, g.z0, 32, 32);
  for (const b of BUILDINGS) { c.fillStyle = b.place ? SIGN[b.place] ?? '#ccc' : '#8a92a3'; c.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0); }
  c.fillStyle = '#8f7a5f'; for (const id of ['wreck', 'ferry']) c.fillRect(DOORS[id].x - 4, SHORE, 8, 32);
  return base;
}
const dot = (c, x, z, r, col, ring) => { c.beginPath(); c.arc(x, z, r, 0, 7); c.fillStyle = col; c.fill(); if (ring) { c.lineWidth = r * 0.45; c.strokeStyle = ring; c.stroke(); } };
function arrow(c, x, z, a, r) { c.save(); c.translate(x, z); c.rotate(-a + Math.PI); c.beginPath(); c.moveTo(0, -r * 1.5); c.lineTo(r, r); c.lineTo(0, r * 0.5); c.lineTo(-r, r); c.closePath(); c.fillStyle = '#ffb45c'; c.fill(); c.lineWidth = r * 0.25; c.strokeStyle = '#0f1830'; c.stroke(); c.restore(); }

/** People you can actually see from where you stand. The map never shows more than your eyes do. */
export const inSight = (game) => CAST.filter((p) => { const n = game.state.npcs[p.id], y = game.state.player; return !n.inside && !n.riding && dist(n, y) < 46 && sees(y, n); });

export function drawMini(canvas, game, yaw, goal) {
  const c = canvas.getContext('2d', { willReadFrequently: true }), n = canvas.width, p = game.state.player, k = n / 110;   // 110 m across
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#27476b'; c.fillRect(0, 0, n, n);
  c.translate(n / 2, n / 2); c.rotate(yaw - Math.PI); c.scale(k, k); c.translate(-p.x, -p.z);
  c.drawImage(drawing(), 0, 0, WIDTH, SHORE + 40);
  for (const car of game.state.cars) if (car.id === 'van' && p.car !== 'van') dot(c, car.x, car.z, 2, '#efe6d2', '#0f1830');
  for (const q of inSight(game)) { const o = game.state.npcs[q.id]; dot(c, o.x, o.z, q.warden ? (o.chase > 0 ? 3.4 : 2.4) : 1.6, q.warden ? (o.chase > 0 ? '#ff6f59' : '#7db4ff') : '#efe6d2', '#0f1830'); }
  if (goal) { const d = dist(goal, p), m = Math.min(1, 50 / d); dot(c, p.x + (goal.x - p.x) * m, p.z + (goal.z - p.z) * m, 3, '#ffb45c', '#0f1830'); }
  arrow(c, p.x, p.z, p.a, 2.8);
}
export function drawMap(canvas, game, goal, pin) {
  const w = canvas.clientWidth, k = w / WIDTH, r = Math.min(2, devicePixelRatio || 1), hgt = (SHORE + 26) * k;
  canvas.width = w * r; canvas.height = hgt * r; canvas.style.height = `${hgt}px`;
  const c = canvas.getContext('2d'), p = game.state.player; c.setTransform(k * r, 0, 0, k * r, 0, 0);
  c.drawImage(drawing(), 0, 0, WIDTH, SHORE + 40);
  c.font = `700 ${11.5 / k}px "Atkinson Hyperlegible", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  for (const [id, q] of Object.entries(PLACES)) {
    const b = blockRect(...q.at), x = Math.max(24, Math.min(WIDTH - 24, (b.x0 + b.x1) / 2)), z = q.door === 's' ? b.z1 - 8 : b.z0 + 8;
    c.lineWidth = 4 / k; c.strokeStyle = '#0f1830'; c.strokeText(q.name, x, z); c.fillStyle = pin === id ? '#ffb45c' : '#fff'; c.fillText(q.name, x, z);
  }
  const van = game.car('van'); if (p.car !== 'van') dot(c, van.x, van.z, 2.2, '#efe6d2', '#0f1830');
  if (goal) dot(c, goal.x, goal.z, 3.4, '#ffb45c', '#0f1830');
  arrow(c, p.x, p.z, p.a, 4);
  return (x, y) => ({ x: x / k, z: y / k });
}
export const placeAt = (p) => Object.keys(PLACES).find((id) => { const b = blockRect(...PLACES[id].at); return p.x > b.x0 - 4 && p.x < b.x1 + 4 && p.z > b.z0 - 4 && p.z < b.z1 + 4; });
