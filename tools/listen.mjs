// Renders voices and effects to a buffer in the browser and reports loudness, so nothing clips or goes silent. Needs the dev server.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true }),
  p = await b.newPage();
await p.goto('http://localhost:5178/');
await p.waitForFunction(() => window.hearsay?.now === 'title');
console.log(
  JSON.stringify(
    await p.evaluate(async () => {
      const Real = window.AudioContext,
        out = {},
        S = hearsay.sound.constructor;
      for (const [name, f] of Object.entries({
        odile: (s) => s.voice('odile', 'There you are. I told them all you would come.'),
        dov: (s) => s.voice('dov', 'Who told you that? Was it the harbourmaster?'),
        shout: (s) => s.voice('w4', 'You there! Stand still!'),
        three: (s) => {
          s.voice('odile', 'It was the newcomer. Everyone says so.');
          s.voice('bram', 'Are you sure about that?');
          s.play('whistle');
        },
        crash: (s) => s.play('crash'),
      })) {
        const off = new OfflineAudioContext(1, 48000 * 3, 48000);
        window.AudioContext = function () {
          return off;
        };
        const s = new S({ volume: 1, music: 0 });
        s.start();
        f(s);
        const d = (await off.startRendering()).getChannelData(0);
        let peak = 0,
          sum = 0,
          n = 0;
        for (const v of d) {
          peak = Math.max(peak, Math.abs(v));
          if (Math.abs(v) > 0.002) {
            sum += v * v;
            n++;
          }
        }
        out[name] = {
          peak: +peak.toFixed(3),
          rms: +Math.sqrt(sum / Math.max(1, n)).toFixed(3),
          seconds: +(n / 48000).toFixed(2),
        };
      }
      window.AudioContext = Real;
      return out;
    }),
    null,
    1,
  ),
);
await b.close();
