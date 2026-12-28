// Everybody's own front door: where it is, getting home at night and out in the morning, knocking, and what comes of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { CAST } from '../src/core/cast.js';
import { BED, DOORSTEP, MOVE_ON, PLATES, REACH, abed, bedOf } from '../src/core/doorsteps.js';
import { collide, groundAt } from '../src/core/city.js';
import { temperOf } from '../src/core/crowd.js';
import { WARDENS } from '../src/core/law.js';
import { plan } from '../src/core/people.js';
import { manner, script } from '../src/core/speech.js';

const DT = 1 / 30,
  run = (g, sec) => {
    const seen = [];
    for (let k = 0; k < sec / DT; k++) {
      g.step(DT, { x: 0, z: 0 });
      g.state.player.hp = 100;
      seen.push(...g.drain());
    }
    return seen;
  };
/** Night, everybody in bed, and you at somebody's door. */
const at = (id, favour, hour = 23, seed = 44) => {
  const g = new Game(seed),
    s = g.state,
    b = BED[id];
  g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0, sea: 0 });
  s.t = (24 + hour + (hour < 12 ? 24 : 0)) * 20;
  for (const w of s.walkers) w.inside = true;
  for (const o in BED) Object.assign(s.npcs[o], { x: BED[o].x, z: BED[o].z, inside: true, goal: '#bed', path: null });
  s.minds[id].favour = favour;
  Object.assign(s.player, { x: b.gate.x, z: b.gate.z, car: null, room: null, home: null });
  g.step(DT, { x: 0, z: 0 });
  g.drain();
  return g;
};
const can = (g, id) => g.actions().some((a) => a.id === id),
  heard = (list, type) => list.find((e) => e.type === type);

