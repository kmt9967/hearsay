// The conversation panel. All rules live in core/talk.js; this only shows them.
import { BY_ID, JURORS } from '../core/cast.js';
import { GREET } from '../core/lines.js';
import { choose, options, tone } from '../core/talk.js';
import { MEMORY, recall } from '../core/will.js';
import { $, blame, face, fill, first, h, stance } from './dom.js';

export class Talk {
  constructor(app) { this.app = app; this.sel = 0; }
  open(id) {
    this.id = id; this.pick = null; this.before = this.view();
    const s = this.app.game.state, past = recall(s, id), d = s.minds[id].demand;
    this.text = d ? `"Well? ${d.amount} crowns, or I take a walk to the wardens."` : `"${past ? `${MEMORY[past.what][1]} ` : ''}${GREET[id][{ cold: 0, plain: 1, warm: 2 }[tone(s, id)]]}"`;
    this.mood = ''; $('#talk').hidden = false; this.draw(); this.app.sound.voice(id, this.text);
  }
  close() { $('#talk').hidden = true; this.app.game.talkingTo = null; this.id = null; }
  view() { const b = blame(this.app.game.state, this.id); return b.player; }

  draw() {
    const { game } = this.app, s = game.state, p = BY_ID[this.id], b = blame(s, this.id);
    this.items = this.pick ? [...this.pick.ids.map((x) => ({ id: `${this.pick.verb}:${x}`, label: BY_ID[x].name })), { id: 'back', label: 'Never mind' }] : options(game, this.id);
    this.sel = Math.min(this.sel, this.items.length - 1);
    const shift = b.player - this.before, moved = Math.abs(shift) > 0.004;
    fill($('#talk'),
      h('header', {}, face(this.id, 72), h('div', {}, h('h2', {}, p.name), h('p', {}, `${p.role[0].toUpperCase()}${p.role.slice(1)}. ${stance(s, this.id)}.`)),
        !p.warden && h('div', { class: `lean ${b.clears ? 'y' : 'n'}` }, h('span', {}, JURORS.includes(this.id) ? 'Juror' : 'Blames you'), h('b', {}, `${Math.round(b.player * 100)}%`), h('small', {}, moved ? `${shift < 0 ? '▼' : '▲'} ${Math.abs(Math.round(shift * 100))}` : JURORS.includes(this.id) ? (b.clears ? 'would clear you' : 'below 34% clears you') : 'sure it was you'))),
      h('p', { class: `line ${this.mood}`, 'aria-live': 'polite' }, this.text),
      h('ol', {}, this.items.map((o, i) => h('li', {}, h('button', { class: i === this.sel ? 'on' : '', disabled: !!o.off, onclick: () => this.choose(i), onmouseenter: () => { this.sel = i; this.mark(); } }, h('kbd', {}, String(i + 1)), o.label)))));
  }
  mark() { $('#talk').querySelectorAll('li button').forEach((b, i) => b.classList.toggle('on', i === this.sel)); }
  step(k) { const n = this.items.length; do this.sel = (this.sel + k + n) % n; while (this.items[this.sel].off); this.mark(); $('#talk').querySelectorAll('li')[this.sel]?.scrollIntoView({ block: 'nearest' }); }

  choose(i = this.sel) {
    const o = this.items[i]; if (!o || o.off) return;
    const { game, sound } = this.app; this.sel = 0;
    if (o.id === 'back') { this.pick = null; return this.draw(); }
    if (o.id === 'bye') return this.app.mode('play');
    this.before = this.view();
    const r = choose(game, this.id, o.id);
    this.pick = r.pick ?? null; this.text = r.text; this.mood = r.mood ?? '';
    if (r.mood === 'good' || r.mood === 'bad') sound.play(r.mood);
    sound.voice(this.id, this.text);
    this.app.events(); this.draw();
  }
}
export { first };
