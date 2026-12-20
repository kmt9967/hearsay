// Takes everybody's portrait in the running game, for the notebook and the talk window: npm run build && node tools/portraits.mjs
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' },
  out = 'public/assets/faces';
mkdirSync(out, { recursive: true });
const server = createServer(async (q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  try {
    r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? (p === '/' ? 'text/html' : 'application/octet-stream') }).end(
      await readFile(`dist${p === '/' ? '/index.html' : p}`),
    );
  } catch {
    r.writeHead(404).end();
  }
}).listen(0);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] }),
  page = await (await browser.newContext({ viewport: { width: 640, height: 640 } })).newPage();
page.on('pageerror', (e) => console.log(String(e.stack).slice(0, 400)));
await page.addInitScript(() => localStorage.setItem('hearsay.options', JSON.stringify({ quality: 'high', calm: true })));
await page.goto(`http://localhost:${server.address().port}/?seed=11`);
await page.waitForFunction(() => window.hearsay?.now === 'title', null, { timeout: 120000 });
const ids = await page.evaluate(() => {
  hearsay.begin(11);
  const g = hearsay.game,
    s = g.state,
    v = hearsay.view,
    real = g.weather.bind(g);
  v.adapt = () => {};
  s.t = 12 * 20;
  g.weather = () => ({ ...real(), rain: 0, fog: 0 });
  g.update = () => {};
  Object.assign(s.player, { x: 126, z: 190, hidden: true });
  for (const n of Object.values(s.npcs))
    Object.assign(n, { inside: true, riding: null, path: null, chat: 0, alarm: 0, chase: 0, down: 0 });
  v.follow = function () {
    const p = v.people.list.find((q) => q.id === globalThis.who);
    this.at.set(124, 0, 178);
    this.camera.fov = 13;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(124.7, 1.7, 181.4);
    if (!p || p.root.position.x < 100) return;
    p.root.updateMatrixWorld(true);
    const e = p.head.matrixWorld.elements,
      y = e[13] + .035;
    this.camera.position.set(e[12] + .75, y + .06, e[14] + 2.5);
    this.camera.lookAt(e[12], y, e[14]);
  };
  return Object.keys(s.npcs);
});
for (const id of ids) {
  await page.evaluate((w) => {
    const s = hearsay.game.state;
    if (globalThis.who) s.npcs[globalThis.who].inside = true;
    globalThis.who = w;
    Object.assign(s.npcs[w], { inside: false, x: 124, z: 178.9, a: .2 });
  }, id);
  await page.waitForTimeout(1300);
  await page.addStyleTag({ content: 'body > *:not(canvas) { visibility: hidden !important; }' });
  if (process.env.ASK) console.log(id, JSON.stringify(await page.evaluate(process.env.ASK)));
  await sharp(await page.screenshot())
    .resize(176, 176)
    .webp({ quality: 82, effort: 6 })
    .toFile(`${out}/${id}.webp`);
}
await browser.close();
server.close();
console.log(ids.length, 'portraits');
process.exit(0);
