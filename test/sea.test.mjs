// The bay at the beach: the ground under it, wading, swimming, the buoys and the raft, a rough sea, and what people say about it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { BAY, bayFloor, DIP, depthAt, FLOAT, RAFT, sandAt, SWIM, swellAt, WATER } from '../src/core/bay.js';
import { collide, groundAt } from '../src/core/city.js';
import { seaAt } from '../src/core/weather.js';
import { DRIPPING, KNEE, SWIMMING, WADE, WAITING } from '../src/core/sea.js';
import { temperOf } from '../src/core/crowd.js';
import { MEMORY } from '../src/core/will.js';
import { PASSER } from '../src/core/words.js';

const DT = 1 / 30,
  at = (over = {}, sea = .2) => {
    const g = new Game(44),
      s = g.state;
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0, sea });
    s.t = 480 + 12 * 20;
    s.traffic = [];
    for (const w of s.walkers) w.inside = true;
    for (const n of Object.values(s.npcs)) n.inside = true;
    Object.assign(s.player, { x: 505, z: 290, a: 0, vx: 0, vz: 0, h: 0, vy: 0, wind: 1, car: null, room: null, ...over });
    return g;
  };
const run = (g, sec, input = {}) => {
  const seen = [];
  for (let k = 0; k < sec / DT; k++) {
    g.step(DT, { x: 0, z: 0, ...input });
    seen.push(...g.drain());
  }
  return seen;
};

