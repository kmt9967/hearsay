// Counts triangles and draw calls from fixed viewpoints. Exact on any machine, unlike frame times. Needs the dev server.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true }),
  p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://localhost:5178/');
await p.waitForFunction(() => window.hearsay?.now === 'title');
console.log(
  JSON.stringify(
    await p.evaluate(async () => {
      hearsay.begin(11);
      const out = {},
        v = hearsay.view;
      for (const [n, x, z, yaw] of [
        ['garden', 72, 49, 3.5],
        ['cafe', 124, 137, -.75],
        ['quay', 150, 279, 1.1],
        ['market street', 160, 138, 1.57],
        ['hill', 160, 49, 0],
      ]) {
        Object.assign(hearsay.game.state.player, { x, z });
        hearsay.input.yaw = yaw;
        await new Promise((r) => setTimeout(r, 700));
        const a = [];
        for (let k = 0; k < 2; k++) {
          await new Promise(requestAnimationFrame);
          a.push(v.gl.info.render.triangles);
        }
        out[n] = { withShadows: Math.max(...a), without: Math.min(...a), calls: v.gl.info.render.calls };
      }
      return out;
    }),
    null,
    0,
  ),
);
await b.close();
