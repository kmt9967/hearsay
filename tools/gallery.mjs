// The same pictures every time, so versions can be compared. Usage: node tools/gallery.mjs <label> [name,name] [quality]
// Each entry: [name, hour, rain, fog, camera x y z, look x y z, set-up run in the page].
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';

const [label = 'now', only, quality = 'high'] = process.argv.slice(2);
// People stand where we put them: id, x, z, facing.
const stand = (...list) =>
  `for (const [id, x, z, a] of ${JSON.stringify(list)}) Object.assign(s.npcs[id], { x, z, a, inside: false, riding: null, path: null, goal: null, chat: 0, alarm: 0, chase: 0, down: 0 });`;
// The player getting into car `id`, stopped `t` seconds after starting (or just riding).
const boarding = (id, t, x = 93, z = 144, a = .25) =>
  `const c = g.car('${id}'); Object.assign(c, { x: ${x}, z: ${z}, a: ${a}, v: 0 }); Object.assign(s.player, { x: c.x + Math.cos(c.a) * 2.4, z: c.z - Math.sin(c.a) * 2.4, a: 3, hidden: false, car: null }); const w = hearsay.view.people, b = Object.getPrototypeOf(w).board; w.board = function (p, i, ...r) { const l = this.last[i]; if (i === 22 && l.trip && ${t} !== 9) l.trip.t = ${t}; return b.call(this, p, i, ...r); }; setTimeout(() => { s.player.car = '${id}'; }, 700);`;
