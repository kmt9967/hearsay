// Puts neighbours next to each other and looks at how they talk: node tools/street-check.mjs a,b [seconds] -> shots/street-*.png
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';
const [pair = 'odile,bram', sec = '22'] = process.argv.slice(2),
  TYPE = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
  };
const server = createServer(async (q, r) => {
  const p = decodeURI(new URL(q.url, 'http://x').pathname);
  try {
    const b = await readFile(`dist${p === '/' ? '/index.html' : p}`);
    r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? (p === '/' ? 'text/html' : 'application/octet-stream') }).end(b);
  } catch {
    r.writeHead(404).end();
  }
}).listen(0);
await mkdir('shots', { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: [
    '--use-angle=d3d11',
    '--enable-gpu',
    '--window-size=1296,820',
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--mute-audio',
  ],
});
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', (e) => console.log('ERROR', String(e)));
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 200));
});
await page.addInitScript(() => localStorage.setItem('hearsay.options', JSON.stringify({ quality: 'medium' })));
await page.goto(`http://localhost:${server.address().port}/?seed=11`);
await page.waitForFunction(() => window.hearsay?.now === 'title', null, { timeout: 180000 });
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
await page.keyboard.press('Enter');
await page.waitForFunction(() => hearsay.now === 'play');
await page.evaluate(([a, b]) => {
  const h = hearsay,
    s = h.game.state,
    put = (id, x, z) => {
      const n = s.npcs[id];
      Object.assign(n, { inside: false, path: null, riding: null, moving: false, chat: 0, x, z });
      n.stay = true;
    };
  s.t = 12.5 * 20;
  put(a, 111.3, 180.2);
  put(b, 112.8, 180.4);
  Object.assign(s.player, { x: 112.1, z: 183.4, a: 3.14, car: null });
  h.input.yaw = 3.14;
  h.input.pitch = .05;
  h.view.snap = true;
  const real = h.game.update.bind(h.game);
  h.game.update = (...q) => {
    const P = [s.npcs[a], s.npcs[b]].map((n) => [n, n.x, n.z]);
    const r = real(...q);
    for (const [n, x, z] of P) Object.assign(n, { x, z, inside: false, moving: false });
    return r;
  }; // held in place for the picture
  window.said = [];
  const say = h.hud.say.bind(h.hud);
  h.hud.say = (id, text, ...o) => {
    const r = say(id, text, ...o);
    said.push([id, text, !!r]);
    return r;
  };
  h.chatter.talk = .5;
}, pair.split(','));
for (let i = 0; i < +sec / 2; i++) {
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `shots/street-${i}.png`, clip: { x: 300, y: 130, width: 680, height: 500 } });
}
console.log(
  JSON.stringify(await page.evaluate(() => said), null, 0),
  await page.evaluate(() => JSON.stringify([...hearsay.view.people.facing])),
);
console.log(JSON.stringify(await page.evaluate(() => hearsay.view.report())));
await browser.close();
server.close();
