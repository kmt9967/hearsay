// The rooms behind eight street doors: the SHOP (clothes, and a barber's chair), Odile's café, the Drowned Bell, the
// Saltmarrow Bell's office, Bram's garage, Dr. Osei's clinic, your own room and the Warden Post's front office. You walk in through the door; there is no loading and no
// jump. Each room has its counter and furniture (solid, like everything else), a place for whoever works there, seats or
// standing room for the rest, and the spots where you can buy, eat, get a haircut or be seen to.
//
// Positions are given in the room's own terms: `u` across the room from its left wall as you come in, `v` in from the
// door wall. The people in a room are the ones the day's plan already has inside that building: nobody is invented.
import { BUILDINGS, PLACES, SHUT, VENUES } from './city.js';
import { CAST } from './cast.js';
import { addSolid } from './solids.js';

/** Rooms where you are served at a table. */
export const DINE = new Set(['cafe', 'bar', 'diner', 'catch']);
/** Furniture: [kind, u0, v0, u1, v1, height] for boxes, [kind, u, v, radius, height] for round things. `pieces` are the things made
 *  as in the houses: kind, middle across, middle in, the way it faces (0 into the house, 1 to the right, 2 to the street, 3 to the
 *  left), wide, deep, top. Those of a shop are drawn when you come near (render/furniture.js). */
