// Your notebook: who tells whom (the Wire), the jury, the case, work for hire, and the map.
import { owned, whereIs } from '../core/keep.js';
import { LIST } from '../core/homes.js';
import { yours } from '../core/living.js';
import { burns, level } from '../core/fuel.js';
import { BY_ID, CAST, JURORS, SUSPECTS } from '../core/cast.js';
import { CLUES, clueText, MOTIVE } from '../core/case.js';
import { DOORS, PLACES, VENUES, called } from '../core/city.js';
import { CARDS, TRIALS, medalOf, venueDoor } from '../core/outings.js';
import { HANDS } from '../core/counter.js';
import { ROOMS } from '../core/rooms.js';
import { plan } from '../core/people.js';
import { BED } from '../core/doorsteps.js';
import { retell } from '../core/talk.js';
import { MEMORY } from '../core/will.js';
import { GOODS, POCKET, pocketed } from '../core/shops.js';
import { codeOf, keyName } from '../input.js';
import { $, blame, chain, face, fill, first, h, list, stance } from './dom.js';
import { drawMap, placeAt } from './map.js';

export const PAGES = [
  ['wire', 'The Wire'],
  ['jury', 'The Jury'],
  ['case', 'The Case'],
  ['work', 'Work'],
  ['bag', 'Pockets'],
  ['bell', 'The Bell'],
  ['map', 'Map'],
];

// Where each face sits on the Wire: people who trust each other drift together. Settled once, the same every time.
const SPOT = (() => {
  const at = Object.fromEntries(
    CAST.map((p, i) => [p.id, { x: Math.cos(i * 2.4) * (12 + i * 1.5), y: Math.sin(i * 2.4) * (10 + i) }]),
  );
  for (let k = 0; k < 500; k++)
    for (const a of CAST) {
      const A = at[a.id];
      let fx = -A.x * 0.012,
        fy = -A.y * 0.02;
      for (const b of CAST)
        if (a !== b) {
          const B = at[b.id],
            dx = A.x - B.x,
            dy = A.y - B.y,
            d = Math.hypot(dx, dy) || 1,
            pull = a.ties.includes(b.id) || b.ties.includes(a.id) ? (d - 19) * 0.016 : 0,
            push = 26 / (d * d);
          fx += (dx / d) * (push - pull);
          fy += (dy / d) * (push - pull);
        }
      A.x += Math.max(-1, Math.min(1, fx));
      A.y += Math.max(-1, Math.min(1, fy));
    }
  const xs = Object.values(at),
    x0 = Math.min(...xs.map((p) => p.x)),
    x1 = Math.max(...xs.map((p) => p.x)),
    y0 = Math.min(...xs.map((p) => p.y)),
    y1 = Math.max(...xs.map((p) => p.y));
  for (const p of xs) {
    p.x = 40 + ((p.x - x0) / (x1 - x0)) * 620;
    p.y = 34 + ((p.y - y0) / (y1 - y0)) * 372;
  }
  return at;
})();

export class Notebook {
  constructor(app) {
    this.app = app;
    this.page = 'wire';
    this.who = 'odile';
  }
  open(page = this.page) {
    this.page = page;
    $('#book').hidden = false;
    this.draw();
    $('#book').querySelector('[aria-selected="true"]')?.focus();
  }
  close() {
    $('#book').hidden = true;
  }
  turn(step) {
    const i = PAGES.findIndex(([id]) => id === this.page);
    this.page = PAGES[(i + step + PAGES.length) % PAGES.length][0];
    this.draw();
  }

  draw() {
    const go = (page) => () => {
      this.app.sound.play('click');
      this.page = page;
      this.draw();
    };
    fill(
      $('#tabs'),
      PAGES.map(([id, name]) => h('button', { role: 'tab', 'aria-selected': String(id === this.page), onclick: go(id) }, name)),
      h('button', { class: 'shut', onclick: () => this.app.mode('play') }, 'Close'),
    );
    fill($('#page'), this[this.page]());
    $('#page').className = this.page;
    if (this.page === 'map') this.paintMap();
    if (this.page === 'wire') this.app.seenWire();
  }
  pin(id) {
    this.app.pin(id);
    this.app.mode('play');
  }

