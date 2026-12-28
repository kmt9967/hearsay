// Petrol: what each kind of vehicle holds and burns, the pumps at the two stations, filling up by hand (you get out, take the
// nozzle to the car, and pay for what goes in), and the spare can for when you did not. Distances in this town are short, so
// tanks are real sizes and engines are thirsty: a tank lasts a quarter of an hour or more of steady driving.
import { groundAt } from './city.js';
import { same } from './decks.js';
import { half, kindOf } from './fleet.js';
import { isTwo } from './ride.js';
import { SOLIDS } from './solids.js';
import { pushed, route, lengthOf } from './doors.js';

//               tank (litres), burn (litres a minute at a steady cruise)
const T = {
  saloon: [60, 3.2],
  limousine: [80, 4.8],
  van: [55, 2.8],
  sedan: [60, 3.2],
  cruiser: [75, 4],
  cab: [60, 3],
  ambulance: [90, 4.6],
  muscle: [70, 5],
  roadster: [45, 2.7],
  pickup: [75, 4],
  scout: [70, 4],
  wagon: [70, 3.6],
  boxtruck: [110, 6],
  hatch: [40, 1.7],
  roadbike: [17, .9],
  sport: [17, 1.1],
  chopper: [16, 1],
  scooter: [6, .3],
};
/** Crowns a litre; what a filled can costs, new and again; litres in it; litres a second at the nozzle. */
export const PRICE = .2,
  CAN = { litres: 10, cost: 5, again: 2 },
  FLOW = 4.5,
  LOW = .15;
const HOSE = 4.6,
  TAKE = .8,
  HANG = .6;

export const burns = (c) => !!T[kindOf(c)];
export const tank = (c) => T[kindOf(c)]?.[0] ?? 0;
/** What is in the tank. A car nobody has driven yet has what its owner left in it: always the same for the same car. */
export function fuelOf(c) {
  if (!burns(c)) return Infinity;
  if (c.fuel !== undefined) return Math.max(0, Math.min(tank(c), c.fuel));
  if (c.id === 'van') return tank(c) * .75;
  if (c.price || c.bought) return tank(c) * .5;
  let n = 7;
  for (const ch of String(c.id)) n = (n * 31 + ch.charCodeAt(0)) % 9973;
  return tank(c) * (.3 + .6 * (n / 9973));
}
export const level = (c) => (burns(c) ? fuelOf(c) / tank(c) : 1);
export const dry = (c) => burns(c) && fuelOf(c) <= 0;
/** Litres a second: a little to turn over, more for the pedal, more for speed. A tuned engine drinks more. */
export function thirst(c, gas) {
  const k = T[kindOf(c)];
  if (!k) return 0;
  const v = Math.abs(c.v ?? 0),
    pull = gas * (c.v || gas) > 0 ? Math.abs(gas) : 0; // braking burns nothing extra
  return (k[1] / 60) * (.14 + .5 * pull + .5 * Math.min(1.8, v / 12) * (.35 + .65 * pull)) * (c.tune?.engine ? 1.12 : 1);
}
/** Litres gone after so many seconds of ordinary driving. */
export const used = (c, sec) => ((T[kindOf(c)]?.[1] ?? 0) / 60) * sec;
/** One step at the wheel. Returns the pedal the engine can answer: with a dry tank only the brakes still work. */
export function run(game, c, gas, dt) {
  if (!burns(c)) return gas;
  const was = level(c),
    f = (c.fuel = Math.max(0, fuelOf(c) - (c.damage >= 100 ? 0 : thirst(c, gas) * dt))),
    now = f / tank(c);
  if (was > LOW && now <= LOW) game.emit('lowfuel', { id: c.id });
  if (was > 0 && now <= 0) game.emit('dry', { id: c.id });
  return f > 0 ? gas : gas * (c.v ?? 0) < 0 && Math.abs(c.v) > .3 ? gas : 0;
}

