// The whole game, without a screen. Give it a seed and inputs and it plays out the same every time,
// in a browser or in a test. Everything that matters lives in `state`, which is plain JSON.
import { Rng, clamp, dist } from './rng.js';
import { collide, DOORS, ROAD, PITCH, NX, NZ, SHORE, WIDTH } from './city.js';
import { BY_ID, CAST, SUSPECTS } from './cast.js';
import { COATS, PAINTS, fade, newMinds, opinion, verdict, witness, pointsAtPlayer } from './mind.js';
import { newPeople, updatePeople } from './people.js';
import { chased, heatOf, updateLaw, WARDENS } from './law.js';
import { Jobs } from './jobs.js';
import { Case } from './case.js';
import { remember, scheme, updateWill } from './will.js';
import { nightActions, speakUp, updateNight } from './night.js';
import { weather } from './weather.js';
import { printPaper } from './paper.js';

export const HOUR = 20;                     // seconds of play per hour in town
export const START = 8 * HOUR;              // 08:00 on day 1
export const HEARING = (3 * 24 + 12) * HOUR; // noon on day 4
export const FERRY_PRICE = 600;
export const SAVE_VERSION = 2;
const STEP = 1 / 30;

const CARS = [
  ['van', 2, 2, 'cream', null], ['a', 3, 3, 'teal', 'pell'], ['b', 4, 3, 'orange', 'juno'], ['c', 5, 0, 'plum', 'vane'],
  ['d', 5, 2, 'white', 'osei'], ['e', 5, 4, 'black', 'dov'], ['f', 3, 5, 'teal', 'sable'], ['g', 1, 3, 'white', 'marlo'],
  ['h', 0, 2, 'orange', 'mercy'], ['i', 5, 5, 'black', 'crane'], ['j', 1, 0, 'cream', 'wick'], ['k', 6, 3, 'plum', null],
];

export function newState(seed) {
  const rng = new Rng(seed), culprit = rng.pick(SUSPECTS);
  return {
    version: SAVE_VERSION, seed, rng: 0, t: START, money: 60, culprit, ended: null,
    player: { x: DOORS.home.x, z: DOORS.home.z + 1, a: 0, vx: 0, vz: 0, wind: 1, car: null, coat: 'grey', cargo: null, hidden: false, held: false },
    cars: CARS.map(([id, i, j, paint, owner]) => ({ id, x: ROAD + i * PITCH + 9, z: ROAD + j * PITCH + PITCH - ROAD + 4.2, a: Math.PI / 2, v: 0, paint, owner, taken: false })),
    traffic: Array.from({ length: 7 }, (_, k) => ({ id: `t${k}`, i: k % NX, j: (k * 2) % NZ, d: k % 4, u: 0, x: 0, z: 0, a: 0, v: 0, paint: PAINTS[k % PAINTS.length] })),
    npcs: newPeople(rng), minds: newMinds(rng, culprit), met: ['odile'], met2: {}, facts: {}, nextFact: 1, nextJob: 1, gossipClock: 0,
    offers: [], job: null, clues: [], alibis: [], tail: {}, tailed: [], tailing: null, notice: 0, salvage: 0, errands: {}, heard: [], willClock: 0, papers: [],
    flags: {}, stats: { jobs: 0, arrests: 0, rumours: 0, knocks: 0, walked: 0, driven: 0 }, seq: rng.s,
  };
}

export class Game {
  constructor(seed = 1, saved = null) {
    this.state = saved ?? newState(seed);
    this.rng = new Rng(this.state.seq);
    this.jobs = new Jobs(this);
    this.case = new Case(this);
    this.events = [];
    this.acc = 0; this.talkingTo = null; this.hold = 0;
    if (!this.state.offers.length && !this.state.job) this.jobs.refresh();
  }
  emit(type, data = {}) { this.events.push({ type, t: this.state.t, ...data }); if (this.events.length > 400) this.events.splice(0, 200); }
  drain() { const e = this.events; this.events = []; return e; }

