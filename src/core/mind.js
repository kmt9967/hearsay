// What people saw, what they heard, and what they make of it.
//
// A FACT is something that truly happened. Nobody but the simulation can read facts.
// A BELIEF is one person's version of a fact: how sure they are, how bad they think it was, and who
// they think did it. `who` is 'player' when they could put a name to it; otherwise they only have a
// description (coat colour, car paint), which fits the player exactly as long as the player fits it.
import { BY_ID, CAST, SUSPECTS, JURORS, trust } from './cast.js';
import { clamp, dist } from './rng.js';
import { sees } from './city.js';
import { startle } from './walkers.js';

export const COATS = ['grey', 'red', 'navy', 'mustard', 'green'];
export const PAINTS = ['white', 'teal', 'orange', 'black', 'cream', 'plum'];
/** What you can be seen doing from a car: then it is the car that people describe. For anything else they describe you, and remember the car as well (`ride`). */
export const WHEEL = ['knock', 'smuggle', 'fled', 'smash', 'redlight', 'kerb', 'splash'];
export const NAMES = ['player', ...SUSPECTS];

export const KINDS = {
  theft: { sev: 2, good: false, text: 'took a car that was not theirs' },
  breakin: { sev: 3, good: false, text: 'broke into the Harbour Office' },
  knock: { sev: 3, good: false, text: 'ran somebody down in the road' },
  smuggle: { sev: 2, good: false, text: 'was moving a crate nobody should have' },
  fled: { sev: 1, good: false, text: 'ran from the wardens' },
  shove: { sev: 2, good: false, text: 'knocked somebody flat in the street' },
  smash: { sev: 1, good: false, text: 'smashed into another car, driving like a fool' },
  redlight: { sev: 1, good: false, text: 'drove straight through a red light' },
  kerb: { sev: 1, good: false, text: 'drove into the street furniture and kept going' },
  splash: { sev: 1, good: false, text: 'drove through a puddle and soaked somebody' },
  trespass: { sev: 2, good: false, text: "walked into somebody's house without being asked" },
  shoplift: { sev: 1, good: false, text: 'walked out of a shop without paying' },
  lie: { sev: 2, good: false, text: 'is spreading lies about decent people' },
  delivery: { sev: 1, good: true, text: 'is doing honest delivery work' },
  kindness: { sev: 2, good: true, text: 'went out of their way to help' },
  round: { sev: 1, good: true, text: 'bought everyone a drink' },
  story: { sev: 2, good: true, text: 'got a fair write-up in the Bell' },
};

export function newMinds(rng, culprit) {
  const minds = {};
  for (const p of CAST) {
    const guilt = Object.fromEntries(NAMES.map((n) => [n, 0.04 + 0.1 * rng.next()]));
    guilt.player = p.juror ? rng.range(0.9, 1.5) : rng.range(0.7, 1.6);
    if (p.id === 'odile') guilt.player = 0.25; // one friend to start with
    if (SUSPECTS.includes(p.id)) {
      guilt[p.id] = 0;
      guilt.player = 2;
    }
    if (p.id === culprit) guilt.player = 4; // they need it to be you
    minds[p.id] = {
      beliefs: {},
      guilt: normal(guilt),
      favour: p.id === 'odile' ? 35 : 0,
      shown: [],
      firm: 0,
      told: {},
      past: [],
    };
  }
  return minds;
}
export function normal(w) {
  const sum = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v / sum]));
}

/** Does this belief point at the player as they look right now? 1 by name, less by description. */
export function pointsAtPlayer(belief, look) {
  if (belief.who === 'player') return 1;
  if (belief.paint) return look.paint === belief.paint ? 0.8 : 0;
  if (belief.ride && look.paint) return look.paint === belief.ride ? 0.8 : 0; // they saw you drive off in it
  if (look.paint || belief.coat !== look.coat) return 0;
  if (belief.ride) return 0.5; // and out of it, they are less sure of you
  return belief.hat === undefined || belief.hat === (look.hat ?? null) ? 0.8 : 0.5; // the right coat, but they remember a hat you are not wearing (or none, and you have one)
}

/** -100 (hates you) to 100 (would lie for you). */
export function opinion(state, id) {
  const m = state.minds[id],
    p = BY_ID[id];
  let v = p.warm * 20 - 10 + m.favour - 25 * Math.max(0, m.guilt.player - 0.45);
  for (const b of Object.values(m.beliefs))
    if (b.who === 'player') {
      v += b.good ? b.sev * b.conf * 8 : -b.sev * b.conf * (6 + 8 * p.civic);
    }
  return clamp(Math.round(v), -100, 100);
}