const LAYOUT = {
  tailor: {
    booths: [26.72, 5.2, 2],
    staff: [5.5, 12.9],
    aide: [12.4, 13.95, 12.4, 15],
    serve: [5.5, 10.4],
    chair: [18, 13.1],
    barber: [19.2, 12.3],
    label: 'SHOP',
    till: [4, 10.4],
    picks: [
      [5, 5.9],
      [7.6, 5.9],
      [5, 8.9],
      [10.7, 5.5],
      [13, 7.5],
    ],
    things: [
      ['counter', 2.8, 11.1, 8.2, 12.1, .98],
      ['rack', 2.6, 4.2, 9.4, 4.7, 1.6],
      ['rack', 2.6, 7.3, 9.4, 7.8, 1.6],
      ['rack', 11.6, 3, 12.1, 9.4, 1.6],
      ['shelf', 9.6, 14.6, 15.4, 15.1, 2.2],
      ['mirror', .02, 5, .3, 8, 2.1],
      ['bchair', 18, 13.1, .42, 1.1],
      ['bchair', 21.5, 13.1, .42, 1.1],
      ['bchair', 25, 13.1, .42, 1.1],
      ['bench', 21.8, 1.6, 26.2, 2.2, .48],
      ['plant', 15.8, 1.4, .35, 1.2],
      ['plant', 1.2, 14.2, .35, 1.2],
      ['lino', 15.9, 10.4, 27.4, 15.4, .01],
    ],
    pieces: [
      ['dummy', 3.2, 1.7, 2, .6, .6, 1.8],
      ['dummy', 5.8, 1.7, 2, .6, .6, 1.8],
      ['dummy', 8.4, 1.7, 2, .6, .6, 1.8],
      ['dummy', 17.6, 1.7, 2, .6, .6, 1.8],
      ['dummy', 19.8, 1.7, 2, .6, .6, 1.8],
      ['folded', 17.4, 6.4, 1, 2.4, 1.2, .8],
      ['folded', 20.8, 6.4, 1, 2.4, 1.2, .8],
      ['shoes', .26, 10.4, 1, 2.4, .4, 1.5],
    ],
    seats: [
      [22.6, 1.9, 1],
      [24.4, 1.9, 1],
      [8, 6, 0],
      [14, 6, 0],
    ],
  },
  cafe: {
    staff: [6, 12.9],
    serve: [6, 10.4],
    help: [9, 13.2],
    things: [
      ['counter', 1.8, 11.1, 10.2, 12.1, 1.05],
      ['case', 3.2, 11.1, 6.4, 11.8, 1.38],
      ['shelf', 1.5, 14.6, 10, 15.1, 2.2],
      ['table', 14, 5, .48, .76],
      ['table', 18, 5, .48, .76],
      ['table', 22, 5, .48, .76],
      ['table', 14, 10, .48, .76],
      ['table', 18, 10, .48, .76],
      ['table', 22, 10, .48, .76],
      ['table', 25.4, 13.2, .48, .76],
      ['plant', 26.4, 1.4, .35, 1.2],
      ['table', 3.2, 3.4, .48, .76],
      ['table', 7.2, 3.4, .48, .76],
      ['table', 3.2, 7.2, .48, .76],
      ['table', 7.2, 7.2, .48, .76],
      ['rug', 24.2, 6, 27, 10, .02],
    ],
    pieces: [
      ['planter', 10, 3.6, 1, 3.6, .42, 1],
      ['sofa', 26.85, 8, 3, 2.2, .95, .84],
      ['low', 25.4, 8, 1, 1.2, .5, .42],
      ['armchair', 25.2, 6.3, 0, .9, .9, .84],
      ['armchair', 25.2, 9.7, 2, .9, .9, .84],
      ['books', 27.2, 4.4, 3, 1.4, .34, 1.9],
      ['coats', 16.4, .6, 0, .5, .5, 1.8],
      ['plant', .6, .7, 0, .5, .5, 1.1],
      ['plant', .6, 10, 0, .5, .5, 1.1],
    ],
    seats: [
      [14, 5.9, 1],
      [18, 4.1, 1],
      [22, 5.9, 1],
      [14, 10.9, 1],
      [18, 9.1, 1],
      [22, 10.9, 1],
      [25.4, 12.3, 1],
      [14, 4.1, 1],
    ],
  },
  bar: {
    staff: [11, 13.9],
    serve: [11, 11],
    help: [6, 13.8],
    things: [
      ['counter', 3.6, 12, 18.4, 13, 1.1],
      ['shelf', 3.6, 14.6, 18.4, 15.1, 2.4],
      ['stool', 5, 11.42, .22, .78],
      ['stool', 7.4, 11.42, .22, .78],
      ['stool', 9.8, 11.42, .22, .78],
      ['stool', 12.2, 11.42, .22, .78],
      ['stool', 14.6, 11.42, .22, .78],
      ['stool', 17, 11.42, .22, .78],
      ['table', 22, 4.5, .55, .76],
      ['table', 25, 9, .55, .76],
      ['table', 22, 12.5, .55, .76],
      ['barrel', 1.2, 2, .45, 1],
      ['barrel', 1.2, 3.1, .45, 1],
      ['table', 17.6, 3.4, .55, .76],
      ['table', 18.4, 7.6, .55, .76],
      ['table', 3.4, 2.7, .55, .76],
      ['table', 8, 2.7, .55, .76],
      ['barrel', 26.8, 14.7, .45, 1],
      ['barrel', 25.8, 14.8, .45, 1],
      ['rug', 24, 3.2, 26.7, 6.8, .02],
    ],
    pieces: [
      ['pool', 6.6, 6, 0, 2.6, 1.45, .86],
      ['juke', .42, 9.8, 1, .9, .66, 1.5],
      ['hearth', 27.12, 5, 3, 2, .56, 1.25],
      ['armchair', 25, 4.1, 1, .9, .9, .84],
      ['armchair', 25, 5.9, 1, .9, .9, .84],
      ['coats', 10.8, .6, 0, .5, .5, 1.8],
    ],
    seats: [
      [5, 11.42, 1],
      [7.4, 11.42, 1],
      [9.8, 11.42, 1],
      [14.6, 11.42, 1],
      [22, 3.6, 0],
      [25, 8.1, 0],
      [22, 11.6, 0],
      [17, 11.42, 1],
    ],
  },
  press: {
    staff: [6, 5.7],
    serve: [6, 3.6],
    things: [
      ['counter', 2.6, 4.4, 9.4, 5.2, 1.05],
      ['desk', 3, 9, 6.6, 10.4, .76],
      ['desk', 8, 9, 11.6, 10.4, .76],
      ['desk', 3, 12.6, 6.6, 14, .76],
      ['desk', 8, 12.6, 11.6, 14, .76],
      ['press', 17.6, 7.6, 25.4, 13.4, 2.2],
      ['paper', 14, 13.6, 15.8, 15.1, 1.2],
      ['paper', 25.8, 2, 27, 4, 1.4],
    ],
    pieces: [
      ['sofa', 3, .78, 0, 2.2, .95, .84],
      ['low', 3, 2.2, 0, 1.2, .5, .42],
      ['papers', 10.6, .8, 0, 1.2, .5, 1.25],
      ['slab', 20.4, 4.2, 0, 3.4, 1.3, .92],
      ['reel', 15.7, 9, 0, 1, 1, 1.15],
      ['reel', 15.7, 10.3, 0, 1, 1, 1.15],
      ['files', 12.8, 15.06, 2, 1.6, .6, 1.4],
      ['bundles', 24.8, 14.7, 2, 2, .9, .8],
      ['coats', 12.6, 7, 0, .5, .5, 1.8],
      ['books', .22, 7.4, 1, 2, .34, 1.9],
    ],
    seats: [
      [4.8, 11.1, 1],
      [9.8, 11.1, 1],
      [4.8, 14.7, 1],
      [9.8, 8.2, 0],
      [14.6, 4, 0],
    ],
  },
  garage: {
    staff: [8, 13.1],
    serve: [8, 11.1],
    things: [
      ['bench', 2.4, 13.6, 13.6, 14.9, .95],
      ['tyres', 1.3, 2, .5, 1.1],
      ['tyres', 1.3, 3.2, .5, .9],
      ['lift', 19.8, 4.8, 22.6, 10.2, .16],
      ['drums', 26.2, 13.6, .4, .95],
      ['drums', 25.2, 14.4, .4, .95],
      ['lifted', 20.25, 5, 22.15, 10, 1.9],
      ['liftpost', 19.35, 7.3, 19.75, 7.7, 2.6],
      ['liftpost', 22.65, 7.3, 23.05, 7.7, 2.6],
    ],
    pieces: [
      ['toolchest', 14.9, 14.95, 2, 1.1, .6, 1.15],
      ['compressor', .6, 8.4, 1, 1.4, .7, 1.2],
      ['engine', 4.6, 9.2, 0, 1, .8, 1.2],
      ['tyrerack', .5, 5.6, 1, 2.6, .66, 2.1],
      ['sofa', 5.4, .8, 0, 2, .9, .84],
      ['welder', 26.8, 3, 3, .8, .6, 1.3],
      ['toolchest', 25.8, 7.5, 3, 1.1, .6, 1.15],
      ['sheeted', 9.4, 5.9, 0, 1.8, 4.36, 1.45],
    ],
    seats: [
      [12, 6, 0],
      [6, 6, 0],
      [14, 9, 0],
    ],
  },
  home: {
    // your room on the ground floor of the lodging house: Nell lodges upstairs
    things: [
      ['bed', 22.4, 10.6, 26.6, 13.6, .62],
      ['cabinet', 16.2, 14.3, 19.4, 15.1, 2.05],
      ['table', 6, 8, .55, .76],
      ['shelf', 1.4, 14.6, 7.6, 15.1, 1.8],
      ['cabinet', 9.6, 14.4, 12.4, 15.1, .9],
      ['plant', 1.3, 1.4, .35, 1.2],
      ['desk', 24.6, 2.2, 26.6, 4.4, .76],
      ['rug', 16.2, 1.7, 21, 4.4, .02],
      ['rug', 22.4, 8, 26.6, 10.3, .02],
      ['rug', 4.2, 6.2, 7.8, 9.8, .02],
      ['rug', 6.6, 1.5, 11, 4.5, .02],
    ],
    pieces: [
      ['units', .36, 5, 1, 3.6, .62, .93],
      ['fridge', .42, 7.4, 1, .78, .72, 1.72],
      ['chair', 6, 6.98, 0, .42, .42, .9],
      ['sofa', 18.6, 1, 0, 2.4, .95, .84],
      ['low', 18.6, 2.8, 0, 1.2, .5, .42],
      ['armchair', 16.6, 2.8, 1, .9, .9, .84],
      ['armchair', 20.6, 2.8, 3, .9, .9, .84],
      ['stove', 26.9, 7, 3, .8, .8, 1.2],
      ['books', .22, 11.6, 1, 1.8, .34, 1.9],
      ['folding', 21.1, 12, 1, 2.6, .3, 1.75],
      ['side', 27.12, 10.25, 3, .44, .44, .5],
      ['chest', 13.9, 15.15, 2, 1.2, .45, .86],
      ['coats', 11.8, .6, 0, .5, .5, 1.8],
      ['armchair', 7.4, 3, 1, .9, .9, .84],
      ['armchair', 10.2, 3, 3, .9, .9, .84],
      ['side', 8.8, 3, 0, .44, .44, .5],
      ['plant', 2, .7, 0, .5, .5, 1.1],
      ['plant', 21.8, .7, 0, .5, .5, 1.1],
    ],
    seats: [
      [6, 9.2, 1],
      [24.5, 12, 1],
    ],
    bed: [24.5, 9.6],
    wardrobe: [17.8, 13.3],
  },
  warden: {
    // the front office: a desk with a warden behind it, a bench to wait on, the duty board
    staff: [14, 9.4],
    serve: [14, 6.9],
    things: [
      ['counter', 9.6, 7.7, 18.4, 8.6, 1.1],
      ['desk', 4, 11.4, 7.6, 12.8, .76],
      ['desk', 20.4, 11.4, 24, 12.8, .76],
      ['cabinet', 1.4, 14.4, 6.4, 15.1, 1.9],
      ['shelf', 21.4, 14.6, 26.4, 15.1, 2.1],
      ['bench', 1.4, 2.2, 6.2, 2.8, .48],
      ['bench', 22, 2.2, 26.8, 2.8, .48],
      ['plant', 8.6, 1.4, .35, 1.2],
      ['bars', 9, 12.4, 14.2, 12.48, 2.5],
      ['bars', 9, 12.4, 9.08, 15.38, 2.5],
      ['bars', 15.2, 12.4, 15.28, 15.38, 2.5],
    ] /* the cell behind the desk: its door stands open, so nobody is ever shut in */,
    pieces: [
      ['rail', 5.8, 8.15, 0, 7.2, .1, 1],
      ['rail', 21.9, 8.15, 0, 6.8, .1, 1],
      ['bunk', 10.3, 14.95, 2, 2, .8, .5],
      ['files', .36, 10.4, 1, 1.8, .6, 1.4],
      ['coats', 26.8, 12.6, 0, .5, .5, 1.8],
      ['cooler', 17.6, .6, 0, .4, .4, 1.3],
    ],
    seats: [
      [5.8, 13.4, 1],
      [22.2, 13.4, 1],
      [2.6, 2.5, 1],
      [4.6, 2.5, 1],
      [23.6, 2.5, 1],
    ],
  },
  clinic: {
    staff: [5.5, 6.9],
    serve: [5.5, 4.4],
    aide: [17.46, 11.4, 16, 11.4],
    things: [
      ['counter', 2.4, 5.2, 8.6, 6, 1.05],
      ['bed', 15, 9.6, 17, 13.8, .7],
      ['bed', 19.5, 9.6, 21.5, 13.8, .7],
      ['bed', 24, 9.6, 26, 13.8, .7],
      ['cabinet', 1.4, 14.4, 6, 15.1, 1.9],
      ['bench', 3.6, 1.4, 8, 2, .48],
      ['plant', 9, 1.4, .35, 1.2],
      ['bench', 17.4, 1.4, 21.6, 2, .48],
    ],
    pieces: [
      ['drape', 18.55, 12.1, 1, 4.6, .1, 2.2],
      ['drape', 23, 12.1, 1, 4.6, .1, 2.2],
      ['side', 17.6, 15.12, 2, .44, .44, .5],
      ['side', 22.2, 15.12, 2, .44, .44, .5],
      ['side', 26.7, 15.12, 2, .44, .44, .5],
      ['drip', 14.6, 13.4, 0, .4, .4, 1.9],
      ['drip', 23.5, 13.4, 0, .4, .4, 1.9],
      ['desk', 27.05, 4.6, 3, 1.5, .62, .76],
      ['chair', 26.35, 4.6, 1, .42, .42, .9],
      ['folding', 24, 5.4, 1, 2.6, .3, 1.75],
      ['scales', 11.6, 14.95, 2, .5, .6, 1.5],
      ['desk', 8.6, 15.05, 2, 1.5, .62, .76],
      ['chair', 8.6, 14.38, 0, .42, .42, .9],
      ['basin', .26, 11, 1, .66, .46, .88],
      ['medic', .26, 8.4, 1, 1.5, .45, 1.9],
      ['low', 19.5, 3.3, 0, 1.2, .5, .42],
      ['cooler', 11, .6, 0, .4, .4, 1.3],
    ],
    seats: [
      [4.8, 1.7, 1],
      [6.6, 1.7, 1],
      [16, 11.6, 1],
      [20.5, 11.6, 1],
      [14, 4, 0],
    ],
  },
  // The east districts. Each is as deep and wide as its own building (city.js VENUES).
  diner: {
    // 13.4 x 8.4: a long counter with stools, tables by the windows
    staff: [6.7, 7.5],
    serve: [8, 4.6],
    help: [3.4, 7.4],
    food: ['burger', 'shake', 'coffee'],
    things: [
      ['counter', 2, 5.8, 11.4, 6.5, 1.05],
      ['shelf', 2.4, 8, 11, 8.38, 2.2],
      ['stool', 3, 5.22, .2, .74],
      ['stool', 4.6, 5.22, .2, .74],
      ['stool', 6.2, 5.22, .2, .74],
      ['stool', 9.8, 5.22, .2, .74],
      ['table', 2.4, 2, .48, .76],
      ['table', 11, 2, .48, .76],
    ],
    seats: [
      [3, 5.22, 1],
      [4.6, 5.22, 1],
      [6.2, 5.22, 1],
      [9.8, 5.22, 1],
      [2.4, 2.9, 1],
      [11, 2.9, 1],
    ],
  },
  grocer: {
    // 27.4 x 14.4: aisles, and the till by the door
    staff: [21.4, 3.2],
    serve: [19.2, 3.2],
    till: [19.2, 4.7],
    picks: [
      [2.3, 3.1, 'apple', 'orange'],
      [6.3, 3.1, 'orange', 'apple'],
      [6.8, 6.4, 'sandwich', 'pie'],
      [6.8, 9.4, 'crisps', 'chocolate'],
      [19, 6.4, 'chocolate', 'crisps'],
      [19, 9.4, 'bandage'],
      [11.95, 1.9, 'umbrella'],
      [9, 12.7, 'milk', 'lemonade'],
      [19, 12.7, 'pie', 'sandwich'],
    ],
    things: [
      ['counter', 20, 2, 20.7, 5.4, 1],
      ['fridge', 5, 13.8, 13, 14.38, 2.05],
      ['shelf', 14, 14, 26, 14.38, 2.1],
      ['aisle', 3, 4.4, 10.6, 5.4, 1.7],
      ['aisle', 3, 7.4, 10.6, 8.4, 1.7],
      ['aisle', 3, 10.4, 10.6, 11.4, 1.7],
      ['aisle', 14.6, 7.4, 23.6, 8.4, 1.7],
      ['aisle', 14.6, 10.4, 23.6, 11.4, 1.7],
      ['crates', 1, 1, 3.6, 2.4, .9],
      ['crates', 5, 1, 7.6, 2.4, .9],
      ['plant', 26.4, 1.2, .35, 1.2],
    ],
    pieces: [
      ['buckets', 10, 1.1, 0, 2.4, .7, .7],
      ['baskets', 16.6, .9, 0, .6, .5, .9],
      ['brollies', 11.95, .8, 0, .9, .44, .95],
      ['freezer', 16.6, 4.9, 0, 3, .95, .92],
      ['sacks', 26.8, 8.8, 3, 2.6, .9, .8],
      ['cooler', 27.05, 12, 3, .4, .4, 1.3],
    ],
    seats: [
      [12.5, 6.4, 0],
      [12.5, 9.4, 0],
      [6, 6.4, 0],
      [18, 9.4, 0],
    ],
  },
  grand: {
    // 25.4 x 22.4: the lobby
    staff: [12.7, 18.6],
    serve: [12.7, 16],
    hotel: 25,
    things: [
      ['counter', 7.6, 16.9, 17.8, 17.7, 1.12],
      ['shelf', 9, 21.9, 16.4, 22.38, 2.3],
      ['rug', 8.2, 4, 17.2, 13.5, .02],
      ['table', 5.4, 6.9, .5, .55],
      ['table', 20, 6.9, .5, .55],
      ['pillar', 7, 5, .38, 3.9],
      ['pillar', 18.4, 5, .38, 3.9],
      ['pillar', 7, 13, .38, 3.9],
      ['pillar', 18.4, 13, .38, 3.9],
      ['plant', 1, 1.2, .35, 1.2],
      ['plant', 24.4, 1.2, .35, 1.2],
      ['plant', 6.4, 17.3, .35, 1.2],
      ['plant', 19, 17.3, .35, 1.2],
      ['rug', 21.9, 10.4, 24.9, 14.4, .02],
      ['rug', 11.4, .3, 14, 4, .02],
      ['rug', 11.4, 13.5, 14, 16.6, .02],
    ],
    pieces: [
      ['sofa', 3.2, 6.9, 1, 3.2, .95, .84],
      ['sofa', 22.2, 6.9, 3, 3.2, .95, .84],
      ['armchair', 7, 6.9, 3, .9, .9, .84],
      ['armchair', 18.4, 6.9, 1, .9, .9, .84],
      ['piano', 3.6, 12.6, 1, 1.5, 2.1, 1.02],
      ['hearth', 25.12, 12.4, 3, 2.2, .56, 1.25],
      ['armchair', 22.8, 11.3, 1, .9, .9, .84],
      ['armchair', 22.8, 13.5, 1, .9, .9, .84],
      ['clock', .24, 16.4, 1, .6, .42, 2.3],
      ['cases', 21.6, 17.6, 2, 1.5, .7, 1.1],
      ['stool4', 5.07, 12.6, 3, .72, .36, .46],
    ],
    seats: [
      [3.35, 6.1, 1],
      [3.35, 7.7, 1],
      [22.05, 6.1, 1],
      [22.05, 7.7, 1],
    ],
  },
  outfit: {
    // 27.4 x 11.4: clothes on one side, the barber on the other
    booths: [26.72, 2.9, 2],
    staff: [5.5, 9.6],
    serve: [5.5, 7],
    chair: [18.6, 8.6],
    barber: [19.8, 7.8],
    clothes: true,
    till: [7, 7.1],
    picks: [
      [4.6, 3.9],
      [7.6, 3.9],
      [6, 1.7],
      [10.3, 5],
    ],
    things: [
      ['counter', 3, 7.8, 8, 8.7, .98],
      ['rack', 2.6, 2.6, 9.4, 3.1, 1.6],
      ['rack', 2.6, 5, 9.4, 5.5, 1.6],
      ['shelf', 9.6, 11, 15, 11.38, 2.2],
      ['mirror', .02, 3, .3, 6, 2.1],
      ['bchair', 18.6, 8.6, .42, 1.1],
      ['bchair', 22, 8.6, .42, 1.1],
      ['bchair', 25.4, 8.6, .42, 1.1],
      ['bench', 20.6, 1.4, 25, 2, .48],
      ['plant', 26.5, 1.3, .35, 1.2],
      ['lino', 16.4, 6.8, 27.4, 11.4, .01],
    ],
    pieces: [
      ['dummy', 1.2, 1.5, 2, .6, .6, 1.8],
      ['dummy', 10.8, 1.5, 2, .6, .6, 1.8],
      ['dummy', 17, 1.5, 2, .6, .6, 1.8],
      ['dummy', 18.9, 1.5, 2, .6, .6, 1.8],
      ['folded', 18.4, 4.5, 0, 2.4, 1.1, .8],
      ['shoes', .26, 9.2, 1, 2, .4, 1.5],
    ],
    seats: [
      [21.8, 1.7, 1],
      [23.6, 1.7, 1],
      [12, 5, 0],
    ],
  },
  catch: {
    // 12.4 x 9.4: a small fish restaurant by the beach
    staff: [3.6, 8.3],
    serve: [3.6, 5.9],
    help: [5.5, 8.2],
    food: ['chowder', 'fishplate', 'drink'],
    things: [
      ['counter', 1, 6.7, 6.2, 7.4, 1.05],
      ['shelf', 1, 9, 6.4, 9.38, 2.2],
      ['table', 2.6, 2.4, .48, .76],
      ['table', 9.8, 2.4, .48, .76],
      ['table', 9.8, 5.2, .48, .76],
      ['table', 9.8, 8, .48, .76],
      ['barrel', 11.7, .8, .4, .95],
    ],
    seats: [
      [2.6, 3.3, 1],
      [9.8, 3.3, 1],
      [9.8, 6.1, 1],
      [9.8, 7.1, 1],
    ],
  },
  chemist: {
    // 10.4 x 8.4: remedies you can carry
    staff: [5.2, 7.4],
    serve: [5.2, 5],
    till: [6.6, 5],
    picks: [
      [2.4, 4.3, 'bandage', 'pills'],
      [8, 4.3, 'tonic', 'bandage'],
      [2.4, 1.7, 'pills'],
      [8, 1.7, 'tonic'],
    ],
    things: [
      ['counter', 2.6, 5.9, 7.8, 6.6, 1.05],
      ['shelf', 1.4, 8, 9, 8.38, 2.2],
      ['aisle', 1, 2.7, 3.8, 3.4, 1.5],
      ['aisle', 6.6, 2.7, 9.4, 3.4, 1.5],
      ['plant', .6, .7, .3, 1.2],
    ],
    seats: [[1.2, 5, 0]],
  },
  electric: {
    // 11.4 x 11: sets along one wall, all showing the news
    staff: [8.4, 9.6],
    serve: [8.4, 7.2],
    till: [6.9, 7.2],
    picks: [
      [5.4, 5.9, 'torch'],
      [5.4, 3.3, 'scanner', 'torch'],
      [1.9, 3.6],
      [1.9, 6.4],
    ],
    things: [
      ['counter', 6, 8, 10.8, 8.7, 1],
      ['shelf', 5, 10.4, 11, 10.78, 2.1],
      ['sets', .1, 2, .8, 8.6, 1.9],
      ['aisle', 4, 4.2, 7.4, 5, 1.5],
      ['plant', 10.8, .8, .3, 1.2],
    ],
    seats: [[2.2, 5, 0]],
  },
  kiosk: {
    // 11.4 x 7.4: the shop at the pumps on the Strip
    staff: [9.6, 3.6],
    serve: [7.3, 3.6],
    till: [7.3, 4.9],
    picks: [
      [3, 4.6, 'crisps', 'chocolate'],
      [3, 2, 'chocolate', 'sandwich'],
      [3, 5.9, 'lemonade', 'milk'],
    ],
    things: [
      ['counter', 8, 1.8, 8.7, 5.6, 1],
      ['fridge', 1, 6.8, 6, 7.38, 2.05],
      ['shelf', 7.4, 7, 11, 7.38, 2.1],
      ['aisle', 1.4, 3, 4.6, 3.7, 1.4],
      ['crates', 9.4, .5, 11, 1.2, .7],
    ],
    seats: [[2, 1.2, 0]],
  },
  flat: {
    // 27.4 x 10.4: yours once you pay for it. A hall behind the door; living room, kitchen and bathroom to the left; a bedroom you reach through the dressing room, a study and a spare room to the right
    walls: [
      [
        'v',
        12.2,
        0,
        10.4,
        [
          [1.6, 3.4],
          [7.6, 8.6],
        ],
      ],
      [
        'v',
        15.2,
        0,
        10.4,
        [
          [2.2, 3.2],
          [7.4, 8.4],
        ],
      ],
      ['h', 5.9, 0, 12.2, [[2.6, 4.6]]],
      ['v', 7.4, 5.9, 10.4, []],
      ['h', 5.6, 15.2, 27.4, []],
      ['v', 21.6, 0, 5.6, [[1.9, 3.7]]],
      ['v', 21.6, 5.6, 10.4, [[7.4, 8.4]]],
    ],
    cells: [
      [12.2, 0, 15.2, 10.4],
      [0, 0, 12.2, 5.9],
      [0, 5.9, 7.4, 10.4, 'tiles'],
      [7.4, 5.9, 12.2, 10.4, 'tiles'],
      [15.2, 0, 21.6, 5.6],
      [21.6, 0, 27.4, 5.6],
      [15.2, 5.6, 21.6, 10.4],
      [21.6, 5.6, 27.4, 10.4],
    ],
    things: [
      ['rug', 3.7, 1.3, 6.9, 3.6, .01],
      ['rug', 22.4, 1.2, 25.4, 4.4, .01],
    ],
    /* kind, middle across, middle in, the way it faces (0 into the house, 1 to the right, 2 to the street, 3 to the left), wide, deep, top */
    pieces: [
      ['tv', 5.3, .36, 0, 1.5, .5, 1.1],
      ['low', 5.3, 2.4, 0, 1.2, .5, .42],
      ['sofa', 5.3, 4.1, 2, 2.4, .95, .84],
      ['armchair', 2.4, 2.4, 1, .9, .9, .84],
      ['books', .22, 4.6, 1, 1.4, .34, 1.9],
      ['plant', .5, .6, 0, .5, .5, 1.1],
      ['dining', 9.4, 4, 0, 1.5, .9, .75],
      ['chair', 8.3, 4, 1, .42, .42, .9],
      ['chair', 10.5, 4, 3, .42, .42, .9],
      ['plant', 11.7, .5, 0, .5, .5, 1.1],
      ['units', 3.9, 10.06, 2, 4.8, .62, .93],
      ['fridge', 6.9, 10.02, 2, .78, .72, 1.72],
      ['larder', .76, 10.12, 2, 1.2, .5, 2.05],
      ['dining', .75, 7.5, 1, 1.2, .8, .75],
      ['chair', 1.62, 7.5, 3, .42, .42, .9],
      ['bath', 9.1, 10, 2, 1.8, .76, .56],
      ['toilet', 7.81, 7.6, 1, .44, .66, .8],
      ['basin', 9.7, 6.21, 0, .66, .46, .88],
      ['plant', 11.7, 10, 0, .5, .5, 1.1],
      ['stand', 12.48, 5.2, 1, .9, .4, .8],
      ['books', 13.7, 10.2, 2, 1.4, .34, 1.9],
      ['wardrobe', 17, 5.22, 2, 1.7, .6, 2.05],
      ['wardrobe', 19, 5.22, 2, 1.7, .6, 2.05],
      ['chest', 19.3, .28, 0, 1.2, .45, .86],
      ['armchair', 16, 1.1, 1, .9, .9, .84],
      ['plant', 21.1, 5.1, 0, .5, .5, 1.1],
      ['bed', 26.3, 2.8, 3, 1.8, 2.1, .62],
      ['side', 27.15, 1.55, 3, .44, .44, .5],
      ['side', 27.15, 4.05, 3, .44, .44, .5],
      ['chest', 23.6, 5.29, 2, 1.2, .45, .86],
      ['desk', 18.4, 10.06, 2, 1.5, .62, .76],
      ['chair', 18.4, 9.4, 0, .42, .42, .9],
      ['books', 20.4, 10.2, 2, 1.4, .34, 1.9],
      ['sofa', 18.4, 6.16, 0, 2, .9, .84],
      ['stand', 16.2, 10.16, 2, .9, .4, .8],
      ['bed', 26.3, 9.6, 3, 1, 2.1, .62],
      ['side', 27.15, 8.7, 3, .44, .44, .5],
      ['box', 22.2, 10.1, 2, .6, .5, .56],
      ['chest', 24.6, 5.91, 0, 1.2, .45, .86],
    ],
    seats: [],
    bed: [24.7, 2.8],
    wardrobe: [18, 4.3],
    lease: 60,
    cook: [5.1, 9.4],
    safe: [22.2, 9.45],
    sofa: [5.3, 4.02, 2],
  },
};

