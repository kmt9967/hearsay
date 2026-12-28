import test from 'node:test';
import assert from 'node:assert/strict';
import { weather } from '../src/core/weather.js';
import { Game, HEARING } from '../src/core/game.js';
import { CAST, JURORS, SUSPECTS } from '../src/core/cast.js';
import { BUILDINGS, DOORS, collide, inWall, route, sees } from '../src/core/city.js';
import { Rng, dist } from '../src/core/rng.js';
import { NAMES, COATS, gossip, opinion, pointsAtPlayer, verdict, witness } from '../src/core/mind.js';
import { WARDENS, caught, heatOf } from '../src/core/law.js';
import { choose, options } from '../src/core/talk.js';
import { recall, remember, scheme, sendWord, wordTargets } from '../src/core/will.js';
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { Bot } from '../tools/bots.mjs';
import { BIND, codeOf, keymap, keyName, rebind } from '../src/input.js';
import { readFileSync } from 'node:fs';
import { plan } from '../src/core/people.js';
import { STEP_AT, comesToNight } from '../src/core/night.js';

const run = (g, sec, input = {}) => {
  for (let t = 0; t < sec; t += 1 / 30) g.step(1 / 30, input);
};
const place = (g, id, x, z) => Object.assign(g.state.npcs[id], { x, z, inside: false, path: null, chat: 0 });
const clearStreet = (g) => {
  for (const p of CAST) g.state.npcs[p.id].inside = true;
};

test('every door can be reached from every other without crossing a wall', () => {
  for (const a in DOORS)
    for (const b in DOORS) {
      let prev = DOORS[a];
      for (const q of route(DOORS[a], DOORS[b])) {
        assert.ok(sees(prev, q), `${a}->${b}`);
        prev = q;
      }
    }
});
test('collision never leaves anyone inside a building', () => {
  const r = new Rng(5);
  for (let i = 0; i < 20000; i++) {
    const p = { x: r.range(-5, 330), z: r.range(-5, 300) };
    for (let k = 0; k < 3; k++) collide(p, 0.45);
    assert.ok(!inWall(p));
  } /* inside a wall; the six rooms you can walk into are hollow, and standing in one is fine */
});
test('same seed and inputs give the same game; another seed does not', () => {
  const play = (seed) => {
    const g = new Game(seed);
    run(g, 120, { x: 0.3, z: 1, run: true });
    return g.save();
  };
  assert.equal(play(7), play(7));
  assert.notEqual(play(7), play(8));
});
test('a saved game continues exactly as the original would have', () => {
  const a = new Game(11);
  run(a, 200, { x: 1 });
  const b = Game.load(a.save());
  run(a, 200, { z: -1 });
  run(b, 200, { z: -1 });
  const strip = (g) => {
    const s = JSON.parse(g.save());
    return s;
  };
  assert.deepEqual(strip(b), strip(a));
});
test('a save from another version is refused', () => {
  assert.throws(() => Game.load('{"version":99}'));
  assert.throws(() => Game.load('nonsense'));
});

