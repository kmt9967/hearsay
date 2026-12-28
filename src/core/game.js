// The whole game, without a screen. Give it a seed and inputs and it plays out the same every time,
// in a browser or in a test. Everything that matters lives in `state`, which is plain JSON.
import { SEATS, seatOf, yourSeat } from './seats.js';
import { Rng, clamp, dist } from './rng.js';
import { nearby, overlap, SOLIDS } from './solids.js';
import { bring, keepActions, keepStep, sell } from './keep.js';
import { soakStep } from './puddles.js';
import { seaStep } from './sea.js';
import { doorstepActions, doorstepStep, knockFor } from './doorsteps.js';
import { raftEdge, upRaft } from './body.js';
import { parkAct, parkActions, parkStep } from './parking.js';
import { homeAt } from './homes.js';
import { MEAL, flatDo, homeActions, homeDo, homesStep, moveIn, strongbox } from './living.js';
import { PLATED, serve, shopActions, shopDo, footing, shopsStep, sittersIn, use } from './shops.js';
import { inside as inPark, level as floor, same, settleOn, together, on as onFloor } from './decks.js';
import { collide, groundAt, DOORS, ROAD, PITCH, NX, NZ, SHORE, WIDTH, KERB, PARKED, LOT_CARS } from './city.js';
import { BY_ID, CAST, SUSPECTS } from './cast.js';
import { COATS, PAINTS, fade, newMinds, opinion, verdict, witness, pointsAtPlayer } from './mind.js';
import { newPeople, updatePeople } from './people.js';
import { boothActions, boothDo, boothStep } from './booths.js';
import { chased, heatOf, updateLaw, WARDENS } from './law.js';
import { Jobs } from './jobs.js';
import { Case } from './case.js';
import { remember, scheme, updateWill } from './will.js';
import { nightActions, speakUp, updateNight } from './night.js';
import { grip, weather, bank, shroud } from './weather.js';
import { printPaper } from './paper.js';
import { onFoot, hurt, tumble } from './body.js';
import { jostle, react, THEM } from './crowd.js';
import { keepClear, sweptGap } from './clearance.js';
import { chassis, give, pointSpeed, shove as kick } from './chassis.js';
import { ride, topple, isTwo } from './ride.js';
import { roll, righted, tipped, trip } from './roll.js';
import { dent, half, handling, harm, rounds, kindOf, HANDLING } from './fleet.js';
import { COUNT, newTraffic, moveTraffic, RIDDEN } from './traffic.js';
import { atWork } from './atwork.js';
import { BIKES, CARS, bikeAt, carAt } from './standing.js';
import { clearExits } from './forecourt.js';
import { busAct, busActions, busStep, busesOut, clearBays, riding } from './bus.js';
import { garage, hauledOut, letGo, overnight, thin } from './commute.js';
import { DIR, rule, light, centre } from './roads.js';
import { driverOut, pullOut, robbed, updateMotorists, PULL_TIME } from './motorists.js';
import { newLocals } from './strollers.js';
import {
  COUNT as WALKERS,
  MODELS as LOOKS,
  WOMEN,
  newWalkers,
  updateWalkers,
  bumpWalker,
  struck,
  startle,
  R as WALKER,
} from './walkers.js';
import { roomAt, SHUT, ROOM_IDS, isOpen, BUILDINGS } from './city.js';
import { COUNTER, HANDS, called, handIn } from './counter.js';
import { ROOMS, roomSpot, staffOf } from './rooms.js';
import { closing, comeIn, indoors, onDuty, serving } from './indoors.js';
import { approach, planEntry, planExit, TIME, WALK } from './doors.js';
import { outingAct, outingActions, updateOutings } from './outings.js';
import { tuneAct, tuneActions, tunesStep } from './tunes.js';
import { pianistAct, pianistActions, pianistStep } from './pianist.js';
import { inFrame, poolAct, poolActions, poolStep } from './pool.js';
import { updateLoose } from './loose.js';
import { fell, fixtureAct, fixtureActions, setFixtures, updateFixtures } from './fixtures.js';
import { isOld, settle } from './migrate.js';
import { ITEM, HAIR, HAIR_TINT, buy, cut, dress } from './wardrobe.js';
import { burns, dry, fuelAct, fuelActions, fuelOf, fuelStep, level, nearPump, run as burn } from './fuel.js';

export const HOUR = 20; // seconds of play per hour in town
export const START = 8 * HOUR; // 08:00 on day 1
export const HEARING = (3 * 24 + 12) * HOUR; // noon on day 4
export const FERRY_PRICE = 600;
export const SAVE_VERSION = 2;
const STEP = 1 / 30;

/** Street benches, and the place in front of the right-hand half of one where you sit: passers-by take the middle. */
const RISE = .6;
const CAR_NAME = {
  muscle: 'muscle car',
  roadster: 'roadster',
  hatch: 'hatchback',
  pickup: 'pickup',
  wagon: 'station wagon',
  scout: '4×4',
  roadbike: 'motorcycle',
  sport: 'sports motorcycle',
  chopper: 'cruiser motorcycle',
  scooter: 'moped',
  bicycle: 'bicycle',
  mountain: 'mountain bike',
};
export function newState(seed) {
  const rng = new Rng(seed),
    culprit = rng.pick(SUSPECTS);
  return {
    version: SAVE_VERSION,
    seed,
    rng: 0,
    t: START,
    money: 60,
    culprit,
    ended: null,
    player: {
      x: DOORS.home.x,
      z: DOORS.home.z + 1,
      a: 0,
      vx: 0,
      vz: 0,
      wind: 1,
      car: null,
      coat: 'grey',
      cargo: null,
      hidden: false,
      held: false,
    },
    cars: CARS.map(carAt).concat(
      PARKED.map((c, k) => ({ id: `p${k}`, x: c.x, z: c.z, a: c.a, v: 0, paint: c.paint, owner: 'stranger', taken: false })),
    ),
    traffic: COUNT.map((n) => newTraffic(n, PAINTS[n % PAINTS.length])),
    npcs: newPeople(rng),
    minds: newMinds(rng, culprit),
    met: ['odile'],
    met2: {},
    facts: {},
    nextFact: 1,
    nextJob: 1,
    gossipClock: 0,
    offers: [],
    job: null,
    clues: [],
    alibis: [],
    tail: {},
    tailed: [],
    tailing: null,
    notice: 0,
    salvage: 0,
    errands: {},
    heard: [],
    willClock: 0,
    papers: [],
    flags: {},
    stats: { jobs: 0, arrests: 0, rumours: 0, knocks: 0, walked: 0, driven: 0 },
    seq: rng.s,
  };
}

/** Two cars, each long and narrow: two rounds apiece, so you can pass a car at the kerb without scraping it. Moves the first one clear. */
function touch(c, o) {
  if (Math.abs(c.x - o.x) > 6 || Math.abs(c.z - o.z) > 6) return null;
  let hit = null;
  const A = rounds(c),
    B = rounds(o);
  for (const [i, ri] of [A[0], A[2]])
    for (const [j, rj] of [B[0], B[2]]) {
      const r = (ri + rj) * .9,
        x = c.x + Math.sin(c.a) * i - o.x - Math.sin(o.a) * j,
        z = c.z + Math.cos(c.a) * i - o.z - Math.cos(o.a) * j,
        d = Math.hypot(x, z);
      if (d < r) {
        const ux = x / (d || 1),
          uz = z / (d || 1),
          dx = ux * (r - d),
          dz = uz * (r - d),
          at = { x: o.x + Math.sin(o.a) * j + ux * rj * .9, z: o.z + Math.cos(o.a) * j + uz * rj * .9 };
        c.x += dx;
        c.z += dz;
        hit = hit ? { x: hit.x + dx, z: hit.z + dz, at: hit.at } : { x: dx, z: dz, at };
      } /* at: where they met, on the other car's side */
    }
  return hit;
}

