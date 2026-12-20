// Plays the built game in real Chrome with real key presses, and measures frame times on this machine.
// Usage: npm run build && node test/browser.mjs [--shots]
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import os from 'node:os';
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
    '--window-size=1920,1080',
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
});
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(),
  errors = [],
  results = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
const get = (f, a) => page.evaluate(f, a),
  mode = () => get(() => hearsay.now),
  shot = (n) => page.screenshot({ path: `shots/${n}.png` });
// A laptop that gets hot drops its processor to a crawl for half a minute at a time, and then every timed check fails whatever the game does.
// REST=20 stops the game for that many seconds before each check, and on until the processor is back to speed. Each check that met a slow spell says so.
const loop = () => {
  const t = performance.now();
  let x = 0;
  for (let i = 0; i < 2e7; i++) x = (x + i * 7) % 1000003;
  return performance.now() - t + x * 0;
};
loop();
const REST = +(process.env.REST ?? 0),
  usual = Math.min(loop(), loop(), loop()),
  slow = () => Math.min(loop(), loop()) > usual * 3,
  cdp = await page.context().newCDPSession(page);
await cdp.send('Debugger.enable');
const rest = async () => {
  if (!REST || !results.length) return;
  await cdp.send('Debugger.pause');
  const t = Date.now();
  get(() => 0).catch(() => {});
  do await new Promise((r) => setTimeout(r, REST * 1000));
  while (slow() && Date.now() - t < 180000);
  await cdp.send('Debugger.resume').catch(() => {});
};
const step = async (name, f) => {
  await rest();
  const cool = !slow(),
    t = Date.now();
  try {
    const note = await f();
    results.push({ name, ok: true, note });
  } catch (e) {
    results.push({
      name,
      ok: false,
      note: String(e.message)
        .split('\n')
        .filter((l) => l.trim())
        .slice(0, 4)
        .join(' | '),
    });
    await shot(`failed-${results.length}`);
  }
  if (!cool || slow()) {
    results.at(-1).slowed = true;
    console.log('     the laptop had slowed itself down during the next check');
  }
  console.log(results.at(-1).ok ? 'ok  ' : 'FAIL', name, `${Date.now() - t}ms`, results.at(-1).note ?? '');
};
const frames = async (ms) => {
  await get(() => {
    hearsay.view.frames.length = 0;
  });
  await page.waitForTimeout(ms);
  return get(() => hearsay.view.report());
};
const until = (f, ms = 30000, a) => page.waitForFunction(f, a, { timeout: ms, polling: 100 });

const perf = {};
await step('loads to the title', async () => {
  await page.goto(url);
  await until(() => window.hearsay?.now === 'title');
  await page.waitForTimeout(1500);
  await shot('title');
});
await step('starts with the keyboard alone', async () => {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await shot('intro');
  await page.keyboard.press('Enter');
  await until(() => hearsay.now === 'play');
});
await step('walks when W is held', async () => {
  const a = await get(() => hearsay.game.state.player.z);
  await page.keyboard.down('w');
  await page.waitForTimeout(900);
  await page.keyboard.up('w');
  assert.notEqual(await get(() => hearsay.game.state.player.z), a);
});
await step('a lamp post, a bench and a wall stop you; Space jumps; F9 shows the outlines', async () => {
  const out = await get(async () => {
    const g = hearsay.game,
      p = g.state.player,
      { SOLIDS } = hearsay.solids,
      wait = (ms) => new Promise((r) => setTimeout(r, ms)),
      report = [],
      was = { x: p.x, z: p.z, a: p.a, yaw: hearsay.input.yaw };
    for (const kind of ['lamp', 'bench']) {
      const o = SOLIDS.filter((q) => q.kind === kind && q.z > 90 && q.z < 200)[3];
      Object.assign(p, { x: o.x - 3.5, z: o.z, vx: 0, vz: 0 });
      hearsay.input.yaw = Math.PI / 2;
      await wait(200);
      hearsay.input.held.up = true;
      let least = 9;
      const t0 = performance.now();
      while (performance.now() - t0 < 1500) {
        await wait(30);
        least = Math.min(least, Math.hypot(p.x - o.x, p.z - o.z));
      }
      hearsay.input.held.up = false;
      report.push([kind, least]);
    }
    hearsay.solids.was = was;
    return report;
  });
  for (const [kind, least] of out)
    assert.ok(least > (kind === 'lamp' ? .55 : .3), `came within ${least.toFixed(2)} m of a ${kind}`);
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  const h = await get(() => hearsay.game.state.player.h);
  assert.ok(h > .1, `jump height ${h}`);
  await page.keyboard.press('F9');
  await page.waitForTimeout(500);
  await shot('solids');
  assert.ok(await get(() => hearsay.view.debug.group.visible));
  await page.keyboard.press('F9');
  await page.waitForTimeout(700);
  await get(() => {
    const w = hearsay.solids.was,
      p = hearsay.game.state.player;
    Object.assign(p, { x: w.x, z: w.z, a: w.a, vx: 0, vz: 0, h: 0, vy: 0 });
    hearsay.input.yaw = w.yaw;
  }); // back where the next steps expect you
  return out.map(([k, d]) => `${k} ${d.toFixed(2)} m`).join(', ') + `, jumped ${h.toFixed(2)} m`;
});
/** Watches body i frame by frame while it lies and gets up: how far its feet go under the street, and the largest gap between
 *  the street and the lowest part touching it (a body lying or getting up should never hang in the air). */