test('only people with a clear view learn what happened', () => {
  const g = new Game(3);
  clearStreet(g);
  place(g, 'odile', 50, 91.5);
  place(g, 'bram', 200, 200);
  const { seenBy } = witness(g, 'theft', { x: 56, z: 91.5 });
  assert.deepEqual(seenBy, ['odile']);
  assert.ok(Object.keys(g.state.minds.bram.beliefs).length === 0);
});
test('a stranger far off has only a description, and a new coat breaks it', () => {
  const g = new Game(3);
  clearStreet(g);
  g.state.met = [];
  place(g, 'marlo', 50, 91.5);
  const { fact } = witness(g, 'theft', { x: 68, z: 91.5 });
  const b = g.state.minds.marlo.beliefs[fact.id];
  assert.equal(b.who, null);
  assert.ok(pointsAtPlayer(b, { coat: 'grey', paint: null }) > 0);
  assert.equal(pointsAtPlayer(b, { coat: 'red', paint: null }), 0);
});
test('wardens know nothing until they see it or are told', () => {
  const g = new Game(3);
  clearStreet(g);
  place(g, 'hesper', 50, 91.5);
  witness(g, 'knock', { x: 53, z: 91.5 });
  for (const w of WARDENS) assert.equal(heatOf(g.state, w, g.look()).heat, 0);
  run(g, 140);
  assert.ok(
    WARDENS.some((w) => heatOf(g.state, w, g.look()).heat > 0),
    'the civic witness should have found a warden',
  );
});
test('gossip weakens as it travels and never creates a fact', () => {
  const g = new Game(3);
  clearStreet(g);
  place(g, 'odile', 50, 91.5);
  const { fact } = witness(g, 'theft', { x: 53, z: 91.5 }),
    chain = ['odile', 'juno', 'lark', 'hesper'];
  let last = g.state.minds.odile.beliefs[fact.id].conf;
  for (let i = 1; i < chain.length; i++) {
    gossip(g, chain[i - 1], chain[i]);
    const b = g.state.minds[chain[i]].beliefs[fact.id];
    if (!b) return;
    assert.ok(b.conf < last);
    assert.equal(b.hops, i);
    last = b.conf;
  }
  assert.equal(Object.keys(g.state.facts).length, 1);
});
test('beliefs about the fire always add up to one', () => {
  const g = new Game(21);
  run(g, 600);
  for (const p of CAST) {
    const sum = NAMES.reduce((a, n) => a + g.state.minds[p.id].guilt[n], 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
  }
});
test('proof moves a juror once, and only once', () => {
  const g = new Game(3),
    s = g.state,
    j = JURORS.find((x) => x !== s.culprit);
  s.clues = ['ledger'];
  const before = s.minds[j].guilt[s.culprit];
  assert.ok(options(g, j).some((o) => o.id === 'show:ledger'));
  choose(g, j, 'show:ledger');
  assert.ok(s.minds[j].guilt[s.culprit] > before + 0.1);
  assert.ok(!options(g, j).some((o) => o.id === 'show:ledger'));
});
test('money never goes below zero and only offered actions work', () => {
  const g = new Game(3),
    r = new Rng(1);
  g.state.money = 35;
  assert.equal(g.act('leave'), false);
  assert.equal(g.act('coat:red'), false);
  assert.equal(g.act('ledger'), false);
  for (let i = 0; i < 400; i++) {
    const id = r.pick(CAST).id,
      o = options(g, id).filter((q) => !q.off && !['bye', 'rumour'].includes(q.id));
    if (o.length) choose(g, id, r.pick(o).id);
    assert.ok(g.state.money >= 0);
    run(g, 0.5);
  }
});
test('a fine settles the matter with the wardens but not with the neighbours', () => {
  const g = new Game(3);
  clearStreet(g);
  place(g, 'w1', 50, 91.5);
  place(g, 'nell', 49, 91.5);
  Object.assign(g.state.player, { x: 51, z: 91.5 });
  witness(g, 'knock', g.state.player);
  const money = g.state.money;
  run(g, 4);
  assert.equal(g.state.stats.arrests, 1);
  assert.ok(g.state.money < money);
  assert.equal(heatOf(g.state, 'w1', g.look()).heat, 0);
  assert.ok(Object.values(g.state.minds.nell.beliefs).some((b) => b.kind === 'knock' && !b.settled));
});
test('an arrest ends whatever you were in the middle of: a bench, a room, getting into a car', () => {
  for (const doing of [
    { sitting: { bench: { x: 60, z: 60, a: 0 }, t: 1 } },
    { room: 'cafe' },
    { board: { t: .2, len: 3 }, car: 'van' },
  ]) {
    const g = new Game(3),
      s = g.state;
    Object.assign(s.player, { x: 60, z: 60 }, doing);
    caught(g, 'w1');
    const p = s.player;
    assert.ok(Math.hypot(p.x - DOORS.warden.x, p.z - DOORS.warden.z) < .1);
    for (const k of ['sitting', 'room', 'board', 'car', 'fuel', 'move']) assert.equal(p[k] ?? null, null, `still ${k}`);
    for (let k = 0; k < 60; k++) g.step(1 / 30, {});
    assert.ok(Math.hypot(p.x - DOORS.warden.x, p.z - DOORS.warden.z) < 1.5, 'left the wardens at once');
  }
});
test('the trial always happens, whatever the player does', () => {
  for (const seed of [1, 2, 3]) {
    const g = new Game(seed);
    g.skip(90);
    assert.equal(g.state.ended.how, 'exiled');
    assert.ok(g.state.t <= HEARING + 1);
    assert.equal(g.state.ended.votes.length, 7);
  }
});
test('the right verdict needs four jurors and the right name', () => {
  const g = new Game(3),
    s = g.state;
  for (const j of JURORS.slice(0, 4)) s.minds[j].guilt = Object.fromEntries(NAMES.map((n) => [n, n === s.culprit ? 1 : 0]));
  const v = verdict(s);
  assert.ok(v.cleared);
  assert.equal(v.named, s.culprit);
});
test('a car cannot drive through walls or into the sea', () => {
  const g = new Game(3),
    s = g.state;
  s.player.car = 'van';
  for (let i = 0; i < 6000; i++) {
    g.step(1 / 30, { z: -1, x: Math.sin(i / 37) });
    const c = g.car('van');
    assert.ok(!BUILDINGS.some((b) => c.x > b.x0 && c.x < b.x1 && c.z > b.z0 && c.z < b.z1));
    assert.ok(c.x > 0 && c.x < 320 && c.z > 0 && c.z < 290);
  }
});
/** Plays a list of [seed, style] games on a few threads at once; each game is the same as if it were played alone. */
const games = (list, threads = Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)))) =>
  new Promise((done, fail) => {
    const out = [];
    let next = 0,
      left = list.length;
    for (let i = 0; i < threads; i++) {
      const w = new Worker(new URL('./bot-worker.mjs', import.meta.url)),
        give = () =>
          next < list.length ? w.postMessage({ k: next, seed: list[next][0], style: list[next++][1] }) : w.terminate();
      w.on('error', fail);
      w.on('message', (r) => {
        out[r.k] = r;
        give();
        if (!--left) done(out);
      });
      give();
    }
  });
