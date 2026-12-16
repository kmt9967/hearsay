// Daily life: where people want to be, how they walk there, and who they stop to talk to.
import { BY_ID, CAST } from './cast.js';
import { DOORS, route } from './city.js';
import { dist } from './rng.js';
import { gossip } from './mind.js';
import { wantsToReport, WARDENS } from './law.js';
import { errandPlace, tryErrand } from './will.js';
import { STEP_AT, comesToNight, lanternNight, seat } from './night.js';

const OUTDOOR = new Set(['market', 'lantern', 'wreck', 'ferry', 'cafe', 'bar']);
const WALK = 2.7;
const ERRANDS = ['chapel', 'wreck', 'lantern', 'works', 'ferry'];   // where suspects slip off to in the evening

/** The place this person means to be at, and whether they go inside when they get there. */
export function plan(id, hour, day) {
  const p = BY_ID[id];
  if (p.warden) {
    const on = id === 'w1' || id === 'w2' ? hour >= 6 && hour < 22 : hour >= 12 || hour < 4;
    return on ? { place: p.beat[Math.floor(hour / 2 + day) % p.beat.length], inside: false } : { place: 'warden', inside: true };
  }
  if (hour >= 22.5 || hour < 6.5) return { place: p.home, inside: true };
  if (lanternNight(hour, day) && comesToNight(id)) return { place: 'lantern', crowd: true, inside: false };
  if (hour < 8) return { place: 'cafe', inside: false };
  if (hour < 12) return { place: p.work, inside: !OUTDOOR.has(p.work) && (hour * 2 + id.length) % 5 < 2 };
  if (hour < 14) return { place: (id.length + day) % 2 ? 'market' : p.haunt, inside: false };
  if (hour < 17.5) return { place: p.work, inside: !OUTDOOR.has(p.work) && (hour * 2 + id.length) % 5 < 2 };
  if (p.suspect && hour >= 19 && hour < 21) return { place: ERRANDS[(id.length * 3 + day) % ERRANDS.length], inside: false };
  return { place: p.haunt, inside: false };
}

export function newPeople(rng) {
  const out = {};
  for (const p of CAST) {
    const at = plan(p.id, 8, 1), d = DOORS[at.place];
    out[p.id] = { x: d.x + rng.range(-5, 5), z: d.z + rng.range(-0.4, 0.4), a: rng.range(0, 6), goal: null, path: null, inside: at.inside, moving: false, chat: 0, rest: rng.range(0, 4), alarm: 0, chase: 0, down: 0 };
  }
  return out;
}

export function updatePeople(game, dt) {
  const s = game.state, hour = game.hour(), day = game.day();
  for (const p of CAST) {
    const n = s.npcs[p.id];
    n.moving = false;
    if (n.riding || n.chase > 0) continue;
    if (n.down > 0) { n.down -= dt; continue; }
    if (n.alarm > 0) n.alarm -= dt;
    n.rest -= dt;
    if (n.chat > 0) { n.chat -= dt; continue; }
    if (game.talkingTo === p.id) continue;

    let want = plan(p.id, hour, day);
    const report = wantsToReport(s, p.id), errand = report ? null : errandPlace(game, p.id);
    if (errand) { if (tryErrand(game, p.id)) continue; want = errand; }
    if (report) {
      const out = WARDENS.filter((w) => !s.npcs[w].inside).sort((a, b) => dist(n, s.npcs[a]) - dist(n, s.npcs[b]))[0];
      if (out && dist(n, s.npcs[out]) < 4) {
        const b = s.minds[p.id].beliefs[report], old = s.minds[out].beliefs[report];
        b.reported = true;
        s.minds[out].beliefs[report] = { ...b, conf: Math.max(old?.conf ?? 0, b.conf * 0.95), src: p.id, hops: b.hops + 1, settled: old?.settled };
        n.chat = s.npcs[out].chat = 3; n.goal = null;
        game.emit('report', { id: p.id, to: out, fact: report });
        continue;
      }
      want = { place: out && !n.inside ? `@${out}` : 'warden', inside: false };
    }
    const goal = want.crowd ? '#night' : want.place;
    if (n.goal !== goal || (want.place[0] === '@' && n.rest < 0)) {
      if (n.inside) n.inside = false;
      const who = want.place[0] === '@' && want.place.slice(1), to = who ? (who === 'player' ? s.player : s.npcs[who]) : want.crowd ? seat(p.id) : DOORS[want.place];
      const spread = want.place[0] === '@' || want.crowd ? 0 : ((p.id.charCodeAt(0) * 7 + p.id.charCodeAt(1) * 3) % 11 - 5) * 1.15;
      n.path = route(n, { x: to.x + spread, z: to.z });
      n.goal = goal; n.rest = errand?.place === '@player' ? 0.6 : 3;
    }
    if (n.path?.length) {
      const q = n.path[0], d = dist(n, q), step = WALK * (errand?.place === '@player' || want.crowd ? 1.6 : report || errand ? 1.4 : 1) * dt;
      n.moving = true;
      n.a = Math.atan2(q.x - n.x, q.z - n.z);
      if (d <= step) { n.x = q.x; n.z = q.z; n.path.shift(); if (!n.path.length) { n.path = null; n.inside = want.inside; } }
      else { n.x += (q.x - n.x) / d * step; n.z += (q.z - n.z) / d * step; }
    } else { n.inside = want.inside; if (want.crowd) n.a = Math.atan2(STEP_AT.x - n.x, STEP_AT.z - n.z); }
  }
  // People who meet, talk. One pass every half second is plenty.
  s.gossipClock -= dt;
  if (s.gossipClock > 0) return;
  s.gossipClock = 0.5;
  const out = CAST.map((p) => p.id).filter((id) => { const n = s.npcs[id]; return !n.inside && !n.riding && n.chat <= 0 && n.chase <= 0 && n.down <= 0 && !(n.goal === '#night' && n.path); });   // nobody stops to talk on the way to the gardens
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const a = s.npcs[out[i]], b = s.npcs[out[j]];
    if (a.chat > 0 || b.chat > 0 || dist(a, b) > 3.4) continue;
    const key = `${out[i]}:${out[j]}`;
    if (s.t - (s.met2[key] ?? -99) < 25) continue;
    if (!game.rng.chance((0.2 + 0.3 * (BY_ID[out[i]].talk + BY_ID[out[j]].talk)) * (a.goal === '#night' && b.goal === '#night' ? 0.35 : 1))) { s.met2[key] = s.t - 18; continue; }
    s.met2[key] = s.t;
    a.chat = b.chat = 2.6;
    a.a = Math.atan2(b.x - a.x, b.z - a.z); b.a = a.a + Math.PI;
    if (game.rng.chance(BY_ID[out[i]].talk + 0.15)) gossip(game, out[i], out[j]);
    if (game.rng.chance(BY_ID[out[j]].talk + 0.15)) gossip(game, out[j], out[i]);
  }
}
