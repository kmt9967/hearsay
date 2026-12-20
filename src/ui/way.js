// The way to the marker: along the streets when you drive, along the pavements on foot, and by Ridge Road in the hills.
import { NX, NZ, PITCH, ROAD, route } from '../core/city.js';
import { RIDGE } from '../core/land.js';
import { dist } from '../core/rng.js';

const cross = (v, n) => Math.max(0, Math.min(n, Math.round((v - ROAD / 2) / PITCH))),
  mid = (k) => k * PITCH + ROAD / 2;
/** From one spot in town to another by the middle of the streets: onto the nearest street, along it, one turn, and off again. */
function streets(a, b) {
  const onto = (p) => {
    const i = cross(p.x, NX),
      j = cross(p.z, NZ);
    return Math.abs(mid(i) - p.x) < Math.abs(mid(j) - p.z) ? { x: mid(i), z: p.z, up: true } : { x: p.x, z: mid(j), up: false };
  };
  const p = onto(a),
    q = onto(b),
    out = [p];
  if (p.up && q.up && p.x !== q.x) {
    const j = cross((p.z + q.z) / 2, NZ);
    out.push({ x: p.x, z: mid(j) }, { x: q.x, z: mid(j) });
  } else if (!p.up && !q.up && p.z !== q.z) {
    const i = cross((p.x + q.x) / 2, NX);
    out.push({ x: mid(i), z: p.z }, { x: mid(i), z: q.z });
  } else if (p.up !== q.up) out.push(p.up ? { x: p.x, z: q.z } : { x: q.x, z: p.z });
  out.push(q);
  return out;
}
const nearestOn = (p) => RIDGE.reduce((b, q, i) => (dist(q, p) < dist(RIDGE[b], p) ? i : b), 0);
export function wayTo(from, to, driving) {
  const town = driving ? streets : route,
    hillA = from.z < -1,
    hillB = to.z < -1,
    along = (i, j) => (i <= j ? RIDGE.slice(i, j + 1) : RIDGE.slice(j, i + 1).reverse()).filter((_, k) => k % 3 === 0);
  if (!hillA && !hillB) return [from, ...town(from, to), to];
  if (hillA && hillB) {
    const i = nearestOn(from),
      j = nearestOn(to);
    return dist(from, to) < 40 ? [from, to] : [from, ...along(i, j), to];
  }
  const high = hillA ? from : to,
    low = hillA ? to : from,
    i = nearestOn(high),
    end = [0, RIDGE.length - 1].sort(
      (a, b) => Math.abs(i - a) * 2 + dist(RIDGE[a], low) - Math.abs(i - b) * 2 - dist(RIDGE[b], low),
    )[0],
    e = { x: RIDGE[end].x, z: 6 };
  const way = [low, ...town(low, e), e, ...along(end, i), high];
  return hillA ? way.reverse() : way;
}
