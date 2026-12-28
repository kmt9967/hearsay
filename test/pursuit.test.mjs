// A warden who can see you gets to you: round a parked car, through the gap in a hedge, in by the gate of a long fence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { WARDENS } from '../src/core/law.js';
import { inWall } from '../src/core/city.js';

const STEP = 1 / 30;
test('standing still behind something in the street does not keep a warden off', () => {
  const base = new Game(5);
  base.state.player.hidden = true;
  while (base.hour() < 10.6) base.skip(.1);
  base.state.player.hidden = false;
  const kept = base.save();
  for (const [what, you, from] of [
    ['a parked car', [72, 131], [72, 143]],
    ['a parked car', [465, 213], [448, 213]],
    ['a hedge', [414, 230], [414, 240]],
    ['a wall', [501, 226], [501, 240]],
    ['a long fence', [400, 203], [412, 203]],
  ]) {
    const g = Game.load(kept),
      s = g.state,
      p = s.player,
      n = s.npcs[WARDENS[0]];
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
    const stay = () => Object.assign(p, { x: you[0], z: you[1], vx: 0, vz: 0 });
    stay();
    p.room = null;
    g.update(STEP, {});
    for (const id of WARDENS) Object.assign(s.npcs[id], { inside: false, x: 600, z: 20 });
    Object.assign(n, { x: from[0], z: from[1], chase: 9, last: { x: you[0], z: you[1] }, path: null, goal: null });
    g.drain();
    let got = false,
      far = 0;
    for (let t = 0; t < 14 && !got; t += STEP) {
      stay();
      const x = n.x,
        z = n.z;
      g.update(STEP, {});
      got = g.drain().some((e) => e.type === 'caught');
      if (!got) {
        far = Math.max(far, Math.hypot(n.x - x, n.z - z));
        assert.ok(!inWall(n.x, n.z), `${what}: in a wall`);
      }
    }
    assert.ok(got, `${what}: never reached you`);
    assert.ok(far < .6, `${what}: jumped ${far.toFixed(2)} m`);
  }
});
