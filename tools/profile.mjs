// Times each part of a frame while driving. Needs the dev server. node tools/profile.mjs [seconds]
import { chromium } from 'playwright-core';
const b = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--window-size=1920,1080', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows'],
});
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto('http://localhost:5178/');
await p.waitForFunction(() => window.hearsay?.now === 'title');
const out = await p.evaluate(
  async (secs) => {
    const A = hearsay;
    A.begin(11);
    const sum = {},
      big = {};
    const wrap = (o, k, n) => {
      const f = o[k];
      o[k] = function (...a) {
        const t = performance.now(),
          r = f.apply(this, a),
          d = performance.now() - t;
        (sum[n] ??= []).push(d);
        return r;
      };
    };
    wrap(A.view, 'draw', 'draw');
    wrap(A.view.people, 'update', 'people');
    wrap(A.view.cars, 'update', 'cars');
    wrap(A.view.world, 'update', 'world');
    wrap(A.view.gl, 'render', 'gl.render');
    wrap(A.game, 'step', 'sim');
    wrap(A.hud, 'update', 'hud');
    const run = async (label, ms) => {
      for (const k in sum) sum[k] = [];
      const f = [];
      let last = performance.now(),
        end = last + ms;
      while (last < end) {
        await new Promise(requestAnimationFrame);
        const n = performance.now();
        f.push(n - last);
        last = n;
      }
      const q = (a, x) => +(a.slice().sort((m, n) => m - n)[Math.floor((a.length - 1) * x)] ?? 0).toFixed(1);
      big[label] = {
        frames: f.length,
        med: q(f, .5),
        p95: q(f, .95),
        parts: Object.fromEntries(Object.entries(sum).map(([k, a]) => [k, [a.length, q(a, .5), q(a, .95), q(a, 1)]])),
        scale: A.view.scale,
        count: A.view.people.mesh.count,
      };
    };
    await run('warm', 3000);
    A.input.held.up = 1;
    await run('foot', 4000);
    const s = A.game.state,
      v = A.game.car('van');
    Object.assign(s.player, { x: v.x, z: v.z - 2.4 });
    await run('near', 1000);
    A.game.act('car:van');
    for (let k = 0; k < 100 && !(s.player.car && !s.player.board); k++) await new Promise((r) => setTimeout(r, 100));
    await run('drive', secs * 1000);
    return big;
  },
  +(process.argv[2] ?? 6),
);
console.log(JSON.stringify(out, null, 1).replace(/\n\s{4,}/g, ' '));
await b.close();
