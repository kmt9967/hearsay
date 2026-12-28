// Title, pause, options, help and the hearing.
import { BY_ID, JURORS } from '../core/cast.js';
import { MOTIVE } from '../core/case.js';
import { ENDINGS, INTRO } from '../core/lines.js';
import { manner, SAY } from '../core/speech.js';
import { RANK } from '../audio/voices.js';
import { retell, worstAbout } from '../core/talk.js';
import { codeOf, keyName, rebind } from '../input.js';
import { $, chain, face, fill, first, h } from './dom.js';

const controls = (k) => [
  [['up', 'left', 'down', 'right'].map(k).join(' '), 'Walk, or drive'],
  ['Mouse', `Look around (${k('lookl')} and ${k('lookr')} also turn)`],
  [k('run'), 'Run'],
  [k('act'), 'Do the first thing on offer. Hold it for slow work'],
  ['1 to 9', 'Choose another thing on offer'],
  [k('brake'), 'Handbrake'],
  [k('book'), 'Notebook: the Wire, jury, case, work and map'],
  [k('map'), 'Map'],
  [k('auto'), 'Walk to the marker by yourself'],
  [k('view'), 'Camera near or far'],
  [k('horn'), 'Horn'],
  [`${k('sigl')} ${k('sigr')} ${k('hazard')}`, 'Indicate left or right, hazard lights (they cancel as the wheel comes back)'],
  [k('bag'), 'Eat, drink or bandage: the best of what is in your pockets'],
  [k('torch'), 'Torch on or off, once you have one'],
  [k('brolly'), 'Umbrella: use it when it rains, or leave it closed, once you have one'],
  ['Esc', 'Pause'],
];
const KEYS = {
  up: 'Forward',
  down: 'Back',
  left: 'Left',
  right: 'Right',
  run: 'Run',
  act: 'Do it',
  brake: 'Jump, or handbrake',
  book: 'Notebook',
  map: 'Map',
  auto: 'Walk to the marker',
  view: 'Camera near or far',
  lookl: 'Turn left',
  lookr: 'Turn right',
  horn: 'Horn',
  sigl: 'Indicate left',
  sigr: 'Indicate right',
  hazard: 'Hazard lights',
  bag: 'Use your pockets',
  torch: 'Torch',
  brolly: 'Umbrella',
};
const OPTIONS = [
  ['', 'Sound'],
  ['volume', 'Master volume', 'range'],
  ['dialogue', 'Dialogue', 'range'],
  ['music', 'Music', 'range'],
  ['effects', 'Sound effects', 'range'],
  ['ambience', 'Sea, weather and town', 'range'],
  ['subtitles', 'Subtitles', 'check'],
  ['myVoice', 'Your character speaks', 'check'],
  ['', 'Picture'],
  ['quality', 'Picture', 'pick', ['ultra', 'high', 'medium', 'low', 'phone']],
  ['frames', 'Pictures a second', 'pick', ['as many as it can', 'a steady 30']],
  ['calm', 'Calm camera (less movement)', 'check'],
  ['', 'Reading'],
  ['text', 'Text size', 'range', 0.85, 1.5],
  ['stay', 'How long messages stay', 'range', 1, 3],
  ['colours', 'Colours for good and bad', 'pick', ['red and green', 'orange and blue']],
  ['contrast', 'High contrast', 'check'],
  ['', 'Playing'],
  ['speed', 'Speed of the town', 'range', 0.5, 1],
  ['tap', 'Slow work without holding the key', 'check'],
  ['look', 'Look speed', 'range', 0.3, 2.5],
  ['invert', 'Invert look up and down', 'check'],
  ['alwaysRun', 'Always run', 'check'],
];
const button = (label, onclick, cls = '') => h('button', { class: `big ${cls}`, onclick }, label);

export class Screens {
  constructor(app) {
    this.app = app;
  }
  show(name, ...args) {
    const e = $('#screen');
    if (this.reading) {
      this.reading = null;
      this.app.sound.voices.quiet();
    }
    e.hidden = false;
    e.className = name;
    fill(e, this[name](...args));
    e.scrollTop = 0;
    (e.querySelector('.big') ?? e.querySelector('button'))?.focus({ preventScroll: true });
  }
  hide() {
    $('#screen').hidden = true;
    this.reading = null;
  }
  /** Reads lines aloud one after another: [who, text, element]. Each lights up while it is read. Pressing a button, or leaving, ends it. */
  async read(lines, pause = 250) {
    const mine = (this.reading = {}),
      { voices } = this.app.sound;
    for (const [who, text, e] of lines) {
      if (this.reading !== mine) return;
      e?.classList.remove('wait');
      e?.classList.add('now');
      const s = voices.say(who, text, { rank: RANK.TALK });
      await Promise.all([s?.done, new Promise((r) => setTimeout(r, 900))]);
      e?.classList.remove('now');
      await new Promise((r) => setTimeout(r, pause));
    }
  }
  back(to) {
    return button('Back', () => this.show(to), 'quiet');
  }

