// Close-up pictures of one face in every mouth shape and several moods: node tools/face-check.mjs [person] -> shots/face-<person>.png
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
await page.addInitScript(() => localStorage.setItem('hearsay.options', JSON.stringify({ quality: 'high' })));
await page.goto(`http://localhost:${server.address().port}/?seed=11`);
await page.waitForFunction(() => window.hearsay?.now === 'title', null, { timeout: 180000 });
await page.evaluate(() => hearsay.begin(11));
await page.waitForTimeout(1500);
const urls = await page.evaluate(async (id) => {
  const h = hearsay,
    s = h.game.state,
    n = s.npcs[id],
    p = s.player,
    V = h.sound.voices;
  h.mode('pause');
  document.querySelector('#screen').hidden = true;
  Object.assign(n, { inside: false, path: null, riding: null, x: 112, z: 178.8, a: 1.2 });
  Object.assign(p, { x: 118, z: 178.8 });
  s.t = 10 * 20;
  let now = null;
  V.mouth = (q) => (q === id ? now : null);
  ((L = h.view.people.last), (cam = h.view.camera));
  h.view.follow = () => {
    const i = L.findIndex((l) => Math.hypot(l.x - n.x, l.z - n.z) < .5);
    if (i < 0 || !h.view.people.list[i]) {
      cam.position.set(n.x + 1, 1.6, n.z + 1);
      cam.lookAt(n.x, 1.6, n.z);
      cam.updateMatrixWorld(true);
      return;
    }
    const l = L[i],
      H = h.view.people.list[i].head,
      v = cam.position.clone();
    H.getWorldPosition(v);
    cam.position.set(v.x + Math.sin(l.a + .35) * .95, v.y + .07, v.z + Math.cos(l.a + .35) * .95);
    cam.lookAt(v.x, v.y + .05, v.z);
    cam.fov = 17;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  };
  const out = [],
    raf = (k) =>
      new Promise((r) => {
        const f = () => (k-- ? requestAnimationFrame(f) : r());
        f();
      });
  const cells = [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((shape) => [`mouth ${shape}`, { shape, feel: 'plain' }]),
    ...['angry', 'glad', 'afraid', 'sad'].map((feel) => [feel, { shape: 0, feel }]),
  ];
  await raf(40);
  for (const [name, m] of cells) {
    now = m;
    await raf(45);
    h.view.draw(h.game, .001, performance.now() / 1000);
    out.push([name, h.view.gl.domElement.toDataURL('image/jpeg', .9)]);
  }
  return out;
}, who);
await page.setContent(
  `<body style="margin:0;background:#111;color:#fff;font:14px sans-serif;display:grid;grid-template-columns:repeat(4,320px)">${urls.map(([n, u]) => `<div style="width:320px;height:240px;overflow:hidden;position:relative"><img src="${u}" style="height:240px;margin-left:-53px"><b style="position:absolute;left:6px;top:4px">${n}</b></div>`).join('')}`,
);
await page.waitForTimeout(400);
await page.screenshot({ path: `shots/face-${who}.png` });
await browser.close();
server.close();