/** Every pump in town, from the same outlines the walls use. */
export const PUMPS = SOLIDS.filter((o) => o.kind === 'pump');
const local = (c, x, z) => ({ x: c.x + Math.cos(c.a) * x + Math.sin(c.a) * z, z: c.z - Math.sin(c.a) * x + Math.cos(c.a) * z });
/** Where the cap is on this side of the car (a two-wheeler's is on top of its tank), and where you stand to reach it. */
export function capAt(c, side) {
  const h = half(c),
    two = isTwo(c),
    q = two ? local(c, 0, h.d * .12) : local(c, side * h.w * .97, -h.d * .56);
  return { ...q, y: groundAt(q.x, q.z) + (two ? .92 : kindOf(c) === 'boxtruck' ? .95 : .82) };
}
export const standAt = (c, side) => {
  const h = half(c);
  return isTwo(c) ? local(c, side * (h.w + .34), h.d * .1) : local(c, side * (h.w + .44), -h.d * .56);
};
/** Where you can stand to lift the nozzle: in front of either face. */
const atPump = (o) =>
  [
    [0, .95],
    [0, -.95],
  ].map(([x, z]) => ({ x: o.x + x, z: o.z + z }));
const nearest = (list, p) => [...list].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
/** Standing (or parked) where a hose reaches it. */
export const nearPump = (c) =>
  burns(c) &&
  PUMPS.some(
    (o) =>
      Math.abs(o.x - c.x) < 8 &&
      Math.abs(o.z - c.z) < 8 &&
      [1, -1].some((k) => {
        const a = capAt(c, k);
        return Math.hypot(a.x - o.x, a.z - o.z) < HOSE;
      }),
  );
const mine = (c) =>
  burns(c) && (!c.owner || c.taken) && !(c.price && !c.bought) && !c.over && Math.abs(c.v ?? 0) < .3 && !(c.h > 0);

/** The way for one fill: which side of the car, where to stand, and the way there; null when the hose or your feet cannot get there. */
export function planFill(game, c, pump) {
  const p = game.state.player,
    from = { x: p.x, z: p.z };
  let best = null;
  const starts = pump ? atPump(pump).filter((q) => pushed(game, q, .3) < .1) : [null];
  for (const side of [1, -1]) {
    const stand = standAt(c, side);
    if (pushed(game, stand, .3) > .12) continue;
    const cap = capAt(c, side);
    if (pump && Math.hypot(cap.x - pump.x, cap.z - pump.z) > HOSE) continue;
    for (const lift of starts) {
      if (
        lift &&
        Math.hypot(lift.x - stand.x, lift.z - stand.z) + Math.hypot(lift.x - from.x, lift.z - from.z) > (best?.t ?? 1e9)
      )
        continue; // no better even in a straight line
      const to = lift ? route(game, from, lift, .34) : null;
      if (lift && !to) continue;
      const over = route(game, lift ?? from, stand, .34);
      if (!over) continue;
      const t = (lift ? lengthOf(from, to) : 0) + lengthOf(lift ?? from, over);
      if (t < 11 && (!best || t < best.t)) best = { t, side, lift, to, over, stand };
    }
  }
  return best;
}
/** What you could do about petrol from where you stand. */
export function fuelActions(game) {
  const s = game.state,
    p = s.player,
    out = [];
  if (p.car || p.room || p.sitting) return out;
  if (p.fuel) {
    const f = p.fuel;
    return [
      {
        id: 'fuel:stop',
        label:
          f.phase === 'pour'
            ? f.pump === null
              ? 'Stop pouring'
              : `Stop at ${f.litres.toFixed(1)} litres (${bill(f)})`
            : 'Never mind',
      },
    ];
  }
  const pump = nearest(PUMPS, p),
    here = pump && Math.hypot(pump.x - p.x, pump.z - p.z) < 3;
  const near = s.cars.filter((c) => mine(c) && same(c) && Math.hypot(c.x - p.x, c.z - p.z) < 6.5);
  if (here) {
    const c = near
      .filter((q) =>
        [1, -1].some((k) => {
          const a = capAt(q, k);
          return Math.hypot(a.x - pump.x, a.z - pump.z) < HOSE;
        }),
      )
      .sort((a, b) => Math.hypot(a.x - pump.x, a.z - pump.z) - Math.hypot(b.x - pump.x, b.z - pump.z))[0];
    if (c) {
      const room = tank(c) - fuelOf(c),
        can = Math.min(room, s.money / PRICE),
        what = c.id === 'van' ? 'your van' : isTwo(c) ? 'the bike' : 'the car';
      if (room < .5) out.push({ id: '', label: `The tank is full`, off: true });
      else if (can < 1) out.push({ id: '', label: 'You have no money for petrol', off: true });
      else
        out.push({
          id: `fuel:${c.id}`,
          label:
            can < room - .5
              ? `Put ${Math.floor(can)} litres in ${what} (${Math.ceil(can * PRICE - 1e-6)})`
              : `Fill ${what}: ${Math.round(room)} litres (${Math.ceil(room * PRICE - 1e-6)})`,
        });
    }
    if (!(p.can > 0)) {
      const cost = p.can === 0 ? CAN.again : CAN.cost;
      out.push({
        id: 'fuel:can',
        label: p.can === 0 ? `Refill your petrol can (${cost})` : `Buy a can of petrol, ${CAN.litres} litres (${cost})`,
        off: s.money < cost,
      });
    }
  }
  if (p.can > 0 && !here) {
    const c = near.filter((q) => level(q) < .5 && Math.hypot(q.x - p.x, q.z - p.z) < 4).sort((a, b) => fuelOf(a) - fuelOf(b))[0];
    if (c)
      out.push({
        id: `fuel:pour:${c.id}`,
        label: `Pour your can into ${c.id === 'van' ? 'your van' : isTwo(c) ? 'the bike' : 'the car'}`,
      });
  }
  return out;
}
const bill = (f) => Math.ceil(f.litres * PRICE - 1e-6);

