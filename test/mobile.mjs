// Plays the built game as a phone would, in Chrome's mobile emulation: a 844 x 390 landscape screen, touch only, real
// multi-finger touches sent through the DevTools protocol. Emulation, not a real phone: it checks layout, input and save
// logic, not a phone's speed or its browser's quirks.
// Usage: npm run build && node test/mobile.mjs
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const TYPE = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
const server = createServer(async (q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  try {
    const body = await readFile(`${process.env.DIST ?? 'dist'}${p === '/' ? '/index.html' : p}`);
    r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'text/html' }).end(body);
  } catch {
    r.writeHead(404).end();
  }
}).listen(0);
const url = `${process.env.SITE ?? `http://localhost:${server.address().port}/`}?seed=11`; /* SITE=https://... plays a published copy instead */
await mkdir('shots', { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: [
    '--use-angle=d3d11',
    '--enable-gpu',
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
  ],
});
const PHONE = {
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
};
const context = await browser.newContext(PHONE),
  page = await context.newPage(),
  cdp = await context.newCDPSession(page),
  errors = [],
  results = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
const get = (f, a) => page.evaluate(f, a),
  until = (f, ms = 30000, a) => page.waitForFunction(f, a, { timeout: ms, polling: 100 });
/** Fingers: a list of [id, x, y]. Each call moves every finger listed; touchEnd lifts the ones named. */
const touch = (type, points) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map(([id, x, y]) => ({ id, x, y, radiusX: 8, radiusY: 8, force: 1 })),
  });
const box = async (sel) => {
  const b = await page.locator(sel).first().boundingBox();
  assert.ok(b, `${sel} is not on screen`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, b };
};
async function step(name, fn) {
  const t0 = Date.now();
  try {
    const note = await fn();
    results.push({ name, ok: true });
    console.log(`ok   ${name} ${Date.now() - t0}ms${note ? ` ${note}` : ''}`);
  } catch (e) {
    results.push({ name, ok: false });
    console.log(`FAIL ${name}\n     ${String(e.message).split('\n')[0]}`);
    await page.screenshot({ path: `shots/mobile-fail-${results.length}.png` }).catch(() => {});
  }
}

await page.goto(url);
await until(() => window.hearsay?.now === 'title', 120000);
await page.waitForTimeout(1200);

await step('a phone gets the touch controls and the phone picture settings', async () => {
  const s = await get(() => ({
    touch: !!hearsay.touch,
    cls: document.documentElement.classList.contains('touch'),
    q: hearsay.options.quality,
    fr: hearsay.options.frames,
  }));
  assert.ok(s.touch && s.cls, 'no touch controls');
  assert.equal(s.q, 'phone');
  assert.equal(s.fr, 'a steady 30');
  return `${s.q}, ${s.fr}`;
});

await step('the title screen is played with taps, and the controls show only in play', async () => {
  await page.locator('#screen button.big').first().tap();
  await page.waitForTimeout(400);
  if (!(await get(() => hearsay.now === 'play'))) {
    const b = page.locator('#screen button.big').first();
    if (await b.count()) await b.tap();
  }
  await until(() => hearsay.now === 'play', 30000);
  await page.waitForTimeout(1500);
  await until(() => !document.querySelector('#touch').hidden, 10000).catch(
    () => {},
  ); /* shown on the first drawn frame, and the first frame on this laptop can take several seconds */
  assert.equal(await get(() => document.querySelector('#touch').hidden), false, 'controls hidden in play');
  assert.equal(await get(() => document.pointerLockElement), null, 'a phone has no mouse to lock');
});