/** What lies on the floor and is walked over. */
export const FLAT = new Set(['rug', 'lino']);
/** How wide a changing booth is, from the middle of one side to the middle of the other. */
export const STALL = 1.36;
/** Half the thickness of a wall between two rooms of a flat. */
export const THIN = .07;
/** Room id -> its geometry in the world: walls inside the shell, the door, the furniture, and the named spots. */
export const ROOMS = {};
for (const b of BUILDINGS) {
  const h = b.hollow;
  if (!h) continue;
  const id = b.place ?? b.venue,
    L = LAYOUT[id],
    s = h.side === 's';
  const at = (u, v) => ({ x: h.x0 + u, z: s ? h.z1 - v : h.z0 + v }),
    out = s ? 0 : Math.PI; // out: facing the door
  const spot = ([u, v, sit], a = out) => ({ ...at(u, v), a, sit: !!sit });
  const things = L.things.map(([kind, ...q]) => {
    if (q.length === 4) {
      const c = at(q[0], q[1]);
      return { kind, round: true, x: c.x, z: c.z, r: q[2], top: q[3] };
    }
    const p = at(q[0], q[1]),
      r = at(q[2], q[3]);
    return { kind, x0: Math.min(p.x, r.x), x1: Math.max(p.x, r.x), z0: Math.min(p.z, r.z), z1: Math.max(p.z, r.z), top: q[4] };
  });
  const turn = (w) => (w % 2 ? ((w === 1 ? 1 : -1) * Math.PI) / 2 : (w === 0) === s ? Math.PI : 0),
    rect = (u0, v0, u1, v1) => {
      const p = at(u0, v0),
        r = at(u1, v1);
      return { x0: Math.min(p.x, r.x), x1: Math.max(p.x, r.x), z0: Math.min(p.z, r.z), z1: Math.max(p.z, r.z) };
    };
  for (const [kind, u, v, w, wide, deep, top] of L.pieces ?? []) {
    const [hu, hv] = w % 2 ? [deep / 2, wide / 2] : [wide / 2, deep / 2];
    things.push({ kind, ...rect(u - hu, v - hv, u + hu, v + hv), top, piece: { ...at(u, v), a: turn(w), wide, deep } });
  } /* the same furniture as in the houses uptown (render/homes.js) */
  const walls = (L.walls ?? []).flatMap(([way, k, a, e, gaps]) => {
    const out = [];
    let q = a;
    for (const [g0, g1] of [...gaps, [e, e]]) {
      if (g0 > q + .01) out.push(way === 'h' ? rect(q, k - THIN, g0, k + THIN) : rect(k - THIN, q, k + THIN, g0));
      q = g1;
    }
    return out;
  });
  const lintels = (L.walls ?? []).flatMap(([way, k, , , gaps]) =>
    gaps.map(([g0, g1]) => (way === 'h' ? rect(g0, k - THIN, g1, k + THIN) : rect(k - THIN, g0, k + THIN, g1))),
  );
  for (const w of walls) things.push({ kind: 'partition', ...w, top: 3.2 });
  if (L.booths)
    for (let k = 0; k <= L.booths[2]; k++) {
      const v = L.booths[1] + k * STALL;
      things.push({ kind: 'stall', ...rect(L.booths[0] - .66, v - .03, L.booths[0] + .66, v + .03), top: 2.15 });
    }
  ROOMS[id] = {
    id,
    turn,
    rect,
    walls,
    lintels,
    plan: L.walls,
    safe: L.safe && at(...L.safe),
    cells: L.cells?.map(([u0, v0, u1, v1, floor]) => ({ ...rect(u0, v0, u1, v1), floor })),
    cook: L.cook && at(...L.cook),
    sofa: L.sofa && { ...at(L.sofa[0], L.sofa[1]), a: turn(L.sofa[2]) },
    name: (PLACES[id] ?? VENUES[id]).name,
    clothes: id === 'tailor' || !!L.clothes,
    food: L.food,
    hotel: L.hotel,
    lease: L.lease,
    side: h.side,
    out,
    x0: h.x0,
    x1: h.x1,
    z0: h.z0,
    z1: h.z1,
    door: h.door,
    things,
    at,
    staff: L.staff && spot(L.staff),
    serve: L.serve && at(...L.serve),
    bed: L.bed && at(...L.bed),
    wardrobe: L.wardrobe && at(...L.wardrobe),
    chair: L.chair && spot(L.chair, out + Math.PI),
    barber: L.barber && spot(L.barber, out + Math.PI * .75),
    seats: L.seats.map((q) => seat(spot(q), things, out, b)),
  };
  if (ROOMS[id].chair) Object.assign(ROOMS[id].chair, { sit: true, top: .62 });
  const R = ROOMS[id];
  R.booths =
    L.booths &&
    Array.from({ length: L.booths[2] }, (_, n) => {
      const v = L.booths[1] + (n + .5) * STALL,
        b = at(L.booths[0] + .02, v),
        front = at(L.booths[0] - 1.25, v);
      return { booth: n, ...b, a: Math.atan2(front.x - b.x, front.z - b.z), front };
    }); /* where you stand in a changing booth, facing out, and the floor in front of it */
  R.till = L.till && at(...L.till);
  R.help = L.help && spot(L.help);
  if (L.aide) {
    const p = at(L.aide[0], L.aide[1]),
      q = at(L.aide[2], L.aide[3]);
    R.aide = { ...p, a: Math.atan2(q.x - p.x, q.z - p.z) };
  } /* where the apprentice or the nurse works while the one in charge is at the counter */
  R.picks = L.picks?.map(([u, v, ...goods]) => {
    const p = at(u, v),
      t = things
        .filter((q) => ['aisle', 'crates', 'shelf', 'fridge', 'sets', 'brollies'].includes(q.kind))
        .map((q) => ({ x: Math.max(q.x0, Math.min(q.x1, p.x)), z: Math.max(q.z0, Math.min(q.z1, p.z)) }))
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    return { ...p, a: Math.atan2(t.x - p.x, t.z - p.z), goods };
  }); /* where you stand to take something off a shelf, facing it */
  if (DINE.has(id))
    R.places = things.flatMap((t) =>
      t.kind === 'table'
        ? [0, 1].map((k) => {
            const a = k * Math.PI + (s ? 0 : Math.PI),
              sx = Math.sin(a),
              sz = Math.cos(a);
            return {
              x: t.x + sx * .9,
              z: t.z + sz * .9,
              a: a + Math.PI,
              top: .5,
              plate: { x: t.x + sx * .24, z: t.z + sz * .24, y: .14 + t.top },
              out: { x: t.x + sx * 1.35, z: t.z + sz * 1.35 },
            };
          })
        : t.kind === 'stool'
          ? (() => {
              const c = things.filter((q) => q.kind === 'counter')[0],
                dz = Math.sign((c.z0 + c.z1) / 2 - t.z);
              return [
                {
                  x: t.x,
                  z: t.z,
                  a: dz > 0 ? 0 : Math.PI,
                  top: t.top,
                  stool: true,
                  plate: { x: t.x, z: (dz > 0 ? c.z0 : c.z1) + dz * .13, y: .14 + c.top },
                  out: { x: t.x, z: t.z - dz * .6 },
                },
              ];
            })()
          : [],
    ); /* the chairs render/rooms.js draws at every table, and the stools at the counter */
  R.easy = things
    .filter((t) => (t.kind === 'sofa' || t.kind === 'armchair') && t.piece)
    .flatMap(({ piece: q }) => {
      const n = q.wide > 3 ? 3 : q.wide > 1.5 ? 2 : 1,
        sa = Math.sin(q.a),
        ca = Math.cos(q.a);
      return Array.from({ length: n }, (_, k) => {
        const o = ((k - (n - 1) / 2) * (q.wide - .5)) / n,
          x = q.x + sa * .08 + ca * o,
          z = q.z + ca * .08 - sa * o;
        return { x, z, a: q.a, top: .45, out: { x: x + sa * .8, z: z + ca * .8 } };
      });
    })
    .filter(
      (q) =>
        !things.some(
          (t) =>
            !FLAT.has(t.kind) &&
            (t.round
              ? Math.hypot(t.x - q.out.x, t.z - q.out.z) < t.r + .31
              : Math.hypot(Math.max(t.x0, Math.min(t.x1, q.out.x)) - q.out.x, Math.max(t.z0, Math.min(t.z1, q.out.z)) - q.out.z) <
                .31),
        ),
    ) /* room for your feet */
    .filter(
      (q) =>
        !R.seats.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < .6) &&
        !(R.sofa && Math.hypot(R.sofa.x - q.x, R.sofa.z - q.z) < 1.3),
    ); /* the soft seats anybody may take: not the ones townspeople have by habit, nor the flat's own sofa, which has the television */
  if (id === 'grand')
    R.places = [
      ...R.easy,
      ...R.seats.map((q) => ({
        x: q.x,
        z: q.z,
        a: q.a,
        top: q.top ?? .45,
        out: { x: q.x + Math.sin(q.a) * .8, z: q.z + Math.cos(q.a) * .8 },
      })),
    ]; /* guests of the hotel come and sit in its lobby */
  for (const t of things) {
    if (t.kind === 'mirror' || FLAT.has(t.kind)) continue; // flat on the wall
    if (t.round) addSolid({ kind: t.kind, room: id, x: t.x, z: t.z, r: t.r, top: t.top });
    else {
      // a long counter is a row of boxes, so the grid stays fine
      const nx = Math.ceil((t.x1 - t.x0) / 4.4),
        nz = Math.ceil((t.z1 - t.z0) / 4.4),
        dx = (t.x1 - t.x0) / nx,
        dz = (t.z1 - t.z0) / nz;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++)
          addSolid({
            kind: t.kind,
            room: id,
            x: t.x0 + dx * (i + .5),
            z: t.z0 + dz * (j + .5),
            top: t.top,
            a: 0,
            w: dx / 2,
            d: dz / 2,
          });
    }
  }
}