export class Game {
  constructor(seed = 1, saved = null) {
    this.state = saved ?? newState(seed);
    for (const c of LOT_CARS) if (!this.car(c.id)) this.state.cars.push({ ...c, v: 0, taken: false }); // a game saved before the dealer and the car park
    for (const b of BIKES) if (!this.state.cars.some((q) => q.id === b[0])) this.state.cars.push(bikeAt(b)); // a game saved before the motorcycles and bicycles
    for (const c of this.state.traffic) {
      const n = +c.id.slice(1);
      if (!c.kind && RIDDEN[n]) c.kind = RIDDEN[n];
    }
    this.state.walkers ??= newWalkers();
    if (this.state.walkers.length < WALKERS) this.state.walkers.push(...newWalkers().slice(this.state.walkers.length));
    if (!this.state.walkers.some((w) => w.local)) this.state.walkers.push(...newLocals(WALKERS, LOOKS, WOMEN)); // a game saved before the streets had passers-by
    for (const n of COUNT)
      if (!this.state.traffic.some((c) => c.id === `t${n}`) && !this.state.respawn?.some((r) => r.n === n))
        this.state.traffic.push(newTraffic(n, PAINTS[n % PAINTS.length])); // a game saved before the busier streets
    clearExits(this.state);
    clearBays(this.state);
    garage(this.state);
    busesOut(this.state, true);
    moveIn(this.state);
    this.rng = new Rng(this.state.seq);
    dress(this.state.player); // a game saved before the SHOP sold more than coats
    this.jobs = new Jobs(this);
    this.case = new Case(this);
    this.events = [];
    this.acc = 0;
    this.talkingTo = null;
    this.hold = 0;
    if (!this.state.offers.some((q) => q.kind !== 'motor' && !q.side) && !this.state.job) this.jobs.refresh();
  }
  emit(type, data = {}) {
    this.events.push({ type, t: this.state.t, ...data });
    if (this.events.length > 400) this.events.splice(0, 200);
  }
  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  HOUR = HOUR;
  hour() {
    return (this.state.t / HOUR) % 24;
  }
  day() {
    return Math.floor(this.state.t / HOUR / 24) + 1;
  }
  isNight() {
    const h = this.hour();
    return h >= 20.5 || h < 5.5;
  }
  /** The weather where you are: in fog, how far people see depends on the bank you stand in. */
  weather() {
    const s = this.state,
      w = weather(s.seed, s.t / HOUR);
    if (w.fog > 0) {
      w.bank = bank(s.player.x, s.player.z, s.t);
      w.view *= shroud(w.fog, s.player.x, s.player.z, s.t);
    }
    return w;
  }
  car(id) {
    return this.state.cars.find((c) => c.id === id) ?? this.state.traffic.find((t) => t.bring?.car.id === id)?.bring.car;
  } /* one of yours being driven to you is still yours */
  nameOf(c) {
    return c.id === 'van' ? 'van' : (CAR_NAME[kindOf(c)] ?? 'car');
  }
  /** What a passer-by could say you look like. */
  look() {
    const p = this.state.player;
    return { coat: p.coat, hat: p.hat ?? null, paint: p.car ? this.car(p.car).paint : null };
  }

