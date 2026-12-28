// The jukebox in the Drowned Bell and the piano in the lobby of the Grand. Five tunes, written for this game: the notes are
// here, so that whoever plays them has the right hands on the keys; audio/town.js makes the sound. A coin starts one, it
// is heard by everybody in the room, and it ends by itself.
import { CAST } from './cast.js';
import { ROOMS, roomSpot } from './rooms.js';
import { SHUT } from './city.js';

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 },
  note = (n) => {
    const m = /^([A-G])(#|b)?(\d)$/.exec(n);
    return 12 * (+m[3] + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };
const SHAPE = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11] };
const chord = (c) => {
  const m = /^([A-G])(#|b)?(.*)$/.exec(c),
    root = 36 + ((STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12);
  return { root, tones: SHAPE[m[3]].map((k) => root + 24 + k) };
};
/** Each: beats in a bar, beats a minute, how the band under it plays, the chords bar by bar, and the melody bar by bar (a note, and its beats if not one; `-` is a rest). */
const BOOK = [
  {
    id: 'quay',
    name: 'Lamplight on the Quay',
    beats: 3,
    bpm: 138,
    feel: 'waltz',
    form: 'ABAB',
    A: ['G Em C D G Em D G', 'B4:2 D5|G5:2 E5|E5 D5 C5|D5:3|B4:2 D5|E5 G5 B5|A5 F#5 D5|G5:3'],
    B: ['C G Am Em C G A7 D', 'E5:2 C5|D5:2 B4|C5 B4 A4|B4:3|E5 F#5 G5|D5:2 G5|E5 C#5 A4|D5:3'],
  },
  {
    id: 'salt',
    name: 'Salt in My Shoes',
    beats: 4,
    bpm: 122,
    feel: 'shuffle',
    form: 'AA',
    A: [
      'A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7',
      '- C5:.5 D5:.5 E5 A4|- C5:.5 D5:.5 E5:2|G5 E5:.5 D5:.5 C5 A4|-:4|- D5:.5 E5:.5 F#5 A4|- D5:.5 E5:.5 C5:2|- C5:.5 D5:.5 E5 G5|E5:.5 D5:.5 C5 A4:2|B4 D5 E5 G#5|F#5 D5 C5 A4|C5:.5 C#5:.5 E5 A4:2|B4:2 G#4:2',
    ],
  },
  {
    id: 'ferry',
    name: 'The Last Ferry Home',
    beats: 4,
    bpm: 80,
    feel: 'slow',
    form: 'AB',
    A: [
      'FM7 Dm7 Gm7 C7 Am7 Dm7 Gm7 C7',
      'A4 C5 E5:2|D5:1.5 C5:.5 A4:2|Bb4 D5 F5:1.5 D5:.5|E5:3 -|G5:1.5 E5:.5 C5:2|F5 E5 D5 A4|Bb4 A4 G4 D5|C5:4',
    ],
    B: [
      'Bb Am7 Gm7 F Bb Am7 Gm7 F',
      'D5:1.5 F5:.5 F5:2|E5:1.5 C5:.5 C5:2|D5 Bb4 G4 A4|A4:4|D5 F5 G5:1.5 F5:.5|E5 C5 A4:2|Bb4:1.5 A4:.5 G4 E4|F4:4',
    ],
  },
  {
    id: 'told',
    name: 'Nobody Told Me So',
    beats: 4,
    bpm: 152,
    feel: 'swing',
    form: 'ABA',
    A: [
      'C Am7 Dm7 G7 C Am7 G7 C',
      'E5:1.5 G5:.5 A5 G5|E5 C5:2 -|F5:1.5 A5:.5 A5 F5|D5 B4:2 -|E5 E5:.5 G5:.5 C6 A5|G5 E5 C5 A4|B4 D5 F5 B4|C5:3 -',
    ],
    B: ['F C D7 G7 F C D7 G7', 'A5 F5 C5 F5|G5 E5:3|F#5 A5 D5 F#5|G5:3 -|A5 A5:.5 G5:.5 F5 C5|E5 G5 C5:2|D5 F#5 A5 C6|B5:2 G5:2'],
  },
  {
    id: 'market',
    name: 'Market Morning',
    beats: 6,
    bpm: 330,
    feel: 'jig',
    form: 'AABB',
    A: [
      'D D G A D Bm A D',
      'D5 F#5 A5 A5 F#5 D5|E5 F#5 D5 A4:3|B4 D5 G5 G5 F#5 E5|C#5 E5 A5 E5:3|F#5 A5 F#5 D5 F#5 A5|B5 A5 F#5 D5:3|E5 G5 E5 C#5 A4 C#5|D5:3 D5:3',
    ],
    B: [
      'G D Em A G D A D',
      'B5:2 G5 D5 G5 B5|A5:2 F#5 D5:3|G5 F#5 E5 B4 E5 G5|A5 G5 E5 C#5:3|B5 G5 B5 A5 G5 E5|F#5 A5 D5 F#5:3|E5 F#5 G5 A5 G5 C#5|D5:3 -:3',
    ],
  },
];
/** The whole of a tune, worked out once: [when, which note, how long, how loud, played by], with the times in seconds. Parts: `lead`, `bass`, `chord`, and `brush` for the drums. */
function score(b) {
  const out = [],
    beat = 60 / b.bpm;
  let bar = 0;
  const late = (k) =>
    (b.feel === 'shuffle' || b.feel === 'swing') && Math.abs((k % 1) - .5) < .01
      ? .16
      : 0; /* swung: the second half of a beat comes late */
  for (const part of b.form) {
    const chords = b[part][0].split(' '),
      lines = b[part][1].split('|');
    chords.forEach((c, n) => {
      const at = bar++ * b.beats * beat,
        { root, tones } = chord(c);
      let k = 0;
      for (const w of lines[n].split(' ')) {
        const [q, len = 1] = w.split(':');
        if (q !== '-') out.push([at + (k + late(k)) * beat, note(q), +len * beat * .94, k === 0 ? 1 : .85, 'lead']);
        k += +len;
      }
      if (Math.abs(k - b.beats) > 1e-6) throw new Error(`tunes.js: bar ${n + 1} of ${part} in ${b.id} has ${k} beats`);
      const bass = (q, m, len, g = 1) => out.push([at + q * beat, m, len * beat, g, 'bass']),
        comp = (q, len, g = 1) => {
          for (const m of tones.slice(b.feel === 'jig' ? 0 : 1)) out.push([at + (q + late(q)) * beat, m, len * beat, g, 'chord']);
        },
        brush = (q, g) => out.push([at + (q + late(q)) * beat, 0, .05, g, 'brush']);
      if (b.feel === 'waltz') {
        bass(0, root, 1.6);
        comp(1, .7);
        comp(2, .7, .8);
        brush(1, .5);
        brush(2, .5);
      } else if (b.feel === 'slow') {
        bass(0, root, 1.9);
        bass(2, root + 7, 1.8, .8);
        comp(0, 3.6, .8);
        brush(1, .4);
        brush(3, .5);
      } else if (b.feel === 'jig') {
        bass(0, root, 2);
        bass(3, root + 7, 2, .8);
        comp(2, .8, .8);
        comp(5, .8, .8);
        brush(0, .5);
        brush(3, .5);
      } else {
        const third = tones[1] - 24,
          W = b.feel === 'shuffle' ? [root, third, root + 7, root + 9] : [root, root + 7, third, root + 7];
        W.forEach((m, q) => bass(q, m, .85, q ? .85 : 1));
        comp(1, .4);
        comp(2.5, .35, .7);
        brush(0, .3);
        brush(1, .7);
        brush(1.5, .35);
        brush(2, .3);
        brush(3, .7);
        brush(3.5, .35);
      }
    });
  }
  return { notes: out.sort((p, q) => p[0] - q[0]), len: +(bar * b.beats * beat + 1.4).toFixed(2) };
}
export const TUNES = BOOK.map((b) => ({ id: b.id, name: b.name, ...score(b) }));
export const tuneOf = (id) => TUNES.find((t) => t.id === id);
export const COIN = 1;
/** What is playing, and how far into it we are, or null. */
export const playing = (s) => (s.tune && s.t - s.tune.t0 < (tuneOf(s.tune.k)?.len ?? 0) ? s.tune : null);

const front = (kind, room, off) => {
    const r = ROOMS[room],
      q = r.things.find((t) => t.kind === kind).piece,
      f = q.deep / 2 + off;
    return { x: q.x + Math.sin(q.a) * f, z: q.z + Math.cos(q.a) * f, a: q.a + Math.PI };
  },
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Where you stand at the jukebox, and where you sit at the piano. */
export const JUKE = front('juke', 'bar', .5),
  STOOL = { ...front('piano', 'grand', .42), top: .46 };
/** At the end of the bench nearer the door: you slide onto it from there. From behind, you walked through it. */
export const BESIDE = [-.7, .7]
  .map((o) => ({ x: STOOL.x + Math.cos(STOOL.a) * o, z: STOOL.z - Math.sin(STOOL.a) * o, a: STOOL.a }))
  .sort((p, q) => dist(p, ROOMS.grand.door) - dist(q, ROOMS.grand.door))[0];

export function tuneActions(game) {
  const s = game.state,
    p = s.player,
    now = playing(s),
    out = [];
  if (p.sitting?.piano) {
    for (const t of TUNES)
      out.push(
        now?.k === t.id
          ? { id: 'tune:off', label: `Stop playing “${t.name}”` }
          : { id: `tune:${t.id}`, label: `Play “${t.name}”` },
      );
    return out;
  }
  if (p.sitting || p.tray) return out;
  if (p.room === 'bar' && dist(p, JUKE) < 1.1)
    for (const t of TUNES)
      out.push(
        now?.k === t.id && now.room === 'bar'
          ? { id: `tune:${t.id}`, label: `“${t.name}” is playing`, off: true }
          : { id: `tune:${t.id}`, label: `Put on “${t.name}” (${COIN})`, off: s.money < COIN },
      );
  if (p.room === 'grand' && !(s.pianist && s.pianist.phase !== 'off') && (dist(p, BESIDE) < 1.1 || dist(p, STOOL) < 1.1))
    out.push({ id: 'tune:sit', label: 'Sit down at the piano' });
  return out;
}
export function tuneAct(game, k) {
  const s = game.state,
    p = s.player;
  if (k === 'sit') {
    p.sitting = { x: BESIDE.x, z: BESIDE.z, a: STOOL.a, piano: true, bench: { ...STOOL } };
    Object.assign(p, { x: BESIDE.x, z: BESIDE.z, a: STOOL.a, vx: 0, vz: 0 });
    game.emit('sat', {});
    return;
  }
  if (k === 'off') {
    s.tune = null;
    return;
  }
  if (!p.sitting?.piano) {
    s.money -= COIN;
    start(game, 'bar', k, 'you');
    const day = game.day();
    for (const c of CAST) if (s.jukeDay !== day && roomSpot(s, c.id)) s.minds[c.id].favour += 1;
    s.jukeDay = day;
  } /* whoever is in the pub likes you a little better for it, once a day */
  else start(game, 'grand', k, 'you');
}
export function start(game, room, k, by) {
  const s = game.state;
  s.tune = { room, k, t0: s.t, by };
  game.emit('tune', { room, k, by, name: tuneOf(k).name });
}
/** Those who can hear the piano: whoever sits, stands or works in the lobby. */
const listeners = (game, room) =>
  (game.state.walkers ?? []).filter((w) => w.inside && w.goal === room).length +
  CAST.filter((c) => roomSpot(game.state, c.id)).length +
  (game.server(room) ? 1 : 0);
/** A step: a tune ends, or is cut short when the player gets up or the pub shuts. A tune played through in the lobby earns something in the hat, once a day. */
export function tunesStep(game) {
  const s = game.state,
    u = s.tune,
    p = s.player;
  if (!u) return;
  if (u.room === 'grand' && (u.by === 'you' ? !p.sitting?.piano : !s.pianist)) {
    s.tune = null;
    return;
  }
  if (u.room === 'bar' && SHUT.has('bar') && p.room !== 'bar') {
    s.tune = null;
    return;
  }
  if (s.t - u.t0 < tuneOf(u.k).len) return;
  s.tune = null;
  if (u.room !== 'grand') return;
  const n = listeners(game, 'grand'),
    day = game.day(),
    tip = u.by === 'you' && n && s.pianoDay !== day ? Math.min(12, 3 + 2 * n) : 0;
  if (tip) {
    s.money += tip;
    s.pianoDay = day;
  }
  game.emit('played', { name: tuneOf(u.k).name, n, tip, by: u.by });
}