await step('the left thumb walks and the right thumb turns the camera at the same time', async () => {
  const p0 = await get(() => ({ ...hearsay.game.state.player })),
    yaw0 = await get(() => hearsay.input.yaw);
  await touch('touchStart', [
    [1, 160, 260],
    [2, 620, 200],
  ]);
  for (let k = 1; k <= 12; k++) {
    await touch('touchMove', [
      [1, 160, 260 - Math.min(60, k * 8)],
      [2, 620 + k * 6, 200],
    ]);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1200);
  const p1 = await get(() => ({ ...hearsay.game.state.player })),
    yaw1 = await get(() => hearsay.input.yaw),
    stick = await get(() => hearsay.input.thumb);
  await touch('touchEnd', []);
  await page.waitForTimeout(200);
  const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  assert.ok(moved > 1, `walked ${moved.toFixed(2)} m`);
  assert.ok(Math.abs(yaw1 - yaw0) > .2, `camera turned ${(yaw1 - yaw0).toFixed(2)}`);
  assert.ok(stick && stick.z < -.5, 'stick not pushed forward');
  assert.equal(await get(() => hearsay.input.thumb), null, 'the stick stays pushed after the thumb lifts');
  return `walked ${moved.toFixed(1)} m, camera turned ${(yaw1 - yaw0).toFixed(2)} rad`;
});

await step('sprint and jump while walking', async () => {
  const run = await box('#touch .foot .run'),
    jump = await box('#touch .foot .brake');
  await touch('touchStart', [[1, 160, 260]]);
  await touch('touchMove', [[1, 160, 200]]);
  await touch('touchStart', [
    [1, 160, 200],
    [3, run.x, run.y],
  ]);
  await page.waitForTimeout(600);
  const running = await get(() => hearsay.input.held.run && hearsay.input.forGame(false).run);
  let top = 0;
  await touch('touchStart', [
    [1, 160, 200],
    [3, run.x, run.y],
    [4, jump.x, jump.y],
  ]);
  await page.waitForTimeout(80);
  await touch('touchEnd', [
    [1, 160, 200],
    [3, run.x, run.y],
  ]);
  for (let k = 0; k < 20; k++) {
    top = Math.max(top, await get(() => hearsay.game.state.player.h ?? 0));
    await page.waitForTimeout(30);
  }
  await touch('touchEnd', []);
  await page.waitForTimeout(300);
  assert.ok(running, 'sprint button not held while walking');
  assert.ok(top > .2, `jump height ${top.toFixed(2)}`);
  assert.equal(await get(() => !!hearsay.input.held.run), false, 'sprint stuck on');
  return `jump ${top.toFixed(2)} m`;
});

await step('tap Use beside the van to get in; the controls change to driving', async () => {
  await get(() => {
    const g = hearsay.game,
      v = g.car('van');
    Object.assign(g.state.player, {
      x: v.x + Math.cos(v.a) * 1.9,
      z: v.z - Math.sin(v.a) * 1.9,
      car: null,
      board: null,
      move: null,
    });
  });
  await page.waitForTimeout(600);
  const use = await box('#touch .foot .act');
  await page.touchscreen.tap(use.x, use.y);
  await until(() => hearsay.game.state.player.car === 'van' && !hearsay.game.state.player.board, 15000);
  await page.waitForTimeout(500);
  const shown = await get(() => [
    getComputedStyle(document.querySelector('#touch .pads.car')).display,
    getComputedStyle(document.querySelector('#touch .pads.foot')).display,
  ]);
  assert.deepEqual(shown, ['block', 'none'], 'driving buttons not shown');
});

