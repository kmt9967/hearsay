// Jumps, vaults, climbs, falls and landings; jumping out of a moving car and the car rolling on; bumping into people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { BUILDINGS, DOORS, groundAt } from '../src/core/city.js';
import { SOLIDS, overlap } from '../src/core/solids.js';
import { CAST } from '../src/core/cast.js';
import { STEP_AT } from '../src/core/night.js';
import { ME, THEM } from '../src/core/crowd.js';

const T = 1 / 30;
/** A town with nobody about and no traffic, at noon. */
const empty = (seed = 4) => {
  const g = new Game(seed),
    s = g.state;
  s.traffic = [];
  s.t = 12 * g.HOUR;
  for (const n of Object.values(s.npcs)) n.inside = true;
  s.gossipClock = 1e9;
  return g;
};
const LANE = { x: 48.5, z: 14 }; // a long straight road with nothing in it

test('a running jump goes further than a walking one, a standing one nowhere, and there is no second jump in the air', () => {
  const far = (speed, run) => {
    const g = empty(),
      p = g.state.player;
    Object.assign(p, { x: 60, z: 88.5, vx: 0, vz: 0, h: 0, vy: 0 });
    for (let i = 0; i < 40; i++) g.update(T, { x: speed, run });
    const x0 = p.x;
    let top = 0;
    g.update(T, { x: speed, run, jump: true });
    for (let i = 0; i < 12; i++) {
      g.update(T, { x: speed, run, jump: i > 4 });
      top = Math.max(top, p.h);
    } // pressing again in the air does nothing
    for (let i = 0; i < 40 && p.h > 0; i++) {
      g.update(T, { x: speed, run });
      top = Math.max(top, p.h);
    }
    return { d: p.x - x0, top };
  };
  const stand = far(0, false),
    walk = far(1, false),
    run = far(1, true);
  assert.ok(stand.d < .05, `standing jump moved ${stand.d}`);
  assert.ok(walk.d > 2 && run.d > walk.d + 1, `walk ${walk.d.toFixed(2)} run ${run.d.toFixed(2)}`);
  for (const j of [stand, walk, run]) assert.ok(j.top > .6 && j.top < 1, `peak ${j.top}`);
});

test('jumping at a wall does not take you into it', () => {
  const g = empty(),
    p = g.state.player,
    b = BUILDINGS.find((h) => h.x1 - h.x0 > 20);
  Object.assign(p, { x: (b.x0 + b.x1) / 2, z: b.z1 + 2.5, vx: 0, vz: 0, h: 0, vy: 0 });
  for (let i = 0; i < 60; i++) g.update(T, { z: -1, run: true, jump: i % 20 === 5 });
  assert.ok(p.z >= b.z1 + .44, `${p.z} against ${b.z1}`);
});

const free = (o, k = 1.9) => {
  const ok = (q) =>
    !BUILDINGS.some((b) => q.x > b.x0 - .5 && q.x < b.x1 + .5 && q.z > b.z0 - .5 && q.z < b.z1 + .5) &&
    !SOLIDS.some((s) => s !== o && overlap(q, .5, s));
  const x = Math.sin(o.a),
    z = Math.cos(o.a);
  return ok({ x: o.x - x * k, z: o.z - z * k }) && ok({ x: o.x + x * k, z: o.z + z * k });
};
test('jumping at a low thing with room beyond vaults over it, never through it', () => {
  const low = SOLIDS.filter(
    (o) => o.r === undefined && o.top - groundAt(o.x, o.z) > .45 && o.top - groundAt(o.x, o.z) < 1.2 && o.d < .5 && free(o),
  );
  assert.ok(low.length > 5, `${low.length} to try`);
  let vaults = 0;
  for (const o of low.slice(0, 12)) {
    const g = empty(),
      p = g.state.player,
      x = Math.sin(o.a),
      z = Math.cos(o.a);
    Object.assign(p, { x: o.x - x * 1.9, z: o.z - z * 1.9, vx: 0, vz: 0, h: 0, vy: 0 });
    const seen = [];
    for (let i = 0; i < 50; i++) {
      g.update(T, { x, z, jump: i === 6 });
      if (p.move) seen.push(p.move.kind);
      const hit = overlap(p, .3, o);
      assert.ok(!hit || groundAt(p.x, p.z) + p.h > o.top - .05, `inside a ${o.kind} at step ${i}`);
    }
    if (seen.includes('vault')) {
      vaults++;
      assert.ok((p.x - o.x) * x + (p.z - o.z) * z > o.d, `vaulted a ${o.kind} and did not land beyond it`);
    }
  }
  assert.ok(vaults >= low.slice(0, 12).length - 2, `${vaults} vaults`);
});

