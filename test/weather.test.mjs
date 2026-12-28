// Water on the ground, storms and sea mist: all worked out from the seed and the hour, so nothing about them is saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { bank, bankPhase, flicker, grip, kindAt, lightning, mist, shroud, weather, wetness } from '../src/core/weather.js';
import { readFileSync } from 'node:fs';
const hours = (n, step = .25) => Array.from({ length: n / step }, (_, k) => k * step);

test('the ground wets as it rains and dries over the hours after, smoothly, and the same however you come to it', () => {
  for (const seed of [3, 7, 44, 91]) {
    const list = hours(96).map((h) => wetness(seed, h));
    assert.deepEqual(
      hours(96)
        .reverse()
        .map((h) => wetness(seed, h))
        .reverse(),
      list,
      'order does not matter',
    );
    assert.equal(wetness(seed, 0), 0);
    for (const h of hours(95)) {
      const w = wetness(seed, h),
        later = wetness(seed, h + .25),
        rain = weather(seed, h).rain,
        next = weather(seed, h + .25).rain;
      assert.ok(w >= 0 && w <= 1);
      assert.ok(Math.abs(later - w) < .4);
      if (rain === 0 && next === 0 && h > .5) assert.ok(later <= w + .05, `gets wetter with no rain at ${h}`);
    }
    for (const h of hours(90))
      if (kindAt(seed, h) === 'rain' && h % 3 === 0) {
        assert.ok(wetness(seed, h + 2) > .9, 'soaked two hours in');
      }
  }
  const seed = 44,
    end = hours(90).find((h) => h > 12 && kindAt(seed, h) !== 'rain' && kindAt(seed, h - .25) === 'rain');
  assert.ok(wetness(seed, end + 1.2) > .4, 'still wet an hour after');
});
test('tyres hold less on a wet road than a dry one, and get it back as the road dries', () => {
  assert.equal(grip({ rain: 0, wet: 0 }), 1);
  assert.ok(Math.abs(grip({ rain: 1, wet: 1 }) - .72) < 1e-9);
  assert.ok(grip({ rain: 0, wet: .5 }) > grip({ rain: 0, wet: .7 }));
  assert.equal(grip({ rain: 1, wet: 0 }), grip({ rain: 1, wet: 1 }), 'the first of the rain is as slippery');
  const stop = (wet) => {
    const g = new Game(3),
      c = g.car('van'),
      p = g.state.player;
    g.state.traffic.length = 0;
    for (const q of g.state.cars) if (q !== c) q.z += 3000;
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet });
    Object.assign(p, { car: 'van', board: null });
    Object.assign(c, { x: 60, z: 50, a: Math.PI / 2, v: 15, fuel: 40 });
    let n = 0;
    while (c.v > .5 && n++ < 400) g.step(1 / 30, { brake: true });
    return c.x - 60;
  };
  const dry = stop(0),
    half = stop(.5),
    wet = stop(1);
  assert.ok(dry < half && half < wet, [dry, half, wet].map((v) => v.toFixed(1)).join());
});
test('lightning comes only in heavy rain, not in every shower, in short flickers that die away', () => {
  let stormy = 0,
    calm = 0;
  for (let seed = 1; seed < 40; seed++)
    for (let n = 4; n < 32; n++) {
      if (kindAt(seed, n * 3) !== 'rain') {
        for (let t = n * 60 + 12; t < n * 60 + 58; t += 1)
          if (weather(seed, t / 20).rain < .7) assert.equal(lightning(seed, t), null);
        continue;
      }
      let hit = false;
      for (let t = n * 60 + 12; t < n * 60 + 58; t += .2) {
        const L = lightning(seed, t);
        if (!L) continue;
        hit = true;
        assert.ok(L.age >= 0 && L.far >= 250 && L.far <= 1550 && L.near >= 0 && L.near <= 1);
      }
      if (hit) stormy++;
      else calm++;
    }
  assert.ok(stormy > 20 && calm > 20, `${stormy} storms, ${calm} plain showers`);
  assert.equal(flicker(-1), 0);
  assert.equal(flicker(.6), 0);
  assert.ok(flicker(0) === 1 && flicker(.12) < .1);
  let ups = 0,
    was = 0,
    up = false;
  for (let a = 0; a < 1; a += .005) {
    const v = flicker(a);
    if (v > was + .1 && !up) {
      ups++;
      up = true;
    }
    if (v < was) up = false;
    was = v;
  }
  assert.ok(ups <= 3, 'never more than three flashes in a second');
});
test('sea mist lies some mornings only, and never at midday', () => {
  let some = 0;
  for (let day = 0; day < 40; day++) {
    const m = mist(9, day * 24 + 6);
    if (m > .5) some++;
    assert.equal(mist(9, day * 24 + 12), 0);
  }
  assert.ok(some > 10 && some < 35, some);
});

