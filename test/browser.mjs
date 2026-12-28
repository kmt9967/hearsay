// Plays the built game in real Chrome with real key presses, and measures frame times on this machine.
// Usage: npm run build && node test/browser.mjs [--shots]
import { kindOf } from '../src/core/fleet.js';
import { LAMPS } from '../src/render/town.js';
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
  silent = [],
  results = [];
page.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
  if (/^Not recorded/.test(m.text()))
    Promise.all(m.args().map((q) => q.jsonValue()))
      .then((q) => {
        const t = `${results.length + 1}: ${q.slice(1).flat().join(' ')}`;
        silent.push(t);
        console.log('     no recording for', t);
      })
      .catch(() => {});
}); /* lines with no recording, and during which check */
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
// Another window coming to the front takes the mouse from the game, which then pauses, as it should. The check that was running fails and says why; the next one starts in play again.
await page.addInitScript(() => {
  window.lost = 0;
  addEventListener('blur', () => {
    window.lost++;
  });
});
const step = async (name, f) => {
  await rest();
  if (results.length && (await get(() => window.hearsay?.now === 'pause').catch(() => false))) {
    console.log(
      `     the game was paused before this check (window lost the front ${await get(() => window.lost)} times): back to play`,
    );
    await get(() => hearsay.mode('play'));
  }
  const cool = !slow(),
    t = Date.now(),
    front = await get(() => window.lost).catch(() => 0);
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
    const gone = (await get(() => window.lost).catch(() => 0)) - front;
    if (gone > 0)
      results.at(-1).note +=
        ` | the window lost the front ${gone} times during this check, and the game lets go of every key when it does`;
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
/* Waits `ms` of the game's own time. A laptop that is too hot runs the town in slow motion for a while: if the time is up but the town has not had it, wait for the rest, three minutes at most. */
const clock = () => get(() => (window.hearsay?.now === 'play' ? hearsay.game.state.t : null)).catch(() => null);
const until = async (f, ms = 30000, a) => {
  for (const end = Date.now() + 180000; ;) {
    const from = await clock();
    try {
      return await page.waitForFunction(f, a, { timeout: ms, polling: 100 });
    } catch (e) {
      const now = await clock(),
        had = from === null || now === null ? NaN : (now - from) * 1000;
      if (!/Timeout/.test(e.message) || !(had >= 0 && had < ms * .6) || Date.now() > end) throw e;
      console.log(
        `     the town had only ${(had / 1000).toFixed(1)} of its ${(ms / 1000).toFixed(1)} seconds: waiting for the rest`,
      );
      ms -= had;
    }
  }
};
/** Lets the town go on for so many of its seconds. */
const pass = async (sec) => {
  const t = await clock();
  await until((t) => hearsay.game.state.t >= t, sec * 1000 + 10000, t + sec);
};
/** Waits for something the game must do within `sec` seconds of its own clock. A laptop that slows itself down draws few pictures and
 *  the town then runs slower than the wall clock, so real seconds would blame the game for it. Says which of the two ran out. */
const within = async (f, sec, a) => {
  const from = await get(() => hearsay.game.state.t),
    begun = Date.now();
  let t = from;
  while (Date.now() - begun < 240000) {
    if (await page.evaluate(f, a)) return;
    t = await get(() => hearsay.game.state.t);
    if (t - from > sec)
      throw new Error(
        `not done after ${(t - from).toFixed(1)} s of the town's time (${((Date.now() - begun) / 1000).toFixed(0)} s of real time)`,
      );
    await page.waitForTimeout(100);
  }
  throw new Error(`the town's clock moved only ${(t - from).toFixed(1)} s in four minutes`);
};

const perf = {};
await step('loads to the title', async () => {
  await page.goto(url);
  await until(() => window.hearsay?.now === 'title');
  await page.waitForTimeout(1500);
  await shot('title');
  const n = await get(() => hearsay.view.gl.info.programs.length);
  assert.ok(n <= 84, `${n} shaders before the title: the start is mostly the work of building them`);
  return `${n} shaders`;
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
  await pass(.9);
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
  try {
    for (const [kind, least] of out)
      assert.ok(least > (kind === 'lamp' ? .55 : .3), `came within ${least.toFixed(2)} m of a ${kind}`);
    await page.keyboard.press('Space');
    await until(() => hearsay.game.state.player.h > .1, 1500).catch(() => {});
    var h = await get(() => hearsay.game.state.player.h);
    assert.ok(
      h > .1,
      `jump height ${h}`,
    ); /* by the game's clock: on a slowed laptop a set 0.15 s was over before the next picture */
    await page.keyboard.press('F9');
    await page.waitForTimeout(500);
    await shot('solids');
    assert.ok(await get(() => hearsay.view.debug.group.visible));
    await page.keyboard.press('F9');
  } finally {
    await page.waitForTimeout(700);
    await get(() => {
      const w = hearsay.solids.was,
        p = hearsay.game.state.player;
      Object.assign(p, { x: w.x, z: w.z, a: w.a, vx: 0, vz: 0, h: 0, vy: 0 });
      hearsay.input.yaw = w.yaw;
    });
  } // back where the next steps expect you, whatever happened here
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
    for (const t0 = s.t, w0 = performance.now(); s.t - t0 < 1.6 && performance.now() - w0 < 60000;)
      await new Promise((r) => setTimeout(r, 30));
    /* 1.6 seconds of the town's time, however slow the laptop is */ hearsay.input.held.up = false;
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
    await pass(2.5);
    /* of the town's own time: on a laptop that has slowed itself down the walk takes longer */ const at = await get(() =>
      hearsay.hud.list.findIndex((a) => a.id === 'talk:odile'),
    );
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
  await until(
    () => hearsay.heardNow.length > 0 && hearsay.sound.voices.live.length === 0,
    30000,
  ); /* Her mouth is looked at once a picture. A laptop that has slowed itself down draws one a second, too few to see it move: then she is asked again, and as many shapes are wanted as ever. */
  let shapes = 0,
    pictures = 0;
  for (let ask = 0; ask < 4 && pictures < 40; ask++) {
    if (ask) {
      console.log(`     only ${pictures} pictures while she spoke: asked again`);
      for (const end = Date.now() + 60000; slow() && Date.now() < end;) await page.waitForTimeout(3000);
      await until(() => hearsay.sound.voices.live.length === 0, 60000);
    }
    const before = await get(() => hearsay.heardNow.length);
    await page.keyboard.press('1');
    [shapes, pictures] = await get(async (n) => {
      const seen = new Set(),
        t0 = performance.now();
      let k = 0;
      while (performance.now() - t0 < 20000 && (hearsay.heardNow.length < n || hearsay.sound.voices.live.length)) {
        const m = hearsay.sound.voices.mouth('odile');
        if (m) {
          seen.add(m.shape);
          k++;
        }
        await new Promise(requestAnimationFrame);
      }
      return [seen.size, k];
    }, before + 2);
  }
  const h = await get(() => hearsay.heardNow),
    [me, her] = h.slice(-2);
  assert.deepEqual(
    [h[0], me, her].map((q) => q.id),
    ['odile', 'you', 'odile'],
  );
  assert.ok(h.length >= 3 && h.length % 2, `${h.length} lines heard`);
  assert.ok(
    h.every((q) => q.real),
    'a line had no recording',
  );
  assert.ok(her.from >= me.to - .05, 'they talked over you');
  assert.ok(shapes >= 5, `only ${shapes} mouth shapes in ${pictures} pictures`);
  const waits = await get(() => hearsay.sound.voices.stats.waits.map(Math.round));
  await page.keyboard.press('Escape');
  return `gap ${(her.from - me.to).toFixed(2)} s, ${shapes} mouth shapes in ${pictures} pictures, sound ready after ${waits.join(', ')} ms`;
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
  /* From where it is parked when the game begins, with nobody in front: the job before ends anywhere, once wedged between a car at a red light and a lamp post. */
  await get(() => {
    const s = hearsay.game.state,
      v = hearsay.game.car('van');
    Object.assign(v, { x: 109, z: 134.5, a: -Math.PI / 2, v: 0, u: 0, w: 0 });
    s.traffic = s.traffic.filter((q) => q.bus || Math.abs(q.z - 134.5) > 9 || q.x > 135);
    Object.assign(s.player, { x: v.x, z: v.z - 2.4, car: null, board: null, room: null, move: null, vx: 0, vz: 0 });
  });
  await until(
    () => hearsay.hud.list.some((a) => a.id === 'car:van'),
    15000,
  ); /* on foot: the job before may have ended on a bicycle */
  const i = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'car:van'));
  await page.keyboard.press(String(i + 1));
  await until(
    () => hearsay.game.state.player.car === 'van' && !hearsay.game.state.player.board,
    15000,
  ); /* walks round to the door, opens it and sits down first */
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
  await pass(1.2);
  perf.drive = await frames(6000);
  await within(() => window.even.filter((e) => e.v > 3).length > 40, 8).catch(() => {});
  await page.keyboard.up('w');
  await shot('drive'); /* a laptop that has slowed itself down gets to speed later by the wall clock */
  // Drawn evenly: from one picture to the next the drawn car's speed changes only as the car really speeds up. Before the car was
  // drawn between the rules' steps it changed by 1.9 m/s a picture on this laptop at 6 m/s (it judders); now by about 0.15.
  const even = await get(() => window.even),
    jumps = [];
  for (let i = 1; i < even.length; i++)
    if (even[i].v > 3 && even[i - 1].v > 3) jumps.push(Math.abs(even[i].d / even[i].dt - even[i - 1].d / even[i - 1].dt));
  const jerk = jumps.reduce((a, b) => a + b, 0) / Math.max(1, jumps.length);
  assert.ok(
    jumps.length > 20,
    `only ${jumps.length} pictures at speed of ${even.length}, in ${even.reduce((q, e) => q + e.dt, 0).toFixed(1)} s of the town's time; the van at ${await get(
      () => {
        const v = hearsay.game.car('van');
        return [v.x, v.z, v.a].map((q) => q.toFixed(1)).join(' ');
      },
    )}`,
  );
  assert.ok(jerk < .6, `the drawn van's speed jumps ${jerk.toFixed(2)} m/s from one picture to the next`);
  return `${JSON.stringify(perf.drive)}; drawn speed changes ${jerk.toFixed(2)} m/s a picture over ${jumps.length} pictures`;
});
await step(
  'the van shows its gear and revs, flashes its indicators, and the indicator cancels as the wheel comes back',
  async () => {
    const dial = () =>
      get(() => ({
        gear: document.querySelector('#gear').textContent,
        rev: +/scaleX\(([\d.]+)/.exec(document.querySelector('#revs s').style.transform)?.[1],
        side: hearsay.signal.side,
        armed: hearsay.signal.armed,
        hazard: hearsay.signal.hazard,
        lit: document.querySelectorAll('#speed .sig.on').length,
        steer: hearsay.game.car('van').steer ?? 0,
      }));
    await page.keyboard.down('w');
    await pass(1.5);
    const go = await dial();
    await page.keyboard.up('w');
    assert.match(go.gear, /^[1-5]$/, `gear ${go.gear} while pulling away`);
    assert.ok(go.rev > .1, `rev counter at ${go.rev}`);
    await page.keyboard.press('z');
    let seen = 0;
    for (let k = 0; k < 12; k++) {
      await page.waitForTimeout(100);
      seen = Math.max(seen, (await dial()).lit);
    }
    const on = await dial();
    assert.equal(on.side, 1, 'Z puts the left indicator on');
    assert.equal(seen, 1, 'one arrow flashes');
    await page.keyboard.down('a');
    await pass(.7);
    const turned = await dial();
    await page.keyboard.up('a');
    await page.waitForTimeout(500);
    const back = await dial();
    assert.ok(turned.armed, `turning left arms the cancel (wheel at ${turned.steer.toFixed(2)})`);
    assert.equal(back.side, 0, 'it cancels as the wheel comes back');
    await page.keyboard.press('x');
    seen = 0;
    for (let k = 0; k < 12; k++) {
      await page.waitForTimeout(100);
      seen = Math.max(seen, (await dial()).lit);
    }
    assert.equal(seen, 2, 'hazards flash both arrows');
    await page.keyboard.press('x');
    assert.equal((await dial()).hazard, false);
    return `gear ${go.gear} at ${Math.round(go.rev * 100)}% revs; left indicator on, armed at wheel ${turned.steer.toFixed(2)}, cancelled; hazards on and off`;
  },
);
await step("a handbrake turn leaves black tyre marks on the road, and the van's wing mirrors are drawn", async () => {
  const van = () =>
    [...hearsay.view.cars.marks.by]
      .filter(([k]) => k.startsWith('van'))
      .reduce((n, [, m]) => n + m, 0); /* pieces laid by the van's own four wheels */
  await get((van) => {
    const g = hearsay.game,
      s = g.state,
      v = g.car('van');
    window.back = { x: v.x, z: v.z, a: v.a };
    s.traffic.forEach((t) => {
      if (Math.abs(t.z - 4.5) < 9 && t.x > 60 && t.x < 160) Object.assign(t, { x: t.x + 400 });
    });
    Object.assign(v, { x: 90, z: 4.5, a: Math.PI / 2, v: 0, u: 0, w: 0 });
    Object.assign(s.player, { x: v.x, z: v.z, a: v.a, car: 'van', board: null, room: null, move: null });
    hearsay.input.yaw = v.a;
    window.van0 = eval(van)();
  }, `(${van})`);
  /* by the game's clock: a slowed laptop gives the van no run-up in 1.8 s of real time */ await page.keyboard.down('w');
  await pass(1.8);
  await page.keyboard.down('Space');
  await page.keyboard.down('a');
  await pass(.9);
  await page.keyboard.up('w');
  await pass(.5);
  await page.keyboard.up('Space');
  await page.keyboard.up('a');
  const r = await get(
    (van) => ({ laid: eval(van)() - window.van0, mirrors: hearsay.view.cars.mirrors.kinds.van?.count ?? 0 }),
    `(${van})`,
  );
  await shot('tyre-marks');
  await page.keyboard.down('s');
  await page.waitForTimeout(1200);
  await page.keyboard.up('s');
  await get(() => {
    const v = hearsay.game.car('van');
    Object.assign(v, window.back, { v: 0, u: 0, w: 0, rv: 0, vy: 0, h: 0, roll: 0 });
    delete v.over;
    delete v.up;
    delete v.slid;
    Object.assign(hearsay.game.state.player, { x: v.x, z: v.z, a: v.a });
  }); /* the van back where it was parked, for the steps after */
  assert.ok(r.laid > 5, `the van laid only ${r.laid} pieces of tyre mark`);
  assert.ok(r.mirrors >= 1, 'no mirror glass drawn on the van');
  return `the van laid ${r.laid} pieces of tyre mark`;
});
await step('fills the van at a pump with the keys: the gauge rises, the nozzle is in hand, and the money goes', async () => {
  await get(() => {
    const g = hearsay.game,
      s = g.state,
      v = g.car('van');
    window.back = { x: v.x, z: v.z, a: v.a, money: s.money };
    s.traffic = s.traffic.filter((t) => Math.hypot(t.x - 506, t.z - 166) > 25);
    Object.assign(v, { x: 508.6, z: 166, a: -Math.PI / 2, v: 0, u: 0, w: 0, fuel: 40 });
    Object.assign(s.player, { x: 507.2, z: 167.5, a: 0, car: null, board: null, room: null, move: null, sitting: null });
    s.money = 60;
  });
  await until(() => hearsay.hud.list?.some((a) => a.id === 'fuel:van'), 15000);
  const n = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'fuel:van'));
  await page.keyboard.press(String(n + 1));
  await until(() => hearsay.game.state.player.fuel?.litres > 4, 40000);
  const held = await get(() => ({ n: hearsay.view.people.held.length, hose: hearsay.view.hoses.hose.count }));
  await shot('petrol');
  await until(() => !hearsay.game.state.player.fuel, 60000);
  const r = await get(() => ({ fuel: hearsay.game.car('van').fuel, money: hearsay.game.state.money }));
  await get(() => {
    const v = hearsay.game.car('van'),
      p = hearsay.game.state.player,
      { money, ...at } = window.back;
    Object.assign(v, at, { v: 0, u: 0, w: 0 });
    hearsay.game.state.money = money;
    Object.assign(p, { x: at.x, z: at.z, a: at.a, car: 'van', board: null });
  }); /* as it was for the steps after */
  assert.ok(held.n >= 1 && held.hose > 10, 'no nozzle and hose drawn in the hand');
  assert.ok(r.fuel > 54.8, `only ${r.fuel} litres`);
  assert.equal(r.money, 57);
  return `${(r.fuel - 40).toFixed(1)} litres for 3 crowns`;
});
await step(
  'drives into the car park: the barrier lifts, a ticket, up the ramp; and sends for a car from home with the keys',
  async () => {
    await get(() => {
      const g = hearsay.game,
        s = g.state,
        v = g.car('van');
      window.back = { x: v.x, z: v.z, a: v.a, money: s.money, d1: { ...g.car('d1') } };
      s.traffic = s.traffic.filter((t) => Math.hypot(t.x - 415, t.z - 170) > 40);
      /* off the road: one only moved aside is back in its lane a step later, and the van was set down on it */ Object.assign(v, {
        x: 401,
        z: 173.7,
        a: Math.PI / 2,
        v: 0,
        u: 0,
        w: 0,
      });
      Object.assign(s.player, { x: 401, z: 173.7, a: v.a, car: 'van', board: null, room: null, move: null, sitting: null });
      hearsay.input.yaw = v.a;
    });
    /* by the game's clock: with less gas than half a second the van stops where the barrier does not see it, and a slow laptop can lose that much of a press; then a nudge more, as you would */ for (
      let k = 0;
      k < 6;
      k++
    ) {
      await page.keyboard.down('w');
      await pass(k ? .3 : .6);
      await page.keyboard.up('w');
      await until(() => hearsay.game.state.park.in.up || Math.abs(hearsay.game.car('van').v) < .05, 15000);
      await pass(.8);
      if (await get(() => hearsay.game.state.park.in.up)) break;
    }
    assert.ok(await get(() => hearsay.game.state.park.in.up), 'the barrier did not lift');
    await page.keyboard.down('w');
    await until(() => (hearsay.game.car('van').lv ?? 0) > 1.2, 20000);
    await page.keyboard.up('w');
    const r = await get(() => {
      const s = hearsay.game.state,
        v = hearsay.game.car('van'),
        l = hearsay.view.cars.where(hearsay.game, 'van');
      return { ticket: s.park.tickets.van !== undefined, lv: v.lv, damage: v.damage, eye: hearsay.view.camera.position.y };
    });
    await shot('car-park');
    await get(() => {
      const g = hearsay.game,
        s = g.state,
        v = g.car('van'),
        { d1, money, ...at } = window.back;
      delete s.park.tickets.van;
      Object.assign(v, at, { v: 0, u: 0, w: 0, lv: 0 });
      Object.assign(g.car('d1'), { owner: null, price: 0, bought: 1, x: 433, z: 160, lv: 8.84 });
      Object.assign(s.player, { x: 116, z: 133.4, a: 0, lv: 0, car: null, board: null, room: null });
      s.money = 60;
    });
    await until(() => hearsay.hud.list?.some((a) => a.id === 'bring:d1'), 15000);
    const sent = () => get(() => !!hearsay.game.state.fetch || hearsay.game.state.traffic.some((t) => t.bring));
    for (let k = 0; k < 6 && !(await sent()); k++) {
      const n = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'bring:d1'));
      if (n >= 0) await page.keyboard.press(String(n + 1));
      await page.waitForTimeout(500);
    } /* somebody walking by adds or takes away a line, and the numbers move between reading and pressing */
    assert.ok(await sent(), 'the key did not send for it');
    await within(() => hearsay.game.state.traffic.some((t) => t.bring), 60);
    const m = await get(() => {
      const g = hearsay.game,
        s = g.state,
        { d1, money, ...at } = window.back,
        m = s.money;
      s.traffic = s.traffic.filter((t) => !t.bring);
      s.cars.push(d1);
      s.money = money;
      Object.assign(s.player, { x: at.x, z: at.z, a: at.a, car: 'van', board: null });
      return m;
    }); /* as it was for the steps after */
    assert.ok(r.ticket, 'no ticket');
    assert.ok(r.lv > 1.2 && r.eye > 1.2, `the picture is at ${r.eye}`);
    assert.equal(m, 54);
    return `up the ramp to ${r.lv.toFixed(1)} m, and the roadster set off for the door`;
  },
);
await step(
  'looks round a house to let: up the porch, in at the door, rents it with the key, up the stairs, and out again',
  async () => {
    await get(() => {
      const g = hearsay.game,
        s = g.state,
        p = s.player;
      window.back = { x: p.x, z: p.z, a: p.a, car: p.car, money: s.money, t: s.t };
      s.t = Math.floor(s.t / 480) * 480 + 11 * 20;
      s.money = 60;
      Object.assign(p, {
        x: 36.7,
        z: 44,
        a: Math.PI,
        lv: 0,
        h: 0,
        vx: 0,
        vz: 0,
        car: null,
        board: null,
        room: null,
        sitting: null,
        move: null,
      });
      hearsay.input.yaw = Math.PI;
      hearsay.view.snap = true;
    });
    /* allowed 15 seconds of the game's own time: on a laptop that has slowed itself down, those can take a minute */
    const go = async (x, z) => {
      const from = await get(
        ([x, z]) => {
          const p = hearsay.game.state.player;
          clearInterval(window.steer);
          window.steer = setInterval(() => {
            if (Math.hypot(x - p.x, z - p.z) > .1) hearsay.input.yaw = Math.atan2(x - p.x, z - p.z);
          }, 16);
          return hearsay.game.state.t;
        },
        [x, z],
      );
      await page.keyboard.down('w');
      try {
        const end = await (
          await until(
            ([x, z, from]) => {
              const s = hearsay.game.state,
                p = s.player;
              return Math.hypot(p.x - x, p.z - z) < .45
                ? 'there'
                : s.t - from > 15
                  ? `stuck on the way to ${x}, ${z}: at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}, ${hearsay.now}, ${s.stats.arrests} arrests`
                  : null;
            },
            120000,
            [x, z, from],
          )
        ).jsonValue();
        assert.equal(end, 'there');
      } finally {
        await page.keyboard.up('w');
        await get(() => clearInterval(window.steer));
      }
      await page.waitForTimeout(350);
    }; /* on the keys, steering as you go */
    const back = () =>
      get(() => {
        const s = hearsay.game.state,
          p = s.player,
          r = { home: p.home, lv: p.lv, h: p.h, money: s.money, hp: p.hp ?? 100 };
        const { money, t, ...at } = window.back;
        delete s.homes.own[104];
        s.money = money;
        s.t = t;
        Object.assign(p, at, { lv: 0, h: 0, home: null, vx: 0, vz: 0 });
        return r;
      });
    let inn, up, out;
    try {
      await go(36.7, 38.1);
      await go(36.7, 35.6);
      inn = await get(() => ({
        home: hearsay.game.state.player.home,
        lv: hearsay.game.state.player.lv,
        built: [...hearsay.view.homes.built.keys()],
      }));
      await shot('home-in');
      await until(() => hearsay.hud.list?.some((a) => a.id === 'home:rent:104'));
      const n = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'home:rent:104'));
      await page.keyboard.press(String(n + 1));
      await until(() => hearsay.game.state.homes.own[104] === 'rent');
      await go(33, 35.4);
      await go(33, 30.3);
      up = await get(() => ({
        lv: hearsay.game.state.player.lv,
        h: hearsay.game.state.player.h,
        eye: hearsay.view.camera.position.y,
      }));
      await shot('home-up');
      await go(33, 35.3);
      await go(36.7, 35.5);
      await go(36.7, 38.1);
      await go(36.7, 42);
    } finally {
      out = await back();
    }
    assert.equal(inn.home, 104);
    assert.equal(inn.lv, .69);
    assert.ok(inn.built.includes(104), 'the rooms were not drawn');
    assert.ok(up.lv > 3.5 && up.eye > 4, `upstairs, the picture is at ${up.eye}`);
    assert.equal(out.home, null);
    assert.equal(out.lv, 0);
    assert.ok(out.h < .02);
    assert.equal(out.money, 36);
    assert.equal(out.hp, 100);
    return `two floors of number 104, the eye at ${up.eye.toFixed(1)} m upstairs`;
  },
);
await step('walks through the flat to the bedroom, sleeps, and walks away again', async () => {
  const { ROOMS } = await import('../src/core/rooms.js'),
    F = ROOMS.flat,
    D = F.door;
  await get(
    ([x, z]) => {
      const g = hearsay.game,
        s = g.state,
        p = s.player;
      window.back = { x: p.x, z: p.z, a: p.a, car: p.car, money: s.money, t: s.t, hp: p.hp ?? 100 };
      window.lease = s.flat;
      s.flat = true;
      Object.assign(p, {
        x,
        z,
        a: Math.PI,
        lv: 0,
        h: 0,
        vx: 0,
        vz: 0,
        car: null,
        board: null,
        room: null,
        sitting: null,
        move: null,
      });
      hearsay.input.yaw = Math.PI;
      hearsay.view.snap = true;
    },
    [D.x, D.z + D.out * 2.5],
  );
  const go = async (x, z) => {
    const from = await get(
      ([x, z]) => {
        const p = hearsay.game.state.player;
        clearInterval(window.steer);
        window.steer = setInterval(() => {
          if (Math.hypot(x - p.x, z - p.z) > .1) hearsay.input.yaw = Math.atan2(x - p.x, z - p.z);
        }, 16);
        return hearsay.game.state.t;
      },
      [x, z],
    );
    await page.keyboard.down('w');
    try {
      const end = await (
        await until(
          ([x, z, from]) => {
            const s = hearsay.game.state,
              p = s.player;
            return Math.hypot(p.x - x, p.z - z) < .45
              ? 'there'
              : s.t - from > 15
                ? `stuck on the way to ${x}, ${z}: at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}, ${hearsay.now}, ${s.stats.arrests} arrests`
                : null;
          },
          120000,
          [x, z, from],
        )
      ).jsonValue();
      assert.equal(end, 'there');
    } finally {
      await page.keyboard.up('w');
      await get(() => clearInterval(window.steer));
    }
    await page.waitForTimeout(350);
  }; /* on the keys, steering as you go */
  let seen, slept, after;
  try {
    for (const [u, v] of [
      [13.7, 1.2],
      [13.7, 2.7],
      [18, 2.7],
      [23.6, 2.8],
    ]) {
      const q = F.at(u, v);
      await go(q.x, q.z);
    }
    seen = await get(() => ({
      room: hearsay.game.state.player.room,
      drawn: !!hearsay.view.flat.mesh?.parent,
      eye: hearsay.view.camera.position.distanceTo({ x: hearsay.game.state.player.x, y: 1.6, z: hearsay.game.state.player.z }),
    }));
    await shot('flat-bedroom');
    await until(() => hearsay.hud.list?.some((a) => a.id === 'sleep:8'), 15000);
    const t = await get(() => hearsay.game.state.t);
    for (let k = 0; k < 6 && (await get(() => hearsay.game.state.t)) - t < 160; k++) {
      const n = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'sleep:8'));
      if (n >= 0) await page.keyboard.press(String(n + 1));
      await page.waitForTimeout(700);
    }
    slept = (await get(() => hearsay.game.state.t)) - t;
    const q = F.at(18, 2.7);
    await go(q.x, q.z);
    after = await get(() => hearsay.game.state.player.room);
  } finally {
    await get(() => {
      const s = hearsay.game.state,
        { money, t, hp, ...at } = window.back;
      s.flat = window.lease;
      s.money = money;
      s.t = t;
      Object.assign(s.player, at, { hp, room: null, vx: 0, vz: 0 });
    });
  }
  assert.equal(seen.room, 'flat');
  assert.ok(seen.drawn, 'the rooms were not drawn');
  assert.ok(seen.eye > 1, `the camera is ${seen.eye.toFixed(2)} m from you`);
  assert.ok(slept >= 160, `slept ${slept.toFixed(0)}`);
  assert.equal(after, 'flat');
  return 'through three rooms, eight hours of sleep, and up again';
});
await step('crosses the lobby of the Grand Hotel to a sofa, sits down and gets up', async () => {
  const { ROOMS } = await import('../src/core/rooms.js'),
    { wayAbout } = await import('../src/core/shops.js'),
    R = ROOMS.grand,
    D = R.door;
  await get(
    ([x, z]) => {
      const g = hearsay.game,
        s = g.state,
        p = s.player;
      window.back = { x: p.x, z: p.z, a: p.a, t: s.t, hp: p.hp ?? 100 };
      s.t = Math.floor(s.t / 480) * 480 + 11 * 20;
      window.calm = setInterval(() => {
        for (const w of ['w1', 'w2', 'w3', 'w4']) s.npcs[w].chase = 0;
      }, 60);
      Object.assign(p, {
        x,
        z,
        lv: 0,
        h: 0,
        vx: 0,
        vz: 0,
        car: null,
        board: null,
        room: null,
        sitting: null,
        move: null,
        hidden: false,
      });
      hearsay.view.snap = true;
    },
    [D.x, D.z + D.out * 2.5],
  );
  const go = async (x, z, near = .4) => {
    await get(
      ([x, z]) => {
        const p = hearsay.game.state.player;
        clearInterval(window.steer);
        window.steer = setInterval(() => {
          if (Math.hypot(x - p.x, z - p.z) > .1) hearsay.input.yaw = Math.atan2(x - p.x, z - p.z);
        }, 16);
      },
      [x, z],
    );
    await page.keyboard.down('w');
    try {
      await until(([x, z, n]) => Math.hypot(hearsay.game.state.player.x - x, hearsay.game.state.player.z - z) < n, 90000, [
        x,
        z,
        near,
      ]);
    } finally {
      await page.keyboard.up('w');
      await get(() => clearInterval(window.steer));
    }
  };
  let sat, up;
  try {
    await go(D.x, D.z - D.out * .9);
    const k = R.easy.findIndex((q) => wayAbout(R, { x: D.x, z: D.z - D.out }, q.out)),
      seat = R.easy[k];
    for (const q of wayAbout(R, { x: D.x, z: D.z - D.out * .9 }, seat.out)) await go(q.x, q.z);
    await until(() => hearsay.hud.list?.some((a) => a.id.startsWith('lounge:')), 8000);
    await page.keyboard.press(String(1 + (await get(() => hearsay.hud.list.findIndex((a) => a.id.startsWith('lounge:'))))));
    await until(() => !!hearsay.game.state.player.sitting, 6000);
    const t = await get(() => hearsay.game.state.t);
    await until((t) => hearsay.game.state.t > t + 3, 60000, t);
    sat = await get(() => {
      const V = hearsay.view,
        P = V.people,
        me = P.list[P.list.length - 1],
        b = hearsay.game.state.player.sitting.bench,
        h = me.hips.getWorldPosition(V.camera.position.clone());
      return {
        room: hearsay.game.state.player.room,
        built: V.fittings.built.has('grand'),
        off: Math.hypot(h.x - b.x, h.z - b.z),
        high: h.y,
      };
    });
    await shot('lobby-sofa');
    await page.keyboard.press('e');
    await until(() => !hearsay.game.state.player.sitting, 6000);
    const from = await get(() => ({ x: hearsay.game.state.player.x, z: hearsay.game.state.player.z }));
    await go(D.x, D.z - D.out * 2, 1.2);
    up = await get((f) => Math.hypot(hearsay.game.state.player.x - f.x, hearsay.game.state.player.z - f.z), from);
  } finally {
    await get(() => {
      const s = hearsay.game.state,
        { t, ...at } = window.back;
      clearInterval(window.steer);
      clearInterval(window.calm);
      s.t = t;
      Object.assign(s.player, at, { lv: 0, h: 0, room: null, sitting: null, vx: 0, vz: 0 });
      hearsay.view.snap = true;
    });
  }
  assert.equal(sat.room, 'grand');
  assert.ok(sat.built, 'the furniture was not drawn');
  assert.ok(sat.off < .35, `sat ${sat.off.toFixed(2)} m off the cushion`);
  assert.ok(sat.high > .5 && sat.high < .85, `the hips are at ${sat.high.toFixed(2)} m`);
  assert.ok(up > 1.5);
  return `hips ${sat.high.toFixed(2)} m up, ${sat.off.toFixed(2)} m from the middle of the cushion; walked ${up.toFixed(1)} m away again`;
});
await step('eats a meal at a table in the diner, then buys something at the chemist and uses it from the pocket', async () => {
  const { ROOMS } = await import('../src/core/rooms.js'),
    { wayAbout } = await import('../src/core/shops.js'),
    D = ROOMS.diner,
    C = ROOMS.chemist;
  await get(() => {
    const g = hearsay.game,
      s = g.state,
      p = s.player;
    window.back = { x: p.x, z: p.z, a: p.a, money: s.money, t: s.t, hp: p.hp ?? 100 };
    s.t = Math.floor(s.t / 480) * 480 + 13 * 20;
    s.money = 60;
    window.calm = setInterval(() => {
      for (const w of ['w1', 'w2', 'w3', 'w4']) s.npcs[w].chase = 0;
    }, 60);
  }); /* the driving before may have the wardens after you, and then nobody serves you, as it should be */
  const enter = async (r) => {
    await get(
      ([x, z]) => {
        const p = hearsay.game.state.player;
        Object.assign(p, {
          x,
          z,
          lv: 0,
          h: 0,
          vx: 0,
          vz: 0,
          car: null,
          board: null,
          room: null,
          sitting: null,
          move: null,
          hidden: false,
        });
        hearsay.view.snap = true;
      },
      [r.door.x, r.door.z + r.door.out * 2.5],
    );
    await go(r.door.x, r.door.z - r.door.out * .9);
    await until((id) => hearsay.game.state.player.room === id, 6000, r.id);
  };
  const go = async (x, z, near = .4) => {
    await get(
      ([x, z]) => {
        const p = hearsay.game.state.player;
        clearInterval(window.steer);
        window.steer = setInterval(() => {
          if (Math.hypot(x - p.x, z - p.z) > .1) hearsay.input.yaw = Math.atan2(x - p.x, z - p.z);
        }, 16);
      },
      [x, z],
    );
    await page.keyboard.down('w');
    try {
      await until(([x, z, n]) => Math.hypot(hearsay.game.state.player.x - x, hearsay.game.state.player.z - z) < n, 90000, [
        x,
        z,
        near,
      ]);
    } catch {
      throw new Error(
        'stuck on the way: ' +
          (await get(
            ([x, z]) => {
              const s = hearsay.game.state,
                p = s.player,
                d = (o) => Math.hypot(o.x - p.x, o.z - p.z);
              return JSON.stringify({
                to: [x, z],
                at: [p.x, p.z],
                mode: hearsay.now,
                down: p.down,
                chat: s.talking ?? null,
                near: [...s.walkers.filter((w) => w.shop && !w.shop.hid), ...Object.values(s.npcs)]
                  .filter((o) => d(o) < 1.5)
                  .map((o) => [o.id, +d(o).toFixed(2), o.shop?.phase]),
              });
            },
            [x, z],
          )),
      );
    } finally {
      await page.keyboard.up('w');
      await get(() => clearInterval(window.steer));
    }
  };
  const walk = async (r, to, near) => {
      const you = await get(() => ({ x: hearsay.game.state.player.x, z: hearsay.game.state.player.z })),
        way = wayAbout(r, you, to);
      assert.ok(way, 'no way there');
      for (const q of way.slice(0, -1)) await go(q.x, q.z);
      await go(to.x, to.z, near);
    },
    press = async (id) => {
      await until((id) => hearsay.hud.list?.some((a) => a.id.startsWith(id) && !a.off), 6000, id);
      const n = await get((id) => hearsay.hud.list.findIndex((a) => a.id.startsWith(id)), id);
      await page.keyboard.press(String(n + 1));
    }; /* on the keys, round the furniture */
  const town = async (sec) => {
    const t = await get(() => hearsay.game.state.t);
    await until((t) => hearsay.game.state.t > t, 120000, t + sec);
  }; /* by the game's clock: a slowed laptop shows few pictures, and each moves the game on a tenth of a second at most */
  let plate, ate, bill, hurt, used, heard;
  try {
    await enter(D);
    await get(() => {
      hearsay.game.state.player.hp = 40;
    });
    await walk(D, D.serve, 1.2);
    await press('eat:burger');
    await until(() => !!hearsay.game.state.player.tray, 4000);
    await page.waitForTimeout(500);
    await shot('meal-carried');
    const seat = await get((places) => {
      const s = hearsay.game.state,
        busy = [...s.walkers.filter((w) => w.shop?.to).map((w) => w.shop.to), ...Object.values(s.npcs)];
      return places.findIndex((q) => !busy.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < .8));
    }, D.places);
    assert.ok(seat >= 0, 'nowhere to sit');
    await walk(D, D.places[seat].out, .7);
    await press('dine:');
    await until(() => (hearsay.game.state.player.tray?.t ?? 0) > 2, 15000);
    plate = await get(() => ({ plates: hearsay.view.shops.plate.count, at: hearsay.game.state.player.tray?.at }));
    await shot('meal-eating');
    await town(9);
    assert.ok(await get(() => !hearsay.game.state.player.tray), 'still eating after nine seconds of the game');
    ate = await get(() => hearsay.game.state.player.hp);
    await page.keyboard.press('e');
    await until(() => !hearsay.game.state.player.sitting, 6000);
    await enter(C);
    const q = C.picks.find((o) => o.goods.includes('bandage'));
    await walk(C, q, .7);
    await press('pick:bandage');
    await until(() => hearsay.game.state.player.basket?.goods.bandage === 1, 4000);
    await shot('shelf');
    await walk(C, C.serve, 1.2);
    await press('till:pay');
    await until(() => hearsay.game.state.player.bag?.bandage === 1, 4000);
    bill = await get(() => hearsay.game.state.money);
    hurt = await get(() => (hearsay.game.state.player.hp = 45));
    await page.keyboard.press('f');
    await town(4);
    if (await get(() => !!hearsay.game.state.player.bag?.bandage || !!hearsay.game.state.player.snack))
      throw new Error(
        'the bandage was not used: ' +
          (await get(() => {
            const { hp, bag, snack, car, sitting, tray, fuel, move, hidden, room, down, basket } = hearsay.game.state.player;
            return JSON.stringify({
              now: hearsay.now,
              focus: document.hasFocus(),
              lost: window.lost,
              key: hearsay.options.keys,
              hp,
              bag,
              snack,
              car,
              sitting,
              tray,
              fuel,
              move,
              hidden,
              room,
              down,
              basket,
            });
          })),
      );
    used = await get(() => hearsay.game.state.player.hp);
    heard = await get(async () => {
      const s = hearsay.game.state,
        p = s.player,
        id = Object.keys(s.npcs).find((k) => /^w\d$/.test(k)),
        n = s.npcs[id],
        was = { inside: n.inside, x: n.x, z: n.z },
        keeps = p.keeps,
        blue = () => {
          const m = document.querySelector('#mini'),
            d = m.getContext('2d').getImageData(0, 0, m.width, m.height).data;
          let k = 0;
          for (let i = 0; i < d.length; i += 4)
            if (Math.abs(d[i] - 125) < 14 && Math.abs(d[i + 1] - 180) < 14 && d[i + 2] > 240) k++;
          return k;
        },
        look = async (on) => {
          p.keeps = on ? { scanner: true } : {};
          for (let k = 0; k < 8; k++) {
            Object.assign(n, { inside: false, x: p.x - 70, z: p.z });
            await new Promise((r) => setTimeout(r, 60));
          }
          return blue();
        };
      const off = await look(false),
        on = await look(true);
      Object.assign(n, was);
      p.keeps = keeps;
      return { off, on };
    }); /* the radio: a warden 70 m off, out of sight, shows on the small map only with it */
  } finally {
    await get(() => {
      const s = hearsay.game.state,
        p = s.player,
        { money, t, hp, ...at } = window.back;
      clearInterval(window.steer);
      clearInterval(window.calm);
      s.money = money;
      s.t = t;
      Object.assign(p, at, {
        hp,
        lv: 0,
        h: 0,
        room: null,
        sitting: null,
        tray: null,
        empty: null,
        basket: null,
        snack: null,
        vx: 0,
        vz: 0,
      });
      hearsay.view.snap = true;
    });
  }
  assert.ok(heard.on > heard.off + 3, `the radio shows no warden: ${JSON.stringify(heard)}`);
  assert.ok(plate.at && plate.plates >= 1, 'no plate on the table');
  assert.ok(ate > 58, `the meal did ${ate - 40}`);
  assert.equal(bill, 60 - 5 - 6);
  assert.ok(used > hurt + 30, `the bandage did ${used - hurt}`);
  return `health 40 to ${ate.toFixed(0)} at the table, ${hurt} to ${used.toFixed(0)} with a bandage`;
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
  await pass(1.8);
  const pedal0 = await get(() => hearsay.view.cars.where(hearsay.game, 'k0').pedal);
  await page.keyboard.down('a');
  await pass(.7);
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
  });
  await until(() => hearsay.game.actions().some((a) => a.id === 'car:van'), 10000);
  await get(() => hearsay.game.act('car:van'));
  /* once it is offered: put down in a wall or a car, you are moved clear first */ await within(
    () => hearsay.game.state.player.car === 'van',
    15,
  ).catch(async (e) => {
    await shot('no-van');
    throw new Error(
      `${e.message}: ${await get(() => {
        const g = hearsay.game,
          s = g.state,
          p = s.player,
          v = g.car('van');
        return JSON.stringify({
          now: hearsay.now,
          x: p.x,
          z: p.z,
          van: [v.x, v.z, v.a, v.lv],
          room: p.room,
          home: p.home,
          sitting: p.sitting,
          down: p.down,
          move: p.move,
          approach: p.approach,
          board: p.board,
          held: s.held,
          near: [...s.cars, ...s.traffic]
            .filter((c) => c !== v && Math.hypot(c.x - v.x, c.z - v.z) < 6)
            .map((c) => [c.id, c.x, c.z]),
          chase: ['w1', 'w2', 'w3', 'w4'].map((w) => s.npcs[w].chase),
        });
      })}`,
    );
  });
  await get(() => hearsay.save());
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
  await get(() => {
    Object.assign(hearsay.game.state.player, { x: 366, z: 146, car: null, room: null, vx: 0, vz: 0 });
    hearsay.input.yaw = 0;
    hearsay.view.snap = true;
  }); /* open ground: where the steps before leave you may be between the van and a wall */
  const a = await get(() => ({
    z: hearsay.game.state.player.z,
    x: hearsay.game.state.player.x,
    t: hearsay.game.state.t,
    now: performance.now(),
  }));
  await page.keyboard.down('i');
  await page.waitForTimeout(2000);
  await within((a) => Math.hypot(hearsay.game.state.player.x - a.x, hearsay.game.state.player.z - a.z) > .5, 1.5, a).catch(
    () => {},
  );
  /* the town's seconds, not the laptop's: once it drew a single picture in those two */ await page.keyboard.up('i');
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
await step('on a wet road the tyres throw up spray', async () => {
  const r = await get(
    () =>
      new Promise((done) => {
        const h = hearsay,
          g = h.game,
          s = g.state,
          v = g.car('van'),
          p = s.player,
          real = g.weather,
          keep = { v: { x: v.x, z: v.z, a: v.a }, p: { x: p.x, z: p.z, a: p.a, car: p.car }, t: s.t, traffic: s.traffic };
        let k = 0,
          spray = 0;
        s.traffic = [];
        Object.assign(v, { x: 60, z: 51.4, a: Math.PI / 2, v: 16, u: 0, w: 0 });
        Object.assign(p, { car: 'van', board: null, move: null, sitting: null });
        g.weather = () => ({ kind: 'rain', rain: .05, fog: 0, view: .8, wet: 1, mist: 0 });
        h.view.world.jump = true;
        const tick = () => {
          if (k < 25) {
            Object.assign(v, { v: 16, a: Math.PI / 2, z: 51.4 });
            spray = Math.max(spray, h.view.wet.live);
          }
          if (++k < 40) requestAnimationFrame(tick);
          else {
            g.weather = real;
            Object.assign(v, keep.v, { v: 0, u: 0, w: 0, loose: false });
            Object.assign(p, keep.p, { vx: 0, vz: 0 });
            s.traffic = keep.traffic;
            h.view.snap = true;
            done({ spray });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  assert.ok(r.spray > 40, `only ${r.spray} drops in the air behind the van`);
  return `${r.spray} drops in the air behind the van`;
});
/* looks until it has seen the lamps in 60 pictures: driving along, the car is behind a house now and then, and not drawn */
await step('a patrol car on a call flashes the lamps on its roof, one and then the other', async () => {
  const cars = await get(() => hearsay.game.state.traffic.map((c) => ({ id: c.id, kind: c.kind }))),
    id = cars.find((c) => kindOf(c) === 'cruiser').id;
  const r = await page.evaluate(
    (id) =>
      new Promise((done) => {
        const h = hearsay,
          s = h.game.state,
          B = h.view.cars.beacons,
          c = s.traffic.find((q) => q.id === id),
          p = s.player,
          keep = { x: p.x, z: p.z, a: p.a },
          was = c.call;
        let k = 0;
        const one = [],
          two = [];
        const tick = () => {
          c.call = 20;
          Object.assign(p, { x: c.x + 9, z: c.z + 9, vx: 0, vz: 0 });
          h.view.snap = true;
          if (B.n) {
            const q = B.dots.geometry.attributes.color;
            one.push(q.getX(0));
            two.push(q.getX(1) + q.getZ(1));
          }
          if (++k < 90 || (one.length <= 60 && k < 360)) requestAnimationFrame(tick);
          else {
            c.call = was ?? 0;
            Object.assign(p, keep);
            h.view.snap = true;
            done({
              seen: one.length,
              one: [Math.min(...one), Math.max(...one)],
              two: [Math.min(...two), Math.max(...two)],
              both: one.filter((v, i) => v > .35 && two[i] > .35).length,
            });
          }
        };
        requestAnimationFrame(tick);
      }),
    id,
  );
  assert.ok(r.seen > 60 && r.one[0] < .1 && r.one[1] > .4 && r.two[0] < .1 && r.two[1] > .4 && !r.both, JSON.stringify(r));
  return `each from dark to ${r.one[1].toFixed(2)} and ${r.two[1].toFixed(2)}, never both at once`;
});
await step('the camera does not back through a shut door into the dark', async () => {
  const back = await get(
    () =>
      new Promise((done) => {
        const h = hearsay,
          p = h.game.state.player,
          keep = { x: p.x, z: p.z, a: p.a },
          out = [];
        const at = [204.1, 204.3, 204.6];
        let k = 0;
        const tick = () => {
          if (k % 12 === 0 && k / 12 < at.length) {
            Object.assign(p, { x: at[k / 12], z: 133.2, car: null, vx: 0, vz: 0 });
            h.input.yaw = 0;
            h.input.pitch = .02;
            h.view.snap = true;
          } else p.x = at[Math.min(at.length - 1, Math.floor(k / 12))];
          if (k % 12 === 11) out.push(h.view.camera.position.z);
          if (++k < at.length * 12) requestAnimationFrame(tick);
          else {
            Object.assign(p, keep);
            h.view.snap = true;
            done(out);
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  assert.ok(
    Math.min(...back) > 130,
    `the camera went to z ${Math.min(...back).toFixed(2)}, behind the wardens' front wall at 130`,
  );
  return `never nearer the wall than ${((Math.min(...back) - 130) * 100).toFixed(0)} cm`;
});
await step('a woman knocked down by a car falls limp and gets up standing on the street, not sunk into it', async () => {
  /* Running somebody down in sight of a warden gets you arrested, and you come to across town, too far off to see her get up. Not what is looked at here. */
  /* They are at the far end of the beach until it is over: calling them off every 30 ms was too slow on a throttled machine, where one long frame saw the chase begin and end. */
  await get(() => {
    const N = hearsay.game.state.npcs;
    window.beat = ['w1', 'w2', 'w3', 'w4'].map((w, k) => {
      const n = N[w],
        was = { x: n.x, z: n.z, inside: n.inside };
      Object.assign(n, { x: 540 + k * 2, z: 230, inside: false, chase: 0, path: null, goal: null });
      return [w, was];
    });
  });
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
  await within(() => !(hearsay.game.state.npcs.odile.down > 0), 9);
  await within(
    (i) => {
      const P = hearsay.view.people,
        l = P.last[i],
        b = P.list[i];
      return !l.rag && !l.getup && !(b.weights.crouchOut > .01);
    },
    6,
    i,
  );
  await page.waitForTimeout(300);
  await shot('knocked-up');
  const up = await stance(i);
  await get(() => {
    for (const [w, was] of window.beat) Object.assign(hearsay.game.state.npcs[w], was, { chase: 0, path: null, goal: null });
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
    for (const b of Object.values(s.minds.marlo.beliefs)) b.reported = true;
    delete s.errands.marlo;
    /* he may have seen the car knock the woman down, and would leave the shop to tell the wardens */ s.money = Math.max(
      s.money,
      80,
    );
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
  await until(() => hearsay.view.people.outfit.root.children.length >= 1, 8000).catch(() => {});
  /* the next picture drawn, however long the laptop takes over it */ const trying = await get(
    () => hearsay.view.people.outfit.root.children.length,
  );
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
await step(
  'a neighbour walks to their car, gets in and drives off; umbrellas go up in the rain and in at the door with their owners',
  async () => {
    const S = await get(() => {
      const g = hearsay.game,
        s = g.state,
        w = s.walkers[5];
      window.dry = Object.prototype.hasOwnProperty.call(g, 'weather') ? g.weather : null;
      g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
      s.garaged = null;
      /* the clock is moved on, and may catch the car halfway to work: the small hours put it back at home, as they do for a car left somewhere */ for (const l of [
        s.cars,
        s.traffic,
      ]) {
        const k = l.findIndex((q) => q.id === 'o45');
        if (k >= 0) l.splice(k, 1);
      }
      if (s.robbed) delete s.robbed.o45;
      w.drive = null;
      w.held = null;
      w.onfoot = null;
      Object.assign(s.player, { car: null, room: null, sitting: null, x: 620, z: 20, hidden: true });
      s.t = 480 * 2 + 3 * 20;
      s.cars
        .filter((q) => q.id !== 'o45' && Math.hypot(q.x - 80, q.z - 141.5) < 9)
        .forEach((q, k) => Object.assign(q, { x: 366 + k * 4, z: 158, a: 0, v: 0 }));
      /* what the steps before left in their place: the van, once */ for (
        let k = 0;
        k < 1200 && !s.cars.some((q) => q.id === 'o45');
        k++
      )
        g.step(1 / 30, {}); /* they have till half past five, and wait while anything else stands or passes at that kerb */
      s.t = 480 * 2 + 8.3 * 20;
      /* the morning of day 3: "the next morning" was day 4 when the run had just passed midnight, and the hearing ended the game */ const near =
        [...s.cars, ...s.traffic].filter((q) => Math.hypot(q.x - 80, q.z - 141.5) < 7).map((q) => q.id);
      return { home: s.cars.some((q) => q.id === 'o45'), near };
    });
    assert.ok(S.home, `the car is not at home in the small hours; at that kerb: ${S.near}`);
    try {
      await get(() => {
        const s = hearsay.game.state,
          w = s.walkers[5],
          c = s.cars.find((q) => q.id === 'o45');
        if (!c) return;
        const f = [Math.sin(c.a), Math.cos(c.a)];
        Object.assign(w, {
          x: c.x - f[0] * 7 - f[1] * 3.4,
          z: c.z - f[1] * 7 + f[0] * 3.4,
          inside: false,
          drive: null,
          goal: null,
          path: null,
          stay: 0,
          sit: null,
          shop: null,
          after: null,
          at: null,
          chat: 0,
          stare: 0,
          trip: null,
          ride: null /* a bus they had set out for is seen through first */,
        });
        s.player.x = c.x + 14;
        s.player.z = c.z + 9;
      });
      await within(() => hearsay.game.state.walkers[5].drive?.phase === 'road', 90).catch(async (e) => {
        throw new Error(
          `${e.message}: ${await get(() => {
            const w = hearsay.game.state.walkers[5];
            return JSON.stringify({
              x: w.x,
              z: w.z,
              goal: w.goal,
              path: w.path?.length,
              stay: w.stay,
              inside: w.inside,
              drive: w.drive,
              trip: w.trip,
              ride: w.ride,
              onfoot: w.onfoot,
              shop: w.shop,
              down: w.down,
              flee: w.flee,
            });
          })}`,
        );
      });
      const seen = await get(() => {
        const e = hearsay.view.people.passers.get('b5'),
          c = hearsay.game.state.traffic.filter((q) => q.id === 'o45');
        return {
          shown: !!e?.p.levels.some((m) => m.visible),
          cars: c.length + hearsay.game.state.cars.filter((q) => q.id === 'o45').length,
        };
      });
      assert.deepEqual(seen, { shown: true, cars: 1 }, 'the driver at the wheel');
      await shot('commuter');
      await get(() => {
        const g = hearsay.game,
          s = g.state,
          out = s.walkers.filter((w) => !w.inside && !w.drive),
          best = out
            .map((w) => [w, out.filter((o) => Math.hypot(o.x - w.x, o.z - w.z) < 40).length])
            .sort((a, b) => b[1] - a[1])[0][0];
        Object.assign(s.player, { x: best.x, z: best.z });
        g.weather = () => ({ kind: 'rain', rain: .7, fog: 0, view: .9 });
      });
      const all = () => {
        const P = hearsay.view.people;
        return [...P.list.slice(0, 27), ...[...P.passers.values()].map((e) => e.p)].filter((p) =>
          p?.holds?.startsWith?.('umbrella'),
        );
      };
      await get((f) => {
        window.brollies = new Function(`return (${f})()`);
      }, all.toString());
      await within(() => brollies().some((p) => p.wet === 1 && p.thing.visible), 60);
      assert.equal(
        await get(() => brollies().filter((p) => p.thing.visible && !p.levels.some((m) => m.visible)).length),
        0,
        'an umbrella with nobody under it',
      );
      await shot('umbrellas');
      await get(() => {
        hearsay.game.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1 });
      });
      await within(() => !brollies().some((p) => p.thing.visible && p.levels.some((m) => m.visible) && p.wet > 0), 30);
    } finally {
      await get(() => {
        if (window.dry) hearsay.game.weather = window.dry;
        else delete hearsay.game.weather;
        hearsay.game.state.player.hidden = false;
      });
    } /* left hidden, you can neither drive nor overhear anybody in the steps after */
  },
);
await step(
  "a friend calls at a neighbour's house: knocks, is let in, and you hear the two of them talk over a cup at the table",
  async () => {
    const { LIST } = await import('../src/core/homes.js'),
      { gateOf } = await import('../src/core/living.js'),
      h = LIST.find((q) => q.id === 141),
      q = h.P(3, 2.5),
      at = { id: h.id, who: h.who, x: q.x, z: q.z, gate: gateOf(h), door: h.door };
    await get((h) => {
      const g = hearsay.game,
        s = g.state,
        p = s.player,
        host = s.walkers[h.who],
        w = s.walkers[19];
      g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0 });
      s.t = 480 * 2 + 18.7 * 20;
      s.called = g.day();
      for (const id of ['w1', 'w2', 'w3', 'w4']) s.npcs[id].chase = 0;
      host.expects = g.day();
      host.cross = undefined;
      host.bumps = 0;
      w.calling = { house: h.id, day: g.day() };
      Object.assign(host, {
        inside: true,
        goal: 'home',
        path: null,
        shop: null,
        sit: null,
        drive: null,
        lv: undefined,
        down: 0,
        flee: 0,
        stare: 0,
        at: { phase: 'home', spot: null },
      });
      Object.assign(w, {
        x: h.gate.x + 3,
        z: h.gate.z + h.door.out * .4,
        inside: false,
        goal: null,
        path: null,
        at: null,
        shop: null,
        sit: null,
        stay: 0,
        chat: 0,
        down: 0,
        flee: 0,
        stare: 0,
      });
      Object.assign(p, {
        car: null,
        room: null,
        sitting: null,
        x: h.x,
        z: h.z,
        lv: .69,
        vx: 0,
        vz: 0,
        home: h.id,
        guest: h.id,
        hp: 100,
        hidden: false,
      });
    }, at);
    try {
      await within(() => hearsay.game.state.walkers[19].at?.phase === 'knock', 20);
      await shot('caller');
      await within(() => {
        const s = hearsay.game.state,
          w = s.walkers[19];
        return w.at?.sat && w.at.k >= 1 && s.walkers[4].at?.spot === 'talk' && s.walkers[4].at.sat;
      }, 50);
      await get(() => {
        window.spoken = [];
        const V = hearsay.sound.voices,
          f = V.say.bind(V);
        V.say = (id, text, o) => {
          const r = f(id, text, o);
          if (/^s[1-4]$/.test(id) && r) spoken.push([id, text]);
          return r;
        };
        window.unsay = () => {
          V.say = f;
        };
        hearsay.chatter.part();
        hearsay.chatter.talk = 0;
      });
      await until(() => {
        if (!spoken.length) hearsay.chatter.talk = Math.min(hearsay.chatter.talk, 0);
        return spoken.length >= 2;
      }, 30000);
      await shot('table');
      const seen = await get(() => {
        const P = hearsay.view.people,
          s = hearsay.game.state,
          two = [19, 4].map((k) => P.passers.get(`b${k}`)?.p);
        return {
          shown: two.every((p) => p?.levels.some((m) => m.visible)),
          cups: two.every((p) => p?.holds === 'drink'),
          spoken,
          theft: Object.values(s.facts).some((f) => f.kind === 'trespass' && s.t - f.t < 60),
        };
      });
      assert.ok(seen.shown && seen.cups, JSON.stringify(seen));
      assert.notEqual(seen.spoken[0][0], seen.spoken[1][0], 'two different voices');
      assert.ok(!seen.theft, 'a guest taken for an intruder');
      return `“${seen.spoken[0][1]}” “${seen.spoken[1][1]}”`;
    } finally {
      await get(() => {
        window.unsay?.();
        hearsay.chatter.part();
        hearsay.chatter.talk = 3;
        delete hearsay.game.weather;
        const s = hearsay.game.state,
          w = s.walkers[19],
          p = s.player;
        w.calling = null;
        Object.assign(w, { at: null, lv: 0, h: 0, x: w.home.x, z: w.home.z, inside: true, goal: 'home', path: null });
        if (s.walkers[4].at) s.walkers[4].at.guest = null;
        Object.assign(p, { home: null, guest: null, lv: 0, x: 372, z: 152 });
      });
    }
  },
);
await step(
  'a neighbour calls on you at a house of your own: you let them in, sit down with them, and they bring a pie',
  async () => {
    const { LIST } = await import('../src/core/homes.js'),
      { gateOf } = await import('../src/core/living.js'),
      h = LIST.find((q) => q.id === 104),
      q = h.P(5, 1.6),
      t = h.spots.talk,
      at = {
        id: h.id,
        x: q.x,
        z: q.z,
        gate: gateOf(h),
        out: h.door.out,
        tx: t.x + Math.cos(t.a) * .6,
        tz: t.z - Math.sin(t.a) * .6,
      };
    await get((h) => {
      const g = hearsay.game,
        s = g.state,
        p = s.player,
        w = s.walkers[18];
      window.keptHome = { homes: structuredClone(s.homes), bag: structuredClone(p.bag), x: p.x, z: p.z };
      g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0 });
      s.t = 480 * 2 + 18.7 * 20;
      s.called = s.visited = g.day();
      for (const id of ['w1', 'w2', 'w3', 'w4']) s.npcs[id].chase = 0;
      s.homes ??= { own: {}, safe: 0, can: 0, seen: {} };
      s.homes.own[h.id] = 'own';
      s.homes.met = {};
      Object.assign(w, {
        x: h.gate.x + 3,
        z: h.gate.z + h.out * .4,
        inside: false,
        goal: null,
        path: null,
        at: null,
        shop: null,
        sit: null,
        stay: 0,
        chat: 0,
        down: 0,
        flee: 0,
        stare: 0,
        drive: null,
        calling: { house: h.id, day: g.day(), you: true },
      });
      Object.assign(p, {
        car: null,
        room: null,
        sitting: null,
        x: h.x,
        z: h.z,
        lv: .69,
        h: 0,
        vx: 0,
        vz: 0,
        home: h.id,
        guest: null,
        hp: 100,
        hidden: false,
      });
    }, at);
    const press = async (id) => {
      await within((id) => hearsay.game.actions().some((a) => a.id === id), 60, id);
      await get((id) => hearsay.game.act(id), id);
    };
    try {
      await press('home:letin');
      await within(() => hearsay.game.state.walkers[18].at?.sat, 40);
      await get((h) => {
        Object.assign(hearsay.game.state.player, { x: h.tx, z: h.tz });
      }, at);
      await press('home:join');
      await within(() => hearsay.game.state.walkers[18].fond, 40);
      await shot('visitor');
      const seen = await get(() => {
        const P = hearsay.view.people,
          s = hearsay.game.state,
          w = s.walkers[18],
          V = hearsay.view,
          inView = (x, z) => {
            const q = V.v.clone().set(x, 1.9, z).project(V.camera);
            return Math.abs(q.x) < .95 && Math.abs(q.y) < .95 && q.z < 1;
          },
          b = s.player.sitting.bench;
        return {
          both: inView(w.x, w.z) && inView(b.x, b.z),
          shown: P.passers.get('b18')?.p.levels.some((m) => m.visible),
          cup: P.passers.get('b18')?.p.holds,
          sat: !!s.player.sitting?.table,
          pie: s.player.bag?.pie,
          met: s.homes.met.b18,
        };
      });
      assert.ok(seen.both && seen.shown && seen.sat && seen.pie >= 1 && seen.met, JSON.stringify(seen));
      assert.equal(seen.cup, 'drink');
      return 'let in, sat down, a pie';
    } finally {
      await get(() => {
        delete hearsay.game.weather;
        const s = hearsay.game.state,
          w = s.walkers[18],
          p = s.player;
        w.calling = null;
        w.fond = null;
        Object.assign(w, { at: null, lv: 0, h: 0, x: w.home.x, z: w.home.z, inside: true, goal: 'home', path: null });
        s.homes = keptHome.homes;
        p.bag = keptHome.bag;
        Object.assign(p, { sitting: null, home: null, guest: null, lv: 0, x: 372, z: 152 });
      });
    }
  },
);
await step('lamps stay on the cars they belong to, and an indicator stops after the turn', async () => {
  await get(() => {
    const g = hearsay.game,
      s = g.state;
    window.keptT = s.t;
    window.keptCars = s.cars;
    s.t = 480 * 2 + 21 * 20;
    s.player.hidden = true;
  });
  try {
    await page.waitForTimeout(1500);
    const bad = () =>
      get(() => {
        let mo = null;
        for (const k in hearsay.view) if (hearsay.view[k]?.glow && hearsay.view[k].sync) mo = hearsay.view[k];
        const p = mo.glow.geometry.attributes.position,
          out = [],
          C = new Map([...hearsay.game.state.cars, ...hearsay.game.state.traffic].map((c) => [c.id, c]));
        let lit = 0;
        for (let i = 0; i < p.count; i++)
          if (p.getY(i) > -40) {
            lit++;
            const c = C.get(mo.ids[i >> 3]);
            if (!c || Math.hypot(p.getX(i) - c.x, p.getZ(i) - c.z) > 6) out.push(mo.ids[i >> 3] ?? 'nobody');
          }
        return { lit, out: out.slice(0, 6) };
      });
    const a = await bad();
    assert.ok(a.lit > 0, 'no lamps at all');
    assert.deepEqual(a.out, []);
    await get(async () => {
      const s = hearsay.game.state,
        t0 = s.t,
        f = hearsay.view.gl.info.render.frame;
      s.cars = s.cars.filter((c, i) => i % 5 || c.id === 'van');
      for (
        const w0 = performance.now();
        (s.t - t0 < .4 || hearsay.view.gl.info.render.frame - f < 3) && performance.now() - w0 < 60000;
      )
        await new Promise((r) => setTimeout(r, 30));
    });
    /* .4 s of the town's time and some pictures drawn since */ const b = await bad();
    assert.deepEqual(b.out, [], 'lamps left hanging in the street');
    const on = await get(async () => {
      let mo = null;
      for (const k in hearsay.view) if (hearsay.view[k]?.glow && hearsay.view[k].sync) mo = hearsay.view[k];
      const s = hearsay.game.state,
        id = [...s.cars, ...s.traffic].find(
          (c) => mo.at[mo.ids.indexOf(c.id)]?.idle !== true && c.id !== s.player.car && !(c.v > .1) && /^p/.test(c.id),
        )?.id,
        l = mo.at[mo.ids.indexOf(id)];
      if (!l) return 'no parked car in view';
      l.sigOn = 1;
      l.sigT = .9;
      l.sig = 1;
      const from = s.t;
      while (s.t - from < 4 && l.sig) await new Promise((r) => setTimeout(r, 50));
      return l.sig;
    });
    assert.equal(on, 0, 'still flashing');
    return `${a.lit} lamps lit`;
  } finally {
    await get(() => {
      const s = hearsay.game.state;
      s.cars = keptCars;
      s.t = keptT;
      s.player.hidden = false;
    });
  }
});
await step('a hydrant knocked down gushes and dries up, a drinks machine sells, and the news box opens the Bell', async () => {
  const at = await get(() => {
    const h = hearsay,
      g = h.game,
      s = g.state,
      p = s.player,
      c = g.car('van'),
      F = h.view.fixtures.sets.hydrant.list;
    window.kept = { traffic: s.traffic, van: { x: c.x, z: c.z, a: c.a, fuel: c.fuel, damage: c.damage }, felled: s.felled };
    for (const f of F)
      for (const a of [0, 1, 2, 3].map((k) => (k * Math.PI) / 2)) {
        const o = { x: f.x - Math.sin(a) * 7, z: f.z - Math.cos(a) * 7 };
        if ([...s.cars].some((q) => q !== c && Math.hypot(q.x - f.x, q.z - f.z) < 14)) continue;
        s.traffic = [];
        s.felled = {};
        Object.assign(p, { car: 'van', board: null, sitting: null, room: null, approach: null });
        Object.assign(c, { ...o, a, v: 11, u: 0, w: 0, fuel: 40 });
        for (let k = 0; k < 24; k++) g.step(1 / 30, { z: -1 });
        if (s.felled[f.id] && c.v > 5) return { id: f.id, x: f.x, z: f.z };
      }
    return null;
  });
  assert.ok(at, 'no hydrant came down');
  await within(
    (id) =>
      hearsay.game.state.felled[id].t > 1.5 &&
      hearsay.view.fixtures.drops.visible &&
      hearsay.view.fixtures.drops.count > 60 &&
      hearsay.view.fixtures.wet.visible,
    20,
    at.id,
  );
  await shot('hydrant');
  await get((id) => {
    hearsay.game.state.felled[id].t = 80;
  }, at.id);
  await within(() => !hearsay.view.fixtures.drops.visible && !hearsay.view.fixtures.wet.visible, 10);
  await get(() => {
    const h = hearsay,
      s = h.game.state,
      c = h.game.car('van'),
      p = s.player;
    Object.assign(c, window.kept.van, { v: 0, u: 0, w: 0 });
    s.traffic = window.kept.traffic;
    s.felled = window.kept.felled;
    Object.assign(p, { car: null, board: null, bag: {}, x: 464.95, z: 114.5 });
    s.money = 50;
  });
  await within(() => hearsay.game.actions().some((a) => a.id === 'vend:lemonade'), 5);
  await get(() => hearsay.act('vend:lemonade'));
  assert.deepEqual(await get(() => [hearsay.game.state.money, hearsay.game.state.player.bag.lemonade]), [48, 1]);
  await shot('machine');
  await get(() => {
    const h = hearsay,
      s = h.game.state,
      f = h.view.fixtures.sets.news.list[0];
    Object.assign(s.player, { x: f.x + Math.sin(f.a) * .8, z: f.z + Math.cos(f.a) * .8 });
    window.papers = s.papers;
    if (!s.papers?.length)
      s.papers = [{ day: 2, sky: 'Fair.', head: 'A quiet night', lead: 'Nothing burned.', stories: [], top: null }];
  });
  await within(() => hearsay.game.actions().some((a) => a.id === 'bell' && !a.off), 5);
  await get(() => hearsay.act('bell'));
  await until(() => hearsay.now === 'book' && hearsay.book.page === 'bell', 5000);
  await page.keyboard.press('Escape');
  await until(() => hearsay.now === 'play', 5000);
  await get(() => {
    hearsay.game.state.papers = window.papers;
  });
});
await step('people standing in the street talk to each other aloud: small talk, and what the town knows of you', async () => {
  await get(() => {
    const g = hearsay.game,
      s = g.state;
    if (hearsay.now !== 'play') hearsay.resume?.();
    s.t = 480 * 2 + 12 * 20;
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0 });
    s.heat = {};
    for (const m of Object.values(s.minds)) m.beliefs = {};
    /* what the earlier checks did is news too, and rightly talked about */ for (const w of ['w1', 'w2', 'w3', 'w4'])
      s.npcs[w].chase = 0;
    Object.assign(s.player, { car: null, room: null, home: null, lv: 0, x: 372, z: 152, vx: 0, vz: 0, hp: 100 });
    hearsay.options.subtitles = true;
  });
  /* there are four or five such pairs in town at any moment, but not always in the same square: stand five metres from one of them, in sight */
  await until(() => {
    const h = hearsay,
      s = h.game.state,
      p = s.player,
      c = h.chatter;
    c.talk = Math.min(c.talk, 0);
    if (c.group()) return true;
    const at = { x: p.x, z: p.z };
    for (const w of s.walkers) {
      if (w.inside || w.sit || !(w.chat > 8) || !w.with) continue;
      for (let k = 0; k < 8; k++) {
        p.x = w.x + Math.sin(k * .785) * 5;
        p.z = w.z + Math.cos(k * .785) * 5;
        if (c.group()) {
          h.view.snap = true;
          return true;
        }
      }
    }
    Object.assign(p, at);
    return false;
  }, 30000);
  const near = async () =>
    get(() => {
      const g = hearsay.game,
        p = g.state.player,
        q = hearsay.chatter.group();
      if (q) {
        const d = Math.hypot(q.w.x - p.x, q.w.z - p.z);
        if (d > 6) {
          p.x += (q.w.x - p.x) * (1 - 5 / d);
          p.z += (q.w.z - p.z) * (1 - 5 / d);
        }
      }
    });
  await near();
  await get(() => {
    window.spoken = [];
    const V = hearsay.sound.voices,
      f = V.say.bind(V);
    V.say = (id, text, o) => {
      const r = f(id, text, o);
      if (/^s[1-4]$/.test(id) && r) spoken.push([id, text]);
      return r;
    };
    window.unsay = () => {
      V.say = f;
    };
    hearsay.chatter.part();
    hearsay.chatter.talk = 0;
  });
  await until(() => spoken.length >= 2, 25000);
  await page.waitForTimeout(700);
  await shot('overheard');
  const small = await get(() => spoken.slice());
  assert.notEqual(small[0][0], small[1][0], 'two different voices');
  await get(() => {
    const g = hearsay.game,
      s = g.state,
      c = g.look();
    for (const id of Object.keys(s.minds).slice(0, 8))
      if (!/^w[1-4]$/.test(id))
        s.minds[id].beliefs.fz = {
          kind: 'theft',
          sev: 2,
          good: false,
          coat: c.coat,
          hat: c.hat,
          who: null,
          conf: .8,
          t: s.t,
          src: 'saw',
          hops: 0,
        };
    hearsay.chatter.part();
    hearsay.sound.voices.quiet();
    spoken.length = 0;
  });
  await near();
  await until(() => {
    if (!spoken.length) hearsay.chatter.talk = Math.min(hearsay.chatter.talk, 0);
    return spoken.length >= 1;
  }, 25000);
  const news = await get(() => {
    unsay();
    for (const m of Object.values(hearsay.game.state.minds)) delete m.beliefs.fz;
    return { spoken, missing: hearsay.sound.voices.stats.missing };
  });
  assert.match(news.spoken[0][1], /cars|coat|all talking about/);
  assert.deepEqual(silent, []);
  assert.equal(news.missing, 0);
  return `“${small[0][1]}” “${small[1][1]}”; then “${news.spoken[0][1]}”`;
});
await step('a sign between you and the camera steps aside, and in the hills the trees round you are real ones', async () => {
  const put = (x, z, a) =>
    get(
      ([x, z, a]) => {
        const h = hearsay,
          p = h.game.state.player;
        if (h.now !== 'play') h.resume?.();
        h.game.state.t = 480 * 2 + 11 * 20;
        Object.assign(p, { car: null, room: null, home: null, lv: 0, x, z, a, vx: 0, vz: 0, hp: 100 });
        h.input.yaw = a;
        h.input.pitch = .05;
      },
      [x, z, a],
    );
  const ghost = () =>
    get(() => {
      const v = hearsay.view;
      return [v.thin?.kind ?? null, v.thin?.x ?? 0, v.gone];
    });
  await put(134.05, 44.9, 0);
  await until(() => hearsay.view.gone === 1, 10000);
  assert.deepEqual((await ghost()).slice(0, 2), ['post', 134.05]);
  await put(372, 152, 0);
  await until(() => hearsay.view.gone === 0, 10000);
  const grove = () =>
    get(() => {
      let n = 0;
      hearsay.view.scene.traverse((o) => {
        if (o.name === 'grove' && o.visible) n += o.count;
      });
      return n / 2;
    });
  const town = await grove();
  await put(60, -60, 3.4);
  await until(() => {
    let n = 0;
    hearsay.view.scene.traverse((o) => {
      if (o.name === 'grove' && o.visible) n += o.count;
    });
    return n > 6;
  }, 10000);
  await page.waitForTimeout(600);
  await shot('woods');
  const wild = await grove();
  assert.ok(wild > town, `${wild} real trees in the hills, ${town} in town`);
  return `${wild} real trees round you in the hills, ${town} in town`;
});
await step('the light of the street lamps falls where the lamps are', async () => {
  /* the picture as the game holds it: it was once loaded upside down, which on a street grid is hard to see */
  const lamps = LAMPS.filter(([, z]) => z < 268),
    low = await get((lamps) => {
      let u = null;
      hearsay.view.scene.traverse((o) => {
        u ??= o.material && hearsay.view.gl.properties.get(o.material)?.uniforms?.uBake;
      });
      const t = u.value,
        c = document.createElement('canvas'),
        w = (c.width = t.image.width),
        h = (c.height = t.image.height),
        x = c.getContext('2d');
      x.drawImage(t.image, 0, 0);
      const px = x.getImageData(0, 0, w, h).data,
        m = 600 / w;
      return lamps.filter(([a, b]) => px[(Math.floor((b + 8) / m) * w + Math.floor((a + 8) / m)) * 4 + 1] < 220).length;
    }, lamps);
  assert.equal(low, 0, `${low} of ${lamps.length} lamps stand in the dark`);
  return `${lamps.length} lamps, each in its own light`;
});
await step(
  'you sit on a bench and lie on a lounger, everybody seated is on their seat, and every face keeps its eyes',
  async () => {
    const put = (x, z, a) =>
      get(
        ([x, z, a]) => {
          const h = hearsay,
            p = h.game.state.player;
          if (h.now !== 'play') h.resume?.();
          h.game.state.t = 480 * 2 + 12 * 20;
          Object.assign(p, { car: null, room: null, home: null, sitting: null, lv: 0, x, z, a, vx: 0, vz: 0, hp: 100 });
          h.input.yaw = a;
          h.input.pitch = .05;
        },
        [x, z, a],
      );
    const take = async (label) => {
      await until((l) => hearsay.hud.list.some((a) => a.label === l), 10000, label);
      await get((l) => hearsay.game.act(hearsay.game.actions().find((a) => a.label === l).id), label);
      await pass(1.8);
    };
    /* how far your hips are from where the seat is, sideways and up; and whether every eye drawn is where an eye can be */
    const how = () =>
      get(() => {
        const h = hearsay,
          P = h.view.people,
          p = h.game.state.player,
          b = p.sitting.bench,
          me = P.list
            .filter(Boolean)
            .sort(
              (m, n) =>
                Math.hypot(m.root.position.x - b.x, m.root.position.z - b.z) -
                Math.hypot(n.root.position.x - b.x, n.root.position.z - b.z),
            )[0],
          v = me.hips.getWorldPosition(me.hips.position.clone());
        return [Math.hypot(v.x - b.x, v.z - b.z), v.y - .14 - b.top];
      });
    const eyes = () =>
      get(() => {
        const P = hearsay.view.people,
          all = [...P.list, ...(P.crew ?? []), ...[...P.passers.values()].map((e) => e.p)].filter(Boolean);
        return [
          all.length,
          all
            .filter(
              (p) =>
                ![p.glance, ...p.face.gaze, ...p.face.eyes.flatMap((o) => (o ? o.b.quaternion.toArray() : []))].every(
                  Number.isFinite,
                ),
            )
            .map((p) => p.id),
        ];
      });
    await put(69.6, 15, 1.57);
    await take('Sit on the bench');
    const bench = await how();
    assert.ok(bench[0] < .12 && bench[1] > .04 && bench[1] < .2, `on the bench: ${bench.map((n) => n.toFixed(2))}`);
    await shot('bench');
    await put(455.02, 244.7, 0);
    await take('Lie back on the lounger');
    const lie = await how();
    assert.ok(lie[0] < .12 && lie[1] > .02 && lie[1] < .2, `on the lounger: ${lie.map((n) => n.toFixed(2))}`);
    await shot('lounger');
    const [n, blind] = await eyes();
    assert.deepEqual(blind, []);
    await get(() => hearsay.game.act('stand'));
    await until(() => !hearsay.game.state.player.sitting, 5000);
    return `${n} faces, all with their eyes`;
  },
);
await step('turning about in a busy square, nobody is drawn where they are not', async () => {
  const r = await get(
    () =>
      new Promise((done) => {
        const h = hearsay,
          g = h.game,
          s = g.state,
          v = h.view,
          P = v.people,
          own = Object.hasOwn(v, 'follow') ? v.follow : null;
        s.t = 480 * 2 + 13 * 20;
        g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0 });
        for (const n of Object.values(s.npcs)) n.chase = 0;
        Object.assign(s.player, {
          x: 376,
          z: 150,
          car: null,
          room: null,
          home: null,
          sitting: null,
          booth: null,
          move: null,
          lv: 0,
          hp: 100,
        });
        let k = 0,
          drawn = 0,
          ghosts = 0;
        v.follow = function () {
          const a = k * .09 + Math.sin(k * .7) * .6;
          this.at.set(384, 0, 158);
          this.camera.fov = 50;
          this.camera.updateProjectionMatrix();
          this.camera.position.set(384, 2, 158);
          this.camera.lookAt(384 + Math.sin(a) * 10, 1.4, 158 + Math.cos(a) * 10);
        };
        const turn = () => {
          for (const e of P.passers.values())
            for (const o of e.p.levels)
              if (o?.visible)
                o.onBeforeRender = function () {
                  drawn++;
                  const m = e.p.root.matrixWorld.elements,
                    q = e.p.root.position;
                  if (Math.hypot(m[12] - q.x, m[14] - q.z) > .3) ghosts++;
                };
          if (++k < 400) return requestAnimationFrame(turn);
          for (const e of P.passers.values()) for (const o of e.p.levels) if (o) o.onBeforeRender = () => {};
          if (own) v.follow = own;
          else delete v.follow;
          v.snap = true;
          done({ drawn, ghosts });
        };
        requestAnimationFrame(turn);
      }),
  );
  assert.ok(r.drawn > 100, `only ${r.drawn} drawn`);
  assert.equal(r.ghosts, 0);
  return `${r.drawn} drawn, all where they are`;
});
await step('with the doctor out the nurse comes over from the beds and patches you up, with the key', async () => {
  await get(() => {
    const h = hearsay,
      g = h.game,
      s = g.state,
      p = s.player;
    s.t = 480 * 2 + 16.5 * 20;
    s.money = 40;
    s.job = null;
    for (const n of Object.values(s.npcs)) n.chase = 0;
    const n = s.npcs.osei;
    window.doctor = { in: true };
    n.goal = 'clinic';
    Object.defineProperty(n, 'inside', { get: () => doctor.in, set() {}, configurable: true, enumerable: true });
    Object.assign(p, {
      car: null,
      room: null,
      home: null,
      sitting: null,
      booth: null,
      move: null,
      hidden: false,
      lv: 0,
      x: 248,
      z: 131.4,
      vx: 0,
      vz: 0,
      hp: 100,
    });
    g.was = null;
  });
  await get(() => {
    const p = hearsay.game.state.player;
    p.x = 248;
    p.z = 128.9;
  });
  await until(() => hearsay.game.state.player.room === 'clinic', 8000);
  await get(() => {
    Object.assign(hearsay.game.state.player, { x: 239.8, z: 125.4, a: Math.PI, hp: 45 });
    hearsay.input.yaw = Math.PI;
  });
  await until(() => hearsay.view.people.servers.orla?.p.shown >= 0 && hearsay.game.server('clinic') === 'osei', 15000);
  const from = await get(() => ({ ...hearsay.view.people.servers.orla.at }));
  assert.ok(Math.hypot(from.x - 239.8, from.z - 122.9) > 8, 'she starts at the beds');
  await get(() => {
    doctor.in = false;
  });
  await until(() => {
    const l = hearsay.view.people.servers.orla.at;
    return Math.hypot(l.x - 239.8, l.z - 122.8) < .3;
  }, 40000);
  await shot('nurse');
  await until(() => hearsay.hud.list?.some((a) => a.id === 'heal' && /Nurse Orla/.test(a.label) && !a.off), 15000);
  await page.keyboard.press(String(1 + (await get(() => hearsay.hud.list.findIndex((a) => a.id === 'heal')))));
  await until(() => hearsay.game.state.player.hp === 100, 8000);
  const money = await get(() => {
    const s = hearsay.game.state,
      n = s.npcs.osei;
    delete n.inside;
    n.inside = true;
    const p = s.player;
    Object.assign(p, { x: 248, z: 128.9 });
    return s.money;
  });
  assert.equal(money, 32);
  await pass(.3);
  await get(() => {
    hearsay.game.state.player.z = 132;
  });
  await until(() => !hearsay.game.state.player.room, 8000);
  return `walked over from ${from.x.toFixed(0)}, ${from.z.toFixed(0)}; 8 crowns`;
});
await step(
  'Marlo follows you into the SHOP on foot and round the counter; at closing time Teddy says so, then walks out at the door',
  async () => {
    const D = { x: 72, z: 174 },
      C = { x: 63.8, z: 160.8 };
    await get((D) => {
      const h = hearsay,
        g = h.game,
        s = g.state,
        p = s.player,
        n = s.npcs.marlo;
      s.t = 480 * 2 + 11.1 * 20;
      s.job = null;
      for (const q of Object.values(s.npcs)) q.chase = 0;
      window.back = { money: s.money, t: s.t };
      Object.assign(p, {
        car: null,
        room: null,
        home: null,
        sitting: null,
        booth: null,
        move: null,
        hidden: false,
        lv: 0,
        x: D.x,
        z: D.z + 4,
        a: Math.PI,
        vx: 0,
        vz: 0,
        hp: 100,
      });
      Object.assign(n, {
        x: D.x + 3,
        z: D.z + 2,
        goal: 'tailor',
        came: undefined,
        inside: false,
        indoor: null,
        path: null,
        moving: false,
        chat: 0,
        rest: 99,
        down: 0,
        riding: null,
      });
      h.input.yaw = Math.PI;
      g.was = null;
      h.view.snap = true;
    }, D);
    await pass(.5);
    await get(() => {
      const P = hearsay.view.people,
        s = hearsay.game.state;
      window.watch = { far: 0, shut: 0, last: null, on: true };
      const l = P.last[17],
        tick = () => {
          if (!watch.on) return;
          if (watch.last && s.player.room === 'tailor') {
            const d = Math.hypot(l.x - watch.last.x, l.z - watch.last.z);
            watch.far = Math.max(watch.far, d / Math.max(.05, s.t - watch.last.t));
            if (l.off) watch.shut++;
          }
          watch.last = { x: l.x, z: l.z, t: s.t };
          requestAnimationFrame(tick);
        };
      tick();
    });
    await page.keyboard.down('w');
    try {
      await until(() => hearsay.game.state.player.room === 'tailor', 15000);
    } finally {
      await page.keyboard.up('w');
    }
    await get((C) => {
      const p = hearsay.game.state.player;
      Object.assign(p, { x: C.x, z: C.z + 2.4, a: Math.PI, vx: 0, vz: 0 });
      hearsay.input.yaw = Math.PI;
    }, C);
    const first = await get(() => hearsay.game.server('tailor'));
    await until(() => hearsay.game.server('tailor') === 'marlo' && !hearsay.game.state.npcs.marlo.indoor?.path, 60000);
    await pass(.6);
    const m = await get(
      ([C, i]) => {
        watch.on = false;
        const l = hearsay.view.people.last[i];
        return { far: watch.far, shut: watch.shut, off: Math.hypot(l.x - C.x, l.z - C.z) };
      },
      [C, 17],
    );
    await shot('marlo-came-in');
    assert.equal(first, 'teddy');
    assert.ok(m.off < .4, `${m.off.toFixed(2)} m from the counter`);
    assert.ok(m.far < 4, `moved at ${m.far.toFixed(1)} m/s`);
    assert.equal(m.shut, 0);
    await get(() => {
      const s = hearsay.game.state,
        n = s.npcs.marlo;
      Object.assign(n, { inside: false, indoor: null, goal: '#sent', sent: { x: 20, z: 250 }, x: 20, z: 250, path: null });
      s.t = 480 * 2 + 19 * 20 - 1;
      window.told = [];
      const h = hearsay.hud;
      window.say = h.say;
      h.say = function (id, text, ...r) {
        told.push(`${id}: ${text}`);
        return say.call(this, id, text, ...r);
      };
    });
    await until(() => told.some((l) => /^teddy: We are shutting/.test(l)), 20000);
    assert.equal(await get(() => hearsay.game.server('tailor')), 'teddy');
    await get(() => {
      hearsay.game.state.t = 480 * 2 + 21.95 * 20;
    });
    await until(() => hearsay.game.server('tailor') === null, 20000);
    await until(
      (D) => {
        const l = hearsay.view.people.servers.teddy.at;
        return !l.off && l.z > D.z + .5;
      },
      60000,
      D,
    );
    await shot('teddy-goes-home');
    await get(() => {
      hearsay.hud.say = say;
      const s = hearsay.game.state;
      s.npcs.marlo.sent = null;
      Object.assign(s.player, { x: 72, z: 172.9 });
    });
    await pass(.3);
    await get(() => {
      hearsay.game.state.player.z = 176.5;
    });
    await until(() => !hearsay.game.state.player.room, 8000);
    return `at most ${m.far.toFixed(1)} m/s; ${await get(() => told.length)} things said`;
  },
);
await step(
  'changes in a booth: in with the key, a coat put on behind the curtain, off again when it is not bought, and hides there',
  async () => {
    await get(() => {
      const h = hearsay,
        g = h.game,
        s = g.state,
        p = s.player;
      s.t = 480 * 2 + 10 * 20;
      s.money = 40;
      s.job = null;
      for (const n of Object.values(s.npcs)) n.chase = 0;
      Object.assign(p, {
        car: null,
        room: null,
        home: null,
        sitting: null,
        cargo: null,
        move: null,
        hidden: false,
        lv: 0,
        x: 468,
        z: 156.8,
        vx: 0,
        vz: 0,
        hp: 100,
        coat: 'grey',
        wear: { ...p.wear, coat: 'grey' },
      });
      g.was = null;
    });
    await until(() => hearsay.game.state.player.room === 'outfit', 8000);
    await get(() => {
      const p = hearsay.game.state.player;
      Object.assign(p, { x: 479.3, z: 154.1, a: Math.PI / 2 });
      hearsay.input.yaw = Math.PI / 2;
    });
    const press = async (id) => {
      await until((i) => hearsay.hud.list?.some((a) => a.id === i && !a.off), 20000, id);
      const n = await get((i) => hearsay.hud.list.findIndex((a) => a.id === i), id);
      await page.keyboard.press(String(n + 1));
    };
    await press('booth:try:0');
    await until(() => hearsay.now === 'shop', 20000);
    await page.waitForTimeout(700);
    await page.locator('#shop .grid button', { hasText: 'Navy' }).click();
    const early = await get(() => hearsay.game.state.player.coat);
    await until(() => hearsay.game.state.player.coat === 'navy', 8000);
    const shut = await get(() => Math.max(...hearsay.view.booths.list.filter((q) => q.r.id === 'outfit').map((q) => q.shut)));
    await page.waitForTimeout(900);
    await shot('booth');
    assert.equal(early, 'grey', 'not before the curtain is drawn');
    assert.ok(shut > .9, `seen changing: ${shut}`);
    await page.keyboard.press('Escape');
    await until(() => hearsay.now === 'play', 8000);
    const back = await get(() => [hearsay.game.state.player.coat, hearsay.game.state.money]);
    assert.deepEqual(back, ['grey', 40]);
    await until(() => !hearsay.game.state.player.booth, 5000);
    await get((id) => {
      const s = hearsay.game.state;
      Object.assign(s.npcs[id], { x: 471, z: 170, inside: false, chase: 9, last: { x: 468, z: 158 }, path: null, goal: null });
    }, 'w1');
    await press('booth:hide:0');
    await until(() => hearsay.game.state.player.booth?.phase === 'in', 15000);
    await pass(1);
    await shot('behind-the-curtain');
    await until(() => !Object.values(hearsay.game.state.npcs).some((n) => n.chase > 0), 60000);
    assert.ok(await get(() => !!hearsay.game.state.player.booth), 'caught in there');
    await press('booth:out');
    await until(() => !hearsay.game.state.player.booth, 8000);
    return 'navy on, grey again, and not found';
  },
);
await step(
  'plays pool in the pub with the mouse and one key: aims, strikes, waits for the other, and nothing is lost by pressing too soon',
  async () => {
    const { ROOMS } = await import('../src/core/rooms.js'),
      r = ROOMS.bar,
      d = r.door,
      spot = r.at(8.6, 6),
      put = (x, z) => get(([x, z]) => Object.assign(hearsay.game.state.player, { x, z, vx: 0, vz: 0 }), [x, z]),
      press = async (id) => {
        await until((i) => hearsay.hud.list?.some((a) => a.id === i && !a.off), 20000, id);
        const n = await get((i) => hearsay.hud.list.findIndex((a) => a.id === i), id);
        await page.keyboard.press(String(n + 1));
      };
    await get(() => {
      const s = hearsay.game.state;
      s.t = 480 * 2 + 18 * 20;
      s.money = 40;
      s.job = null;
      s.pool = null;
      for (const n of Object.values(s.npcs)) n.chase = 0;
      Object.assign(s.player, {
        car: null,
        home: null,
        sitting: null,
        cargo: null,
        move: null,
        hidden: false,
        booth: null,
        lv: 0,
        hp: 100,
      });
    });
    for (let i = 0; i < 14; i++) {
      await put(d.x, d.z + d.out * (1.4 - .2 * i));
      await page.waitForTimeout(50);
    }
    await until(() => hearsay.game.state.player.room === 'bar', 8000);
    await page.waitForTimeout(3000);
    await put(spot.x, spot.z);
    await page.waitForTimeout(400);
    if (await get(() => !!hearsay.game.state.pool?.on)) {
      await press('cue:ask');
      await page.waitForTimeout(2500);
      await put(spot.x, spot.z);
    }
    await press('cue:play:5');
    const mine = () => {
      const f = hearsay.game.state.pool;
      return !f.on || (f.men[f.turn].id === 'you' && f.phase === 'aim');
    };
    let struck = 0;
    for (let k = 0; k < 3; k++) {
      await until(mine, 60000);
      if (!(await get(() => hearsay.game.state.pool.on))) break;
      await page.waitForTimeout(500);
      const was = await get(() => ({
        aim: hearsay.game.state.pool.aim,
        n: hearsay.game.state.pool.shots,
        at: hearsay.game.state.pool.balls.map((b) => [b.x, b.z]),
      }));
      if (!k) {
        await page.keyboard.down('d');
        await page.waitForTimeout(260);
        await page.keyboard.up('d');
        await page.waitForTimeout(200);
        const now = await get(() => hearsay.game.state.pool.aim);
        assert.ok(Math.abs(now - was.aim) > .01, 'the keys do not aim');
        await page.keyboard.down('a');
        await page.waitForTimeout(260);
        await page.keyboard.up('a');
        await shot('pool-aim');
      }
      await page.keyboard.down('e');
      await until(() => hearsay.game.state.pool.draw > .5, 8000).catch(() => {
        throw new Error('the cue is not drawn back');
      });
      if (!k) await shot('pool-drawn');
      /* held while you still walk round, it is drawn once you are there */ await page.keyboard.up('e');
      await until((n) => hearsay.game.state.pool.shots > n, 3000, was.n);
      struck++;
      await page.waitForTimeout(350);
      const at = await get(() => hearsay.game.state.pool.balls.map((b) => [b.x, b.z]));
      assert.ok(
        at.reduce((n, q, i) => n + Math.hypot(q[0] - was.at[i][0], q[1] - was.at[i][1]), 0) > .1,
        'no ball went anywhere',
      );
      /* the white may stop dead where it hits */ await page.keyboard.press('e');
      await page.waitForTimeout(150);
      assert.ok(await get(() => hearsay.game.state.pool.on), 'a key pressed too soon gave the frame up');
    }
    assert.ok(struck >= 1);
    const giveUp = async () => {
      const n = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'cue:quit'));
      await page.keyboard.down(String(n + 1));
      await page.waitForTimeout(1600);
      await page.keyboard.up(String(n + 1));
      await until(() => !hearsay.game.state.pool.on, 5000);
    };
    if (await get(() => hearsay.game.state.pool.on)) {
      await giveUp();
      assert.equal(await get(() => hearsay.game.state.money), 35);
    } else {
      await put(spot.x, spot.z);
      await press('cue:solo');
      await giveUp();
    }
    /* the frame may be over already: the long press is tried all the same */ await page.waitForTimeout(600);
    await shot('pool-after');
    return `${struck} shots`;
  },
);
await step('a tree between you and the camera thins out: you are seen past its trunk', async () => {
  await get(() => {
    const h = hearsay,
      s = h.game.state;
    s.t = 480 * 2 + 13 * 20;
    s.pool = null;
    Object.assign(s.player, {
      car: null,
      room: null,
      home: null,
      sitting: null,
      cargo: null,
      move: null,
      hidden: false,
      booth: null,
      lv: 0,
      x: 124.4,
      z: 134,
      a: -Math.PI / 2,
      vx: 0,
      vz: 0,
    });
    h.input.yaw = -Math.PI / 2;
    h.input.pitch = 0;
    h.view.snap = true;
  });
  await page.waitForTimeout(2500);
  /* where you stand in the picture, drawn with the trees and without them: a trunk in front of you changes most of it */
  const seen = await get(() => {
    const V = hearsay.view,
      gl = V.gl,
      g = gl.getContext(),
      W = g.drawingBufferWidth,
      H = g.drawingBufferHeight,
      w = Math.round(W * .13),
      h = Math.round(H * .4),
      trees = [];
    V.scene.traverse((o) => {
      if (o.name === 'tree') trees.push(o);
    });
    const look = (on) => {
      for (const o of trees) o.visible = on;
      V.draw(hearsay.game, 0, performance.now() / 1000);
      const px = new Uint8Array(w * h * 4);
      g.readPixels(Math.round(W * .36), Math.round(H * .15), w, h, g.RGBA, g.UNSIGNED_BYTE, px);
      return px;
    };
    const without = look(false),
      withThem = look(true);
    let n = 0;
    for (let i = 0; i < without.length; i += 4)
      if (
        Math.abs(without[i] - withThem[i]) +
          Math.abs(without[i + 1] - withThem[i + 1]) +
          Math.abs(without[i + 2] - withThem[i + 2]) >
        60
      )
        n++;
    return { trees: trees.length, share: n / (without.length / 4) };
  });
  await shot('past-a-tree');
  assert.ok(seen.trees > 5);
  assert.ok(seen.share < .06, `a tree hides ${Math.round(seen.share * 100)}% of where you are`);
  return `${(seen.share * 100).toFixed(1)}% of where you stand is hidden by it`;
});
await step('an evening at the Grand: Leo at the piano plays what you ask for with the keys, and a tip buys a word', async () => {
  const { ROOMS } = await import('../src/core/rooms.js'),
    { BESIDE } = await import('../src/core/tunes.js'),
    r = ROOMS.grand,
    d = r.door,
    put = (x, z) => get(([x, z]) => Object.assign(hearsay.game.state.player, { x, z, vx: 0, vz: 0 }), [x, z]),
    press = async (id) => {
      await until((i) => hearsay.hud.list?.some((a) => a.id === i && !a.off), 20000, id);
      const n = await get((i) => hearsay.hud.list.findIndex((a) => a.id === i), id);
      await page.keyboard.press(String(n + 1));
    };
  await get(() => {
    const s = hearsay.game.state;
    s.t = 480 * 2 + 18 * 20;
    s.money = 9;
    s.leoDay = null;
    for (const n of Object.values(s.npcs)) n.chase = 0;
  });
  for (let i = 0; i < 14; i++) {
    await put(d.x, d.z + d.out * (1.4 - .2 * i));
    await page.waitForTimeout(50);
  }
  await until(() => hearsay.game.state.player.room === 'grand', 8000);
  await put(BESIDE.x + .9, BESIDE.z + .3);
  await page.waitForTimeout(1500);
  const next = await get(() => hearsay.hud.list.find((a) => /^leo:(?!tip)/.test(a.id) && !a.off).id);
  await press(next);
  await press('leo:tip');
  await until(() => hearsay.game.state.money === 7, 5000);
  await shot('leo');
  const on = await get(() => {
    const P = hearsay.view.people,
      h = P.servers.leo;
    return {
      shown: h.p.shown,
      sat: P.seatW(h.p),
      hips: h.p.hips.getWorldPosition(h.p.hips.position.clone()).y,
      guests: hearsay.game.state.walkers.filter((w) => w.shop?.room === 'grand' && w.shop.phase === 'at').length,
    };
  });
  assert.ok(on.shown >= 0 && on.sat > .95 && on.hips > .45 && on.hips < .85, JSON.stringify(on));
  assert.ok(on.guests >= 2, 'an empty lobby');
  await get(() => {
    const u = hearsay.game.state.tune;
    u.t0 -= 60;
  });
  await until((k) => `leo:${hearsay.game.state.tune?.k}` === k, 20000, next);
  for (let i = 0; i < 16; i++) {
    await put(d.x, d.z + d.out * (-1.4 + .3 * i));
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(700);
  const left = await get(() => {
    const P = hearsay.view.people;
    return { room: hearsay.game.state.player.room ?? null, vera: P.servers.vera.p.shown, leo: P.servers.leo.p.shown };
  });
  assert.ok(left.room === null && left.vera >= 0 && left.leo >= 0, `seen from the street: ${JSON.stringify(left)}`);
  return `${on.guests} guests, then “${next.slice(4)}” as asked`;
});
await step('rides the bus with the keys: on at the stop, sat down inside, the bell, and off at the next', async () => {
  await get(() => {
    const h = hearsay,
      g = h.game,
      s = g.state,
      p = s.player,
      c = s.traffic.find((q) => q.id === 'u90');
    s.t = 480 * 2 + 12 * 20;
    s.money = 20;
    s.job = null;
    s.pool = null;
    for (const n of Object.values(s.npcs)) n.chase = 0;
    s.traffic = s.traffic.filter((q) => q === c || Math.hypot(q.x - 258, q.z - 140) > 40);
    Object.assign(c, {
      i: 5,
      j: 3,
      d: 0,
      u: 28,
      lat: 2.5,
      x: 254,
      z: 140.5,
      a: Math.PI / 2,
      v: 0,
      wreck: 0,
      damage: 0,
      route: [0],
      next: null /* the turn it had chosen where it was picked up from */,
      park: { at: 28, stay: 99, left: 1 },
    });
    Object.assign(c.bus, { leg: 4, stop: 1, open: 1, t: 0, gap: 0, shut: false });
    Object.assign(p, {
      car: null,
      room: null,
      home: null,
      sitting: null,
      cargo: null,
      move: null,
      hidden: false,
      lv: 0,
      x: 256.9,
      z: 143.4,
      a: Math.PI,
      vx: 0,
      vz: 0,
      hp: 100,
    });
    h.input.yaw = Math.PI;
  });
  const press = async (id) => {
    await until((i) => hearsay.hud.list?.some((a) => a.id === i && !a.off), 20000, id);
    const n = await get((i) => hearsay.hud.list.findIndex((a) => a.id === i), id);
    await page.keyboard.press(String(n + 1));
  };
  await press('bus:u90');
  await until(() => hearsay.game.state.player.ride?.phase === 'on', 60000);
  await pass(3);
  const r = await get(() => {
    const h = hearsay,
      V = h.view,
      me = V.people.list.at(-1),
      at = V.cars.at[V.cars.ids.indexOf('u90')],
      inv = at.M.clone().invert(),
      cam = V.camera.position.clone().applyMatrix4(inv),
      k = h.game.state.player.ride.seat,
      hip = me.hips.getWorldPosition(me.hips.position.clone()).applyMatrix4(inv);
    return { cam: cam.toArray(), hip: hip.toArray(), k, money: h.game.state.money };
  });
  await shot('bus');
  assert.equal(r.money, 19);
  assert.ok(
    Math.abs(r.cam[0]) < 1.1 && r.cam[1] > 1 && r.cam[1] < 2.6 && Math.abs(r.cam[2]) < 3.9,
    `the camera is not in the bus: ${r.cam.map((n) => n.toFixed(2))}`,
  );
  assert.ok(r.hip[1] > .95 && r.hip[1] < 1.3 && Math.abs(r.hip[0]) < 1, `not on a seat: ${r.hip.map((n) => n.toFixed(2))}`);
  await press('bus:bell');
  await until(() => !hearsay.game.state.player.ride, 200000);
  const p = await get(() => {
    const q = hearsay.game.state.player;
    return [q.x, q.z, q.hidden];
  });
  await pass(1);
  await shot('off-the-bus');
  assert.ok(Math.hypot(p[0] - 389.9, p[1] - 142.2) < 4 && !p[2], `off at ${p}`);
  return `off at the Square, seat ${r.k}`;
});
await step(
  'a puddle taken at speed soaks who stands beside it, and your umbrella opens in the rain and stays shut when you say so',
  async () => {
    await get(() => {
      const h = hearsay,
        g = h.game,
        s = g.state,
        p = s.player,
        c = g.car('van'),
        n = s.npcs.pell;
      window.dry = Object.hasOwn(g, 'weather') ? g.weather : null;
      window.rainy = { traffic: s.traffic, keeps: p.keeps, was: s.minds.pell.favour };
      s.t = 480 * 2 + 14 * 20;
      s.traffic = [];
      s.job = null;
      for (const id of ['w1', 'w2', 'w3', 'w4']) s.npcs[id].chase = 0;
      g.weather = () => ({ kind: 'rain', rain: .8, fog: 0, view: 1, wet: 1, mist: 0 });
      h.view.world.jump = true;
      Object.assign(c, { x: 95.9, z: 76, a: 0, v: 13, u: 0, w: 0, lv: 0, fuel: undefined });
      Object.assign(p, {
        car: 'van',
        x: c.x,
        z: c.z,
        hidden: false,
        room: null,
        home: null,
        sitting: null,
        move: null,
        board: null,
      });
      Object.assign(n, {
        inside: false,
        x: 98.7,
        z: 89.5,
        a: -1.57,
        path: null,
        goal: null,
        wait: 30,
        down: 0,
        sit: null,
        soakedAt: undefined,
      });
    });
    try {
      const top = await get(
        () =>
          new Promise((done) => {
            const h = hearsay,
              c = h.game.car('van'),
              W = h.view.wet;
            let most = 0,
              k = 0;
            const go = () => {
              if (c.z < 100) {
                c.v = 13;
                c.a = 0;
                c.x = 95.9;
              }
              if (c.z < 85) Object.assign(h.game.state.npcs.pell, { x: 98.7, z: 89.5, inside: false });
              /* waiting at the kerb, wherever their day takes them next */ most = Math.max(most, W.live);
              if (h.game.state.npcs.pell.soakedAt !== undefined || k++ > 400) return done(most);
              requestAnimationFrame(go);
            };
            go();
          }),
      );
      await shot('soaked');
      const r = await get(() => {
        const s = hearsay.game.state;
        return {
          wet: s.npcs.pell.soakedAt !== undefined,
          fell: window.rainy.was - s.minds.pell.favour,
          past: s.minds.pell.past.some((e) => e.what === 'soak'),
        };
      });
      assert.ok(r.wet && r.fell > 0 && r.past, JSON.stringify(r));
      await get(() => {
        const g = hearsay.game,
          p = g.state.player;
        Object.assign(g.car('van'), { v: 0 });
        Object.assign(p, {
          car: null,
          x: 101,
          z: 64,
          vx: 0,
          vz: 0,
          light: false,
          keeps: { ...(p.keeps ?? {}), umbrella: true },
          brolly: undefined,
        });
      });
      const mine = () => {
        const f = hearsay.view.people.list.at(-1);
        return !!f.thing?.visible && f.wet > .9;
      };
      await within(mine, 8);
      await shot('umbrella');
      await page.keyboard.press('KeyU');
      await until(() => hearsay.game.state.player.brolly === false, 5000);
      await within(() => !(hearsay.view.people.list.at(-1).wet > 0), 8);
      return `${top} drops in the air`;
    } finally {
      await get(() => {
        const g = hearsay.game,
          s = g.state;
        if (window.dry) g.weather = window.dry;
        else delete g.weather;
        s.traffic = window.rainy.traffic;
        s.player.keeps = window.rainy.keeps;
        s.player.brolly = undefined;
      });
    }
  },
);
await step(
  'you knock at a front door in the night, they come out on the porch to talk, and go back in when you have done',
  async () => {
    await get(() => {
      const h = hearsay,
        g = h.game,
        s = g.state,
        p = s.player;
      window.night = { npcs: structuredClone(s.npcs), t: s.t, job: s.job, was: s.minds.hesper.favour, met: [...s.met] };
      window.dry = Object.hasOwn(g, 'weather') ? g.weather : null;
      g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0, sea: .2 });
      s.t = 480 * 2 + 22.8 * 20;
      s.job = null;
      s.minds.hesper.favour = 90;
      for (const id in s.npcs)
        Object.assign(s.npcs[id], {
          inside: true,
          chase: 0,
          path: null,
          down: 0,
          riding: null,
          goal: '#bed',
          indoor: null,
          up: null,
          rap: null,
          chat: 0,
          sent: null,
        });
      Object.assign(s.npcs.hesper, { x: 63.3, z: 62.05 });
      Object.assign(p, {
        car: null,
        hidden: false,
        room: null,
        home: null,
        sitting: null,
        move: null,
        board: null,
        x: 63.3,
        z: 59.6,
        a: 0,
        vx: 0,
        vz: 0,
        h: 0,
        hp: 100,
      });
      h.view.snap = true;
    });
    try {
      await until(() => hearsay.hud.list?.[0]?.id === 'knock:hesper', 8000);
      /* on the screen, not only in the rules: E does what the screen offers */ await page.keyboard.press('KeyE');
      await until(() => {
        const n = hearsay.game.state.npcs.hesper;
        return n.up?.k === 1 && !n.inside;
      }, 15000);
      await within(() => {
        const P = hearsay.view.people,
          i = P.list.findIndex((_, k) => Math.hypot(P.last[k].x - 63.3, P.last[k].z - 62.05) < .1);
        return i >= 0 && !P.last[i].off && Math.abs(P.last[i].y - .69) < .06;
      }, 8);
      await shot('doorstep');
      await until(() => hearsay.hud.list?.[0]?.id === 'talk:hesper', 8000);
      await page.keyboard.press('KeyE');
      await until(() => hearsay.now === 'talk', 8000);
      await page.waitForTimeout(600);
      await page.keyboard.press('Escape');
      await until(() => hearsay.now === 'play', 8000);
      await until(() => hearsay.game.state.npcs.hesper.inside && !hearsay.game.state.npcs.hesper.up, 15000);
      return 'out on the porch and in again';
    } finally {
      await get(() => {
        const h = hearsay,
          g = h.game,
          s = g.state,
          N = window.night;
        if (window.dry) g.weather = window.dry;
        else delete g.weather;
        s.npcs = N.npcs;
        s.t = N.t;
        s.job = N.job;
        s.minds.hesper.favour = N.was;
        s.met = N.met;
        Object.assign(s.player, { x: 101, z: 64, vx: 0, vz: 0 });
        h.view.snap = true;
      });
    }
  },
);
await step(
  'somebody comes out of the Harbour Office by the door: it swings open, they come round the corner of the hall, and it shuts; for you it stays shut',
  async () => {
    await get(() => {
      const h = hearsay,
        g = h.game,
        s = g.state,
        p = s.player,
        n = s.npcs.crane,
        H = { x: 248, z: 262 };
      window.hallway = { npcs: structuredClone(s.npcs), t: s.t };
      window.dry = Object.hasOwn(g, 'weather') ? g.weather : null;
      g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0, sea: .2 });
      s.t = 480 * 2 + 10.1 * 20;
      for (const id in s.npcs)
        Object.assign(s.npcs[id], { inside: true, chase: 0, path: null, indoor: null, up: null, rap: null, chat: 0, sent: null });
      for (const w of s.walkers)
        if (Math.hypot(w.x - H.x, w.z - H.z) < 12) Object.assign(w, { x: w.x + 40, path: null, goal: null });
      Object.assign(p, {
        car: null,
        hidden: false,
        room: null,
        home: null,
        sitting: null,
        move: null,
        board: null,
        swim: false,
        x: H.x,
        z: H.z + .45,
        a: Math.PI,
        vx: 0,
        vz: 0,
        h: 0,
        hp: 100,
      });
      h.input.yaw = Math.PI;
      h.view.snap = true;
    });
    try {
      const leaves = () => hearsay.view.doors.list.filter((d) => d.r.id === 'customs').map((d) => d.open);
      await pass(1.5);
      const shut = await get(leaves);
      assert.ok(shut.length === 2 && shut.every((k) => k < .05), `it opened for you: ${shut}`);
      await get(() => {
        const s = hearsay.game.state,
          q = (x, z) => ({ x, z, garden: true });
        Object.assign(s.player, { x: 252.5, z: 267.5 });
        hearsay.input.yaw = Math.PI + .6;
        Object.assign(s.npcs.crane, {
          inside: false,
          x: 249.6,
          z: 260.7,
          goal: 'cafe',
          rest: 9,
          path: [q(248, 260.7), q(248, 263.5), { x: 244, z: 265.2 }],
        });
      });
      const seen = await get(
        () =>
          new Promise((done) => {
            const n = hearsay.game.state.npcs.crane,
              r = { open: 0, corner: false, sill: 9, k: 0 },
              go = () => {
                const d = hearsay.view.doors.list.filter((q) => q.r.id === 'customs'),
                  l =
                    hearsay.view.people.last[
                      hearsay.view.people.list.findIndex(
                        (_, i) =>
                          Math.hypot((hearsay.view.people.last[i]?.x ?? 0) - n.x, (hearsay.view.people.last[i]?.z ?? 0) - n.z) <
                          .3,
                      )
                    ];
                if (l && !l.off && n.x > 248.6 && n.z < 261) r.corner = true;
                if (Math.abs(n.z - 261.75) < .25) r.sill = Math.min(r.sill, Math.max(...d.map((q) => q.open)));
                r.open = Math.max(r.open, ...d.map((q) => q.open));
                if (n.z > 264.8 || r.k++ > 900) return done(r);
                requestAnimationFrame(go);
              };
            go();
          }),
      );
      await shot('hall');
      assert.ok(seen.corner, 'not drawn coming round the corner');
      assert.ok(seen.open > .8 && seen.sill > .6 && seen.sill < 9, `through a door only so far open: ${JSON.stringify(seen)}`);
      await within(() => hearsay.view.doors.list.filter((d) => d.r.id === 'customs').every((d) => d.open < .1), 12);
      return `open to ${seen.open.toFixed(2)}, ${seen.sill.toFixed(2)} as they pass`;
    } finally {
      await get(() => {
        const h = hearsay,
          g = h.game,
          s = g.state;
        if (window.dry) g.weather = window.dry;
        else delete g.weather;
        s.npcs = window.hallway.npcs;
        s.t = window.hallway.t;
        Object.assign(s.player, { x: 101, z: 64, vx: 0, vz: 0 });
        h.view.snap = true;
      });
    }
  },
);
await step('you wade in, swim out to the raft and climb onto it, and the sea is drawn where the rules have it', async () => {
  await get(() => {
    const h = hearsay,
      g = h.game,
      s = g.state,
      p = s.player;
    window.dry = Object.hasOwn(g, 'weather') ? g.weather : null;
    window.bathed = { swamAt: s.flags.swamAt };
    for (const id of ['w1', 'w2', 'w3', 'w4']) s.npcs[id].chase = 0;
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0, sea: .2 });
    s.t = 480 * 2 + 13 * 20;
    Object.assign(p, {
      car: null,
      hidden: false,
      room: null,
      home: null,
      sitting: null,
      move: null,
      board: null,
      x: 512,
      z: 304,
      a: 0,
      vx: 0,
      vz: 0,
      h: 0,
      vy: 0,
      wind: 1,
      cargo: null,
    });
    h.input.yaw = 0;
    /* straight out to the raft, whichever way you were looking before */ h.view.snap = true;
  });
  try {
    await page.keyboard.down('KeyW');
    await until(() => hearsay.game.state.player.swim, 9000);
    await within(() => (hearsay.view.people.last[hearsay.view.people.list.length - 1]?.prone ?? 0) > .8, 6);
    await shot('swimming');
    const r = await get(() => {
      const V = hearsay.view,
        P = V.people,
        i = P.list.length - 1,
        f = P.list[i],
        l = P.last[i],
        v = V.camera.position.clone();
      f.head.getWorldPosition(v);
      const head = v.y;
      f.hips.getWorldPosition(v);
      return { head, hips: v.y, eye: V.camera.position.y, prone: l.prone };
    });
    assert.ok(r.head > -1.15 && r.head < -.4, `the head at ${r.head}`);
    assert.ok(r.hips < -1 && r.hips > -1.8, `the hips at ${r.hips}`);
    assert.ok(r.eye > -1, `the camera at ${r.eye}`);
    await until(() => hearsay.hud.list?.[0]?.id === 'raft', 20000);
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyE');
    await until(
      () => !hearsay.game.state.player.swim && !hearsay.game.state.player.move && hearsay.game.state.player.h > 1,
      8000,
    );
    await shot('raft');
    return `head ${(r.head + 1.1).toFixed(2)} m above the water`;
  } finally {
    await page.keyboard.up('KeyW');
    await get(() => {
      const g = hearsay.game,
        s = g.state;
      if (window.dry) g.weather = window.dry;
      else delete g.weather;
      s.flags.swamAt = window.bathed.swamAt;
      Object.assign(s.player, { x: 101, z: 64, h: 0, vx: 0, vz: 0, vy: 0, swim: false });
      hearsay.view.snap = true;
    });
  }
});
await step('the SHOP goes dark when it shuts, on the street too, and a bicycle carries its lamps at night', async () => {
  await get(() => {
    const h = hearsay,
      g = h.game,
      s = g.state;
    window.dry = Object.hasOwn(g, 'weather') ? g.weather : null;
    g.weather = () => ({ kind: 'clear', rain: 0, fog: 0, view: 1, wet: 0, mist: 0 });
    window.kept = s.traffic;
    s.traffic = [];
    for (const id of ['w1', 'w2', 'w3', 'w4']) s.npcs[id].chase = 0;
    Object.assign(s.player, { car: null, x: 69, z: 183, vx: 0, vz: 0 });
  });
  try {
    const street = async (hour) => {
      await get((h) => {
        const g = hearsay.game;
        g.state.t = (48 + h) * 20;
      }, hour);
      await page.waitForTimeout(2500);
      return get(() => {
        const V = hearsay.view,
          i = V.world.spill(69, 176);
        return i;
      });
    };
    const open = await street(18.2);
    await shot('shop-open');
    const shut = await street(22.6);
    await shot('shop-shut');
    assert.ok(open > 60 && shut < open * .5, `the light in front: ${open} open, ${shut} shut`);
    const bike = await get(() => {
      const g = hearsay.game,
        s = g.state,
        c = s.cars.find((q) => q.kind === 'bicycle' || q.id === 'bicycle');
      Object.assign(c, { x: 92, z: 60, a: 0, v: 5, fallen: 0 });
      Object.assign(s.player, { car: c.id, x: c.x, z: c.z });
      return c.id;
    });
    assert.ok(bike);
    await within(() => hearsay.view.world.beam() > 3, 4);
    await shot('bicycle-lamp');
    return `${open} of 255 in front while open, ${shut} shut`;
  } finally {
    await get(() => {
      const g = hearsay.game,
        s = g.state;
      if (window.dry) g.weather = window.dry;
      else delete g.weather;
      s.traffic = window.kept;
      s.player.car = null;
    });
  }
});
await step('the notebook fits a narrow window, every page of it, with Close in reach', async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  try {
    await page.keyboard.press('Tab');
    await until(() => hearsay.now === 'book', 5000);
    const names = await page.locator('#tabs [role=tab]').allTextContents();
    assert.ok(names.length >= 6);
    for (const name of names) {
      await page.getByRole('tab', { name, exact: true }).click();
      const over = await get(() => {
        const b = document.querySelector('#book'),
          e = document.querySelector('#page');
        return [
          e.scrollWidth - e.clientWidth,
          b.getBoundingClientRect().right - innerWidth,
          document.querySelector('#tabs').scrollWidth - document.querySelector('#tabs').clientWidth,
        ];
      });
      assert.ok(
        over.every((n) => n <= 1),
        `${name}: ${over}`,
      );
    }
    await page.locator('#tabs .shut').click();
    await until(() => hearsay.now === 'play', 5000);
    return `${names.length} pages`;
  } finally {
    await page.setViewportSize({ width: 1920, height: 1080 });
    if (await get(() => hearsay.now === 'book')) await page.keyboard.press('Tab');
  }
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
