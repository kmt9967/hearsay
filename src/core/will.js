// What people do because they want to. Daily life (people.js) decides where they would be anyway;
// an ERRAND here overrides it: carry a word for you, work against you, or come over to speak to you.
// Nobody is given an errand by a script. Each comes from what that person believes and how they feel.
import { BY_ID, CAST, JURORS, SUSPECTS, trust } from './cast.js';
import { sees } from './city.js';
import { NAMES, normal, opinion, pointsAtPlayer } from './mind.js';
import { chased, heatOf, WARDENS } from './law.js';
import { plan } from './people.js';
import { clamp, dist } from './rng.js';
import { FIXED, SAY } from './speech.js';

export const LIKES_YOU = 22;
const HOUR = 20,
  AWAKE = (h) => h >= 6.5 && h < 22.5;

// ---- Memory of you: short, personal, and it outlives the gossip it came from. ----
export const MEMORY = {
  job: [2, 'You did what you said you would. I noticed.'],
  found: [3, 'You brought back what I had lost. I have not forgotten.'],
  ride: [2, 'That was a decent ride you gave me.'],
  letter: [1, 'You brought my letter to the right hands.'],
  late: [-2, 'I trusted you with a job, and you let me down.'],
  knock: [-4, 'You ran me down in the road. My ribs remember you.'],
  lie: [-3, 'You tried to sell me a lie about a neighbour.'],
  gift: [1, 'I still have that little gift of yours.'],
  drink: [1, 'We had a drink, you and I.'],
  pool: [1, 'That was a good frame of pool, you and I.'],
  proof: [2, 'I keep thinking about what you showed me.'],
  word: [1, 'I spoke up for you. Make me glad I did.'],
  told: [2, 'You told me who was talking behind your back. You were right to.'],
  paid: [-1, 'You paid me to forget. I have forgotten nothing.'],
  refused: [-3, 'You laughed at my offer. I do not like being laughed at.'],
  car: [-3, 'You took my car.'],
  woken: [-1, 'You had me out of bed in the middle of the night.'],
  custom: [1, 'You keep coming back. I like a regular.'],
  owned: [1, 'You walked in and owned up. Not many do.'],
  bump: [-1, 'You walked straight into me in the street.'],
  shove: [-2, 'You barrelled into me in the street.'],
  flat: [-4, 'You knocked me flat in the street. I have the bruises.'],
  soak: [-1, 'You drove through a puddle and soaked me to the skin.'],
  swim: [1, 'I saw you in the sea with your clothes on. I have told everybody.'],
  wreck: [-3, 'You smashed into my car. Have you seen the state of it?'],
};
export function remember(state, id, what) {
  const past = (state.minds[id].past ??= []);
  past.unshift({ what, t: state.t });
  if (past.length > 8) past.pop();
}
/** The memory that matters most to them now: strong ones last, small ones give way to newer. */
export function recall(state, id) {
  const score = (e) => Math.abs(MEMORY[e.what][0]) - (state.t - e.t) / (24 * HOUR);
  return (state.minds[id].past ?? []).filter((e) => score(e) > 0.5).sort((a, b) => score(b) - score(a))[0] ?? null;
}

// ---- Asking a friend to speak for you. ----
export const canSpeak = (state, id) => opinion(state, id) >= LIKES_YOU && state.minds[id].guilt.player < 0.42;
export const wordTargets = (state, id) =>
  JURORS.filter((j) => j !== id && state.met.includes(j) && state.minds[j].guilt.player >= 0.2);
export function sendWord(game, from, to) {
  const s = game.state;
  s.flags[`word${from}`] = game.day();
  s.minds[from].favour -= 5;
  s.errands[from] = { kind: 'word', to, until: s.t + 14 * HOUR };
}
function speak(game, from, to) {
  const s = game.state,
    A = s.minds[from],
    B = s.minds[to],
    before = B.guilt.player;
  const rate = clamp(0.6 * trust(from, to) * (1 - 0.6 * B.firm) * (0.7 + 0.6 * A.firm), 0, 0.6);
  for (const n of NAMES) B.guilt[n] += rate * (Math.min(A.guilt[n], n === 'player' ? B.guilt[n] : 1) - B.guilt[n]);
  B.guilt = normal(B.guilt);
  B.favour += 4;
  remember(s, from, 'word');
  game.emit('word', { a: from, b: to, shift: B.guilt.player - before });
}

// ---- The ones who need it to be you. ----
/** Whoever did it, and anyone with a motive who cannot stand you, works on the juror who doubts your guilt the most. */
export function scheme(game) {
  const s = game.state;
  for (const id of SUSPECTS) {
    if (s.errands[id] || (id !== s.culprit && opinion(s, id) > -25)) continue;
    const to = JURORS.filter((j) => j !== id).sort((a, b) => s.minds[a].guilt.player - s.minds[b].guilt.player)[0];
    s.errands[id] = { kind: 'smear', to, until: s.t + 5 * HOUR };
  }
}
function smear(game, from, to) {
  const s = game.state,
    B = s.minds[to],
    before = B.guilt.player;
  const rate = 0.2 * trust(from, to) * (1 - 0.75 * B.firm);
  for (const n of NAMES) B.guilt[n] = B.guilt[n] * (1 - rate) + (n === 'player' ? rate : 0);
  B.smear = { by: from, t: s.t };
  game.emit('smear', { a: from, b: to, shift: B.guilt.player - before });
  const you = s.player,
    n = s.npcs[from];
  if (!you.hidden && dist(you, n) < 16 && sees(you, n)) hear(game, from, 'ear');
}
/** You now know that this person is talking against you. */
export function hear(game, liar, how) {
  const s = game.state;
  if (s.heard.includes(liar)) return;
  s.heard.push(liar);
  game.emit('overheard', { id: liar, how });
}

