// Proof of concept: what Rapier (rigid bodies, ray-cast vehicles, joints) would give Hearsay, measured headless.
// Usage: node bench.mjs [hz]  (default 30, the game's own step rate). Prints one JSON report.
import RAPIER from '@dimforge/rapier3d-compat';
import { gzipSync } from 'node:zlib'; import { readFileSync } from 'node:fs';
await RAPIER.init();
const HZ = +(process.argv[2] ?? 30), DT = 1 / HZ, out = { hz: HZ };
const V = (x, y, z) => ({ x, y, z });

/** A world with flat ground, a 10 degree ramp up to a plateau, a field of bumps, a wall and some posts. */
function world() {
  const w = new RAPIER.World(V(0, -9.81, 0)); w.timestep = DT;
  w.createCollider(RAPIER.ColliderDesc.cuboid(400, .5, 400).setTranslation(0, -.5, 0).setFriction(1));
  const ramp = (10 * Math.PI) / 180, q = { x: Math.sin(-ramp / 2), y: 0, z: 0, w: Math.cos(ramp / 2) };      // rises toward +z
  w.createCollider(RAPIER.ColliderDesc.cuboid(6, .5, 30).setTranslation(-40, 30 * Math.sin(ramp) - .5, 60 + 30 * Math.cos(ramp) - 30).setRotation(q).setFriction(1));
  const n = 40, h = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) h[i * (n + 1) + j] = .18 * Math.sin(i * .9) * Math.sin(j * .7) + .18;
  w.createCollider(RAPIER.ColliderDesc.heightfield(n, n, h, V(40, 1, 40)).setTranslation(60, 0, 60).setFriction(1));
  w.createCollider(RAPIER.ColliderDesc.cuboid(10, 2, .5).setTranslation(0, 2, 120));
  for (let i = 0; i < 6; i++) w.createCollider(RAPIER.ColliderDesc.cylinder(2, .12).setTranslation(20 + i * 4, 2, 100));
  return w;
}
/** A 1400 kg saloon, 4.6 m by 1.8 m, on four ray-cast wheels with springs. */
function car(w, x, z, a = 0) {
  const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 1.2, z).setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }).setCcdEnabled(true).setAdditionalMass(0));
  w.createCollider(RAPIER.ColliderDesc.cuboid(.9, .45, 2.3).setTranslation(0, .25, 0).setMass(1400).setFriction(.6), b);
  const vc = w.createVehicleController(b); vc.setIndexUpAxis?.(1); vc.setIndexForwardAxis?.(2);
  for (const [wx, wz] of [[.78, 1.4], [-.78, 1.4], [.78, -1.4], [-.78, -1.4]]) {
    vc.addWheel(V(wx, 0, wz), V(0, -1, 0), V(-1, 0, 0), .35, .34); const i = vc.numWheels() - 1;
    vc.setWheelSuspensionStiffness(i, 28); vc.setWheelSuspensionCompression(i, 2.2); vc.setWheelSuspensionRelaxation(i, 2.6); vc.setWheelFrictionSlip(i, 1.6); vc.setWheelMaxSuspensionTravel(i, .25); vc.setWheelSideFrictionStiffness?.(i, 1);
  }
  return { b, vc };
}
const drive = (c, gas, steer, brake = 0) => { for (let i = 0; i < 4; i++) { c.vc.setWheelEngineForce(i, i >= 2 ? gas : 0); c.vc.setWheelSteering(i, i < 2 ? steer : 0); c.vc.setWheelBrake(i, brake); } };
const speed = (b) => { const v = b.linvel(); return Math.hypot(v.x, v.z); };
const up = (b) => { const q = b.rotation(); return 1 - 2 * (q.x * q.x + q.z * q.z); };      // y of the car's up axis: 1 upright, below 0 on its roof
const tilt = (b) => { const q = b.rotation(); return { pitch: Math.asin(Math.max(-1, Math.min(1, 2 * (q.w * q.x - q.y * q.z)))), roll: Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.x * q.x + q.z * q.z)) }; };

// A. Steady driving on flat ground: does the body shake on its springs? (spread of pitch and roll, step to step, at a steady 15 m/s)
{ const w = world(), c = car(w, 150, -150); const pr = []; let t0 = performance.now();
  for (let i = 0; i < 12 * HZ; i++) { const v = speed(c.b); drive(c, v < 15 ? 4000 : 600, 0); c.vc.updateVehicle(DT); w.step(); if (i > 8 * HZ) pr.push(tilt(c.b)); }
  const d = (k) => { let s = 0; for (let i = 1; i < pr.length; i++) s += Math.abs(pr[i][k] - pr[i - 1][k]); return s / (pr.length - 1); };
  out.steady = { speed: +speed(c.b).toFixed(2), pitchChangePerStepDeg: +(d('pitch') * 57.3).toFixed(4), rollChangePerStepDeg: +(d('roll') * 57.3).toFixed(4), wheelsOnGround: [0, 1, 2, 3].filter((i) => c.vc.wheelIsInContact(i)).length, msPerStep: +((performance.now() - t0) / (12 * HZ)).toFixed(3) }; }

