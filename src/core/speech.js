// Everything that can be said aloud. The game shows these sentences and the recordings are made from the same list,
// so what you hear is always exactly what the game says. Nothing here can change what anybody believes.
import { BY_ID, CAST, JURORS, SUSPECTS } from './cast.js';
import { MOTIVE } from './case.js';
import { ENDINGS, GREET, INTRO } from './lines.js';
import { COATS, KINDS, PAINTS, WHEEL } from './mind.js';
export { WHEEL };
import { comesToNight } from './night.js';
import { ERRANDS } from './people.js';
import { called } from './city.js';
import { MEMORY } from './will.js';
import { REACT, temperOf } from './crowd.js';
import { WAY, phrase } from './ways.js';
import { STREET, TALKS } from './scenes.js';
import { MORE } from './greets.js';
import {
  JOBS,
  ANSWER,
  CAUGHT,
  CHASE,
  CROWD,
  HELPED,
  HURT,
  LOST,
  OWN,
  SMALL,
  STRANGERS,
  JACKED,
  PASSER,
  HOUSE,
  DAY,
} from './words.js';
import { COUNTER } from './counter.js';
import { SOAKED, SORRY } from './puddles.js';
import { DRIPPING, SWIMMING, WAITING } from './sea.js';
import { DOORSTEP, MOVE_ON } from './doorsteps.js';

const name = (id) => BY_ID[id].name,
  first = (id) => name(id).split(' ')[0],
  cap = (t) => t[0].toUpperCase() + t.slice(1);

