// Finds which feature makes the graphics chip stall: plays the same walk with one feature switched off at a time.
import { chromium } from 'playwright-core';
const secs = +(process.argv[2] ?? 60),
  only = process.argv[3]?.split(',');
const V = {
  base: () => {},
  noadapt: () => {
    hearsay.view.adapt = () => {};
  },
  noshadow: () => {
    hearsay.view.gl.shadowMap.enabled = false;
    hearsay.view.world.sun.castShadow = false;
  },
  nopeople: () => {
    hearsay.view.people.mesh.visible = false;
  },
  nohud: () => {
    document.querySelectorAll('body > *:not(canvas)').forEach((e) => {
      if (!e.querySelector?.('canvas#view')) e.style.display = 'none';
    });
  },
  nolife: () => {
    hearsay.view.scene.traverse((o) => {
      if (o.isPoints || (o.isInstancedMesh && o.count === 16)) o.visible = false;
    });
  },
  nomap: () => {
    const c = document.querySelector('#map') ?? document.querySelector('#hud canvas');
    c.remove();
    const g = c.getContext('2d');
    for (const k of ['drawImage', 'fill', 'stroke']) g[k] = () => {};
  },
  bare: () => {
    hearsay.view.scene.children.forEach((o) => {
      if (!o.isLight) o.visible = false;
    });
    document.querySelectorAll('body > *:not(canvas)').forEach((e) => {
      e.style.display = 'none';
    });
  },
  low: () => {
    hearsay.view.adapt = () => {};
    hearsay.view.scale = 0.55;
    hearsay.view.resize();
  },
};
for (const name of only ?? Object.keys(V)) {
  const f = V[name];
  const b = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: [
      '--window-size=1920,1080',
      '--disable-features=CalculateNativeWinOcclusion',
      '--disable-backgrounding-occluded-windows',
    ],
  });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('http://localhost:5178/');
  await p.waitForFunction(() => window.hearsay?.now === 'title');
  if (name === 'base')
    console.log(
      await p.evaluate(() => {
        const g = hearsay.view.gl.getContext(),
          x = g.getExtension('WEBGL_debug_renderer_info');
        return g.getParameter(x.UNMASKED_RENDERER_WEBGL);
      }),
    );
  await p.evaluate(() => {
    hearsay.begin(11);
    hearsay.input.held.up = 1;
  });
  await p.evaluate(f);
  const r = await p.evaluate(
    (s) =>
      new Promise((done) => {
        const st = [],
          fr = [],
          end = performance.now() + s * 1000;
        let last = performance.now();
        const k = (t) => {
          const ms = t - last;
          last = t;
          fr.push(ms);
          if (ms > 120) st.push(ms);
          if (t < end) requestAnimationFrame(k);
          else {
            fr.sort((a, b) => a - b);
            done({
              fps: +(fr.length / s).toFixed(0),
              stalls: st.length,
              stalledMs: Math.round(st.reduce((a, x) => a + x, 0)),
              worst: Math.round(Math.max(0, ...st)),
              scale: +hearsay.view.scale.toFixed(2),
            });
          }
        };
        requestAnimationFrame(k);
      }),
    secs,
  );
  console.log(name.padEnd(9), JSON.stringify(r));
  await b.close();
}