test('every game can be won: the all-round bot wins some, the idle player none', async () => {
  // The all-round bot finds proof, shows it, lets the paper carry it and speaks on Lantern Night, as a person would. It wins about
  // five games in sixteen (4/16 at 5697f3e, 5/16 at 2.2.0-dev rooms). The detective alone, with no speech and no paper, won only 2 of
  // 32 even then, so a test on it passed or failed by chance whenever a change moved anyone's footsteps.
  const win = await games([...Array.from({ length: 16 }, (_, k) => [(k + 3) * 7919, 'both']), [7919, 'idle']]),
    idle = win.pop();
  assert.ok(
    win.some((r) => r.how === 'justice'),
    JSON.stringify(win.map((r) => r.how)),
  );
  assert.ok(win.every((r) => r.how !== 'stuck' && r.stuck < 5));
  assert.equal(idle.how, 'exiled');
});
test('each suspect is sometimes guilty', () => {
  const seen = new Set();
  for (let i = 0; i < 60; i++) seen.add(new Game(i).state.culprit);
  assert.equal(seen.size, SUSPECTS.length);
});

// ---- People with their own intentions ----
const quiet = (seed = 3) => {
  const g = new Game(seed);
  clearStreet(g);
  g.state.t = 10 * 20;
  g.state.gossipClock = 1e9;
  return g;
};
test('a friend walks to the juror you name, and changes their mind only on arrival', () => {
  const g = quiet(),
    s = g.state;
  s.met.push('osei');
  place(g, 'odile', 60, 60);
  s.minds.odile.favour = 60;
  s.minds.odile.guilt = { player: 0.02, vane: 0.02, crane: 0.9, dov: 0.03, sable: 0.03 };
  place(g, 'osei', 60 + 30, 60);
  const before = s.minds.osei.guilt.player;
  s.npcs.osei.chat = 60;
  sendWord(g, 'odile', 'osei');
  run(g, 2);
  assert.equal(s.minds.osei.guilt.player, before);
  s.npcs.osei.chat = 0;
  s.npcs.osei.down = 60;
  s.npcs.osei.inside = false;
  for (let i = 0; i < 90 && s.errands.odile; i++) run(g, 1);
  assert.ok(!s.errands.odile);
  assert.ok(s.minds.osei.guilt.player < before);
  assert.equal(s.minds.odile.past[0].what, 'word');
});
test('a friend can be asked once a day, and only a friend who believes you', () => {
  const g = quiet(),
    s = g.state;
  s.met.push('osei');
  place(g, 'odile', 60, 60);
  s.minds.odile.favour = 60;
  s.minds.odile.guilt.player = 0.1;
  assert.ok(options(g, 'odile').some((o) => o.id === 'word' && !o.off));
  choose(g, 'odile', 'word:osei');
  delete s.errands.odile;
  assert.ok(!options(g, 'odile').some((o) => o.id === 'word' && !o.off));
  s.flags = {};
  s.minds.odile.guilt.player = 0.6;
  assert.ok(!options(g, 'odile').some((o) => o.id === 'word'));
});
test('the culprit works on the juror who doubts your guilt the most', () => {
  for (let seed = 1; seed < 12; seed++) {
    const g = new Game(seed),
      s = g.state;
    scheme(g);
    const e = s.errands[s.culprit];
    assert.equal(e.kind, 'smear');
    assert.ok(JURORS.includes(e.to) && e.to !== s.culprit);
    for (const j of JURORS) if (j !== s.culprit) assert.ok(s.minds[j].guilt.player >= s.minds[e.to].guilt.player);
  }
});
test('a smear raises suspicion, and is overheard only from close by', () => {
  for (const [far, known] of [
    [6, 1],
    [60, 0],
  ]) {
    const g = quiet(),
      s = g.state,
      c = s.culprit,
      to = JURORS.find((j) => j !== c);
    place(g, c, 100, 5);
    place(g, to, 102, 5);
    Object.assign(s.player, { x: 100 - far, z: 5 });
    const before = s.minds[to].guilt.player;
    s.errands[c] = { kind: 'smear', to, until: s.t + 100 };
    run(g, 1);
    assert.ok(s.minds[to].guilt.player > before);
    assert.equal(s.heard.length, known);
  }
});
test('a witness who can be bought asks first, and reports you if refused', () => {
  const g = quiet(),
    s = g.state;
  place(g, 'rook', 64, 5);
  Object.assign(s.player, { x: 60, z: 5 });
  s.money = 500;
  witness(g, 'theft', s.player);
  run(g, 6);
  assert.ok(s.minds.rook.demand);
  const opts = options(g, 'rook').map((o) => o.id);
  assert.ok(opts.includes('pay') && opts.includes('refuse'));
  const twin = Game.load(g.save());
  choose(g, 'rook', 'pay');
  assert.ok(Object.values(s.minds.rook.beliefs).some((b) => b.hushed));
  assert.ok(s.money < 500);
  choose(twin, 'rook', 'refuse');
  assert.ok(Object.values(twin.state.minds.rook.beliefs).some((b) => b.pushed));
  assert.equal(recall(twin.state, 'rook').what, 'refused');
});
test('people remember the strongest thing you did to them, and small kindnesses fade first', () => {
  const g = new Game(2),
    s = g.state;
  remember(s, 'nell', 'gift');
  remember(s, 'nell', 'knock');
  remember(s, 'nell', 'drink');
  assert.equal(recall(s, 'nell').what, 'knock');
  s.t += 480 * 1.5;
  assert.equal(recall(s, 'nell').what, 'knock');
  s.t += 480 * 3;
  assert.equal(recall(s, 'nell'), null);
});
test('letters and rounds can be finished', () => {
  for (const kind of ['letter', 'round']) {
    const b = new Bot(21, 'worker'),
      s = b.s;
    s.offers = [{ ...b.g.jobs.make(kind, 'tansy'), limit: 600 }];
    b.job();
    assert.equal(s.stats.jobs, 1, kind);
  }
});
test('a save from the first version still opens', () => {
  const s = JSON.parse(new Game(4).save());
  s.version = 1;
  delete s.errands;
  delete s.heard;
  delete s.willClock;
  for (const m of Object.values(s.minds)) delete m.past;
  const g = Game.load(JSON.stringify(s));
  run(g, 60);
  assert.equal(g.state.version, 2);
});