const fall = (i, n = 480) =>
  get(
    ([i, n]) =>
      new Promise((done) => {
        const P = hearsay.view.people,
          b = P.list[i],
          l = P.last[i],
          V = b.root.position.constructor,
          at = new V();
        let foot = 9,
          gap = 0,
          low = 9,
          landed = false,
          seen = 0,
          k = 0;
        /* The gap counts from the first touch of the street: a body thrown by a car is rightly in the air before that, and on a slow,
     throttled machine the measuring can start while it still is. A body that never touches the street at all fails on `low`. */
        const tick = () => {
          if (l.rag || l.getup) {
            seen++;
            b.root.updateMatrixWorld(true);
            const g = (o) => o.getWorldPosition(at).y - hearsay.ground(at.x, at.z);
            foot = Math.min(foot, g(b.limbs.legL[2]), g(b.limbs.legR[2]));
            if (b.contacts) {
              const m = Math.min(...b.contacts.map(([o, r]) => g(o) - r));
              low = Math.min(low, m);
              if (m < .03) landed = true;
              if (landed) gap = Math.max(gap, m);
            }
          }
          if (++k < n) requestAnimationFrame(tick);
          else done({ foot, gap: landed ? gap : low, seen });
        };
        requestAnimationFrame(tick);
      }),
    [i, n],
  );
/** How a drawn body stands: hip and lowest foot above the street under it, and how far the hip bone is from its own place. */
const stance = (i) =>
  get((i) => {
    const P = hearsay.view.people,
      b = P.list[i],
      l = P.last[i];
    if (!b) return null;
    b.root.updateMatrixWorld(true);
    const w = (o) => o.getWorldPosition(new b.root.position.constructor()).y;
    return {
      hip: w(b.hips) - l.y,
      foot: Math.min(w(b.limbs.legL[2]), w(b.limbs.legR[2])) - l.y,
      off: b.hips.position.distanceTo(b.hipRest),
      rag: !!l.rag,
    };
  }, i);
