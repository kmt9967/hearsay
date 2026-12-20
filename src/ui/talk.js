// The conversation panel. All rules live in core/talk.js; this only shows them.
import { BY_ID, CAST, JURORS } from '../core/cast.js';
import { manner, yours } from '../core/speech.js';
import { OWN } from '../core/words.js';
import { RANK } from '../audio/voices.js';
import { opening } from '../core/street.js';
import { choose, options, tone } from '../core/talk.js';
import { $, blame, face, fill, first, h, stance } from './dom.js';

export class Talk {
  constructor(app) {
    this.app = app;
    this.sel = 0;
  }
  open(id) {
    this.id = id;
    this.pick = null;
    this.before = this.view();
    this.app.sound.voices.more(id);
    const s = this.app.game.state,
      mood = tone(s, id);
    this.you = null;
    this.app.view.people.temper = { cold: 'cold', plain: 'plain', warm: 'warm' }[mood];
    this.text = opening(this.app.game, id);
    this.mood = '';
    $('#talk').hidden = false;
    this.draw();
    this.speak(this.text);
  }
  /** Them, from where they stand. Waits for `after` to finish. */
  speak(text, after = null) {
    const { sound, view } = this.app,
      id = this.id,
      i = CAST.findIndex((p) => p.id === id),
      at = () => ({ x: view.people.last[i].x, y: 1.6, z: view.people.last[i].z });
    if (!/"/.test(text)) return null;
    return sound.voices.say(id, text, { at, rank: RANK.TALK, after });
  }
  close() {
    $('#talk').hidden = true;
    this.app.game.talkingTo = null;
    if (!this.leaving) this.app.sound.voices.quiet();
    this.leaving = false;
    this.id = null;
  }
  view() {
    const b = blame(this.app.game.state, this.id);
    return b.player;
  }

  draw() {
    const { game } = this.app,
      s = game.state,
      p = BY_ID[this.id],
      b = blame(s, this.id);
    this.items = this.pick
      ? [
          ...this.pick.ids.map((x) => ({ id: `${this.pick.verb}:${x}`, label: BY_ID[x].name })),
          { id: 'back', label: 'Never mind' },
        ]
      : options(game, this.id);
    this.sel = Math.min(this.sel, this.items.length - 1);
    const shift = b.player - this.before,
      moved = Math.abs(shift) > 0.004;
    fill(
      $('#talk'),
      h(
        'header',
        {},
        face(this.id, 72),
        h('div', {}, h('h2', {}, p.name), h('p', {}, `${p.role[0].toUpperCase()}${p.role.slice(1)}. ${stance(s, this.id)}.`)),
        !p.warden &&
          h(
            'div',
            { class: `lean ${b.clears ? 'y' : 'n'}` },
            h('span', {}, JURORS.includes(this.id) ? 'Juror' : 'Blames you'),
            h('b', {}, `${Math.round(b.player * 100)}%`),
            h(
              'small',
              {},
              moved
                ? `${shift < 0 ? '▼' : '▲'} ${Math.abs(Math.round(shift * 100))}`
                : JURORS.includes(this.id)
                  ? b.clears
                    ? 'would clear you'
                    : 'below 34% clears you'
                  : 'sure it was you',
            ),
          ),
      ),
      this.you && this.app.options.subtitles && h('p', { class: 'you' }, h('b', {}, 'You: '), this.you),
      h(
        'p',
        {
          class: `line ${this.mood}`,
          'aria-live': 'polite',
          hidden: !this.app.options.subtitles && !!this.app.sound.voices.saying(this.id),
        },
        this.words(this.text),
      ),
      h(
        'ol',
        {},
        this.items.map((o, i) =>
          h(
            'li',
            {},
            h(
              'button',
              {
                class: i === this.sel ? 'on' : '',
                disabled: !!o.off,
                onclick: () => this.choose(i),
                onmouseenter: () => {
                  this.sel = i;
                  this.mark();
                },
              },
              h('kbd', {}, String(i + 1)),
              o.label,
            ),
          ),
        ),
      ),
    );
  }
  /** On screen as it is said: only what is inside quotation marks is speech. */
  words(text) {
    return text.replace(/"([^"]+)"/g, (_, t) => `"${manner(this.id, t)}"`);
  }
  mark() {
    $('#talk')
      .querySelectorAll('li button')
      .forEach((b, i) => b.classList.toggle('on', i === this.sel));
  }
  step(k) {
    const n = this.items.length;
    do this.sel = (this.sel + k + n) % n;
    while (this.items[this.sel].off);
    this.mark();
    $('#talk').querySelectorAll('li')[this.sel]?.scrollIntoView({ block: 'nearest' });
  }

  /** You say goodbye, and so do they, as you walk off. */
  farewell() {
    const { app } = this,
      id = this.id,
      kind = tone(app.game.state, id) === 'cold' ? 0 : 1;
    app.sound.voices.quiet();
    app.chatter.greeted.set(id, performance.now() / 1000);
    this.leaving = true;
    app.mode('play');
    const me = app.options.myVoice ? app.sound.voices.say('you', yours('bye'), { rank: RANK.CALL }) : null;
    (me?.done ?? Promise.resolve()).then(() => app.now === 'play' && app.hud.say(id, OWN[id].bye[kind], '', 2.4, RANK.CALL));
  }
  choose(i = this.sel) {
    const o = this.items[i];
    if (!o || o.off) return;
    const { game, sound } = this.app;
    this.sel = 0;
    if (o.id === 'back') {
      this.pick = null;
      return this.draw();
    }
    if (o.id === 'bye') return this.farewell();
    this.before = this.view();
    const r = choose(game, this.id, o.id);
    this.pick = r.pick ?? null;
    this.text = r.text;
    this.mood = r.mood ?? '';
    if (r.mood === 'good' || r.mood === 'bad') sound.play(r.mood);
    const mine = yours(o.id, game.state.culprit),
      me = mine && this.app.options.myVoice ? sound.voices.say('you', mine, { rank: RANK.TALK }) : null;
    this.you = mine && manner('you', mine);
    if (!me) sound.voices.quiet();
    this.speak(this.text, me);
    this.app.events();
    this.draw();
  }
}
export { first };
