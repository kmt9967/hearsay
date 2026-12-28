// What stands at the kerb when a story begins: your van, the cars of the people in it, strangers' cars, motorcycles and
// bicycles, and the cars at the dealer's and in the car park. Whoever needs a free place at the kerb asks here.
import { KERB, LOT_CARS, PARKED, PITCH, ROAD } from './city.js';

/** Two-wheelers at the kerb, a few metres behind a parked car on the same street: [id, kind, block i, block j, owner]. */
export const BIKES = [
  ['k0', 'bicycle', 2, 2, null],
  ['k1', 'roadbike', 3, 3, 'stranger'],
  ['k2', 'scooter', 4, 3, 'stranger'],
  ['k3', 'sport', 5, 0, 'stranger'],
  ['k4', 'mountain', 5, 2, null],
  ['k5', 'chopper', 5, 4, 'stranger'],
  ['k6', 'bicycle', 3, 5, null],
];
export const bikeAt = ([id, kind, i, j, owner]) => ({
  id,
  kind,
  x: ROAD + i * PITCH + 9 + 5.4,
  z: (j + 1) * PITCH + KERB + .5,
  a: Math.PI / 2,
  v: 0,
  paint: 'white',
  owner,
  taken: false,
}); /* no owner: one of the town's free bicycles */
export const CARS = [
  ['van', 2, 2, 'cream', null],
  ['a', 3, 3, 'teal', 'pell'],
  ['b', 4, 3, 'orange', 'juno'],
  ['c', 5, 0, 'plum', 'vane'],
  ['d', 5, 2, 'white', 'osei'],
  ['e', 5, 4, 'black', 'dov'],
  ['f', 3, 5, 'teal', 'sable'],
  ['g', 1, 3, 'white', 'marlo'],
  ['h', 0, 2, 'orange', 'mercy'],
  ['i', 5, 5, 'black', 'crane'],
  ['j', 1, 0, 'cream', 'wick'],
  ['k', 6, 3, 'plum', null],
];
export const carAt = ([id, i, j, paint, owner]) => ({
  id,
  x: ROAD + i * PITCH + 9,
  z: (j + 1) * PITCH + KERB,
  a: -Math.PI / 2,
  v: 0,
  paint,
  owner,
  taken: false,
});
export const STANDING = [...CARS.map(carAt), ...PARKED, ...BIKES.map(bikeAt), ...LOT_CARS].map(({ x, z }) => ({ x, z }));
