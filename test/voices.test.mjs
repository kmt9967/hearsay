// Nobody may fall silent: everything the town says has to be on the list the recordings are made from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { CAST } from '../src/core/cast.js';
import { choose, options, retell, worstAbout } from '../src/core/talk.js';
import { exchange, opening, smallTalk } from '../src/core/street.js';
import { SAY, WHEEL, keyOf, manner, overJob, pieces, script, spoken, yours } from '../src/core/speech.js';
import { COATS, KINDS, PAINTS, witness } from '../src/core/mind.js';
import { TALKS } from '../src/core/scenes.js';
import { Bot } from '../tools/bots.mjs';

const ALL = script(),
  lost = new Map(),
  said = new Set();
const check = (id, text) => {
  if (!/"/.test(text) && id !== 'you') return;
  const line = manner(id, spoken(text));
  for (const p of pieces(line, (k) => ALL[id].has(k))) {
    if (p.key) said.add(`${id}|${p.key}`);
    else lost.set(`${id}: ${p.text}`, text);
  }
};

test('everything said in whole games has a recording listed', () => {
  for (const p of CAST)
    for (const what of ['board', 'ride', 'arrive', 'collect', 'paid', 'letter']) {
      const t = overJob(p.id, what);
      if (t) check(p.id, `"${t}"`);
    }
  for (const [a, b, ...lines] of TALKS) lines.forEach((t, i) => check(i % 2 ? b : a, `"${t}"`));
  for (const [n, style] of ['idle', 'worker', 'detective', 'press', 'both'].entries()) {
    const bot = new Bot(100 + n, style),
      g = bot.g,
      real = g.drain.bind(g),
      emit = g.emit.bind(g);
    let next = 60;
    g.emit = (type, e = {}) => {
      if (type === 'gossip') {
        const [a, b] = exchange(g, e);
        check(e.a, `"${a}"`);
        check(e.b, `"${b}"`);
      }
      if (type === 'approach') check(e.id, `"${e.text}"`);
      if (type === 'speech') check(e.by === 'player' ? 'you' : e.by, `"${e.text}"`);
      return emit(type, e);
    };
    const step = g.update.bind(g);
    g.update = (dt, i) => {
      const r = step(dt, i);
      if (g.state.t < next || g.state.ended || g.talkingTo) return r;
      next = g.state.t + 60;
      const saved = g.save(); // now and then, try every answer with everybody on a copy of the town
      for (const p of CAST) {
        const peek = Game.load(saved);
        check(p.id, opening(peek, p.id));
        const bad = worstAbout(peek.state, p.id, peek.look());
        if (bad) check(p.id, `"${retell(p.id, bad[1])}"`);
        for (const o of options(peek, p.id)) {
          if (o.off || o.id === 'bye') continue;
          const c = Game.load(saved),
            me = yours(o.id, c.state.culprit);
          if (me) check('you', `"${me}"`);
          const res = choose(c, p.id, o.id);
          if (res?.text) check(p.id, res.text);
          for (const x of res?.pick?.ids ?? []) {
            const q = { id: `${res.pick.verb}:${x}` };
            const c2 = Game.load(saved),
              m2 = yours(q.id, c2.state.culprit);
            if (m2) check('you', `"${m2}"`);
            const r2 = choose(c2, p.id, q.id);
            if (r2?.text) check(p.id, r2.text);
          }
        }
      }
      return r;
    };
    bot.play();
    real();
    for (const p of CAST)
      for (let k = 1; k < 5; k++) {
        (bot.g.state.visits ??= {})[p.id] = k;
        check(p.id, opening(bot.g, p.id));
        bot.g.state.t += 9;
        check(p.id, `"${smallTalk(bot.g, p.id)}"`);
      }
  }
  assert.deepEqual([...lost.keys()].slice(0, 30), []);
  console.log(`# ${said.size} different lines were said`);
});

test('every listed line is in the voice files', { skip: !existsSync('public/assets/voices/odile.vox') }, () => {
  let gone = 0;
  const names = [];
  for (const [id, lines] of Object.entries(ALL)) {
    const f = `public/assets/voices/${id}.vox`;
    if (!existsSync(f)) {
      gone += lines.size;
      names.push(id);
      continue;
    }
    const b = readFileSync(f),
      j = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)));
    const rest = existsSync(f.replace('.vox', '.more.vox')) ? statSync(f.replace('.vox', '.more.vox')).size : 0;
    for (const k of lines.keys())
      if (!j[k] || (j[k][5] ? j[k][0] + j[k][1] > rest : 4 + b.readUInt32LE(0) + j[k][0] + j[k][1] > b.length)) {
        gone++;
        names.push(`${id}: ${k}`);
      }
  }
  assert.equal(gone, 0, `${gone} missing: ${names.slice(0, 12).join('; ')}`);
});

test('whatever you are seen doing, anybody who saw it can say so aloud: by your coat on foot, by the car at the wheel', () => {
  const g = new Game(5),
    s = g.state,
    car = s.cars.find((c) => c.paint),
    gaps = [];
  const tell = (what, b) => {
    for (const p of CAST)
      for (const line of [SAY.news(b), SAY.deed(b)])
        for (const q of pieces(manner(p.id, line), (k) => ALL[p.id].has(k))) if (!q.key) gaps.push(`${what}: ${p.id}: ${q.text}`);
  };
  const see = (kind) => {
    const { fact } = witness(g, kind, s.player);
    tell(`${kind}, by the ${fact.paint ? 'car' : 'coat'}`, {
      kind,
      who: null,
      coat: fact.paint ? null : fact.coat,
      paint: fact.paint,
    });
    tell(`${kind}, by you`, { kind, who: 'player' });
  };
  for (const coat of COATS) {
    s.player.car = null;
    s.player.coat = coat;
    for (const kind of Object.keys(KINDS)) if (!KINDS[kind].good) see(kind);
  }
  for (const paint of PAINTS) {
    s.player.car = car.id;
    car.paint = paint;
    for (const kind of Object.keys(KINDS)) if (!KINDS[kind].good) see(kind);
  }
  s.player.car = null;
  assert.deepEqual([...new Set(gaps.map((t) => t.split(': ')[0]))], [], gaps.slice(0, 5).join('\n'));
});
test('everybody has a voice when they are walked into, shoved or knocked down, the wardens too', async () => {
  const { REACT, temperOf } = await import('../src/core/crowd.js'),
    { CAST } = await import('../src/core/cast.js'),
    { keyOf, manner, script } = await import('../src/core/speech.js'),
    all = script();
  for (const { id } of CAST)
    for (const t of REACT[temperOf(id)].flat()) assert.ok(all[id].has(keyOf(manner(id, t))), `${id}: ${t}`);
});
