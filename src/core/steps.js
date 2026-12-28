// Stairs, step by step. The rules walk you up a smooth slope (homes.js, decks.js), which is all they need; this says where the
// steps drawn over that slope really are, so that feet can be put on them, and that people take stairs more slowly.
import { homeAt, HIGH, LOW, STEPS } from './homes.js';
import { inside, LEVELS, RISE, FLIGHT, STAIR } from './decks.js';

/** The top of the step under (x, z) for somebody at height y: { y, rise }, or null where there are no stairs. */
export function stepAt(x, z, y) {
  const h = homeAt(x, z);
  if (h) {
    const S = h.stair;
    if (!(x > S.x0 && x < S.x1 && z > S.z0 && z < S.z1)) return null;
    const rise = (HIGH - LOW) / STEPS,
      u = ((h.n ? z - h.z0 : h.z1 - z) - S.v0) / (S.v1 - S.v0);
    return { y: LOW + Math.min(STEPS, Math.floor(u * STEPS) + 1) * rise, rise };
  }
  if (!inside(x, z) || !(z > STAIR.z0 && z < STAIR.z1 && x > STAIR.x0 - .1 && x < STAIR.box.x1)) return null;
  const u = (STAIR.z1 - z) / (STAIR.z1 - STAIR.z0),
    rise = RISE / FLIGHT;
  let from = null;
  for (let k = 0; k < 3; k++) if (LEVELS[k] + RISE * u <= y + .6) from = LEVELS[k];
  return from === null ? null : { y: from + Math.min(FLIGHT, Math.floor(u * FLIGHT) + 1) * rise, rise };
}