/** The words inside quotation marks; if there are none, all of it. */
export const spoken = (text) => (/"/.test(text) ? [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]).join(' ') : text).trim();
export const keyOf = (text) => text.toLowerCase().replace(/[“”"]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
/** Cuts a line into recorded pieces, longest first, only ever at the end of a sentence or after "told me:". Returns null where a piece is missing. */
export function pieces(text, has) {
  const bits = text.split(/(?<=[.!?…])(?<!Dr\.)\s+|(?<=told me:|myself:)\s+/).filter(Boolean),
    out = [];
  for (let i = 0; i < bits.length;) {
    let n = bits.length;
    while (n > i && !has(keyOf(bits.slice(i, n).join(' ')))) n--;
    if (n === i) {
      out.push({ text: bits[i], key: null });
      i++;
    } else {
      const t = bits.slice(i, n).join(' ');
      out.push({ text: t, key: keyOf(t) });
      i = n;
    }
  }
  return out;
}

// People run their words together when they talk; a few of them would never.
const STIFF = new Set(['vane', 'crane', 'w1', 'teller']),
  DONE =
    'seen|heard|lit|burned|known|been|got|had|never|worked|buried|lost|forgotten|checked|misjudged|come|told|always|walked|expected|finished|had|written';
const SHORT = [
  [/\b([Cc])annot\b/g, "$1an't"],
  [/\b([Ww])ill not\b/g, "$1on't"],
  [/\b([Dd]o|[Dd]oes|[Dd]id|[Ii]s|[Aa]re|[Ww]as|[Ww]ere|[Cc]ould|[Ww]ould|[Ss]hould|[Hh]ave|[Hh]as|[Hh]ad) not\b/g, "$1n't"],
  [/\bI am(?= \w)/g, "I'm"],
  [/\b(I|[Yy]ou|[Ww]e|[Tt]hey|[Ii]t|[Tt]hat) will(?= \w)/g, "$1'll"],
  [/\b(I|[Yy]ou|[Ww]e|[Tt]hey) would(?= \w)/g, "$1'd"],
  [/\b([Yy]ou|[Ww]e|[Tt]hey) are(?= (?!of\b)\w)/g, "$1're"],
  [/(?<!\bof )\b([Ii]t|[Tt]hat|[Tt]here|[Ww]hat|[Hh]ere|[Hh]ow|[Ww]ho|[Ss]omebody|[Hh]e|[Ss]he) is(?= \w)/g, "$1's"],
  [new RegExp(`\\b(I|[Yy]ou|[Ww]e|[Tt]hey) have(?= (${DONE})\\b)`, 'g'), "$1've"],
];
/** How this person would really say it. Both the words on screen and the recording go through here. */
export const manner = (id, said) => {
  const text = phrase(id, said);
  return STIFF.has(id) ? text : SHORT.reduce((t, [a, b]) => t.replace(a, b), text);
};

// ---- Sentences with a gap in them, shared by the game and the recordings. ----
export const SAY = {
  source: (src) =>
    src === 'saw'
      ? 'I saw it myself:'
      : src === 'player'
        ? 'You told me:'
        : src === 'driver'
          ? 'A driver told me:'
          : src === 'passer'
            ? 'Somebody in the street told me:'
            : `${name(src)} told me:`,
  somebody: (b) => (b.paint ? `somebody in a ${b.paint} car` : b.coat ? `somebody in a ${b.coat} coat` : 'somebody'),
  deed(b) {
    const t = KINDS[b.kind].text;
    return b.who === 'player'
      ? `you ${t.replace(/^is /, 'are ').replace(/^was /, 'were ').replace('theirs', 'yours').replace('their way', 'your way')}.`
      : `${this.somebody(b)} ${t}.`;
  },
  worst: 'It was the worst thing I ever heard of.',
  news: (b) =>
    b.who === 'player' ? `You know who ${KINDS[b.kind].text}? Them.` : `${cap(SAY.somebody(b))} ${KINDS[b.kind].text}.`,
  fire: (id, top, sure) =>
    top === 'player'
      ? sure
        ? 'And the fire? Everyone says it was you. So do I.'
        : 'About the fire, I lean towards you. I could be wrong.'
      : `If you ask me about the fire, I say ${top === id ? 'nothing at all' : name(top)}.`,
  unsure: (who) => `I am not so sure about the fire. I think of ${who ? first(who) : 'someone else'}.`,
  blame: 'It was the newcomer. Everyone says so.',
  smeared: (by) => `${name(by)} came to see me. Very keen that I should think it was you. I wondered why.`,
  proof: (who) => `${name(who)}... I would never have thought it.`,
  some: 'That does look bad for them.',
  weak: 'It is something. Not enough.',
  why: (who) => `So that is why ${first(who)} was so friendly. Innocent people do not work that hard.`,
  isThatSo: (who) => `Is that so? What does ${first(who)} care who takes the blame?`,
  talk: 'People talk. It does not mean they burned a ship.',
  cards: (who) => `At cards all night? Then it was not ${name(who)}. Fair enough.`,
  invent: (who) => `${name(who)}? Now you are just inventing things. I will remember this.`,
  believe: (who) => `${name(who)}, you say... I never did like that look.`,
  saw: (who) => `I saw ${name(who)} come off the Marigold ten minutes before the smoke. ${MOTIVE[who].why}`,
  demand: (n) => `Well? ${n} crowns, or I take a walk to the wardens.`,
  silence: (n) => `I saw what you did. ${n} crowns, and I saw nothing.`,
  warn: (look) =>
    look.paint
      ? `The wardens are looking for a ${look.paint} car. Get out of it.`
      : `The wardens have a description. ${cap(look.coat)} coat. Change it.`,
  tip: (who, place) => `${first(who)} slips off towards ${called(place)} after seven. Thought you would like to know.`,
  truth: (who) => `It was ${name(who)}. ${MOTIVE[who].why}`,
  vote: (who) =>
    who === 'player' ? 'I say it was you.' : who ? `I say it was ${name(who)}.` : 'I am not sure enough to let you go.',
  ask: (who) => `You are all looking at the wrong person. Ask ${name(who)} where they were.`,
  headline: (top) =>
    !top
      ? 'Who burned the Marigold? Nobody can say'
      : top === 'player'
        ? 'Newcomer has questions to answer over the Marigold'
        : `Where was ${name(top)} when the Marigold burned?`,
};
export const FIXED = {
  later: 'First thing in the morning. You had better be telling me the truth.',
  now: 'I will go and find them now. You had better be telling me the truth.',
  whom: 'I will. Who should I talk to?',
  notNow: 'Not today.',
  nothing: 'Then we have nothing to say to each other.',
  paid: 'A pleasure. I have a terrible memory, me.',
  refused: 'Suit yourself. The wardens always have time for me.',
  hushWhat: 'Hush about what?',
  hushMoney: 'Come back with money.',
  hushNo: 'Put that away. I am not for sale.',
  hushed: 'I saw nothing. I hear nothing. Good evening.',
  report: 'Warden! A word about something I heard...',
  forYou: 'Listen to me about the newcomer. They did not do it.',
  smear: 'You know it was the newcomer. Surely you can see that.',
  noticed: 'Are you following me?',
  accuse: 'There goes the one who burned the Marigold!',
  against: 'A stranger comes ashore, a ship burns, and I have seen how that stranger behaves. Do I need to say the name?',
  quiet: 'Four nights before the fire we were a quiet town. Then somebody new stepped off the boat. I only ask you to think.',
  favour: 'I have had that newcomer in front of me, and I tell you there is no harm in them.',
  story: 'Morning edition. I print what I can prove, and I can prove you work hard.',
  asleep: 'I was asleep below. That is all.',
};
/** What you found, as you would put it. */
export const found = (clue, culprit) =>
  ({
    ledger: `The ledger shows ${MOTIVE[culprit].ledger}.`,
    witness: `Ivo saw ${name(culprit)} come off the Marigold ten minutes before the smoke.`,
    salvage: `In the wreck I found ${MOTIVE[culprit].mark}.`,
    tail: `${name(culprit)} paid someone off behind the lamps, and said it was for the fire.`,
  })[clue];
/** What you say out loud when you pick an answer. */
export function yours(choice, culprit) {
  const [verb, arg] = choice.split(':'),
    who = BY_ID[arg]?.name;
  return (
    {
      ask: 'What are people saying?',
      show: verb === 'show' && found(arg, culprit),
      alibi: who && `${who} was at cards all night. It was somebody else.`,
      heard: who && `${who} is working on the jury.`,
      word: who ? `Talk to ${who}. Please.` : 'Will you speak to a juror for me?',
      hush: 'You saw nothing. All right?',
      pay: 'Here. Take it.',
      refuse: 'Go ahead. Talk.',
      ivo: 'Tell me what you saw that night.',
      round: 'A round for everyone!',
      story: 'Print my side of it.',
      gift: 'This is for you.',
      drink: 'Let me buy you a drink.',
      sorry: 'I am sorry about the puddle.',
      rumour: who ? `I think it was ${who}. I am sure of it.` : 'Can I tell you something?',
      bye: 'Goodbye.',
    }[verb] || null
  );
}
export const SPEECH = {
  proof: (c) => `I did not burn the Marigold. ${name(c)} did, and this is how I know.`,
  plea: 'I came here to start again. I did not burn your ship. Ask me anything you like.',
};
export const MINE = {
  lost: 'That was close.',
  caught: 'All right. All right, I am coming.',
  nobody: 'Nobody saw. Good.',
  soaked: 'Oh, lovely. Thank you for that.',
};
export const paperCry = (top) => `Morning Bell! Get your Bell! ${SAY.headline(top)}${/[?]$/.test(SAY.headline(top)) ? '' : '!'}`;

// ---- How it is said. Temper decides how each person sounds when they are calm. ----
const TEMPER = {
  pell: { plain: 'glad', warm: 'glad' },
  tansy: { plain: 'glad', warm: 'glad' },
  lark: { plain: 'glad', warm: 'glad' },
  sable: { plain: 'sly', cold: 'sly', doubt: 'sly' },
  rook: { plain: 'sly', warm: 'hush', glad: 'plain', shock: 'hush' },
  ivo: { plain: 'sad', cold: 'afraid', shock: 'afraid', glad: 'warm', accuse: 'afraid' },
  crane: { plain: 'cold', warm: 'plain', glad: 'plain', shock: 'angry', thanks: 'plain' },
  dov: { plain: 'cold', warm: 'plain', glad: 'plain', shock: 'angry', thanks: 'plain' },
  vane: { plain: 'cold', warm: 'plain', glad: 'plain' },
  hesper: { cold: 'accuse' },
  marlo: { plain: 'warm', warm: 'glad', cold: 'doubt' },
  w1: { plain: 'cold', warm: 'plain' },
  juno: { plain: 'ask' },
};
const temper = (id, feel) => TEMPER[id]?.[feel] ?? feel;

/** Every recording there is: { speaker: Map(sentence → feeling) }. tools/voices makes one sound for each. */
export const overJob = (id, what) => (BY_ID[id].warden ? null : (JOBS[WAY[id]]?.[what] ?? null));
export function script() {
  const all = {},
    put = (id, text, feel) => {
      const m = (all[id] ??= new Map());
      text = manner(id, text);
      const k = keyOf(text);
      if (!m.has(k)) m.set(k, { text, feel: temper(id, feel) });
    };
  const crimes = Object.keys(KINDS).filter((k) => !KINDS[k].good),
    seen = [];
  for (const kind of Object.keys(KINDS)) seen.push({ kind, who: 'player' });
  for (const kind of [
    'theft',
    'breakin',
    'knock',
    'smuggle',
    'fled',
    'shove',
    'smash',
    'redlight',
    'kerb',
    'splash',
    'trespass',
    'shoplift',
    'lie',
  ])
    for (const coat of COATS) seen.push({ kind, coat });
  for (const kind of WHEEL) for (const paint of PAINTS) seen.push({ kind, paint });
  for (const p of CAST) {
    const id = p.id,
      o = OWN[id],
      warden = !!p.warden,
      calm = { bad: crimes, feel: (k) => (KINDS[k].good ? 'warm' : KINDS[k].sev >= 3 ? 'accuse' : 'doubt') },
      some = CAST.indexOf(p);
    GREET[id].forEach((t, i) => put(id, t, ['cold', 'plain', 'warm'][i]));
    MORE[id].forEach((t, i) => put(id, t, ['cold', 'plain', 'plain', 'warm', 'plain', 'plain'][i]));
    o.hail.forEach((t, i) => put(id, t, ['cold', 'plain', 'warm'][i]));
    o.bye.forEach((t, i) => put(id, t, ['cold', 'warm'][i]));
    o.idle.forEach((t) => put(id, t, 'plain'));
    o.saw.forEach((t) => put(id, t, warden ? 'shout' : 'shock'));
    o.told.forEach((t, i) => put(id, t, ['shock', 'doubt', 'glad'][i]));
    (o.shop ?? []).forEach((t) => put(id, t, 'shout'));
    put(id, o.none, 'plain');
    for (const t of [
      ...SMALL.rain,
      ...SMALL.fog,
      SMALL.any[some % 7],
      SMALL.any[(some + 3) % 7],
      ANSWER[some % 4],
      ANSWER[(some + 1) % 4],
    ])
      put(id, t, 'plain');
    HURT.forEach((t) => put(id, t, 'shout'));
    CROWD.forEach((t, i) => put(id, t, ['doubt', 'cold', 'doubt'][i]));
    for (const src of ['saw', 'player', 'driver', 'passer', ...CAST.map((q) => q.id)])
      if (src !== id) put(id, SAY.source(src), 'plain');
    for (const b of seen) {
      put(id, SAY.deed(b), calm.feel(b.kind));
      put(id, SAY.news(b), calm.feel(b.kind));
    }
    put(id, SAY.worst, 'shock');
    put(id, SAY.fire(id, 'player', true), 'accuse');
    put(id, SAY.fire(id, 'player', false), 'doubt');
    for (const x of SUSPECTS) put(id, SAY.fire(id, x), 'doubt');
    put(id, SAY.blame, 'accuse');
    put(id, SAY.unsure(null), 'doubt');
    for (const x of SUSPECTS)
      if (x !== id) {
        put(id, SAY.unsure(x), 'doubt');
        put(id, SAY.smeared(x), 'sly');
      }
    const kind = temperOf(id);
    REACT[kind].forEach((l, i) =>
      l.forEach((t) =>
        put(
          id,
          t,
          i === 0 ? (kind === 'kind' ? 'warm' : 'plain') : i === 1 ? 'warn' : i === 4 ? 'cold' : warden ? 'shout' : 'angry',
        ),
      ),
    ); // walked into in the street
    SOAKED[kind].forEach((t) => put(id, t, warden ? 'shout' : kind === 'cold' ? 'cold' : 'angry'));
    put(id, SORRY[kind], kind === 'kind' ? 'warm' : kind === 'cold' ? 'cold' : 'plain');
    SWIMMING[kind].forEach((t, i) => put(id, t, i ? 'shout' : kind === 'kind' ? 'glad' : kind === 'plain' ? 'shock' : 'cold'));
    put(id, DRIPPING[kind], kind === 'kind' ? 'warn' : kind === 'plain' ? 'plain' : 'cold');
    if (warden) {
      put(id, WAITING, 'shout');
      put(id, MOVE_ON, 'cold');
    }
    if (warden) {
      CHASE[id].forEach((t) => put(id, t, 'shout'));
      LOST[id].forEach((t) => put(id, t, 'angry'));
      put(id, CAUGHT[id], 'cold');
      continue;
    }
    for (const [k, t] of Object.entries(JOBS[WAY[id]]))
      put(id, t, { board: 'warm', ride: 'plain', arrive: 'thanks', collect: 'plain', paid: 'thanks', letter: 'warm' }[k]);
    for (const [k, by] of Object.entries(DOORSTEP))
      put(
        id,
        by[kind],
        {
          late: kind === 'cold' ? 'cold' : 'plain',
          asleep: kind === 'kind' ? 'warn' : 'cold',
          away: kind === 'kind' ? 'plain' : 'cold',
          enough: kind === 'kind' ? 'sad' : 'shout',
          night: kind === 'cold' ? 'cold' : 'warm',
        }[k],
      ); /* at their own door in the night */
    put(id, o.gift, 'thanks');
    put(id, o.drink, 'warm');
    put(id, FIXED.report, 'warn');
    for (const [k, [v, t]] of Object.entries(MEMORY)) put(id, t, v > 0 ? 'thanks' : k === 'late' ? 'sad' : 'angry');
    for (const x of SUSPECTS)
      if (x !== id) {
        put(id, SAY.proof(x), 'shock');
        put(id, SAY.why(x), 'accuse');
        put(id, SAY.isThatSo(x), 'doubt');
        put(id, SAY.cards(x), 'plain');
        put(id, SAY.invent(x), 'angry');
        put(id, SAY.believe(x), 'sly');
      }
    put(id, SAY.some, 'doubt');
    put(id, SAY.weak, 'doubt');
    put(id, SAY.talk, 'doubt');
    for (const [k, feel] of Object.entries({
      later: 'plain',
      now: 'warn',
      whom: 'warm',
      notNow: 'cold',
      nothing: 'cold',
      paid: 'sly',
      refused: 'angry',
      hushWhat: 'doubt',
      hushMoney: 'cold',
      hushed: 'hush',
      forYou: 'warn',
      accuse: 'shout',
    }))
      put(id, FIXED[k], feel);
    if (p.civic > 0.65) put(id, FIXED.hushNo, 'angry');
    for (const j of JURORS) if (j !== id) put(id, `${name(j)}?`, 'ask');
    if (p.civic < 0.42)
      for (const n of [60, 75, 90]) {
        put(id, SAY.demand(n), 'sly');
        put(id, SAY.silence(n), 'hush');
      }
    for (const coat of COATS) put(id, SAY.warn({ coat }), 'warn');
    for (const paint of PAINTS) put(id, SAY.warn({ paint }), 'warn');
    for (const x of SUSPECTS)
      if (x !== id)
        for (const place of new Set([1, 2, 3, 4].map((d) => ERRANDS[(x.length * 3 + d) % ERRANDS.length])))
          put(id, SAY.tip(x, place), 'hush');
    if (p.suspect) {
      put(id, FIXED.smear, 'sly');
      put(id, FIXED.noticed, 'angry');
    }
    if (comesToNight(id)) {
      put(id, FIXED.against, 'accuse');
      put(id, FIXED.quiet, 'cold');
      put(id, FIXED.favour, 'warm');
      for (const x of SUSPECTS) if (x !== id) put(id, SAY.ask(x), 'accuse');
    }
    if (p.juror)
      for (const x of ['player', null, ...SUSPECTS])
        if (x !== id) put(id, SAY.vote(x), x === 'player' ? 'accuse' : x ? 'plain' : 'sad');
  }
  for (const x of SUSPECTS) put('ivo', SAY.saw(x), 'hush');
  put('ivo', FIXED.asleep, 'cold');
  put('juno', FIXED.story, 'glad');
  const me = (t, feel = 'plain') => put('you', t, feel);
  for (const c of ['ask', 'word', 'ivo', 'story', 'rumour']) me(yours(c), 'ask');
  for (const c of ['hush', 'pay']) me(yours(c), 'hush');
  me(yours('refuse'), 'cold');
  me(yours('round'), 'glad');
  for (const c of ['gift', 'drink', 'bye']) me(yours(c), 'warm');
  me(yours('sorry'), 'sad');
  me(MINE.soaked, 'sad');
  for (const x of SUSPECTS) {
    for (const c of ['ledger', 'witness', 'salvage', 'tail']) me(found(c, x), 'warn');
    me(yours(`alibi:${x}`));
    me(yours(`heard:${x}`), 'warn');
    me(yours(`rumour:${x}`), 'sly');
    me(SPEECH.proof(x), 'accuse');
  }
  for (const j of JURORS) me(yours(`word:${j}`), 'warm');
  me(SPEECH.plea, 'warm');
  me(MINE.lost, 'afraid');
  me(MINE.caught, 'sad');
  me(MINE.nobody, 'hush');
  for (const t of INTRO) put('teller', t, 'plain');
  for (const [, t] of Object.values(ENDINGS)) put('teller', t, 'plain');
  for (const x of SUSPECTS) put('teller', SAY.truth(x), 'plain');
  for (const [a, b, ...lines] of TALKS)
    lines.forEach((t, i) => put(i % 2 ? b : a, t, /!/.test(t) ? 'glad' : /[?]$/.test(t) ? 'ask' : 'warm'));
  for (const x of [null, 'player', ...SUSPECTS]) put('crier', paperCry(x), 'shout');
  for (const [id, list] of Object.entries(STRANGERS)) for (const t of list) put(id, t, 'angry');
  for (const id of ['s1', 's2', 's3', 's4'])
    for (const [k, list] of Object.entries(PASSER))
      for (const t of list)
        put(
          id,
          t,
          {
            brush: 'plain',
            bump: 'angry',
            shove: 'angry',
            fall: 'shock',
            again: 'angry',
            hit: 'afraid',
            saw: 'shock',
            soak: 'angry',
            swim: 'shock',
            rough: 'shout',
          }[k],
        );
  for (const id of ['s1', 's2', 's3', 's4'])
    for (const [k, list] of Object.entries(HOUSE))
      for (const t of list)
        put(
          id,
          t,
          {
            in: 'warm',
            out: 'shout',
            wardens: 'angry',
            night: 'angry',
            no: 'cold',
            tomorrow: 'plain',
            late: 'warm',
            call: 'warm',
            gift: 'glad',
            turned: 'sad',
            leave: 'warm',
            quiet: 'plain',
            good: 'glad',
            bad: 'sly',
          }[k],
        );
  for (const id of ['s1', 's2', 's3', 's4'])
    for (const { on, lines } of STREET)
      for (const t of lines)
        put(id, t, on === 'known' ? 'hush' : /!/.test(t) ? 'shock' : /[?]$/.test(t) ? 'ask' : on === 'liked' ? 'warm' : 'plain');
  for (const id of ['s1', 's2', 's3', 's4'])
    for (const [k, list] of Object.entries(DAY))
      for (const t of list) put(id, t, { reply: 'ask', gone: 'shock', rain: 'sad' }[k] ?? 'hush');
  for (const [id, set] of Object.entries(JACKED))
    for (const [k, list] of Object.entries(set))
      for (const t of list) put(id, t, { hauled: 'shock', shout: 'shout', flee: 'afraid', report: 'cold', told: 'angry' }[k]);
  for (const [id, list] of Object.entries(HELPED)) for (const t of list) put(id, t, 'thanks');
  for (const [id, lines] of Object.entries(COUNTER))
    for (const [k, list] of Object.entries(lines))
      for (const t of list)
        put(
          id,
          t,
          {
            first: 'warm',
            back: 'warm',
            regular: 'glad',
            wary: 'sly',
            sold: 'thanks',
            short: 'sad',
            chair: 'plain',
            closing: 'plain',
            cut: 'glad',
            unpaid: 'warn',
            thief: 'cold',
            squared: 'thanks',
            tip: 'thanks',
            asked: 'glad',
            news: 'hush',
            loud: 'hush',
            quiet: 'warm',
          }[k],
        ); // behind the counters
  return all;
}
