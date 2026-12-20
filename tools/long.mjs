// One whole game in real time in a real browser, to see whether anything grows or slows down.
// Usage: npm run build && node tools/long.mjs [minutes]     writes test/long-report.json
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';

const TYPE = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  },
  minutes = +(process.argv[2] ?? 30);
const server = createServer(async (q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  try {
    const b = await readFile(`dist${p === '/' ? '/index.html' : p}`);
    r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'text/html' }).end(b);
  } catch {
    r.writeHead(404).end();
  }
}).listen(0);
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: [
    '--window-size=1600,900',
    '--enable-precise-memory-info',
    '--js-flags=--expose-gc',
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
  ],
});
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage(),
  errors = [],
  rows = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
await page.goto(`http://localhost:${server.address().port}/?seed=23`);
await page.waitForFunction(() => window.hearsay?.now === 'title');
await page.evaluate(() => hearsay.begin());

// A simple player: takes a job, walks to it, opens the notebook now and then, talks to whoever is near.
const play = () =>
  page.evaluate(() => {
    const a = window.hearsay,
      s = a.game.state;
    window.turn = (window.turn ?? 0) + 1;
    if (a.now === 'talk') return a.mode('play');
    if (a.now === 'book') return a.mode('play');
    if (a.now !== 'play') return a.now;
    if (!s.job) {
      const j = s.offers.find((q) => q.kind !== 'fare' && q.kind !== 'quiet' && q.kind !== 'motor');
      if (j) a.game.jobs.accept(j.id);
      else a.game.jobs.refresh();
    }
    if (window.turn % 9 === 0) a.mode('book', ['wire', 'jury', 'case', 'work', 'map', 'bell'][(window.turn / 9) % 6]);
    else if (window.turn % 5 === 0) {
      const i = a.hud.list?.findIndex((q) => q.id?.startsWith('talk:') && !q.off);
      if (i >= 0) a.hud.use(i);
    } else a.auto ??= {};
    return a.now;
  });
const look = () =>
  page.evaluate(() => {
    window.gc?.();
    const a = window.hearsay,
      r = a.view.report(),
      i = a.view.gl.info.memory;
    a.view.frames.length = 0;
    return {
      day: a.game.day(),
      hour: +a.game.hour().toFixed(1),
      median: r.median,
      p95: r.p95,
      scale: r.scale,
      heapMB: +(performance.memory.usedJSHeapSize / 2 ** 20).toFixed(1),
      dom: document.querySelectorAll('*').length,
      geometries: i.geometries,
      textures: i.textures,
      saveKB: +(a.game.save().length / 1024).toFixed(0),
      jobs: a.game.state.stats.jobs,
      now: a.now,
    };
  });
const t0 = Date.now();
let next = 60e3;
while (Date.now() - t0 < minutes * 60e3) {
  const now = await play();
  await page.waitForTimeout(2500);
  if (Date.now() - t0 > next || now === 'end') {
    next += 60e3;
    const row = { minute: +((Date.now() - t0) / 60e3).toFixed(1), ...(await look()) };
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  if (now === 'end') break;
}
await browser.close();
server.close();
await writeFile('test/long-report.json', JSON.stringify({ date: new Date().toISOString(), errors, rows }, null, 1));
console.log(errors.length, 'errors', errors.slice(0, 3));
process.exit(errors.length ? 1 : 0);