test('weather comes from the seed, starts clear, and shortens how far people see', () => {
  const kinds = new Set();
  for (let seed = 1; seed < 40; seed++) {
    for (let h = 8; h < 84; h += 0.25) {
      const w = weather(seed, h);
      kinds.add(w.kind);
      assert.deepEqual(w, weather(seed, h));
      if (h < 12) assert.equal(w.kind, 'clear');
      assert.ok(w.view >= 0.5 && w.view <= 1 && w.rain >= 0 && w.rain <= 1 && w.fog >= 0 && w.fog <= 1);
      const next = weather(seed, h + 0.01);
      assert.ok(Math.abs(next.view - w.view) < 0.06, `jumps at ${h}`);
    }
  }
  assert.deepEqual([...kinds].sort(), ['clear', 'fog', 'rain']);
});

test('the morning paper prints what Juno believes and moves its readers', () => {
  const run = (guilt) => {
    const g = new Game(11);
    g.state.t = 32 * 20 - 0.5;
    for (const n in g.state.minds.juno.guilt) g.state.minds.juno.guilt[n] = n === guilt ? 0.8 : 0.05;
    const was = g.state.minds.odile.guilt[guilt];
    g.update(0.25);
    g.update(0.25);
    g.update(0.25);
    return { p: g.state.papers[0], was, now: g.state.minds.odile.guilt[guilt], g };
  };
  const bad = run('player'),
    good = run('vane');
  assert.equal(bad.p.top, 'player');
  assert.ok(bad.now > bad.was);
  assert.match(bad.p.head, /Newcomer/);
  assert.equal(good.p.top, 'vane');
  assert.ok(good.now > good.was);
  assert.match(good.p.head, /Vane/);
  assert.equal(bad.p.stories.length >= 1, true);
  assert.ok(bad.p.sky.length > 5);
  for (const m of Object.values(good.g.state.minds))
    assert.ok(Math.abs(Object.values(m.guilt).reduce((a, b) => a + b, 0) - 1) < 1e-6);
});

