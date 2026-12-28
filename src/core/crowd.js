// People are solid. You cannot walk through anyone, they cannot walk through you or each other, and walking into somebody
// does what the bump deserves: a brush and they step aside, a bump and they stagger, a charge and they are knocked back
// or off their feet. What they make of it goes into their memory and their opinion of you like anything else, so a first
// accident is forgiven and the fifth is not. Plain arithmetic, no dice: the same walk gives the same bumps.
import { BY_ID, CAST } from './cast.js';
import { collide } from './city.js';
import { witness } from './mind.js';
import { remember } from './will.js';
import { WARDENS } from './law.js';
import { bumpWalker, R } from './walkers.js';
import { passing } from './halls.js';

export const ME = .45,
  THEM = .36,
  WALK = 2.7;

/** How each person takes being walked into, by temperament: [brush, bump, shove, knocked down, yet again]. */
export const REACT = {
  kind: [
    ['Oh! Sorry, my fault.', 'Oops, after you.'],
    ['Careful!', 'Steady there!'],
    ['Whoa! Easy!', 'Hey, mind me!'],
    ['Ow! Was that really needed?', 'I am down. Help me up, at least.'],
    ['You again? Do look where you are going.'],
  ],
  plain: [
    ['Excuse me.', 'Pardon.'],
    ['Excuse me!', 'Hey, careful!'],
    ['Watch where you are going!', 'Hey! What is your problem?'],
    ['Ow! You knocked me down!', 'What was that for?'],
    ['Not you again!', 'Again? Really?'],
  ],
  cold: [
    ['Mind yourself.', 'Do you mind?'],
    ['Watch where you are going.', 'Look where you walk.'],
    ['Do that again and see.', 'Hey! What is your problem?'],
    ['You will pay for that.', 'You knocked me flat. I will remember it.'],
    ['Not you again.', 'This is becoming a habit.'],
  ],
  warden: [
    ['Move along.', 'Mind the uniform.'],
    ['Steady! Watch it.', 'Careful with a warden.'],
    ['That is enough of that!', 'Back off, now!'],
    ['Assaulting a warden? Wrong move.', 'You put a warden on the ground.'],
    ['You again. I have my eye on you.'],
  ],
};
export const temperOf = (id) =>
  WARDENS.includes(id) ? 'warden' : BY_ID[id].warm >= .75 ? 'kind' : BY_ID[id].warm < .45 ? 'cold' : 'plain';
const LEVEL = ['brush', 'bump', 'shove', 'fall'];

/** The people near p, as rounds to walk round, and whether one is close ahead (time to slow to a walk). Not the one you are going to. */
export function around(game, p, x = 0, z = 0, goal = null) {
  const s = game.state,
    list = [];
  let close = false;
  for (const c of CAST) {
    const n = s.npcs[c.id];
    if (n.inside || n.riding || (goal && Math.abs(goal.x - n.x) + Math.abs(goal.z - n.z) < .3)) continue;
    const dx = n.x - p.x,
      dz = n.z - p.z,
      d = Math.hypot(dx, dz);
    if (d > 7) continue;
    list.push({ x: n.x, z: n.z, r: THEM + .1 });
    if (d < 2 && dx * x + dz * z > d * .7) close = true;
  }
  return { people: list, close };
}

