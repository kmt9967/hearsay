// The map of Saltmarrow: a pure description of blocks, buildings, places and walkable corners.
// The same for every game, so players learn the town; only its people and secrets change.
import { Rng } from './rng.js';
import { nearby, overlap, shove } from './solids.js';
import { landAt, WILD, TOWN_W, TOWN_S } from './land.js';
import { BAY, bayFloor, inBay } from './bay.js';
import { homeAt, homeFloor, homeWalls, openHouse } from './homes.js';
import { bayAt, deckAt, deckWalls, inside as inPark, level, LEVELS, PARAPET, TOP, WALLS } from './decks.js';

export const BLOCK = 32,
  ROAD = 12,
  PITCH = BLOCK + ROAD,
  NX = 13,
  NZ = 6;
/** The old town is the seven columns of blocks to the west; the six to the east were built on later (EAST below). Everything
 *  laid out by dice is laid out for the old town first, with the old dice, so the old town is exactly as it was. */
export const OLD_NX = 7;
export const WIDTH = NX * PITCH + ROAD,
  DEPTH = NZ * PITCH + ROAD;
export const SHORE = DEPTH + 10; // the quay ends here; beyond it is the harbour
if (TOWN_W !== WIDTH || TOWN_S !== SHORE) throw new Error('land.js has the wrong size of town');

const DISTRICTS = ['hill', 'hill', 'terraces', 'market', 'works', 'docks'];
/** The district a block belongs to. East of the old town: the Heights (apartments and townhouses) to the north, the Avenue
 *  (the new downtown) and the Strip (the commercial road out of town) in the middle, the Yards (warehouses, a factory and
 *  the container quay) and the Beach to the south. */
export function districtOf(i, j) {
  j = Math.max(0, Math.min(NZ - 1, j));
  if (i < OLD_NX) return DISTRICTS[j];
  if (j <= 1) return 'heights';
  if (j <= 3) return i <= 9 ? 'avenue' : 'strip';
  return i <= 9 ? 'yards' : 'beach';
}
/** What stands on each new block. Open ones (park, square, containers, beach, building site) have no building, only what is set out on them. */
export const EAST = {
  '7,0': 'apartments',
  '8,0': 'townhouses',
  '9,0': 'apartments',
  '10,0': 'townhouses',
  '11,0': 'apartments',
  '12,0': 'townhouses',
  '7,1': 'townhouses',
  '8,1': 'apartments',
  '9,1': 'condos',
  '10,1': 'park',
  '11,1': 'townhouses',
  '12,1': 'apartments',
  '7,2': 'bank',
  '8,2': 'hotel',
  '9,2': 'offices',
  '10,2': 'diner',
  '11,2': 'supermarket',
  '12,2': 'motel',
  '7,3': 'offices',
  '8,3': 'square',
  '9,3': 'parking',
  '10,3': 'mall',
  '11,3': 'petrol',
  '12,3': 'workshop',
  '7,4': 'warehouse',
  '8,4': 'factory',
  '9,4': 'site',
  '10,4': 'beachhotel',
  '11,4': 'seafood',
  '12,4': 'condos',
  '7,5': 'containers',
  '8,5': 'derelict',
  '9,5': 'containers',
  '10,5': 'beach',
  '11,5': 'beach',
  '12,5': 'beach',
};
export const OPEN_EAST = new Set(['park', 'square', 'containers', 'beach', 'site']);
// block "i,j" -> place. Every place has a door on the pavement south or north of its block.
export const PLACES = {
  council: { name: 'Council House', at: [3, 0], door: 's', kind: 'civic' },
  lantern: { name: 'Lantern Gardens', at: [1, 0], door: 's', kind: 'park' },
  manor: { name: 'Vane House', at: [5, 0], door: 's', kind: 'home' },
  chapel: { name: "Seamen's Chapel", at: [0, 2], door: 's', kind: 'civic' },
  clinic: { name: "Dr. Osei's Clinic", at: [5, 2], door: 's', kind: 'work' },
  home: { name: 'Your Room', at: [2, 2], door: 's', kind: 'home' },
  market: { name: 'Gull Market', at: [3, 3], door: 's', kind: 'plaza' },
  cafe: { name: "Odile's Café", at: [2, 3], door: 'n', kind: 'social' },
  press: { name: 'The Saltmarrow Bell', at: [4, 3], door: 'n', kind: 'work' },
  tailor: { name: 'SHOP', say: 'the SHOP', at: [1, 3], door: 's', kind: 'wardrobe' },
  warden: { name: 'Warden Post', at: [4, 2], door: 's', kind: 'law' },
  garage: { name: "Bram's Garage", at: [1, 4], door: 's', kind: 'garage' },
  works: { name: 'Cable Works', at: [5, 4], door: 's', kind: 'work' },
  bar: { name: 'The Drowned Bell', at: [3, 5], door: 'n', kind: 'social' },
  customs: { name: 'Harbour Office', at: [5, 5], door: 's', kind: 'law' },
  wreck: { name: 'Pier 4 (the wreck)', say: 'the wreck at Pier 4', at: [1, 5], door: 's', kind: 'pier' },
  ferry: { name: 'Night Ferry', at: [6, 5], door: 's', kind: 'pier' },
};

/** A place's name inside a sentence. */
export const called = (id) => PLACES[id].say ?? PLACES[id].name;

export const blockRect = (i, j) => ({
  x0: ROAD + i * PITCH,
  z0: ROAD + j * PITCH,
  x1: ROAD + i * PITCH + BLOCK,
  z1: ROAD + j * PITCH + BLOCK,
});

/** Blocks given over to the town's public buildings and trades, outside the story: a courthouse across from the Council House,
 *  a fire station, a filling station, a car dealer and a car park. */
