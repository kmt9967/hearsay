import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, HEARING } from '../src/core/game.js';
import { CAST, JURORS, SUSPECTS } from '../src/core/cast.js';
import { BUILDINGS, DOORS, collide, route, sees } from '../src/core/city.js';
import { Rng, dist } from '../src/core/rng.js';
import { NAMES, COATS, gossip, opinion, pointsAtPlayer, verdict, witness } from '../src/core/mind.js';
import { WARDENS, heatOf } from '../src/core/law.js';
import { choose, options } from '../src/core/talk.js';
import { Bot } from '../tools/bots.mjs';

const run = (g, sec, input = {}) => { for (let t = 0; t < sec; t += 1 / 30) g.step(1 / 30, input); };
const place = (g, id, x, z) => Object.assign(g.state.npcs[id], { x, z, inside: false, path: null, chat: 0 });
const clearStreet = (g) => { for (const p of CAST) g.state.npcs[p.id].inside = true; };

test('every door can be reached from every other without crossing a wall', () => {
  for (const a in DOORS) for (const b in DOORS) { let prev = DOORS[a]; for (const q of route(DOORS[a], DOORS[b])) { assert.ok(sees(prev, q), `${a}->${b}`); prev = q; } }
});
test('collision never leaves anyone inside a building', () => {
  const r = new Rng(5);
  for (let i = 0; i < 20000; i++) { const p = { x: r.range(-5, 330), z: r.range(-5, 300) }; for (let k = 0; k < 3; k++) collide(p, 0.45); assert.ok(!BUILDINGS.some((b) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1)); }
});
test('same seed and inputs give the same game; another seed does not', () => {
  const play = (seed) => { const g = new Game(seed); run(g, 120, { x: 0.3, z: 1, run: true }); return g.save(); };
  assert.equal(play(7), play(7)); assert.notEqual(play(7), play(8));
});
test('a saved game continues exactly as the original would have', () => {
  const a = new Game(11); run(a, 200, { x: 1 }); const b = Game.load(a.save());
  run(a, 200, { z: -1 }); run(b, 200, { z: -1 });
  const strip = (g) => { const s = JSON.parse(g.save()); return s; };
  assert.deepEqual(strip(b), strip(a));
});
test('a save from another version is refused', () => { assert.throws(() => Game.load('{"version":99}')); assert.throws(() => Game.load('nonsense')); });