/** Somebody who has waited for you in a doorway as long as they mean to. */
const shoving = (n) => n.barred >= 6 && !!n.path?.[0]?.garden;
/** One step: keep everyone apart and see who walked into whom. */
export function jostle(game, dt) {
  const s = game.state,
    p = s.player,
    out = [];
  for (const c of CAST) {
    const n = s.npcs[c.id];
    if (!n.inside && !n.riding && !passing(n)) out.push([c.id, n]);
  } /* in a narrow hall they squeeze past: pushed apart there, one of them came out through the wall */
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++) {
      // each other: the one walking gives way to the one standing
      const a = out[i][1],
        b = out[j][1],
        dx = b.x - a.x,
        dz = b.z - a.z,
        d = Math.hypot(dx, dz),
        min = THEM * 2;
      if (d >= min) continue;
      const nx = d > 1e-6 ? dx / d : 1,
        nz = d > 1e-6 ? dz / d : 0,
        over = min - d,
        wa = a.moving === b.moving ? .5 : a.moving ? 1 : 0;
      a.x -= nx * over * wa;
      a.z -= nz * over * wa;
      b.x += nx * over * (1 - wa);
      b.z += nz * over * (1 - wa);
      if (wa) collide(a, THEM);
      if (wa < 1) collide(b, THEM);
    }
  if (p.car || p.hidden || p.lv > 1.5) return;
  for (const n of [...Object.values(s.npcs), ...(s.walkers ?? [])]) {
    // in a doorway it is you who gives way: held off while they wait for you, moved to one side when they have waited long enough
    if (n.inside || n.riding || (!shoving(n) && !passing(n))) continue;
    const dx = p.x - n.x,
      dz = p.z - n.z,
      d = Math.hypot(dx, dz),
      over = ME + THEM - d;
    if (over <= 0) continue;
    if (!shoving(n)) {
      p.x += (d > 1e-6 ? dx / d : 1) * over;
      p.z += (d > 1e-6 ? dz / d : 0) * over;
    } else {
      const q = n.path[0],
        l = Math.hypot(q.x - n.x, q.z - n.z) || 1,
        sx = (q.z - n.z) / l,
        sz = -(q.x - n.x) / l,
        o = (dx * sx + dz * sz >= 0 ? 1 : -1) * Math.min(over, 2.2 * dt);
      p.x += sx * o;
      p.z += sz * o;
    }
    collide(p, ME);
  }
  for (const [id, n] of out) {
    if (shoving(n)) continue;
    const dx = n.x - p.x,
      dz = n.z - p.z,
      d = Math.hypot(dx, dz),
      min = ME + THEM;
    if (d >= min) continue;
    const nx = d > 1e-6 ? dx / d : Math.sin(p.a),
      nz = d > 1e-6 ? dz / d : Math.cos(p.a),
      over = min - d;
    const go = n.moving && !(n.down > 0) && !(n.reel?.t < n.reel?.len) ? WALK : 0,
      vx = Math.sin(n.a) * go,
      vz = Math.cos(n.a) * go;
    const close = (p.vx - vx) * nx + (p.vz - vz) * nz + (p.h > .25 && p.vy < 0 ? 2.5 : 0); // coming down on someone counts too
    const share = n.down > 0 ? 0 : .7;
    n.x += nx * over * share;
    n.z += nz * over * share;
    collide(n, THEM);
    p.x -= nx * over * (1 - share);
    p.z -= nz * over * (1 - share);
    collide(p, ME);
    if (close > 0) {
      const lose = close * (n.down > 0 ? 1 : .55);
      p.vx -= nx * lose;
      p.vz -= nz * lose;
    }
    if (n.down > 0 || (n.reel && n.reel.t < n.reel.len) || s.t - (n.bumpedAt ?? -99) < 1.2) continue;
    react(game, id, n, close, nx, nz);
  }
  for (const w of s.walkers ?? []) {
    // passers-by: solid too, and they take a bump their own way
    if (w.inside || shoving(w) || passing(w)) continue;
    const dx = w.x - p.x,
      dz = w.z - p.z,
      d = Math.hypot(dx, dz),
      min = ME + R;
    if (d >= min) continue;
    const nx = d > 1e-6 ? dx / d : Math.sin(p.a),
      nz = d > 1e-6 ? dz / d : Math.cos(p.a),
      over = min - d,
      go = w.moving ? w.pace : 0,
      close = (p.vx - Math.sin(w.a) * go) * nx + (p.vz - Math.cos(w.a) * go) * nz + (p.h > .25 && p.vy < 0 ? 2.5 : 0);
    const share = w.down > 0 ? 0 : .7;
    w.x += nx * over * share;
    w.z += nz * over * share;
    collide(w, R);
    p.x -= nx * over * (1 - share);
    p.z -= nz * over * (1 - share);
    collide(p, ME);
    if (close > 0) {
      const lose = close * (w.down > 0 ? 1 : .55);
      p.vx -= nx * lose;
      p.vz -= nz * lose;
    }
    if (!(w.down > 0) && !(w.reel && w.reel.t < w.reel.len)) bumpWalker(game, w, close, nx, nz);
  }
}

/** How hard you came at them decides what happens: a brush, a bump, a shove, or a fall. */
export function react(game, id, n, close, nx, nz) {
  const s = game.state,
    p = s.player,
    mind = s.minds[id];
  const level = close < 1.6 ? 0 : close < 4.4 ? 1 : close < 6 ? 2 : 3;
  n.bumpedAt = s.t;
  const log = (mind.bumps ??= { n: 0, t: -1e9 });
  if (s.t - log.t > 3 * game.HOUR) log.n = 0;
  if (level) {
    log.n++;
    log.t = s.t;
  } // it fades after a few hours
  const again = level > 0 && log.n >= 3,
    push = [0, .35, .9, 1.6][level];
  n.a = Math.atan2(-nx, -nz); // they turn to see who it was
  if (level === 3) {
    n.down = 3.2;
    n.fell = { x: nx * close, z: nz * close, t: s.t, how: 'push' };
    p.move = { kind: 'stumble', t: 0, len: .55 };
  } else if (level) n.reel = { t: 0, len: [0, .6, 1.1][level], x: nx * push, z: nz * push, kind: LEVEL[level] };
  else n.reel = { t: 0, len: .35, x: nx * .25, z: nz * .25, kind: 'brush' };
  n.chat = Math.max(n.chat, level ? .9 : 0);
  n.path = null;
  n.goal = null; // stop, look, and then pick up their way again
  if (level >= 1) {
    const cost = level === 1 ? (log.n >= 2 ? 1 : 0) : level === 2 ? (log.n >= 2 ? 4 : 2) : 9; // the first accident is forgiven
    mind.favour -= cost;
    if (level >= 2 || log.n >= 2) remember(s, id, level === 3 ? 'flat' : level === 2 ? 'shove' : 'bump');
    if (level === 3) witness(game, 'shove', p, { victim: id });
  }
  const lines = REACT[temperOf(id)],
    pick = again ? lines[4] : lines[level];
  game.emit('bumped', { id, level: LEVEL[level], again, say: pick[(log.n + id.length) % pick.length], x: nx, z: nz, v: close });
}

/** Push a stagger along and let it settle. Called from the people's update before they walk. */
export function reeling(n, dt) {
  const r = n.reel;
  if (!r || r.t >= r.len) return false;
  const k = (Math.min(dt, r.len - r.t) / r.len) * 2 * (1 - r.t / r.len);
  r.t += dt;
  n.x += r.x * k;
  n.z += r.z * k;
  collide(n, THEM);
  return true;
}
