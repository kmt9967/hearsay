// Everything out of doors you can sit down on: the benches, and the loungers on the beach, which you lie back on.
// One place decides where somebody stands before they sit and where they end up, for you and for everybody else.
import { NODES, walled } from './city.js';
import { SOLIDS } from './solids.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  POLES = SOLIDS.filter((o) => o.kind === 'pole');
export const BENCHES = SOLIDS.filter((o) => o.kind === 'bench');
/** Two loungers share a parasol, so each is got into from the side away from its pole. */
const outer = (b) => {
  const p = POLES.filter((q) => far(q, b) < 1.6).sort((m, n) => far(m, b) - far(n, b))[0];
  return p && (p.x - b.x) * Math.cos(b.a) - (p.z - b.z) * Math.sin(b.a) > 0 ? -1 : 1;
};
export const LOUNGERS = SOLIDS.filter((o) => o.kind === 'lounger').map((o) => Object.assign(o, { side: outer(o) }));
export const SEATS = [...BENCHES, ...LOUNGERS];
/** Where somebody stands before they sit down: { x, z, a }, and for a lounger `lie`, where their hips come to rest. */
export function seatOf(b) {
  const s = Math.sin(b.a),
    c = Math.cos(b.a);
  if (!b.side) return { x: b.x + s * .42, z: b.z + c * .42, a: b.a };
  return {
    x: b.x + c * .72 * b.side - s * .1,
    z: b.z - s * .72 * b.side - c * .1,
    a: b.a,
    lie: { x: b.x - s * .36, z: b.z - c * .36, side: b.side },
  };
}
/** Seats for a stroller at this hour: loungers only by day, and only those near a corner people walk past. */
let near = null;
export const seatsAt = (hour) =>
  hour < 8.5 || hour > 19
    ? BENCHES
    : [...BENCHES, ...(near ??= LOUNGERS.filter((b) => NODES.some((q) => far(q, b) < 32 && !walled(q, seatOf(b)))))];
/** Your own: the bench's near end, or the lounger. */
export function yourSeat(b) {
  if (b.side) {
    const q = seatOf(b);
    return { x: q.x, z: q.z, a: b.a, bench: { ...q.lie, a: b.a, top: .39, lie: true } };
  }
  const s = Math.sin(b.a),
    c = Math.cos(b.a);
  return {
    x: b.x + s * .42 + c * .5,
    z: b.z + c * .42 - s * .5,
    a: b.a,
    bench: { x: b.x + c * .5, z: b.z - s * .5, a: b.a, top: .36 },
  };
}
