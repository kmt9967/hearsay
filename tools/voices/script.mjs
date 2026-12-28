// Writes every sentence that can be said to a file the voice maker reads. Usage: node tools/voices/script.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import '../../src/core/game.js';
import { keyOf, manner, script } from '../../src/core/speech.js';
import { GREET } from '../../src/core/lines.js';
import { MORE } from '../../src/core/greets.js';
import { STREET, TALKS } from '../../src/core/scenes.js';
import { ANSWER, CAUGHT, CHASE, LOST, OWN, SMALL } from '../../src/core/words.js';
const all = script();
await mkdir('.cache/voices', { recursive: true });
await writeFile(
  '.cache/voices/script.json',
  JSON.stringify(
    Object.fromEntries(Object.entries(all).map(([id, m]) => [id, [...m].map(([key, v]) => [key, v.text, v.feel])])),
    null,
    1,
  ),
);
// What somebody can say before you ask them anything goes in the file that is fetched first, the rest in a second one.
const flat = (x) => (typeof x === 'string' ? [x] : Object.values(x ?? {}).flatMap(flat)),
  first = {};
for (const id of Object.keys(all))
  first[id] = OWN[id]
    ? [
        ...new Set(
          [GREET, MORE, OWN, CHASE, LOST, CAUGHT]
            .flatMap((t) => flat(t[id]))
            .concat(
              flat(SMALL),
              ANSWER,
              TALKS.flatMap(([a, b, ...l]) => l.filter((_, i) => (i % 2 ? b : a) === id)),
            )
            .map((t) => keyOf(manner(id, t))),
        ),
      ].filter((k) => all[id].has(k))
    : [...all[id].keys()].filter(
        (k) => !STREET.some((q) => q.lines.some((t) => keyOf(manner(id, t)) === k)),
      ); /* what groups in the street say goes in the second file, fetched when you come near one */
await writeFile('.cache/voices/first.json', JSON.stringify(first));
console.log(
  Object.keys(all).length,
  'speakers,',
  Object.values(all).reduce((n, m) => n + m.size, 0),
  'sentences',
);
