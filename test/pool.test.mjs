// The pool table in the pub: how the balls run, the rules, who plays, and that a frame always ends with everybody back where they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, HOUR } from '../src/core/game.js';
import { TABLE, choose, inFrame, moving, rack, run, score, sight } from '../src/core/pool.js';
import { ROOMS } from '../src/core/rooms.js';
import { CAST } from '../src/core/cast.js';
import { inWall } from '../src/core/city.js';

const STEP = 1 / 30,
  bar = ROOMS.bar,
  by = bar.at(8.6, 6),
  aside = bar.at(9.5, 8);
/** You, let into the pub at that hour, beside the table, with customers about. */
function pub(seed = 1, hour = 19, wait = 5) {
  const g = new Game(seed),
    p = g.state.player;
  g.state.t = (24 + hour) * HOUR;
  g.step(STEP, {});
  Object.assign(p, { x: bar.door.x, z: bar.door.z + bar.door.out * 1.2 });
  for (let i = 0; i < 60 && !p.room; i++) {
    p.z -= bar.door.out * .12;
    g.step(STEP, {});
  }
  assert.equal(p.room, 'bar');
  Object.assign(p, aside);
  for (let i = 0; i < 30 * wait; i++) g.step(STEP, {});
  Object.assign(p, by);
  g.step(STEP, {});
  if (g.state.pool?.on) {
    g.act('cue:ask');
    for (let i = 0; i < 90; i++) g.step(STEP, {});
    Object.assign(p, by);
    g.step(STEP, {});
  }
  g.drain();
  return g;
}
/** Plays your shots for you, as well as an ordinary customer would, until `stop` says so or the frame is over. */
function play(g, stop = () => false, most = 400) {
  const said = [];
  let plan = null;
  for (let i = 0; i < 30 * most && inFrame(g.state, 'you') && !stop(g.state.pool); i++) {
    const f = g.state.pool,
      mine = f.men[f.turn].id === 'you' && f.phase !== 'roll';
    if (mine) plan ??= choose(g);
    else plan = null;
    g.step(STEP, mine ? { aim: plan.aim, draw: f.phase === 'aim' || f.draw > 0 ? f.draw < plan.draw : false } : {});
    said.push(...g.drain());
  }
  return said;
}
const energy = (balls) => balls.reduce((n, b) => n + (b.out ? 0 : b.vx ** 2 + b.vz ** 2), 0);