export const LANDMARK = { '3,1': 'court', '6,2': 'fire', '2,4': 'gas', '3,4': 'motors', '4,4': 'lot' };
/** Uptown, on the hill: the free blocks hold detached frame houses in their own yards, as on the bluff above an old
 *  Pacific Northwest port, instead of terraces. */
const detached = (i, j, id) => j <= 1 && !id && !LANDMARK[`${i},${j}`];
export const FRONT_YARD = 5,
  HOUSE_DEEP = 7.6,
  LOT = 14;
function makeBuildings() {
  const rng = new Rng(4242),
    out = [],
    extra = [];
  let slot = 0;
  const open = new Set(['lantern', 'market', 'wreck', 'ferry'].map((k) => PLACES[k].at.join()));
  const named = new Map(Object.entries(PLACES).map(([id, p]) => [p.at.join(), id]));
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < OLD_NX; i++) {
      if (open.has(`${i},${j}`)) continue;
      const r = blockRect(i, j),
        d = DISTRICTS[j],
        id = named.get(`${i},${j}`);
      const tall = { hill: [7, 12], terraces: [8, 14], market: [9, 17], works: [8, 13], docks: [6, 10] }[d];
      const add = (x0, z0, x1, z1, h, place, more) =>
        out.push({ x0, z0, x1, z1, h, district: d, place: place ?? null, seed: slot++, ...more });
      const land = LANDMARK[`${i},${j}`];
      if (land) {
        // the same dice as the houses that stood here, so the rest of the town is unchanged
        const hs = [rng.range(12, 20), ...[0, 1, 2, 3].map(() => rng.range(...tall))],
          mid = (r.x0 + r.x1) / 2;
        if (land === 'court') {
          add(r.x0 + 5, r.z0 + 9, r.x1 - 5, r.z1 - 7, 12.5, null, { kind: 'court', front: 'n' });
          slot += 3;
        } else if (land === 'fire') {
          add(r.x0 + 2, r.z0 + 16, r.x1 - 2, r.z1 - 2, 9, null, { kind: 'fire', front: 's' });
          add(r.x0 + 2, r.z0 + 2, r.x1 - 2, r.z0 + 13, hs[1], null);
          slot += 2;
        } else if (land === 'gas') {
          add(r.x0 + 2, r.z0 + 2, r.x1 - 2, r.z0 + 12, hs[1], null);
          add(r.x0 + 19, r.z0 + 15, r.x1 - 3, r.z0 + 21, 4.2, null, { kind: 'kiosk', front: 's' });
          slot += 2;
        } else if (land === 'motors') {
          add(r.x0 + 2, r.z0 + 2, r.x1 - 2, r.z0 + 12, hs[1], null);
          add(r.x0 + 2, r.z1 - 13, r.x0 + 15, r.z1 - 2, 6.2, null, { kind: 'showroom', front: 's' });
          slot += 2;
        } else slot += 4; // the car park: open to the sky
        continue;
      }
      if (id) {
        // a named place fills its street front
        const south = PLACES[id].door === 's',
          mid = r.z0 + BLOCK / 2;
        add(r.x0 + 2, south ? mid - 2 : r.z0 + 2, r.x1 - 2, south ? r.z1 - 2 : mid + 2, rng.range(...tall) + 2, id);
        const [z0, z1] = south ? [r.z0 + 2, mid - 6] : [mid + 6, r.z1 - 2];
        add(r.x0 + 2, z0, r.x0 + 14, z1, rng.range(...tall));
        add(r.x0 + 18, z0, r.x1 - 2, z1, rng.range(...tall));
      } else {
        // two rows of houses with an alley to slip through
        const cut = rng.range(12, 20),
          gap = 4;
        if (detached(i, j, id)) {
          // two houses a side, each in its own yard with a drive and a garage
          for (const front of ['n', 's'])
            for (const half of [0, 1]) {
              const tall2 = rng.range(...tall),
                lx0 = r.x0 + 2 + half * LOT,
                lx1 = lx0 + LOT,
                left = (half + (front === 's' ? 1 : 0) + i) % 2 === 0; /* drives alternate sides */
              const hx0 = left ? lx0 + 4.2 : lx0 + .8,
                hx1 = left ? lx1 - .8 : lx1 - 4.2,
                dx0 = left ? lx0 + .5 : lx1 - 3.7,
                zs = front === 'n' ? r.z0 + 2 + FRONT_YARD : r.z1 - 2 - FRONT_YARD - HOUSE_DEEP;
              const h = 7.4 + ((tall2 - tall[0]) / (tall[1] - tall[0])) * 2.6,
                yard = { x0: lx0, x1: lx1, z0: front === 'n' ? r.z0 + 2 : zs + HOUSE_DEEP, z1: front === 'n' ? zs : r.z1 - 2 },
                drive = { x0: dx0, x1: dx0 + 3.2 };
              add(hx0, zs, hx1, zs + HOUSE_DEEP, h, null, {
                kind: 'detached',
                front,
                yard,
                drive,
                num: 100 * (j + 1) + i * 10 + half * 2 + (front === 's' ? 1 : 0) + 1,
              });
              const g0 = front === 'n' ? zs + 1.6 : zs,
                g1 = front === 'n' ? zs + HOUSE_DEEP : zs + HOUSE_DEEP - 1.6;
              extra.push({
                x0: drive.x0 + .1,
                z0: g0,
                x1: drive.x1 - .1,
                z1: g1,
                h: 3,
                district: d,
                place: null,
                kind: 'garage',
                front,
                seed: 5000 + extra.length,
              });
            }
          continue;
        }
        for (const [z0, z1] of [
          [r.z0 + 2, r.z0 + 14],
          [r.z0 + 18, r.z1 - 2],
        ]) {
          add(r.x0 + 2, z0, r.x0 + cut - gap / 2, z1, rng.range(...tall));
          add(r.x0 + cut + gap / 2, z0, r.x1 - 2, z1, rng.range(...tall));
        }
      }
    }
  return out.concat(extra, eastBuildings(slot + 9000));
}
/** The new blocks east of the old town, from their own dice. Each building has a `kind` the drawing code knows, and a `front`. */
function eastBuildings(slot) {
  const rng = new Rng(7777),
    out = [];
  for (let j = 0; j < NZ; j++)
    for (let i = OLD_NX; i < NX; i++) {
      const what = EAST[`${i},${j}`];
      if (what === 'site') {
        rng.next();
        slot++;
      } /* a warehouse stood here: the dice and numbers of the buildings after it stay as they were */
      if (OPEN_EAST.has(what)) continue;
      const r = blockRect(i, j),
        d = districtOf(i, j),
        add = (x0, z0, x1, z1, h, kind, front, more) =>
          out.push({ x0, z0, x1, z1, h: +h.toFixed(2), district: d, place: null, seed: slot++, kind, front, ...more });
      const X0 = r.x0 + 2,
        X1 = r.x1 - 2,
        Z0 = r.z0 + 2,
        Z1 = r.z1 - 2;
      if (what === 'apartments' || what === 'condos') {
        const k = what === 'condos' ? 'condo' : 'apartment',
          t = k === 'condo' ? [17, 23] : [13.5, 20];
        add(X0, Z0, X1, Z0 + 11, rng.range(...t), k, 'n');
        add(X0, Z1 - 11, X1, Z1, rng.range(...t), k, 's');
      } else if (what === 'townhouses')
        for (const front of ['n', 's'])
          for (let n = 0; n < 4; n++)
            add(
              X0 + n * 7,
              front === 'n' ? Z0 : Z1 - 10,
              X0 + n * 7 + 7,
              front === 'n' ? Z0 + 10 : Z1,
              rng.range(8.6, 12.4),
              'townhouse',
              front,
              { tone: rng.int(0, 7) },
            );
      else if (what === 'bank') {
        add(X0, Z0 + 4, X0 + 13, Z1, 12.5, 'bank', 's');
        add(X0 + 16, Z0, X1, Z1, rng.range(22, 28), 'office', 's');
      } else if (what === 'hotel') add(X0 + 1, Z0 + 1, X1 - 1, Z1 - 4, 31, 'hotel', 's');
      else if (what === 'offices') {
        add(X0, Z0, X0 + 12, Z1, rng.range(24, 32), 'office', 'w');
        add(X0 + 15, Z0, X1, Z1, rng.range(17, 23), 'office', 'e');
      } else if (what === 'parking') add(X0 - 1.3, Z0 - 1.3, X1 + 1.3, Z1 + 1.3, TOP + PARAPET, 'parking', 's');
      else if (what === 'diner') add(X0 + 2, Z0 + 2, X0 + 16, Z0 + 11, 4.8, 'diner', 's');
      else if (what === 'supermarket') add(X0, Z0, X1, Z0 + 15, 7.6, 'supermarket', 's');
      else if (what === 'motel') {
        add(X0, Z0, X1, Z0 + 9, 6.6, 'motel', 's');
        add(X0, Z0 + 9, X0 + 9, Z1 - 5, 6.6, 'motel', 'e');
      } else if (what === 'mall') add(X0, Z0, X1, Z0 + 12, 5.4, 'strip', 's');
      else if (what === 'petrol') add(X0 + 15, Z0 + 1, X1 - 1, Z0 + 9, 4.2, 'kiosk', 's');
      else if (what === 'workshop') add(X0, Z0, X1, Z0 + 13, 6.6, 'workshop', 's');
      else if (what === 'warehouse') add(X0, Z0 + 1, X1, Z1 - 7, rng.range(8.5, 10.5), 'warehouse', 's');
      else if (what === 'derelict') add(X0, Z0 + 1, X1, Z1 - 7, rng.range(8.5, 10.5), 'warehouse', 's', { derelict: true });
      else if (what === 'factory') {
        add(X0, Z0, X1, Z1 - 9, 10, 'factory', 's');
      } else if (what === 'beachhotel') add(X0 + 1, Z0 + 1, X1 - 1, Z0 + 17, 22, 'beachhotel', 's');
      else if (what === 'seafood') {
        add(X0, Z0, X1, Z0 + 11, rng.range(11, 14), 'condo', 'n');
        add(X0 + 2, Z1 - 11, X0 + 15, Z1 - 1, 5, 'seafood', 's');
        add(X0 + 17, Z1 - 10, X1, Z1 - 1, 4.8, 'strip', 's');
      }
    }
  return out;
}
export const BUILDINGS = makeBuildings();
/** The car park: a car or a person goes in, and what stands in the way depends on the floor you are on (decks.js). */
for (const b of BUILDINGS)
  if (b.kind === 'parking') {
    b.decks = true;
    b.slabs = WALLS.filter((w) => w.lo < 0);
  } else if (b.kind === 'detached' && openHouse(b))
    b.slabs = b.home.shell; /* and the houses with rooms on two floors (homes.js) */
