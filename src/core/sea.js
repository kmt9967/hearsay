// What the town makes of somebody in the sea with all their clothes on. Whoever sees you swim says so, stares, remembers it and
// brings it up later; come out dripping and stand next to somebody, and they mention that too. Wardens will not swim after you:
// they wade in to the chest and wait. The water itself is in bay.js, how you move in it in body.js.
import { CAST } from './cast.js';
import { depthAt } from './bay.js';
import { sees } from './city.js';
import { temperOf } from './crowd.js';
import { remember } from './will.js';

/** Seeing you out there: on an ordinary day, and in a heavy sea. */
export const SWIMMING = {
  kind: ['Look at you! In with all your clothes on!', 'Come back in! It is far too rough!'],
  plain: ['Are you swimming in your coat?', 'Get out of there! Look at those waves!'],
  cold: ['Some people have no sense at all.', 'Only a fool goes in on a day like this.'],
  warden: ['That is not a bathing costume.', 'Out of the water! Now!'],
};
/** Standing next to you afterwards. */
export const DRIPPING = {
  kind: 'You are wet through! You will catch your death.',
  plain: 'You are dripping on my shoes.',
  cold: 'Stand over there. You smell of the sea.',
  warden: 'You are dripping. I will not ask.',
};
/** A warden at the water's edge, with you out of reach. */
export const WAITING = 'Come out of there! I can wait.';
export const ROUGH = .55,
  WADE = .95,
  AFTER = 70,
  AGAIN = 240;

/** Nobody else swims, so nobody else goes out of their depth, whatever they are running from. */
export const KNEE = .55;
function ashore(s) {
  for (const [list, deep] of [
    [Object.values(s.npcs), WADE],
    [s.walkers ?? [], KNEE],
  ])
    for (const w of list)
      if (w.z > 296 && !w.inside) {
        const over = depthAt(w.x, w.z) - deep;
        if (over > 0) w.z -= over / .0957;
      }
}

const about = (n) => !n.inside && !n.riding && !(n.down > 0);
export function seaStep(game, dt) {
  const s = game.state,
    p = s.player;
  ashore(s);
  if (p.car || p.hidden) return;
  if (p.swim) seen(game, dt);
  else p.swam = 0;
  if (
    !p.swim &&
    p.seaAt !== undefined &&
    s.t - p.seaAt < AFTER &&
    !p.room &&
    !(depthAt(p.x, p.z) > .1) &&
    (p.drippedAt ?? -1e9) < p.seaAt - 1 &&
    p.soakedAt >= p.seaAt - 3
  ) {
    const near = CAST.map((c) => c.id).filter(
      (id) => about(s.npcs[id]) && !(s.npcs[id].chase > 0) && Math.hypot(s.npcs[id].x - p.x, s.npcs[id].z - p.z) < 3.4,
    )[0];
    if (near) {
      p.drippedAt = s.t;
      const n = s.npcs[near];
      n.a = Math.atan2(p.x - n.x, p.z - n.z);
      n.chat = Math.max(n.chat ?? 0, 1.2);
      game.emit('dripping', { id: near, say: DRIPPING[temperOf(near)] });
    }
  }
}
/** Once you have been at it for a few seconds: everybody in sight on the beach has seen it, and the nearest says so. Half a day later it is news again. */
function seen(game, dt) {
  const s = game.state,
    p = s.player;
  p.swam = (p.swam ?? 0) + dt;
  if (p.swam < 3 || s.t - (s.flags.swamAt ?? -1e9) < AGAIN) return;
  const w = game.weather(),
    far = (game.isNight() ? 22 : 48) * w.view,
    rough = (w.sea ?? 0) > ROUGH ? 1 : 0,
    d = (n) => Math.hypot(n.x - p.x, n.z - p.z);
  let one = null;
  for (const { id } of CAST) {
    const n = s.npcs[id];
    if (!about(n) || n.chase > 0 || d(n) > far || !sees(n, p)) continue;
    remember(s, id, 'swim');
    if (temperOf(id) === 'kind') s.minds[id].favour += 1;
    if (!one || d(n) < d(s.npcs[one])) one = id;
  }
  const by = (s.walkers ?? [])
    .filter((q) => !q.inside && !q.drive && !q.ride && !(q.down > 0) && !(q.flee > 0) && d(q) < far && sees(q, p))
    .sort((a, b) => d(a) - d(b));
  for (const q of by.slice(0, 4)) {
    q.from = { x: p.x, z: p.z };
    q.stare = 3.5;
    q.a = Math.atan2(p.x - q.x, p.z - q.z);
  }
  if (!one && !by.length) return;
  s.flags.swamAt = s.t;
  if (one) {
    const n = s.npcs[one];
    n.a = Math.atan2(p.x - n.x, p.z - n.z);
    n.chat = Math.max(n.chat ?? 0, 2);
    game.emit('swimSeen', { id: one, say: SWIMMING[temperOf(one)][rough] });
  } else game.emit('walkerSwim', { id: by[0].id, rough: !!rough });
}

/** A warden after you wades in as far as the chest, stands there, and tells you so. */
export function heldBack(game, id, w) {
  const over = depthAt(w.x, w.z) - WADE;
  if (over <= 0) return false;
  w.z -= over / .0957;
  w.moving = false;
  if (game.state.t - (w.called ?? -99) > 9) {
    w.called = game.state.t;
    game.emit('waiting', { id, say: WAITING });
  }
  return true;
}