test('fog lies in banks: thick here, thin there, drifting, and as thick as before taken all together', () => {
  const all = [];
  for (let x = 5; x < 580; x += 23) for (let z = 5; z < 280; z += 19) for (const t of [900, 2300, 5000]) all.push(bank(x, z, t));
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  assert.ok(Math.abs(mean - .5) < .06, `mean ${mean}`);
  assert.ok(
    all.filter((b) => b < .15).length > all.length * .1 && all.filter((b) => b > .85).length > all.length * .1,
    'both thin and thick places',
  );
  for (let t = 1000; t < 1400; t += 1)
    assert.ok(Math.abs(bank(100, 100, t + 1) - bank(100, 100, t)) < .1, 'it drifts, it does not jump');
  let least = 1,
    most = 0;
  for (let t = 1000; t < 1500; t += 5) {
    const b = bank(100, 100, t);
    least = Math.min(least, b);
    most = Math.max(most, b);
  }
  assert.ok(most - least > .5, 'and in one place it comes and goes');
});

test('the banks are drawn where the rules have them', () => {
  const src = readFileSync(new URL('../src/render/banks.js', import.meta.url), 'utf8').match(
      /float bankAt\(vec2 p\) \{ return (.*); \}/,
    )[1],
    smoothstep = (a, b, v) => {
      const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return k * k * (3 - 2 * k);
    };
  const drawn = new Function('p', 'fogBank', 'sin', 'smoothstep', `return ${src}`);
  for (const [x, z, t] of [
    [96, 137, 700],
    [352, 170, 4321],
    [505, 285, 9000],
    [12, 260, 77],
  ]) {
    const [a, b, c] = bankPhase(t);
    assert.ok(Math.abs(drawn({ x, y: z }, { x: a, y: b, z: c }, Math.sin, smoothstep) - bank(x, z, t)) < 1e-9);
  }
});

test('people see you less far in a thick bank than in a thin one, and on a clear day it makes no difference', () => {
  const g = new Game(44),
    s = g.state;
  let foggy = null,
    clear = null;
  for (let h = 12; h < 400 && (foggy === null || clear === null); h += 1) {
    if (weather(44, h).fog === 1) foggy ??= h;
    if (weather(44, h).kind === 'clear' && weather(44, h - 3).kind === 'clear') clear ??= h;
  }
  s.t = foggy * 20;
  const views = [];
  for (let x = 20; x < 560; x += 9) {
    Object.assign(s.player, { x, z: 135 });
    const w = g.weather();
    views.push(w.view);
    assert.ok(Math.abs(w.view - weather(44, s.t / 20).view * shroud(1, x, 135, s.t)) < 1e-9);
  }
  assert.ok(Math.min(...views) < .37 && Math.max(...views) > .63, `${Math.min(...views)} to ${Math.max(...views)}`);
  s.t = clear * 20;
  assert.equal(g.weather().view, 1);
  assert.equal(g.weather().bank, undefined);
});
