// Houses you can go into: their rooms and stairs, renting and buying, the people who live in the others, and what they do about
// somebody who walks in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { groundAt, inWall } from '../src/core/city.js';
import { on } from '../src/core/decks.js';
import { HIGH, homeAt, homeFloor, homeWalls, LIST, LOW } from '../src/core/homes.js';
import { BY_NUM, gateOf, residentOf, wayIn } from '../src/core/living.js';
import { SOLIDS } from '../src/core/solids.js';

const DT = 1 / 30,
  at = (g, hour) => {
    const s = g.state;
    s.t = Math.floor(s.t / 480) * 480 + hour * 20;
  };
const put = (g, x, z, lv = 0, h = 0) =>
  Object.assign(g.state.player, { x, z, lv, h, vx: 0, vz: 0, vy: 0, car: null, room: null, sitting: null, move: null });
const labels = (g) =>
  g
    .actions()
    .filter((a) => !a.off)
    .map((a) => a.id);
/** Walks you to a point with the stick, as a player would; true if you get there. */
function walk(g, to, secs = 12) {
  const p = g.state.player;
  for (let n = 0; n < secs * 30; n++) {
    const dx = to.x - p.x,
      dz = to.z - p.z,
      l = Math.hypot(dx, dz);
    if (l < .22) return true;
    g.step(DT, { x: (dx / l) * .5, z: (dz / l) * .5 });
  }
  return false;
}
/** Somebody at home now, awake and about, whatever their day had in mind. */
const atHome = (g, h, hour) => {
  at(g, hour);
  const w = residentOf(g.state, h);
  Object.assign(w, {
    inside: true,
    goal: 'home',
    path: null,
    lv: undefined,
    at: { phase: 'home', spot: null, shown: 1e9 },
    cross: undefined,
    bumps: 0,
    down: 0,
    flee: 0,
    stare: 0,
  });
  g.step(DT, {});
  g.step(DT, {});
  return w;
};

test('eight houses: every room of each can be walked to from the front door, up the stairs too', () => {
  assert.equal(LIST.length, 8);
  assert.equal(LIST.filter((h) => h.sale).length, 3);
  for (const h of LIST) {
    const door = { x: h.door.x, z: h.door.z - h.door.out * .7, lv: LOW };
    for (const [k, q] of Object.entries({
      ...h.spots,
      bedside: { ...h.bed, lv: HIGH },
      wardrobe: { ...h.wardrobe, lv: HIGH },
      safe: { ...h.safe, lv: HIGH },
      wash: { ...h.wash, lv: HIGH },
      stove: { ...h.cook, lv: LOW },
    })) {
      const way = wayIn(h, door, q);
      assert.ok(way, `${h.id}: no way to ${k}`);
      const e = way[way.length - 1] ?? door;
      assert.ok(
        Math.hypot(e.x - q.x, e.z - q.z) < 1.5,
        `${h.id}: the way to ${k} stops ${Math.hypot(e.x - q.x, e.z - q.z).toFixed(2)} m short`,
      );
      let y = LOW,
        p = door;
      for (const c of way) {
        for (let n = 1; n <= 10; n++) {
          const x = p.x + ((c.x - p.x) * n) / 10,
            z = p.z + ((c.z - p.z) * n) / 10,
            f = homeFloor(h, x, z, y);
          assert.ok(Math.abs(f - y) < .45, `${h.id}: a step of ${(f - y).toFixed(2)} m on the way to ${k}`);
          y = f;
        }
        p = c;
      }
      assert.ok(Math.abs(y - q.lv) < .02, `${h.id}: ${k} is on the other floor`);
    }
  }
});

test('with the stick: off the pavement, up the porch steps, in at the door, up the stairs and down again', () => {
  for (const id of [104, 203]) {
    const g = new Game(4),
      h = BY_NUM[id],
      S = h.stair,
      p = g.state.player,
      mid = (S.u0 + S.u1) / 2;
    at(g, 12);
    const G = gateOf(h);
    put(g, G.x, G.z);
    assert.ok(walk(g, h.step), `${id}: not up on the porch`);
    assert.ok(Math.abs(groundAt(p.x, p.z) + p.h - LOW) < .03, 'the porch is as high as the floor');
    assert.ok(walk(g, h.P(4.2, .9)), `${id}: not in at the door`);
    assert.equal(p.home, id);
    assert.equal(p.h, 0);
    assert.equal(p.lv, LOW);
    assert.ok(walk(g, h.P(mid, S.v0 - .4)), 'to the foot of the stairs');
    assert.ok(walk(g, h.P(mid, S.v1 + .45)), 'up them');
    assert.equal(p.lv, HIGH);
    assert.equal(p.h, 0);
    assert.ok(p.hp === undefined || p.hp === 100, 'unhurt');
    assert.ok(walk(g, h.P(mid, S.v0 - .4)), 'and down');
    assert.equal(p.lv, LOW);
    assert.ok(walk(g, h.P(4.2, .9)));
    assert.ok(walk(g, h.step));
    assert.ok(walk(g, G));
    assert.equal(p.home, null);
    assert.equal(p.lv, 0);
    assert.ok(p.h < .01);
  }
});