/** Cars on the dealer's lot, priced, and the cars standing in the car park. Fixed, like the cars at the kerb. */
export const LOT_CARS = (() => {
  const d = blockRect(3, 4),
    p = blockRect(4, 4),
    out = [],
    sale = [
      ['muscle', 95],
      ['roadster', 120],
      ['hatch', 45],
      ['pickup', 70],
      ['wagon', 55],
      ['scout', 85],
    ];
  [
    [0, 0],
    [1, 0],
    [3, 0],
    [0, 1],
    [2, 1],
    [3, 1],
  ].forEach(([b, row], k) =>
    out.push({
      id: `d${k}`,
      kind: sale[k][0],
      price: sale[k][1],
      x: d.x0 + 18 + b * 3,
      z: d.z0 + (row ? 25.4 : 18),
      a: 0,
      paint: ['plum', 'cream', 'teal', 'orange', 'white', 'black'][k],
      owner: 'dealer',
    }),
  );
  [
    [0, 0],
    [1, 0],
    [4, 0],
    [6, 0],
    [2, 1],
    [3, 1],
    [7, 1],
  ].forEach(([b, row], k) =>
    out.push({
      id: `l${k}`,
      kind: ['sedan', 'wagon', 'hatch', 'pickup', 'sedan', 'scout', 'saloon'][k],
      x: p.x0 + 5.5 + b * 3,
      z: row ? p.z1 - 7.1 : p.z0 + 7.1,
      a: row ? 0 : Math.PI,
      paint: ['white', 'black', 'teal', 'cream', 'plum', 'orange', 'white'][k],
      owner: 'stranger',
    }),
  );
  [
    [0, 0, 0, 'saloon', 'cream'],
    [0, 1, 1, 'hatch', 'orange'],
    [1, 0, 1, 'sedan', 'black'],
    [1, 0, 2, 'wagon', 'plum'],
    [1, 1, 3, 'scout', 'teal'],
    [2, 0, 0, 'sedan', 'white'],
    [2, 1, 2, 'pickup', 'orange'],
    [3, 1, 0, 'roadster', 'plum'],
    [3, 0, 3, 'hatch', 'white'],
  ].forEach(([k, row, n, kind, paint], q) => {
    const b = bayAt(row, n);
    out.push({ id: `g${q}`, kind, x: b.x, z: b.z, a: b.a, paint, owner: 'stranger', ...(k ? { lv: LEVELS[k] } : {}) });
  }); // and in the multi-storey, some on every floor
  return out;
})();