const VIEWS = [
  [
    'street-day',
    11,
    0,
    0,
    [94, 2.6, 187],
    [106, 3.2, 130],
    stand(['odile', 98.8, 178.4, 3.6], ['rook', 103.8, 170, 0], ['nell', 98.8, 166, .2]),
  ],
  ['street-evening', 18.4, 0, 0, [94, 2.6, 187], [106, 3.2, 130], ''],
  ['street-night', 22.5, 0, 0, [94, 2.6, 187], [106, 3.2, 130], ''],
  ['street-rain', 13, 1, 0, [150, 2.4, 182.5], [196, 3, 180], stand(['juno', 156, 179.4, 1.5])],
  ['street-fog', 7, 0, 1, [150, 2.4, 182.5], [196, 3, 180], ''],
  ['person-close', 12, 0, 0, [124.6, 1.75, 181.4], [124, 1.55, 178.9], stand(['odile', 124, 178.9, .25])],
  [
    'people-group',
    12,
    0,
    0,
    [118, 1.9, 184.2],
    [117.6, 1.15, 178.6],
    stand(
      ['bram', 115, 178.6, .2],
      ['mercy', 116.3, 178.8, 0],
      ['osei', 117.6, 178.6, .1],
      ['vane', 118.9, 178.8, -.1],
      ['w1', 120.2, 178.6, -.2],
      ['crane', 121.4, 178.8, -.3],
    ),
  ],
  ['lying', 12, 0, 0, [126.4, 1.7, 182], [124, .4, 178.9], stand(['dov', 124, 178.9, .25]) + `s.npcs.dov.down = 99;`],
  [
    'faces',
    12,
    0,
    0,
    [112, 1.62, 181.3],
    [112, 1.5, 178.6],
    stand(
      ['wick', 110.6, 178.6, .1],
      ['mercy', 111.3, 178.6, .1],
      ['bram', 112, 178.6, 0],
      ['nell', 112.7, 178.6, 0],
      ['rook', 113.4, 178.6, -.1],
    ),
  ],
  [
    'townsfolk',
    12,
    0,
    0,
    [112, 1.7, 185.6],
    [112, 1.05, 178.6],
    stand(
      ['odile', 107.6, 178.6, 0],
      ['wick', 108.7, 178.6, .1],
      ['pell', 109.8, 178.6, 0],
      ['dov', 110.9, 178.6, .1],
      ['sable', 112, 178.6, 0],
      ['juno', 113.1, 178.6, 0],
      ['nell', 114.2, 178.6, -.1],
      ['tansy', 115.3, 178.6, 0],
      ['rook', 116.4, 178.6, -.1],
    ),
  ],
  [
    'townsfolk-2',
    12,
    0,
    0,
    [112, 1.7, 185.6],
    [112, 1.05, 178.6],
    stand(
      ['lark', 107.6, 178.6, 0],
      ['hesper', 108.7, 178.6, .1],
      ['ivo', 109.8, 178.6, 0],
      ['marlo', 110.9, 178.6, .1],
      ['w1', 112, 178.6, 0],
      ['w2', 113.1, 178.6, 0],
      ['w3', 114.2, 178.6, -.1],
      ['w4', 115.3, 178.6, 0],
      ['vane', 116.4, 178.6, -.1],
    ),
  ],
  [
    'walking',
    15,
    0,
    0,
    null,
    null,
    `Object.assign(s.player, { car: null, x: 112, z: 178.8, a: 1.57 }); walk = true; hearsay.input.yaw = 1.2; hearsay.input.pitch = .04;`,
  ],
  [
    'talking',
    12,
    0,
    0,
    null,
    null,
    `Object.assign(s.player, { car: null, x: 124, z: 179.2, a: 0 });` +
      stand(['odile', 125.3, 180, 0]) +
      `hearsay.game.act('talk:odile'); hearsay.events();`,
  ],
  [
    'driving',
    16.5,
    0,
    0,
    null,
    null,
    `const v = g.car('van'); s.player.hidden = false; Object.assign(v, { x: 90, z: 140, a: 0, v: 9 }); s.player.car = 'van'; hearsay.input.yaw = 0; hearsay.input.pitch = .02;`,
  ],
  [
    'car-close',
    12,
    0,
    0,
    [97.6, 1.9, 149.5],
    [93.2, .9, 144.2],
    `const v = g.car('van'); Object.assign(v, { x: 93, z: 144, a: .25, v: 0 });`,
  ],
  ['board-0', 12, 0, 0, [96.9, 1.55, 146.9], [93.9, .95, 144.5], boarding('van', 0.35)],
  ['board-1', 12, 0, 0, [96.9, 1.55, 146.9], [93.9, .95, 144.5], boarding('van', 0.8)],
  ['board-2', 12, 0, 0, [96.9, 1.55, 146.9], [93.9, .95, 144.5], boarding('van', 1.05)],
  ['board-3', 12, 0, 0, [96.9, 1.55, 146.9], [93.9, .95, 144.5], boarding('van', 9)],
  ['board-4', 12, 0, 0, [96.9, 1.55, 146.9], [93.9, .95, 144.5], boarding('b', 0.35)],
  ['board-5', 12, 0, 0, [96.9, 1.55, 146.9], [93.9, .95, 144.5], boarding('b', 0.8)],
  ['board-6', 12, 0, 0, [96.9, 1.55, 146.9], [93.9, .95, 144.5], boarding('b', 9)],
  ['board-7', 12, 0, 0, [96.9, 1.55, 146.9], [93.9, .95, 144.5], boarding('c', 0.8)],
  ['board-8', 12, 0, 0, [96.9, 1.55, 146.9], [93.9, .95, 144.5], boarding('c', 9)],
  ['harbour', 16, 0, 0, [96, 4, 270], [190, 1, 290], ''],
  ['harbour-sunset', 19, 0, 0, [60, 7, 262], [200, 6, 300], ''],
  ['hill', 10, 0, 0, [134.5, 2.8, 51], [176, 6, 24], ''],
  ...[0, 1, 2, 3].map((n) => [
    `title-${n}`,
    19.2,
    0,
    0,
    null,
    null,
    `s.player.hidden = true; hearsay.options.calm = false; hearsay.view.follow = function () { this.orbit(${n * 13 + 6}); };`,
  ]),
  [
    'drive-fast',
    12,
    0,
    0,
    null,
    null,
    `const c = g.car('van'); Object.assign(c, { x: 93.5, z: 200, a: Math.PI, v: 13 }); Object.assign(s.player, { car: 'van', x: c.x, z: c.z }); hearsay.input.yaw = Math.PI; hearsay.input.pitch = .02; const u0 = g.update.bind(g); g.run = g.update; g.update = (dt) => u0(dt, { x: 0, z: -1 });`,
  ],
  ...['paper', 'drink', 'parcel'].map((h) => [
    `holding-${h}`,
    12,
    0,
    0,
    [112.2, 1.5, 180.3],
    [111.9, 1.1, 178.6],
    stand(['mercy', 111.4, 178.6, .2], ['bram', 112.4, 178.6, .2]) +
      `const PL = hearsay.view.people.constructor.prototype; PL.was ??= PL.place; PL.place = function (p, i, o, dt, now, cam, opt) { if ('${h}' !== 'none' && !opt.hide) { opt = { ...opt, want: { ['${h}' === 'parcel' ? 'hold' : '${h}']: 1 } }; PL.was.call(this, p, i, o, dt, now, cam, opt); p?.give('${h}'); } else PL.was.call(this, p, i, o, dt, now, cam, opt); };`,
  ]),
  ['quay-close', 11, 0, 0, [196, 1.9, 283], [214, .5, 289.5], ''],
  ['posters', 11, 0, 0, [104, 1.8, 222], [111, 1.7, 216], ''],
  ['shops', 13, 0, 0, [150, 1.8, 176.5], [139, 2.1, 184], stand(['mercy', 144, 178.8, .6], ['rook', 141.4, 178.4, 2])],
  ['market', 12, 0, 0, [147, 2.6, 139], [160, 1.2, 160], ''],
  ['garden', 14, 0, 0, [57.5, 2.4, 42.5], [72, 1.8, 24], ''],
  ['roofs', 17, 0, 0, [40, 42, 285], [170, 4, 120], ''],
];
const TYPE = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webp': 'image/webp',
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
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] }),
  page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage(),
  errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error' || /THREE/.test(m.text())) errors.push(m.text().slice(0, 600));
});
await page.addInitScript((q) => localStorage.setItem('hearsay.options', JSON.stringify({ quality: q, calm: true })), quality);
await page.goto(`http://localhost:${server.address().port}/?seed=11`);
await page.waitForFunction(() => window.hearsay?.now === 'title', null, { timeout: 120000 });
await page.evaluate(() => hearsay.ready);
await page.evaluate(() => {
  hearsay.view.adapt = () => {};
});
await mkdir(`shots/${label}`, { recursive: true });
const facts = {};
for (const [name, hour, rain, fog, eye, to, code] of VIEWS) {
  if (only && only !== 'all' && !only.split(',').includes(name)) continue;
  await page.evaluate(
    ([hour, rain, fog, eye, to, code]) => {
      hearsay.begin(11);
      const g = hearsay.game,
        s = g.state,
        real = g.weather.bind(g);
      s.t = hour * 20;
      g.weather = () => ({ ...real(), rain, fog });
      hearsay.view.follow = Object.getPrototypeOf(hearsay.view).follow;
      let walk = false;
      if (eye) Object.assign(s.player, { x: eye[0] - (to[0] - eye[0]) * .4, z: eye[2] - (to[2] - eye[2]) * .4, hidden: true });
      if (g.run) g.update = g.run;
      g.run = null;
      eval(code + ';globalThis.__walk = walk;');
      const up = g.update.bind(g);
      if (eye) g.update = () => {};
      else if (globalThis.__walk) g.update = (dt) => up(dt, { x: 1, z: 0 });
      if (eye)
        hearsay.view.follow = function () {
          this.at.set(to[0], 0, to[2]);
          this.camera.position.set(...eye);
          this.camera.lookAt(...to);
        };
      document.body.classList.toggle('bare', !!eye);
    },
    [hour, rain, fog, eye, to, code],
  );
  if (process.env.EVAL) await page.evaluate(process.env.EVAL);
  await page.waitForTimeout(name === 'driving' ? 900 : 2600);
  if (process.env.ASK) console.log(name, JSON.stringify(await page.evaluate(process.env.ASK)));
  if (eye) await page.addStyleTag({ content: 'body.bare > *:not(canvas) { visibility: hidden !important; }' });
  await page.screenshot({ path: `shots/${label}/${name}.jpg`, quality: 90, type: 'jpeg' });
  facts[name] = await page.evaluate(() => {
    const i = hearsay.view.gl.info.render;
    return { calls: i.calls, triangles: i.triangles };
  });
  await page.evaluate(() => {
    if (hearsay.now === 'talk') hearsay.mode('play');
  });
}
await writeFile(`shots/${label}/facts.json`, JSON.stringify(facts, null, 1));
console.log(errors.length ? [...new Set(errors)].join('\n') : 'no errors');
await browser.close();
server.close();
process.exit(0);
