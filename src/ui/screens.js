// Title, pause, options, help and the hearing.
import { BY_ID, JURORS } from '../core/cast.js';
import { MOTIVE } from '../core/case.js';
import { ENDINGS, INTRO } from '../core/lines.js';
import { retell, worstAbout } from '../core/talk.js';
import { codeOf, keyName, rebind } from '../input.js';
import { $, chain, face, fill, first, h } from './dom.js';

const controls = (k) => [[['up', 'left', 'down', 'right'].map(k).join(' '), 'Walk, or drive'], ['Mouse', `Look around (${k('lookl')} and ${k('lookr')} also turn)`], [k('run'), 'Run'], [k('act'), 'Do the first thing on offer. Hold it for slow work'], ['1 to 9', 'Choose another thing on offer'], [k('brake'), 'Handbrake'], [k('book'), 'Notebook: the Wire, jury, case, work and map'], [k('map'), 'Map'], [k('auto'), 'Walk to the marker by yourself'], ['Esc', 'Pause']];
const KEYS = { up: 'Forward', down: 'Back', left: 'Left', right: 'Right', run: 'Run', act: 'Do it', brake: 'Handbrake', book: 'Notebook', map: 'Map', auto: 'Walk to the marker', lookl: 'Turn left', lookr: 'Turn right' };
const OPTIONS = [
  ['', 'Sound and picture'],
  ['volume', 'Sound', 'range'], ['music', 'Music', 'range'], ['quality', 'Picture', 'pick', ['high', 'medium', 'low']], ['calm', 'Calm camera (less movement)', 'check'],
  ['', 'Reading'],
  ['text', 'Text size', 'range', 0.85, 1.5], ['stay', 'How long messages stay', 'range', 1, 3], ['colours', 'Colours for good and bad', 'pick', ['red and green', 'orange and blue']], ['contrast', 'High contrast', 'check'],
  ['', 'Playing'],
  ['speed', 'Speed of the town', 'range', 0.5, 1], ['tap', 'Slow work without holding the key', 'check'], ['look', 'Look speed', 'range', 0.3, 2.5], ['invert', 'Invert look up and down', 'check'], ['alwaysRun', 'Always run', 'check'],
];
const button = (label, onclick, cls = '') => h('button', { class: `big ${cls}`, onclick }, label);

export class Screens {
  constructor(app) { this.app = app; }
  show(name, ...args) { const e = $('#screen'); e.hidden = false; e.className = name; fill(e, this[name](...args)); e.scrollTop = 0; (e.querySelector('.big') ?? e.querySelector('button'))?.focus({ preventScroll: true }); }
  hide() { $('#screen').hidden = true; }
  back(to) { return button('Back', () => this.show(to), 'quiet'); }