/** Buildings you can walk into: the ground floor is a room behind the street door. Each is a shell of four walls, with a gap
 *  for the door in the middle of its shop front, instead of one solid block. */
export const ENTER = ['tailor', 'cafe', 'bar', 'press', 'garage', 'clinic', 'home', 'warden'];
/** The ones in the east districts. They are not in the story's plans (PLACES), so nobody's day changes because of them:
 *  each is found by the kind of building and its corner, and has a `name`, the sign's colour, and a `board` where the words over the door are not the name. */
export const VENUES = {
  diner: { name: 'the Moonlight Diner', kind: 'diner', x: 456, z: 104, sign: '#c8553d' },
  grocer: { name: 'Freshway Grocery', kind: 'supermarket', x: 498, z: 102, sign: '#4a9a5a' },
  grand: { name: 'the Grand Hotel', kind: 'hotel', x: 367, z: 103, sign: '#b08a3a' },
  outfit: { name: 'the Strip Outfitters', board: 'CLOTHES & BARBER', kind: 'strip', x: 454, z: 146, sign: '#8a5aa8' },
  catch: { name: 'the Oyster Shack', kind: 'seafood', x: 500, z: 207, sign: '#3a8ab0' },
  flat: { name: 'the flat on Linden Court', board: 'LINDEN COURT', kind: 'apartment', x: 366, z: 75, sign: '#d8a03a' },
  chemist: { name: 'the Beach Road Chemist', board: 'CHEMIST', kind: 'strip', x: 515, z: 208, sign: '#3f9a6a' },
  electric: { name: 'Brightwave Electrical', kind: 'office', x: 338, z: 102, sign: '#3a6ab0', deep: 11.6 },
  kiosk: { name: 'the petrol station shop', board: 'PETROL & PROVISIONS', kind: 'kiosk', x: 513, z: 147, sign: '#b8312a' },
};
export const ROOM_IDS = [...ENTER, ...Object.keys(VENUES)];
for (const [id, v] of Object.entries(VENUES)) {
  const b = BUILDINGS.find((q) => q.kind === v.kind && q.x0 === v.x && q.z0 === v.z);
  if (!b) throw new Error(`no building for ${id}`);
  b.venue = id;
}
/** Opening hours, by the clock (25 is one in the morning). The game keeps SHUT in step with the time. */
export const HOURS = {
  tailor: [8, 19],
  cafe: [7, 21],
  bar: [11, 25],
  press: [8, 20],
  garage: [7, 19],
  clinic: [8, 20],
  home: [0, 48],
  warden: [0, 48],
  diner: [0, 48],
  grocer: [7, 22],
  grand: [0, 48],
  outfit: [9, 20],
  catch: [11, 23],
  flat: [0, 48],
  chemist: [8, 20],
  electric: [9, 19],
  kiosk: [6, 24],
}; /* your room and the Warden Post never shut */
export const SHUT = new Set();
export const isOpen = (id, hour) => {
  const [a, b] = HOURS[id];
  return (hour >= a && hour < b) || hour + 24 < b;
};
export const WALL = .3,
  DOOR_W = 1.5,
  STOREY = 4;