/** Something happens in the street. Everyone who could see it forms their own version. */
export function witness(game, kind, at, extra = {}) {
  const s = game.state,
    k = KINDS[kind],
    car = game.look().paint ?? null,
    wheel = WHEEL.includes(kind);
  const fact = {
    id: `f${s.nextFact++}`,
    kind,
    t: s.t,
    x: at.x,
    z: at.z,
    coat: s.player.coat,
    hat: s.player.hat ?? null,
    paint: wheel ? car : null,
    ...(car && !wheel ? { ride: car } : {}),
    ...extra,
  };
  s.facts[fact.id] = fact;
  const seenBy = [],
    { view } = game.weather(),
    hid = !car && s.t - (s.player.shade ?? -9) < 1.5; /* under an umbrella (puddles.js): a coat, and no face */
  for (const p of CAST) {
    const n = s.npcs[p.id];
    if (n.inside || n.riding) continue;
    const d = dist(n, at),
      reach = (game.isNight() ? 16 : 30) * (0.7 + 0.5 * p.sharp) * view;
    if (p.id !== extra.victim && (d > reach || !sees(n, at))) continue;
    const close = d < 6 || (d < 14 && s.met.includes(p.id));
    const conf = clamp((1 - d / (reach * 1.4)) * (0.55 + 0.5 * p.sharp), 0.2, 1);
    s.minds[p.id].beliefs[fact.id] = {
      kind,
      sev: k.sev,
      good: k.good,
      conf,
      t: s.t,
      src: 'saw',
      hops: 0,
      who: k.good || (hid ? d < 2.5 : (close && !car) || d < 4) ? 'player' : null,
      coat: fact.paint ? null : fact.coat,
      hat: fact.paint ? undefined : fact.hat,
      paint: fact.paint,
      ...(fact.ride ? { ride: fact.ride } : {}),
    };
    seenBy.push(p.id);
    if (!k.good && k.sev >= 2) n.alarm = 4;
  }
  game.emit('act', { kind, good: k.good, seenBy, fact: fact.id });
  if (!k.good) startle(game, at, k.sev, fact.id); // the passers-by who saw it
  return { fact, seenBy };
}

/** One person tells another the thing most on their mind, and the two drift together about the fire. */
export function gossip(game, a, b) {
  const s = game.state,
    rng = game.rng,
    A = s.minds[a],
    B = s.minds[b],
    pa = BY_ID[a],
    pb = BY_ID[b],
    tr = trust(a, b);
  let best = null,
    top = 0.12;
  for (const [id, f] of Object.entries(A.beliefs)) {
    if (f.hushed && !pb.warden) continue;
    const known = B.beliefs[id];
    const news = f.conf * (0.5 + f.sev * 0.35) - (A.told[`${b}:${id}`] ? 1 : 0) - (known ? known.conf * 0.6 : 0);
    if (news > top) {
      top = news;
      best = id;
    }
  }
  let said = null;
  if (best) {
    const f = A.beliefs[best],
      old = B.beliefs[best];
    const heard = { ...f, conf: f.conf * (0.45 + 0.5 * tr), src: a, hops: f.hops + 1, t: s.t, hushed: false };
    // Stories change in the telling: the careless make them bigger or get the colour wrong.
    const slip = (1 - pa.sharp) * 0.3;
    let twisted = null;
    if (rng.chance(slip)) {
      if (!heard.good && heard.sev < 4) {
        heard.sev++;
        twisted = 'bigger';
      }
    } else if (heard.who !== 'player' && heard.coat && rng.chance(slip)) {
      heard.coat = rng.pick(COATS.filter((c) => c !== heard.coat));
      twisted = 'colour';
    }
    if (!old) B.beliefs[best] = heard;
    else {
      old.conf = 1 - (1 - old.conf) * (1 - heard.conf * 0.5);
      if (heard.who === 'player') old.who = 'player';
      if (old.src !== 'saw') old.sev = Math.max(old.sev, heard.sev);
    }
    A.told[`${b}:${best}`] = 1;
    said = { fact: best, belief: B.beliefs[best], twisted };
  }
  const before = B.guilt.player;
  const rate = 0.22 * tr * pa.talk * (1 - 0.8 * B.firm) * (0.4 + A.firm);
  for (const n of NAMES) B.guilt[n] += rate * (A.guilt[n] - B.guilt[n]);
  B.guilt = normal(B.guilt);
  game.emit('gossip', { a, b, said, shift: B.guilt.player - before });
}

/** Memory fades; what you saw yourself fades more slowly than what you were told. */
export function fade(state, hours) {
  for (const m of Object.values(state.minds))
    for (const [id, b] of Object.entries(m.beliefs)) {
      b.conf *= 1 - hours * (b.src === 'saw' ? 0.006 : 0.014);
      if (b.conf < 0.08) delete m.beliefs[id];
    }
}

/** Proof or a claim about the fire, put to one person. Returns how far it moved them. */
export function persuade(state, id, name, strength, firm = 0) {
  const m = state.minds[id],
    p = BY_ID[id];
  if (id === name) return 0; // nobody is talked into confessing
  const open = clamp(0.75 + opinion(state, id) / 160, 0.35, 1.3);
  const pull = clamp(strength * open * (0.8 + 0.4 * p.sharp), 0, 0.85);
  const before = m.guilt[name];
  for (const n of NAMES) m.guilt[n] = m.guilt[n] * (1 - pull) + (n === name ? pull : 0);
  m.firm = clamp(m.firm + firm, 0, 1);
  return m.guilt[name] - before;
}
/** An alibi: proof that somebody did not do it. */
export function exclude(state, id, name, strength) {
  const m = state.minds[id];
  m.guilt[name] *= 1 - strength;
  m.guilt = normal(m.guilt);
}

export const verdictOf = (state, id) => {
  const g = state.minds[id].guilt;
  const top = NAMES.slice().sort((a, b) => g[b] - g[a])[0];
  return { id, blames: top, sure: g[top], clears: g.player < 0.34 };
};
export function verdict(state) {
  const votes = JURORS.map((id) => verdictOf(state, id));
  const clear = votes.filter((v) => v.clears),
    count = {};
  for (const v of clear) if (v.blames !== 'player') count[v.blames] = (count[v.blames] ?? 0) + 1;
  const named = Object.entries(count).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return { votes, cleared: clear.length >= 4, named: named && named[1] >= 3 ? named[0] : null };
}
