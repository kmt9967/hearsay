// Holds a real conversation in installed Chrome and writes down what was said, when the sound started and what the mouth did.
// node tools/talk-check.mjs [person] -> shots/talk-*.png
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';
const [who = 'odile'] = process.argv.slice(2),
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
await page.evaluate((id) => {
  const h = hearsay,
    s = h.game.state,
    n = s.npcs[id],
    p = s.player;
  Object.assign(n, { inside: false, path: null, riding: null, x: 112, z: 178.8 });
  Object.assign(p, { x: 113.6, z: 178.8, a: -1.57, car: null });
  h.input.yaw = -1.57;
  h.view.snap = true;
  window.say = [];
  const v = h.sound.voices,
    real = v.say.bind(v);
  v.say = (who, text, o) => {
    const r = real(who, text, o);
    say.push({ who, text: r?.line ?? text, rank: o?.rank, ok: !!r, t: performance.now(), r });
    return r;
  };
}, who);
await page.waitForTimeout(1500);
await page.evaluate((id) => hearsay.act(`talk:${id}`), who);
await page.waitForTimeout(700);
console.log('mode', await page.evaluate(() => hearsay.now));
const watch = async (name) => {
  const r = await page.evaluate(async () => {
    const v = hearsay.sound.voices,
      seen = {},
      t0 = performance.now();
    while (v.live.length && performance.now() - t0 < 25000) {
      for (const s of v.live) {
        const m = v.mouth(s.id);
        if (m) (seen[s.id] ??= new Set()).add(m.shape);
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
    return {
      seconds: (performance.now() - t0) / 1000,
      shapes: Object.fromEntries(Object.entries(seen).map(([k, x]) => [k, x.size])),
    };
  });
  console.log(name, JSON.stringify(r));
};
await page.screenshot({ path: 'shots/talk-1.png' });
await watch('greeting');
for (let i = 0; i < 3; i++) {
  const t = await page.evaluate(() => document.querySelector('#talk button')?.textContent);
  if ((await page.evaluate(() => hearsay.now)) !== 'talk') break;
  await page.keyboard.press(String((i % 2) + 1));
  await page.waitForTimeout(900);
  await page.screenshot({ path: `shots/talk-${i + 2}.png` });
  await watch(`choice ${i + 1}`);
}
console.log(
  JSON.stringify(
    await page.evaluate(() => ({
      said: say.map((s) => ({
        who: s.who,
        text: s.text,
        rank: s.rank,
        ok: s.ok,
        at: Math.round(s.t),
        start: s.r?.start === Infinity ? null : s.r?.start,
        end: s.r?.end === Infinity ? null : s.r?.end,
        mime: !!s.r?.mime,
        lent: !!s.r?.lent,
      })),
      stats: hearsay.sound.voices.stats,
      ctx: hearsay.sound.ctx?.state,
    })),
    null,
    1,
  ),
);
await browser.close();
server.close();