for (const b of BUILDINGS) {
  if (!ENTER.includes(b.place) && !b.venue) continue;
  const side = b.venue ? b.front : PLACES[b.place].door,
    mid = (b.x0 + b.x1) / 2,
    a = mid - DOOR_W / 2,
    e = mid + DOOR_W / 2,
    front = side === 's' ? [b.z1 - WALL, b.z1] : [b.z0, b.z0 + WALL],
    thick = Math.max(WALL, b.z1 - b.z0 - (VENUES[b.venue]?.deep ?? 1e3)),
    back =
      side === 's'
        ? [b.z0, b.z0 + thick]
        : [b.z1 - thick, b.z1]; /* `deep`: a shop at the front of a building that goes on behind it */
  b.hollow = {
    side,
    door: { x: mid, z: side === 's' ? b.z1 : b.z0, out: side === 's' ? 1 : -1 },
    x0: b.x0 + WALL,
    x1: b.x1 - WALL,
    z0: side === 's' ? back[1] : b.z0 + WALL,
    z1: side === 's' ? b.z1 - WALL : back[0],
    shut: { x0: a, x1: e, z0: front[0], z1: front[1] },
  };
  b.slabs = [
    { x0: b.x0, x1: b.x0 + WALL, z0: b.z0, z1: b.z1 },
    { x0: b.x1 - WALL, x1: b.x1, z0: b.z0, z1: b.z1 },
    { x0: b.x0, x1: b.x1, z0: back[0], z1: back[1] },
    { x0: b.x0, x1: a, z0: front[0], z1: front[1] },
    { x0: e, x1: b.x1, z0: front[0], z1: front[1] },
  ];
}
/** Is a circle of radius r at p inside a wall? A room's walls count, the room itself does not. */
export function inWall(p, r = 0) {
  return BUILDINGS.some((b) =>
    (b.slabs ?? [b]).some(
      (w) => Math.hypot(p.x - Math.max(w.x0, Math.min(p.x, w.x1)), p.z - Math.max(w.z0, Math.min(p.z, w.z1))) < r - .02,
    ),
  );
}
/** The room someone at (x, z) is standing in, or null. */
export function roomAt(x, z) {
  for (const b of BUILDINGS) {
    const h = b.hollow;
    if (h && x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) return b.place ?? b.venue;
  }
  return null;
}

export function doorOf(id) {
  const p = PLACES[id],
    r = blockRect(...p.at);
  return { x: (r.x0 + r.x1) / 2, z: p.door === 's' ? r.z1 + 1.2 : r.z0 - 1.2 };
}
export const DOORS = Object.fromEntries(Object.keys(PLACES).map((id) => [id, doorOf(id)]));

// Buildings by grid cell, so a collision or sight test looks at one block instead of all.
const cells = new Map();
for (const b of BUILDINGS) {
  const k = Math.floor((b.x0 - ROAD) / PITCH) * 1024 + Math.floor((b.z0 - ROAD) / PITCH);
  (cells.get(k) ?? cells.set(k, []).get(k)).push(b);
}
const NONE = [],
  cellAt = (x, z) => cells.get(Math.floor((x - ROAD + 1) / PITCH) * 1024 + Math.floor((z - ROAD + 1) / PITCH)) ?? NONE;

/** Height of the ground underfoot: the roadway lies a kerb lower than the pavement. */
export function groundAt(x, z) {
  if (z < -2) return landAt(x, z); // the hills (land.js)
  if (inBay(x, z)) return bayFloor(z); // the beach, and out to sea (bay.js)
  const road = (v) => {
    const f = ((v % PITCH) + PITCH) % PITCH;
    return Math.min(1, Math.max(0, Math.min(f - 2.3, 9.7 - f) / .25));
  };
  if (inPark(x, z)) return deckAt(x, z, level.y); // the car park: the floor you are on
  const h = homeAt(x, z);
  if (h) return homeFloor(h, x, z, level.y);
  return .14 * (1 - Math.max(road(x), road(z)));
}

/** Push a circle out of walls and solid things and keep it on the island. `feet`: how high its feet are, so a jump clears
 *  what is lower. Returns true when it touched something. */
export function collide(p, r, feet = level.y, whole = false) {
  let thing = shove(p, r, feet),
    hit = bounds(p, r, whole);
  hit = collideWalls(p, r, whole) || hit; // the island's edge gives way to a prop that stands right at it
  for (let k = 0; k < 4 && hit; k++) {
    const again = shove(p, r, feet);
    if (!again) break;
    thing ??= again;
    collideWalls(p, r, whole);
  } // a wall pushed it into a bench: settle again
  return hit || !!thing;
}
function collideWalls(p, r, whole) {
  let hit = false;
  const A = cellAt(p.x - r, p.z - r),
    B = cellAt(p.x + r, p.z + r);
  for (const w of A === B ? A : [...new Set([...A, ...B])])
    if (w.decks && !whole) hit = deckWalls(p, r) || hit;
    else if (w.home && !whole) hit = homeWalls(w.home, p, r) || hit;
    else
      for (const b of whole || !w.slabs
        ? [w]
        : SHUT.has(w.place ?? w.venue) && !inside(w, p)
          ? [...w.slabs, w.hollow.shut]
          : w.slabs) {
        // a car never gets in; a shut door keeps you out (never in)
        const cx = Math.max(b.x0, Math.min(p.x, b.x1)),
          cz = Math.max(b.z0, Math.min(p.z, b.z1));
        const dx = p.x - cx,
          dz = p.z - cz,
          d = Math.hypot(dx, dz);
        if (d >= r) continue;
        hit = true;
        if (d > 1e-6) {
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
          continue;
        }
        const out = [
          [p.x - b.x0, -1, 0],
          [b.x1 - p.x, 1, 0],
          [p.z - b.z0, 0, -1],
          [b.z1 - p.z, 0, 1],
        ].sort((a, c) => a[0] - c[0])[0];
        p.x += out[1] * (out[0] + r);
        p.z += out[2] * (out[0] + r);
      }
  return hit;
}
/** Keeps a circle on the island, or within the buoys of the bay (`whole`: things, which stay ashore). */
function bounds(p, r, whole) {
  if (!whole && p.z > SHORE - 1 && p.x > BAY.x0 - 3) {
    const x = Math.max(BAY.x0 + r, Math.min(BAY.x1 - r, p.x)),
      z = Math.min(BAY.z1 - r, p.z),
      hit = x !== p.x || z !== p.z;
    p.x = x;
    p.z = z;
    return hit;
  }
  const inTown = p.x >= r && p.x <= WIDTH - r && p.z >= r && p.z <= SHORE - r,
    inHills = p.x >= WILD.x0 + r && p.x <= WILD.x1 - r && p.z >= WILD.z0 + r && p.z <= r;
  if (inTown || inHills) return false; // the wall between them is a solid with gaps for the roads
  const a = { x: Math.max(r, Math.min(WIDTH - r, p.x)), z: Math.max(r, Math.min(SHORE - r, p.z)) },
    b = { x: Math.max(WILD.x0 + r, Math.min(WILD.x1 - r, p.x)), z: Math.max(WILD.z0 + r, Math.min(r, p.z)) };
  const q = Math.hypot(a.x - p.x, a.z - p.z) <= Math.hypot(b.x - p.x, b.z - p.z) ? a : b;
  p.x = q.x;
  p.z = q.z;
  return true;
}