  /** Advance by real seconds. `input` is { x, z, run, brake }, with x and z from -1 to 1. */
  update(seconds, input = {}) {
    this.acc += Math.min(seconds, 0.25);
    if (input.jump)
      this.leap = true; /* a tap lasts one picture, and a picture can fall between two steps: it waits for the next one */
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.step(STEP, this.leap && !input.jump ? { ...input, jump: true } : input);
      this.leap = false;
    }
  }
  /** Where a car is to be drawn now: between where it began the last step and where it ended, by how far the clock has run into
   *  the next. The rules move in steps of a thirtieth of a second and the picture comes at any rate, so drawing the car where the
   *  rules left it makes it judder. Also its speed, its change of speed and its turning, measured over a whole step. */
  pose(c) {
    const p = this.carFrom?.get(c.id),
      k = this.acc / STEP;
    if (!p || Math.abs(c.x - p.x) + Math.abs(c.z - p.z) > 6)
      return { x: c.x, z: c.z, a: c.a, v: c.v ?? 0, dv: 0, w: 0, roll: c.roll ?? 0, h: c.h ?? 0 }; // just set down somewhere: no sweep
    const da = Math.atan2(Math.sin(c.a - p.a), Math.cos(c.a - p.a)),
      along = (c.x - p.x) * Math.sin(c.a) + (c.z - p.z) * Math.cos(c.a);
    return {
      x: p.x + (c.x - p.x) * k,
      z: p.z + (c.z - p.z) * k,
      a: p.a + da * k,
      v: c.v ?? along / STEP,
      dv: ((c.v ?? 0) - p.v) / STEP,
      w: da / STEP,
      roll: (p.roll ?? 0) + ((c.roll ?? 0) - (p.roll ?? 0)) * k,
      h: (p.h ?? 0) + ((c.h ?? 0) - (p.h ?? 0)) * k,
    };
  }
  step(dt, input) {
    const s = this.state;
    if (s.ended) return;
    const before = Math.floor(s.t / HOUR);
    s.t += dt;
    setFixtures(s);
    this.carFrom = new Map();
    for (const c of s.cars) this.carFrom.set(c.id, { x: c.x, z: c.z, a: c.a, v: c.v ?? 0, roll: c.roll, h: c.h });
    for (const c of s.traffic)
      this.carFrom.set(c.id, {
        x: c.x,
        z: c.z,
        a: c.a,
        v: c.v ?? 0,
        roll: c.roll,
        h: c.h,
      }); /* where each car began this step, for the swept tests */
    parkStep(this, dt);
    keepStep(this, dt);
    {
      const p = s.player;
      if (p.lv && !inPark(p.x, p.z) && !homeAt(p.x, p.z)) p.lv = 0;
      floor.y = p.lv ?? 0;
      if (p.ride) riding(this, p, dt);
      else if (!p.hidden) {
        if (p.car) this.drive(dt, input);
        else this.walk(dt, input);
        if (!p.car) settleOn(p);
      }
      floor.y = 0;
    } /* on which floor of the car park; everyone else is on the street */
    this.rooms();
    indoors(this, dt);
    closing(this);
    homesStep(this, dt);
    shopsStep(this, dt);
    tunesStep(this);
    pianistStep(this, dt);
    poolStep(this, dt, input);
    this.moveTraffic(dt);
    busStep(this, dt);
    this.refill();
    thin(this);
    overnight(this);
    updateMotorists(this, dt);
    letGo(s);
    for (const c of s.cars)
      if (
        c.id !== s.player.car &&
        (c.v ||
          c.u ||
          c.w ||
          rolling(c) ||
          (c.fallen > 0 && c.fallen < 1.35) ||
          (!c.hand && !c.over && Math.abs(c.slope ?? 0) >= .07))
      )
        onFloor(c, () => this.coast(c, dt)); /* left on a steep hill with the brake off, it starts to roll */
    this.wrecks(dt); /* a two-wheeler going over keeps going over */ // nobody at the wheel: it rolls on until something stops it
    updateWill(this, dt);
    updateNight(this);
    updatePeople(this, dt);
    updateWalkers(this, dt);
    atWork(this, dt);
    updateLaw(this, dt);
    this.jobs.update(dt);
    updateOutings(this, dt);
    this.case.update(dt);
    this.checkKnocks();
    soakStep(this, dt);
    seaStep(this, dt);
    doorstepStep(this);
    jostle(this, dt);
    updateLoose(this, dt);
    updateFixtures(this, dt);
    for (const { id, p, c } of keepClear(this, THEM, WALKER))
      if (c.id === s.player.car && Math.abs(c.v) > .8 && !(p.down > 0)) {
        const nx = p.x - c.x,
          nz = p.z - c.z,
          d = Math.hypot(nx, nz) || 1;
        if (id && s.minds[id] && s.t - (p.bumpedAt ?? -99) > 1.2) react(this, id, p, Math.abs(c.v), nx / d, nz / d);
        else if (!id && Math.abs(c.v) >= 2) struck(this, p, c, Math.abs(c.v));
        else if (!id) bumpWalker(this, p, Math.abs(c.v), nx / d, nz / d);
      } /* your car nudged somebody at walking pace: they step aside and tell you so; faster, it knocks them down, and that is a misdeed */
    if ((s.player.hp ?? 100) <= 0) this.blackout();
    const now = Math.floor(s.t / HOUR);
    if (now !== before) {
      fade(s, 1);
      if (now % 5 === 0 && !s.job) this.jobs.refresh();
      if (now % 24 === 8) {
        this.emit('morning', { day: this.day() });
        printPaper(this);
      }
      if (now % 24 === 14) scheme(this);
      if (now % 24 === 17) this.emit('press');
    }
    if (s.flags.fledAt && !chased(s) && s.t - s.flags.fledAt > 12) {
      witness(this, 'fled', s.player);
      s.flags.fledAt = 0;
    }
    if (s.t >= HEARING) this.finish();
    s.seq = this.rng.s;
    floor.y = s.player.lv ?? 0;
  }
  /** Let time pass without the player, as when sleeping or being held. */
  skip(hours) {
    const s = this.state,
      was = s.player.hidden;
    s.player.hidden = true;
    for (let n = (hours * HOUR) / 0.1; n > 0 && !s.ended; n--) this.step(0.1, {});
    s.player.hidden = was;
  }

  /** One step on foot: running, jumping, vaulting, falling and landing are in body.js. */
  walk(dt, input) {
    const p = this.state.player;
    if (p.board) {
      this.boarding(dt);
      return;
    } // stepping out and shutting the door first
    if (p.sitting) {
      if (input.x || input.z || input.jump) {
        p.x = p.sitting.x;
        p.z = p.sitting.z;
        p.sitting = null;
        p.rising = RISE;
      } else {
        p.vx = p.vz = 0;
        p.a = p.sitting.a;
        return;
      }
    } /* a step or a jump gets you up */
    if (p.booth && boothStep(this, dt, input)) return; /* in a changing booth */
    if (inFrame(this.state, 'you')) {
      p.vx = p.vz = 0;
      return;
    } /* at the pool table: pool.js walks you round it */
    if (p.rising > 0) {
      p.rising = Math.max(0, p.rising - dt);
      p.vx = p.vz = 0;
      return;
    } /* on your feet before you walk off (figures.js takes as long to stand you up) */
    if (p.fuel) {
      const go = fuelStep(this, dt, input);
      if (!go) return;
      input = go;
    } /* at the pump: fuel.js walks you between it and the car */
    if (p.approach) {
      input = approach(this, dt, input) ?? { x: 0, z: 0 };
      if (p.car) return;
    } /* on the way round to a car door: doors.js walks you there */
    onFoot(this, dt, input);
  }
  /** The car of yours that Bram would work on: the nearest to you of those standing at the garage, else the van. */
  yours() {
    const d = DOORS.garage,
      p = this.state.player,
      near = this.state.cars
        .filter((c) => (c.id === 'van' || c.bought) && !isTwo(c) && Math.hypot(c.x - d.x, c.z - d.z) < 15)
        .sort((a, b) => dist(a, p) - dist(b, p))[0];
    return near ?? this.car('van');
  }
  bodyOut(p, r, c) {
    return bodyOut(p, r, c);
  }
  /** Thrown about inside a car that rolls or lands hard. A belt does most of the work: it hurts, and on its own it never knocks you out. */
  shaken(n) {
    const p = this.state.player;
    p.hp = Math.max(12, (p.hp ?? 100) - Math.min(9, n));
    p.hurtAt = this.state.t;
  }
  /** x steers, z is the throttle (-1 forward, as on a stick), brake is the handbrake. Each kind of car has its own power,
   *  top speed, brakes, steering and grip (fleet.js). The car keeps some of its sideways speed through a turn and sheds it
   *  as the tyres grip: little on a dry road, more in the rain, and a lot with the handbrake on, which is how it slides. */
  drive(dt, { x = 0, z = 0, brake = false }) {
    const s = this.state,
      p = s.player,
      c = this.car(p.car);
    floor.y = p.lv = c.lv ?? 0;
    const H = handling(c),
      wet = grip(this.weather());
    if (p.board) {
      this.boarding(dt);
      c.v *= 1 - Math.min(1, dt * 4);
      c.u = 0;
      c.w = 0;
      p.x = c.x;
      p.z = c.z;
      p.a = c.a;
      return;
    } // still getting in: no driving yet
    const gas = burn(this, c, H.dead ? 0 : -z, dt),
      off = !isTwo(c) && roll(this, c, dt),
      slid = off
        ? (delete c.slid, { front: 0, rear: 0 })
        : (isTwo(c) ? ride : chassis)(
            c,
            H,
            { gas, steer: -x - H.pull, handbrake: brake },
            dt,
            wet,
          ); /* two wheels lean and balance: ride.js */ /* tyres, weight and grip: chassis.js */
    const slide = Math.max(slid.front, slid.rear) > 1.05 && Math.hypot(c.v, c.u) > 4;
    if (slide !== !!c.skid) {
      c.skid = slide;
      if (slide) this.emit('skid', { v: Math.abs(c.u) + Math.abs(c.w) * 2 });
    }
    this.move(c, dt);
    if (c.throw) {
      c.throw = false;
      c.v = Math.max(c.v, 4.6);
      c.fellLeft = c.w >= 0;
      if (this.leaveCar()) {
        c.v *= .6;
        return;
      }
    } // off over the bars, with the speed it had; the bike slides on and falls
    s.stats.driven += Math.abs(c.v) * dt;
    p.x = c.x;
    p.z = c.z;
    p.a = c.a;
    p.vx = p.vz = 0;
    p.lv = c.lv ?? 0;
    this.lights(c);
  }
  /** Straight over a junction against a red light, at speed: whoever sees it will say so. */
  lights(c) {
    const p = this.state.player,
      i = Math.round((c.x - 6) / PITCH),
      j = Math.round((c.z - 6) / PITCH),
      inside = Math.abs(c.x - 6 - i * PITCH) < 3.6 && Math.abs(c.z - 6 - j * PITCH) < 3.6,
      key = `${i},${j}`;
    if (!inside) {
      p.box = null;
      return;
    }
    if (p.box === key) return;
    p.box = key;
    const vx = Math.sin(c.a) * c.v,
      vz = Math.cos(c.a) * c.v;
    if (Math.hypot(vx, vz) < 3) return;
    const d = Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? 0 : 2) : vz > 0 ? 1 : 3;
    if (rule(i, j, d) !== 'light' || light(i, j, d, this.state.t - .6) !== 'red') return; // a moment's grace for an amber that turned as you crossed
    this.emit('redlight', { x: c.x, z: c.z });
    witness(this, 'redlight', c);
  }
  /** Moves a car by its speed, in short steps so it cannot pass through a post, and settles what it hits: it loses the
   *  speed it had into the wall or the other car, keeps the rest (so it scrapes along), and takes damage where it was struck. */
  move(c, dt) {
    const s = this.state,
      n = Math.max(1, Math.ceil(((Math.abs(c.v) + Math.abs(c.u ?? 0)) * dt) / .35)),
      fx = () => Math.sin(c.a),
      fz = () => Math.cos(c.a);
    let worst = null;
    {
      const L = 1.4;
      c.slope =
        c.z < 2 || inPark(c.x, c.z)
          ? (groundAt(c.x + fx() * L, c.z + fz() * L) - groundAt(c.x - fx() * L, c.z - fz() * L)) / (2 * L)
          : 0;
    } // how steep the road is ahead
    for (let k = 0; k < n; k++) {
      settleOn(c);
      const u = c.u ?? 0;
      c.x += ((fx() * c.v + fz() * u) * dt) / n;
      c.z += ((fz() * c.v - fx() * u) * dt) / n;
      fell(this, c);
      const hits = [];
      const w = collideCar(c);
      if (w) hits.push({ ...w, o: null });
      for (const o of [...s.cars, ...s.traffic]) {
        if (o === c || !together(c, o)) continue;
        const t = touch(c, o);
        if (t) hits.push({ ...t, o });
      }
      for (const h of hits) {
        // a blow at the point they met: speed and spin change by the masses and where it landed (chassis.js)
        const d = Math.hypot(h.x, h.z) || 1,
          nx = h.x / d,
          nz = h.z / d,
          P = h.at ?? { x: c.x - nx, z: c.z - nz };
        let dyn = h.o && (s.cars.includes(h.o) || h.o.wreck);
        const va = pointSpeed(c, P.x, P.z),
          vb = !h.o
            ? { x: 0, z: 0 }
            : dyn
              ? pointSpeed(h.o, P.x, P.z)
              : { x: Math.sin(h.o.a) * h.o.v, z: Math.cos(h.o.a) * h.o.v },
          rx = va.x - vb.x,
          rz = va.z - vb.z;
        const into = -(rx * nx + rz * nz);
        if (into <= .05) continue;
        if (h.o && !dyn && into > 3) {
          Object.assign(h.o, { wreck: true, along: h.o.u, u: 0, w: 0, wreckT: 0 });
          dyn = true;
        } /* from here its u is sideways slide, as for any car */ /* a real knock: the traffic car is no longer driven along its lane but thrown by the blow (it skids, spins and stops) */
        const j = (1.2 * into) / (give(c, nx, nz, P.x, P.z) + (dyn ? give(h.o, nx, nz, P.x, P.z) : 0)),
          tx = -nz,
          tz = nx,
          slip = rx * tx + rz * tz; /* it bounces a little (0.2) */
        const jt =
          -Math.sign(slip) *
          Math.min(
            Math.abs(slip) / (give(c, tx, tz, P.x, P.z) + (dyn ? give(h.o, tx, tz, P.x, P.z) : 0)),
            j * .3,
          ); /* and scraping along it drags at that corner */
        const side = c.u ?? 0,
          his = h.o?.u ?? 0;
        kick(c, j, nx, nz, P.x, P.z);
        kick(c, jt, tx, tz, P.x, P.z);
        if (dyn) {
          kick(h.o, -j, nx, nz, P.x, P.z);
          kick(h.o, -jt, tx, tz, P.x, P.z);
          if (!isTwo(h.o) && !isTwo(c)) trip(h.o, (h.o.u - his) * .5);
        } /* struck in the side: the tyres hold, the body goes on over them */
        if (
          !h.o &&
          !isTwo(c) &&
          !c.roll &&
          Math.abs(side) > 4 &&
          Math.sign(side - c.u) === Math.sign(side) &&
          [...nearby(P.x, P.z, .5)].some((q) => q.top < groundAt(q.x, q.z) + 1.1)
        )
          trip(c, (side - c.u) * .8); /* sideways into something low: over it goes */
        if (!worst || into > worst.into) worst = { into, nx, nz, o: h.o };
      }
    }
    if (!worst) return null;
    const { into, nx, nz, o } = worst,
      had = (q) => (q?.lost ?? []).length,
      before = [had(c), had(o)];
    dent(c, nx, nz, harm(c, into));
    if (o && s.traffic.includes(o)) {
      o.shaken = Math.max(o.shaken ?? 0, 2 + into * .3);
      if (into > 2) this.emit('honk', { id: o.id, x: o.x, z: o.z });
    } // the other driver stops, and lets you know
    if (o) {
      dent(o, -nx, -nz, harm(o, into));
      if (s.cars.includes(o) && o.id !== s.player.car && Math.hypot(o.v, o.u ?? 0) + Math.abs(o.w ?? 0) > .5) o.loose = true;
    } /* knocked rolling by the blow above */
    [c, o].forEach((q, k) => {
      if (!q || had(q) === before[k]) return;
      const end = q.lost.at(-1),
        half = (HANDLING[kindOf(q)] ?? HANDLING.saloon).length / 2 + .4,
        f = end === 'front' ? 1 : -1; // the bumper lies where it came off
      (s.debris ??= []).push({
        kind: 'bumper',
        x: +(q.x + Math.sin(q.a) * half * f).toFixed(2),
        z: +(q.z + Math.cos(q.a) * half * f).toFixed(2),
        a: +(q.a + (k ? .6 : -.4)).toFixed(2),
        paint: q.paint,
      });
      if (s.debris.length > 12) s.debris.shift();
      this.emit('bumper', { id: q.id, end });
    });
    const yours = c.id === s.player.car || (c.loose && c.byYou);
    if (o && yours && into > 6) {
      // you, or a car you jumped from, smashed into somebody's car
      witness(this, 'smash', c, { victim: s.minds[o.owner] ? o.owner : null });
      if (o.owner && s.minds[o.owner]) {
        s.minds[o.owner].favour -= into > 12 ? 8 : 5;
        remember(s, o.owner, 'wreck');
      }
    } else if (!o && yours && into > 9 && s.t - (s.flags.kerbAt ?? -99) > 20) {
      s.flags.kerbAt = s.t;
      witness(this, 'kerb', c);
    } // a lamp post, a bench, a wall at speed: seen, once for one crash
    if (into > 4.5 && isTwo(c) && c.id === s.player.car) c.throw = true; /* two wheels: a real knock throws the rider off */
    if (into > 6 && s.t - (c.startledAt ?? -99) > 4) {
      c.startledAt = s.t;
      startle(this, { x: c.x, z: c.z }, into > 14 ? 3 : 2, null);
    } /* a real crash: whoever saw it turns to look, and a bad one sends them back from it */
    if (into > 4)
      this.emit('crash', {
        v: into,
        x: c.x,
        z: c.z,
        loose: c.id !== s.player.car,
        mine: c.id === s.player.car,
        id: c.id,
        other: o?.id ?? null,
        damage: c.damage,
      });
    else if (into > 1.2) this.emit('scrape', { v: into, mine: c.id === s.player.car });
    if (c.damage >= 100 && !c.wrecked) {
      c.wrecked = true;
      this.emit('wrecked', { id: c.id });
    }
    return worst;
  }
  /** A car moving fast enough knocks a person down; yours, or one you left rolling. */
  checkKnocks() {
    const s = this.state;
    for (const c of s.cars) {
      if (Math.abs(c.v) < 5 || (c.id !== s.player.car && !c.loose) || c.lv > 1.5) continue;
      for (const p of CAST) {
        const n = s.npcs[p.id];
        if (
          n.inside ||
          n.riding ||
          n.down > 0 ||
          Math.abs(n.x - c.x) > 12 ||
          Math.abs(n.z - c.z) > 12 ||
          sweptGap(c, this.carFrom?.get(c.id), n) > .3
        )
          continue; /* anywhere along the body, and along the whole way it came this step */
        n.down = 5;
        n.fell = { x: Math.sin(c.a) * Math.abs(c.v), z: Math.cos(c.a) * Math.abs(c.v), t: s.t, how: 'car' };
        n.x += Math.sin(c.a) * 1.5;
        n.z += Math.cos(c.a) * 1.5;
        this.bump(n);
        c.v *= 0.6;
        s.stats.knocks++;
        s.minds[p.id].favour -= 15;
        remember(s, p.id, 'knock');
        witness(this, 'knock', c, { victim: p.id });
        this.emit('knocked', { id: p.id, v: Math.abs(c.v) });
      }
    }
  }
  bump(n) {
    collide(n, 0.4);
  }

  // Cars with no name: lanes, lights, stop signs, crossings and sirens, in traffic.js.
  moveTraffic(dt) {
    moveTraffic(this, dt);
  }

  /** Everything the player could do right here, best first. */
  actions() {
    const s = this.state,
      p = s.player,
      out = [];
    floor.y = p.lv ?? 0;
    const up = floor.y > 1.5; /* up in the car park: only what is on your floor */
    if (s.ended || p.board || (p.move && /^(tumble|roll|stumble|knees)$/.test(p.move.kind))) return out; // nothing to do while you are on the ground or finding your feet
    if (p.approach) {
      out.push({ id: 'halt', label: 'Never mind' });
      return out;
    }
    if (p.ride) return busActions(this, false);
    if (p.fuel) return fuelActions(this);
    if (inFrame(s, 'you')) return poolActions(this);
    if (p.car) {
      const c = this.car(p.car),
        slow = Math.abs(c.v) < 1.5;
      out.push({ id: 'exit', label: !slow ? 'Jump out' : level(c) < .9 && nearPump(c) ? 'Get out and fill up' : 'Get out' });
      if (dry(c) && slow) out.push({ id: 'fuel:call', label: 'Send for Bram and a can of petrol (10)' });
      out.push(...outingActions(this));
      return out;
    }
    if (p.swim) return raftEdge(p) ? [{ id: 'raft', label: 'Climb onto the raft' }] : out;
    if (p.home) return [...homeActions(this), ...keepActions(this)];
    if (!chased(s)) out.push(...nightActions(this));
    const where = (id) => roomSpot(s, id) ?? s.npcs[id]; // in a room with you, someone the plan has inside is at the counter or a seat
    const someone = CAST.map((c) => c.id)
      .filter(
        (id) =>
          (!s.npcs[id].inside || roomSpot(s, id)) &&
          !s.npcs[id].riding &&
          s.npcs[id].chase <= 0 &&
          s.npcs[id].down <= 0 &&
          !up &&
          dist(where(id), p) < 2.8,
      )
      .sort((a, b) => dist(where(a), p) - dist(where(b), p))[0];
    if (someone && !chased(s)) out.push({ id: `talk:${someone}`, label: `Talk to ${BY_ID[someone].name}` });
    out.push(...this.case.actions());
    const at = (id, r = 3.2) => dist(p, DOORS[id]) < r;
    out.push(...boothActions(this));
    if (p.booth) return out;
    out.push(...this.roomActions());
    if (!chased(s)) out.push(...tuneActions(this), ...pianistActions(this), ...poolActions(this));
    out.push(...homeActions(this));
    out.push(...outingActions(this));
    out.push(...fuelActions(this));
    out.push(...parkActions(this));
    out.push(...fixtureActions(this));
    out.push(...busActions(this, chased(s)));
    if (!p.car && !p.sitting && !p.room && !up) {
      const b = SEATS.filter(
        (q) =>
          dist(q, p) < 3.2 &&
          dist(yourSeat(q), p) < (q.side ? 1.2 : 1.5) &&
          !s.walkers.some((w) => w.sit && !w.inside && dist(w.sit, seatOf(q)) < .1),
      ).sort((m, n) => dist(yourSeat(m), p) - dist(yourSeat(n), p))[0];
      if (b) out.push({ id: `sit:${SOLIDS.indexOf(b)}`, label: b.side ? 'Lie back on the lounger' : 'Sit on the bench' });
    }
    if (p.sitting) out.push({ id: 'stand', label: 'Get up' });
    if (!p.car && !p.room) {
      const b = s.traffic.find((c) => c.broke && c.park?.left > 0 && dist(c, p) < 3.8);
      if (b && !chased(s)) out.push({ id: `help:${b.id}`, label: 'Help the driver get it going' });
    } // a breakdown at the kerb
    if (at('home') && !chased(s)) {
      out.push({ id: 'sleep:4', label: 'Rest 4 hours' });
      out.push({ id: 'sleep:8', label: 'Sleep 8 hours' });
    }
    if (!chased(s) && !up) out.push(...doorstepActions(this));
    {
      const c = this.yours(),
        cost = c && Math.ceil(c.damage * .6 + 5); // Bram mends dents, lamps and engines
      if (c && c.damage >= 2 && at('garage', 11) && Math.hypot(c.x - p.x, c.z - p.z) < 12)
        out.push({
          id: `mend:${c.id}`,
          label: `Have Bram mend ${c.id === 'van' ? 'your van' : 'this car'} (${cost})`,
          off: s.money < cost,
        });
    }
    if (at('garage', 5)) {
      const c = this.yours(),
        what = c?.id === 'van' ? 'van' : 'car';
      if (c && Math.abs(c.v) < 1) {
        // and paints and tunes what is yours
        for (const [id, name, cost] of TUNES)
          if (!c.tune?.[id]) out.push({ id: `tune:${id}`, label: `${name} for your ${what} (${cost})`, off: s.money < cost });
        for (const paint of PAINTS)
          if (paint !== c.paint) out.push({ id: `paint:${paint}`, label: `Paint your ${what} ${paint} (30)`, off: s.money < 30 });
      }
    }
    if (at('ferry', 6))
      out.push({ id: 'leave', label: `Buy passage and leave for good (${FERRY_PRICE})`, off: s.money < FERRY_PRICE });
    {
      const c = !p.car && !p.room && s.cars.find((q) => q.over && same(q) && dist(q, p) < 3.6);
      if (c) out.push({ id: `right:${c.id}`, label: 'Heave it back onto its wheels', hold: 2.5 });
    }
    const car = s.cars.filter((c) => !tipped(c) && same(c) && dist(c, p) < 3.4).sort((a, b) => dist(a, p) - dist(b, p))[0];
    const busy =
      !car &&
      s.traffic
        .filter(
          (c) =>
            !c.bring &&
            !c.bus &&
            !tipped(c) &&
            same(c) &&
            dist(c, p) < 3.6 &&
            Math.abs(c.v) < 2.5 &&
            driverOut(this, c) !== 'door',
        )
        .sort((a, b) => dist(a, p) - dist(b, p))[0]; // somebody at the wheel, stopped or crawling: you can haul them out (not while they are in the doorway)
    if (busy)
      out.push({
        id: `jack:${busy.id}`,
        label: driverOut(this, busy)
          ? 'Take this car while the driver is away'
          : kindOf(busy) === 'cruiser'
            ? 'Pull the warden out of the patrol car'
            : 'Pull the driver out',
        crime: true,
      });
    if (car?.price && car.owner === 'dealer' && !car.taken)
      out.push({
        id: `buy:${car.id}`,
        label: `Buy this ${CAR_NAME[kindOf(car)] ?? 'car'} (${car.price})`,
        off: s.money < car.price,
      });
    if (car)
      out.push({
        id: `car:${car.id}`,
        label:
          car.id === 'van'
            ? 'Drive your van'
            : isTwo(car)
              ? car.owner && !car.taken
                ? `Take this ${CAR_NAME[kindOf(car)]}`
                : `Ride the ${CAR_NAME[kindOf(car)]}`
              : car.owner && !car.taken
                ? BY_ID[car.owner]
                  ? `Take ${BY_ID[car.owner].name}'s car`
                  : 'Take this car'
                : 'Drive',
        crime: !!car.owner && !car.taken,
      });
    out.push(...keepActions(this));
    return out;
  }
  /** Keeps the doors and the rooms in step: shops shut outside their hours, and you are in a room only by its door (a hard
   *  tumble against a shop window must not land you inside). Counts your visits, which the people behind the counter remember. */
  rooms() {
    const s = this.state,
      p = s.player,
      h = this.hour();
    for (const id of ROOM_IDS) {
      if (isOpen(id, h)) SHUT.delete(id);
      else SHUT.add(id);
    }
    if (p.hidden && p.room && roomAt(p.x, p.z) === p.room)
      return; /* asleep, or at the stove, while time runs on: still in here. Forgetting that left you unable to move, since the only way back in is the door */
    let room = p.car || p.hidden ? null : roomAt(p.x, p.z);
    if (room && room !== p.room && !p.room) {
      const d = ROOMS[room].door;
      if (Math.abs(p.x - d.x) > 1.6 && this.was) {
        p.x = this.was.x;
        p.z = this.was.z;
        room = null;
      }
    } // not through the door: back where you were
    this.was = { x: p.x, z: p.z };
    if (room)
      for (const c of CAST) {
        // whoever was meant to be here comes in out of the street: the one who works here, and the customers
        const n = s.npcs[c.id],
          d = ROOMS[room].door;
        if (
          c.warden ||
          n.inside ||
          n.goal !== room ||
          n.moving ||
          n.riding ||
          n.chase > 0 ||
          n.down > 0 ||
          Math.hypot(n.x - d.x, n.z - d.z) > 10
        )
          continue;
        n.inside = true;
        n.came = room;
        comeIn(n, room);
        this.emit('came', { id: c.id, room });
      }
    if (room === (p.room ?? null)) return;
    const from = p.room;
    p.room = room;
    if (from === 'flat') p.watching = null;
    if (!room) return this.emit('outroom', { id: from });
    const v = (s.visits ??= {}),
      n = (v[room] = (v[room] ?? 0) + 1),
      staff = this.server(room);
    const boss = staff ? null : staffOf(room, s),
      coming = boss && s.npcs[boss].indoor?.room === room && s.npcs[boss].inside ? boss : null;
    p.await = coming;
    this.emit('inroom', {
      id: room,
      staff,
      visits: n,
      coming,
    }); /* whoever follows you in greets you from behind the counter, once there */
  }
  /** How sure the town is, on the whole, that it was you (0 to 1): what those who hear everything across a counter go by. */
  talk() {
    const all = CAST.filter((c) => !c.warden).map((c) => this.state.minds[c.id].guilt.player ?? 0);
    return all.reduce((a, b) => a + b, 0) / all.length;
  }
  /** Who serves you in this room just now: whoever works there, if the day has them in; at the Drowned Bell, the landlord. */
  server(room) {
    const s = this.state;
    if (SHUT.has(room) && room !== s.player.room) return null;
    const hand = handIn(room),
      open = onDuty(s, room, this.hour());
    if (hand && !HANDS[hand].aide) return open;
    const id = staffOf(room, s);
    return id && roomSpot({ ...s, player: { ...s.player, room } }, id) && (room !== s.player.room || serving(s.npcs[id]))
      ? id
      : open; /* Marlo or the doctor while they are in; otherwise the apprentice, or the nurse */
  }
  /** A purchase is remembered, kindly, by whoever made it (once: a regular, not a flood of small memories). */
  served(id) {
    if (!id) return;
    if (HANDS[id]) {
      const c = (this.state.custom ??= {});
      c[id] = (c[id] ?? 0) + 1;
      return;
    }
    /* the ones outside the story count what you bought, and greet a regular as one */ const past =
      this.state.minds[id]?.past ?? [];
    if (!past.some((e) => e.what === 'custom')) remember(this.state, id, 'custom');
    this.emit('served', { id });
  }
  /** What can be done in the room you are in: at the counter, and in the SHOP the barber's chair. Buying clothes or a cut
   *  opens the SHOP's own screen (see wear() and haircut()), as long as somebody is there to serve you. */
  roomActions() {
    const s = this.state,
      p = s.player,
      r = p.room && ROOMS[p.room],
      out = [];
    if (!r || chased(s)) return out;
    out.push(...shopActions(this));
    if (p.sitting?.flat && s.flat)
      out.push({ id: 'flat:tv', label: p.watching ? 'Switch the television off' : 'Switch the television on' });
    if (p.sitting || p.tray || s.shops?.owe?.[r.id]) return out;
    const staff = this.server(r.id),
      there = !!staff,
      name = staff && (HANDS[staff]?.name ?? called(BY_ID[staff].name)),
      atCounter = !!r.serve && dist(p, r.serve) < 1.8;
    if (r.clothes) {
      if (atCounter)
        out.push({ id: 'shop:clothes', label: there ? `Look at the clothes with ${name}` : 'Nobody is serving', off: !there });
      if (dist(p, r.chair) < 1.7)
        out.push({
          id: 'shop:hair',
          label: there ? `Sit in the barber's chair (${name} cuts hair)` : 'The barber is out',
          off: !there,
        });
    } else if (atCounter && (r.id === 'cafe' || r.id === 'bar' || r.food)) {
      for (const k of r.food ?? (r.id === 'cafe' ? ['coffee', 'meal'] : ['drink', 'stew'])) {
        const [cost, , , what] = FOOD[k];
        out.push({
          id: `eat:${k}`,
          label: there ? `${what[0].toUpperCase()}${what.slice(1)} (${cost})` : `Nobody is serving`,
          off: !there || s.money < cost,
        });
      }
    } else if (atCounter && r.id === 'clinic' && (p.hp ?? 100) < 100)
      out.push({ id: 'heal', label: there ? `Have ${name} see to you (8)` : 'The doctor is out', off: !there || s.money < 8 });
    if (HANDS[staff] && atCounter && !s.job) {
      const o = s.offers.find((q) => q.hand === staff);
      if (o) out.push({ id: `job:${o.id}`, label: `Work: ${o.title.toLowerCase()} (${o.pay})` });
    } // asked over the counter, as well as on the notebook's list
    if (r.hotel) {
      if (atCounter)
        out.push({
          id: 'stay:8',
          label: there ? `Take a room and sleep 8 hours (${r.hotel})` : 'Nobody at the desk',
          off: !there || s.money < r.hotel,
        });
    } else if (r.lease && !s.flat) {
      if (!s.job) out.push({ id: 'lease:flat', label: `Rent this flat for good (${r.lease})`, off: s.money < r.lease });
    } else if (r.id === 'home' || r.lease) {
      if (dist(p, r.wardrobe) < 1.8) out.push({ id: 'home:wardrobe', label: 'Open your wardrobe' });
      if (r.cook && dist(p, r.cook) < 1.3) out.push({ id: 'flat:cook', label: `Cook a meal (${MEAL})`, off: s.money < MEAL });
      if (r.safe && dist(p, r.safe) < 1.3) out.push(...strongbox(s, 'flat'));
      if (r.sofa && dist(p, r.sofa) < 1.7) out.push({ id: 'flat:sit', label: 'Sit down' });
      if (dist(p, r.bed) < 2.2) {
        out.push({ id: 'sleep:4', label: 'Rest 4 hours' });
        out.push({ id: 'sleep:8', label: 'Sleep 8 hours' });
      }
    } else if (atCounter && r.id === 'warden') {
      const owed = this.fines();
      out.push({ id: 'desk:ask', label: there ? `Ask ${name} what the wardens have on you` : 'Nobody at the desk', off: !there });
      if (owed.causes.length)
        out.push({
          id: 'desk:settle',
          label: there ? `Own up and pay your fines (${owed.fine})` : 'Nobody at the desk',
          off: !there || s.money < owed.fine,
        });
    }
    if (!out.some((o) => o.id === 'flat:sit')) {
      const k = r.easy
        .map((q, i) => [dist(p, q.out), i])
        .filter(([d, i]) => d < 1.1 && !sittersIn(s, r).some((o) => dist(o, r.easy[i]) < .6))
        .sort((a, b) => a[0] - b[0])[0];
      if (k) out.push({ id: `lounge:${k[1]}`, label: 'Sit down' });
    } /* a sofa or an armchair */
    return out;
  }
  /** Something out of your pockets: the best of what you carry, or the one named. */
  use(k) {
    return use(this, k);
  }
  /** What the wardens hold against you as you look now, and what owning up to it at the desk would cost: less than being
   *  caught (law.js). The neighbours' stories are not the wardens' to settle, so they go on. */
  fines() {
    const s = this.state,
      look = this.look(),
      seen = new Set(),
      causes = [];
    for (const id of WARDENS)
      for (const [fid, b] of Object.entries(s.minds[id].beliefs))
        if (!b.good && !b.settled && !seen.has(fid) && pointsAtPlayer(b, look) > 0) {
          seen.add(fid);
          causes.push({ fid, sev: b.sev, kind: s.facts[fid]?.kind, coat: b.coat, hat: b.hat, who: b.who });
        }
    return { causes, fine: Math.round(causes.reduce((n, c) => n + 10 + 15 * c.sev, 0)) };
  }
  /** Buying or putting on clothes, from the SHOP's screen: only at the counter with the tailor in. */
  wear(key) {
    const s = this.state,
      p = s.player,
      home = [...this.roomActions(), ...(p.home ? homeActions(this) : [])].some((a) => a.id === 'home:wardrobe');
    const booth = p.booth?.phase === 'in' && !p.booth.hide && !!this.server(p.room);
    if (!home && !booth && !this.roomActions().some((a) => a.id === 'shop:clothes' && !a.off)) return false;
    if (home) {
      const it = ITEM[key],
        pieces = it?.set ? Object.entries(it.set).map(([k, v]) => `${k}:${v}`) : [key];
      if (!it || !pieces.every((q) => p.owned.includes(q))) return false;
    } /* at home, only what you own */
    const was = p.coat,
      cost = buy(p, s.money, key);
    if (cost < 0) {
      this.emit('short', { id: this.server(p.room) });
      return false;
    }
    s.money -= cost;
    if (cost > 0) this.served(this.server(p.room));
    this.emit('look', {
      what: ITEM[key].kind === 'outfit' && p.coat !== was ? 'coat' : ITEM[key].kind,
      to: ITEM[key].kind === 'outfit' && p.coat !== was ? p.coat : ITEM[key].id,
      cost,
    });
    return true;
  }
  /** A haircut from the barber's chair. */
  haircut(style, tint) {
    const s = this.state,
      p = s.player;
    if (!this.roomActions().some((a) => a.id === 'shop:hair' && !a.off)) return false;
    const cost = cut(p, s.money, style, tint);
    if (cost < 0) {
      this.emit('short', { id: this.server(p.room) });
      return false;
    }
    s.money -= cost;
    if (cost > 0) this.served(this.server(p.room));
    this.emit('look', { what: 'hair', to: style, tint, cost });
    return true;
  }
  /** Do one of actions(). Ignores anything not on offer, so the screen cannot cheat. */
  act(id) {
    floor.y = this.state.player.lv ?? 0;
    const s = this.state,
      p = s.player,
      a = this.actions().find((q) => q.id === id);
    if (!a || a.off || !a.id) return false;
    const [verb, arg] = id.split(':');
    if (verb === 'raft') {
      upRaft(this, this.state.player);
      return;
    }
    if (verb === 'exit') this.leaveCar();
    else if (verb === 'car' || verb === 'jack') return this.enter(verb, arg);
    else if (verb === 'halt') {
      p.approach = null;
      this.emit('halted', { why: 'you' });
    } else if (verb === 'fuel') fuelAct(this, arg, id.split(':')[2]);
    else if (verb === 'park') parkAct(this, arg);
    else if (verb === 'vend' || verb === 'bell') fixtureAct(this, verb, arg);
    else if (verb === 'bus') return busAct(this, arg);
    else if (verb === 'tune' && !TUNES.some((q) => q[0] === arg)) tuneAct(this, arg);
    else if (verb === 'leo') pianistAct(this, arg);
    else if (verb === 'cue') poolAct(this, arg, id.split(':')[2]);
    else if (verb === 'bring') bring(this, arg);
    else if (verb === 'sell') sell(this, this.car(arg));
    else if (verb === 'sit') {
      const q = yourSeat(SOLIDS[+arg]);
      Object.assign(p, { sitting: q, x: q.x, z: q.z, a: q.a, vx: 0, vz: 0 });
      this.emit('sat', {});
    } else if (verb === 'lounge') {
      const q = ROOMS[p.room].easy[+arg];
      Object.assign(p, {
        sitting: { x: q.out.x, z: q.out.z, a: q.a, bench: { x: q.x, z: q.z, a: q.a, top: q.top } },
        x: q.out.x,
        z: q.out.z,
        a: q.a,
        vx: 0,
        vz: 0,
      });
      this.emit('sat', {});
    } else if (verb === 'stand') {
      if (p.sitting.dine !== undefined) {
        p.x = p.sitting.x;
        p.z = p.sitting.z;
      }
      p.sitting = null;
      p.rising = RISE;
    } else if (verb === 'help') {
      const c = s.traffic.find((q) => q.id === arg);
      if (c?.broke) {
        c.broke = false;
        c.park.left = Math.min(c.park.left, 2.5);
        witness(this, 'kindness', p);
        this.emit('helped', { id: c.id, voice: ['s1', 's2', 's3', 's4'][+c.id.slice(1) % 4], x: c.x, z: c.z });
      }
    } else if (verb === 'home') {
      if (arg === 'wardrobe') this.emit('shop', { kind: 'wardrobe', room: p.room });
      else homeDo(this, arg, id.split(':')[2]);
    } else if (verb === 'desk') {
      const id = this.server('warden'),
        owed = this.fines();
      if (arg === 'ask') this.emit('desk', { id, what: 'ask', causes: owed.causes, fine: owed.fine });
      else if (arg === 'settle' && owed.causes.length && s.money >= owed.fine) {
        s.money -= owed.fine;
        for (const c of owed.causes)
          for (const w of WARDENS) if (s.minds[w].beliefs[c.fid]) s.minds[w].beliefs[c.fid].settled = true;
        if (id) remember(s, id, 'owned');
        this.emit('desk', { id, what: 'settled', causes: owed.causes, fine: owed.fine });
      }
    } else if (verb === 'buy') {
      const c = this.car(arg);
      s.money -= c.price;
      Object.assign(c, { owner: null, price: 0, bought: s.t });
      this.emit('bought', { id: c.id, kind: kindOf(c) });
    } else if (verb === 'coat') {
      s.money -= 15;
      buy(p, 1e9, `coat:${arg}`);
      this.emit('look', { what: 'coat', to: arg });
    } else if (verb === 'booth') boothDo(this, arg, id.split(':')[2]);
    else if (verb === 'shop')
      this.emit('shop', {
        kind: arg,
        room: p.room,
        visits: ((s.visits ??= {})[`shop:${arg}`] = (s.visits[`shop:${arg}`] ?? 0) + 1),
      });
    else if (verb === 'pick' || verb === 'dine' || verb === 'till') shopDo(this, verb, arg);
    else if (verb === 'eat') {
      const [cost, hp, wind, what] = FOOD[arg];
      s.money -= cost;
      this.served(this.server(p.room));
      if (PLATED.has(arg)) {
        p.empty = null;
        serve(this, arg, FOOD[arg]);
        return true;
      }
      p.hp = Math.min(100, (p.hp ?? 100) + hp);
      p.wind = Math.min(1, (p.wind ?? 1) + wind);
      this.emit('ate', { what, room: p.room, id: this.server(p.room) });
    } else if (verb === 'heal') {
      s.money -= 8;
      p.hp = 100;
      this.served(this.server(p.room));
      this.emit('healed', { id: this.server(p.room) });
    } else if (verb === 'mend') {
      const c = this.car(arg);
      s.money -= Math.ceil(c.damage * .6 + 5);
      Object.assign(c, { damage: 0, dents: [0, 0, 0, 0], wrecked: false, bent: null, flat: null, lost: [], doors: null });
      this.emit('mended', { id: arg });
    } else if (verb === 'right') {
      righted(this.car(arg));
      this.emit('righted', { id: arg });
    } else if (verb === 'paint') {
      s.money -= 30;
      {
        const c = this.yours();
        c.paint = arg;
        this.emit('look', { what: c.id === 'van' ? 'van' : 'car', to: arg });
      }
    } else if (verb === 'tune') {
      const c = this.yours();
      s.money -= TUNES.find((q) => q[0] === arg)[2];
      (c.tune ??= {})[arg] = true;
      this.emit('tuned', { id: c.id, what: arg });
    } else if (verb === 'knock') knockFor(this, arg);
    else if (verb === 'card' || verb === 'trial') outingAct(this, verb, arg);
    else if (verb === 'job') this.jobs.accept(arg);
    else if (verb === 'stay') {
      const r = ROOMS[p.room],
        by = this.server(p.room);
      s.money -= r.hotel;
      this.served(by);
      if (s.job) this.jobs.fail('You slept through it.');
      this.skip(+arg);
      p.wind = 1;
      p.hp = Math.min(100, (p.hp ?? 100) + 30);
      this.emit('slept', { hours: +arg, by });
    } else if (verb === 'flat') flatDo(this, arg, ROOMS[p.room]?.sofa);
    else if (verb === 'lease') {
      s.money -= ROOMS.flat.lease;
      s.flat = true;
      this.emit('leased', { id: 'flat' });
    } else if (verb === 'sleep') {
      if (s.job) this.jobs.fail('You slept through it.');
      this.skip(+arg);
      p.wind = 1;
      if (p.home) p.hp = Math.min(100, (p.hp ?? 100) + 6 * +arg);
      this.emit('slept', { hours: +arg });
    } else if (verb === 'leave') {
      s.money -= FERRY_PRICE;
      s.ended = { how: 'left' };
      this.emit('end', s.ended);
    } else if (verb === 'speak') speakUp(this, arg);
    else if (verb === 'talk') {
      this.talkingTo = arg;
      if (s.npcs[arg]?.up) s.npcs[arg].up.talked = true;
      /* here, for the town stands still while you talk */ (s.visits ??= {})[arg] = (s.visits[arg] ?? 0) + 1;
      if (!s.met.includes(arg)) s.met.push(arg);
      this.emit('talk', { id: arg });
    } else this.case.act(id);
    return true;
  }
  /** Getting into a vehicle, your own or one with somebody at the wheel. If the door is not right in front of you, you walk
   *  round to it first (doors.js), and everything else, the theft included, waits till you are there. */
  enter(verb, id, there = false) {
    const s = this.state,
      p = s.player,
      t = verb === 'jack' ? s.traffic.find((c) => c.id === id) : this.car(id);
    if (!t || p.car) return false;
    const empty = verb === 'jack' && driverOut(this, t) === 'away'; /* the driver is off on an errand: nobody to haul out */
    if (verb === 'jack' && !empty && driverOut(this, t)) return false;
    const plan = planEntry(this, t, verb === 'jack' && !empty ? 1 : 0);
    if (!plan) {
      this.emit('blocked', {});
      return false;
    }
    const far = plan.way.length > 1 || Math.hypot(plan.spot.x - p.x, plan.spot.z - p.z) > 2;
    if (far) {
      if (there && p.tried > 2) {
        p.tried = 0;
        this.emit('blocked', {});
        return false;
      }
      p.tried = there ? (p.tried ?? 0) + 1 : 0;
      p.approach = { verb, id, side: plan.side, way: plan.way, at: { x: t.x, z: t.z }, held: true, t: 0, slow: 0, tries: 0 };
      this.emit('roundto', { id, side: plan.side });
      return true;
    }
    if (verb === 'car') {
      if (t.owner && !t.taken) {
        t.taken = true;
        if (s.minds[t.owner]) {
          s.minds[t.owner].favour -= 8;
          remember(s, t.owner, 'car');
        }
        witness(this, 'theft', p);
      }
      this.board(t, plan);
      return true;
    }
    const c = {
      id: `j${(s.nextJack = (s.nextJack ?? 0) + 1)}`,
      kind: kindOf(t),
      x: t.x,
      z: t.z,
      a: t.a,
      v: 0,
      u: 0,
      paint: t.paint,
      owner: null,
      taken: true,
      jacked: s.t,
      damage: t.damage ?? 0,
      dents: t.dents,
      doors: t.doors,
      ...(burns(t) ? { fuel: fuelOf(t) } : {}),
    };
    s.traffic.splice(s.traffic.indexOf(t), 1);
    s.cars.push(c);
    this.board(c, plan, empty ? 0 : PULL_TIME);
    const { fact } = witness(this, 'theft', p);
    if (empty) {
      const m = s.motorists?.find((q) => q.id === t.park?.out);
      robbed(this, t, c, fact.id);
      if (t.commute && m) hauledOut(this, t, m);
    } else {
      const m = pullOut(this, t, p.board.side, fact.id);
      m.car = c.id;
      if (t.commute) hauledOut(this, t, m);
    }
    if (!t.commute) (s.respawn ??= []).push({ n: +t.id.slice(1), at: s.t + 40 });
    this.emit('jack', { id: c.id, from: t.id, fact: fact.id });
    this.tidy();
    return true;
  }
  /** At the door: the last step to the handle, open it, get in, shut it. The car is yours from here, but it does not move till you
   *  are sat. By the passenger's door you slide across to the wheel, which takes longer. */
  board(c, { side, spot }, pull = 0) {
    const p = this.state.player,
      two = isTwo(c),
      from = { x: p.x, z: p.z, a: p.a },
      walk = clamp(Math.hypot(spot.x - p.x, spot.z - p.z) / WALK, .12, 1.6);
    p.board = {
      t: 0,
      walk,
      len: walk + (two ? TIME.mount : TIME.in + (side > 0 ? 0 : TIME.across)) + pull,
      side,
      car: c.id,
      door: spot,
      from,
      pull,
    };
    p.car = c.id;
    c.v = 0;
    c.u = 0;
    c.fallen = 0;
    c.lean = 0; /* a two-wheeler: a leg over, no door (a fallen one is picked up first) */
    p.move = null;
    p.vx = p.vz = 0;
    this.emit('entercar', { id: c.id, side });
  }
  /** Cars of traffic taken from their drivers come back, after a while and well out of sight, as new traffic. */
  refill() {
    const s = this.state,
      due = s.respawn;
    if (!due?.length) return;
    for (const r of [...due]) {
      if (s.t < r.at) continue;
      if (s.traffic.some((c) => c.id === `t${r.n}`)) {
        due.splice(due.indexOf(r), 1);
        continue;
      }
      const c = newTraffic(r.n, PAINTS[r.n % PAINTS.length]),
        o = centre(c.i, c.j);
      if (Math.hypot(o.x - s.player.x, o.z - s.player.z) < 70 || s.traffic.some((q) => Math.hypot(o.x - q.x, o.z - q.z) < 22)) {
        r.at = s.t + 5;
        continue;
      } /* not on top of somebody driving by */
      s.traffic.push(c);
      due.splice(due.indexOf(r), 1);
    }
  }
  /** At most four taken cars left about the town: the oldest one well away from you is towed. */
  tidy() {
    const s = this.state,
      p = s.player,
      left = s.cars.filter((c) => c.jacked != null && c.id !== p.car);
    while (left.length > 4) {
      const c = left.sort((a, b) => a.jacked - b.jacked).find((q) => dist(q, p) > 60);
      if (!c) break;
      s.cars.splice(s.cars.indexOf(c), 1);
      left.splice(left.indexOf(c), 1);
    }
  }
  /** Time passing on the way in or out: the door opens and shuts on cue, and when it is over you can drive, or walk. */
  boarding(dt) {
    const p = this.state.player,
      b = p.board;
    if (!b) return false;
    const was = b.t;
    b.t += dt;
    const cue = (at) => was < at && b.t >= at;
    if (b.crawl) {
      if (cue(.15) || cue(.8)) this.emit('scuff', { id: b.car });
    } else if (b.out ? cue(.2) : cue(b.walk + .4)) this.emit('door', { open: true, id: b.car });
    if (!b.crawl && cue(b.out ? b.len - .25 : b.walk + b.pull + TIME.in - .2)) this.emit('door', { open: false, id: b.car });
    if (b.t >= b.len) {
      p.board = null;
      this.emit(b.out ? 'stepped' : 'seated', { id: b.car });
    }
    return true;
  }
  /** Out of the car: by the driver's door, or the far one if something is against it. Still moving? You jump, and take the
   *  car's speed with you; it rolls on without you. Returns false when neither door has room. */
  leaveCar() {
    const s = this.state,
      p = s.player;
    if (!p.car) return false;
    const c = this.car(p.car),
      v = c.v,
      fast = Math.abs(v) >= 1.5,
      fx = Math.sin(c.a),
      fz = Math.cos(c.a);
    c.hand = !fast; // stopped, you pull the handbrake on; jumping out, you do not
    if (!fast) {
      const plan = planExit(this, c);
      if (!plan) {
        this.emit('blocked', {});
        return false;
      }
      const { side, spot, climb, crawl } = plan;
      p.car = null;
      p.x = spot.x;
      p.z = spot.z;
      p.h = 0;
      p.vy = 0;
      p.vx = p.vz = 0;
      p.move = null;
      p.a = c.a - ((side * Math.PI) / 2) * (crawl ? -1 : 1);
      c.loose = c.byYou = false;
      c.v = 0;
      c.u = 0;
      this.emit('leftcar', { id: c.id, v: Math.abs(v), side });
      p.board = {
        t: 0,
        crawl,
        len: crawl ? TIME.crawl : isTwo(c) ? TIME.dismount : TIME.out + (side > 0 ? 0 : TIME.across - .2 + (climb ? .5 : 0)),
        out: true,
        side,
        car: c.id,
      };
      return true;
    }
    for (const side of [1, -1]) {
      const sx = Math.cos(c.a) * side,
        sz = -Math.sin(c.a) * side,
        q = { x: c.x + sx * 1.5, z: c.z + sz * 1.5 },
        want = { ...q };
      collide(q, 0.45, groundAt(q.x, q.z) + .25);
      for (const o of [...s.cars, ...s.traffic]) if (o !== c) bodyOut(q, .45, o);
      if (Math.hypot(q.x - want.x, q.z - want.z) > .5) continue; // a wall or a car right at that door
      p.car = null;
      p.x = q.x;
      p.z = q.z;
      p.h = 0;
      p.vy = 0;
      p.move = null;
      c.loose = true;
      c.byYou = true;
      this.emit('leftcar', { id: c.id, v: Math.abs(v), side });
      const sp = Math.abs(v);
      p.vx = fx * v * .9 + sx * 1.6;
      p.vz = fz * v * .9 + sz * 1.6;
      p.h = .5;
      p.vy = 1.3;
      p.a = Math.atan2(p.vx, p.vz);
      if (sp < 4.5) p.move = { kind: 'stumble', t: 0, len: .5 + sp * .12 };
      else if (sp < 8) {
        p.move = { kind: 'roll', t: 0, len: 1.1 };
        hurt(this, p, (sp - 5) * 2);
      } else tumble(this, p, (sp - 6) * 3.2);
      this.emit('bail', { v: sp });
      return true;
    }
    this.emit('blocked', {});
    return false;
  }
  /** A car with nobody driving: it keeps its speed and slows as a car in gear does, and hits what is in its way. */
  /** Traffic cars thrown by a crash slide, spin and stop as their tyres let them, and some time
   *  later, once nobody is watching, the car is gone (towed) and a new one joins the traffic elsewhere. */
  wrecks(dt) {
    const s = this.state;
    for (const c of [...s.traffic]) {
      if (!c.wreck) continue;
      if (c.v || c.u || c.w || rolling(c)) {
        if (roll(this, c, dt)) delete c.slid;
        else chassis(c, handling(c), { gas: 0, steer: 0 }, dt, grip(this.weather()));
        this.move(c, dt);
        if (Math.abs(c.v) < .05 && Math.abs(c.u) < .05 && Math.abs(c.w) < .02) {
          c.v = 0;
          c.u = 0;
          c.w = 0;
        }
        continue;
      }
      c.wreckT = (c.wreckT ?? 0) + dt;
      c.shaken = 3;
      if (c.wreckT > 30 && !c.commute && Math.hypot(c.x - s.player.x, c.z - s.player.z) > 60) {
        s.traffic.splice(s.traffic.indexOf(c), 1);
        if (!c.bus) (s.respawn ??= []).push({ n: +c.id.slice(1), at: s.t + 20 }); /* a wrecked bus: another comes out (bus.js) */
      }
    }
  }
  coast(c, dt) {
    if (isTwo(c)) topple(c, dt);
    else if (roll(this, c, dt)) delete c.slid;
    else
      chassis(
        c,
        handling(c),
        { gas: 0, steer: 0, handbrake: !!c.hand },
        dt,
        grip(this.weather()),
      ); /* nobody at the wheel: it rolls, slides and turns as its tyres let it; a two-wheeler falls over */
    this.move(c, dt);
    if (c.v === 0 && !c.u && !c.w && !rolling(c)) {
      c.loose = false;
      c.byYou = false;
    }
  }
  /** Knocked out: you wake in Dr. Osei's clinic two hours later, poorer for the care. */
  blackout() {
    const s = this.state,
      p = s.player;
    if (p.car) {
      this.car(p.car).v = 0;
      p.car = null;
    }
    p.approach = null;
    p.board = null;
    p.fuel = null;
    p.booth = null;
    const fee = Math.min(s.money, 20);
    this.emit('blackout', { fee });
    Object.assign(p, { hp: 45, move: null, h: 0, vy: 0, vx: 0, vz: 0 });
    this.skip(2);
    Object.assign(p, { x: DOORS.clinic.x, z: DOORS.clinic.z + 1.2, h: 0, vy: 0, vx: 0, vz: 0, move: null, hp: 45, hurtAt: s.t });
    s.money -= fee;
  }

  /** How exposed you are right now: 0 unknown, 1 somebody near is sure. */
  exposure() {
    const s = this.state,
      look = this.look();
    let worst = 0,
      people = 0;
    for (const p of CAST) {
      const { heat } = heatOf(s, p.id, look);
      if (heat > 0.35) people++;
      if (WARDENS.includes(p.id)) worst = Math.max(worst, heat / 0.95);
    }
    return { people, warden: clamp(worst, 0, 1), chased: chased(s) };
  }
  finish() {
    const s = this.state,
      v = verdict(s);
    const how = !v.cleared ? 'exiled' : v.named === s.culprit ? 'justice' : v.named ? 'scapegoat' : 'cleared';
    s.ended = { how, ...v };
    this.emit('end', s.ended);
  }
  save() {
    this.state.seq = this.rng.s;
    return JSON.stringify(this.state);
  }
  static load(text) {
    const s = JSON.parse(text);
    if (s?.version === 1 && s.minds) {
      s.version = 2;
      s.errands = {};
      s.heard = [];
      s.willClock = 0;
      for (const m of Object.values(s.minds)) m.past = [];
    }
    if (s?.version !== SAVE_VERSION || !s.player || !s.minds) throw new Error('This save is from another version.');
    const old = isOld(s),
      g = new Game(s.seed, s);
    if (old) settle(s, newState(s.seed)); /* once today's parked cars and cycles are in their places */
    footing(s.player);
    return g;
  }
}
const turn = (a, to, k) => {
  const d = Math.atan2(Math.sin(to - a), Math.cos(to - a));
  return a + d * Math.min(1, k);
};
/** A car as walls and lamps feel it: three overlapping rounds along its length. Moves the car clear; true when it touched. */
/** At a counter: [price, health, breath, what it is]. */
const FOOD = {
  coffee: [2, 6, .3, 'a coffee'],
  meal: [6, 25, .5, 'a plate of fish and potatoes'],
  drink: [3, 4, .2, 'a pint'],
  stew: [5, 20, .4, 'a bowl of stew'],
  burger: [5, 20, .4, 'a burger'],
  shake: [3, 8, .3, 'a milkshake'],
  chowder: [4, 18, .4, 'a bowl of chowder'],
  fishplate: [8, 32, .5, 'the catch of the day'],
};
/** The open doors of the rooms, which are for people: a bicycle went in at every one of them, and its rider with it. A wheel in the doorway is put back out in the street. */
const DOORWAYS = BUILDINGS.filter((b) => b.hollow).map((b) => b.hollow);
function doorstop(q, r, h) {
  const { shut, door } = h;
  if (q.x < shut.x0 - r || q.x > shut.x1 + r) return false;
  const front = door.out > 0 ? shut.z1 + r : shut.z0 - r,
    in_ = (front - q.z) * door.out;
  if (in_ <= 0 || in_ > 1.6 + r) return false;
  q.z = front;
  return true;
}
function collideCar(c) {
  let hit = null;
  const s = Math.sin(c.a),
    k = Math.cos(c.a),
    way = DOORWAYS.find((h) => Math.abs(h.door.x - c.x) < 4 && Math.abs(h.door.z - c.z) < 4);
  for (const [o, r] of rounds(c)) {
    const q = { x: c.x + s * o, z: c.z + k * o },
      x = q.x,
      z = q.z;
    let wall = collide(q, r);
    if (q.z > SHORE - r) {
      q.z = SHORE - r;
      wall = true;
    }
    /* a car stops at the edge of the water */ if ((way && doorstop(q, r, way)) || wall) {
      const dx = q.x - x,
        dz = q.z - z,
        l = Math.hypot(dx, dz) || 1,
        at = { x: q.x - (dx / l) * r, z: q.z - (dz / l) * r };
      c.x += dx;
      c.z += dz;
      hit =
        hit && Math.hypot(hit.x, hit.z) > l
          ? { x: hit.x + dx, z: hit.z + dz, at: hit.at }
          : { x: (hit?.x ?? 0) + dx, z: (hit?.z ?? 0) + dz, at };
    }
  } /* at: where the body met the wall, from the round that took the most */
  return hit;
}
/** What Bram can do to your car: [name, what it is, price]. */
const TUNES = [
  ['engine', 'An engine tune', 90],
  ['tyres', 'Better tyres', 60],
];
/** Turning over, or up in the air: it has to come down before it can be left alone. */
const rolling = (c) => !!c.rv || (c.h ?? 0) > 0 || (!!c.roll && !c.over);
/** Push a person out of a car's body: a box the size of that kind of car. */
function bodyOut(p, r, c) {
  if (!same(c) || Math.abs(p.x - c.x) > 4 || Math.abs(p.z - c.z) > 4) return false;
  const b = half(c),
    h = overlap(p, r, { x: c.x, z: c.z, c: Math.cos(c.a), s: Math.sin(c.a), w: b.w, d: b.d });
  if (!h) return false;
  p.x += h.x * h.depth;
  p.z += h.z * h.depth;
  return true;
}
export { opinion, verdict, pointsAtPlayer, SHORE, WIDTH };