test('keys can be moved, swapped and put back', () => {
  const o = { keys: {} },
    was = keymap(o);
  assert.equal(was.KeyE, 'act');
  assert.equal(was.ShiftRight, 'run');
  assert.equal(rebind(o, 'act', 'KeyG'), true);
  assert.equal(keymap(o).KeyG, 'act');
  assert.equal(keymap(o).KeyE, undefined);
  assert.equal(keymap(o).Enter, 'act');
  rebind(o, 'up', 'KeyS');
  assert.equal(codeOf(o, 'down'), 'KeyW');
  assert.equal(keymap(o).KeyS, 'up');
  assert.equal(keymap(o).KeyW, 'down');
  for (const code of ['Escape', 'Enter', 'ArrowUp', 'Digit3', 'Numpad1', 'F5']) assert.equal(rebind(o, 'act', code), false);
  for (const name of Object.keys(BIND)) assert.equal(Object.values(keymap(o)).includes(name), true);
  o.keys = {};
  assert.deepEqual(keymap(o), was);
  const old = { keys: { act: 'KeyF', view: 'KeyL' } },
    now = keymap(old);
  assert.equal(now.KeyF, 'act', 'a key moved in an earlier version stays where it was put');
  assert.equal(now.KeyL, 'view');
  for (const name of Object.keys(BIND)) assert.ok(Object.values(now).includes(name), `${name} has no key`);
  assert.equal(new Set(Object.keys(BIND).map((n) => codeOf(old, n))).size, Object.keys(BIND).length, 'one key, one action');
  assert.deepEqual(['KeyE', 'ShiftLeft', 'ShiftRight', 'Space', 'BracketLeft'].map(keyName), [
    'E',
    'Shift',
    'Right Shift',
    'Space',
    'Bracket Left',
  ]);
});