  title() {
    const saved = this.app.saved();
    return [
      h('h1', {}, 'Hearsay'),
      h('p', { class: 'tag' }, 'An open town where the only wanted level is what people say about you.'),
      h(
        'nav',
        {},
        saved && button('Continue', () => this.app.resume()),
        button('New game', () => this.show('intro')),
        button('How to play', () => this.show('help', 'title'), 'quiet'),
        button('Options', () => this.show('options', 'title'), 'quiet'),
        button('Credits', () => this.show('credits'), 'quiet'),
      ),
      h('p', { class: 'fine' }, 'Keyboard and mouse, or a gamepad. About 25 minutes. Every game has a different culprit.'),
    ];
  }
  credits() {
    const by = (name, id, who) =>
      h(
        'li',
        {},
        h('a', { href: `https://sketchfab.com/3d-models/${id}`, target: '_blank', rel: 'noopener' }, name),
        ` by ${who}`,
      );
    return [
      h(
        'div',
        { class: 'sheet' },
        h('h2', {}, 'Credits'),
        h('p', {}, 'Hearsay is by team Teqprotech, made with Claude. The town, story, sound and music were made for this game.'),
        h(
          'p',
          {},
          'The voices are computer generated with Kokoro-82M by hexgrad (Apache License 2.0). No real person is imitated.',
        ),
        h('h3', {}, 'People'),
        h('p', {}, 'Bodies and movements from the Microsoft Rocketbox Avatar Library, MIT licence, with changed clothes.'),
        h('h3', {}, 'Cars'),
        h(
          'ul',
          {},
          by('GAZ 21 Volga', '12c336887d8d4abd908a464fc656cdfd', 'Daniel_Bakunin'),
          by('Cadillac 75 Sedan 1953', '2935f8faa5f64ce4a3bd65af0f925c21', 'ROH3D'),
          by('French delivery van', 'a350a422d200485ea57778dc42139edc', 'Daniel Zhabotinsky'),
          by("Fairheaven LT '80 Cop Cruiser", '61766c1e6e1e4b2b803c174f33433a74', 'Daniel Zhabotinsky'),
          by("Canyon '75 Taxi", '9e8f92a215784f3d8aaaaeab1bef54c4', 'Daniel Zhabotinsky'),
          by("Shvan '92 Ambulance", '2856dd3c61f940909dced9a5c0379484', 'Daniel Zhabotinsky'),
          by("Riverside '88", '8509a7f82665442592627940b7a1cfab', 'Daniel Zhabotinsky'),
          by("Phoenix 455 '71", '955edc733c6d44fabc0ad7c246a15896', 'Daniel Zhabotinsky'),
          by("Duntov '57", 'a6840c4f4b4b45ca805d0f76e809f042', 'Daniel Zhabotinsky'),
          by("Conquer '89 Pickup", '6c48c94be8974dc7a5932f697c0ba68f', 'Daniel Zhabotinsky'),
          by("Bokaroo '67", '22015d1863d6455aa31cfd738b972c50', 'Daniel Zhabotinsky'),
          by("Ace '11", '055ff8a21b8d4d279debca089e2fafcd', 'Daniel Zhabotinsky'),
          by("Fairheaven SW '84", 'aa0becb6e854422596cac6b21bf79787', 'Daniel Zhabotinsky'),
          by("LCT 3000 '95", '663a0953c038434a918cb85725c88ffa', 'Daniel Zhabotinsky'),
        ),
        h('p', {}, 'Creative Commons Attribution 4.0. Simplified, recoloured, plates and emblems painted over, doors cut out.'),
        h('h3', {}, 'Motorcycles and bicycles'),
        h(
          'ul',
          {},
          by('Motorcycle', 'fab401e6e0a14c88a3f3bc994627e313', 'Jenna-W'),
          by('Piaggio SI Scooter', 'fe75689a108744b7acf5003d677d4c8e', 'Tomasoo'),
          by('bicycle', 'e559f6bccecf44a2b73e1da8ffce6b66', 'CvO'),
          by('Mountain Bike', '605ad79beee1414da64f7f012a394610', 'sflyds'),
          by('Honda CB 750 F Super Sport 1970', 'f121301624174b179ca4d50158797b03', 'Alex.Ka.'),
          by('1990 Fatboy inspired Cruiser Motorcycle', 'a38557914e324e418a407071eaedf6ec', 'alpha_0816'),
        ),
        h('h3', {}, 'Surfaces and type'),
        h(
          'p',
          {},
          'Photographs of brick, stone, wood and leaves from Poly Haven, CC0. Bricolage Grotesque and Atkinson Hyperlegible, SIL Open Font License. Drawn with three.js.',
        ),
        h('p', {}, h('a', { href: 'credits.txt', target: '_blank' }, 'Full licence texts')),
        h('nav', {}, this.back('title')),
      ),
    ];
  }
  intro() {
    const lines = INTRO.map((t, i) => h('p', { class: 'say', style: `animation-delay:${i * 0.9}s` }, t));
    for (const id of ['teller', 'you', 'odile']) this.app.sound.voices.want(id);
    this.app.sound.voices.more('odile');
    setTimeout(() => $('#screen').className === 'intro' && this.read(INTRO.map((t, i) => ['teller', t, lines[i]])), 350);
    return [
      h(
        'div',
        { class: 'sheet' },
        lines,
        h(
          'nav',
          {},
          button('Step outside', () => this.app.begin()),
          this.back('title'),
        ),
      ),
    ];
  }
  help(from = 'title') {
    return [
      h(
        'div',
        { class: 'sheet' },
        h('h2', {}, 'How to play'),
        h(
          'p',
          {},
          'Nobody in Saltmarrow knows anything they have not seen or been told. If nobody sees you take a car, it did not happen. If one person does, they will tell someone, and that person may get it wrong.',
        ),
        h(
          'p',
          {},
          'Wardens chase the description they were given. Change your coat or paint the van, and the story stops fitting.',
        ),
        h(
          'p',
          {},
          'You win by turning four of seven jurors: show them proof, do good where people can see it, and let the town carry it for you.',
        ),
        h(
          'dl',
          {},
          controls((n) => keyName(codeOf(this.app.options, n))).map(([k, t]) => [h('dt', {}, k), h('dd', {}, t)]),
        ),
        h('nav', {}, this.back(from)),
      ),
    ];
  }
  options(from = 'title') {
    const o = this.app.options,
      set = (k, v) => {
        o[k] = v;
        this.app.applyOptions();
      };
    return [
      h(
        'div',
        { class: 'sheet' },
        h('h2', {}, 'Options'),
        h(
          'div',
          { class: 'opts' },
          OPTIONS.map(([k, name, kind, a, b]) =>
            !k
              ? h('h3', {}, name)
              : h(
                  'label',
                  {},
                  h('span', {}, name),
                  kind === 'range'
                    ? h('input', {
                        type: 'range',
                        min: a ?? 0,
                        max: b ?? 1,
                        step: 0.05,
                        value: o[k],
                        oninput: (e) => set(k, +e.target.value),
                      })
                    : kind === 'pick'
                      ? h(
                          'select',
                          { onchange: (e) => set(k, e.target.value) },
                          a.map((v) => h('option', { value: v, selected: v === o[k] }, v[0].toUpperCase() + v.slice(1))),
                        )
                      : h('input', { type: 'checkbox', checked: o[k], onchange: (e) => set(k, e.target.checked) }),
                ),
          ),
        ),
        h('p', { class: 'fine' }, this.drawing()),
        h(
          'nav',
          {},
          button('Keys', () => this.show('keys', from), 'quiet'),
          button('Back', () => (o.quality === this.app.view.quality ? this.show(from) : this.app.restart()), 'quiet'),
        ),
      ),
    ];
  }
  drawing() {
    const r = this.app.view.report();
    return `The town is drawn at ${r.width} by ${r.height}${r.frames ? `, about ${Math.round(r.average)} pictures a second` : ''}. Lower picture settings run faster. A new one starts when you go back.`;
  }
  /** Choose a row, then press the new key. Esc leaves it as it was. */
  keys(from = 'title') {
    const o = this.app.options,
      note = h('p', { role: 'status' }, 'Choose an action, then press its new key. Arrow keys, Enter and Esc always work.');
    const rows = Object.entries(KEYS).map(([name, label]) => [name, label, h('kbd', {})]),
      draw = () =>
        rows.forEach(([name, , key]) => {
          key.textContent = keyName(codeOf(o, name));
        });
    const listen = (name, label, row) => {
      note.textContent = `Press the new key for "${label}", or Esc to keep it.`;
      row.classList.add('wait');
      const done = (e) => {
        if (e.type === 'keydown') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (e.code === 'Escape') note.textContent = 'Nothing changed.';
          else if (!rebind(o, name, e.code)) {
            note.textContent = `${keyName(e.code)} is taken by the game. Try another key.`;
            return;
          } else {
            this.app.applyOptions();
            note.textContent = `${label} is now ${keyName(e.code)}.`;
          }
        }
        row.classList.remove('wait');
        removeEventListener('keydown', done, true);
        removeEventListener('pointerdown', done, true);
        draw();
      };
      addEventListener('keydown', done, true);
      addEventListener('pointerdown', done, true);
    };
    draw();
    return [
      h(
        'div',
        { class: 'sheet' },
        h('h2', {}, 'Keys'),
        note,
        h(
          'div',
          { class: 'keys' },
          rows.map(([name, label, key]) =>
            h('button', { onclick: (e) => listen(name, label, e.currentTarget) }, h('span', {}, label), key),
          ),
        ),
        h(
          'nav',
          {},
          button(
            'Put them back',
            () => {
              o.keys = {};
              this.app.applyOptions();
              draw();
              note.textContent = 'All keys are as they were at the start.';
            },
            'quiet',
          ),
          button('Back', () => this.show('options', from), 'quiet'),
        ),
      ),
    ];
  }
  pause() {
    return [
      h(
        'div',
        { class: 'sheet' },
        h('h2', {}, 'Paused'),
        h(
          'nav',
          {},
          button('Back to town', () => this.app.mode('play')),
          button('How to play', () => this.show('help', 'pause'), 'quiet'),
          button('Options', () => this.show('options', 'pause'), 'quiet'),
          button(
            'Save and leave',
            () => {
              this.app.save();
              this.app.toTitle();
            },
            'quiet',
          ),
        ),
      ),
    ];
  }

  /** The hearing: each juror says what they believe and where it came from. */
  hearing() {
    const s = this.app.game.state,
      e = s.ended,
      [title, text] = ENDINGS[e.how],
      left = e.how === 'left';
    const aloud = !!this.app.options.volume && !!this.app.options.dialogue && this.app.sound.ctx?.state === 'running',
      script = [];
    const votes = left
      ? []
      : e.votes.map((v, i) => {
          const bad = worstAbout(s, v.id, this.app.game.look()),
            why = bad ? retell(v.id, bad[1]) : null,
            path = bad ? chain(s, v.id, bad[0]) : [];
          const vote = SAY.vote(v.blames === 'player' ? 'player' : v.clears ? v.blames : null),
            li = h(
              'li',
              { class: `${v.clears ? 'y' : 'n'}${aloud ? ' wait' : ''}`, style: aloud ? '' : `animation-delay:${1 + i * 1.1}s` },
              face(v.id, 60),
              h(
                'div',
                {},
                h('b', {}, `${BY_ID[v.id].name}: ${v.clears ? 'clears you' : 'against you'}`),
                h('span', {}, `"${manner(v.id, vote)}"`),
                why && h('small', {}, `${why}${path.length > 1 ? ` (${path.map(first).join(' → ')})` : ''}`),
              ),
            );
          script.push([v.id, why ? `${vote} ${why}` : vote, li]);
          return li;
        });
    const wait = left ? 0.4 : 1.6 + JURORS.length * 1.1;
    const truth = SAY.truth(s.culprit),
      end = h(
        'div',
        { class: `verdict ${e.how}${aloud ? ' wait' : ''}`, style: aloud ? '' : `animation-delay:${wait}s` },
        h('h1', {}, title),
        h('p', {}, text),
        h('p', {}, truth),
        h(
          'p',
          { class: 'fine' },
          `Jobs done ${s.stats.jobs}. Proof found ${s.clues.length} of 4. Rumours started ${s.stats.rumours}. Times arrested ${s.stats.arrests}.`,
        ),
        h(
          'nav',
          {},
          button('Play again', () => this.show('intro')),
          button('Title', () => this.app.toTitle(), 'quiet'),
        ),
      );
    if (aloud) {
      for (const id of [...JURORS, 'teller']) this.app.sound.voices.more(id);
      script.push(['teller', `${text} ${truth}`, end]);
      setTimeout(() => this.read(script, 350), 1400);
      $('#screen').onclick = () => {
        $('#screen').onclick = null;
        document.querySelectorAll('#screen .wait').forEach((n) => n.classList.remove('wait'));
      };
    } // a click shows everything at once
    return [
      h(
        'div',
        { class: 'sheet wide' },
        h('h2', {}, left ? 'The morning boat' : 'The hearing, noon on day 4'),
        h('ol', { class: 'votes' }, votes),
        end,
      ),
    ];
  }
}