  HOUR = HOUR;
  hour() { return (this.state.t / HOUR) % 24; }
  day() { return Math.floor(this.state.t / HOUR / 24) + 1; }
  isNight() { const h = this.hour(); return h >= 20.5 || h < 5.5; }
  weather() { return weather(this.state.seed, this.state.t / HOUR); }
  car(id) { return this.state.cars.find((c) => c.id === id); }
  /** What a passer-by could say you look like. */
  look() { const p = this.state.player; return { coat: p.coat, paint: p.car ? this.car(p.car).paint : null }; }

  /** Advance by real seconds. `input` is { x, z, run, brake }, with x and z from -1 to 1. */
  update(seconds, input = {}) {
    this.acc += Math.min(seconds, 0.25);
    while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP, input); }
  }
  step(dt, input) {
    const s = this.state;
    if (s.ended) return;
    const before = Math.floor(s.t / HOUR);
    s.t += dt;
    if (!s.player.hidden) (s.player.car ? this.drive(dt, input) : this.walk(dt, input));
    this.moveTraffic(dt);
    updateWill(this, dt);
    updateNight(this);
    updatePeople(this, dt);
    updateLaw(this, dt);
    this.jobs.update(dt);
    this.case.update(dt);
    this.checkKnocks();
    const now = Math.floor(s.t / HOUR);
    if (now !== before) { fade(s, 1); if (now % 5 === 0 && !s.job) this.jobs.refresh(); if (now % 24 === 8) { this.emit('morning', { day: this.day() }); printPaper(this); } if (now % 24 === 14) scheme(this); if (now % 24 === 17) this.emit('press'); }
    if (s.flags.fledAt && !chased(s) && s.t - s.flags.fledAt > 12) { witness(this, 'fled', s.player); s.flags.fledAt = 0; }
    if (s.t >= HEARING) this.finish();
    s.seq = this.rng.s;
  }
  /** Let time pass without the player, as when sleeping or being held. */
  skip(hours) {
    const s = this.state, was = s.player.hidden;
    s.player.hidden = true;
    for (let n = hours * HOUR / 0.1; n > 0 && !s.ended; n--) this.step(0.1, {});
    s.player.hidden = was;
  }

  walk(dt, { x = 0, z = 0, run = false }) {
    const p = this.state.player, m = Math.hypot(x, z);
    const running = run && m > 0.1 && p.wind > 0;
    p.wind = clamp(p.wind + dt * (running ? -0.11 : 0.16), running ? 0 : -0, 1);
    const top = running ? (p.wind > 0.02 ? 6.6 : 4) : 3.9, k = Math.min(1, dt * 12);
    p.vx += ((m ? x / Math.max(1, m) : 0) * top - p.vx) * k;
    p.vz += ((m ? z / Math.max(1, m) : 0) * top - p.vz) * k;
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (m > 0.1) p.a = turn(p.a, Math.atan2(x, z), dt * 12);
    this.state.stats.walked += Math.hypot(p.vx, p.vz) * dt;
    collide(p, 0.45);
    for (const c of this.state.cars) pushOut(p, c, 1.7);
  }
  /** x steers, z is the throttle (-1 forward, as on a stick), brake is the handbrake. */
  drive(dt, { x = 0, z = 0, brake = false }) {
    const p = this.state.player, c = this.car(p.car), gas = -z;
    c.v += gas * (gas * c.v < 0 ? 22 : 11 * (1 - Math.abs(c.v) / 24)) * dt;
    c.v *= 1 - dt * (brake ? 2.6 : gas ? 0.12 : 0.7);
    c.v = clamp(c.v, -7, 21);
    const grip = clamp(Math.abs(c.v) / 5, 0, 1) * (1 - Math.abs(c.v) / 46);
    c.a -= x * dt * 2.5 * grip * Math.sign(c.v || 1) * (brake ? 1.45 : 1);
    c.x += Math.sin(c.a) * c.v * dt; c.z += Math.cos(c.a) * c.v * dt;
    if (collide(c, 1.35)) { if (Math.abs(c.v) > 5) this.emit('crash', { v: Math.abs(c.v) }); c.v *= 0.5; }
    for (const o of [...this.state.cars, ...this.state.traffic]) if (o !== c && pushOut(c, o, 2.5)) { if (Math.abs(c.v) > 6) this.emit('crash', { v: Math.abs(c.v) }); c.v *= 0.55; }
    this.state.stats.driven += Math.abs(c.v) * dt;
    p.x = c.x; p.z = c.z; p.a = c.a; p.vx = p.vz = 0;
  }
  checkKnocks() {
    const s = this.state, c = s.player.car && this.car(s.player.car);
    if (!c || Math.abs(c.v) < 5) return;
    for (const p of CAST) {
      const n = s.npcs[p.id];
      if (n.inside || n.riding || n.down > 0 || dist(n, c) > 1.9) continue;
      n.down = 5; n.x += Math.sin(c.a) * 1.5; n.z += Math.cos(c.a) * 1.5; this.bump(n);
      c.v *= 0.6; s.stats.knocks++; s.minds[p.id].favour -= 15; remember(s, p.id, 'knock');
      witness(this, 'knock', c, { victim: p.id });
    }
  }
  bump(n) { collide(n, 0.4); }

  // Cars with no name that keep to the lanes and stop for what is in front of them.
  moveTraffic(dt) {
    const s = this.state, DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (const c of s.traffic) {
      const [dx, dz] = DIR[c.d], lane = 2.4;
      const ahead = { x: c.x + dx * 5.5, z: c.z + dz * 5.5 };
      const blocked = [s.player, ...s.cars, ...s.traffic, ...Object.values(s.npcs).filter((n) => !n.inside)].some((o) => o !== c && Math.abs(o.x - ahead.x) < 3 && Math.abs(o.z - ahead.z) < 3);
      c.v += ((blocked ? 0 : 7.5) - c.v) * Math.min(1, dt * (blocked ? 6 : 1.2));
      c.u += c.v * dt;
      if (c.u >= PITCH) {
        c.u -= PITCH; c.i += dx; c.j += dz;
        const ok = [0, 1, 3].map((k) => (c.d + k) % 4).filter((d) => { const i = c.i + DIR[d][0], j = c.j + DIR[d][1]; return i >= 0 && i <= NX && j >= 0 && j <= NZ; });
        c.d = this.rng.pick(ok.length ? ok : [(c.d + 2) % 4]);
      }
      const [ex, ez] = DIR[c.d];
      const x = c.i * PITCH + ROAD / 2 + ex * c.u - ez * lane, z = c.j * PITCH + ROAD / 2 + ez * c.u + ex * lane;
      if (!c.x && !c.z) { c.x = x; c.z = z; }
      const k = Math.min(1, dt * 7);
      c.x += (x - c.x) * k; c.z += (z - c.z) * k; c.a = turn(c.a, Math.atan2(ex, ez), dt * 5);
    }
  }

  /** Everything the player could do right here, best first. */
  actions() {
    const s = this.state, p = s.player, out = [];
    if (s.ended) return out;
    if (p.car) { if (Math.abs(this.car(p.car).v) < 3) out.push({ id: 'exit', label: 'Get out' }); return out; }
    if (!chased(s)) out.push(...nightActions(this));
    const someone = CAST.map((c) => c.id).filter((id) => !s.npcs[id].inside && !s.npcs[id].riding && s.npcs[id].chase <= 0 && s.npcs[id].down <= 0 && dist(s.npcs[id], p) < 2.8)
      .sort((a, b) => dist(s.npcs[a], p) - dist(s.npcs[b], p))[0];
    if (someone && !chased(s)) out.push({ id: `talk:${someone}`, label: `Talk to ${BY_ID[someone].name}` });
    out.push(...this.case.actions());
    const at = (id, r = 3.2) => dist(p, DOORS[id]) < r;
    if (at('tailor')) for (const c of COATS) if (c !== p.coat) out.push({ id: `coat:${c}`, label: `Wear a ${c} coat (15)`, off: s.money < 15 });
    if (at('home') && !chased(s)) { out.push({ id: 'sleep:4', label: 'Rest 4 hours' }); out.push({ id: 'sleep:8', label: 'Sleep 8 hours' }); }
    if (at('garage', 5)) { const c = s.cars.find((q) => q.id === 'van'); if (c) for (const paint of PAINTS) if (paint !== c.paint) out.push({ id: `paint:${paint}`, label: `Paint your van ${paint} (30)`, off: s.money < 30 }); }
    if (at('ferry', 6)) out.push({ id: 'leave', label: `Buy passage and leave for good (${FERRY_PRICE})`, off: s.money < FERRY_PRICE });
    const car = s.cars.filter((c) => dist(c, p) < 3.4).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (car) out.push({ id: `car:${car.id}`, label: car.id === 'van' ? 'Drive your van' : car.owner && !car.taken ? `Take ${BY_ID[car.owner].name}'s car` : 'Drive', crime: !!car.owner && !car.taken });
    return out;
  }
  /** Do one of actions(). Ignores anything not on offer, so the screen cannot cheat. */
  act(id) {
    const s = this.state, p = s.player, a = this.actions().find((q) => q.id === id);
    if (!a || a.off || !a.id) return false;
    const [verb, arg] = id.split(':');
    if (verb === 'exit') this.leaveCar();
    else if (verb === 'car') {
      const c = this.car(arg);
      if (a.crime) { c.taken = true; s.minds[c.owner].favour -= 8; remember(s, c.owner, 'car'); witness(this, 'theft', p); }
      p.car = arg; c.v = 0; this.emit('entercar', { id: arg });
    } else if (verb === 'coat') { s.money -= 15; p.coat = arg; this.emit('look', { what: 'coat', to: arg }); }
    else if (verb === 'paint') { s.money -= 30; this.car('van').paint = arg; this.emit('look', { what: 'van', to: arg }); }
    else if (verb === 'sleep') { if (s.job) this.jobs.fail('You slept through it.'); this.skip(+arg); p.wind = 1; this.emit('slept', { hours: +arg }); }
    else if (verb === 'leave') { s.money -= FERRY_PRICE; s.ended = { how: 'left' }; this.emit('end', s.ended); }
    else if (verb === 'speak') speakUp(this, arg);
    else if (verb === 'talk') { this.talkingTo = arg; if (!s.met.includes(arg)) s.met.push(arg); this.emit('talk', { id: arg }); }
    else this.case.act(id);
    return true;
  }
  leaveCar() {
    const p = this.state.player; if (!p.car) return;
    const c = this.car(p.car); c.v = 0; p.car = null;
    p.x = c.x + Math.cos(c.a) * 2.2; p.z = c.z - Math.sin(c.a) * 2.2; collide(p, 0.45);
  }

  /** How exposed you are right now: 0 unknown, 1 somebody near is sure. */
  exposure() {
    const s = this.state, look = this.look();
    let worst = 0, people = 0;
    for (const p of CAST) { const { heat } = heatOf(s, p.id, look); if (heat > 0.35) people++; if (WARDENS.includes(p.id)) worst = Math.max(worst, heat / 0.95); }
    return { people, warden: clamp(worst, 0, 1), chased: chased(s) };
  }
  finish() {
    const s = this.state, v = verdict(s);
    const how = !v.cleared ? 'exiled' : v.named === s.culprit ? 'justice' : v.named ? 'scapegoat' : 'cleared';
    s.ended = { how, ...v };
    this.emit('end', s.ended);
  }
  save() { this.state.seq = this.rng.s; return JSON.stringify(this.state); }
  static load(text) {
    const s = JSON.parse(text);
    if (s?.version === 1 && s.minds) { s.version = 2; s.errands = {}; s.heard = []; s.willClock = 0; for (const m of Object.values(s.minds)) m.past = []; }
    if (s?.version !== SAVE_VERSION || !s.player || !s.minds) throw new Error('This save is from another version.');
    return new Game(s.seed, s);
  }
}
const turn = (a, to, k) => { const d = Math.atan2(Math.sin(to - a), Math.cos(to - a)); return a + d * Math.min(1, k); };
function pushOut(p, c, r) {
  const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
  if (d >= r) return false;
  if (d < 1e-6) { p.x += r; return true; }
  p.x = c.x + dx / d * r; p.z = c.z + dz / d * r; return true;
}
export { opinion, verdict, pointsAtPlayer, SHORE, WIDTH };
