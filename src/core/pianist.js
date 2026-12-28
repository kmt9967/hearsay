// Leo, who plays the piano in the lobby of the Grand from five in the evening until midnight. They walk in at the
// door, play the five tunes in turn or whichever you ask for, and go home. From that stool they hear what is said on the
// sofas: a tip on the lid, once an evening, gets you who has been talking the neighbours round against you.
import { CAST } from './cast.js';
import { ROOMS } from './rooms.js';
import { wayAbout, walk } from './shops.js';
import { BESIDE, playing, start, STOOL, TUNES, tuneOf } from './tunes.js';
import { hear } from './will.js';

export const LEO = 'leo',
  TIP = 2,
  HOURS_ON = [17, 24];
const NEAR = 30,
  REST = 4.5,
  PACE = 1.3,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  room = () => ROOMS.grand;
const about = (p) => p.room === 'grand' || (!p.room && !p.home && !(p.lv > 1.5) && dist(p, room().door) < NEAR);
const inner = (r) => ({ x: r.door.x, z: r.door.z - r.door.out * .85 }),
  outer = (r) => ({ x: r.door.x, z: r.door.z + r.door.out * 1.1 }),
  away = (r) => ({ x: r.door.x + 5, z: r.door.z + r.door.out * 1.6 });
/** The one at the piano, if somebody is: walking in, playing, or on the way out. */
export const pianist = (s) => (s.pianist && s.pianist.phase !== 'off' ? s.pianist : null);

/** Once a step. Only while you are in the lobby or near enough to hear it: the rest of the time there is nobody to play for. */
export function pianistStep(game, dt) {
  const s = game.state,
    p = s.player,
    r = room(),
    h = game.hour() % 24,
    mine = s.tune?.by === LEO;
  let L = s.pianist;
  if (!about(p)) {
    if (L) {
      s.pianist = null;
      if (mine) s.tune = null;
    }
    return;
  }
  const on = h >= HOURS_ON[0] && h < HOURS_ON[1] && !p.sitting?.piano;
  if (!L) {
    /* you come up to the place: whoever plays has been playing for a while, and is somewhere in the middle of a tune */
    if (!on) {
      s.pianist = { phase: 'off' };
      return;
    }
    s.pianist = { phase: 'at', pace: PACE, x: BESIDE.x, z: BESIDE.z, a: STOOL.a, n: Math.floor(s.t / 60), next: 0, asked: null };
    begin(game, s.pianist);
    s.tune.t0 -= tuneOf(s.tune.k).len * .4;
    return;
  }
  if (L.phase === 'off') {
    if (on) {
      const d = away(r);
      s.pianist = {
        phase: 'in',
        pace: PACE,
        x: d.x,
        z: d.z,
        a: 0,
        n: Math.floor(s.t / 60),
        next: 0,
        asked: null,
        path: [outer(r), inner(r), ...(wayAbout(r, inner(r), BESIDE) ?? []), { x: BESIDE.x, z: BESIDE.z }],
      };
    }
    return;
  }
  if (L.phase === 'in') {
    if (walk(p, L, L, dt, PACE)) Object.assign(L, { phase: 'at', path: null, a: STOOL.a, next: s.t + 3 });
    return;
  }
  if (L.phase === 'out') {
    if (walk(p, L, L, dt, PACE)) s.pianist = { phase: 'off' };
    return;
  }
  if (playing(s) && s.tune.by === LEO) {
    L.next = s.t + REST;
    return;
  }
  if (!on) {
    Object.assign(L, { phase: 'out', path: [...(wayAbout(r, L, inner(r)) ?? []), inner(r), outer(r), away(r)] });
    return;
  } /* the tune is always finished first */
  if (s.t >= L.next) begin(game, L);
}
function begin(game, L) {
  const k = L.asked ?? TUNES[L.n++ % TUNES.length].id;
  L.asked = null;
  start(game, 'grand', k, LEO);
}

const within = (p) => dist(p, BESIDE) < 1.5 || dist(p, STOOL) < 1.6;
export function pianistActions(game) {
  const s = game.state,
    p = s.player,
    L = pianist(s),
    out = [];
  if (p.room !== 'grand' || L?.phase !== 'at' || p.sitting || p.tray || !within(p)) return out;
  if (s.leoDay !== game.day()) out.push({ id: 'leo:tip', label: `Leave ${TIP} on the lid for Leo`, off: s.money < TIP });
  const now = playing(s);
  for (const t of TUNES)
    out.push(
      L.asked === t.id
        ? { id: `leo:${t.id}`, label: `“${t.name}” is next`, off: true }
        : now?.k === t.id
          ? { id: `leo:${t.id}`, label: `“${t.name}” is playing`, off: true }
          : { id: `leo:${t.id}`, label: `Ask for “${t.name}”` },
    );
  return out;
}
export function pianistAct(game, k) {
  const s = game.state,
    L = pianist(s);
  if (!L) return;
  if (k !== 'tip') {
    L.asked = k;
    game.emit('leo', { what: 'asked', n: L.n });
    return;
  }
  s.money -= TIP;
  s.leoDay = game.day();
  const m = CAST.map((c) => s.minds[c.id].smear)
    .filter((q) => q && s.t - q.t < 480 && !s.heard.includes(q.by))
    .sort((a, b) => b.t - a.t)[0];
  game.emit('leo', { what: m ? 'news' : game.talk() > .6 ? 'loud' : 'quiet', n: s.leoDay });
  if (m) hear(game, m.by, 'told');
}
