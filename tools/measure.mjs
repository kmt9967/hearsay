// Frame times at the real drawing size, for each quality setting: node tools/measure.mjs [quality,quality] [seconds]
// Chrome on Windows sometimes hands out frames only every 100 to 900 ms for a while, on an empty page too. A run with such a
// stall is repeated, up to five times, and the output says so.
// Drives the same walk and drive through town in installed Chrome, first with the resolution held, then letting it adapt.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';
const [only = 'low,medium,high,ultra', secs = '12'] = process.argv.slice(2),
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
    r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? (p === '/' ? 'text/html' : 'application/octet-stream') }).end(
      await readFile(`dist${p === '/' ? '/index.html' : p}`),
    );
  } catch {
    r.writeHead(404).end();
  }
}).listen(0);
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: [
    '--use-angle=d3d11',
    '--enable-gpu',
    '--window-size=1616,1000',
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
});
for (const quality of only.split(',')) {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  await page.addInitScript((q) => localStorage.setItem('hearsay.options', JSON.stringify({ quality: q, calm: false })), quality);
  const t0 = Date.now();
  await page.goto(`http://localhost:${server.address().port}/?seed=11`);
  await page.waitForFunction(() => window.hearsay?.now === 'title', null, { timeout: 180000 });
  const load = Date.now() - t0;
  const gpu = await page.evaluate(() => {
    const c = hearsay.view.gl.getContext(),
      e = c.getExtension('WEBGL_debug_renderer_info');
    return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?';
  });
  for (const fixed of [true, false]) {
    const r = await page.evaluate(
      async ([fixed, secs]) => {
        const h = hearsay,
          v = h.view;
        if (h.now !== 'play') h.begin(11);
        v.real ??= v.adapt;
        v.adapt = fixed
          ? function (ms) {
              this.frames.push(ms);
            }
          : v.real;
        v.scale = 1;
        v.resize();
        const out = {};
        for (const [name, set] of [
          ['walk', { car: null, x: 112, z: 178.8, a: 1.57 }],
          ['market', { car: null, x: 150, z: 141, a: .6 }],
          ['drive', { car: 'van' }],
        ]) {
          const s = h.game.state;
          Object.assign(s.player, set);
          if (set.car) Object.assign(h.game.car('van'), { x: 93.5, z: 60, a: 0, v: 6 });
          h.input.yaw = set.a ?? 0;
          v.snap = true;
          const g = h.game;
          g.real ??= g.update.bind(g);
          g.update = (dt, i) =>
            g.real(dt, set.car ? { ...i, x: 0, z: 1, gas: 1 } : { ...i, x: Math.sin(set.a), z: Math.cos(set.a) });
          await new Promise((f) => setTimeout(f, 2500));
          let tries = 0;
          do {
            tries++;
            v.frames.length = 0;
            await new Promise((f) => setTimeout(f, secs * 1000));
          } while (v.frames.filter((ms) => ms > 250).length && tries < 5);
          out[name] = { ...v.report(), tries, stalls: v.frames.filter((ms) => ms > 250).length };
        }
        return out;
      },
      [fixed, +secs],
    );
    for (const [k, f] of Object.entries(r))
      console.log(
        `${quality} ${fixed ? 'held' : 'adapting'} ${k}: ${f.width}x${f.height}, average ${f.average} fps, median ${f.median} ms, p95 ${f.p95}, p99 ${f.p99}, calls ${f.calls}, triangles ${f.triangles}${f.tries > 1 ? `, try ${f.tries}` : ''}${f.stalls ? `, ${f.stalls} STALLS` : ''}`,
      );
  }
  const mem = await page.evaluate(() => ({
    heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6),
    textures: hearsay.view.gl.info.memory.textures,
    geometries: hearsay.view.gl.info.memory.geometries,
  }));
  console.log(
    `${quality}: ready after ${load} ms, heap ${mem.heap} MB, ${mem.textures} textures, ${mem.geometries} geometries, ${gpu}`,
  );
  await page.context().close();
}
await browser.close();
server.close();
