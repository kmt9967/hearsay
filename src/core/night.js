// Lantern Night. On the second evening the town gathers in the gardens, and anyone may take the step and speak.
// Nobody's speech is written in advance: whoever is surest it was you speaks against you, whoever likes you most
// speaks for you, and the step is free for you once. What it changes depends on who is standing there.
import { BY_ID, CAST, SUSPECTS } from './cast.js';
import { PLACES, blockRect } from './city.js';
import { LIKES_YOU } from './will.js';
import { NAMES, exclude, normal, opinion, persuade } from './mind.js';
import { trust } from './cast.js';
import { clamp, dist } from './rng.js';

export const NIGHT = { day: 2, from: 17.5, to: 22 };
const g = blockRect(...PLACES.lantern.at), HEARS = 15;
export const STEP_AT = { x: g.x0 + 16, z: g.z0 + 16 };
export const lanternNight = (hour, day) => day === NIGHT.day && hour >= NIGHT.from && hour < NIGHT.to;

/** Where somebody stands: two rows in a half circle, facing the step. Suspects keep their own appointments. */
const CROWD = CAST.filter((p) => !p.warden && !SUSPECTS.includes(p.id)).map((p) => p.id);
export function seat(id) {
  const i = CROWD.indexOf(id), row = i % 2, of = Math.ceil(CROWD.length / 2), k = Math.floor(i / 2), a = ((k + (row ? 0.5 : 0)) / (of - 1) - 0.5) * 2.3, r = 4.6 + row * 2;
  return { x: STEP_AT.x + Math.sin(a) * r, z: STEP_AT.z + Math.cos(a) * r };
}
export const comesToNight = (id) => CROWD.includes(id);

const listeners = (s, but) => CAST.map((p) => p.id).filter((id) => id !== but && !s.npcs[id].inside && dist(s.npcs[id], STEP_AT) < HEARS);
/** Runs `change` on everybody in earshot and tells the screen how the crowd took it. */
function address(game, by, text, change) {
  const s = game.state, heard = listeners(s, by), shifts = heard.map((id) => { const was = s.minds[id].guilt.player; change(id, s.minds[id]); return { id, shift: s.minds[id].guilt.player - was }; });
  for (const id of heard) { const n = s.npcs[id]; n.chat = Math.max(n.chat, 4); n.a = Math.atan2(STEP_AT.x - n.x, STEP_AT.z - n.z); }
  const sum = shifts.reduce((a, b) => a + b.shift, 0);
  shifts.sort((a, b) => Math.abs(b.shift) - Math.abs(a.shift));
  game.emit('speech', { by, text, heard: heard.length, shift: heard.length ? sum / heard.length : 0, loudest: shifts.slice(0, 3) });
  return { heard, sum };
}

function against(game, id) {
  const s = game.state, A = s.minds[id], worst = Object.values(A.beliefs).some((b) => !b.good && b.who === 'player');
  address(game, id, worst ? 'A stranger comes ashore, a ship burns, and I have seen how that stranger behaves. Do I need to say the name?' : 'Four nights before the fire we were a quiet town. Then somebody new stepped off the boat. I only ask you to think.',
    (l, m) => { const rate = 0.045 * trust(id, l) * (1 - 0.75 * m.firm); for (const n of NAMES) m.guilt[n] = m.guilt[n] * (1 - rate) + (n === 'player' ? rate : 0); m.guilt = normal(m.guilt); });
}
function inFavour(game, id) {
  const s = game.state, A = s.minds[id], top = NAMES.reduce((a, b) => (A.guilt[b] > A.guilt[a] ? b : a));
  address(game, id, top === 'player' || top === id ? 'I have had that newcomer in front of me, and I tell you there is no harm in them.' : `You are all looking at the wrong person. Ask ${BY_ID[top].name} where they were.`,
    (l, m) => { const rate = 0.16 * trust(id, l) * (1 - 0.6 * m.firm); for (const n of NAMES) m.guilt[n] += rate * (Math.min(A.guilt[n], n === 'player' ? m.guilt[n] : 1) - m.guilt[n]); m.guilt = normal(m.guilt); });
}

export function updateNight(game) {
  const s = game.state, h = game.hour(), day = game.day(); if (day !== NIGHT.day || h < NIGHT.from) return;
  const q = (s.night ??= { called: false, against: false, favour: false, spoke: null });
  if (h >= NIGHT.to) return;
  if (!q.called) { q.called = true; game.emit('gather'); }
  const here = () => listeners(s, null).filter((id) => !BY_ID[id].warden && s.npcs[id].chat <= 0);
  if (!q.against && h >= 20.4) {
    q.against = true;
    const id = here().filter((p) => s.minds[p].guilt.player > 0.3 && opinion(s, p) < LIKES_YOU).sort((a, b) => s.minds[b].guilt.player * (0.4 + BY_ID[b].talk) - s.minds[a].guilt.player * (0.4 + BY_ID[a].talk))[0];
    if (id) against(game, id);
  } else if (!q.favour && h >= 20.7) {
    q.favour = true;
    const id = here().filter((p) => opinion(s, p) >= LIKES_YOU && s.minds[p].guilt.player < 0.34).sort((a, b) => opinion(s, b) - opinion(s, a))[0];
    if (id) inFavour(game, id);
  }
}

/** What the player may say from the step. Once, so it is worth waiting until the right people are there. */
export function nightActions(game) {
  const s = game.state, you = s.player, h = game.hour(); if (!lanternNight(h, game.day()) || h < 19.5 || you.car || s.night?.spoke || dist(you, STEP_AT) > 3.2) return [];
  const n = listeners(s, null).length; if (n < 3) return [{ id: null, label: 'The step is free, but hardly anybody is here yet' }];
  const out = [{ id: 'speak:plea', label: `Tell all ${n} of them you did not do it` }];
  if (s.clues.length) out.unshift({ id: 'speak:proof', label: `Show all ${n} of them what you found` });
  return out;
}
export function speakUp(game, how) {
  const s = game.state; s.night.spoke = how; s.flags.spoke = 1;
  if (how === 'proof') address(game, 'player', `I did not burn the Marigold. ${BY_ID[s.culprit].name} did, and this is how I know.`, (l) => persuade(s, l, s.culprit, 0.22 + 0.12 * s.clues.length, 0.2));
  else address(game, 'player', 'I came here to start again. I did not burn your ship. Ask me anything you like.', (l) => { const o = opinion(s, l); if (o > -30) exclude(s, l, 'player', clamp(0.25 + o * 0.006, 0.05, 0.5)); else { const m = s.minds[l]; m.guilt.player += 0.03; m.guilt = normal(m.guilt); } });
}