const inside = (h, p) => p.x > h.x0 && p.x < h.x1 && p.z > h.z0 && p.z < h.z1;
/** Can a see b, with no building between? Samples the line every 1.5 m. */
export function sees(a, b) {
  const d = Math.hypot(b.x - a.x, b.z - a.z),
    n = Math.ceil(d / 1.5);
  for (let i = 1; i < n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n,
      z = a.z + ((b.z - a.z) * i) / n;
    for (const w of cellAt(x, z))
      if (
        x > w.x0 &&
        x < w.x1 &&
        z > w.z0 &&
        z < w.z1 &&
        !(w.hollow && inside(w.hollow, a) && inside(w.hollow, b)) &&
        !(w.home && homeAt(a.x, a.z) === w.home && homeAt(b.x, b.z) === w.home)
      )
        return false; // two people in the same room see each other
  }
  return true;
}

// Cars at the kerb, two wheels up on the pavement as in any old town. The same ones every morning; kept clear of doors and corners.
export const KERB = 2.5;
export const PARKED = (() => {
  const rng = new Rng(909),
    out = [],
    paints = ['white', 'teal', 'orange', 'black', 'cream', 'plum'],
    clear = (x, z) =>
      !Object.values(DOORS).some((d) => Math.hypot(d.x - x, d.z - z) < 6.5) &&
      !out.some((c) => Math.hypot(c.x - x, c.z - z) < 6.4);
  const add = (x, z, a) => {
    if (clear(x, z)) out.push({ x, z, a, paint: rng.pick(paints) });
  };
  for (let j = 1; j <= NZ; j++)
    for (let i = 0; i < OLD_NX; i++) {
      // roads running east
      const south = j < NZ && rng.chance(.4),
        n = rng.pick([1, 1, 2, 2, 3]),
        x0 = i * PITCH + ROAD + rng.range(6, 12);
      for (let k = 0; k < n; k++) {
        const x = x0 + k * rng.range(6.4, 8),
          near = x - i * PITCH;
        if (near < ROAD + BLOCK - 5 && Math.abs(near - 21) > 4.4 && Math.abs(near - 24) > 3.6)
          add(x, j * PITCH + (south ? ROAD - KERB : KERB), south ? Math.PI / 2 : -Math.PI / 2);
      }
    }
  for (let j = 0; j < NZ; j++)
    for (let i = 1; i < OLD_NX; i++) {
      // and south
      if (!rng.chance(.72)) continue;
      const east = rng.chance(.5);
      for (
        let k = 0, z = j * PITCH + ROAD + rng.range(6, 16);
        k < 3 && (!k || rng.chance(.6)) && z < j * PITCH + ROAD + BLOCK - 5;
        k++, z += rng.range(6.6, 8)
      )
        add(i * PITCH + (east ? ROAD - KERB : KERB), z, east ? Math.PI : 0);
    }
  const east = new Rng(919); // the new streets, with their own dice
  for (let j = 1; j <= NZ; j++)
    for (let i = OLD_NX; i < NX; i++) {
      if (!east.chance(.75)) continue;
      const south = j < NZ && east.chance(.5);
      for (
        let k = 0, x = i * PITCH + ROAD + east.range(5, 9);
        k < 3 && x < i * PITCH + ROAD + BLOCK - 5;
        k++, x += east.range(6.6, 8.4)
      )
        if (east.chance(.7)) add(x, j * PITCH + (south ? ROAD - KERB : KERB), south ? Math.PI / 2 : -Math.PI / 2);
    }
  for (let j = 0; j < NZ; j++)
    for (let i = OLD_NX; i < NX; i++) {
      if (!east.chance(.6)) continue;
      const e = east.chance(.5);
      for (
        let k = 0, z = j * PITCH + ROAD + east.range(6, 14);
        k < 3 && z < j * PITCH + ROAD + BLOCK - 5;
        k++, z += east.range(6.6, 8)
      )
        if (east.chance(.7)) add(i * PITCH + (e ? ROAD - KERB : KERB), z, e ? Math.PI : 0);
    }
  return out;
})();

export function districtAt(z, x = 0) {
  return districtOf(Math.max(0, Math.min(NX - 1, Math.floor((x - ROAD / 2) / PITCH))), Math.floor((z - ROAD / 2) / PITCH));
}

// Pavement corners, four per block, joined along each block side and across each road.
export const NODES = [],
  EDGES = [];
