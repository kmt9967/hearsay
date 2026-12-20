// Takes pictures of given spots in the built game. Usage: node tools/peek.mjs name:x:z:yaw:hour [...]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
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
    const b = await readFile(`dist${p === '/' ? '/index.html' : p}`);
    r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'text/html' }).end(b);
  } catch {
    r.writeHead(404).end();
  }
}).listen(0);
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-size=1280,720'] }),
  page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.goto(`http://localhost:${server.address().port}/?seed=11`);
await page.waitForFunction(() => window.hearsay?.now === 'title');
await page.evaluate(() => hearsay.begin());
for (const a of process.argv.slice(2)) {
  const [name, x, z, yaw, hour] = a.split(':');
  await page.evaluate(([x, z, yaw, hour]) => {
    const g = hearsay.game;
    Object.assign(g.state.player, { car: null, x, z, vx: 0, vz: 0 });
    g.state.t = hour * 20;
    hearsay.input.yaw = yaw;
    hearsay.input.pitch = 0.08;
  }, [x, z, yaw, hour].map(Number));
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `shots/${name}.png` });
}
await browser.close();
server.close();
process.exit(0);
