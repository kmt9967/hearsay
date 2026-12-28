// The SHOP's screen, opened at the counter (clothes) or in the barber's chair (haircuts); and your own wardrobe at home,
// which shows only what you own. Whatever you point at is put on
// you at once, so you see it in the street-side mirror of the game itself; leaving without buying puts your own things back.
// The camera swings round to face you while you choose. Buying goes through the rules (game.wear, game.haircut), which check
// the money and that somebody is serving.
import { $, fill, h } from './dom.js';
import { ITEMS, KINDS, HAIR, HAIR_TINT, ITEM } from '../core/wardrobe.js';
import { ROOMS } from '../core/rooms.js';

export class Shop {
  constructor(app) {
    this.app = app;
    this.el = $('#shop');
  }
  open({ kind }) {
    const p = this.app.game.state.player;
    this.kind = kind;
    this.tab = kind === 'hair' ? 'hair' : 'coat';
    this.saved = { wear: { ...p.wear }, hair: { ...p.hair }, coat: p.coat, hat: p.hat };
    this.pick = null;
    this.el.hidden = false;
    if (kind === 'hair') {
      this.app.view.people.chair = ROOMS[p.room]?.chair ?? ROOMS.tailor.chair;
      this.style = p.hair.cut;
      this.tint = p.hair.tint;
    }
    this.app.view.facing = true;
    this.draw();
  }
  close() {
    const p = this.app.game.state.player;
    Object.assign(p, { wear: { ...this.saved.wear }, hair: { ...this.saved.hair }, coat: this.saved.coat, hat: this.saved.hat }); // nothing bought: back as you were
    this.el.hidden = true;
    this.app.view.people.chair = null;
    this.app.view.facing = false;
    this.leaving = false;
    if (this.kind === 'booth') {
      this.app.view.booths.drop();
      if (p.booth) {
        p.booth.phase = 'out';
        p.booth.t = 0;
      }
    }
  }
  /** Shows an item on you without buying it: at once, or in a changing booth, behind the curtain. */
  try(key) {
    const p = this.app.game.state.player,
      it = ITEM[key];
    this.pick = key;
    this.behind(() => {
      Object.assign(p.wear, it.set ?? { [it.kind]: it.id });
      p.coat = p.wear.coat;
      p.hat = p.wear.hat === 'none' ? null : p.wear.hat;
    });
    this.draw();
  }
  behind(then) {
    if (this.kind !== 'booth') {
      then();
      return;
    }
    this.app.sound.play('curtain');
    this.app.view.booths.change(then);
  }
  /** Done here. In a booth, whatever is not yours comes off behind the curtain first. */
  leave() {
    const w = this.app.game.state.player.wear,
      own = Object.keys(this.saved.wear).every((k) => w[k] === this.saved.wear[k]);
    if (this.kind !== 'booth' || own || this.leaving) {
      this.app.mode('play');
      return;
    }
    this.leaving = true;
    this.behind(() => this.app.mode('play'));
  }
  buy(key) {
    const g = this.app.game,
      p = g.state.player;
    Object.assign(p, { wear: { ...this.saved.wear }, coat: this.saved.coat, hat: this.saved.hat });
    if (g.wear(key)) {
      this.saved = { ...this.saved, wear: { ...p.wear }, coat: p.coat, hat: p.hat };
      this.app.events();
    } else this.try(key);
    this.pick = null;
    this.draw();
  }
  cut() {
    const g = this.app.game,
      p = g.state.player;
    p.hair = { ...this.saved.hair };
    if (g.haircut(this.style, this.tint)) {
      this.saved.hair = { ...p.hair };
      this.app.sound.play('snip');
      this.app.events();
    } else p.hair = { cut: this.style, tint: this.tint };
    this.draw();
  }
  step(k) {
    const all = [...this.el.querySelectorAll('button:not(:disabled)')],
      i = all.indexOf(document.activeElement);
    all[(i + k + all.length) % all.length]?.focus();
  }
  draw() {
    const g = this.app.game,
      s = g.state,
      p = s.player,
      money = h('p', { class: 'money' }, `${s.money} crowns`);
    const has = (i) => (i.set ? Object.entries(i.set).every(([k, v]) => p.owned.includes(`${k}:${v}`)) : p.owned.includes(i.key));
    if (this.kind === 'hair') {
      const cost =
        HAIR.find((x) => x[0] === this.style)[2] * (this.style !== this.saved.hair.cut) +
        HAIR_TINT.find((x) => x[0] === this.tint)[2] * (this.tint !== this.saved.hair.tint);
      const row = (list, now, set) =>
        h(
          'ol',
          { class: 'grid' },
          list.map(([id, label, price]) =>
            h(
              'li',
              {},
              h(
                'button',
                {
                  class: id === now ? 'on' : '',
                  onclick: () => {
                    set(id);
                    p.hair = { cut: this.style, tint: this.tint };
                    this.draw();
                  },
                },
                h('span', {}, label),
                h('small', {}, price ? `${price}` : ''),
              ),
            ),
          ),
        );
      fill(
        this.el,
        h('header', {}, h('h2', {}, 'The barber\u2019s chair'), money),
        h('h3', {}, 'Cut'),
        row(HAIR, this.style, (v) => {
          this.style = v;
        }),
        h('h3', {}, 'Colour'),
        row(HAIR_TINT, this.tint, (v) => {
          this.tint = v;
        }),
        h(
          'footer',
          {},
          h(
            'button',
            { class: 'go', disabled: !cost || cost > s.money, onclick: () => this.cut() },
            cost ? `Pay ${cost} for the cut` : 'This is what you have',
          ),
          h('button', { onclick: () => this.app.mode('play') }, 'Get up'),
        ),
      );
      return;
    }
    const owned = new Set(p.owned),
      home = this.kind === 'wardrobe',
      items = ITEMS.filter((i) => i.kind === this.tab && (!home || has(i)));
    const tabs = h(
      'div',
      { class: 'tabs', role: 'tablist' },
      KINDS.map(([k, label]) =>
        h(
          'button',
          {
            role: 'tab',
            'aria-selected': k === this.tab ? 'true' : 'false',
            onclick: () => {
              this.tab = k;
              this.draw();
            },
          },
          label,
        ),
      ),
    );
    const on = (i) =>
      i.set ? Object.entries(i.set).every(([k, v]) => this.saved.wear[k] === v) : this.saved.wear[i.kind] === i.id;
    const card = (i) =>
      h(
        'li',
        {},
        h(
          'button',
          { class: this.pick === i.key ? 'on' : '', onclick: () => this.try(i.key) },
          h('i', { class: 'swatch', style: `background:${i.tint ?? 'transparent'}` }),
          h('span', {}, i.label),
          h('small', {}, on(i) ? 'wearing' : has(i) ? 'yours' : `${i.price}`),
        ),
      );
    const it = this.pick && ITEM[this.pick],
      mine = it && has(it),
      price = it && !mine ? it.price : 0;
    fill(
      this.el,
      h('header', {}, h('h2', {}, home ? 'Your wardrobe' : this.kind === 'booth' ? 'Changing booth' : 'SHOP'), money),
      tabs,
      h(
        'ol',
        { class: 'grid' },
        items.length ? items.map(card) : h('li', { class: 'hint' }, 'Nothing of yours of this kind. The SHOP sells it.'),
      ),
      h(
        'footer',
        {},
        it
          ? h(
              'button',
              { class: 'go', disabled: on(it) || price > s.money, onclick: () => this.buy(it.key) },
              on(it)
                ? 'You have it on'
                : mine
                  ? `Put it on`
                  : price > s.money
                    ? `${price} crowns: not enough`
                    : `Buy for ${price}`,
            )
          : h('span', { class: 'hint' }, 'Pick something to try it on.'),
        h(
          'button',
          { onclick: () => this.leave() },
          home ? 'Shut the wardrobe' : this.kind === 'booth' ? 'Step out' : 'Leave the counter',
        ),
      ),
      it?.kind === 'coat' || it?.kind === 'hat' || it?.kind === 'outfit'
        ? h('p', { class: 'hint' }, 'People describe you by your coat and hat. A new one makes old stories fit you less.')
        : null,
    );
  }
}