// B. A 10 degree ramp: climbs it, and rolls back down when the engine stops (no handbrake).
{ const w = world(), c = car(w, -40, 20); let top = 0; for (let i = 0; i < 12 * HZ && c.b.translation().z < 62; i++) { drive(c, 5000, 0); c.vc.updateVehicle(DT); w.step(); top = Math.max(top, c.b.translation().y); }
  for (let i = 0; i < HZ; i++) { drive(c, 0, 0, 60); c.vc.updateVehicle(DT); w.step(); }      // stop on the slope
  const z1 = c.b.translation().z; for (let i = 0; i < 4 * HZ; i++) { drive(c, 0, 0); c.vc.updateVehicle(DT); w.step(); }
  out.ramp = { highestMetres: +top.toFixed(2), rolledBackMetres: +(z1 - c.b.translation().z).toFixed(2), upright: +up(c.b).toFixed(3) }; }

// C. Bumpy ground: drives over a field of humps 36 cm high.
{ const w = world(), c = car(w, 30, 60, Math.PI / 2); let lowest = 9, maxTilt = 0; for (let i = 0; i < 8 * HZ; i++) { const v = speed(c.b); drive(c, v < 12 ? 4000 : 0, 0); c.vc.updateVehicle(DT); w.step(); const t = tilt(c.b); maxTilt = Math.max(maxTilt, Math.abs(t.pitch), Math.abs(t.roll)); lowest = Math.min(lowest, up(c.b)); }
  out.bumps = { distance: +(c.b.translation().x - 30).toFixed(1), maxTiltDeg: +(maxTilt * 57.3).toFixed(1), upright: lowest > .5 }; }

// D. Rollover: full lock at speed.
{ const w = world(), c = car(w, 0, -150); for (let i = 0; i < 6 * HZ; i++) { drive(c, speed(c.b) < 30 ? 9000 : 0, 0); c.vc.updateVehicle(DT); w.step(); } const v0 = speed(c.b); let least = 1;
  for (let i = 0; i < 4 * HZ; i++) { drive(c, 0, .6); c.vc.updateVehicle(DT); w.step(); least = Math.min(least, up(c.b)); }
  out.rollover = { from: +v0.toFixed(1), leastUp: +least.toFixed(2), rolled: least < 0 }; }

// E. Car into a parked car at 20 m/s, off centre: the parked car is pushed and spun; how far the bodies sink into each other.
{ const w = world(), a = car(w, 0, -60), b = car(w, .8, -30); for (let i = 0; i < HZ; i++) { a.vc.updateVehicle(DT); b.vc.updateVehicle(DT); w.step(); } a.b.setLinvel(V(0, 0, 20), true); let deepest = 0, spin = 0, pushed = 0;
  const eq = w.contactPair; for (let i = 0; i < 4 * HZ; i++) { drive(a, 0, 0); a.vc.updateVehicle(DT); b.vc.updateVehicle(DT); w.step(); w.contactPairsWith(b.b.collider(0), (o) => w.contactPair(b.b.collider(0), o, (m) => { for (let k = 0; k < m.numContacts(); k++) deepest = Math.max(deepest, -m.contactDist(k)); })); spin = Math.max(spin, Math.abs(b.b.angvel().y)); pushed = Math.max(pushed, speed(b.b)); }
  out.carIntoCar = { parkedCarSpeed: +pushed.toFixed(1), parkedCarSpinRadS: +spin.toFixed(2), deepestOverlapMetres: +deepest.toFixed(3) }; }

// F. A walker (capsule, 75 kg) struck at 15, 30 and 45 m/s, with and without continuous collision detection: is the walker missed?
{ out.struck = []; for (const v of [15, 30, 45]) for (const ccd of [true, false]) {
    const w = world(), c = car(w, 0, -20); c.b.enableCcd(ccd); for (let i = 0; i < HZ; i++) { c.vc.updateVehicle(DT); w.step(); }
    const p = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, .95, 0).lockRotations().setCcdEnabled(ccd)); w.createCollider(RAPIER.ColliderDesc.capsule(.6, .25).setMass(75), p);
    c.b.setLinvel(V(0, 0, v), true); for (let i = 0; i < 2 * HZ; i++) { c.vc.updateVehicle(DT); w.step(); }
    out.struck.push({ v, ccd, walkerThrownMetres: +Math.hypot(p.translation().x, p.translation().z).toFixed(1), missed: Math.hypot(p.translation().x, p.translation().z) < .3 });
  } }

