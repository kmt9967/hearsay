// What is said aloud in the street, and what opens a conversation. The minds decide what is true; this only finds the words.
import { CAST, trust } from './cast.js';
import { GREET } from './lines.js';
import { overJob, SAY } from './speech.js';
import { tone } from './talk.js';
import { MEMORY, recall } from './will.js';
import { ANSWER, fits, OWN, SMALL } from './words.js';
import { MORE } from './greets.js';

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