/** Where a seat faces and how high it is: on a stool, toward the counter; on a bench or a bed, into the room; on a chair
 *  of its own (`chair` set: the drawing puts one there), toward the table or desk beside it; standing, toward the room. */
function seat(p, things, out, b) {
  const face = (x, z) => Math.atan2(x - p.x, z - p.z),
    mid = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
  const under = things.find(
    (t) =>
      !FLAT.has(t.kind) &&
      (t.round
        ? Math.hypot(t.x - p.x, t.z - p.z) < t.r + .1
        : p.x > t.x0 - .1 && p.x < t.x1 + .1 && p.z > t.z0 - .1 && p.z < t.z1 + .1),
  );
  const centre = (t) => (t.round ? t : { x: Math.max(t.x0, Math.min(t.x1, p.x)), z: Math.max(t.z0, Math.min(t.z1, p.z)) }),
    gap = (t) => Math.hypot(centre(t).x - p.x, centre(t).z - p.z);
  if (!p.sit) return { ...p, a: face(mid.x, mid.z) };
  if (under?.piece) return { ...p, top: .45, on: under.kind, a: under.piece.a }; // a sofa: on its cushions, facing as it does
  if (under) {
    const bar = under.kind === 'stool' && things.filter((t) => t.kind === 'counter').sort((a, c) => gap(a) - gap(c))[0];
    return {
      ...p,
      top: under.top,
      on: under.kind,
      a: bar ? face(centre(bar).x, centre(bar).z) : under.kind === 'bench' ? out + Math.PI : face(mid.x, mid.z),
    };
  }
  const by = things.filter((t) => t.kind === 'table' || t.kind === 'desk').sort((a, c) => gap(a) - gap(c))[0];
  return { ...p, top: .5, chair: !(by?.kind === 'table' && gap(by) < 1.3), a: by ? face(centre(by).x, centre(by).z) : out };
}