await step('steer with the stick while holding the gas', async () => {
  const gas = await box('#touch .car .up'),
    v0 = await get(() => ({ ...hearsay.game.car('van') }));
  await touch('touchStart', [[5, gas.x, gas.y]]);
  await page.waitForTimeout(1500);
  await touch('touchStart', [
    [5, gas.x, gas.y],
    [6, 150, 250],
  ]);
  for (let k = 1; k <= 6; k++) {
    await touch('touchMove', [
      [5, gas.x, gas.y],
      [6, 150 - k * 10, 250],
    ]);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(1200);
  const v1 = await get(() => ({ ...hearsay.game.car('van') }));
  await touch('touchEnd', []);
  const brake = await box('#touch .car .down');
  await touch('touchStart', [[7, brake.x, brake.y]]);
  await page.waitForTimeout(2500);
  await touch('touchEnd', []);
  const went = Math.hypot(v1.x - v0.x, v1.z - v0.z),
    turned = Math.abs(((v1.a - v0.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  assert.ok(went > 4, `drove ${went.toFixed(1)} m`);
  assert.ok(turned > .15, `turned ${turned.toFixed(2)} rad`);
  return `drove ${went.toFixed(1)} m, turned ${turned.toFixed(2)} rad`;
});

await step('at speed, a brushed Get out does nothing; a held one jumps out', async () => {
  await get(() => {
    const c = hearsay.game.car('van');
    c.v = 12;
  });
  const out = await box('#touch .car .act');
  await touch('touchStart', [[8, out.x, out.y]]);
  await page.waitForTimeout(90);
  await touch('touchEnd', []);
  await page.waitForTimeout(300);
  const still = await get(() => hearsay.game.state.player.car === 'van');
  await get(() => {
    hearsay.game.car('van').v = 12;
  });
  await touch('touchStart', [[9, out.x, out.y]]);
  await page.waitForTimeout(700);
  await touch('touchEnd', []);
  await until(() => !hearsay.game.state.player.car, 8000);
  await until(() => !hearsay.game.state.player.move, 15000).catch(() => {});
  assert.ok(still, 'a quick brush threw the player out');
});

await step('talking and menus work by tapping', async () => {
  await get(() => {
    const s = hearsay.game.state,
      n = s.npcs.odile;
    Object.assign(n, { x: s.player.x + 1.4, z: s.player.z, inside: false, chat: 0 });
    s.player.move = null;
  });
  await page.waitForTimeout(800);
  const li = page.locator('#prompts li').filter({ hasText: /Odile/ }).first();
  await li.waitFor({ timeout: 6000 });
  await li.tap();
  await until(() => hearsay.now === 'talk', 6000);
  const opt = page.locator('#talk li button:not([disabled])').first();
  const before = await get(() => document.querySelector('#talk').textContent);
  await opt.tap();
  await page.waitForTimeout(1500);
  const after = await get(() => document.querySelector('#talk').textContent);
  assert.notEqual(before, after, 'tapping an answer did nothing');
  await get(() => hearsay.mode('play'));
  await until(() => !document.querySelector('#touch').hidden, 6000);
  await page.waitForTimeout(
    200,
  ); /* the controls come back on the next frame, and on this laptop a phone frame can take over a second */
  const book = await box('#touch .top .book');
  await page.touchscreen.tap(book.x, book.y);
  await until(() => hearsay.now === 'book', 4000);
  const tab = page.locator('#tabs button').nth(1);
  await tab.tap();
  await page.waitForTimeout(300);
  await get(() => hearsay.mode('play'));
});

await step('the controls fit a phone: big enough for thumbs, clear of each other and on screen', async () => {
  await until(() => hearsay.now === 'play' && !document.querySelector('#touch').hidden, 4000);
  await page.waitForTimeout(300);
  const r = await get(() => {
    const out = [];
    for (const b of document.querySelectorAll('#touch .tb')) {
      const q = b.getBoundingClientRect();
      if (q.width) out.push({ n: b.className, x: q.x, y: q.y, w: q.width, h: q.height });
    }
    return { out, W: innerWidth, H: innerHeight };
  });
  for (const b of r.out) {
    assert.ok(b.w >= 44 && b.h >= 44, `${b.n} is ${b.w}x${b.h}`);
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= r.W && b.y + b.h <= r.H, `${b.n} off screen`);
  }
  for (const a of r.out)
    for (const b of r.out)
      if (a !== b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
        assert.fail(`${a.n} overlaps ${b.n}`);
  await page.screenshot({ path: 'shots/mobile-foot.png' });
  return `${r.out.length} buttons`;
});

const clash = () =>
  get(() => {
    const on = (e) => {
      const q = e.getBoundingClientRect(),
        c = getComputedStyle(e);
      return q.width && q.height && c.visibility !== 'hidden' && +c.opacity > .05
        ? { n: e.id || e.className, x: q.x, y: q.y, w: q.width, h: q.height }
        : null;
    };
    const seen = [...document.querySelectorAll('#speed, #map, #mini, #touch .tb, #prompts li, #task')]
        .filter((e) => !e.closest('[hidden]'))
        .map(on)
        .filter(Boolean),
      out = [];
    for (const a of seen) {
      if (a.x < -1 || a.y < -1 || a.x + a.w > innerWidth + 1 || a.y + a.h > innerHeight + 1) out.push(`${a.n} off screen`);
      for (const b of seen)
        if (a.n < b.n && a.x + 2 < b.x + b.w && b.x + 2 < a.x + a.w && a.y + 2 < b.y + b.h && b.y + 2 < a.y + a.h)
          out.push(`${a.n} over ${b.n}`);
    }
    return { out, n: seen.map((q) => q.n) };
  });
await step('driving on a phone: the speed shows and covers no control', async () => {
  await get(() => {
    const g = hearsay.game,
      v = g.car('van');
    Object.assign(v, { x: 160, z: 94, a: Math.PI / 2, v: 0, u: 0, w: 0, over: false, roll: 0, damage: 0 });
    Object.assign(g.state.player, { x: 160, z: 94, car: 'van', board: null, move: null, room: undefined });
  });
  await page.waitForTimeout(2500);
  const r = await clash(),
    speed = await get(() => document.querySelector('#speed').textContent);
  await page.screenshot({ path: 'shots/mobile-drive.png' });
  assert.ok(r.n.includes('speed'), 'no speed');
  assert.match(speed, /\d/);
  assert.deepEqual(r.out, []);
  const arrow = await get(() => {
    const q = document.querySelector('#speed .sig').getBoundingClientRect();
    return { x: q.x + q.width / 2, y: q.y + q.height / 2, w: q.width };
  }); // tap an arrow to indicate, tap again to stop
  await page.touchscreen.tap(arrow.x, arrow.y);
  await page.waitForTimeout(200);
  const on = await get(() => hearsay.signal.side);
  await page.touchscreen.tap(arrow.x, arrow.y);
  await page.waitForTimeout(200);
  const off = await get(() => hearsay.signal.side);
  assert.equal(on, 1, 'tapping the left arrow puts the indicator on');
  assert.equal(off, 0, 'a second tap turns it off');
  assert.ok(arrow.w >= 40, `the arrow's target is ${arrow.w} px wide`);
  return `${speed}; arrows tap on and off (${Math.round(arrow.w)} px)`;
});

await step('a car on its side: get out and hold the button to heave it upright', async () => {
  await get(() => {
    const c = hearsay.game.car('van');
    c.v = 0;
    c.u = -10;
    c.z = 97.2;
  });
  await until(() => hearsay.game.car('van').over, 15000);
  await page.waitForTimeout(800);
  const out = await box('#touch .car .act');
  await touch('touchStart', [[11, out.x, out.y]]);
  await page.waitForTimeout(800);
  await touch('touchEnd', []);
  await until(() => !hearsay.game.state.player.car && !hearsay.game.state.player.board, 15000);
  await get(() => {
    const s = hearsay.game.state,
      c = hearsay.game.car('van');
    for (const o of s.cars) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 8) o.x += 40;
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'shots/mobile-over.png' });
  const use = await box('#touch .foot .act');
  await touch('touchStart', [[12, use.x, use.y]]);
  await until(() => !hearsay.game.car('van').over, 20000);
  await touch('touchEnd', []);
  await get(() => {
    const c = hearsay.game.car('van');
    Object.assign(c, { roll: Math.PI / 2, over: true });
  });
  await page.waitForTimeout(900);
  const li = await box('#prompts li');
  await touch('touchStart', [[13, li.x, li.y]]);
  await page.waitForTimeout(250);
  await touch('touchEnd', []);
  await page.waitForTimeout(500);
  assert.ok(await get(() => hearsay.game.car('van').over), 'a brush was enough');
  await touch('touchStart', [[14, li.x, li.y]]);
  await until(() => !hearsay.game.car('van').over, 20000);
  await touch('touchEnd', []);
});

await step('eating at the diner by tapping', async () => {
  await get(() => {
    const g = hearsay.game,
      s = g.state;
    Object.assign(s.player, { x: 464.5, z: 106, car: null, move: null, room: undefined, hp: 40 });
    s.money = 50;
  });
  await until(() => hearsay.game.state.player.room === 'diner', 15000);
  await until(() => hearsay.game.actions().length > 0, 2000).catch(() => {});
  const at = await get(() => {
    const g = hearsay.game,
      p = g.state.player;
    for (let x = -12; x <= 12; x += .5)
      for (let z = -8; z <= 8; z += .5) {
        const was = { x: p.x, z: p.z };
        p.x = 464.5 + x;
        p.z = 102 + z;
        if (g.roomActions().some((a) => a.id.startsWith('eat:'))) return [p.x, p.z];
        Object.assign(p, was);
      }
    return null;
  });
  assert.ok(at, 'no counter');
  await page.waitForTimeout(1200);
  const li = page
    .locator('#prompts li')
    .filter({ hasText: /\(\d+\)/ })
    .first();
  await li.waitFor({ timeout: 8000 });
  await page.screenshot({ path: 'shots/mobile-diner.png' });
  await li.tap();
  await until(() => hearsay.game.state.money < 50, 6000);
  assert.ok(await get(() => !!hearsay.game.state.player.tray), 'no plate in your hands');
  await get(() => {
    const g = hearsay.game,
      p = g.state.player;
    for (let x = -12; x <= 12; x += .5)
      for (let z = -8; z <= 8; z += .5) {
        const was = { x: p.x, z: p.z };
        p.x = 464.5 + x;
        p.z = 102 + z;
        if (g.roomActions().some((a) => a.id.startsWith('dine:'))) return;
        Object.assign(p, was);
      }
  });
  const sit = page
    .locator('#prompts li')
    .filter({ hasText: /Sit down and eat/ })
    .first();
  await sit.waitFor({ timeout: 8000 });
  await sit.tap();
  await until(() => hearsay.game.state.player.sitting && hearsay.game.state.player.hp > 45, 20000);
  await page.screenshot({ path: 'shots/mobile-meal.png' });
  const r = await clash();
  assert.deepEqual(r.out, []);
});

await step('a shot at pool with one finger to aim and one held on the button', async () => {
  const { ROOMS } = await import('../src/core/rooms.js'),
    r = ROOMS.bar,
    d = r.door,
    spot = r.at(8.6, 6),
    put = (x, z) => get(([x, z]) => Object.assign(hearsay.game.state.player, { x, z, vx: 0, vz: 0 }), [x, z]);
  await get(() => {
    const s = hearsay.game.state;
    s.t = Math.floor(s.t / 480) * 480 + 18 * 20;
    s.pool = null;
    s.money = 50;
    Object.assign(s.player, { car: null, move: null, sitting: null, tray: null, home: null });
  });
  for (let i = 0; i < 14; i++) {
    await put(d.x, d.z + d.out * (1.4 - .2 * i));
    await page.waitForTimeout(50);
  }
  await until(() => hearsay.game.state.player.room === 'bar', 8000);
  await put(spot.x, spot.z);
  await page.waitForTimeout(500);
  if (await get(() => !!hearsay.game.state.pool?.on)) {
    await get(() => hearsay.act('cue:ask'));
    await page.waitForTimeout(800);
  }
  const solo = page
    .locator('#prompts li')
    .filter({ hasText: /Knock the balls/ })
    .first();
  await solo.waitFor({ timeout: 8000 });
  await solo.tap();
  await until(() => hearsay.game.state.pool?.phase === 'aim', 15000);
  await page.waitForTimeout(900);
  const aim = await get(() => hearsay.game.state.pool.aim);
  await touch('touchStart', [[1, 480, 150]]);
  for (let k = 1; k <= 6; k++) {
    await touch('touchMove', [[1, 480 + k * 7, 150]]);
    await page.waitForTimeout(30);
  }
  await touch('touchEnd', []);
  await page.waitForTimeout(300);
  assert.ok(Math.abs((await get(() => hearsay.game.state.pool.aim)) - aim) > .02, 'a finger does not aim');
  await page.screenshot({ path: 'shots/mobile-pool.png' });
  const q = await box('#prompts li');
  await touch('touchStart', [[2, q.x, q.y]]);
  await page.waitForTimeout(800);
  assert.ok((await get(() => hearsay.game.state.pool.draw)) > .2, 'the cue is not drawn back');
  await page.screenshot({ path: 'shots/mobile-pool-drawn.png' });
  await touch('touchEnd', []);
  await until(() => hearsay.game.state.pool.shots === 1, 4000);
  const c = await clash();
  assert.deepEqual(c.out, []);
  await until(() => hearsay.game.state.pool.phase === 'aim', 20000);
  await get(() => hearsay.act('cue:quit'));
  await until(() => !hearsay.game.state.pool.on, 4000);
});
await step('upright, it asks you to turn the phone', async () => {
  await page.setViewportSize({
    width: 390,
    height: 844,
  }); /* waits for the sign rather than a fixed time: a throttled laptop can take longer than half a second to lay out */
  const shown = await page
    .waitForFunction(() => !document.querySelector('#rotate').hidden, null, { timeout: 5000 })
    .then(
      () => true,
      () => false,
    );
  await page.screenshot({ path: 'shots/mobile-upright.png' });
  await page.setViewportSize({ width: 844, height: 390 });
  const gone = await page
    .waitForFunction(() => document.querySelector('#rotate').hidden, null, { timeout: 5000 })
    .then(
      () => true,
      () => false,
    );
  assert.ok(shown, 'no rotate sign');
  assert.ok(gone, 'rotate sign stays');
});

await step('a game saved on the phone continues, with its settings', async () => {
  const before = await get(() => {
    hearsay.save?.();
    return { x: hearsay.game.state.player.x, money: hearsay.game.state.money };
  });
  await page.reload();
  await until(() => window.hearsay?.now === 'title', 120000);
  const q = await get(() => hearsay.options.quality);
  const cont = page.locator('#screen button.big', { hasText: /Continue/ });
  await cont.tap();
  await until(() => hearsay.now === 'play', 30000);
  const after = await get(() => ({ x: hearsay.game.state.player.x, money: hearsay.game.state.money }));
  assert.equal(q, 'phone');
  assert.ok(Math.abs(after.x - before.x) < 3, `back at ${after.x}, was ${before.x}`);
  assert.equal(after.money, before.money);
});

await step('frames on the phone preset (on this laptop, emulated)', async () => {
  await page.waitForTimeout(2000);
  const f = await get(async () => {
    const t = [];
    let last = performance.now();
    for (let k = 0; k < 90; k++) {
      await new Promise((r) => requestAnimationFrame(r));
      const n = performance.now();
      t.push(n - last);
      last = n;
    }
    t.sort((a, b) => a - b);
    return { mid: t[45], slow: t[85] };
  });
  const px = await get(() => {
    const c = document.querySelector('#view');
    return `${c.width}x${c.height}`;
  });
  return `drawn at ${px}; median frame ${f.mid.toFixed(1)} ms, 95th ${f.slow.toFixed(1)} ms (held to 30 a second)`;
});

console.log(errors.length ? `page errors:\n  ${errors.slice(0, 5).join('\n  ')}` : 'no page errors');
console.log(`${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`);
await browser.close();
server.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
