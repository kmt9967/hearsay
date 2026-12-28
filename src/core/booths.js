// The changing booths in the two clothes shops: a stall with a curtain, a mirror and a hook. You step in, turn round, and
// the curtain is drawn while you change (ui/shop.js, render/booths.js). Customers use them too. And with the wardens after
// you but nobody of them looking, you can slip into one and draw the curtain until they have gone by.
import { ROOMS } from './rooms.js';
import { sees } from './city.js';
import { WARDENS, chased } from './law.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  PACE = 1.35,
  OPEN = .45;
const inUse = (s, r, n) => (s.walkers ?? []).some((w) => w.shop && !w.shop.hid && w.shop.room === r.id && w.shop.to?.booth === n);
/** The booth nearest you that is free, close enough to step into. */
const free = (s, r) =>
  r.booths
    ?.filter((b) => dist(s.player, b.front) < 1.9 && !inUse(s, r, b.booth))
    .sort((a, b) => dist(s.player, a.front) - dist(s.player, b.front))[0];
/** A warden who is after you has you in sight. */
const spotted = (s, p) =>
  WARDENS.some((id) => {
    const w = s.npcs[id];
    return w.chase > 0 && !w.inside && dist(w, p) < 42 && sees(w, p);
  });
export function boothActions(game) {
  const s = game.state,
    p = s.player,
    r = p.room && ROOMS[p.room],
    out = [];
  if (!r?.booths || p.car || p.sitting || p.tray) return out;
  if (p.booth) {
    if (p.booth.phase === 'in') {
      if (p.booth.hide) out.push({ id: 'booth:out', label: 'Come out' });
      else out.push({ id: 'booth:look', label: 'Try something on' });
    }
    return out;
  }
  const b = free(s, r);
  if (!b) return out;
  if (chased(s)) {
    if (!spotted(s, p)) out.push({ id: `booth:hide:${b.booth}`, label: 'Hide behind the curtain' });
    return out;
  }
  const there = !!game.server(r.id);
  out.push({
    id: `booth:try:${b.booth}`,
    label: there ? 'Try clothes on in the changing booth' : 'Nobody is serving',
    off: !there,
  });
  return out;
}
export function boothDo(game, arg, n) {
  const p = game.state.player;
  if (arg === 'out') {
    p.booth.phase = 'out';
    p.booth.t = 0;
    game.emit('curtain', { open: true });
    return;
  }
  if (arg === 'look') {
    game.emit('shop', { kind: 'booth', room: p.room });
    return;
  }
  p.booth = { room: p.room, n: +n, phase: 'go', t: 0, hide: arg === 'hide' };
  p.vx = p.vz = 0;
}
/** Your step while you are in one or on the way in. True while it has you. */
export function boothStep(game, dt, input) {
  const s = game.state,
    p = s.player,
    B = p.booth,
    b = ROOMS[B.room]?.booths?.[B.n];
  if (!b || p.room !== B.room) {
    p.booth = null;
    return false;
  }
  B.t += dt;
  p.vx = p.vz = 0;
  if (B.phase === 'go') {
    const f = (b.front.x - b.x) * (p.x - b.x) + (b.front.z - b.z) * (p.z - b.z),
      L = dist(b, b.front),
      line = Math.abs((p.x - b.x) * (b.front.z - b.z) - (p.z - b.z) * (b.front.x - b.x)) / L,
      to = !B.lined && (line > .12 || f > L * L) && f > 0 ? b.front : ((B.lined = true), b),
      dx = to.x - p.x,
      dz = to.z - p.z,
      d = Math.hypot(dx, dz),
      step = PACE * dt;
    if (B.t > 8) {
      p.booth = null;
      return false;
    }
    if (d > step) {
      p.x += (dx / d) * step;
      p.z += (dz / d) * step;
      p.vx = (dx / d) * PACE;
      p.vz = (dz / d) * PACE;
      p.a += Math.atan2(Math.sin(Math.atan2(dx, dz) - p.a), Math.cos(Math.atan2(dx, dz) - p.a)) * Math.min(1, dt * 9);
      return true;
    }
    p.x = to.x;
    p.z = to.z;
    if (to === b) {
      B.phase = 'turn';
      B.t = 0;
    } else B.lined = true;
    return true;
  }
  if (B.phase === 'turn') {
    p.a += Math.atan2(Math.sin(b.a - p.a), Math.cos(b.a - p.a)) * Math.min(1, dt * 7);
    if (B.t < .6) return true;
    p.a = b.a;
    B.phase = 'in';
    B.t = 0;
    if (B.hide) {
      B.seen = spotted(s, p);
      game.emit('behind', { seen: B.seen });
      game.emit('curtain', { open: false });
    } else game.emit('shop', { kind: 'booth', room: p.room });
    return true;
  }
  if (B.phase === 'out') {
    if (B.t < OPEN) return true;
    p.booth = null;
    return false;
  }
  if (!(input.x || input.z || input.jump)) return true;
  if (B.hide) {
    boothDo(game, 'out');
    return true;
  }
  p.booth = null;
  return false;
}
/** Whether the curtain of a booth ought to be drawn just now: you hiding, or a customer changing. (While you try things on it is up to the screen.) */
export function drawn(s, r, n) {
  const B = s.player.booth;
  if (B?.room === r.id && B.n === n) return !!B.hide && B.phase === 'in';
  return (s.walkers ?? []).some(
    (w) =>
      w.shop &&
      !w.shop.hid &&
      w.shop.room === r.id &&
      w.shop.phase === 'at' &&
      w.shop.to?.booth === n &&
      w.shop.t > .5 &&
      w.shop.t < CHANGE - .8,
  );
}
/** How long a customer takes in there. */
export const CHANGE = 9;