/* corners: 0 nw, 1 ne, 2 sw, 3 se. The old town's corners keep the numbers they always had; the new blocks' come after. */
const nodeId = (i, j, c) => (i < OLD_NX ? j * OLD_NX + i : OLD_NX * NZ + j * (NX - OLD_NX) + i - OLD_NX) * 4 + c;
for (const [i, j] of [...Array(NZ * OLD_NX)]
  .map((_, k) => [k % OLD_NX, Math.floor(k / OLD_NX)])
  .concat([...Array(NZ * (NX - OLD_NX))].map((_, k) => [OLD_NX + (k % (NX - OLD_NX)), Math.floor(k / (NX - OLD_NX))]))) {
  const r = blockRect(i, j),
    o = 1.2;
  NODES.push(
    { x: r.x0 - o, z: r.z0 - o },
    { x: r.x1 + o, z: r.z0 - o },
    { x: r.x0 - o, z: r.z1 + o },
    { x: r.x1 + o, z: r.z1 + o },
  );
  EDGES.push(
    [nodeId(i, j, 0), nodeId(i, j, 1)],
    [nodeId(i, j, 2), nodeId(i, j, 3)],
    [nodeId(i, j, 0), nodeId(i, j, 2)],
    [nodeId(i, j, 1), nodeId(i, j, 3)],
  );
  if (i + 1 < NX) EDGES.push([nodeId(i, j, 1), nodeId(i + 1, j, 0)], [nodeId(i, j, 3), nodeId(i + 1, j, 2)]);
  if (j + 1 < NZ) EDGES.push([nodeId(i, j, 2), nodeId(i, j + 1, 0)], [nodeId(i, j, 3), nodeId(i, j + 1, 1)]);
}
const near = NODES.map(() => []);
for (const [a, b] of EDGES) {
  const d = Math.hypot(NODES[a].x - NODES[b].x, NODES[a].z - NODES[b].z);
  near[a].push([b, d]);
  near[b].push([a, d]);
}
// NEXT[t][a]: the corner to walk to from a on the shortest way to t.
const NEXT = NODES.map((_, t) => {
  const best = new Float64Array(NODES.length).fill(Infinity),
    next = new Int16Array(NODES.length).fill(-1),
    open = new Set([t]);
  best[t] = 0;
  while (open.size) {
    let u = -1;
    for (const n of open) if (u < 0 || best[n] < best[u]) u = n;
    open.delete(u);
    for (const [v, d] of near[u])
      if (best[u] + d < best[v] - 1e-9) {
        best[v] = best[u] + d;
        next[v] = u;
        open.add(v);
      }
  }
  return next;
});
/** A walkable way between two pavement points. Both must be on a block side, as doors and corners are. */
export function route(from, to) {
  const side = (p) =>
    NODES.map((n, i) => [Math.hypot(n.x - p.x, n.z - p.z), i])
      .filter(([, i]) => Math.abs(NODES[i].x - p.x) < 1.6 || Math.abs(NODES[i].z - p.z) < 1.6)
      .sort((a, b) => a[0] - b[0]);
  const closest = (p) =>
    (side(p)[0] ?? NODES.map((n, i) => [Math.hypot(n.x - p.x, n.z - p.z), i]).sort((a, b) => a[0] - b[0])[0])[1];
  if (fenced(from) && fenced(to)) return [{ x: to.x, z: to.z }];
  const room = roomAt(from.x, from.z);
  if (room && room !== roomAt(to.x, to.z)) {
    const d = BUILDINGS.find((b) => (b.place ?? b.venue) === room).hollow,
      o = d.side === 's' ? 1 : -1,
      step = { x: d.door.x, z: d.door.z + o * 1.4 };
    return [{ x: d.door.x, z: d.door.z - o * 1.2 }, step, ...route(step, to)];
  } // out by the door first
  const start = yard(from, to),
    end = yard(to, from); // a door set back behind a forecourt: by the side of the block that is open
  if (start || end) {
    const a = start?.at(-1) ?? from,
      b = end?.at(-1) ?? to;
    return [
      ...(start ?? []),
      ...(start && end && Math.hypot(a.x - b.x, a.z - b.z) < 3 ? [b] : route(a, b)),
      ...(end ? [...end.slice(0, -1).reverse(), { x: to.x, z: to.z }] : []),
    ];
  }
  const outOf = gate(from, to),
    into = gate(to, from),
    a = closest(outOf ?? from),
    b = closest(into ?? to),
    out = [];
  if (outOf) out.push(outOf.inner, outOf);
  for (let n = a; n !== b; n = NEXT[b][n]) out.push({ ...NODES[n] });
  out.push({ ...NODES[b] });
  if (into) out.push(into, into.inner);
  out.push({ x: to.x, z: to.z });
  while (
    !outOf &&
    out.length > 1 &&
    Math.hypot(out[1].x - from.x, out[1].z - from.z) < Math.hypot(out[1].x - out[0].x, out[1].z - out[0].z) &&
    !walled(from, out[1])
  )
    out.shift(); /* past the first corner, where that way is clear */
  return out;
}
/** Does a straight walk from a to b run into a building? */
export function walled(a, b, near = .2, from = .6) {
  const l = Math.hypot(b.x - a.x, b.z - a.z),
    n = Math.ceil(l / .6);
  for (let k = Math.round(from / .6); k < n; k++) {
    const x = a.x + ((b.x - a.x) * k) / n,
      z = a.z + ((b.z - a.z) * k) / n;
    if (cellAt(x, z).some((q) => x > q.x0 - near && x < q.x1 + near && z > q.z0 - near && z < q.z1 + near)) return true;
  }
  return false;
}
/** For a point well inside a block (a forecourt, a yard): where on the pavement round it you can walk straight out to, on the
 *  side nearest the way you are going. Null on the pavement itself, where nothing is in the way. */
function yard(p, other) {
  const i = Math.floor((p.x - ROAD) / PITCH),
    j = Math.floor((p.z - ROAD) / PITCH);
  if (i < 0 || j < 0 || i >= NX || j >= NZ || fenced(p)) return null;
  const r = blockRect(i, j),
    m = 1.2;
  if (p.x < r.x0 + 1 || p.x > r.x1 - 1 || p.z < r.z0 + 1 || p.z > r.z1 - 1) return null;
  const out = (k) =>
    [
      { x: p.x + k, z: r.z0 - m },
      { x: p.x + k, z: r.z1 + m },
      { x: r.x0 - m, z: p.z + k },
      { x: r.x1 + m, z: p.z + k },
    ].filter((q) => !walled(p, q));
  const open = out(0);
  let clear = open.filter((q) => !walled(p, q, 2.2, 2.4) && !fencedOff(p, q)); // not along the shop front, where its crates and trolleys stand, nor over a fence
  if (!clear.length) {
    const way = maze(p, i, j);
    if (way) return way;
  } // shut in by fences: round them, by the gate
  const best = (clear.length ? clear : open).sort(
    (a, b) =>
      Math.hypot(a.x - p.x, a.z - p.z) * 2 +
      Math.hypot(a.x - other.x, a.z - other.z) -
      Math.hypot(b.x - p.x, b.z - p.z) * 2 -
      Math.hypot(b.x - other.x, b.z - other.z),
  )[0];
  return best ? [best] : null;
}
/** The ground of block i, j in half-metre squares: 1 where somebody cannot stand, for a house or a fence. Worked out once. */
const GROUND = new Map(),
  SQ = .5,
  SIDE = 70;