test('every townsperson has a door you can stand at, with their name on a plate', () => {
  const folk = CAST.filter((p) => !p.warden);
  assert.equal(Object.keys(BED).length, folk.length);
  assert.equal(PLATES.flatMap((p) => p.names).length, folk.length);
  assert.equal(PLATES.length, new Set(PLATES.map((p) => p.key)).size);
  assert.ok(PLATES.length <= 14, 'the picture has room for fourteen');
  for (const p of folk) {
    const b = BED[p.id],
      q = { ...b.gate };
    assert.ok(b.says, p.id);
    collide(q, .34);
    assert.ok(Math.hypot(q.x - b.gate.x, q.z - b.gate.z) < .02, `${p.id}: something stands before the door`);
    assert.ok(Math.hypot(b.x - b.gate.x, b.z - b.gate.z) < REACH - .1, p.id);
  }
});
test('they all get home in the night, by the gate and up the steps, and out again in the morning', () => {
  for (const seed of [44, 7]) {
    const g = new Game(seed),
      s = g.state;
    s.t = 480 + 21.5 * 20;
    Object.assign(s.player, { x: 300, z: 100 });
    let high = 0;
    const home = new Set();
    for (let k = 0; k < (8 * 20) / DT; k++) {
      g.step(DT, { x: 0, z: 0 });
      g.drain();
      s.player.hp = 100;
      for (const id of ['hesper', 'sable']) if (!s.npcs[id].inside) high = Math.max(high, s.npcs[id].h ?? 0);
      if (abed(g.hour())) for (const id in BED) if (s.npcs[id].inside) home.add(id);
    }
    assert.deepEqual(
      Object.keys(BED).filter((id) => !home.has(id)),
      [],
      `seed ${seed}`,
    );
    assert.ok(high > .5, `up the steps: ${high}`);
    run(g, 40);
    for (const id of ['hesper', 'sable']) {
      const n = s.npcs[id];
      assert.ok(
        !n.inside && !(n.h > 0) && Math.hypot(n.x - BED[id].x, n.z - BED[id].z) > 15,
        `${id} did not get out: ${n.x} ${n.z}`,
      );
    }
  }
});
test('while a room is still open they are down in it, not in bed', () => {
  const late = plan('pell', 23, 2);
  assert.equal(bedOf('pell', late, 23), null);
  assert.equal(bedOf('pell', plan('pell', 2, 2), 2), BED.pell);
  assert.equal(bedOf('pell', plan('pell', 12, 2), 12), null);
});
test('somebody who likes you comes down to talk, and goes back in', () => {
  for (const id of ['odile', 'hesper', 'crane']) {
    const g = at(id, 60),
      s = g.state,
      n = s.npcs[id],
      b = BED[id];
    assert.ok(can(g, `knock:${id}`), id);
    assert.ok(!can(g, `talk:${id}`));
    g.act(`knock:${id}`);
    assert.ok(!can(g, `knock:${id}`), 'once is enough while you wait');
    const seen = run(g, 6);
    assert.equal(heard(seen, 'answered')?.say, DOORSTEP.late[temperOf(id)]);
    assert.ok(
      !n.inside && Math.hypot(n.x - b.x, n.z - b.z) < .05 && Math.abs((n.h ?? 0) - b.h) < .01,
      `${id} at ${n.x} ${n.z}`,
    );
    assert.ok(can(g, `talk:${id}`));
    assert.equal(
      s.minds[id].past?.some((e) => e.what === 'woken') ?? false,
      false,
      'half past ten is not the middle of the night',
    );
    g.act(`talk:${id}`);
    g.talkingTo = null;
    /* the town stands still while you talk */ const after = run(g, 7);
    assert.equal(heard(after, 'goodnight')?.say, DOORSTEP.night[temperOf(id)]);
    assert.ok(heard(after, 'doorshut') && n.inside && !n.up && !(n.h > 0));
    assert.ok(can(g, `knock:${id}`));
  }
});
test('somebody who does not is not coming down, and minds being woken', () => {
  const g = at('crane', -30, 2),
    s = g.state,
    before = s.minds.crane.favour;
  g.act('knock:crane');
  const seen = run(g, 4);
  assert.equal(heard(seen, 'sentaway')?.say, DOORSTEP.away.cold);
  assert.ok(s.npcs.crane.inside && s.minds.crane.favour < before && s.minds.crane.past.some((e) => e.what === 'woken'));
});
test('hammering on the door fetches a warden, who moves you on', () => {
  const g = at('crane', -30, 23),
    s = g.state,
    w = s.npcs[WARDENS[2]];
  Object.assign(w, { x: BED.crane.gate.x - 25, z: BED.crane.gate.z, inside: false, path: null, goal: null });
  for (const id of WARDENS) if (id !== WARDENS[2]) s.npcs[id].inside = true;
  g.act('knock:crane');
  run(g, 4);
  g.act('knock:crane');
  const seen = run(g, 4);
  assert.equal(heard(seen, 'sentaway')?.say, DOORSTEP.enough.cold);
  assert.equal(heard(seen, 'noise')?.warden, WARDENS[2]);
  const then = run(g, 14);
  assert.equal(heard(then, 'moveon')?.id, WARDENS[2]);
  assert.equal(w.sent, null);
  assert.ok(!heard(then, 'caught'), 'a word, not an arrest');
});
test('nobody is called down by day, from a car, or if they are out', () => {
  const g = at('bram', 60, 23);
  g.state.npcs.bram.inside = false;
  assert.ok(!can(g, 'knock:bram'));
  g.state.npcs.bram.inside = true;
  assert.ok(can(g, 'knock:bram'));
  g.state.t = (24 + 15) * 20;
  assert.ok(!can(g, 'knock:bram'));
});
test('saving while they are on the step keeps them there, and older saves still open', () => {
  const g = at('hesper', 60);
  g.act('knock:hesper');
  run(g, 5);
  const q = Game.load(g.save()),
    n = q.state.npcs.hesper;
  assert.ok(n.up && !n.inside);
  const seen = run(q, 45);
  assert.ok(heard(seen, 'doorshut') && n.inside);
  const old = new Game(44);
  old.state.t = (24 + 23) * 20;
  for (const id in BED) {
    const o = old.state.npcs[id];
    delete o.up;
    delete o.rap;
    Object.assign(o, { goal: 'cafe', inside: true });
  }
  const l = Game.load(old.save());
  run(l, 20);
  assert.ok(Number.isFinite(l.state.npcs.hesper.x) && groundAt(l.state.npcs.hesper.x, l.state.npcs.hesper.z) < 1);
});
test('every line said at a door is recorded for whoever says it', () => {
  const all = script(),
    says = (id) => new Set([...(Array.isArray(all[id]) ? all[id] : all[id].values())].map((l) => l.text));
  for (const id in BED) {
    const mine = says(id);
    for (const k in DOORSTEP) assert.ok(mine.has(manner(id, DOORSTEP[k][temperOf(id)])), `${id}: ${k}`);
  }
  for (const id of WARDENS) assert.ok(says(id).has(manner(id, MOVE_ON)), id);
});
