// Two wheels: motorcycles, a scooter and bicycles. Not a car with a different picture: a two-wheeler steers by its front wheel
// about a short wheelbase, has to lean into a turn to balance (lean = atan(v * yaw rate / g)), cannot turn harder than its tyres
// hold at that lean, wobbles and puts a foot down when slow, and a bicycle is pushed by the rider's legs, not an engine.
import { HANDLING, kindOf } from './fleet.js';

export const TWO = new Set(['roadbike', 'sport', 'chopper', 'scooter', 'bicycle', 'mountain']);
export const PEDAL = new Set(['bicycle', 'mountain']);
export const isTwo = (c) => TWO.has(kindOf(c));
const G = 9.81,
  WHEELBASE = { roadbike: 1.46, sport: 1.43, chopper: 1.66, scooter: 1.18, bicycle: 1.07, mountain: 1.16 };

/** One step of riding. drive: { gas -1..1, steer -1..1 (+ left), handbrake }. Keeps c.v (forward), c.w (yaw rate), c.lean
 *  (radians, + leaning left), c.steer (front wheel angle), c.u (sideways slip) and c.pedal (pedal turn, for the rider's legs). */
export function ride(c, H, { gas = 0, steer = 0, handbrake = false }, dt, wet = 1) {
  const k = kindOf(c),
    h = HANDLING[k],
    wb = WHEELBASE[k] ?? 1.3,
    pedal = PEDAL.has(k),
    grip = (.95 + (h.grip - 6) * .06) * wet * (H.tyres ?? 1);
  let v = c.v ?? 0,
    lean = c.lean ?? 0,
    u = c.u ?? 0;
  // engine or legs: a bicycle's push falls away as it goes faster (a rider's power, not a fixed force)
  const top = H.top,
    push = pedal ? h.power * Math.max(0, 1 - Math.max(0, v) / top) * 1.6 : h.power * (1 - (.55 * Math.max(0, v)) / top);
  if (gas > 0) v += (v < -.2 ? h.brake * 1.2 : push) * gas * dt;
  else if (gas < 0) v = v > .3 ? Math.max(0, v + h.brake * gas * dt * 1.1) : Math.max(pedal ? -1.2 : -2.2, v + gas * 2.5 * dt); // brakes, then a slow push backwards
  v -= Math.sign(v) * Math.min(Math.abs(v), ((pedal ? .12 : .25) + .0035 * v * v * (pedal ? 2.2 : 1)) * dt); // rolling and the air
  if (handbrake && Math.abs(v) > .5) v -= Math.sign(v) * Math.min(Math.abs(v), h.brake * .55 * dt); // the back wheel locked
  v = Math.max(-2.5, Math.min(top * 1.04, v));
  // steering: the faster, the less bar it takes; the turn is limited by the grip at the lean it needs
  const sp = Math.abs(v),
    lock = (pedal ? .42 : .45) / (1 + sp / 7),
    want = steer * lock;
  c.steer = (c.steer ?? 0) + (want - (c.steer ?? 0)) * Math.min(1, dt * 7);
  let w = (v * Math.tan(c.steer)) / wb;
  const most = Math.min(G * grip * .95, G * Math.tan(.6)) / Math.max(sp, 1.5);
  /* no more than about 34 degrees of lean: tyres and footrests */ if (Math.abs(w) > most) w = Math.sign(w) * most;
  if (handbrake && sp > 4) {
    u += -w * sp * .25 * dt;
    w *= 1.25;
  } // a back wheel locked: the tail steps out
  u *= Math.max(0, 1 - dt * 5);
  // leaning: towards the lean that balances the turn, quickly but not at once; slow riding wobbles, standing still the foot goes down
  const balance = Math.atan((v * w) / G),
    slow = sp < 1.2;
  const target = slow ? 0 : Math.max(-.85, Math.min(.85, balance));
  lean += (target - lean) * Math.min(1, dt * (slow ? 3 : 5));
  if (sp > .4 && sp < 3.5) lean += Math.sin((c.t = (c.t ?? 0) + dt) * 5.3) * .012 * (3.5 - sp);
  c.v = v;
  c.w = w;
  c.a += w * dt;
  c.lean = lean;
  c.u = u;
  c.down = slow && Math.abs(gas) < .1 ? 1 : 0;
  if (pedal) c.pedal = ((c.pedal ?? 0) + (Math.max(0, v) / .34) * dt * .33 * (gas > 0 || v > .5 ? 1 : 0)) % (Math.PI * 2);
  return { front: Math.abs(w) / most, rear: handbrake ? 1.2 : 0 };
}
/** Riding without a rider: it rolls on, slows and falls over (it does not stand up by itself). */
export function topple(c, dt) {
  const v = c.v ?? 0;
  c.v = Math.abs(v) < .2 ? 0 : v - Math.sign(v) * Math.min(Math.abs(v), (1.2 + .5 * Math.abs(v)) * dt);
  c.w = (c.w ?? 0) * Math.max(0, 1 - dt * 2);
  c.a += c.w * dt;
  c.u = (c.u ?? 0) * Math.max(0, 1 - dt * 4);
  if (Math.abs(c.u) < .05) c.u = 0;
  if (Math.abs(c.w) < .02) c.w = 0;
  if (Math.abs(c.v) < 2.5) c.fallen = Math.min(1.35, (c.fallen ?? 0) + dt * 2.2 * (1 + (c.fallen ?? 0)));
}