test('a fall from higher up lands harder: bent knees, a roll or a tumble, and hurts in proportion', () => {
  const drop = (h, sp = 0) => {
    const g = empty(),
      p = g.state.player;
    Object.assign(p, { x: LANE.x, z: 40, vx: 0, vz: sp, h, vy: 0, hp: 100 });
    const kinds = new Set();
    for (let i = 0; i < 400; i++) {
      g.update(T, {});
      if (p.move) kinds.add(p.move.kind);
    }
    return { hp: p.hp, kinds: [...kinds], free: !p.move };
  };
  const small = drop(.5),
    mid = drop(1.6),
    roll = drop(3, 6),
    big = drop(3.5),
    huge = drop(8);
  assert.equal(small.hp, 100);
  assert.deepEqual(small.kinds, []);
  assert.ok(mid.kinds.includes('knees') && mid.hp === 100, JSON.stringify(mid));
  assert.ok(roll.kinds.includes('roll'), JSON.stringify(roll));
  assert.ok(big.hp < 100 && big.kinds.length, JSON.stringify(big));
  assert.ok(huge.kinds.includes('tumble') && huge.hp < big.hp, JSON.stringify(huge));
  for (const r of [small, mid, roll, big, huge]) assert.ok(r.free, 'back on your feet afterwards');
});

test('jumping out of a moving car: you keep its speed and the car rolls on without you', () => {
  const run = (v, turn = 0) => {
    const g = empty(),
      s = g.state,
      p = s.player,
      c = s.cars.find((q) => q.id === 'van');
    Object.assign(c, { x: LANE.x, z: LANE.z, a: 0, v, loose: false });
    Object.assign(p, { car: 'van', x: c.x, z: c.z, hp: 100 });
    for (let i = 0; i < 4; i++) g.update(T, { x: turn, z: v > 0 ? -.3 : 0 });
    const was = c.v;
    assert.ok(g.act('exit'));
    const kind = p.move?.kind ?? 'step',
      speed = Math.hypot(p.vx, p.vz),
      z0 = c.z;
    let t = 0;
    while ((p.move || p.h > 0) && t < 900) {
      g.update(T, {});
      t++;
    }
    for (let i = 0; i < 600 && c.v; i++) g.update(T, {});
    return { kind, speed, was, hp: p.hp, rolled: c.z - z0, still: c.v === 0, back: (t * T).toFixed(1) };
  };
  const slow = run(1),
    mid = run(4),
    fast = run(8),
    faster = run(15),
    turning = run(12, .6);
  assert.equal(slow.kind, 'step');
  assert.equal(slow.rolled, 0);
  assert.equal(slow.hp, 100);
  assert.equal(mid.kind, 'stumble');
  assert.equal(mid.hp, 100);
  assert.equal(fast.kind, 'tumble' === fast.kind ? 'tumble' : 'roll');
  assert.ok(fast.hp < 100);
  assert.equal(faster.kind, 'tumble');
  assert.ok(faster.hp < fast.hp, `${faster.hp} vs ${fast.hp}`);
  assert.ok(faster.speed > 12, `kept ${faster.speed}`);
  assert.ok(faster.rolled > 40 && faster.still, `the car rolled ${faster.rolled} m`);
  assert.ok(mid.rolled > 3 && mid.rolled < faster.rolled);
  assert.ok(turning.speed > 9 && turning.hp < 100);
});