function ground(i, j) {
  const key = i * 100 + j;
  if (GROUND.has(key)) return GROUND.get(key);
  const r = blockRect(i, j),
    g = new Uint8Array(SIDE * SIDE);
  for (let b = 0; b < SIDE; b++)
    for (let a = 0; a < SIDE; a++) {
      const q = { x: r.x0 - 1.5 + a * SQ, z: r.z0 - 1.5 + b * SQ };
      if (
        cellAt(q.x, q.z).some((w) => q.x > w.x0 - .4 && q.x < w.x1 + .4 && q.z > w.z0 - .4 && q.z < w.z1 + .4) ||
        [...nearby(q.x, q.z, .4)].some((o) => o.top > .4 && overlap(q, .4, o))
      )
        g[b * SIDE + a] = 1;
    }
  GROUND.set(key, g);
  return g;
}
/** The way out of a block on foot, square by square to the nearest pavement, as a few straight stretches. Null when shut in. */
function maze(p, i, j) {
  const r = blockRect(i, j),
    g = ground(i, j),
    at = (n) => ({ x: r.x0 - 1.5 + (n % SIDE) * SQ, z: r.z0 - 1.5 + Math.floor(n / SIDE) * SQ }),
    ca = Math.round((p.x - r.x0 + 1.5) / SQ),
    cb = Math.round((p.z - r.z0 + 1.5) / SQ);
  let from = -1,
    near = 9;
  for (let b = cb - 3; b <= cb + 3; b++)
    for (let a = ca - 3; a <= ca + 3; a++)
      if (a >= 0 && b >= 0 && a < SIDE && b < SIDE && !g[b * SIDE + a]) {
        const d = Math.hypot(a - ca, b - cb);
        if (d < near) {
          near = d;
          from = b * SIDE + a;
        }
      }
  if (from < 0) return null;
  const back = new Int32Array(SIDE * SIDE).fill(-1),
    queue = [from];
  back[from] = from;
  let end = -1;
  for (let k = 0; k < queue.length; k++) {
    const n = queue[k],
      a = n % SIDE,
      b = (n - a) / SIDE;
    if (a < 2 || b < 2 || a > SIDE - 4 || b > SIDE - 4) {
      end = n;
      break;
    }
    for (const m of [n - 1, n + 1, n - SIDE, n + SIDE])
      if (!g[m] && back[m] < 0) {
        back[m] = n;
        queue.push(m);
      }
  }
  if (end < 0) return null;
  const cells = [end];
  while (cells[0] !== from) cells.unshift(back[cells[0]]);
  const open = (u, v) => {
    const A = at(u),
      B = at(v),
      n = Math.ceil(Math.hypot(B.x - A.x, B.z - A.z) / .25);
    for (let k = 0; k <= n; k++) {
      const a = Math.round((A.x + ((B.x - A.x) * k) / n - r.x0 + 1.5) / SQ),
        b = Math.round((A.z + ((B.z - A.z) * k) / n - r.z0 + 1.5) / SQ);
      if (g[b * SIDE + a]) return false;
    }
    return true;
  };
  const way = [];
  for (let k = 0; k < cells.length - 1;) {
    let m = cells.length - 1;
    while (m > k + 1 && !open(cells[k], cells[m])) m--;
    way.push(at(cells[m]));
    k = m;
  }
  return way.length ? way : [at(end)];
}
/** Does a fence, a hedge or a railing stand across the straight way from a to b? */
function fencedOff(a, b) {
  const l = Math.hypot(b.x - a.x, b.z - a.z),
    n = Math.ceil(l / .4);
  for (let k = 1; k <= n; k++) {
    const q = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
    for (const o of nearby(q.x, q.z, .4)) if (o.top > .4 && overlap(q, .4, o)) return true;
  }
  return false;
}
const fenced = (q) => {
  const g = blockRect(...PLACES.lantern.at);
  return q.x > g.x0 && q.x < g.x1 && q.z > g.z0 && q.z < g.z1;
};
/** Can you walk straight from a to b, as far as the railings of Lantern Gardens go? */
export const straight = (a, b) => fenced(a) === fenced(b);
/** Lantern Gardens are railed in: a way into or out of them goes by the gate nearest the other end. Null for a point outside. */
function gate(q, other) {
  const g = blockRect(...PLACES.lantern.at);
  if (q.x <= g.x0 || q.x >= g.x1 || q.z <= g.z0 || q.z >= g.z1) return null;
  const mx = (g.x0 + g.x1) / 2,
    mz = (g.z0 + g.z1) / 2;
  return [
    [mx, g.z0, 0, -1],
    [mx, g.z1, 0, 1],
    [g.x0, mz, -1, 0],
    [g.x1, mz, 1, 0],
  ]
    .map(([x, z, u, v]) => ({ x: x + u * 1.2, z: z + v * 1.2, inner: { x: x - u * 2, z: z - v * 2 } }))
    .sort((u, v) => Math.hypot(u.x - other.x, u.z - other.z) - Math.hypot(v.x - other.x, v.z - other.z))[0];
}
