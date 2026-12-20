// Development aid: node tools/shot.mjs name "js to run first" [wait ms]. Saves shots/name.png from the running dev server.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] }),
  p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('http://localhost:5178/?seed=11');
await p.waitForFunction(() => window.hearsay);
await p.evaluate(`(async()=>{ const A=hearsay, G=()=>A.game, S=()=>A.game.state; ${process.argv[3]} })()`);
await p.waitForTimeout(+(process.argv[4] ?? 1500));
await p.screenshot({ path: `shots/${process.argv[2]}.png` });
await b.close();
