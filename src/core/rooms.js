// The rooms behind eight street doors: the SHOP (clothes, and a barber's chair), Odile's café, the Drowned Bell, the
// Saltmarrow Bell's office, Bram's garage, Dr. Osei's clinic, your own room and the Warden Post's front office. You walk in through the door; there is no loading and no
// jump. Each room has its counter and furniture (solid, like everything else), a place for whoever works there, seats or
// standing room for the rest, and the spots where you can buy, eat, get a haircut or be seen to.
//
// Positions are given in the room's own terms: `u` across the room from its left wall as you come in, `v` in from the
// door wall. The people in a room are the ones the day's plan already has inside that building: nobody is invented.
import { BUILDINGS, PLACES, VENUES } from './city.js';
import { CAST } from './cast.js';
import { addSolid } from './solids.js';

/** Furniture: [kind, u0, v0, u1, v1, height] for boxes, [kind, u, v, radius, height] for round things. */
const LAYOUT = {
  tailor: {
    staff: [5.5, 12.9],
    serve: [5.5, 10.4],
    chair: [18, 13.1],
    barber: [19.2, 12.3],
    label: 'SHOP',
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
    things: [
      ['counter', 3.6, 12, 18.4, 13, 1.1],
      ['shelf', 3.6, 14.6, 18.4, 15.1, 2.4],
      ['stool', 5, 11.2, .22, .78],
      ['stool', 7.4, 11.2, .22, .78],
      ['stool', 9.8, 11.2, .22, .78],
      ['stool', 12.2, 11.2, .22, .78],
      ['stool', 14.6, 11.2, .22, .78],
      ['stool', 17, 11.2, .22, .78],
      ['table', 22, 4.5, .55, .76],
      ['table', 25, 9, .55, .76],
      ['table', 22, 12.5, .55, .76],
      ['barrel', 1.2, 2, .45, 1],
      ['barrel', 1.2, 3.1, .45, 1],
    ],
    seats: [
      [5, 11.2, 1],
      [7.4, 11.2, 1],
      [9.8, 11.2, 1],
      [14.6, 11.2, 1],
      [22, 3.6, 0],
      [25, 8.1, 0],
      [22, 11.6, 0],
      [17, 11.2, 1],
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
    seats: [
      [4.8, 11.1, 1],
      [9.8, 11.1, 1],
      [4.8, 14.7, 1],
      [9.8, 8.2, 0],
      [14.6, 4, 0],
    ],
  },
  garage: {
    staff: [8, 13.6],
    serve: [8, 11.6],
    things: [
      ['bench', 2.4, 13.6, 13.6, 14.9, .95],
      ['tyres', 1.3, 2, .5, 1.1],
      ['tyres', 1.3, 3.2, .5, .9],
      ['lift', 16.6, 4, 25.6, 12.4, .22],
      ['drums', 26.2, 13.6, .4, .95],
      ['drums', 25.2, 14.4, .4, .95],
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
    ],
    seats: [
      [5.8, 12.1, 0],
      [22.2, 12.1, 0],
      [2.6, 2.5, 1],
      [4.6, 2.5, 1],
      [24.4, 2.5, 1],
    ],
  },
  clinic: {
    staff: [5.5, 6.9],
    serve: [5.5, 4.4],
    things: [
      ['counter', 2.4, 5.2, 8.6, 6, 1.05],
      ['bed', 15, 9.6, 17, 13.8, .7],
      ['bed', 19.5, 9.6, 21.5, 13.8, .7],
      ['bed', 24, 9.6, 26, 13.8, .7],
      ['cabinet', 1.4, 14.4, 6, 15.1, 1.9],
      ['bench', 10, 1.4, 14.4, 2, .48],
      ['plant', 9, 1.4, .35, 1.2],
    ],
    seats: [
      [11, 1.7, 1],
      [12.6, 1.7, 1],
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
    food: ['burger', 'shake', 'coffee'],
    things: [
      ['counter', 2, 5.8, 11.4, 6.5, 1.05],
      ['shelf', 2.4, 8, 11, 8.38, 2.2],
      ['stool', 3, 5.1, .2, .74],
      ['stool', 4.6, 5.1, .2, .74],
      ['stool', 6.2, 5.1, .2, .74],
      ['stool', 9.8, 5.1, .2, .74],
      ['table', 2.4, 2, .48, .76],
      ['table', 11, 2, .48, .76],
    ],
    seats: [
      [3, 5.1, 1],
      [4.6, 5.1, 1],
      [6.2, 5.1, 1],
      [9.8, 5.1, 1],
      [2.4, 2.9, 1],
      [11, 2.9, 1],
    ],
  },
  grocer: {
    // 27.4 x 14.4: aisles, and the till by the door
    staff: [21.4, 3.2],
    serve: [19.2, 3.2],
    food: ['apple', 'sandwich', 'bandage'],
    things: [
      ['counter', 20, 2, 20.7, 5.4, 1],
      ['shelf', 5, 14, 26, 14.38, 2.1],
      ['aisle', 3, 4.4, 10.6, 5.4, 1.7],
      ['aisle', 3, 7.4, 10.6, 8.4, 1.7],
      ['aisle', 3, 10.4, 10.6, 11.4, 1.7],
      ['aisle', 14.6, 7.4, 23.6, 8.4, 1.7],
      ['aisle', 14.6, 10.4, 23.6, 11.4, 1.7],
      ['crates', 1, 1, 3.6, 2.4, .9],
      ['crates', 5, 1, 7.6, 2.4, .9],
      ['plant', 26.4, 1.2, .35, 1.2],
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
      ['bench', 3, 5.2, 3.7, 8.6, .48],
      ['bench', 21.7, 5.2, 22.4, 8.6, .48],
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
    ],
    seats: [
      [3.35, 6, 1],
      [3.35, 7.8, 1],
      [22.05, 6, 1],
      [22.05, 7.8, 1],
    ],
  },
  outfit: {
    // 27.4 x 11.4: clothes on one side, the barber on the other
    staff: [5.5, 9.6],
    serve: [5.5, 7],
    chair: [18.6, 8.6],
    barber: [19.8, 7.8],
    clothes: true,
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
  flat: {
    // 27.4 x 10.4: yours once you pay for it
    things: [
      ['bed', 22.6, 6.6, 26.6, 9.4, .62],
      ['cabinet', 16.6, 9.7, 19.8, 10.38, 2.05],
      ['table', 5.6, 5.4, .55, .76],
      ['counter', 1, 9.2, 7.4, 10, .95],
      ['shelf', 8.6, 10, 13.4, 10.38, 1.8],
      ['bench', 2, 1.6, 5.4, 2.3, .48],
      ['desk', 24.4, 1.6, 26.4, 3.2, .76],
      ['plant', 1, 4.4, .35, 1.2],
    ],
    seats: [
      [5.6, 6.6, 1],
      [24.6, 8, 1],
    ],
    bed: [24.6, 5.7],
    wardrobe: [18.2, 8.8],
    lease: 60,
  },
};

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
  ROOMS[id] = {
    id,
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
  for (const t of things) {
    if (t.kind === 'mirror' || t.kind === 'rug') continue; // flat on the wall
    if (t.round) addSolid({ kind: t.kind, x: t.x, z: t.z, r: t.r, top: t.top });
    else {
      // a long counter is a row of boxes, so the grid stays fine
      const nx = Math.ceil((t.x1 - t.x0) / 4.4),
        nz = Math.ceil((t.z1 - t.z0) / 4.4),
        dx = (t.x1 - t.x0) / nx,
        dz = (t.z1 - t.z0) / nz;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++)
          addSolid({ kind: t.kind, x: t.x0 + dx * (i + .5), z: t.z0 + dz * (j + .5), top: t.top, a: 0, w: dx / 2, d: dz / 2 });
    }
  }
}

/** Where a seat faces and how high it is: on a stool, toward the counter; on a bench or a bed, into the room; on a chair
 *  of its own (`chair` set: the drawing puts one there), toward the table or desk beside it; standing, toward the room. */
function seat(p, things, out, b) {
  const face = (x, z) => Math.atan2(x - p.x, z - p.z),
    mid = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
  const under = things.find((t) =>
    t.round
      ? Math.hypot(t.x - p.x, t.z - p.z) < t.r + .1
      : p.x > t.x0 - .1 && p.x < t.x1 + .1 && p.z > t.z0 - .1 && p.z < t.z1 + .1,
  );
  const centre = (t) => (t.round ? t : { x: Math.max(t.x0, Math.min(t.x1, p.x)), z: Math.max(t.z0, Math.min(t.z1, p.z)) }),
    gap = (t) => Math.hypot(centre(t).x - p.x, centre(t).z - p.z);
  if (!p.sit) return { ...p, a: face(mid.x, mid.z) };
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
const deskWarden = (s) => CAST.find((c) => c.warden && s.npcs[c.id].inside && s.npcs[c.id].goal === 'warden')?.id ?? null;
export const staffOf = (id, s) => (id === 'warden' ? (s ? deskWarden(s) : null) : (WORKS[id] ?? null));

/** Where someone the plan has inside a room is, while you are in that room too: the counter for whoever works there,
 *  otherwise a seat, the same one each time. Null for anyone not in your room. */
export function roomSpot(s, id) {
  const n = s.npcs[id],
    room = s.player.room;
  if (!room || !n.inside || n.goal !== room) return null;
  if (room === 'home') return null; // whoever else lodges here is upstairs
  const r = ROOMS[room],
    boss = staffOf(room, s);
  if (boss === id) return r.staff;
  const here = CAST.filter((c) => c.id !== boss && s.npcs[c.id].inside && s.npcs[c.id].goal === room).map((c) => c.id),
    k = here.indexOf(id);
  return r.seats[k % r.seats.length];
}
