// The bay at the beach: the sand going down under the water, how deep it is, and where the buoys are. Wading and swimming are in
// body.js, the drawing in render/seaside.js and materials.js. Nothing here depends on the town's map, which asks this file.
import { TOWN_S, TOWN_W } from './land.js';

/** From the end of the working quay to the wall at the edge of town, and from the last road out to the line of buoys. */
export const BAY = { x0: 442.4, x1: TOWN_W, z0: TOWN_S - 12.4, z1: TOWN_S + 50 };
export const WATER = -1.1,
  SAND = .04,
  DIP = TOWN_S - 4,
  SLOPE = .0957; // the still water; the dry sand; where it begins to fall, and how steeply
/** How far your feet hang below the water when it carries you, and the depths at which you begin to swim and can stand again. */
export const FLOAT = 1.42,
  SWIM = 1.36,
  STAND = 1.22;
export const RAFT = { x: 512, z: TOWN_S + 34, w: 2.3, d: 1.7, top: WATER + .42 }; // half its width and depth

export const inBay = (x, z) => x > BAY.x0 && x < BAY.x1 + 8 && z > BAY.z0;
export const sandAt = (z) => SAND - Math.max(0, z - DIP) * SLOPE;
/** How much water there is over the sand here, in metres. */
export const depthAt = (x, z) => (inBay(x, z) ? Math.max(0, WATER - sandAt(z)) : 0);
/** What carries your feet: the sand, or, where it is too deep to stand, the water. */
export const bayFloor = (z) => Math.max(sandAt(z), WATER - FLOAT);
/** The swell at a place, in metres above still water. The same sum as in the shader of the sea (render/materials.js). */
export const swellAt = (x, z, t, sea = .2) =>
  (Math.sin(x * .09 + t * .9) * .12 + Math.sin(z * .13 - t * .7) * .1) * (.5 + 1.6 * sea) +
  Math.sin(x * .05 + z * .21 + t * 1.35) * .22 * sea * sea;
