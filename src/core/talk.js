// Conversation: what you may say to somebody, and what it does. Words come from lines.js.
import { BY_ID, SUSPECTS } from './cast.js';
import { DOORS } from './city.js';
import { KINDS, exclude, opinion, persuade, pointsAtPlayer, witness } from './mind.js';
import { clamp, dist } from './rng.js';
import { CLUES, clueText, MOTIVE } from './case.js';

export function tone(state, id) { const o = opinion(state, id); return o >= 22 ? 'warm' : o <= -18 ? 'cold' : 'plain'; }

/** How one person would put a belief into words. */
export function retell(id, b) {
  const who = b.who === 'player' ? 'you' : b.paint ? `somebody in a ${b.paint} car` : `somebody in a ${b.coat} coat`;
  const src = b.src === 'saw' ? 'I saw it myself' : b.src === 'player' ? 'you told me' : `${BY_ID[b.src].name} told me`;
  const size = b.sev >= 4 ? ' It was the worst thing I ever heard of.' : '';
  const t = KINDS[b.kind].text, text = who === 'you' ? t.replace(/^is /, 'are ').replace('was ', 'were ').replace('their', 'your').replace('theirs', 'yours') : t;
  return `${src}: ${who} ${text}.${size}`;
}
export const worstAbout = (state, id, look) => Object.entries(state.minds[id].beliefs)
  .filter(([, b]) => !b.good && !b.hushed && !b.settled && pointsAtPlayer(b, look) > 0).sort((a, b) => b[1].conf * b[1].sev - a[1].conf * a[1].sev)[0] ?? null;

export function options(game, id) {
  const s = game.state, p = BY_ID[id], m = s.minds[id], o = opinion(s, id), out = [];
  out.push({ id: 'ask', label: 'What are people saying?' });
  if (!p.warden) for (const c of s.clues) if (id !== s.culprit && !m.shown.includes(c)) out.push({ id: `show:${c}`, label: `Show: ${CLUES[c].name}` });
  if (!p.warden) for (const a of s.alibis) if (!m.shown.includes(`alibi:${a}`) && id !== a) out.push({ id: `alibi:${a}`, label: `Rule out ${BY_ID[a].name}` });
  const bad = worstAbout(s, id, game.look());
  if (bad && !p.warden) { const cost = 20 + 20 * bad[1].sev; out.push({ id: 'hush', label: `Pay for silence (${cost})`, off: s.money < cost }); }
  if (id === 'ivo' && !s.clues.includes('witness')) {
    out.push({ id: 'ivo', label: game.case.ivoWillTalk() ? 'Tell me what you saw that night.' : 'You were aboard. (He does not trust you yet.)', off: !game.case.ivoWillTalk() });
  }
  if (id === 'odile' && s.npcs.odile.goal === 'cafe' && s.t - (s.flags.round ?? -999) > 240) out.push({ id: 'round', label: 'Buy a round for everyone here (30)', off: s.money < 30 });
  if (id === 'juno' && !s.flags.story) out.push({ id: 'story', label: 'Pay for a fair story in the Bell (90)', off: s.money < 90 || o < 0 });
  if (!p.warden && !s.flags[`gift${id}`]) out.push({ id: 'gift', label: 'A small gift (15)', off: s.money < 15 });
  if (!p.warden && s.flags[`drink${id}`] !== game.day() && near(game, id)) out.push({ id: 'drink', label: 'Buy them a drink (10)', off: s.money < 10 });
  if (!p.warden && s.t - (s.flags[`lie${id}`] ?? -999) > 160) out.push({ id: 'rumour', label: 'Start a rumour...' });
  out.push({ id: 'bye', label: 'Goodbye.' });
  return out;
}
const near = (game, id) => ['bar', 'cafe', 'market'].some((k) => dist(game.state.npcs[id], DOORS[k]) < 12);
export const rumourTargets = (id) => SUSPECTS.filter((x) => x !== id);

