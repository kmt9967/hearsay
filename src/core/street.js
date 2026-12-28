// What is said aloud in the street, and what opens a conversation. The minds decide what is true; this only finds the words.
import { CAST, trust } from './cast.js';
import { GREET } from './lines.js';
import { overJob, SAY } from './speech.js';
import { tone } from './talk.js';
import { MEMORY, recall } from './will.js';
import { ANSWER, fits, OWN, SMALL } from './words.js';
import { MORE } from './greets.js';
import { STREET } from './scenes.js';
import { pointsAtPlayer } from './mind.js';

const at = (id) => CAST.findIndex((p) => p.id === id);
/** A greeting for how they feel about you; another one each time you come back. */
function hello(s, id, hour) {
  const g = GREET[id],
    m = MORE[id],
    list = { cold: [g[0], m[0]], plain: [g[1], m[1], m[2]], warm: [g[2], m[3]] }[tone(s, id)].filter((t) => fits(t, hour));
  return list[Math.max(0, (s.visits?.[id] ?? 1) - 1) % list.length];
}
/** The first thing somebody says to you. */
export function opening(game, id) {
  const s = game.state,
    past = recall(s, id),
    d = s.minds[id].demand;
  return d ? `"${SAY.demand(d.amount)}"` : `"${past ? `${MEMORY[past.what][1]} ` : ''}${hello(s, id, game.hour())}"`;
}
/** When neither has news: their own small talk, or the weather. */
export function smallTalk(game, id) {
  const i = at(id),
    n = i * 5 + Math.floor(game.state.t / 9),
    wet = SMALL[game.weather().kind];
  if (wet && n % 3 === 0) return wet[n % wet.length];
  if (n % 4 === 3) return SMALL.any[(i + (n % 2) * 3) % 7];
  const own = [...OWN[id].idle, ...MORE[id].slice(4)].filter((t) => fits(t, game.hour()));
  return own[(n * 3 + i) % own.length];
}
/** One tells the other something: [what they say, the answer, how it sounds for you, how the answer does]. */
export function exchange(game, e) {
  const s = game.state,
    b = e.said?.belief,
    told = OWN[e.b].told,
    doubts = trust(e.a, e.b) < .6 && (Math.floor(s.t) + e.b.length) % 2;
  if (b) return [SAY.news(b), told[doubts ? 1 : b.good ? 2 : 0], b.good ? 'good' : 'bad', ''];
  if (Math.abs(e.shift) > .015) {
    const g = s.minds[e.a].guilt,
      top = Object.keys(g).sort((x, y) => g[y] - g[x])[0];
    return [
      e.shift > 0 ? SAY.blame : SAY.unsure(top === 'player' || top === e.a ? null : top),
      told[e.shift > 0 ? (doubts ? 1 : 0) : 1],
      e.shift > 0 ? 'bad' : 'good',
      '',
    ];
  }
  return [smallTalk(game, e.a), ANSWER[(at(e.b) + (Math.floor(s.t) % 2)) % 4], '', ''];
}
/** What a passenger says on the way, one after another; null is your own question. Their opinion is the one they really hold. */
export function ride(game, id) {
  const g = game.state.minds[id].guilt,
    top = Object.keys(g).sort((a, b) => g[b] - g[a])[0],
    own = OWN[id].idle;
  return [
    overJob(id, 'ride'),
    null,
    `${OWN[id].none} ${SAY.fire(id, top, g.player > .5)}`,
    own[at(id) % own.length],
    own[(at(id) + 1) % own.length],
  ];
}
const GRAVE = {
    theft: 'theft',
    breakin: 'crime',
    knock: 'knock',
    smuggle: 'crime',
    shove: 'shove',
    smash: 'smash',
    trespass: 'crime',
    shoplift: 'crime',
  },
  KIND = new Set(['kindness', 'round', 'story']);
/** What strangers in the street have to talk about: whatever has gone round at least four of the people whose word counts, the newest first,
 *  and whether you, dressed as you are, are the one it is about. Reads the minds; changes nothing. */
export function talkOfTown(state, look, enough = 4) {
  const you = (b) =>
    b.coat
      ? pointsAtPlayer({ ...b, who: null }, look) > .5
      : b.who === 'player'; /* strangers know a coat, not a face: change it and they do not know you */
  const heard = new Map(),
    on = new Set();
  let bad = 0,
    good = 0;
  for (const m of Object.values(state.minds)) {
    let b1 = false,
      g1 = false;
    for (const [id, b] of Object.entries(m.beliefs)) {
      const q = heard.get(id) ?? { n: 0, t: 0, kind: b.kind };
      q.n++;
      q.t = Math.max(q.t, b.t);
      heard.set(id, q);
      if (you(b)) {
        if (b.good) g1 ||= KIND.has(b.kind);
        else if (b.sev >= 2) b1 = true;
      }
    }
    bad += b1;
    good += g1;
  }
  for (const q of [...heard.values()]
    .filter((h) => h.n >= enough && state.t - h.t < 480)
    .sort((a, b) => b.t - a.t)
    .slice(0, 3)) {
    if (GRAVE[q.kind]) on.add(GRAVE[q.kind]);
    if (KIND.has(q.kind)) on.add('kindness');
  }
  if (bad >= enough + 1) on.add('known');
  else if (good >= enough + 1) on.add('liked');
  return on;
}
/** The talks that fit now. News goes before small talk. */
export function streetTalks(state, look, hour) {
  const on = talkOfTown(state, look),
    news = STREET.filter((q) => on.has(q.on)),
    any = STREET.filter(
      (q) =>
        !q.on ||
        (q.on === 'case' && !state.ended) ||
        (q.on === 'morning' && hour >= 5 && hour < 9) ||
        (q.on === 'evening' && hour >= 18),
    );
  return { news, any };
}