// G. A body jumping from a car at 20 m/s: eleven capsules on ball joints, tumbling to a stop. Lowest point against the ground, settled, sane.
function ragdoll(w, x, y, z, vz) {
  const parts = [], make = (px, py, pz, hh, r, m) => { const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x + px, y + py, z + pz).setLinvel(0, 0, vz).setLinearDamping(.05).setAngularDamping(.6).setCcdEnabled(true)); w.createCollider(RAPIER.ColliderDesc.capsule(hh, r).setMass(m).setFriction(.8).setRestitution(0), b); b.size = [hh, r]; parts.push(b); return b; };
  const hips = make(0, 1, 0, .1, .14, 12), chest = make(0, 1.35, 0, .12, .16, 18), head = make(0, 1.68, 0, .05, .11, 5), j = (a, b, pa, pb) => w.createImpulseJoint(RAPIER.JointData.spherical(V(...pa), V(...pb)), a, b, true);
  j(hips, chest, [0, .17, 0], [0, -.18, 0]); j(chest, head, [0, .2, 0], [0, -.13, 0]);
  for (const s of [1, -1]) { const th = make(.1 * s, .7, 0, .17, .07, 8), sh = make(.1 * s, .3, 0, .17, .055, 4), ua = make(.24 * s, 1.35, 0, .12, .05, 2.5), fa = make(.24 * s, 1.05, 0, .12, .045, 1.5);
    j(hips, th, [.1 * s, -.1, 0], [0, .2, 0]); j(th, sh, [0, -.2, 0], [0, .2, 0]); j(chest, ua, [.2 * s, .12, 0], [0, .15, 0]); j(ua, fa, [0, -.15, 0], [0, .15, 0]); }
  return parts;
}
{ const w = world(), parts = ragdoll(w, 0, .3, 0, 20); let lowest = 9, still = null, bad = false;
  for (let i = 0; i < 8 * HZ; i++) { w.step(); for (const b of parts) { const p = b.translation(), q = b.rotation(), ay = Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)); if (!Number.isFinite(p.y)) bad = true; lowest = Math.min(lowest, p.y - ay * b.size[0] - b.size[1]); } const v = Math.max(...parts.map((b) => Math.hypot(b.linvel().x, b.linvel().y, b.linvel().z))); if (still === null && i > HZ && v < .1) still = +(i / HZ).toFixed(2); }
  out.jumpOut = { slidMetres: +parts[0].translation().z.toFixed(1), lowestPointBelowGroundMetres: +(-Math.min(0, lowest)).toFixed(3), cameToRestAfterSeconds: still, brokeApart: bad }; }

// H. The cost of a town: 40 cars on springs and 80 walkers on bumpy ground, plus a tumbling body.
{ const w = world(), cars = []; for (let i = 0; i < 40; i++) cars.push(car(w, (i % 8) * 12 - 40, Math.floor(i / 8) * 20 - 40)); for (let i = 0; i < 80; i++) { const p = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-60 + (i % 10) * 3, .95, 80 + Math.floor(i / 10) * 3).lockRotations()); w.createCollider(RAPIER.ColliderDesc.capsule(.6, .25).setMass(75), p); }
  ragdoll(w, 0, .3, -80, 15); for (let i = 0; i < HZ; i++) { for (const c of cars) { drive(c, 2000, .1); c.vc.updateVehicle(DT); } w.step(); }
  const t0 = performance.now(), n = 10 * HZ; for (let i = 0; i < n; i++) { for (const c of cars) { drive(c, speed(c.b) < 10 ? 2500 : 0, .15); c.vc.updateVehicle(DT); } w.step(); } out.town = { msPerStep: +((performance.now() - t0) / n).toFixed(2), msPerSecondOfPlay: +((performance.now() - t0) / 10).toFixed(1) }; }

// I. Same inputs twice, same result to the last bit? (Hearsay's story and its tests depend on replaying exactly.)
{ const run = () => { const w = world(), c = car(w, 0, 0), parts = ragdoll(w, 5, .3, 0, 12); for (let i = 0; i < 6 * HZ; i++) { drive(c, 3000, Math.sin(i / 20) * .3); c.vc.updateVehicle(DT); w.step(); } const p = c.b.translation(), q = parts[0].translation(); return [p.x, p.y, p.z, q.x, q.y, q.z].join(','); };
  const a = run(), b = run(); out.sameTwice = a === b; }

const file = readFileSync(new URL('./node_modules/@dimforge/rapier3d-compat/rapier.es.js', import.meta.url)); out.download = { megabytes: +(file.length / 1e6).toFixed(2), gzippedMegabytes: +(gzipSync(file).length / 1e6).toFixed(2) };
console.log(JSON.stringify(out, null, 1));