  wire() {
    const s = this.app.game.state,
      recent = this.app.wire.slice(-14),
      key = (a, b) => [a, b].sort().join();
    const ties = new Set(CAST.flatMap((p) => p.ties.map((q) => key(p.id, q))));
    const lines = [...ties].map((k) => {
      const [a, b] = k.split(',').map((id) => SPOT[id]);
      return h('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'tie' });
    });
    const news = recent.map((g, i) => {
      const a = SPOT[g.a],
        b = SPOT[g.b],
        mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.14,
        my = (a.y + b.y) / 2 - (b.x - a.x) * 0.14;
      return h('path', {
        d: `M${a.x} ${a.y}Q${mx} ${my} ${b.x} ${b.y}`,
        class: `news ${g.mood}`,
        style: `animation-delay:${i * 90}ms;opacity:${0.25 + (0.75 * (i + 1)) / recent.length}`,
      });
    });
    const people = CAST.map((p) => {
      const at = SPOT[p.id],
        met = s.met.includes(p.id),
        b = blame(s, p.id),
        cls = !met ? 'q' : b.clears ? 'y' : 'n';
      const pick = () => {
        this.who = p.id;
        this.app.sound.play('click');
        this.draw();
      };
      return h(
        'g',
        {
          class: `soul ${cls}${this.who === p.id ? ' on' : ''}`,
          transform: `translate(${at.x} ${at.y})`,
          tabindex: 0,
          role: 'button',
          'aria-label': p.name,
          onclick: pick,
          onkeydown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              pick();
            }
          },
        },
        h('circle', { r: JURORS.includes(p.id) ? 17 : 12.5 }),
        h('text', { class: 'mark', y: 5 }, { y: '✓', n: '✕', q: '?' }[cls]),
        h('text', { class: 'name', y: JURORS.includes(p.id) ? 31 : 26 }, met ? first(p.id) : p.role),
      );
    });
    return [
      h(
        'div',
        { class: 'net' },
        h('svg', { viewBox: '0 0 700 450', role: 'group', 'aria-label': 'Who talks to whom' }, lines, news, people),
        h(
          'p',
          { class: 'key' },
          h('span', { class: 'n' }, '✕ blames you for the fire'),
          h('span', { class: 'y' }, '✓ would clear you'),
          h('span', { class: 'q' }, '? not met yet'),
          h('span', {}, 'Large: on the jury. Moving lines: the latest talk.'),
        ),
      ),
      this.person(this.who),
    ];
  }
  bell() {
    const papers = this.app.game.state.papers ?? [];
    if (!papers.length)
      return h(
        'div',
        { class: 'paper' },
        h('h2', {}, 'The Saltmarrow Bell'),
        h(
          'p',
          {},
          'The next edition comes out at eight in the morning. Juno Reyes prints what she believes. Talk to her before then and the whole town reads it.',
        ),
      );
    return [
      papers.map((p, i) =>
        h(
          'article',
          { class: `paper${i ? ' old' : ''}` },
          h('h2', {}, 'The Saltmarrow Bell'),
          h('p', { class: 'date' }, `Day ${p.day}, morning edition. ${p.sky}`),
          h('h3', {}, p.head),
          h('p', {}, p.lead),
          p.stories.map((t) => h('p', {}, t)),
        ),
      ),
      h('p', { class: 'hint' }, 'Juno Reyes writes the Bell. What she believes at eight in the morning is what the town reads.'),
    ];
  }
  person(id) {
    const s = this.app.game.state,
      p = BY_ID[id],
      met = s.met.includes(id),
      m = s.minds[id],
      g = this.app.game,
      where = plan(id, g.hour(), g.day()).place,
      b = blame(s, id);
    const head = h(
      'header',
      {},
      face(id, 64),
      h(
        'div',
        {},
        h('h3', {}, met ? p.name : `The ${p.role}`),
        h(
          'p',
          {},
          `${p.role[0].toUpperCase()}${p.role.slice(1)}${JURORS.includes(id) ? ', on the jury' : ''}${met ? `. ${stance(s, id)}.` : ''}`,
        ),
      ),
    );
    const find = h('button', { class: 'plain', onclick: () => this.pin(id) }, `Find them (likely near ${called(where)})`);
    if (!met) return h('aside', {}, head, h('p', {}, 'You have not spoken yet. You know nothing of what they believe.'), find);
    const guilt = Object.entries(m.guilt).sort((x, y) => y[1] - x[1]);
    const said = Object.entries(m.beliefs)
      .sort((x, y) => y[1].conf * y[1].sev - x[1].conf * x[1].sev)
      .slice(0, 4);
    return h(
      'aside',
      {},
      head,
      h('h4', {}, 'Who burned the Marigold?'),
      h(
        'ul',
        { class: 'bars' },
        guilt.map(([n, v]) =>
          h(
            'li',
            { class: n === 'player' ? 'n' : '' },
            h('span', {}, n === 'player' ? 'You' : first(n)),
            h('i', { style: `--v:${v.toFixed(3)}` }),
            h('em', {}, `${Math.round(v * 100)}%`),
          ),
        ),
      ),
      JURORS.includes(id) &&
        h(
          'p',
          { class: b.clears ? 'y note' : 'n note' },
          b.clears ? 'Would vote to clear you.' : 'Needs to put you below 34% to clear you.',
        ),
      h('h4', {}, 'What they believe'),
      said.length
        ? h(
            'ul',
            { class: 'said' },
            said.map(([f, q]) => {
              const c = chain(s, id, f);
              return h(
                'li',
                { class: q.good ? 'y' : q.who === 'player' ? 'n' : '' },
                `${retell(id, q)}`,
                h(
                  'small',
                  {},
                  c.length > 1 ? `How it got here: ${c.map(first).join(' → ')}` : 'First hand',
                  q.hushed ? '. Paid to keep quiet' : '',
                ),
              );
            }),
          )
        : h('p', {}, 'Nothing about you yet.'),
      m.past?.length > 0 && [
        h('h4', {}, 'What they remember of you'),
        h(
          'ul',
          { class: 'said' },
          m.past.slice(0, 3).map((e) => h('li', { class: MEMORY[e.what][0] > 0 ? 'y' : 'n' }, `"${MEMORY[e.what][1]}"`)),
        ),
      ],
      BED[id] && h('p', { class: 'note' }, `Lives ${BED[id].says}. At home from half past ten at night: you could knock.`),
      find,
    );
  }

  jury() {
    const s = this.app.game.state;
    return [
      h(
        'div',
        { class: 'lead' },
        h('h2', {}, 'Seven people decide at noon on day 4'),
        h(
          'p',
          {},
          'Four of them must doubt that it was you. If three of those agree on somebody else, that person is named instead. Make sure it is the right one.',
        ),
      ),
      h(
        'div',
        { class: 'cards' },
        JURORS.map((id) => {
          const met = s.met.includes(id),
            b = blame(s, id),
            cls = !met ? 'q' : b.clears ? 'y' : 'n';
          return h(
            'button',
            {
              class: `card ${cls}`,
              onclick: () => {
                this.who = id;
                this.page = 'wire';
                this.draw();
              },
            },
            face(id, 60),
            h(
              'div',
              {},
              h('b', {}, met ? BY_ID[id].name : `The ${BY_ID[id].role}`),
              h(
                'span',
                {},
                !met
                  ? 'You have not spoken yet'
                  : `Blames ${b.top === 'player' ? 'you' : BY_ID[b.top].name} (${Math.round(b.sure * 100)}%)`,
              ),
              h('span', {}, met ? stance(s, id) : ''),
            ),
            h('i', {}, { y: '✓', n: '✕', q: '?' }[cls]),
          );
        }),
      ),
    ];
  }

  case() {
    const s = this.app.game.state,
      PIN = { ledger: 'customs', witness: 'ivo', salvage: 'wreck', tail: null };
    return [
      h(
        'div',
        { class: 'lead' },
        h('h2', {}, 'Who burned the Marigold?'),
        h(
          'p',
          {},
          'Four people had a reason. One of them did it, and it changes every game. Any proof will do, but each kind can only be shown once to each person.',
        ),
      ),
      h(
        'div',
        { class: 'two' },
        h(
          'section',
          {},
          h('h3', {}, `Proof found: ${s.clues.length} of 4`),
          Object.entries(CLUES).map(([id, c]) => {
            const got = s.clues.includes(id);
            return h(
              'article',
              { class: got ? 'got' : '' },
              h('b', {}, got ? `✓ ${c.name}` : c.name),
              h('p', {}, got ? clueText(s, id) : c.how),
              !got && PIN[id] && h('button', { class: 'plain', onclick: () => this.pin(PIN[id]) }, 'Mark it on the map'),
            );
          }),
        ),
        h(
          'section',
          {},
          h('h3', {}, 'The four'),
          SUSPECTS.map((id) => {
            const out = s.alibis.includes(id);
            return h(
              'article',
              { class: out ? 'out' : '' },
              h('b', {}, `${BY_ID[id].name}, ${BY_ID[id].role}`),
              h(
                'p',
                {},
                out ? 'Has an alibi: at cards all night. Tell people, and they will cross the name off.' : MOTIVE[id].why,
              ),
              !out && h('button', { class: 'plain', onclick: () => this.pin(id) }, 'Find them'),
            );
          }),
        ),
      ),
    ];
  }

  work() {
    const { game } = this.app,
      s = game.state,
      j = s.job;
    const take = (id) => () => {
      game.jobs.accept(id);
      this.app.mode('play');
    };
    return [
      h(
        'div',
        { class: 'lead' },
        h('h2', {}, 'Work for hire'),
        h(
          'p',
          {},
          'Money buys coats, paint, drinks and silence. Honest work buys something better, as long as somebody sees you do it.',
        ),
      ),
      j &&
        h(
          'article',
          { class: 'got' },
          h('b', {}, `In hand: ${j.title}`),
          h('p', {}, j.text),
          h(
            'button',
            {
              class: 'plain',
              onclick: () => {
                game.jobs.fail('You gave the job back.');
                this.draw();
              },
            },
            'Give it up',
          ),
        ),
      h(
        'div',
        { class: 'cards' },
        s.offers.map((o) =>
          h(
            'button',
            { class: `card ${o.kind === 'quiet' ? 'n' : ''}`, disabled: !!j, onclick: take(o.id) },
            o.side ? h('span', { class: 'face initial', 'aria-hidden': true }, o.hand[0].toUpperCase()) : face(o.giver, 60),
            h(
              'div',
              {},
              h('b', {}, o.title),
              h('span', {}, o.text),
              h(
                'span',
                {},
                `${o.side ? `${HANDS[o.hand].name}, ${ROOMS[HANDS[o.hand].room].name}` : BY_ID[o.giver].name}. ${o.limit} seconds once you pick it up.`,
              ),
            ),
            h('strong', {}, String(o.pay)),
          ),
        ),
      ),
      !s.offers.length && h('p', {}, 'Nothing right now. New work comes in every few hours.'),
      h(
        'div',
        { class: 'lead' },
        h('h2', {}, 'Out and about'),
        h(
          'p',
          {},
          `Time trials start at the chequered lines: stop there in any car or on any bike. Postcards found: ${s.cards?.length ?? 0} of ${CARDS.length}${s.cards?.length ? ` (${s.cards.map((n) => CARDS[n][2]).join(', ')})` : '. They are where people go to be alone'}.`,
        ),
      ),
      h(
        'div',
        { class: 'cards' },
        TRIALS.map((t) => {
          const b = s.best?.[t.id],
            m = b && medalOf(t, b);
          return h(
            'button',
            {
              class: `card ${m ? 'y' : ''}`,
              onclick: () => {
                this.app.pin({ x: t.start.x, z: t.start.z });
                this.app.mode('play');
              },
            },
            h(
              'div',
              {},
              h('b', {}, t.name),
              h('span', {}, t.text),
              h(
                'span',
                {},
                `${(t.length / 1000).toFixed(1)} km. Gold ${t.gold} s, silver ${t.silver} s, bronze ${t.bronze} s. ${b ? `Your best: ${b.toFixed(1)} s${m ? `, ${m}` : ''}.` : 'Not run yet.'} Click to mark the start.`,
              ),
            ),
          );
        }),
      ),
    ];
  }

  bag() {
    const { game } = this.app,
      p = game.state.player,
      list = Object.entries(p.bag ?? {}).filter(([, n]) => n > 0),
      good = ([, hp, wind]) =>
        [hp && `health +${hp}`, wind && (wind >= 1 ? 'all your breath back' : 'some breath back')].filter(Boolean).join(', '),
      up = (t) => t[0].toUpperCase() + t.slice(1),
      owe = Object.entries(game.state.shops?.owe ?? {});
    return [
      h(
        'div',
        { class: 'lead' },
        h('h2', {}, 'In your pockets'),
        h(
          'p',
          {},
          list.length
            ? `${pocketed(p)} of ${POCKET} things. ${keyName(codeOf(this.app.options, 'bag'))} uses the one that would do you most good.`
            : 'Nothing to eat or mend yourself with. The grocery, the chemist and the shop at the pumps sell things you can carry.',
        ),
      ),
      h(
        'div',
        { class: 'cards' },
        list.map(([k, n]) =>
          h(
            'button',
            {
              class: 'card',
              onclick: () => {
                this.app.mode('play');
                this.app.pocket(k);
              },
            },
            h('div', {}, h('b', {}, up(GOODS[k][3])), h('span', {}, `${up(good(GOODS[k]))}. Click to use one.`)),
            h('strong', {}, `x${n}`),
          ),
        ),
        p.keeps?.torch &&
          h(
            'button',
            {
              class: `card ${p.light ? 'y' : ''}`,
              onclick: () => {
                this.app.torch();
                this.draw();
              },
            },
            h(
              'div',
              {},
              h('b', {}, 'Torch'),
              h('span', {}, p.light ? 'On. Click to switch it off.' : 'Off. Click to switch it on.'),
            ),
          ),
        p.keeps?.umbrella &&
          h(
            'button',
            {
              class: `card ${p.brolly === false ? '' : 'y'}`,
              onclick: () => {
                this.app.brolly();
                this.draw();
              },
            },
            h(
              'div',
              {},
              h('b', {}, 'Umbrella'),
              h(
                'span',
                {},
                p.brolly === false
                  ? 'You leave it closed. Click to use it when it rains.'
                  : 'It opens by itself when it rains. Under it, only somebody close can see who you are. Click to leave it closed.',
              ),
            ),
          ),
        p.keeps?.scanner &&
          h(
            'article',
            { class: 'card' },
            h(
              'div',
              {},
              h('b', {}, 'Warden radio'),
              h('span', {}, 'Wardens within 160 m show on your small map, even out of sight.'),
            ),
          ),
      ),
      owe.length > 0 &&
        h(
          'div',
          { class: 'lead' },
          h('h2', {}, 'Owed'),
          owe.map(([id, d]) =>
            h('p', {}, `${up(ROOMS[id].name)}: ${d.cost} crowns for what you walked out with. Pay at the counter.`),
          ),
        ),
    ];
  }

  map() {
    return [
      h('canvas', { id: 'bigmap', 'aria-label': 'Map of Saltmarrow' }),
      h(
        'div',
        { class: 'places' },
        h(
          'p',
          {},
          "Click a place, or anywhere in the hills, to mark it. Diamonds are two-wheelers: green, the town's free bicycles; orange, motorcycles and the moped.",
        ),
        h(
          'div',
          { class: 'cars' },
          h('h3', {}, 'Your cars'),
          owned(this.app.game.state).map((c) => {
            const g = this.app.game,
              at = whereIs(g.state, c),
              d = Math.round(c.damage ?? 0);
            return h(
              'button',
              { class: 'plain', onclick: () => this.pin({ x: c.x, z: c.z }) },
              h('b', {}, g.nameOf(c)[0].toUpperCase() + g.nameOf(c).slice(1)),
              h(
                'small',
                {},
                `${typeof at === 'string' ? at[0].toUpperCase() + at.slice(1) : `Near ${PLACES[at.near].name}`}. ${burns(c) ? `Petrol ${Math.round(level(c) * 100)}%. ` : ''}${d < 2 ? 'Good order' : d < 40 ? 'Some dents' : d < 75 ? 'Needs mending' : 'Barely runs'}`,
              ),
            );
          }),
        ),
        h(
          'div',
          { class: 'cars' },
          h('h3', {}, 'Houses'),
          LIST.filter((q) => q.sale).map((q) => {
            const s = this.app.game.state,
              own = yours(s, q.id);
            return h(
              'button',
              { class: 'plain', onclick: () => this.pin({ x: q.step.x, z: q.step.z }) },
              h('b', {}, `Number ${q.id}`),
              h(
                'small',
                {},
                own
                  ? `Yours${s.homes.own[q.id] === 'rent' ? `, ${q.sale.rent} crowns a day` : ''}. ${s.homes.safe ? `${s.homes.safe} crowns in the strongbox.` : 'Bed, wardrobe, strongbox, kitchen.'}`
                  : `To let at ${q.sale.rent} a day, or ${q.sale.buy} to buy. Open to view 8 to 8.`,
              ),
            );
          }),
        ),
        Object.entries(PLACES).map(([id, p]) =>
          h('button', { class: `plain${this.app.pinned === id ? ' on' : ''}`, onclick: () => this.pin(id) }, p.name),
        ),
        Object.entries(VENUES).map(([id, v]) =>
          h('button', { class: 'plain', onclick: () => this.pin(venueDoor(id)) }, v.name[0].toUpperCase() + v.name.slice(1)),
        ),
        this.app.pinned &&
          h(
            'button',
            {
              class: 'plain',
              onclick: () => {
                this.app.pin(null);
                this.draw();
              },
            },
            'Clear the mark',
          ),
      ),
    ];
  }
  paintMap() {
    const c = $('#bigmap'),
      back = drawMap(c, this.app.game, this.app.goal(), this.app.pinned);
    c.onclick = (e) => {
      const r = c.getBoundingClientRect(),
        at = back(e.clientX - r.left, e.clientY - r.top),
        id = placeAt(at);
      if (id) this.pin(id);
      else if (at.z < 0) this.pin({ x: Math.round(at.x), z: Math.round(at.z) });
    }; /* in the hills, anywhere you click is a mark */
  }
}
export { DOORS, list };