  title() {
    const saved = this.app.saved();
    return [h('h1', {}, 'Hearsay'), h('p', { class: 'tag' }, 'An open town where the only wanted level is what people say about you.'),
      h('nav', {}, saved && button('Continue', () => this.app.resume()), button('New game', () => this.show('intro')), button('How to play', () => this.show('help', 'title'), 'quiet'), button('Options', () => this.show('options', 'title'), 'quiet')),
      h('p', { class: 'fine' }, 'Keyboard and mouse, or a gamepad. About 25 minutes. Every game has a different culprit.')];
  }
  intro() { return [h('div', { class: 'sheet' }, INTRO.map((t, i) => h('p', { class: 'say', style: `animation-delay:${i * 0.9}s` }, t)), h('nav', {}, button('Step outside', () => this.app.begin()), this.back('title')))]; }
  help(from = 'title') {
    return [h('div', { class: 'sheet' }, h('h2', {}, 'How to play'),
      h('p', {}, 'Nobody in Saltmarrow knows anything they have not seen or been told. If nobody sees you take a car, it did not happen. If one person does, they will tell someone, and that person may get it wrong.'),
      h('p', {}, 'Wardens chase the description they were given. Change your coat or paint the van, and the story stops fitting.'),
      h('p', {}, 'You win by turning four of seven jurors: show them proof, do good where people can see it, and let the town carry it for you.'),
      h('dl', {}, controls((n) => keyName(codeOf(this.app.options, n))).map(([k, t]) => [h('dt', {}, k), h('dd', {}, t)])), h('nav', {}, this.back(from)))];
  }
  options(from = 'title') {
    const o = this.app.options, set = (k, v) => { o[k] = v; this.app.applyOptions(); };
    return [h('div', { class: 'sheet' }, h('h2', {}, 'Options'), h('div', { class: 'opts' }, OPTIONS.map(([k, name, kind, a, b]) => !k ? h('h3', {}, name) : h('label', {}, h('span', {}, name),
      kind === 'range' ? h('input', { type: 'range', min: a ?? 0, max: b ?? 1, step: 0.05, value: o[k], oninput: (e) => set(k, +e.target.value) })
        : kind === 'pick' ? h('select', { onchange: (e) => set(k, e.target.value) }, a.map((v) => h('option', { value: v, selected: v === o[k] }, v[0].toUpperCase() + v.slice(1))))
          : h('input', { type: 'checkbox', checked: o[k], onchange: (e) => set(k, e.target.checked) })))), h('nav', {}, button('Keys', () => this.show('keys', from), 'quiet'), this.back(from)))];
  }
  /** Choose a row, then press the new key. Esc leaves it as it was. */
  keys(from = 'title') {
    const o = this.app.options, note = h('p', { role: 'status' }, 'Choose an action, then press its new key. Arrow keys, Enter and Esc always work.');
    const rows = Object.entries(KEYS).map(([name, label]) => [name, label, h('kbd', {})]), draw = () => rows.forEach(([name, , key]) => { key.textContent = keyName(codeOf(o, name)); });
    const listen = (name, label, row) => {
      note.textContent = `Press the new key for "${label}", or Esc to keep it.`; row.classList.add('wait');
      const done = (e) => {
        if (e.type === 'keydown') {
          e.preventDefault(); e.stopImmediatePropagation();
          if (e.code === 'Escape') note.textContent = 'Nothing changed.';
          else if (!rebind(o, name, e.code)) { note.textContent = `${keyName(e.code)} is taken by the game. Try another key.`; return; }
          else { this.app.applyOptions(); note.textContent = `${label} is now ${keyName(e.code)}.`; }
        }
        row.classList.remove('wait'); removeEventListener('keydown', done, true); removeEventListener('pointerdown', done, true); draw();
      };
      addEventListener('keydown', done, true); addEventListener('pointerdown', done, true);
    };
    draw();
    return [h('div', { class: 'sheet' }, h('h2', {}, 'Keys'), note, h('div', { class: 'keys' }, rows.map(([name, label, key]) => h('button', { onclick: (e) => listen(name, label, e.currentTarget) }, h('span', {}, label), key))),
      h('nav', {}, button('Put them back', () => { o.keys = {}; this.app.applyOptions(); draw(); note.textContent = 'All keys are as they were at the start.'; }, 'quiet'), button('Back', () => this.show('options', from), 'quiet')))];
  }
  pause() {
    return [h('div', { class: 'sheet' }, h('h2', {}, 'Paused'), h('nav', {}, button('Back to town', () => this.app.mode('play')), button('How to play', () => this.show('help', 'pause'), 'quiet'), button('Options', () => this.show('options', 'pause'), 'quiet'), button('Save and leave', () => { this.app.save(); this.app.toTitle(); }, 'quiet')))];
  }

  /** The hearing: each juror says what they believe and where it came from. */
  hearing() {
    const s = this.app.game.state, e = s.ended, [title, text] = ENDINGS[e.how], left = e.how === 'left';
    const votes = left ? [] : e.votes.map((v, i) => {
      const bad = worstAbout(s, v.id, this.app.game.look()), why = bad ? retell(v.id, bad[1]) : null, path = bad ? chain(s, v.id, bad[0]) : [];
      return h('li', { class: v.clears ? 'y' : 'n', style: `animation-delay:${1 + i * 1.1}s` }, face(v.id, 60), h('div', {}, h('b', {}, `${BY_ID[v.id].name}: ${v.clears ? 'clears you' : 'against you'}`),
        h('span', {}, v.blames === 'player' ? `"I say it was you."` : v.clears ? `"I say it was ${BY_ID[v.blames].name}."` : '"I am not sure enough to let you go."'), why && h('small', {}, `${why}${path.length > 1 ? ` (${path.map(first).join(' → ')})` : ''}`)));
    });
    const wait = left ? 0.4 : 1.6 + JURORS.length * 1.1;
    return [h('div', { class: 'sheet wide' }, h('h2', {}, left ? 'The morning boat' : 'The hearing, noon on day 4'), h('ol', { class: 'votes' }, votes),
      h('div', { class: `verdict ${e.how}`, style: `animation-delay:${wait}s` }, h('h1', {}, title), h('p', {}, text), h('p', {}, `It was ${BY_ID[s.culprit].name}. ${MOTIVE[s.culprit].why}`),
        h('p', { class: 'fine' }, `Jobs done ${s.stats.jobs}. Proof found ${s.clues.length} of 4. Rumours started ${s.stats.rumours}. Times arrested ${s.stats.arrests}.`),
        h('nav', {}, button('Play again', () => this.show('intro')), button('Title', () => this.app.toTitle(), 'quiet'))))];
  }
}
