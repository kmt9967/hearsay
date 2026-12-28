// How a car moves on its tyres: a two-axle ("bicycle") model with mass, a moment of inertia about the middle, a centre of
// gravity a little above the axles, and tyres that grip in proportion to the weight on them up to a limit. Steering turns
// the front wheels; each axle's tyres push sideways against the angle they slip at, and once that push reaches the grip the
// axle slides: the front sliding is understeer (you run wide), the rear sliding is oversteer (the tail comes round).
// Braking moves weight to the nose and acceleration to the tail, so a car turned in under braking grips at the front and
// one given full throttle in a corner can step out at the back. The handbrake locks the rear wheels. All plain arithmetic
// on the fixed game step, in four smaller steps for steadiness: the same input gives the same drive every time.
import { HANDLING, kindOf } from './fleet.js';

const G = 9.81,
  SUB = 4;
export const FRONT_DRIVE = new Set(['hatch', 'ambulance', 'van', 'cab']); // the rest drive the rear wheels
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The numbers a kind of car is built from. */
export function build(c) {
  const k = kindOf(c),
    H = HANDLING[k] ?? HANDLING.saloon,
    L = H.length * .6,
    front = H.length > 5.2 ? .52 : .5; // long noses carry more of the weight forward
  return {
    m: H.mass,
    I: ((H.mass * (H.length ** 2 + H.width ** 2)) / 12) * .85,
    L,
    af: L * (1 - front),
    b: L * front,
    h:
      k === 'bus'
        ? 1.1
        : k === 'boxtruck' || k === 'ambulance'
          ? .95
          : k === 'scout' || k === 'pickup' || k === 'van'
            ? .75
            : .55,
    mu: 1.18 + (H.grip - 5) * .1,
    front: FRONT_DRIVE.has(k),
    lock: (.58 * H.steer) / 2.5,
    steady: k === 'muscle' || k === 'roadster' ? .6 : .85,
  };
}

/** One step for car c. `drive`: { gas -1..1 (forward/back), steer -1..1 (left is +), handbrake }, with the car's present
 *  handling `H` (worn by damage) and how slippery the road is (`wet`, 1 dry). Updates v (forward), u (left), w (turning,
 *  left is +), a and steer; returns how hard each axle is sliding (0 gripping, 1 and up sliding). */