test('the ground of the bay is the sand you see, and deep water carries you', () => {
  for (let z = BAY.z0 + .5; z < BAY.z1; z += 1.7) {
    assert.equal(groundAt(500, z), bayFloor(z));
    assert.ok(bayFloor(z) >= sandAt(z) && bayFloor(z) >= WATER - FLOAT);
  }
  assert.ok(Math.abs(groundAt(500, DIP - 1) - .04) < 1e-9);
  assert.equal(depthAt(500, DIP), 0);
  assert.ok(depthAt(500, BAY.z1) > 3);
  assert.equal(depthAt(200, BAY.z1), 0, 'the harbour is not a bathing place');
});
test('you wade slower the deeper it gets, swim when you are out of your depth, and come out wet and unhurt', () => {
  const g = at(),
    p = g.state.player;
  let shallow = 0,
    deep = 0;
  for (let k = 0; k < 900 && !p.swim; k++) {
    g.step(DT, { x: 0, z: 1 });
    const d = depthAt(p.x, p.z),
      v = Math.hypot(p.vx, p.vz);
    if (d < .02 && k > 20) shallow = v;
    else if (d > 1.05) deep = deep || v;
  }
  assert.ok(p.swim && shallow > 3.5 && deep < shallow * .55, `${shallow} ${deep}`);
  assert.ok(depthAt(p.x, p.z) >= SWIM);
  run(g, 2, { z: 1 });
  assert.ok(Math.hypot(p.vx, p.vz) < 1.3);
  run(g, 3, { z: 1, run: true });
  assert.ok(p.stroke && Math.hypot(p.vx, p.vz) > 1.7 && p.wind < .95);
  const seen = run(g, 30, { z: -1 });
  assert.ok(!p.swim && depthAt(p.x, p.z) === 0);
  assert.ok(seen.some((e) => e.type === 'ashore'));
  assert.ok(p.soakedAt > 0);
  assert.equal(p.hp, 100);
});
test('nobody gets past the buoys, and cars and loose things stay ashore', () => {
  for (const [x, z] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [.7, .7],
    [-.7, .7],
  ]) {
    const g = at({ z: 315 }),
      p = g.state.player;
    run(g, 95, { x, z });
    assert.ok(p.x > BAY.x0 && p.x < BAY.x1 && p.z < BAY.z1, `${p.x} ${p.z}`);
    assert.ok(Number.isFinite(p.x + p.z));
  }
  const q = { x: 500, z: 300 };
  collide(q, .3, 0, true);
  assert.ok(q.z < 287, `a thing at z ${q.z}`);
  const g = at(),
    c = g.car('van');
  Object.assign(c, { x: 500, z: 262, a: 0, v: 14, lv: 0 });
  Object.assign(g.state.player, { car: 'van', x: c.x, z: c.z });
  run(g, 5, { z: 1, run: true });
  assert.ok(c.z < 287, `the van at z ${c.z}`);
});
test('the raft: up out of the water, stand on it, and off the edge again without harm', () => {
  const g = at({ x: RAFT.x, z: RAFT.z - RAFT.d - .7 }),
    p = g.state.player;
  run(g, .5);
  assert.ok(p.swim);
  assert.deepEqual(
    g.actions().map((a) => a.id),
    ['raft'],
  );
  g.act('raft');
  run(g, 2);
  assert.ok(!p.swim && !p.move);
  assert.ok(Math.abs(groundAt(p.x, p.z) + p.h - RAFT.top) < .02, `feet at ${groundAt(p.x, p.z) + p.h}`);
  const seen = run(g, 4, { x: 1 });
  assert.ok(p.swim, 'off the edge you are swimming');
  assert.ok(
    seen.some((e) => e.type === 'plunge'),
    'and it splashes',
  );
  assert.equal(p.hp, 100);
  assert.ok(!(p.down > 0));
});
test('with your arms full you go no deeper than your chest', () => {
  const g = at({ cargo: { kind: 'parcel' } }),
    p = g.state.player;
  const seen = run(g, 14, { z: 1 });
  assert.ok(!p.swim && depthAt(p.x, p.z) <= .96, `${depthAt(p.x, p.z)}`);
  assert.equal(seen.filter((e) => e.type === 'armsFull').length, 1);
});
test('a heavy sea sets you towards the beach; a calm one leaves you where you are', () => {
  for (const [sea, moved] of [
    [.2, false],
    [1, true],
  ]) {
    const g = at({ z: 318 }, sea),
      p = g.state.player;
    run(g, 10);
    assert.equal(p.z < 317, moved, `sea ${sea}: z ${p.z}`);
  }
});
test('whoever sees you in there says so once, remembers it, and is not turned against you', () => {
  const g = at({ z: 311 }),
    s = g.state;
  Object.assign(s.npcs.pell, { inside: false, x: 503, z: 284, a: 0, path: null, goal: null, wait: 60 });
  const was = s.minds.pell.favour,
    hold = () => Object.assign(s.npcs.pell, { x: 503, z: 284, inside: false });
  let said = [];
  for (let k = 0; k < 12; k++) {
    hold();
    said.push(...run(g, 1).filter((e) => e.type === 'swimSeen'));
  }
  assert.equal(said.length, 1);
  assert.equal(said[0].say, SWIMMING[temperOf('pell')][0]);
  assert.ok(s.minds.pell.past.some((e) => e.what === 'swim'));
  assert.ok(s.minds.pell.favour >= was);
  assert.ok(!Object.values(s.facts).some((f) => f.kind === 'swim'), 'no crime in it');
});
test('a warden after you stops at the chest, waits, and cannot take you while you swim', () => {
  const g = at({ z: 312 }),
    s = g.state,
    w = s.npcs.w1;
  for (const id of ['w1', 'w2', 'w3', 'w4']) s.npcs[id].chase = 0;
  Object.assign(w, { inside: false, x: 505, z: 288, chase: 60, path: null, down: 0 });
  const seen = [];
  for (let k = 0; k < 20; k++) {
    w.chase = 60;
    seen.push(...run(g, 1));
    assert.ok(depthAt(w.x, w.z) <= WADE + .02, `the warden is ${depthAt(w.x, w.z)} m deep`);
  }
  assert.ok(!seen.some((e) => e.type === 'caught' || e.type === 'arrested'));
  assert.ok(s.player.swim);
  assert.ok(
    seen.some((e) => e.type === 'waiting' && e.say === WAITING),
    'and tells you so',
  );
});
test('the sea builds and dies down over hours, and the picture rides the same swell', () => {
  let most = 0,
    least = 1,
    jump = 0;
  for (let h = 0; h < 24 * 20; h += .25) {
    const a = seaAt(7, h);
    assert.ok(a >= 0 && a <= 1);
    most = Math.max(most, a);
    least = Math.min(least, a);
    jump = Math.max(jump, Math.abs(seaAt(7, h + .05) - a));
  }
  assert.ok(most > .7 && least < .35, `${least} to ${most}`);
  assert.ok(jump < .15, `it jumps by ${jump}`);
  for (let t = 0; t < 60; t += .7) {
    assert.ok(Math.abs(swellAt(500, 300, t, 0)) < .13);
    assert.ok(Math.abs(swellAt(500, 300, t, 1)) < .75);
  }
  const shader = readFileSync(new URL('../src/render/materials.js', import.meta.url), 'utf8');
  assert.ok(
    shader.includes(
      '(sin(p.x * .09 + uTime * .9) * .12 + sin(p.z * .13 - uTime * .7) * .1) * (.5 + 1.6 * uSea) + sin(p.x * .05 + p.z * .21 + uTime * 1.35) * .22 * uSea * uSea',
    ),
    'the shader of the sea has the sum of swellAt',
  );
});
test('a game saved in the water goes on in the water, and an older one without any of this loads', () => {
  const g = at({ z: 312 });
  run(g, 1);
  const h = Game.load(g.save());
  assert.ok(h.state.player.swim);
  run(h, 2, { z: -1 });
  assert.ok(h.state.player.z < 312);
  const old = JSON.parse(g.save());
  const p = (old.state ?? old).player;
  for (const k of ['swim', 'dunk', 'seaAt', 'swam', 'stroke', 'soakedAt']) delete p[k];
  p.z = 280;
  const o = Game.load(JSON.stringify(old));
  run(o, 2, { z: 1 });
  assert.ok(Number.isFinite(o.state.player.z));
});
test('there are words for all of it', () => {
  for (const t of ['kind', 'plain', 'cold', 'warden']) {
    assert.equal(SWIMMING[t].length, 2);
    assert.ok(DRIPPING[t]);
  }
  assert.ok(MEMORY.swim[1]);
  assert.ok(PASSER.swim.length && PASSER.rough.length);
});