// ---- Coming over to you. ----
function reason(game, id) {
  const s = game.state,
    p = BY_ID[id],
    m = s.minds[id],
    o = opinion(s, id),
    look = game.look(),
    day = game.day();
  const saw = Object.entries(m.beliefs).find(
    ([, b]) => !b.good && !b.hushed && !b.asked && b.src === 'saw' && b.sev >= 2 && b.conf > 0.45 && b.who === 'player',
  );
  if (saw && p.civic < 0.42 && o < 30) return { kind: 'demand', fact: saw[0] };
  if (o >= LIKES_YOU) {
    const key = `warn${look.paint ?? look.coat}`;
    const after = s.flags[key] !== day && WARDENS.find((w) => heatOf(s, w, look).heat > 0.95);
    if (after) return { kind: 'warn', key };
    const h = game.hour(),
      open = SUSPECTS.filter((x) => x !== id && !s.tailed.includes(x));
    if (o >= 34 && h >= 14 && h < 19 && s.flags[`tip${day}`] !== 1 && open.length && !s.clues.includes('tail'))
      return { kind: 'tip', about: open[Math.floor(s.t) % open.length] };
  }
  if (o <= -30 && m.guilt.player > 0.45 && s.flags[`accuse${id}`] !== day) return { kind: 'accuse' };
  return null;
}
function deliver(game, id, e) {
  const s = game.state,
    m = s.minds[id],
    look = game.look(),
    day = game.day();
  let text = '';
  if (e.kind === 'demand') {
    const b = m.beliefs[e.fact];
    if (!b) return;
    b.asked = true;
    m.demand = { fact: e.fact, amount: 30 + 15 * b.sev, until: s.t + 70 };
    text = SAY.silence(m.demand.amount);
  } else if (e.kind === 'warn') {
    s.flags[e.key] = day;
    text = SAY.warn(look);
  } else if (e.kind === 'tip') {
    s.flags[`tip${day}`] = 1;
    text = SAY.tip(e.about, plan(e.about, 20, day).place);
  } else if (e.kind === 'accuse') {
    s.flags[`accuse${id}`] = day;
    text = FIXED.accuse;
    for (const p of CAST) {
      const n = s.npcs[p.id],
        q = s.minds[p.id];
      if (p.id !== id && !n.inside && dist(n, s.npcs[id]) < 10 && q.guilt.player < 0.9) {
        q.guilt.player += 0.05 * (1 - q.firm) * trust(id, p.id);
        q.guilt = normal(q.guilt);
      }
    }
  }
  game.emit('approach', { id, kind: e.kind, text });
}
/** Refused, or left waiting: they take the story to a warden. */
export function spurn(game, id) {
  const s = game.state,
    m = s.minds[id];
  if (!m.demand) return;
  const b = m.beliefs[m.demand.fact];
  if (b) b.pushed = true;
  m.demand = null;
  m.favour -= 8;
  remember(s, id, 'refused');
  game.emit('spurned', { id });
}

// ---- Used by people.js. ----
/** Where this person's errand takes them, or null to carry on with their day. */
export function errandPlace(game, id) {
  const s = game.state,
    e = s.errands[id];
  if (!e) return null;
  if (s.t > e.until) {
    delete s.errands[id];
    if (e.kind === 'word') game.emit('wordlost', { id, to: e.to });
    return null;
  }
  if (e.to === 'player') {
    if (s.player.hidden || chased(s)) {
      delete s.errands[id];
      return null;
    }
  } else if (!AWAKE(game.hour())) return null;
  return { place: `@${e.to}`, inside: false };
}
/** If they have reached whoever they were looking for, they say it. Returns true when they did. */
export function tryErrand(game, id) {
  const s = game.state,
    e = s.errands[id],
    n = s.npcs[id];
  if (!e) return false;
  const to = e.to === 'player' ? s.player : s.npcs[e.to];
  if (to.inside || to.riding || (e.to === 'player' && s.player.car) || dist(n, to) > 3.2) return false;
  if (e.to !== 'player' && (to.chat > 0 || to.chase > 0)) return false;
  delete s.errands[id];
  n.goal = null;
  n.path = null;
  n.chat = e.to === 'player' ? 4.5 : 3.4;
  n.a = Math.atan2(to.x - n.x, to.z - n.z);
  if (e.to !== 'player') {
    to.chat = 3.4;
    to.a = n.a + Math.PI;
  }
  if (e.kind === 'word') speak(game, id, e.to);
  else if (e.kind === 'smear') smear(game, id, e.to);
  else deliver(game, id, e);
  return true;
}
export function updateWill(game, dt) {
  const s = game.state,
    you = s.player;
  s.willClock -= dt;
  if (s.willClock > 0) return;
  s.willClock = 2;
  for (const p of CAST) {
    const d = s.minds[p.id].demand;
    if (d && s.t > d.until && game.talkingTo !== p.id) spurn(game, p.id);
  }
  if (you.hidden || chased(s) || s.t - (s.flags.approached ?? -99) < 45) return;
  for (const p of CAST) {
    const n = s.npcs[p.id];
    if (p.warden || s.errands[p.id] || n.inside || n.riding || n.chat > 0 || n.down > 0 || dist(n, you) > 34 || !sees(n, you))
      continue;
    const r = reason(game, p.id);
    if (!r) continue;
    s.flags.approached = s.t;
    s.errands[p.id] = { ...r, to: 'player', until: s.t + 30 };
    return;
  }
}
export { pointsAtPlayer };