export function chassis(c, H, drive, dt, wet = 1) {
  const B = build(c),
    { m, I, L, af, b, h } = B,
    mu = B.mu * wet * (H.tyres ?? 1),
    gas = drive.gas ?? 0,
    hand = !!drive.handbrake;
  c.u ??= 0;
  c.w ??= 0;
  c.steer ??= 0;
  const target = (clamp(drive.steer ?? 0, -1, 1) * B.lock) / (1 + Math.abs(c.v) / 9); // less lock at speed, as any driver uses
  c.steer += clamp(target - c.steer, -dt * 2.2, dt * 2.2); // the wheel takes a moment to turn
  let slideF = 0,
    slideR = 0,
    lockF = 0,
    lockR = 0,
    ax = c.ax ?? 0,
    ay = 0;
  for (let k = 0; k < SUB; k++) {
    const h_ = dt / SUB,
      v = c.v,
      u = c.u,
      w = c.w,
      d = c.steer,
      sp = Math.hypot(v, u);
    // Pushing forward: engine or brakes, as the pedals ask.
    let Fd = 0,
      Fb = 0;
    if (gas * v < -.05)
      Fb = -Math.sign(v) * H.brake * m * Math.abs(gas); // against the way it goes: brakes on all four
    else Fd = gas * H.power * m * Math.max(0, 1 - Math.abs(v) / (gas < 0 ? 7 : H.top));
    const roll = -Math.sign(v) * m * (gas ? .25 : .9 + .012 * v * v) * (Math.abs(v) > .02 ? 1 : 0),
      hill = (-m * G * (c.slope ?? 0)) / Math.sqrt(1 + (c.slope ?? 0) ** 2); // and down a hill, gravity (c.slope: rise over run ahead, game.move)   // rolling, and off the pedal the engine and the air (the top speed already allows for them on it)
    // Weight on each axle, moved by the last step's acceleration.
    const shift = ((m * ax * h) / L) * .5,
      Nf = Math.max(.2 * m * G, (m * G * b) / L - shift),
      Nr = Math.max(.2 * m * G, (m * G * af) / L + shift); /* half the textbook shift: springs and dampers take some of it */
    // Each axle's grip is one budget for pushing along and across (the friction circle).
    let Ff = (Fb * Nf) / (Nf + Nr),
      Fr = (Fb * Nr) / (Nf + Nr);
    if (B.front) Ff += Fd;
    else Fr += Fd;
    if (hand) Fr = -Math.sign(v) * mu * Nr * .8; // the rear wheels locked
    const capF = mu * Nf,
      capR = mu * Nr * (hand ? .55 : 1);
    if (Math.abs(v) > 1) {
      lockF = Math.max(lockF, Math.abs(Ff) / capF);
      lockR = Math.max(lockR, hand ? 1.6 : Math.abs(Fr) / capR);
    }
    Ff = clamp(Ff, -capF, capF);
    Fr = clamp(
      Fr,
      -capR,
      capR,
    ); /* asked for more than the tyres hold: locked under the brakes (no ABS in this town), or spinning under the throttle */
    const sideF = Math.sqrt(Math.max(capF * capF - Ff * Ff, 0)) + capF * .05,
      sideR = Math.sqrt(Math.max(capR * capR - Fr * Fr, 0)) + capR * .05;
    // How the tyres slip: the angle between where each axle is going and where its wheels point.
    const vf = u + af * w,
      vr = u - b * w,
      lonF = v * Math.cos(d) + vf * Math.sin(d),
      latF = -v * Math.sin(d) + vf * Math.cos(d);
    const slipF = Math.atan2(latF, Math.max(Math.abs(lonF), .5)),
      slipR = Math.atan2(vr, Math.max(Math.abs(v), .5));
    const Cf = Nf * 8,
      Cr = Nr * 10.5,
      Yf = clamp(-Cf * slipF, -sideF, sideF),
      Yr = clamp(-Cr * slipR, -sideR, sideR);
    slideF = Math.max(slideF, Math.abs(Cf * slipF) / sideF);
    slideR = Math.max(slideR, Math.abs(Cr * slipR) / sideR);
    // The front wheels' forces turned through the steering angle into the car's own frame.
    const Fx = Ff * Math.cos(d) - Yf * Math.sin(d) + Fr + roll + hill,
      Fy = Ff * Math.sin(d) + Yf * Math.cos(d) + Yr,
      Mz = af * (Ff * Math.sin(d) + Yf * Math.cos(d)) - b * Yr;
    // A steady hand: the way a driver catches a slide, so a car turned hard at speed runs wide rather than spinning. A handbrake
    // turn is asked for, and gets none of it. Sporting cars (muscle, roadster) are let to step out more.
    const want = clamp((v * Math.tan(d)) / L, (-mu * G) / Math.max(Math.abs(v), 1), (mu * G) / Math.max(Math.abs(v), 1)),
      calm = hand ? 0 : B.steady * Math.min(1, sp / 4);
    const Mz2 = Mz - calm * I * 4 * (w - want);
    ax = Fx / m;
    ay += Fy / m / SUB;
    let nv = v + (Fx / m + u * w) * h_,
      nu = u + (Fy / m - v * w) * h_,
      nw = w + (Mz2 / I) * h_;
    if (sp < 3) {
      const k2 = 1 - sp / 3,
        rolling = (nv * Math.tan(d)) / L;
      nw += (rolling - nw) * Math.min(1, k2 * h_ * 12);
      nu *= 1 - Math.min(1, k2 * h_ * 10);
    } // crawling: the wheels just roll where they point
    const holds = Math.abs(c.slope ?? 0) < .07 || hand; // on a steep enough hill, with no handbrake, it rolls
    if (holds && Math.abs(nv) < .05 && !gas && Math.abs(nu) < .05) {
      nv = 0;
      nu = 0;
      nw *= .5;
    }
    if (holds && v !== 0 && Math.sign(nv) !== Math.sign(v) && Math.abs(gas) < .05) nv = 0; // rolling to a stop does not roll it back
    c.v = clamp(nv, -7, H.top * 1.1);
    c.u = nu;
    c.w = clamp(nw, -6, 6);
    c.a += c.w * h_;
  }
  c.ax = ax;
  c.ay = ay;
  const f = Math.max(slideF, lockF),
    r = Math.max(slideR, lockR);
  if (f > 1 || r > 1) c.slid = [Math.round(Math.min(f, 3) * 100) / 100, Math.round(Math.min(r, 3) * 100) / 100];
  else delete c.slid; /* how hard each axle's tyres are sliding, for the marks they leave (render/marks.js) */
  if (Math.abs(c.w) < 1e-4) c.w = 0;
  if (Math.abs(c.u) < .01) c.u = 0;
  return { front: slideF, rear: slideR };
}

/** A blow of impulse j (kg m/s) along the unit (nx, nz), landing at the point (px, pz): the car's speed and its turning change. */
export function shove(c, j, nx, nz, px, pz) {
  const B = build(c),
    fx = Math.sin(c.a),
    fz = Math.cos(c.a),
    lx = fz,
    lz = -fx,
    rx = px - c.x,
    rz = pz - c.z;
  const vx = fx * c.v + lx * (c.u ?? 0) + (nx * j) / B.m,
    vz = fz * c.v + lz * (c.u ?? 0) + (nz * j) / B.m;
  c.v = vx * fx + vz * fz;
  c.u = vx * lx + vz * lz;
  c.w = clamp((c.w ?? 0) + (j * (nx * rz - nz * rx)) / B.I, -6, 6);
}

/** How fast the point (px, pz) of car c is moving, in the world. */
export function pointSpeed(c, px, pz) {
  const fx = Math.sin(c.a),
    fz = Math.cos(c.a),
    w = c.w ?? 0,
    rx = px - c.x,
    rz = pz - c.z;
  return { x: fx * c.v + fz * (c.u ?? 0) + w * rz, z: fz * c.v - fx * (c.u ?? 0) - w * rx };
}
/** How a unit blow along (nx, nz) at that point turns into speed there: 1/m + (r x n)^2 / I. */
export function give(c, nx, nz, px, pz) {
  const B = build(c),
    rx = px - c.x,
    rz = pz - c.z,
    t = nx * rz - nz * rx;
  return 1 / B.m + (t * t) / B.I;
}