test('a door against a wall makes you use the other one; no room either side and you stay in', () => {
  const g = empty(),
    s = g.state,
    p = s.player,
    c = s.cars.find((q) => q.id === 'van'),
    b = BUILDINGS.find(
      (h) =>
        h.x1 - h.x0 > 20 && !BUILDINGS.some((o) => o !== h && o.z0 > h.z1 - .1 && o.z0 < h.z1 + 6 && o.x0 < h.x1 && o.x1 > h.x0),
    );
  Object.assign(c, { x: (b.x0 + b.x1) / 2, z: b.z1 + 1.15, a: Math.PI / 2, v: 0 });
  Object.assign(p, { car: 'van', x: c.x, z: c.z });
  assert.ok(g.act('exit'));
  assert.equal(p.car, null);
  assert.ok(p.z > c.z + 1, `got out at ${p.z} beside ${c.z}`);
  assert.ok(p.board?.out, 'steps out and shuts the door');
  for (let i = 0; i < 100 && p.board; i++) g.update(T, {});
  assert.equal(p.board, null); /* across the bench and out of the far door */
  const other = s.cars.find((q) => q.id !== 'van');
  Object.assign(other, { x: c.x, z: b.z1 + 3.3, a: Math.PI / 2, v: 0 });
  Object.assign(p, { car: 'van', x: c.x, z: c.z });
  assert.equal(g.act('exit'), true);
  assert.equal(p.car, 'van', 'squeezed out between a car and a wall');
});

test('a car you leave rolling hits what is in its way, and the crash is felt', () => {
  const g = empty(),
    s = g.state,
    p = s.player,
    c = s.cars.find((q) => q.id === 'van'),
    park = s.cars.find((q) => q.id !== 'van');
  Object.assign(c, { x: LANE.x, z: LANE.z, a: 0, v: 14, damage: 0 });
  Object.assign(park, { x: LANE.x, z: LANE.z + 22, a: 0, v: 0, damage: 0 });
  Object.assign(p, { car: 'van', x: c.x, z: c.z });
  g.act('exit');
  g.drain();
  for (let i = 0; i < 300; i++) g.update(T, {});
  assert.ok(c.damage > 0 && park.damage > 0, `${c.damage} ${park.damage}`);
  assert.ok(park.z > LANE.z + 22.5, 'the parked car was shoved');
  assert.ok(g.drain().some((e) => e.type === 'crash'));
});

test('hurt badly enough, you black out and wake at the clinic two hours on', () => {
  const g = empty(),
    s = g.state,
    p = s.player,
    t0 = s.t,
    money = s.money;
  Object.assign(p, { x: LANE.x, z: 40, h: 14, vx: 0, vz: 0, vy: 0, hp: 20 });
  for (let i = 0; i < 300; i++) g.update(T, {});
  assert.ok(Math.hypot(p.x - DOORS.clinic.x, p.z - DOORS.clinic.z) < 3, `woke at ${p.x},${p.z}`);
  assert.ok(s.t - t0 >= 2 * g.HOUR);
  assert.ok(p.hp > 0 && s.money <= money);
});

