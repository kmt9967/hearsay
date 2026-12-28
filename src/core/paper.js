// The Saltmarrow Bell. Juno prints what she believes, so whoever reaches her the day before reaches the whole town at breakfast.
import { BY_ID, CAST, JURORS } from './cast.js';
import { KINDS, NAMES, persuade, verdictOf } from './mind.js';
import { kindAt } from './weather.js';

export const EDITOR = 'juno';
const SURE = { player: 0.5, other: 0.3 }; // below this she prints no name; a stranger cannot sue, so she is careful
const name = (id) => BY_ID[id].name;

export function printPaper(game) {
  const s = game.state,
    m = s.minds[EDITOR],
    hours = s.t / game.HOUR,
    top = NAMES.reduce((a, b) => (m.guilt[b] > m.guilt[a] ? b : a)),
    sure = m.guilt[top];
  const issue = { day: game.day(), top: sure < (top === 'player' ? SURE.player : SURE.other) ? null : top, stories: [] };
  issue.head = !issue.top
    ? 'Who burned the Marigold? Nobody can say'
    : top === 'player'
      ? 'Newcomer has questions to answer over the Marigold'
      : `Where was ${name(top)} when the Marigold burned?`;
  issue.lead = !issue.top
    ? 'Five names go round this town and not one of them sticks. This paper will not guess.'
    : top === 'player'
      ? 'The ferry burned on the night a stranger came ashore. This paper hears the same thing in every street.'
      : `This paper has heard a good deal about ${name(top).split(' ')[0]}, the ${BY_ID[top].role}, and thinks the jury should hear it too.`;

  // Readers move a little towards what is printed. She has no hold over anyone who thinks little of her.
  let moved = 0;
  if (issue.top)
    for (const p of CAST)
      if (p.id !== EDITOR && p.id !== top)
        moved += persuade(s, p.id, top, (top === 'player' ? 0.02 : 0.05) + 0.05 * sure) > 0 ? 1 : 0;

  // The street news is the strongest story she has heard since the last edition, and now everybody has heard it.
  const fresh = Object.entries(m.beliefs)
    .filter(([, b]) => s.t - b.t < 26 * game.HOUR && b.kind !== 'story' && b.conf > 0.3)
    .sort((a, b) => b[1].conf * b[1].sev - a[1].conf * a[1].sev)[0];
  if (fresh) {
    const [id, b] = fresh,
      who =
        b.who === 'player'
          ? 'The newcomer'
          : b.paint
            ? `Somebody in a ${b.paint} car`
            : b.coat
              ? `Somebody in a ${b.coat} coat`
              : 'Somebody';
    issue.stories.push(`${who} ${KINDS[b.kind].text}.`);
    issue.good = !!b.good;
    for (const p of CAST)
      if (!s.minds[p.id].beliefs[id])
        s.minds[p.id].beliefs[id] = { ...b, conf: b.conf * 0.55, src: EDITOR, hops: b.hops + 1, t: s.t };
  }
  // Road notes: the rest of what she heard of the roads since the last edition, counted, without names.
  const ROAD = {
    smash: ['a car smashed', 'cars smashed'],
    kerb: ['a lamp post or a bench driven into', 'lamp posts and benches driven into'],
    redlight: ['a red light run', 'red lights run'],
    splash: ['somebody soaked by a car', 'people soaked by cars'],
    theft: ['a car taken', 'cars taken'],
    knock: ['somebody run down', 'people run down'],
  };
  const road = {};
  for (const [id, b] of Object.entries(m.beliefs))
    if (ROAD[b.kind] && s.t - b.t < 26 * game.HOUR && b.conf > 0.3 && id !== fresh?.[0]) road[b.kind] = (road[b.kind] ?? 0) + 1;
  const notes = Object.entries(road).map(([k, n]) =>
    n === 1 ? ROAD[k][0] : `${['', '', 'two', 'three', 'four', 'five'][n] ?? n} ${ROAD[k][1]}`,
  );
  if (notes.length) {
    issue.stories.push(
      `On the roads since yesterday: ${notes.length > 1 ? `${notes.slice(0, -1).join(', ')} and ${notes.at(-1)}` : notes[0]}. Mind how you drive.`,
    );
    issue.roads = road;
  }
  if (s.night?.spoke && game.day() === 3)
    issue.stories.unshift(
      s.night.spoke === 'proof'
        ? `On Lantern Night the newcomer named ${name(s.culprit)} in front of everybody.`
        : 'On Lantern Night the newcomer took the step and swore they did not do it.',
    );
  const clear = JURORS.filter((j) => verdictOf(s, j).clears).length;
  issue.stories.push(
    `If the jury sat this morning, ${['none', 'one', 'two', 'three', 'four', 'five', 'six', 'all'][clear]} of the seven would clear the newcomer.`,
  );
  const sky = [...new Set([1, 4, 7, 10].map((h) => kindAt(s.seed, hours + h)))];
  issue.sky =
    sky.length === 1 && sky[0] === 'clear'
      ? 'Clear all day.'
      : `Expect ${sky.filter((k) => k !== 'clear').join(' and ')} before nightfall.`;
  (s.papers ??= []).unshift(issue);
  game.emit('paper', { issue });
  return issue;
}