test('the balls: none leaves the table, none is left inside another, and they always come to rest', () => {
  for (let k = 0; k < 120; k++) {
    const balls = rack(),
      a = k * .37,
      v = .6 + (k % 11) * .5;
    Object.assign(balls[0], { vx: Math.sin(a) * v, vz: Math.cos(a) * v });
    let t = 0,
      last = energy(balls);
    while (moving(balls) && t < 15) {
      run(balls, STEP, () => {});
      t += STEP;
      const e = energy(balls);
      assert.ok(e <= last * 1.02 + 1e-6, 'a collision made speed out of nothing');
      last = Math.max(e, 1e-9);
      for (const b of balls)
        if (!b.out) assert.ok(Math.abs(b.x) <= TABLE.l + .1 && Math.abs(b.z) <= TABLE.w + .1, 'off the table');
    }
    assert.ok(t < 12, 'still rolling');
    for (const b of balls)
      for (const c of balls)
        if (b !== c && !b.out && !c.out) assert.ok(Math.hypot(b.x - c.x, b.z - c.z) > .05, 'two balls in one place');
  }
});
test('the line you aim along tells the truth: the ball it points at is the ball you hit', () => {
  for (let k = 0; k < 40; k++) {
    const balls = rack();
    balls.forEach((b, i) => {
      if (i) {
        b.x = -.2 + (i % 4) * .33;
        b.z = ((i % 3) - 1) * .3;
      }
    });
    const a = Math.PI / 2 + (k - 20) * .025,
      on = sight(balls, a);
    balls[0].vx = Math.sin(a) * 3;
    balls[0].vz = Math.cos(a) * 3;
    let first = null,
      rail = false;
    for (let i = 0; i < 90 && !first && !rail; i++)
      run(balls, STEP, (what, b, v, c) => {
        if (rail) return;
        if (what === 'click') first ??= b.k === 'white' ? c : b;
        else if (what === 'rail' && b.k === 'white' && !first) rail = true;
      });
    if (on.ball && first) assert.equal(first, on.ball);
  }
});
test('a frame against a customer is played to its end, for the stake agreed, and nobody walks through anybody or into a wall', () => {
  const ends = { won: 0, lost: 0 };
  for (let seed = 1; seed <= 6; seed++) {
    const g = pub(seed),
      s = g.state,
      before = s.money;
    assert.ok(
      g.actions().some((a) => a.id === 'cue:play:5'),
      'somebody will play you',
    );
    g.act('cue:play:5');
    assert.ok(inFrame(s, 'you'));
    const who = s.pool.men[1].id;
    let near = 9;
    const said = play(g, (f) => {
      const [a, b] = f.men;
      near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z));
      assert.ok(!inWall(b.x, b.z));
      for (const m of f.men)
        if (!m.way?.length)
          assert.ok(Math.abs(m.x - TABLE.x) > TABLE.L + .15 || Math.abs(m.z - TABLE.z) > TABLE.W + .15, 'inside the table');
      return false;
    });
    const end = said.filter((e) => e.type === 'pool' && e.what !== 'turn').at(-1);
    if (end.what === 'drew') continue;
    assert.ok(end.what in ends, end.what);
    ends[end.what]++;
    assert.equal(s.money - before, end.what === 'won' ? 5 : -5);
    assert.ok(near > .6, `they came within ${near}`);
    assert.ok(s.t < 1600);
    for (let i = 0; i < 30 * 12; i++) g.step(STEP, {});
    const w = s.walkers.find((q) => q.id === who);
    assert.notEqual(w?.shop?.phase, 'pool', 'they put the cue down');
  }
  assert.ok(ends.won + ends.lost >= 4);
});
test('one of the townspeople plays you, thinks better of you for it, and remembers', () => {
  let met = 0,
    ended = 0;
  for (const seed of [1, 2, 3, 4]) {
    const g = pub(seed, -12, 36),
      s = g.state,
      a = g.actions().find((q) => q.id === 'cue:play:0'),
      who = CAST.find((c) => a?.label.includes(c.name));
    if (!who) continue;
    met++;
    const m = s.minds[who.id],
      fond = m.favour;
    g.act(a.id);
    const said = play(g),
      end = said.filter((e) => e.type === 'pool' && e.what !== 'turn').at(-1);
    if (end.what === 'gone') continue;
    ended++;
    assert.ok(m.favour > fond, 'a frame makes friends');
    assert.ok(m.past.some((e) => e.what === 'pool'));
    assert.ok(!s.npcs[who.id].indoor?.cue);
  }
  assert.ok(met >= 3, 'nobody you know was in');
  assert.ok(ended >= 2, 'no frame was seen out');
});
test('giving up costs the stake, a key pressed while you wait does nothing, and practice costs nothing', () => {
  const g = pub(3),
    s = g.state,
    had = s.money;
  g.act('cue:play:10');
  play(g, (f) => f.phase === 'roll');
  const acts = g.actions();
  assert.equal(acts[0].id, 'cue:wait');
  assert.ok(acts[0].off);
  assert.ok(acts.find((a) => a.id === 'cue:quit').hold, 'giving up is a long press');
  assert.equal(s.money, had);
  g.act('cue:quit');
  assert.equal(s.money, had - 10);
  assert.ok(!inFrame(s, 'you'));
  g.step(STEP, {});
  g.act('cue:solo');
  assert.equal(s.pool.men.length, 1);
  const said = play(g, (f) => f.shots >= 6 && f.phase !== 'roll');
  assert.ok(said.some((e) => e.type === 'ball' && e.what === 'cue'));
  assert.match(score(s).text, /balls? left/);
  g.act('cue:quit');
  assert.equal(s.money, had - 10);
});
test('no frame holds you: chased you are away at once, and while you play you do not walk', () => {
  const g = pub(2),
    s = g.state,
    p = s.player;
  g.act('cue:play:0');
  g.step(STEP, { x: 1, z: 0 });
  const at = { x: p.x, z: p.z };
  g.step(STEP, { x: 1, z: 1, run: true });
  assert.ok(Math.hypot(p.x - at.x, p.z - at.z) < .2);
  const w = CAST.find((c) => c.warden).id;
  s.npcs[w].chase = 20;
  s.npcs[w].last = { x: p.x, z: p.z };
  Object.assign(s.npcs[w], { inside: false, x: bar.door.x, z: bar.door.z + bar.door.out * 2 });
  g.step(STEP, {});
  assert.ok(!inFrame(s, 'you'));
  p.vx = p.vz = 0;
  const from = { x: p.x, z: p.z };
  for (let i = 0; i < 40; i++) g.step(STEP, { x: 1, z: 0 });
  assert.ok(Math.hypot(p.x - from.x, p.z - from.z) > .3, 'free to run');
});
test('a frame saved half-way is the same frame when you come back', () => {
  const g = pub(4),
    s = g.state;
  g.act('cue:play:5');
  play(g, (f) => f.shots >= 3 && f.phase !== 'roll');
  if (!s.pool.on) return;
  const back = Game.load(g.save()),
    a = s.pool,
    b = back.state.pool;
  assert.equal(b.shots, a.shots);
  assert.deepEqual(
    b.balls.map((q) => [q.k, !!q.out]),
    a.balls.map((q) => [q.k, !!q.out]),
  );
  play(back);
  assert.ok(!back.state.pool?.on);
});
test('two customers take the table when it is free, and give it up when asked or when the pub shuts', () => {
  let seen = 0;
  for (const seed of [1, 2, 3]) {
    const g = pub(seed, 19, 0),
      s = g.state;
    Object.assign(s.player, bar.at(14, 10));
    for (let i = 0; i < 30 * 40 && !s.pool?.on; i++) g.step(STEP, {});
    if (!s.pool?.on) continue;
    seen++;
    const men = s.pool.men.map((m) => m.id);
    assert.ok(!men.includes('you'));
    for (let i = 0; i < 30 * 200 && s.pool?.on; i++) g.step(STEP, {});
    assert.ok(!s.pool?.on, 'it ends');
    for (const id of men) assert.notEqual(s.walkers.find((w) => w.id === id)?.shop?.phase, 'pool');
  }
  assert.ok(seen >= 1);
});
test('a game saved before there was a table loads and plays', () => {
  const g = new Game(5),
    old = JSON.parse(g.save());
  const st = old.state ?? old;
  for (const k of ['pool', 'pools', 'poolNext', 'tune']) delete st[k];
  const back = Game.load(JSON.stringify(old));
  for (let i = 0; i < 60; i++) back.step(STEP, {});
  assert.ok(!back.state.pool?.on);
});
