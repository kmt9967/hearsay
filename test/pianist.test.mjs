// The lobby of the Grand of an evening: Leo at the piano, the guests on the sofas, and what a tip on the lid gets you.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, HOUR } from '../src/core/game.js';
import { CAST } from '../src/core/cast.js';
import { ROOMS } from '../src/core/rooms.js';
import { inWall } from '../src/core/city.js';
import { nearby, overlap } from '../src/core/solids.js';
import { BESIDE, STOOL, TUNES, playing, tuneOf } from '../src/core/tunes.js';
import { HOURS_ON, LEO, pianist } from '../src/core/pianist.js';

const S = 1 / 30,
  r = ROOMS.grand,
  d = r.door,
  near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  run = (g, sec, f = () => {}) => {
    for (let i = 0; i < sec * 30; i++) {
      g.step(S, {});
      f(g.state);
    }
  };
/** You, in the lobby at that hour of the first day, standing clear of everybody's way. */
function lobby(seed, hour, day = 0) {
  const g = new Game(seed),
    p = g.state.player;
  g.state.t = (24 * day + hour) * HOUR;
  Object.assign(p, { x: d.x + 60, z: d.z + 8 * d.out });
  g.step(S, {});
  Object.assign(p, { x: d.x, z: d.z + d.out * 1.2 });
  for (let i = 0; i < 60 && !p.room; i++) {
    p.z -= d.out * .12;
    g.step(S, {});
  }
  assert.equal(p.room, 'grand');
  Object.assign(p, r.at(12.7, 8));
  g.step(S, {});
  return g;
}
const beside = (g) => {
  Object.assign(g.state.player, { x: BESIDE.x + .5, z: BESIDE.z + .6 });
  g.step(S, {});
};