/** Who works where: the person whose work is this place stands behind its counter while they are in. */
const WORKS = {
  tailor: 'marlo',
  cafe: 'odile',
  press: 'juno',
  garage: 'bram',
  clinic: 'osei',
  bar: null,
  home: null,
}; /* the Bell's landlord is not one of the 27: see counter.js */
/** At the Warden Post, whichever warden is off their beat sits at the front desk: the first of them in, by the cast's order. */
const deskWarden = (s) => {
  const at = CAST.filter((c) => c.warden && s.npcs[c.id].inside && s.npcs[c.id].goal === 'warden');
  return (at.find((c) => s.npcs[c.id].indoor?.k === -1 && s.npcs[c.id].indoor.out == null) ?? at[0])?.id ?? null;
}; /* whoever has the desk keeps it when another comes in */
export const staffOf = (id, s) => (id === 'warden' ? (s ? deskWarden(s) : null) : (WORKS[id] ?? null));

/** The room you are in, or out in the street the one whose door is nearest, if near enough to see in. */
const SEEN = 24;
export function viewed(s) {
  const p = s.player;
  if (p.room) return p.room;
  if (p.home || p.lv > 1.5) return null;
  let best = null,
    d = SEEN;
  for (const r of Object.values(ROOMS)) {
    if (!r.seats || r.id === 'home' || r.id === 'flat' || SHUT.has(r.id)) continue;
    const q = Math.hypot(r.door.x - p.x, r.door.z - p.z);
    if (q < d) {
      d = q;
      best = r.id;
    }
  }
  return best;
}
/** Where someone the plan has inside a room is, while you are in that room too (or `room`: the one you see into): the
 *  counter for whoever works there, otherwise a seat, the same one each time. Null for anyone not in that room. */
export function roomSpot(s, id, room = s.player.room) {
  const n = s.npcs[id];
  if (!room || !n.inside || n.goal !== room) return null;
  if (room === 'home') return null; // whoever else lodges here is upstairs
  const r = ROOMS[room],
    boss = staffOf(room, s),
    D = n.indoor?.room === room ? n.indoor : null;
  if (D?.cue || D?.path?.length) return { x: D.x, z: D.z, a: D.a, sit: false, walk: true, cue: D.cue };
  /* on their way in or out (indoors.js) */ if (boss === id) return r.staff;
  if (D?.k >= 0) return r.seats[D.k % r.seats.length];
  const here = CAST.filter((c) => c.id !== boss && s.npcs[c.id].inside && s.npcs[c.id].goal === room).map((c) => c.id),
    k = here.indexOf(id);
  return r.seats[k % r.seats.length];
}