test('only people with a clear view learn what happened', () => {
  const g = new Game(3); clearStreet(g);
  place(g, 'odile', 50, 91.5); place(g, 'bram', 200, 200);
  const { seenBy } = witness(g, 'theft', { x: 56, z: 91.5 });
  assert.deepEqual(seenBy, ['odile']);
  assert.ok(Object.keys(g.state.minds.bram.beliefs).length === 0);
});
test('a stranger far off has only a description, and a new coat breaks it', () => {
  const g = new Game(3); clearStreet(g); g.state.met = [];
  place(g, 'marlo', 50, 91.5);
  const { fact } = witness(g, 'theft', { x: 68, z: 91.5 });
  const b = g.state.minds.marlo.beliefs[fact.id];
  assert.equal(b.who, null); assert.ok(pointsAtPlayer(b, { coat: 'grey', paint: null }) > 0);
  assert.equal(pointsAtPlayer(b, { coat: 'red', paint: null }), 0);
});
test('wardens know nothing until they see it or are told', () => {
  const g = new Game(3); clearStreet(g); place(g, 'hesper', 50, 91.5);
  witness(g, 'knock', { x: 53, z: 91.5 });
  for (const w of WARDENS) assert.equal(heatOf(g.state, w, g.look()).heat, 0);
  run(g, 140);
  assert.ok(WARDENS.some((w) => heatOf(g.state, w, g.look()).heat > 0), 'the civic witness should have found a warden');
});
test('gossip weakens as it travels and never creates a fact', () => {
  const g = new Game(3); clearStreet(g); place(g, 'odile', 50, 91.5);
  const { fact } = witness(g, 'theft', { x: 53, z: 91.5 }), chain = ['odile', 'juno', 'lark', 'hesper'];
  let last = g.state.minds.odile.beliefs[fact.id].conf;
  for (let i = 1; i < chain.length; i++) {
    gossip(g, chain[i - 1], chain[i]); const b = g.state.minds[chain[i]].beliefs[fact.id];
    if (!b) return; assert.ok(b.conf < last); assert.equal(b.hops, i); last = b.conf;
  }
  assert.equal(Object.keys(g.state.facts).length, 1);
});
test('beliefs about the fire always add up to one', () => {
  const g = new Game(21); run(g, 600);
  for (const p of CAST) { const sum = NAMES.reduce((a, n) => a + g.state.minds[p.id].guilt[n], 0); assert.ok(Math.abs(sum - 1) < 1e-9); }
});
test('proof moves a juror once, and only once', () => {
  const g = new Game(3), s = g.state, j = JURORS.find((x) => x !== s.culprit);
  s.clues = ['ledger']; const before = s.minds[j].guilt[s.culprit];
  assert.ok(options(g, j).some((o) => o.id === 'show:ledger')); choose(g, j, 'show:ledger');
  assert.ok(s.minds[j].guilt[s.culprit] > before + 0.1); assert.ok(!options(g, j).some((o) => o.id === 'show:ledger'));
});
test('money never goes below zero and only offered actions work', () => {
  const g = new Game(3), r = new Rng(1); g.state.money = 35;
  assert.equal(g.act('leave'), false); assert.equal(g.act('coat:red'), false); assert.equal(g.act('ledger'), false);
  for (let i = 0; i < 400; i++) { const id = r.pick(CAST).id, o = options(g, id).filter((q) => !q.off && !['bye', 'rumour'].includes(q.id)); if (o.length) choose(g, id, r.pick(o).id); assert.ok(g.state.money >= 0); run(g, 0.5); }
});
test('a fine settles the matter with the wardens but not with the neighbours', () => {
  const g = new Game(3); clearStreet(g); place(g, 'w1', 50, 91.5); place(g, 'nell', 49, 91.5);
  Object.assign(g.state.player, { x: 51, z: 91.5 }); witness(g, 'knock', g.state.player);
  const money = g.state.money; run(g, 4);
  assert.equal(g.state.stats.arrests, 1); assert.ok(g.state.money < money);
  assert.equal(heatOf(g.state, 'w1', g.look()).heat, 0); assert.ok(Object.values(g.state.minds.nell.beliefs).some((b) => b.kind === 'knock' && !b.settled));
});
test('the trial always happens, whatever the player does', () => {
  for (const seed of [1, 2, 3]) { const g = new Game(seed); g.skip(90); assert.equal(g.state.ended.how, 'exiled'); assert.ok(g.state.t <= HEARING + 1); assert.equal(g.state.ended.votes.length, 7); }
});
test('the right verdict needs four jurors and the right name', () => {
  const g = new Game(3), s = g.state;
  for (const j of JURORS.slice(0, 4)) s.minds[j].guilt = Object.fromEntries(NAMES.map((n) => [n, n === s.culprit ? 1 : 0]));
  const v = verdict(s); assert.ok(v.cleared); assert.equal(v.named, s.culprit);
});
test('a car cannot drive through walls or into the sea', () => {
  const g = new Game(3), s = g.state; s.player.car = 'van';
  for (let i = 0; i < 6000; i++) { g.step(1 / 30, { z: -1, x: Math.sin(i / 37) }); const c = g.car('van'); assert.ok(!BUILDINGS.some((b) => c.x > b.x0 && c.x < b.x1 && c.z > b.z0 && c.z < b.z1)); assert.ok(c.x > 0 && c.x < 320 && c.z > 0 && c.z < 290); }
});
test('every game can be won: the bot detective wins some, the idle player none', () => {
  const win = [3, 4, 5, 6, 7, 8, 9, 10].map((i) => new Bot(i * 7919, 'detective').play());
  assert.ok(win.some((r) => r.how === 'justice'), JSON.stringify(win.map((r) => r.how)));
  assert.ok(win.every((r) => r.how !== 'stuck' && r.stuck < 5));
  assert.equal(new Bot(7919, 'idle').play().how, 'exiled');
});
test('each suspect is sometimes guilty', () => { const seen = new Set(); for (let i = 0; i < 60; i++) seen.add(new Game(i).state.culprit); assert.equal(seen.size, SUSPECTS.length); });