test('in the evening somebody is at the piano, in the middle of a tune, and one tune follows another', () => {
  const g = lobby(1, 18),
    s = g.state;
  assert.equal(pianist(s)?.phase, 'at');
  const first = playing(s);
  assert.ok(first?.by === LEO && s.t - first.t0 > 5, 'you walk in on it');
  const heard = new Set([first.k]);
  let still = 0,
    most = 0;
  run(g, 100, () => {
    const u = playing(s);
    if (u) {
      heard.add(u.k);
      still = 0;
    } else most = Math.max(most, (still += S));
  });
  assert.ok(heard.size >= 2, [...heard].join());
  assert.ok(most > 3 && most < 7, `a rest of ${most}`);
  for (const hour of [9, 14, 2]) {
    const q = lobby(1, hour);
    run(q, 3);
    assert.equal(pianist(q.state), null);
    assert.ok(!playing(q.state));
  }
});
test('they walk in at five and out at midnight, by the door, round the furniture, and finish the tune first', () => {
  const g = lobby(2, 16.8),
    s = g.state,
    out = [];
  let was = null,
    far = 0,
    shutAt = null;
  const watch = () => {
    const L = pianist(s);
    if (L && was && L.phase === was.phase) far = Math.max(far, near(L, was));
    if (L && L.phase !== 'at') {
      assert.ok(!inWall(L.x, L.z), `in a wall at ${L.x.toFixed(1)}, ${L.z.toFixed(1)}`);
      if (L.path?.length > 1)
        for (const o of nearby(L.x, L.z, 1)) assert.ok(!(o.top > .3 && overlap(L, .12, o)), `through the ${o.kind}`);
    }
    if (out.at(-1) !== (L?.phase ?? 'off')) out.push(L?.phase ?? 'off');
    if (L?.phase === 'out' && shutAt === null) {
      shutAt = g.hour();
      assert.ok(!playing(s));
    }
    was = L && { ...L };
  };
  run(g, 60, watch);
  assert.deepEqual(out, ['off', 'in', 'at']);
  s.t = 23.8 * HOUR;
  run(g, 100, watch);
  assert.deepEqual(out, ['off', 'in', 'at', 'out', 'off']);
  assert.ok(shutAt < 6 || shutAt >= HOURS_ON[1]);
  assert.ok(far < .12, `a jump of ${far}`);
});
test('ask for a tune and it is the next one; a tip gets you the name of whoever works against you, once an evening', () => {
  const g = lobby(3, 19),
    s = g.state;
  s.money = 10;
  beside(g);
  const now = playing(s).k,
    want = TUNES.find((t) => t.id !== now).id;
  assert.ok(g.actions().find((a) => a.id === `leo:${now}`).off);
  assert.ok(!g.actions().some((a) => a.id === 'tune:sit'), 'the stool is taken');
  assert.ok(g.act(`leo:${want}`));
  assert.ok(g.actions().find((a) => a.id === `leo:${want}`).off);
  s.tune.t0 = s.t - tuneOf(now).len;
  run(g, 6);
  assert.equal(playing(s).k, want);
  g.drain();
  const [liar, dupe] = ['juno', 'wick'].map((id) => CAST.find((c) => c.id === id).id);
  s.heard = [];
  for (const c of CAST) s.minds[c.id].smear = null;
  s.minds[dupe].smear = { by: liar, t: s.t - 10 };
  assert.ok(g.act('leo:tip'));
  assert.equal(s.money, 8);
  assert.ok(s.heard.includes(liar));
  const said = g.drain();
  assert.equal(said.find((e) => e.type === 'leo').what, 'news');
  assert.ok(said.some((e) => e.type === 'overheard' && e.id === liar));
  assert.ok(!g.actions().some((a) => a.id === 'leo:tip'));
  s.leoDay = null;
  for (const c of CAST) s.minds[c.id].guilt.player = .2;
  assert.ok(g.act('leo:tip'));
  assert.equal(g.drain().find((e) => e.type === 'leo').what, 'quiet', 'nothing new to tell');
  s.leoDay = null;
  for (const c of CAST) s.minds[c.id].guilt.player = .8;
  g.act('leo:tip');
  assert.equal(g.drain().find((e) => e.type === 'leo').what, 'loud');
  s.leoDay = null;
  s.money = 1;
  assert.ok(g.actions().find((a) => a.id === 'leo:tip').off);
});
test('at the piano yourself at five, nobody takes the stool from you; and a saved evening goes on where it was', () => {
  const g = lobby(4, 16.7),
    s = g.state;
  beside(g);
  assert.ok(g.act('tune:sit'));
  g.act(`tune:${TUNES[2].id}`);
  run(g, 12);
  assert.ok(g.hour() > 17);
  assert.equal(pianist(s), null);
  assert.equal(playing(s).by, 'you');
  s.player.sitting = null;
  Object.assign(s.player, r.at(12.7, 8));
  run(g, 25);
  assert.equal(pianist(s)?.phase, 'at');
  run(g, 4);
  const u = playing(s);
  assert.equal(u.by, LEO);
  const h = Game.load(g.save());
  h.step(S, {});
  assert.equal(playing(h.state).k, u.k);
  assert.equal(pianist(h.state).phase, 'at');
  const old = JSON.parse(g.save());
  const k = old.state ? old.state : old;
  delete k.pianist;
  delete k.leoDay;
  k.tune = null;
  const o = Game.load(JSON.stringify(old));
  run(o, 8);
  assert.ok(pianist(o.state), 'a save from before Leo was hired');
});
test('guests come and go on the sofas, never two on one cushion, and there is always one free for you', () => {
  let most = 0,
    names = new Set();
  for (const seed of [1, 5]) {
    const g = lobby(seed, 19),
      s = g.state;
    run(g, 150, () => {
      const on = s.walkers.filter((w) => w.shop?.room === 'grand' && w.shop.phase === 'at');
      most = Math.max(most, on.length);
      on.forEach((w) => names.add(seed + w.id));
      for (const a of on) {
        assert.ok(r.places.some((q) => near(q, a) < .05));
        for (const b of on) assert.ok(a === b || near(a, b) > .5, 'two on one cushion');
        for (const c of CAST) {
          const D = s.npcs[c.id].indoor;
          if (D?.room === 'grand' && D.k >= 0 && !D.path?.length && D.out == null)
            assert.ok(near(D, a) > .5, `${c.id} in a guest's lap`);
        }
      }
    });
  }
  assert.ok(most >= 3 && most <= r.places.length - 2, `${most} at once`);
  assert.ok(names.size > 6, `${names.size} in all`);
  const night = lobby(1, 4);
  run(night, 20);
  assert.equal(night.state.walkers.filter((w) => w.shop?.room === 'grand' && !w.shop.hid && w.shop.phase === 'at').length, 0);
});
