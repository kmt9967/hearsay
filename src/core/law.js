// Wardens. They are not told where you are. A warden acts only on what they saw, or on what
// somebody told them, and only when the person in front of them fits the story.
import { BY_ID, CAST } from './cast.js';
import { dist } from './rng.js';
import { collide, sees, DOORS, route } from './city.js';
import { pointsAtPlayer, witness } from './mind.js';
import { elbows, footwork } from './pursuit.js';
import { heldBack } from './sea.js';

export const WARDENS = CAST.filter((p) => p.warden).map((p) => p.id);

/** How strongly this person could connect you, as you look now, to something bad. */
export function heatOf(state, id, look) {
  let best = 0,
    cause = null;
  for (const [fid, b] of Object.entries(state.minds[id].beliefs)) {
    if (b.good || b.settled) continue;
    const v = b.conf * b.sev * pointsAtPlayer(b, look);
    if (v > best) {
      best = v;
      cause = fid;
    }
  }
  return { heat: best, cause };
}
const ARREST = 0.95;

export function updateLaw(game, dt) {
  const s = game.state,
    you = s.player,
    look = game.look(),
    { view } = game.weather();
  if (you.held || you.hidden || s.ended) {
    for (const id of WARDENS) s.npcs[id].chase = 0;
    return;
  }
  for (const id of WARDENS) {
    const w = s.npcs[id];
    if (w.inside) continue;
    const up =
        you.lv > 1.5 ||
        !!you.home ||
        (!!you.booth?.hide && you.booth.phase === 'in' && !you.booth.seen) /* behind a curtain (booths.js) */,
      d = dist(w, you),
      reach = (w.chase > 0 ? 42 : game.isNight() ? 18 : 28) * view,
      eye = d < reach && !up && sees(w, you);
    if (w.chase > 0) {
      if (eye) {
        w.chase = 9;
        w.last = { x: you.x, z: you.z };
      } else w.chase -= dt;
      const goal = eye ? you : w.last,
        gd = dist(w, goal);
      const speed = 5.5 * (you.car ? 1.5 : 1);
      if (!eye && gd > 2) {
        if (!w.path?.length) w.path = route(w, w.last);
      } else w.path = null;
      const next = w.path?.length ? w.path[0] : goal;
      if (w.path?.length && dist(w, next) < 1) w.path.shift();
      const aim = footwork(game, w, next),
        ad = dist(w, aim);
      if (ad > 0.3) {
        w.x += ((aim.x - w.x) / ad) * speed * dt;
        w.z += ((aim.z - w.z) / ad) * speed * dt;
        w.a = Math.atan2(aim.x - w.x, aim.z - w.z);
        collide(w, elbows(w));
      }
      w.moving = true;
      heldBack(game, id, w);
      const still = !you.car || Math.abs(game.car(you.car).v) < 2.5;
      if (d < 1.9 && still && !up && !you.swim) {
        caught(game, id);
        return;
      }
      if (w.chase <= 0) {
        w.chase = 0;
        w.path = null;
        w.goal = null;
        game.emit('lost', { id });
      }
    } else if (eye) {
      const { heat, cause } = heatOf(s, id, look);
      if (you.cargo?.hot && d < 9 && !s.facts[you.cargo.seen]) you.cargo.seen = witness(game, 'smuggle', you).fact.id;
      else if (heat > ARREST) {
        w.chase = 9;
        w.last = { x: you.x, z: you.z };
        w.cause = cause;
        w.path = null;
        game.emit('chase', { id, cause });
        if (!s.flags.fledAt || s.t - s.flags.fledAt > 60) s.flags.fledAt = s.t;
      }
    }
  }
}
export const chased = (state) => WARDENS.some((id) => state.npcs[id].chase > 0);

export function caught(game, id) {
  const s = game.state,
    you = s.player,
    w = s.npcs[id];
  const causes = Object.entries(s.minds[id].beliefs).filter(
    ([, b]) => !b.good && !b.settled && pointsAtPlayer(b, game.look()) > 0,
  );
  const fine = Math.min(s.money, 20 + causes.reduce((n, [, b]) => n + 25 * b.sev, 0));
  s.money -= fine;
  if (you.cargo?.hot) {
    you.cargo = null;
    game.jobs.fail('The wardens took the crate.');
  }
  // Paying the fine settles it with every warden; the neighbours go on talking.
  for (const [fid] of causes)
    for (const other of WARDENS) if (s.minds[other].beliefs[fid]) s.minds[other].beliefs[fid].settled = true;
  for (const other of WARDENS) {
    s.npcs[other].chase = 0;
    s.npcs[other].path = null;
  }
  if (you.car) {
    game.car(you.car).v = 0;
    game.car(you.car).loose = false;
    you.car = null;
  } // taken out of the car, not jumping from it
  Object.assign(you, {
    x: DOORS.warden.x,
    z: DOORS.warden.z,
    vx: 0,
    vz: 0,
    h: 0,
    vy: 0,
    lv: 0,
    move: null,
    board: null,
    sitting: null,
    room: null,
    approach: null,
    fuel: null,
    booth: null,
  }); /* whatever you were in the middle of is over */
  s.stats.arrests++;
  game.skip(2);
  game.emit('caught', { id, fine, causes: causes.map(([f]) => f) });
}

/** A civic-minded witness goes looking for a warden. */
export function wantsToReport(state, id) {
  const p = BY_ID[id];
  if (p.warden) return null;
  for (const [fid, b] of Object.entries(state.minds[id].beliefs)) {
    if (b.good || b.hushed || b.reported || b.sev < 2 || b.conf < 0.45) continue;
    if (b.pushed) return fid; // you would not pay for their silence
    if (p.civic * (b.src === 'saw' ? 1.5 : 0.7) > 0.42) return fid;
  }
  return null;
}
