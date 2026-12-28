// The gearbox behind the rev counter and the engine's sound (src/render/gearbox.js): it reads the speed and never changes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gearbox, engineOf } from '../src/render/gearbox.js';
import { HANDLING } from '../src/core/fleet.js';
import { PEDAL } from '../src/core/ride.js';

const KINDS = Object.keys(HANDLING).filter((k) => !PEDAL.has(k));
/** Speeds up at full or light throttle from rest to just over top speed, one sixtieth of a second at a time. */
function run(kind, gas, upTo = HANDLING[kind].top) {
  const g = new Gearbox(),
    c = { id: 'x', kind, v: 0 },
    out = [];
  for (let t = 0; c.v < upTo; t += 1 / 60) {
    c.v = Math.min(upTo, c.v + 3 / 60);
    g.update(c, gas, 1 / 60);
    out.push({ v: c.v, gear: g.gear, rpm: g.rpm });
    if (c.v >= upTo) break;
  }
  return { g, out };
}

test('every engine kind has its own engine, with a red line above tick-over', () => {
  for (const k of KINDS) {
    const e = engineOf({ kind: k });
    assert.ok(e.red > e.idle * 3, k);
    assert.ok(e.cyl >= 1, k);
  }
  assert.notDeepEqual(engineOf({ kind: 'muscle' }), engineOf({ kind: 'hatch' }));
});

test('pulling away flat out: the gears only go up, each one in turn, to top gear, and the revs stay under the red line', () => {
  for (const k of KINDS) {
    const { g, out } = run(k, 1, HANDLING[k].top * 1.02),
      e = engineOf({ kind: k });
    for (let i = 1; i < out.length; i++) {
      assert.ok(
        out[i].gear >= out[i - 1].gear && out[i].gear - out[i - 1].gear <= 1,
        `${k}: ${out[i - 1].gear} to ${out[i].gear}`,
      );
      assert.ok(out[i].rpm <= e.red * 1.02 + 1, `${k}: ${out[i].rpm} rpm`);
    }
    if (e.gears) assert.equal(g.gear, e.gears.length, `${k} ends in gear ${g.gear}`);
  }
});

test('a light foot changes up sooner than a heavy one', () => {
  for (const k of ['saloon', 'muscle', 'boxtruck', 'sport']) {
    const at = (gas) => run(k, gas).out.find((r) => r.gear === 2)?.v;
    assert.ok(at(.3) < at(1), `${k}: second gear at ${at(.3)} m/s gently, ${at(1)} m/s flat out`);
  }
});

test('slowing down changes down; reversing is R below the red line; standing still is neutral at tick-over; a wreck is silent', () => {
  const g = new Gearbox(),
    c = { id: 'x', kind: 'saloon', v: 20 },
    e = engineOf(c);
  for (let k = 0; k < 120; k++) g.update(c, 1, 1 / 60);
  const top = g.gear;
  for (; c.v > 1; c.v -= .1) g.update(c, -1, 1 / 60);
  assert.ok(g.gear < top, `still in ${g.gear} at a crawl`);
  c.v = 0;
  for (let k = 0; k < 120; k++) g.update(c, 0, 1 / 60);
  assert.equal(g.gear, 0);
  assert.ok(Math.abs(g.rpm - e.idle) < 30, `${g.rpm} rpm at rest`);
  c.v = -HANDLING.saloon.top * .4;
  for (let k = 0; k < 120; k++) g.update(c, -1, 1 / 60);
  assert.equal(g.gear, -1);
  assert.ok(g.rpm < e.red * .95, `${g.rpm} rpm in reverse`);
  c.wrecked = true;
  for (let k = 0; k < 240; k++) g.update(c, 1, 1 / 60);
  assert.ok(g.rpm < 5, `${g.rpm} rpm in a wreck`);
});

test('the scooter has no gears: its revs follow the speed', () => {
  const { out } = run('scooter', 1);
  assert.ok(out.every((r) => r.gear === 1));
  assert.ok(out.at(-1).rpm > out[10].rpm);
});