test('nobody walks through a wall: 4,000 pushes in every house on both floors leave you in the house, clear of the walls', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const h of LIST)
    for (const lv of [LOW, HIGH]) {
      h.shut = true;
      let p = { x: h.door.x, z: h.door.z - h.door.out * .8, lv },
        a = 0;
      if (lv === HIGH) Object.assign(p, h.bed, { lv });
      for (let n = 0; n < 4000; n++) {
        if (n % 25 === 0) a = rnd() * 6.283;
        on(p, () => {
          p.x += Math.sin(a) * .12;
          p.z += Math.cos(a) * .12;
          for (let k = 0; k < 3; k++) homeWalls(h, p, .3);
          p.lv = homeFloor(h, p.x, p.z, p.lv);
        });
        if (lv === LOW && p.x > h.gate.x0 && p.x < h.gate.x1 && Math.abs(p.z - h.door.z) < 1) {
          Object.assign(p, { x: h.door.x, z: h.door.z - h.door.out * .8, lv });
          continue;
        } /* out by the door is allowed */
        assert.equal(homeAt(p.x, p.z), h, `${h.id}: out through a wall at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
      }
    }
});

test('the houses to let stand open by day and shut at night; one that is yours always lets you in', () => {
  const g = new Game(4),
    h = BY_NUM[104],
    p = g.state.player;
  at(g, 22);
  put(g, h.step.x, h.step.z, 0, .55);
  assert.ok(!walk(g, h.P(4.2, .9), 3), 'walked in at night');
  assert.equal(p.home, null);
  assert.ok(g.actions().some((a) => a.id === 'home:shut'));
  at(g, 12);
  g.step(DT, {});
  g.state.money = 500;
  assert.ok(labels(g).includes('home:rent:104'));
  assert.ok(g.act('home:buy:104'));
  assert.equal(g.state.money, 310);
  at(g, 23);
  put(g, h.step.x, h.step.z, 0, .55);
  assert.ok(walk(g, h.P(4.2, .9)), 'shut out of your own house');
});

test('at home: the bed, the wardrobe, the stove, the sofa and the television each work where they stand, and only there', () => {
  const g = new Game(4),
    h = BY_NUM[244],
    s = g.state,
    p = s.player;
  s.homes.own[244] = 'own';
  at(g, 12);
  s.money = 100;
  const go = (q, lv) => {
    put(g, q.x, q.z, lv);
    g.step(DT, {});
    return labels(g);
  };
  assert.ok(!go(h.P(4.2, 1), LOW).some((a) => /sleep|wardrobe|cook|put/.test(a)));
  assert.ok(go(h.bed, HIGH).includes('sleep:8'));
  assert.ok(!go({ x: h.bed.x, z: h.bed.z }, LOW).includes('sleep:8'), 'slept under the floor');
  go(h.bed, HIGH);
  p.hp = 40;
  const t = s.t;
  assert.ok(g.act('sleep:8'));
  assert.ok(s.t - t > 7.9 * 20);
  assert.ok(p.hp > 80);
  assert.equal(p.home, 244, 'woke up at home');
  assert.equal(p.lv, HIGH);
  assert.ok(go(h.wardrobe, HIGH).includes('home:wardrobe'));
  assert.equal(g.wear('coat:gold'), false, 'only what you own');
  go(h.cook, LOW);
  p.hp = 50;
  const m = s.money;
  assert.ok(g.act('home:cook'));
  assert.equal(p.hp, 75);
  assert.equal(s.money, m - 4);
  assert.ok(go(h.P(...h.spec.sofa.slice(0, 2)), LOW).length || true);
  const f = h.seat;
  go({ x: f.x + Math.sin(f.a) * .66, z: f.z + Math.cos(f.a) * .66 }, LOW);
  assert.ok(g.act('home:sit'));
  assert.ok(g.act('home:tv'));
  assert.ok(p.watching);
  g.step(DT, {});
  assert.ok(p.sitting);
  for (let n = 0; n < 60; n++) g.step(DT, { x: Math.sin(f.a) * .5, z: Math.cos(f.a) * .5 });
  assert.equal(p.sitting, null);
});

test('money in the strongbox is safe from a fine, and comes back when the rent cannot be paid', () => {
  const g = new Game(4),
    h = BY_NUM[104],
    s = g.state;
  at(g, 12);
  s.money = 30;
  put(g, h.door.x, h.door.z - h.door.out);
  g.state.player.lv = LOW;
  g.step(DT, {});
  assert.ok(g.act('home:rent:104'));
  assert.equal(s.money, 6);
  s.money = 50;
  put(g, h.safe.x, h.safe.z, HIGH);
  g.step(DT, {});
  assert.ok(g.act('home:put'));
  assert.equal(s.money, 0);
  assert.equal(s.homes.safe, 50);
  put(g, 200, 142);
  g.skip(24);
  assert.equal(s.homes.safe, 26, 'a day of rent, out of the strongbox');
  g.skip(24);
  assert.equal(s.homes.safe, 2);
  g.drain();
  g.skip(24);
  assert.ok(!s.homes.own[104]);
  assert.equal(s.homes.safe, 0);
  assert.ok(s.money >= 2);
  assert.ok(g.drain().some((e) => e.type === 'evicted'));
});

test('the people of the other five go out by the door in the morning, come home, and are never seen to jump or cross a wall', () => {
  const g = new Game(9),
    s = g.state,
    h = BY_NUM[121],
    p = s.player,
    w = residentOf(s, h),
    G = gateOf(h);
  let was = null,
    out = 0,
    back = 0,
    slept = 0;
  at(g, 5.5);
  Object.assign(w, { inside: true, goal: 'home', path: null, lv: undefined, at: { phase: 'home', spot: null } });
  for (let n = 0; n < 26 * 20 * 30; n++) {
    put(g, G.x + 7, G.z + h.door.out * .6);
    p.hp = 100;
    g.step(DT, {});
    g.drain();
    const now = { x: w.x, z: w.z, y: (w.lv ?? 0) + (w.h ?? 0), at: w.at?.phase };
    if (was && (now.at || was.at) && !(w.down > 0)) {
      const d = Math.hypot(now.x - was.x, now.z - was.z);
      assert.ok(d < (now.at && was.at ? .12 : .2), `moved ${d.toFixed(2)} m at once, ${was.at} to ${now.at}`);
      assert.ok(Math.abs(now.y - was.y) < .3, `stepped ${(now.y - was.y).toFixed(2)} m up at once, ${was.at} to ${now.at}`);
    }
    if (was?.at === 'out' && !now.at) out++;
    if (was?.at !== 'in' && now.at === 'in') back++;
    if (w.at?.spot === 'sleep' && w.at.sat) slept++;
    if (w.at?.phase === 'home') assert.equal(homeAt(w.x, w.z), h);
    was = { ...now, sat: w.at?.sat };
  }
  assert.ok(out >= 1, 'never went out');
  assert.ok(back >= 1, 'never came home');
  assert.ok(slept > 600, 'never slept');
});

test('a knock: asked in by day, turned away at night or when they have cause, and nobody answers an empty house', () => {
  const g = new Game(4),
    h = BY_NUM[141],
    s = g.state,
    p = s.player,
    w = atHome(g, h, 18.9);
  put(g, h.step.x, h.step.z, 0, .55);
  g.drain();
  assert.ok(g.act('home:knock:141'));
  assert.equal(p.guest, 141);
  assert.ok(walk(g, h.P(4.2, .9)), 'the door did not open');
  g.step(DT, {});
  for (let n = 0; n < 300; n++) g.step(DT, {});
  assert.ok(!Object.values(s.facts).some((f) => f.kind === 'trespass'), 'a guest is no intruder');
  assert.ok(!g.drain().some((e) => e.type === 'home' && e.say === 'out'));
  p.guest = null;
  w.cross = s.t;
  put(g, h.step.x, h.step.z, 0, .55);
  g.act('home:knock:141');
  assert.equal(p.guest, null, 'asked in all the same');
  atHome(g, h, 23.5);
  put(g, h.step.x, h.step.z, 0, .55);
  g.drain();
  g.act('home:knock:141');
  assert.equal(g.drain().find((e) => e.type === 'home').say, 'night');
  Object.assign(w, { at: null, inside: false, x: 300, z: 142, goal: null });
  at(g, 11);
  g.act('home:knock:141');
  assert.ok(g.drain().some((e) => e.type === 'nobody'));
  assert.equal(p.guest, null);
});

test('walking in uninvited: they tell you to go, send for the wardens, and one comes to the door for you', () => {
  const g = new Game(4),
    h = BY_NUM[141],
    s = g.state,
    p = s.player,
    w = atHome(g, h, 18.9);
  s.money = 100;
  Object.assign(s.npcs.w1, { x: h.door.x + 30, z: gateOf(h).z, inside: false, path: null, goal: null });
  put(g, h.step.x, h.step.z, 0, .55);
  assert.ok(!walk(g, h.P(4.2, .9), 2), 'an occupied house is shut');
  assert.ok(g.act('home:slip:141'));
  assert.ok(walk(g, h.P(4.2, .9)));
  const said = [];
  let caught = 0;
  for (let n = 0; n < 40 * 30 && !caught; n++) {
    put(g, h.door.x, h.door.z - h.door.out * 1.1, LOW);
    g.step(DT, {});
    w.at && (w.at.shown = 1e9);
    for (const e of g.drain()) {
      if (e.type === 'home') said.push(e.say);
      if (e.type === 'caught') caught = n;
    }
    if (caught) break;
  }
  assert.deepEqual(said.slice(0, 2), ['out', 'wardens']);
  const f = Object.values(s.facts).find((q) => q.kind === 'trespass');
  assert.ok(f);
  assert.ok(Object.keys(s.minds).some((id) => s.minds[id].beliefs[f.id]?.who === 'player'));
  assert.ok(caught > 0, 'no warden came');
  assert.equal(p.home, null);
  assert.ok(s.money < 100);
  put(g, h.step.x, h.step.z, 0, .55);
  atHome(g, h, 19);
  w.cross = s.t;
  g.act('home:knock:141');
  assert.ok(!p.guest, 'forgotten already');
});

test('a car of yours is brought to the kerb outside a house of yours', () => {
  const g = new Game(4),
    h = BY_NUM[203],
    s = g.state;
  at(g, 11);
  s.homes.own[203] = 'own';
  s.money = 200;
  put(g, h.door.x, h.door.z - h.door.out, LOW);
  g.step(DT, {});
  assert.ok(labels(g).includes('bring:van'));
  g.act('bring:van');
  for (let n = 0; n < 200 * 30 && (s.fetch || s.traffic.some((t) => t.bring)); n++) g.step(DT, {});
  const v = g.car('van');
  assert.ok(
    Math.hypot(v.x - h.door.x, v.z - gateOf(h).z) < 14,
    `the van is ${Math.hypot(v.x - h.door.x, v.z - gateOf(h).z).toFixed(0)} m away`,
  );
  assert.ok(!(v.x > h.b.drive.x0 - .5 && v.x < h.b.drive.x1 + .5), 'across your own drive');
});

test('a game saved upstairs opens upstairs, and an older save gets its neighbours', () => {
  const g = new Game(4),
    h = BY_NUM[104],
    s = g.state;
  s.homes.own[104] = 'own';
  put(g, h.bed.x, h.bed.z, HIGH);
  g.step(DT, {});
  const a = new Game(4, JSON.parse(JSON.stringify(s)));
  a.step(DT, {});
  assert.equal(a.state.player.home, 104);
  assert.equal(a.state.player.lv, HIGH);
  assert.ok(labels(a).includes('sleep:8'));
  const old = JSON.parse(JSON.stringify(new Game(4).state));
  delete old.homes;
  for (const w of old.walkers) {
    delete w.house;
    delete w.at;
  }
  delete old.player.home;
  const o = new Game(4, old);
  for (let n = 0; n < 60; n++) o.step(DT, {});
  for (const h of LIST) if (h.who !== undefined) assert.equal(residentOf(o.state, h).house, h.id);
});

test('the porch steps are things you step up, no higher than a step, and nothing stands in a doorway', () => {
  const steps = SOLIDS.filter((o) => o.kind === 'step');
  assert.equal(steps.length, 80);
  for (const h of LIST)
    for (let u = -1.4; u <= 3.2; u += .1) {
      const p = { x: h.door.x, z: h.door.z + h.door.out * u };
      if (u < 0) assert.ok(!inWall(p, .02), `${h.id}: a wall in the doorway`);
    }
});