export function fuelAct(game, arg, id) {
  const s = game.state,
    p = s.player;
  if (arg === 'stop') return stop(game, 'you');
  if (arg === 'call') {
    const c = game.car(p.car),
      cost = Math.min(s.money, 10);
    s.money -= cost;
    game.skip(.5);
    c.fuel = Math.min(tank(c), fuelOf(c) + CAN.litres);
    game.emit('rescued', { id: c.id, cost });
    return;
  } // half an hour, and he comes out with a can: never stuck for good
  if (arg === 'can') {
    s.money -= p.can === 0 ? CAN.again : CAN.cost;
    p.can = CAN.litres;
    game.emit('can', {});
    return;
  }
  const pour = arg === 'pour',
    c = game.car(pour ? id : arg),
    pump = pour ? null : nearest(PUMPS, p),
    plan = c && planFill(game, c, pump);
  if (!plan) {
    game.emit('blocked', {});
    return;
  }
  p.fuel = {
    car: c.id,
    pump: pour ? null : PUMPS.indexOf(pump),
    side: plan.side,
    phase: pour ? 'over' : 'to',
    way: pour ? plan.over : plan.to,
    over: plan.over,
    lift: plan.lift,
    stand: plan.stand,
    at: { x: c.x, z: c.z },
    t: 0,
    all: 0,
    litres: 0,
    held: true,
  };
  p.vx = p.vz = 0;
  game.emit('filling', { id: c.id, can: pour });
}
/** Hang up, and pay for what went in. */
export function stop(game, why) {
  const s = game.state,
    p = s.player,
    f = p.fuel;
  if (!f) return;
  p.fuel = null;
  if (why !== 'hit') p.vx = p.vz = 0;
  if (f.pump === null) {
    game.emit('filled', { id: f.car, litres: f.litres, cost: 0, can: true, why });
    return;
  }
  const cost = Math.min(s.money, bill(f));
  s.money -= cost;
  game.emit('filled', { id: f.car, litres: f.litres, cost, why, full: why === 'full' });
}
/** One step of it, in place of walking: to the pump, lift the nozzle, over to the car, pour, back, hang up. Any fresh push on the
 *  stick ends it, wherever it has got to. Returns the stick for this step. */