test('text keeps a contrast of at least 4.5 to 1 in every colour choice', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'),
    read = (sel) =>
      Object.fromEntries(
        [
          ...css
            .slice(css.indexOf(sel))
            .split('}')[0]
            .matchAll(/(--\w+): (#[0-9a-f]{3,6})/gi),
        ].map((m) => [m[1], m[2].length === 4 ? m[2].replace(/[0-9a-f]/gi, '$&$&') : m[2]]),
      );
  const lum = (c) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const base = read(':root {'),
    blue = read("body[data-colours='orange']"),
    high = read("body[data-contrast='high']");
  for (const c of [base, { ...base, ...blue }, { ...base, ...high }, { ...base, ...blue, ...high }]) {
    for (const [text, back] of [
      ['--paper', '--ink'],
      ['--paper', '--ink2'],
      ['--lamp', '--ink'],
      ['--good', '--ink'],
      ['--bad', '--ink'],
      ['--ink', '--paper'],
      ['--ink', '--paper2'],
      ['--badInk', '--paper'],
      ['--goodInk', '--paper'],
      ['--ink', '--good'],
      ['--ink', '--bad'],
    ])
      assert.ok(ratio(c[text], c[back]) >= 4.5, `${text} on ${back}: ${ratio(c[text], c[back]).toFixed(2)}`);
  }
});

test('on Lantern Night the town gathers, people speak, and you may speak once', () => {
  const run = (how) => {
    const g = new Game(12);
    g.state.t = (24 + 17.4) * 20;
    if (how === 'proof') g.state.clues.push('salvage', 'ledger');
    for (let t = 0; t < 20 * 3.4; t += 0.1) g.update(0.1, {});
    const here = CAST.filter((p) => dist(g.state.npcs[p.id], STEP_AT) < 15 && !g.state.npcs[p.id].inside).map((p) => p.id);
    Object.assign(g.state.player, { x: STEP_AT.x, z: STEP_AT.z });
    const events = g.drain();
    const near = JURORS.filter((j) => here.includes(j)),
      sum = () => near.reduce((a, j) => a + g.state.minds[j].guilt.player, 0),
      was = sum();
    const label = g.actions().map((a) => a.id);
    if (how) assert.ok(g.act(`speak:${how}`), `${how} is not on offer: ${label}`);
    return { g, here, near, events, shift: sum() - was, after: g.actions().map((a) => a.id), label };
  };
  const none = run(null);
  assert.ok(none.here.filter(comesToNight).length >= 10, `only ${none.here.length} came`);
  assert.ok(none.near.length >= 4);
  assert.ok(none.events.some((e) => e.type === 'gather'));
  assert.ok(none.events.some((e) => e.type === 'speech' && e.by !== 'player' && e.shift > 0));
  assert.ok(!none.label.includes('speak:proof'));
  const plea = run('plea'),
    proof = run('proof');
  assert.ok(plea.shift < 0);
  assert.ok(proof.shift < plea.shift);
  assert.ok(!plea.after.some((a) => a?.startsWith('speak')));
  const old = JSON.parse(none.g.save());
  delete old.night;
  const again = Game.load(JSON.stringify(old));
  for (let i = 0; i < 50; i++) again.update(0.1, {});
  for (const m of Object.values(proof.g.state.minds))
    assert.ok(Math.abs(Object.values(m.guilt).reduce((a, b) => a + b, 0) - 1) < 1e-6);
});

test('everybody always means to be at a place that exists', () => {
  for (const p of CAST)
    for (let day = 1; day <= 4; day++)
      for (let h = 0; h < 24; h += 0.25) {
        const { place } = plan(p.id, h, day);
        assert.ok(DOORS[place], `${p.id} on day ${day} at ${h}: ${place}`);
      }
});

test('passing cars keep moving, and cars at the kerb can be taken', () => {
  // Traffic now stops at lights, stop signs and crossings and pulls in to the kerb, so it stands about a fifth of the time
  // (test/traffic.test.mjs measures all that). What this checks is that no car is stuck: none stands for a minute on end.
  const g = new Game(11);
  let still = 0,
    n = 0;
  const run = {},
    worst = {},
    away = {};
  g.state.player.hidden = true;
  for (let k = 0; k < 6000; k++) {
    g.update(.1, {});
    g.drain();
    for (const c of g.state.traffic) {
      if (c.fill?.phase === 'fill' && c.park?.out) {
        run[c.id] = 0;
        away[c.id] = (away[c.id] ?? 0) + .1;
        assert.ok(away[c.id] < 200, `${c.id} never leaves the pump or the car park`);
        continue;
      }
      /* parked, with its driver out of it */ away[c.id] = 0;
      n++;
      if (Math.abs(c.v) < .3) {
        still++;
        run[c.id] = (run[c.id] ?? 0) + .1;
        worst[c.id] = Math.max(worst[c.id] ?? 0, run[c.id]);
      } else run[c.id] = 0;
    }
  }
  assert.ok(still / n < .35, `${Math.round((still / n) * 100)}% of the time standing still`);
  assert.deepEqual(
    Object.entries(worst).filter(([, t]) => t > 60),
    [],
    'stood still for more than a minute',
  );
  const c = g.state.cars.find((q) => q.id === 'p0');
  Object.assign(g.state.player, { hidden: false, x: c.x + 2, z: c.z, car: null });
  assert.ok(g.act('car:p0'));
  for (let k = 0; k < 150 && g.state.player.car !== 'p0'; k++) g.update(.1, {});
  /* round to its door first */ assert.equal(g.state.player.car, 'p0');
});

test('dragging a driver out: people describe your coat, and know you in the stolen car as well', async () => {
  const { witness, pointsAtPlayer: knows } = await import('../src/core/mind.js'),
    g = new Game(5),
    s = g.state,
    p = s.player,
    car = s.cars.find((c) => c.paint),
    n = s.npcs.odile;
  Object.assign(p, { x: 372, z: 152, car: car.id });
  Object.assign(car, { x: 372, z: 152 });
  Object.assign(n, { x: 372, z: 162, inside: false, riding: null });
  for (const kind of ['theft', 'shove']) {
    const { fact } = witness(g, kind, p, { victim: 'odile' }),
      b = s.minds.odile.beliefs[fact.id];
    assert.deepEqual([b.paint, b.coat, b.ride, b.who], [null, p.coat, car.paint, null], kind);
    const at = (coat, paint) => knows(b, { coat, hat: p.hat ?? null, paint });
    assert.equal(at(p.coat, car.paint), .8);
    assert.equal(at(p.coat, car.paint === 'teal' ? 'plum' : 'teal'), 0);
    assert.equal(at(p.coat, null), .5);
    assert.equal(at('mustard', null), 0);
  }
  const { fact } = witness(g, 'redlight', p, { victim: 'odile' });
  assert.deepEqual([s.minds.odile.beliefs[fact.id].paint, s.minds.odile.beliefs[fact.id].coat], [car.paint, null]);
});