await step('jumps out of the moving van: a limp tumble, back on your feet, and the van rolls on', async () => {
  /* Measured with both feet on the street: the step before ends with a jump, and on a throttled machine the body can still be in the air. */
  await until(() => {
    const p = hearsay.game.state.player,
      P = hearsay.view.people,
      i = P.list.length - 1,
      b = P.list[i],
      l = P.last[i];
    return !(p.h > .001) && !p.move && Math.abs(b.root.position.y - l.y) < .005;
  }, 15000);
  await page.waitForTimeout(300);
  const stood = await stance(await get(() => hearsay.view.people.list.length - 1));
  const was = await get(() => {
    const g = hearsay.game,
      p = g.state.player,
      v = g.car('van');
    const keep = { p: { x: p.x, z: p.z, a: p.a, hp: p.hp ?? 100 }, v: { x: v.x, z: v.z, a: v.a } };
    Object.assign(v, { x: 48.5, z: 14, a: 0, v: 15 });
    Object.assign(p, { car: 'van', x: v.x, z: v.z });
    hearsay.solids.keep = keep;
    return keep;
  });
  await page.waitForTimeout(400);
  await get(() => hearsay.game.act('exit'));
  await until(
    () => hearsay.view.people.last.some((l) => l?.rag?.t >= .7),
    15000,
  ); /* 0.7 s of the fall itself, not of the clock: on a throttled machine frames are capped at 0.1 s, and a wall-clock wait caught the body still in the air */
  const me = await get(() => hearsay.view.people.list.length - 1);
  const limp = await get(
    () => !!hearsay.view.people.last[hearsay.view.people.last.length - 1]?.rag || hearsay.view.people.last.some((l) => l?.rag),
  );
  await shot('tumble');
  const watched = await fall(me);
  await until(() => !hearsay.game.state.player.move, 15000);
  await until(
    (i) => {
      const P = hearsay.view.people,
        l = P.last[i],
        b = P.list[i];
      return !l.rag && !l.getup && !(b.weights.crouchOut > .01);
    },
    15000,
    me,
  );
  await page.waitForTimeout(300);
  await shot('back-up'); // standing, all the way: however slow the machine is running
  const up = await stance(me);
  const r = await get(() => {
    const g = hearsay.game,
      v = g.car('van'),
      p = g.state.player;
    return { rolled: v.z - 14, hp: p.hp, rag: hearsay.view.people.last.some((l) => l?.rag) };
  });
  await get(() => {
    const k = hearsay.solids.keep,
      g = hearsay.game,
      p = g.state.player,
      v = g.car('van');
    Object.assign(v, { ...k.v, v: 0, loose: false });
    Object.assign(p, { ...k.p, car: null, move: null, vx: 0, vz: 0, h: 0, vy: 0 });
  });
  assert.ok(watched.seen > 20, 'did not see the fall');
  assert.ok(watched.foot > -.02, `a foot went ${(-watched.foot * 100).toFixed(0)} cm under the street while down`);
  assert.ok(watched.gap < .12, `the body hung ${(watched.gap * 100).toFixed(0)} cm above the street while down`);
  assert.ok(up && !up.rag, 'no standing body');
  assert.ok(up.off < .002, `the hips stayed ${(up.off * 100).toFixed(1)} cm out of place after getting up`);
  assert.ok(up.foot > -.03, `the feet are ${(-up.foot * 100).toFixed(1)} cm under the street`);
  assert.ok(up.hip > stood.hip - .06, `the hips stand ${((stood.hip - up.hip) * 100).toFixed(1)} cm lower than before the fall`);
  assert.ok(limp, 'no limp body');
  assert.ok(r.rolled > 25, `the van rolled ${r.rolled} m`);
  assert.ok(r.hp < 100);
  assert.ok(!r.rag, 'still limp after getting up');
  return `van rolled ${r.rolled.toFixed(0)} m, health ${Math.round(r.hp)}; while down, feet at least ${watched.foot.toFixed(2)} m above the street; standing hips ${stood.hip.toFixed(2)} m before, ${up.hip.toFixed(2)} m after, feet ${up.foot.toFixed(2)} m`;
});
await step('walking into somebody bumps them, and they say so', async () => {
  const out = await get(async () => {
    const g = hearsay.game,
      s = g.state,
      p = s.player,
      n = s.npcs.odile,
      keep = { x: p.x, z: p.z, a: p.a, yaw: hearsay.input.yaw, n: { x: n.x, z: n.z, inside: n.inside, chat: n.chat } },
      seen = [],
      emit = g.emit.bind(g);
    g.emit = (t, d = {}) => {
      if (t === 'bumped') seen.push(d.level);
      return emit(t, d);
    };
    Object.assign(n, { x: p.x, z: p.z + 3.2, inside: false, chat: 30, path: null });
    hearsay.input.yaw = 0;
    hearsay.input.held.up = true;
    await new Promise((r) => setTimeout(r, 1600));
    hearsay.input.held.up = false;
    const gap = Math.hypot(p.x - n.x, p.z - n.z);
    g.emit = emit;
    Object.assign(p, { x: keep.x, z: keep.z, a: keep.a, vx: 0, vz: 0 });
    hearsay.input.yaw = keep.yaw;
    Object.assign(n, keep.n);
    return { seen, gap };
  });
  await shot('bump');
  assert.ok(out.seen.length, 'no bump');
  assert.ok(out.gap > .7, `walked into her: ${out.gap}`);
  return `${out.seen.join(', ')}; ${out.gap.toFixed(2)} m apart`;
});
await step('finds and talks to Odile', async () => {
  for (let i = 0; i < 6 && (await mode()) === 'play'; i++) {
    await page.keyboard.press('t');
    await page.waitForTimeout(2500);
    const at = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'talk:odile'));
    if (at >= 0) await page.keyboard.press(String(at + 1));
    await page.waitForTimeout(250);
  }
  assert.equal(await mode(), 'talk');
  await page.waitForTimeout(400);
  await page.keyboard.press('1');
  await page.waitForTimeout(300);
  await shot('talk');
  await page.keyboard.press('Escape');
  assert.equal(await mode(), 'play');
});
await step('they answer aloud, you speak first, and mouths move', async () => {
  await get(() => {
    const v = hearsay.sound.voices;
    hearsay.heardNow = [];
    const real = v.begin.bind(v);
    v.begin = async (s, after) => {
      await real(s, after);
      hearsay.heardNow.push({ id: s.id, from: s.start, to: s.end, real: !s.mime });
    };
    hearsay.act('talk:odile');
  });
  await until(() => hearsay.heardNow.length > 0 && hearsay.sound.voices.live.length === 0, 30000);
  await page.keyboard.press('1');
  const shapes = await get(async () => {
    const seen = new Set(),
      t0 = performance.now();
    while (performance.now() - t0 < 15000 && (hearsay.heardNow.length < 3 || hearsay.sound.voices.live.length)) {
      const m = hearsay.sound.voices.mouth('odile');
      if (m) seen.add(m.shape);
      await new Promise(requestAnimationFrame);
    }
    return seen.size;
  });
  const h = await get(() => hearsay.heardNow),
    [hello, me, her] = h;
  assert.deepEqual(
    h.slice(0, 3).map((q) => q.id),
    ['odile', 'you', 'odile'],
  );
  assert.ok(
    h.every((q) => q.real),
    'a line had no recording',
  );
  assert.ok(her.from >= me.to - .05, 'they talked over you');
  assert.ok(shapes >= 5, `only ${shapes} mouth shapes`);
  const waits = await get(() => hearsay.sound.voices.stats.waits.map(Math.round));
  await page.keyboard.press('Escape');
  return `gap ${(her.from - me.to).toFixed(2)} s, ${shapes} mouth shapes, sound ready after ${waits.join(', ')} ms`;
});
await step('opens every notebook page', async () => {
  for (const p of ['wire', 'jury', 'case', 'work', 'map']) {
    if ((await mode()) !== 'book') await page.keyboard.press('Tab');
    await get((q) => {
      hearsay.book.page = q;
      hearsay.book.draw();
    }, p);
    await page.waitForTimeout(350);
    await shot(`book-${p}`);
    const over = await get(() => document.querySelector('#page').scrollWidth - document.querySelector('#page').clientWidth);
    assert.ok(over < 2, `${p} is ${over}px too wide`);
  }
  await page.keyboard.press('Escape');
  assert.equal(await mode(), 'play');
});
await step('takes a job from the notebook and finishes it', async () => {
  await page.keyboard.press('Tab');
  await get(() => {
    hearsay.book.page = 'work';
    hearsay.book.draw();
  });
  await page.locator('#page .card:not(.n)', { hasText: 'Deliver' }).first().click();
  assert.equal(await mode(), 'play');
  await page.keyboard.press('t');
  await until(() => hearsay.game.state.job?.stage === 'deliver' || !hearsay.auto, 240000);
  await page.waitForTimeout(300);
  if (await get(() => !hearsay.auto && !!hearsay.game.state.job)) await page.keyboard.press('t');
  await until(() => !hearsay.game.state.job, 240000);
  return `jobs ${await get(() => hearsay.game.state.stats.jobs)}, money ${await get(() => hearsay.game.state.money)}`;
});
await step('frame times on foot', async () => {
  await page.keyboard.down('w');
  perf.walk = await frames(8000);
  await page.keyboard.up('w');
  return JSON.stringify(perf.walk);
});
await step('drives the van', async () => {
  await get(() => {
    const s = hearsay.game.state,
      v = hearsay.game.car('van');
    Object.assign(s.player, { x: v.x, z: v.z - 2.4 });
  });
  await until(() => hearsay.hud.list.some((a) => a.id === 'car:van'), 15000);
  const i = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'car:van'));
  await page.keyboard.press(String(i + 1));
  assert.equal(await get(() => hearsay.game.state.player.car), 'van');
  await get(() => {
    window.even = [];
    const g = hearsay.game;
    let last = null;
    const loop = () => {
      const l = hearsay.view.cars.where(g, 'van'),
        c = g.car('van'),
        t = g.state.t + g.acc;
      /* the game's own clock: a laptop that has slowed itself down shows few pictures, and the game then runs slower than the wall clock */ if (
        last &&
        t > last.t + 1e-6
      )
        window.even.push({ dt: t - last.t, d: Math.hypot(l.x - last.x, l.z - last.z), v: Math.abs(c.v), dip: l.dip });
      last = { t, x: l.x, z: l.z };
      if (window.even.length < 400 && g.state.player.car === 'van') requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  await page.keyboard.down('w');
  await page.waitForTimeout(1200);
  perf.drive = await frames(6000);
  await page.keyboard.up('w');
  await shot('drive');
  // Drawn evenly: from one picture to the next the drawn car's speed changes only as the car really speeds up. Before the car was
  // drawn between the rules' steps it changed by 1.9 m/s a picture on this laptop at 6 m/s (it judders); now by about 0.15.
  const even = await get(() => window.even),
    jumps = [];
  for (let i = 1; i < even.length; i++)
    if (even[i].v > 3 && even[i - 1].v > 3) jumps.push(Math.abs(even[i].d / even[i].dt - even[i - 1].d / even[i - 1].dt));
  const jerk = jumps.reduce((a, b) => a + b, 0) / Math.max(1, jumps.length);
  assert.ok(jumps.length > 20, `only ${jumps.length} pictures at speed`);
  assert.ok(jerk < .6, `the drawn van's speed jumps ${jerk.toFixed(2)} m/s from one picture to the next`);
  return `${JSON.stringify(perf.drive)}; drawn speed changes ${jerk.toFixed(2)} m/s a picture over ${jumps.length} pictures`;
});
await step('rides a town bicycle: astride, leaning into the turn, pedalling', async () => {
  await get(() => {
    const g = hearsay.game,
      b = g.car('k0');
    Object.assign(g.state.player, {
      x: b.x + 1.2,
      z: b.z + .8,
      car: null,
      board: null,
      room: null,
      hidden: false,
      move: null,
      h: 0,
      vx: 0,
      vz: 0,
    });
    hearsay.input.yaw = b.a;
    g.act('car:k0');
  });
  await until(() => hearsay.game.state.player.car === 'k0' && !hearsay.game.state.player.board, 15000);
  await page.keyboard.down('w');
  await page.waitForTimeout(1800);
  const pedal0 = await get(() => hearsay.view.cars.where(hearsay.game, 'k0').pedal);
  await page.keyboard.down('a');
  await page.waitForTimeout(700);
  const r = await get(() => {
    const g = hearsay.game,
      c = g.car('k0'),
      l = hearsay.view.cars.where(g, 'k0');
    return { v: c.v, lean: c.lean, drawn: l.lean, pedal: l.pedal };
  });
  await shot('bicycle');
  await page.keyboard.up('a');
  await page.keyboard.up('w');
  assert.ok(r.v > 2.5, `rode at ${r.v.toFixed(1)} m/s`);
  assert.ok(r.lean > .12 && Math.abs(r.drawn - r.lean) < .05, `leans ${r.lean.toFixed(2)}, drawn ${r.drawn.toFixed(2)}`);
  assert.ok(Math.abs(r.pedal - pedal0) > .3, 'the pedals did not turn');
  await get(() => {
    hearsay.game.act('exit');
  });
  await until(() => !hearsay.game.state.player.car && !hearsay.game.state.player.board, 8000);
  return `${r.v.toFixed(1)} m/s, lean ${(r.lean * 57.3).toFixed(0)} degrees`;
});
await step('evening and night look right', async () => {
  await get(() => {
    const g = hearsay.game;
    g.state.player.car = null;
    g.state.player.x = 150;
    g.state.player.z = 171;
    g.state.t = 18.6 * 20;
    hearsay.input.yaw = 2.2;
  });
  await page.waitForTimeout(1500);
  await shot('dusk');
  await get(() => {
    hearsay.game.state.t = 22 * 20;
  });
  await page.waitForTimeout(1500);
  perf.night = await frames(5000);
  await shot('night');
  return JSON.stringify(perf.night);
});
await step('the harbour by day', async () => {
  await get(() => {
    const g = hearsay.game;
    Object.assign(g.state.player, { car: null, x: 128, z: 246 });
    g.state.t = 34 * 20;
    hearsay.input.yaw = 0.35;
    hearsay.input.pitch = 0.1;
  });
  await page.waitForTimeout(1500);
  await shot('harbour');
  await get(() => {
    hearsay.input.yaw = -0.9;
  });
  await page.waitForTimeout(700);
  await shot('harbour2');
});
await step('Lantern Night: the town gathers and hears you', async () => {
  await get(() => {
    const g = hearsay.game;
    g.state.t = (24 + 17.4) * 20;
    g.state.player.hidden = true;
    if (!g.state.clues.length) g.state.clues.push('salvage');
    while (g.hour() < 20.6) g.update(0.1, {});
    g.drain();
    Object.assign(g.state.player, { hidden: false, x: 88, z: 12 });
  });
  const at = await get(() => {
    const { x, z } = hearsay.goal();
    Object.assign(hearsay.game.state.player, { x, z: z - 0.4, a: 0 });
    hearsay.input.yaw = 0;
    hearsay.input.pitch = 0.12;
    return { x, z };
  });
  await page.waitForTimeout(1500);
  await shot('lantern');
  const i = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'speak:proof'));
  assert.ok(i >= 0, 'nothing to say');
  await page.keyboard.press(String(i + 1));
  await page.waitForTimeout(3000);
  await shot('speech');
  assert.equal(await get(() => hearsay.game.state.night.spoke), 'proof');
  for (const p of ['wire', 'jury', 'case', 'work', 'map', 'bell'])
    await get((q) => {
      hearsay.mode('book');
      hearsay.book.page = q;
      hearsay.book.draw();
      hearsay.mode('play');
    }, p); // every page has to open on this evening too return `${JSON.stringify(at)}`;
});
await step('wardens give chase to a fitting description', async () => {
  await get(() => {
    const s = hearsay.game.state,
      w = s.npcs.w3,
      p = s.player;
    Object.assign(w, { inside: false, x: p.x + 9, z: p.z, path: null });
    s.minds.w3.beliefs.fx = {
      kind: 'theft',
      sev: 3,
      good: false,
      conf: 1,
      t: s.t,
      src: 'pell',
      hops: 1,
      who: null,
      coat: p.coat,
      paint: null,
    };
  });
  await until(() => hearsay.game.exposure().chased, 5000);
  await page.waitForTimeout(350);
  await shot('chase');
});
await step('saves, reloads and continues', async () => {
  await get(() => {
    hearsay.game.state.money = 321;
    delete hearsay.game.state.minds.w3.beliefs.fx;
    for (const w of ['w1', 'w2', 'w3', 'w4']) hearsay.game.state.npcs[w].chase = 0;
    hearsay.save();
  });
  await page.reload();
  await until(() => window.hearsay?.now === 'title');
  await page.getByRole('button', { name: 'Continue' }).click();
  await until(() => hearsay.now === 'play');
  assert.equal(await get(() => hearsay.game.state.money), 321);
});
await step('continues a game saved at the wheel', async () => {
  await get(() => {
    const g = hearsay.game,
      v = g.car('van');
    Object.assign(g.state.player, { x: v.x, z: v.z - 2.4, car: null });
    g.act('car:van');
    hearsay.save();
  });
  assert.equal(await get(() => hearsay.game.state.player.car), 'van');
  await page.reload();
  await until(() => window.hearsay?.now === 'title');
  await page.getByRole('button', { name: 'Continue' }).click();
  await until(() => hearsay.now === 'play');
  const a = await get(() => [hearsay.game.state.t, hearsay.view.gl.info.render.frame]);
  await page.waitForTimeout(1500);
  const b = await get(() => [hearsay.game.state.t, hearsay.view.gl.info.render.frame]);
  assert.ok(b[1] - a[1] > 10, 'the picture froze');
  assert.equal(await get(() => hearsay.game.state.player.car), 'van');
  await until(() => !hearsay.game.state.player.board, 8000); // saved while still getting in: it carries on, door and all
  await get(() => hearsay.game.act('exit'));
  assert.equal(await get(() => hearsay.game.state.player.car), null);
  await until(() => !hearsay.game.state.player.board, 5000);
});
await step('options: new key, big text, contrast, colours and slow town', async () => {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: 'Keys' }).click();
  await page.getByRole('button', { name: /^Forward/ }).click();
  await page.keyboard.press('i');
  await shot('keys');
  await page.getByRole('button', { name: 'Back', exact: true }).last().click();
  await page.getByLabel('High contrast').check();
  await page.getByLabel('Colours for good and bad').selectOption('orange and blue');
  await page.getByLabel('Text size').fill('1.5');
  await page.getByLabel('Speed of the town').fill('0.5');
  await shot('options');
  const over = await get(() => document.querySelector('#screen').scrollWidth - innerWidth);
  assert.ok(over < 2, `options are ${over}px too wide`);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Back to town' }).click();
  await until(() => hearsay.now === 'play');
  const a = await get(() => ({
    z: hearsay.game.state.player.z,
    x: hearsay.game.state.player.x,
    t: hearsay.game.state.t,
    now: performance.now(),
  }));
  await page.keyboard.down('i');
  await page.waitForTimeout(2000);
  await page.keyboard.up('i');
  const b = await get(() => ({
      z: hearsay.game.state.player.z,
      x: hearsay.game.state.player.x,
      t: hearsay.game.state.t,
      now: performance.now(),
    })),
    pace = (b.t - a.t) / ((b.now - a.now) / 1000);
  assert.ok(
    Math.hypot(a.x - b.x, a.z - b.z) > 0.5,
    `the new key does not walk: ${JSON.stringify({ a, b, pace, now: await get(() => [hearsay.now, hearsay.options.keys, hearsay.view.report().average]) })}`,
  );
  assert.ok(pace < 0.56, `the town ran at ${pace.toFixed(2)}`);
  await shot('contrast');
  await get(() => {
    Object.assign(hearsay.options, { keys: {}, speed: 1, text: 1, contrast: false, colours: 'red and green' });
    hearsay.applyOptions();
  });
  return `town speed ${pace.toFixed(2)}`;
});
await step('a woman knocked down by a car falls limp and gets up standing on the street, not sunk into it', async () => {
  const i = await get(() => hearsay.view.people.list.findIndex((b) => b?.id === 'odile'));
  await get(() => {
    const g = hearsay.game,
      s = g.state,
      p = s.player,
      n = s.npcs.odile;
    hearsay.solids.keep2 = { p: { x: p.x, z: p.z, a: p.a }, n: { x: n.x, z: n.z, inside: n.inside, chat: n.chat }, t: s.traffic };
    s.traffic = [];
    Object.assign(n, { x: p.x + 2, z: p.z, inside: false, chat: 40, path: null, goal: null });
  });
  await page.waitForTimeout(1500);
  const stood = await stance(i);
  await get(() => {
    const g = hearsay.game,
      s = g.state,
      p = s.player,
      n = s.npcs.odile,
      v = g.car('van');
    hearsay.solids.keep2.v = { x: v.x, z: v.z, a: v.a };
    Object.assign(n, { x: 48.5, z: 44 });
    Object.assign(v, { x: 48.5, z: 32, a: 0, v: 11, u: 0 });
    Object.assign(p, { car: 'van', x: v.x, z: v.z, board: null });
  });
  await until(() => hearsay.game.state.npcs.odile.down > 0, 5000);
  await get(() => {
    const g = hearsay.game,
      v = g.car('van');
    v.v = 0;
  });
  await page.waitForTimeout(900);
  const limp = await get((i) => !!hearsay.view.people.last[i].rag, i);
  await shot('knocked');
  const watched = await fall(i, 540);
  await until(() => !(hearsay.game.state.npcs.odile.down > 0), 9000);
  await until(
    (i) => {
      const P = hearsay.view.people,
        l = P.last[i],
        b = P.list[i];
      return !l.rag && !l.getup && !(b.weights.crouchOut > .01);
    },
    15000,
    i,
  );
  await page.waitForTimeout(300);
  await shot('knocked-up');
  const up = await stance(i);
  await get(() => {
    const k = hearsay.solids.keep2,
      g = hearsay.game,
      s = g.state,
      p = s.player,
      n = s.npcs.odile,
      v = g.car('van');
    Object.assign(v, { ...k.v, v: 0, loose: false });
    Object.assign(p, { ...k.p, car: null, move: null, h: 0, vx: 0, vz: 0 });
    Object.assign(n, k.n);
    s.traffic = k.t;
  });
  assert.ok(limp, 'she did not fall limp');
  assert.ok(watched.foot > -.02, `her foot went ${(-watched.foot * 100).toFixed(0)} cm under the street`);
  assert.ok(watched.gap < .12, `she hung ${(watched.gap * 100).toFixed(0)} cm above the street`);
  assert.ok(up && !up.rag, 'still lying');
  assert.ok(up.off < .002, `her hips stayed ${(up.off * 100).toFixed(1)} cm out of place`);
  assert.ok(up.foot > -.03, `her feet are ${(-up.foot * 100).toFixed(1)} cm under the street`);
  assert.ok(up.hip > stood.hip - .06, `her hips stand ${((stood.hip - up.hip) * 100).toFixed(1)} cm lower than before`);
  return `while down, feet at least ${watched.foot.toFixed(2)} m above the street; hips ${stood.hip.toFixed(2)} m before, ${up.hip.toFixed(2)} m after; feet ${up.foot.toFixed(2)} m`;
});
await step('walks into the SHOP, tries on and buys a coat, and has a haircut in the chair', async () => {
  await get(() => {
    const g = hearsay.game,
      s = g.state,
      day = Math.floor(s.t / 480);
    s.t = day * 480 + 10.5 * 20;
    Object.assign(s.npcs.marlo, { goal: 'tailor', inside: true, came: 'tailor', moving: false, path: null, chat: 0 });
    s.money = Math.max(s.money, 80);
    Object.assign(s.player, { x: 72, z: 176.4, a: Math.PI, car: null, h: 0, vx: 0, vz: 0, hidden: false });
    hearsay.input.yaw = Math.PI;
    hearsay.view.snap = true;
  });
  await page.keyboard.down('w');
  await until(() => hearsay.game.state.player.room === 'tailor', 6000);
  await page.waitForTimeout(500);
  await page.keyboard.up('w');
  await shot('shop-in');
  await get(() => {
    const p = hearsay.game.state.player;
    Object.assign(p, { x: 63.8, z: 163.6 });
  });
  await until(() => hearsay.game.actions().some((a) => a.id === 'shop:clothes' && !a.off), 5000);
  await get(() => hearsay.act('shop:clothes'));
  await until(() => hearsay.now === 'shop', 4000);
  const before = await get(() => hearsay.game.state.money);
  await page.click('#shop button:has-text("Mustard coat")');
  await page.waitForTimeout(400);
  await page.click('#shop .go');
  await page.waitForTimeout(800);
  await shot('shop');
  const bought = await get(() => ({ coat: hearsay.game.state.player.coat, money: hearsay.game.state.money }));
  assert.equal(bought.coat, 'mustard');
  assert.equal(bought.money, before - 15);
  await page.click('#shop .tabs button:has-text("Hats")');
  await page.click('#shop button:has-text("Fedora")');
  await page.waitForTimeout(500);
  const trying = await get(() => hearsay.view.people.outfit.root.children.length);
  await page.keyboard.press('Escape');
  await until(() => hearsay.now === 'play', 3000);
  const back = await get(() => ({
    hat: hearsay.game.state.player.wear.hat,
    kids: hearsay.view.people.outfit.root.children.length,
  }));
  assert.ok(trying >= 1, 'the fedora was not shown while trying it on');
  assert.equal(back.hat, 'none', 'leaving without paying puts your own hat back');
  await get(() => {
    const p = hearsay.game.state.player;
    Object.assign(p, { x: 76.3, z: 161.9 });
  });
  await until(() => hearsay.game.actions().some((a) => a.id === 'shop:hair' && !a.off), 5000);
  await get(() => hearsay.act('shop:hair'));
  await until(() => hearsay.now === 'shop', 4000);
  await page.click('#shop button:has-text("Buzz cut")');
  await page.click('#shop button:has-text("Fair")');
  await page.click('#shop .go');
  await page.waitForTimeout(1200);
  await shot('barber');
  const cut = await get(() => ({
    hair: hearsay.game.state.player.hair,
    sat: !!hearsay.view.people.chair,
    kids: hearsay.view.people.outfit.root.children.length,
  }));
  await page.keyboard.press('Escape');
  await until(() => hearsay.now === 'play', 3000);
  assert.deepEqual(cut.hair, { cut: 'buzz', tint: 'blond' });
  assert.ok(cut.sat, 'not in the chair');
  assert.ok(cut.kids >= 1, 'no haircut on the head');
  return `coat ${bought.coat}, ${before - bought.money} crowns; hair ${cut.hair.cut}, ${cut.hair.tint}`;
});
await step('reaches the hearing', async () => {
  await get(() => {
    hearsay.game.state.t = 84 * 20 - 1;
  });
  await until(() => hearsay.now === 'end', 30000);
  await page.waitForTimeout(11000);
  await shot('hearing');
});
await step('no errors in the console', async () => assert.deepEqual(errors, []));
await browser.close();
server.close();
const out = {
  date: new Date().toISOString(),
  cpu: os.cpus()[0].model,
  memoryGB: +(os.totalmem() / 2 ** 30).toFixed(1),
  viewport: '1920x1080',
  perf,
  results,
};
await writeFile('test/browser-report.json', JSON.stringify(out, null, 1));
const bad = results.filter((r) => !r.ok).length;
console.log(`${results.length - bad} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
