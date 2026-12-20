// Is a pause the game's fault? Runs the game and an almost empty page side by side in separate browsers and compares when each one stalls.
import { chromium } from 'playwright-core';
const secs = +(process.argv[2] ?? 240),
  args = (x) => [
    `--window-size=940,800`,
    `--window-position=${x},20`,
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
  ];
const open = async (x, url, html) => {
  const b = await chromium.launch({ channel: 'chrome', headless: false, args: args(x) }),
    p = await b.newPage({ viewport: { width: 900, height: 640 } });
  if (url) await p.goto(url);
  else await p.setContent(html);
  return [b, p];
};
const [gb, game] = await open(0, 'http://localhost:5178/'),
  [eb, empty] = await open(960, null, '<body style="background:#123"><p id=a style="color:#fff">empty</p>');
await game.waitForFunction(() => window.hearsay?.now === 'title');
await game.evaluate(() => {
  hearsay.begin(11);
  hearsay.input.held.up = 1;
  const v = hearsay.view,
    d = v.draw;
  window.js = 0;
  v.draw = function (...a) {
    const t = performance.now();
    d.apply(this, a);
    window.js = performance.now() - t;
  };
});
const watch = (s) =>
  new Promise((done) => {
    const out = [],
      end = performance.now() + s * 1000;
    let last = performance.now(),
      n = 0;
    const f = (t) => {
      const ms = t - last;
      last = t;
      n++;
      if (ms > 120) out.push([Date.now(), Math.round(ms), Math.round(window.js ?? 0), document.hasFocus() ? 1 : 0]);
      if (t < end) requestAnimationFrame(f);
      else done({ n, out });
    };
    requestAnimationFrame(f);
  });
const [g, e] = await Promise.all([game.evaluate(watch, secs), empty.evaluate(watch, secs)]);
const sum = (l) => l.reduce((n, x) => n + x[1], 0),
  near = (a, l) => l.some((b) => Math.abs(a[0] - b[0]) < 700);
console.log(
  JSON.stringify(
    {
      seconds: secs,
      game: {
        frames: g.n,
        stalls: g.out.length,
        stalledMs: sum(g.out),
        worst: Math.max(0, ...g.out.map((x) => x[1])),
        drawWorstInStall: Math.max(0, ...g.out.map((x) => x[2])),
      },
      empty: { frames: e.n, stalls: e.out.length, stalledMs: sum(e.out) },
      gameStallsSharedWithEmptyPage: g.out.filter((x) => near(x, e.out)).length,
    },
    null,
    1,
  ),
);
console.log(
  'first stalls (time, ms, ms spent drawing, focus):',
  JSON.stringify(g.out.slice(0, 8).map((x) => [new Date(x[0]).toISOString().slice(11, 19), ...x.slice(1)])),
  JSON.stringify(e.out.slice(0, 8).map((x) => [new Date(x[0]).toISOString().slice(11, 19), x[1]])),
);
await gb.close();
await eb.close();
