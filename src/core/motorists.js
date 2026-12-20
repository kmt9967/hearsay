// Drivers you pull out of their cars. Taking a car that somebody is sitting in: you open their door, they are hauled out
// and land on the street (no harm beyond their pride), and you get in. What they do then is their own: some shout after
// you, some back away, some walk straight to the nearest warden and describe you, coat and hat, as they saw you.
// Everything here is decided by traffic's own dice (roads.js), never the story's, so the town's secrets play out the same.
import { dice } from './roads.js';
import { collide, groundAt } from './city.js';
import { KINDS } from './mind.js';
import { WARDENS } from './law.js';
import { HANDLING, kindOf } from './fleet.js';

export const VOICES = ['s1', 's2', 's3', 's4'];
export const MOODS = ['shout', 'flee', 'report'];
const WALK = 1.45,
  RUN = 4.2,
  PULL = 1.5; // how long the hauling-out takes, after the door is open
export const PULL_TIME = PULL;

/** Somebody is pulled out of car `t` (still a traffic car) by its `side` door. Returns the new motorist. */
export function pullOut(game, t, side, fact) {
  const s = game.state,
    p = s.player,
    n = (s.nextMotorist = (s.nextMotorist ?? 0) + 1),
    k = +t.id.slice(1) || 0,
    kind = kindOf(t);
  const big = ['pickup', 'boxtruck', 'scout', 'muscle'].includes(kind),
    r = dice(n, k, Math.floor(s.t));
  const mood = big && r < .5 ? 'shout' : MOODS[Math.floor(dice(n, k, 3) * 3)]; // a pickup driver is likelier to stand his ground
  const H = HANDLING[kind] ?? HANDLING.saloon,
    w = H.width / 2 + .8,
    /* out past the door, and back along the car: clear of you at the door */ sx = Math.cos(t.a) * side,
    sz = -Math.sin(t.a) * side;
  const m = {
    id: `m${n}`,
    voice: VOICES[Math.floor(dice(n, k, 5) * VOICES.length)],
    mood,
    look: Math.floor(dice(n, k, 7) * 997),
    kind,
    car: null,
    side,
    x: t.x + sx * w - Math.sin(t.a) * 1.3,
    z: t.z + sz * w - Math.cos(t.a) * 1.3,
    a: t.a + (side * Math.PI) / 2,
    seat: { x: t.x, z: t.z, a: t.a },
    phase: 'wait',
    t: 0,
    down: 0,
    fact,
    saw: { coat: p.coat, hat: p.hat ?? null },
    vx: 0,
    vz: 0,
  };
  collide(m, .35, groundAt(m.x, m.z) + .25);
  (s.motorists ??= []).push(m);
  return m; // a lamp post or a wall where they would land: beside it instead
}

/** A frame of every motorist: hauled out, on the ground, then their own way of taking it. */
export function updateMotorists(game, dt) {
  const s = game.state,
    you = s.player,
    list = s.motorists;
  if (!list?.length) return;
  for (const m of [...list]) {
    m.t += dt;
    if (m.phase === 'wait') {
      const b = you.board;
      if (!b || b.car !== m.car || b.t >= b.walk + .15) {
        m.phase = 'pulled';
        m.t = 0;
        game.emit('hauled', { id: m.id, voice: m.voice });
      }
      continue;
    }
    if (m.phase === 'pulled') {
      if (m.t >= PULL) {
        m.phase = 'down';
        m.t = 0;
        m.down = 1.2;
        m.fell = { x: Math.sin(m.a) * 1.4, z: Math.cos(m.a) * 1.4, how: 'push' };
      }
      continue;
    }
    if (m.phase === 'down') {
      m.down -= dt;
      if (m.down <= 0) {
        m.down = 0;
        m.fell = null;
        m.phase = m.mood;
        m.t = 0;
        game.emit('motorist', { id: m.id, voice: m.voice, mood: m.mood, x: m.x, z: m.z });
      }
      continue;
    }
    let to = null,
      speed = WALK;
    if (m.phase === 'shout') {
      if (m.t < 3.2) {
        m.a = Math.atan2(you.x - m.x, you.z - m.z);
        m.vx = m.vz = 0;
        continue;
      }
      m.phase = 'away';
      m.t = 0;
    }
    if (m.phase === 'flee') {
      const d = Math.hypot(m.x - you.x, m.z - you.z) || 1;
      to = { x: m.x + ((m.x - you.x) / d) * 10, z: m.z + ((m.z - you.z) / d) * 10 };
      speed = RUN;
      if (m.t > 5) {
        m.phase = 'away';
        m.t = 0;
      }
    }
    if (m.phase === 'report') {
      const w = WARDENS.map((id) => s.npcs[id])
        .filter((n) => n && !n.inside && !n.riding)
        .sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0];
      const id = w && WARDENS.find((x) => s.npcs[x] === w);
      if (!w || m.t > 45) {
        m.phase = 'away';
        m.t = 0;
      } else if (Math.hypot(w.x - m.x, w.z - m.z) < 2.6) {
        tell(game, m, id);
        m.phase = 'away';
        m.t = 0;
        continue;
      } else to = w;
    }
    if (m.phase === 'away') {
      if (m.t > 25 || (m.t > 8 && Math.hypot(m.x - you.x, m.z - you.z) > 60)) {
        list.splice(list.indexOf(m), 1);
        continue;
      }
      to = m.off ??= { x: m.x + Math.sin(m.a) * 80, z: m.z + Math.cos(m.a) * 80 };
    }
    if (to) {
      const dx = to.x - m.x,
        dz = to.z - m.z,
        d = Math.hypot(dx, dz) || 1,
        st = Math.min(d, speed * dt),
        was = { x: m.x, z: m.z };
      m.x += (dx / d) * st;
      m.z += (dz / d) * st;
      collide(m, .35, groundAt(m.x, m.z) + .25);
      m.a = Math.atan2(dx, dz);
      m.vx = (m.x - was.x) / dt;
      m.vz = (m.z - was.z) / dt;
      if (Math.hypot(m.x - was.x, m.z - was.z) < st * .2) m.off = { x: m.x + Math.cos(m.a) * 40, z: m.z - Math.sin(m.a) * 40 }; // a wall in the way: turn along it
    }
  }
}

/** The motorist tells a warden what happened, and what the thief looked like: as good as seeing it, one step removed. */
function tell(game, m, warden) {
  const s = game.state,
    mind = s.minds[warden],
    f = s.facts[m.fact];
  if (!mind || !f) return;
  const old = mind.beliefs[m.fact],
    k = KINDS.theft;
  mind.beliefs[m.fact] = {
    kind: 'theft',
    sev: k.sev,
    good: k.good,
    conf: Math.max(old?.conf ?? 0, .85),
    t: s.t,
    src: 'driver',
    hops: 1,
    who: old?.who ?? null,
    coat: m.saw.coat,
    hat: m.saw.hat,
    paint: null,
    settled: old?.settled,
  };
  game.emit('motoristReport', { id: m.id, voice: m.voice, to: warden, fact: m.fact });
}