// ---- People ----
// She stands still, as if talking to nobody, so you can walk into her.
const meet = () => {
  const g = empty(5),
    s = g.state,
    p = s.player,
    n = s.npcs.odile;
  n.inside = false;
  Object.assign(n, { x: LANE.x, z: 40, path: null, goal: '#stay', moving: false, chat: 1e6 });
  Object.assign(p, { x: LANE.x, z: 36, vx: 0, vz: 0, h: 0, vy: 0 });
  return { g, s, p, n };
};
const into = (g, p, n, run, frames = 40) => {
  const out = [];
  for (let i = 0; i < frames; i++) {
    g.update(T, { z: 1, run });
    for (const e of g.drain()) if (e.type === 'bumped') out.push(e);
    assert.ok(Math.hypot(p.x - n.x, p.z - n.z) > ME + THEM - .06, 'walked through somebody');
  }
  return out;
};
test('you cannot walk through people: a walk bumps them, a sprint knocks them down, and they remember', () => {
  let { g, s, p, n } = meet();
  const f0 = s.minds.odile.favour;
  const walk = into(g, p, n, false);
  assert.ok(walk.length && ['bump', 'brush'].includes(walk[0].level), JSON.stringify(walk));
  assert.equal(s.minds.odile.favour, f0, 'a first bump is forgiven');
  assert.ok(walk[0].say);
  ({ g, s, p, n } = meet());
  Object.assign(p, { z: 30 });
  for (let i = 0; i < 1; i++);
  const sprint = into(g, p, n, true, 60);
  assert.ok(
    sprint.some((e) => e.level === 'fall'),
    JSON.stringify(sprint),
  );
  assert.ok(n.down > 0 || s.minds.odile.favour < f0 - 5);
  assert.ok((s.minds.odile.past ?? []).some((m) => m.what === 'flat'));
  assert.ok(
    Object.values(s.facts).some((f) => f.kind === 'shove'),
    'somebody saw it, or she did',
  );
});

test('bump the same person again and again and it stops being an accident', () => {
  const { g, s, p, n } = meet(),
    says = [];
  let levels = [];
  for (let k = 0; k < 4; k++) {
    Object.assign(p, { x: LANE.x, z: n.z - 3, vx: 0, vz: 0 });
    n.reel = null;
    n.bumpedAt = -99;
    n.chat = 1e6;
    for (const e of into(g, p, n, false, 50)) {
      says.push(e.say);
      levels.push(e.again);
    }
    for (let i = 0; i < 60; i++) g.update(T, {});
  }
  assert.ok(levels.includes(true), JSON.stringify(levels));
  assert.ok(s.minds.odile.favour < 0 || (s.minds.odile.past ?? []).some((m) => m.what === 'bump'));
});

test('a crowd keeps apart and still reaches the gardens on Lantern Night', () => {
  const g = new Game(12);
  g.state.t = (24 + 17.4) * 20;
  let worst = 9;
  for (let t = 0; t < 20 * 3.4; t += .1) {
    g.update(.1, {});
    const out = CAST.map((c) => g.state.npcs[c.id]).filter((n) => !n.inside && !n.riding);
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) worst = Math.min(worst, Math.hypot(out[i].x - out[j].x, out[i].z - out[j].z));
  }
  assert.ok(worst > THEM * 2 - .15, `two people ${worst.toFixed(2)} m apart`);
  assert.ok(CAST.filter((c) => Math.hypot(g.state.npcs[c.id].x - STEP_AT.x, g.state.npcs[c.id].z - STEP_AT.z) < 15).length >= 10);
});

test('the same keys give the same body: jumps, bails and bumps are not random', () => {
  const play = () => {
    const g = new Game(9),
      p = g.state.player;
    const keys = (i) => ({ x: Math.sin(i / 40), z: Math.cos(i / 55), run: i % 300 < 200, jump: i % 90 === 10 });
    for (let i = 0; i < 2000; i++) g.update(T, keys(i));
    return JSON.stringify([p.x, p.z, p.h, p.hp, g.state.minds.odile.favour, g.state.seq]);
  };
  assert.equal(play(), play());
});
test('a jump tapped for one picture is never lost, however many pictures a second there are', () => {
  for (const fps of [24, 30, 45, 60, 90, 144]) {
    let jumped = 0;
    for (let n = 0; n < 40; n++) {
      const g = new Game(5),
        p = g.state.player;
      for (let k = 0; k < 5 + n; k++) g.update(1 / fps, {});
      g.drain();
      g.update(1 / fps, { jump: true });
      let top = p.h ?? 0;
      for (let k = 0; k < fps / 3; k++) {
        g.update(1 / fps, {});
        top = Math.max(top, p.h);
      }
      if (top > .3 && g.drain().filter((e) => e.type === 'jump').length === 1) jumped++;
    }
    assert.equal(jumped, 40, `at ${fps} pictures a second ${40 - jumped} of 40 taps did nothing`);
  }
});
