// Every car model from the front, the side, the back and above, standing still, steering and rolling, so wheels, doors and
// lamps can be checked by eye. Usage: node tools/inspect-cars.mjs [label] [kind,kind]   (pictures go to shots/cars-<label>/)
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';

const [label = 'now', only] = process.argv.slice(2);
const KINDS = [
  'saloon',
  'limousine',
  'van',
  'sedan',
  'wagon',
  'pickup',
  'hatch',
  'muscle',
  'scout',
  'boxtruck',
  'roadster',
  'cab',
  'cruiser',
  'ambulance',
].filter((k) => !only || only.split(',').includes(k));
// Camera offsets from the car (its own frame: x left, z ahead), and what it is doing: steer (radians), speed.
const VIEWS = [
  ['front', [0, 1.0, 6.5], 0, 0],
  ['front-low', [0, .45, 5.2], 0, 0],
  ['side', [6.5, .9, 0], 0, 0],
  ['back', [0, 1.0, -6.5], 0, 0],
  ['steer-left', [0, 2.6, 5.5], .5, 0],
  ['steer-right', [0, 2.6, 5.5], -.5, 0],
  ['rolling', [6, .8, .6], 0, 6],
];
const TYPE = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webp': 'image/webp',
};
const server = createServer(async (q, r) => {
  const p = decodeURI(new URL(q.url, 'http://x').pathname);
  try {
    const b = await readFile(`${process.env.DIST ?? 'dist'}${p === '/' ? '/index.html' : p}`);
    r.writeHead(200, { 'content-type': TYPE[extname(p === '/' ? '/index.html' : p)] ?? 'application/octet-stream' }).end(b);
  } catch {
    r.writeHead(404).end();
  }
}).listen(0);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] }),
  page = await (await browser.newContext({ viewport: { width: 1000, height: 700 } })).newPage(),
  errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => localStorage.setItem('hearsay.options', JSON.stringify({ quality: 'high', calm: true })));
await page.goto(`http://localhost:${server.address().port}/?seed=11`);
await page.waitForFunction(() => window.hearsay?.now === 'title', null, { timeout: 120000 });
await page.evaluate(() => hearsay.ready);
await page.evaluate(() => {
  hearsay.view.adapt = () => {};
  hearsay.begin(11);
  document.body.classList.add('bare');
});
await page.addStyleTag({ content: 'body.bare > *:not(canvas) { visibility: hidden !important; }' });
const dir = `shots/cars-${label}`;
await mkdir(dir, { recursive: true });
for (const kind of KINDS)
  for (const [name, eye, steer, speed] of VIEWS) {
    await page.evaluate(
      ([kind, eye, steer, speed]) => {
        const g = hearsay.game,
          s = g.state;
        s.t = 12 * 20;
        s.player.hidden = true;
        s.player.car = null;
        if (g.run) g.update = g.run;
        g.run = null;
        // one car of this kind alone on the open road by the harbour; everything else moved far off
        const X = 93,
          Z = 144,
          A = .25;
        s.cars.forEach((c, i) => {
          if (i) Object.assign(c, { x: -400 - i * 8, z: -400, v: 0 });
        });
        s.traffic.length = 0;
        const c = s.cars[0];
        Object.assign(c, { kind, x: X, z: Z, a: A, v: 0, damage: 0, dents: null, bent: null, lost: null, broke: false });
        Object.assign(s.player, { x: X + 30, z: Z + 30 });
        g.update = () => {};
        const l = () => hearsay.view.cars.at[0];
        globalThis.__l = l;
        const V = hearsay.view,
          fx = Math.sin(A),
          fz = Math.cos(A),
          lx = Math.cos(A),
          lz = -Math.sin(A);
        V.follow = function () {
          const e = [X + lx * eye[0] + fx * eye[2], eye[1], Z + lz * eye[0] + fz * eye[2]];
          this.at.set(X, 0, Z);
          this.camera.position.set(...e);
          this.camera.lookAt(X, .55, Z);
          const m = l();
          if (m) {
            m.steer = steer;
            if (speed) m.spin = (m.spin + .05) % 6.283;
          }
        };
      },
      [kind, eye, steer, speed],
    );
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${dir}/${kind}-${name}.jpg`, quality: 85, type: 'jpeg' });
  }
console.log(errors.length ? errors.join('\n') : 'no errors');
await browser.close();
server.close();
process.exit(0);