/** Carries out a choice. Returns { text, done?, mood? } for the screen. */
export function choose(game, id, choice) {
  const s = game.state, p = BY_ID[id], m = s.minds[id], rng = game.rng;
  const [verb, arg] = choice.split(':');
  const look = game.look();
  if (verb === 'ask') {
    const best = Object.values(m.beliefs).filter((b) => !b.hushed).sort((a, b) => b.conf * b.sev * (b.t + 400) - a.conf * a.sev * (a.t + 400))[0];
    const g = m.guilt, top = Object.keys(g).sort((a, b) => g[b] - g[a])[0];
    const fire = top === 'player' ? (g.player > 0.5 ? 'And the fire? Everyone says it was you. So do I.' : 'About the fire, I lean towards you. I could be wrong.')
      : `If you ask me about the fire, I say ${top === id ? 'nothing at all' : BY_ID[top].name}.`;
    return { text: `${best ? retell(id, best) : 'Nothing new under the lamps.'} ${fire}` };
  }
  if (verb === 'show') {
    const strength = 0.34;
    const moved = persuade(s, id, s.culprit, strength, 0.25);
    m.shown.push(arg);
    m.favour += 3;
    game.emit('shown', { id, clue: arg, moved });
    return { text: `${clueText(s, arg)} ${moved > 0.28 ? `"${BY_ID[s.culprit].name}... I would never have thought it."` : moved > 0.16 ? '"That does look bad for them."' : '"Hm. It is something. Not enough."'}`, mood: 'good' };
  }
  if (verb === 'alibi') { exclude(s, id, arg, 0.8); m.shown.push(`alibi:${arg}`); m.favour += 1; return { text: `"At cards all night? Then it was not ${BY_ID[arg].name}. Fair enough."` }; }
  if (verb === 'hush') {
    const bad = worstAbout(s, id, look); if (!bad) return { text: '"Hush about what?"' };
    const cost = 20 + 20 * bad[1].sev; if (s.money < cost) return { text: '"Come back with money."' };
    if (p.civic > 0.65) { m.favour -= 10; return { text: '"Put that away. I am not for sale."', mood: 'bad' }; }
    s.money -= cost; bad[1].hushed = true; m.favour += 2;
    return { text: '"I saw nothing. I hear nothing. Good evening."', mood: 'good' };
  }
  if (verb === 'ivo') { if (!game.case.ivoWillTalk()) return { text: '"I was asleep below. That is all."' }; game.case.find('witness'); return { text: `"${clueText(s, 'witness')} ${MOTIVE[s.culprit].why}" He looks over his shoulder.`, mood: 'good' }; }
  if (verb === 'round') { s.money -= 30; s.flags.round = s.t; const { seenBy } = witness(game, 'round', s.player); for (const w of seenBy) s.minds[w].favour += 5; return { text: `The whole café raises a glass. ${seenBy.length} people will remember it.`, mood: 'good' }; }
  if (verb === 'story') {
    s.money -= 90; s.flags.story = s.t; const { fact } = witness(game, 'story', s.player);
    for (const q of Object.keys(s.minds)) { s.minds[q].beliefs[fact.id] = { kind: 'story', sev: 2, good: true, conf: 0.6, t: s.t, src: 'juno', hops: 1, who: 'player', coat: null, paint: null }; s.minds[q].guilt.player *= 0.85; }
    return { text: '"Morning edition. I print what I can prove, and I can prove you work hard."', mood: 'good' };
  }
  if (verb === 'gift') { s.money -= 15; s.flags[`gift${id}`] = 1; const v = Math.round(8 + 10 * p.warm); m.favour += v; return { text: '"For me? Well. That was kind."', mood: 'good' }; }
  if (verb === 'drink') { s.money -= 10; s.flags[`drink${id}`] = game.day(); m.favour += 5 + Math.round(6 * p.warm); return { text: '"To the Marigold, then. And whoever is left."', mood: 'good' }; }
  if (verb === 'rumour') {
    if (!arg) return { text: 'Who do you point the finger at?', rumour: rumourTargets(id) };
    s.flags[`lie${id}`] = s.t; s.stats.rumours++;
    const doubt = clamp(p.sharp * 0.75 - opinion(s, id) / 130 + (p.ties.includes(arg) ? 0.3 : 0), 0.05, 0.9);
    if (rng.chance(doubt)) {
      m.favour -= 14;
      const f = witness(game, 'lie', s.player).fact;
      m.beliefs[f.id] = { kind: 'lie', sev: 2, good: false, conf: 0.9, t: s.t, src: 'saw', hops: 0, who: 'player', coat: null, paint: null };
      return { text: `"${BY_ID[arg].name}? Now you are just inventing things. I will remember this."`, mood: 'bad' };
    }
    persuade(s, id, arg, 0.2);
    return { text: `"${BY_ID[arg].name}, you say... I never did like that look." It will be all over town by supper.`, mood: 'good' };
  }
  return { text: '', done: true };
}