export function fuelStep(game, dt, input) {
  const s = game.state,
    p = s.player,
    f = p.fuel,
    c = game.car(f.car),
    still = { x: 0, z: 0 },
    next = (phase, way = null) => {
      f.phase = phase;
      f.t = 0;
      f.way = way;
      f.slow = 0;
    };
  f.t += dt;
  f.all += dt;
  if (Math.hypot(input.x ?? 0, input.z ?? 0) <= .25 && !input.jump) f.held = false;
  else if (!f.held) {
    stop(game, 'you');
    return input;
  }
  if (!c || p.move || p.down > 0 || p.room || Math.hypot(c.x - f.at.x, c.z - f.at.z) > .3 || c.over) {
    stop(game, 'hit');
    return still;
  } // knocked off your feet, or the car was
  const walk = () => {
    while (f.way.length > 1 && Math.hypot(f.way[0].x - p.x, f.way[0].z - p.z) < .28) f.way.shift();
    const q = f.way[0],
      d = Math.hypot(q.x - p.x, q.z - p.z),
      last = f.way.length === 1;
    if (last && (d < .13 || (d < .4 && f.slow > .35))) {
      p.vx = p.vz = 0;
      return null;
    }
    /* a tight gap between car and pump: near enough */ f.slow =
      Math.hypot(p.vx, p.vz) < .2 && f.t > .5 ? (f.slow ?? 0) + dt : 0;
    if (f.slow > 1.4 || f.t > 12) {
      stop(game, 'blocked');
      return still;
    }
    const k = (last ? Math.min(1, Math.max(.22, d / 1.1)) : 1) * .62;
    return { x: ((q.x - p.x) / d) * k, z: ((q.z - p.z) / d) * k };
  };
  const pump = f.pump === null ? null : PUMPS[f.pump],
    face = (q) => {
      p.a = Math.atan2(q.x - p.x, q.z - p.z);
    };
  if (f.phase === 'to') {
    const w = walk();
    if (w) return w;
    next('take');
    game.emit('nozzle', { up: true, x: p.x, z: p.z });
  } else if (f.phase === 'take') {
    face(pump);
    if (f.t >= TAKE)
      next(
        'over',
        f.over.map((q) => ({ ...q })),
      );
  } else if (f.phase === 'over') {
    const w = walk();
    if (w) return w;
    next('pour');
  } else if (f.phase === 'pour') {
    face(capAt(c, f.side));
    if (f.t > .5) {
      const room = tank(c) - fuelOf(c),
        most = pump ? s.money / PRICE - f.litres : p.can,
        k = Math.min(room, Math.max(0, most), (pump ? (isTwo(c) ? 1.8 : FLOW) : 2.2) * dt);
      c.fuel = fuelOf(c) + k;
      f.litres += k;
      if (!pump) p.can = Math.max(0, p.can - k);
      if (Math.floor((f.t - dt) / .55) !== Math.floor(f.t / .55)) game.emit('pouring', { x: p.x, z: p.z, can: !pump });
      if (room - k < .02 || most - k < .02) {
        f.full = room - k < .02;
        game.emit('nozzle', { up: false, x: p.x, z: p.z });
        if (!pump) {
          if (p.can < .05) p.can = 0;
          stop(game, 'full');
        } else {
          const back = route(game, p, f.lift, .34);
          if (back) next('back', back);
          else stop(game, 'full');
        }
      }
    }
  } else if (f.phase === 'back') {
    const w = walk();
    if (w) return w;
    next('hang');
  } else if (f.phase === 'hang') {
    face(pump);
    if (f.t >= HANG) stop(game, 'full');
  }
  p.vx = p.vz = 0;
  return null; // busy with your hands: stand still
}