test('on a quiet dry day people out for a walk go through the water to their ankles, and come out again; not in rain or a heavy sea', () => {
  const day = (weather) => {
    const g = new Game(7),
      s = g.state;
    s.t = (24 + 11) * 20;
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0, sea: .2, ...weather });
    const who = new Map(),
      left = new Set();
    let deepest = 0;
    for (let k = 0; k < 170 / DT; k++) {
      Object.assign(s.player, { x: 505, z: 285, car: null, room: null, hp: 100 });
      g.update(DT, {});
      g.drain();
      for (const w of s.walkers)
        if (!w.inside) {
          const d = depthAt(w.x, w.z);
          deepest = Math.max(deepest, d);
          if (d > .03) who.set(w.id, (who.get(w.id) ?? 0) + DT);
          else if (who.has(w.id)) left.add(w.id);
        }
    }
    return { who, left, deepest };
  };
  const fine = day({});
  assert.ok(fine.who.size >= 4, `${fine.who.size} people went in`);
  assert.ok(fine.left.size >= 3, `${fine.left.size} came out`);
  assert.ok(fine.deepest < .32, `no deeper than the ankles: ${fine.deepest}`);
  assert.ok(
    [...fine.who.values()].some((t) => t > 8),
    'they take their time',
  );
  assert.equal(day({ sea: .8 }).who.size, 0, 'nobody in a heavy sea');
  assert.equal(day({ kind: 'rain', rain: 1 }).who.size, 0, 'nobody in the rain');
});

test('nobody runs out of their depth, whatever they are running from', () => {
  const g = at({ x: 505, z: 288 }),
    s = g.state,
    w = s.walkers[3];
  Object.assign(w, { inside: false, x: 500, z: 294, flee: 8, from: { x: 500, z: 288 }, down: 0, drive: null, ride: null });
  let far = 0;
  for (let k = 0; k < 7 / DT; k++) {
    g.update(DT, {});
    g.drain();
    far = Math.max(far, depthAt(w.x, w.z));
  }
  assert.ok(far > .3 && far <= KNEE + 1e-6, `${far} m of water`);
  const n = Object.values(s.npcs)[4];
  Object.assign(n, { inside: false, x: 498, z: 320 });
  g.update(DT, {});
  assert.ok(depthAt(n.x, n.z) <= WADE + .02, `${depthAt(n.x, n.z)}`);
});
