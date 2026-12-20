// Games saved by the first public version (1.0.x). The town has since filled up: trees, benches, fences and market stalls stand
// where there was open ground, so a car left inside a block is brought out to the nearest street, with whoever is in it.
import { NX, NZ, PITCH, ROAD, inWall } from './city.js';
import { nearby, overlap } from './solids.js';

const OLD_NX = 7,
  IN_LANE = 1.7; // the old town was seven blocks wide; cars are set down this far right of the middle, clear of the trees at the kerb
/** True for a game saved before the streets had passers-by, which is every game from the first public version. */
export const isOld = (s) => !s.walkers;

const clear = (s, c, x, z, a, gap) => {
  for (const o of [-1.7, 0, 1.7, ...(gap > 6 ? [3.5, 5, 6.5, 8] : [])]) {
    const q = { x: x + Math.sin(a) * o, z: z + Math.cos(a) * o };
    if (inWall(q, 1.1) || [...nearby(q.x, q.z, 1.2)].some((e) => e.top > .2 && overlap(q, 1.2, e))) return false;
  }
  return ![...s.cars, ...(s.traffic ?? [])].some((e) => e !== c && Math.hypot(e.x - x, e.z - z) < gap);
};
/** Brings the cars of an old save out of the blocks. `fresh` is a new game's state, to leave cars alone that never moved. */
export function settle(s, fresh) {
  for (const c of s.cars) {
    const i = Math.floor((c.x - ROAD) / PITCH),
      j = Math.floor((c.z - ROAD) / PITCH),
      u = c.x - ROAD - i * PITCH,
      v = c.z - ROAD - j * PITCH,
      block = PITCH - ROAD;
    if (i < 0 || j < 0 || i >= Math.min(OLD_NX, NX) || j >= NZ || u > block || v > block) continue; // on a street or the quay: nothing new stands there
    const was = fresh.cars.find((q) => q.id === c.id);
    if (was && Math.hypot(was.x - c.x, was.z - c.z) < .6) continue;
    const spots = [];
    for (const k of [0, 1]) {
      const x = (i + k) * PITCH + ROAD / 2;
      for (const side of [-1, 1])
        for (let o = -12; o <= 12; o += 3) {
          const z = Math.min(Math.max(c.z + o, ROAD + j * PITCH + 6), ROAD + j * PITCH + block - 6);
          spots.push({ x: x + side * IN_LANE, z, a: side < 0 ? 0 : Math.PI });
        }
    }
    for (const k of [0, 1]) {
      const z = (j + k) * PITCH + ROAD / 2;
      for (const side of [-1, 1])
        for (let o = -12; o <= 12; o += 3) {
          const x = Math.min(Math.max(c.x + o, ROAD + i * PITCH + 6), ROAD + i * PITCH + block - 6);
          spots.push({ x, z: z + side * IN_LANE, a: side < 0 ? -Math.PI / 2 : Math.PI / 2 });
        }
    }
    spots.sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z));
    const to = [11, 7, 5.2].map((gap) => spots.find((p) => clear(s, c, p.x, p.z, p.a, gap))).find(Boolean);
    if (!to) continue; /* with room to pull away, if there is any */
    Object.assign(c, to, { v: 0 });
    if (s.player.car === c.id) Object.assign(s.player, { x: to.x, z: to.z });
  }
}
