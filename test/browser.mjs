// Plays the built game in real Chrome with real key presses, and measures frame times on this machine.
// Usage: npm run build && node test/browser.mjs [--shots]
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer(async (q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  try { const body = await readFile(`dist${p === '/' ? '/index.html' : p}`); r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'text/html' }).end(body); } catch { r.writeHead(404).end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/?seed=11`;
await mkdir('shots', { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-size=1920,1080', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(), errors = [], results = [];
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const get = (f, a) => page.evaluate(f, a), mode = () => get(() => hearsay.now), shot = (n) => page.screenshot({ path: `shots/${n}.png` });
const step = async (name, f) => { const t = Date.now(); try { const note = await f(); results.push({ name, ok: true, note }); } catch (e) { results.push({ name, ok: false, note: String(e.message).split('\n')[0] }); await shot(`failed-${results.length}`); } console.log(results.at(-1).ok ? 'ok  ' : 'FAIL', name, `${Date.now() - t}ms`, results.at(-1).note ?? ''); };
const frames = async (ms) => { await get(() => { hearsay.view.frames.length = 0; }); await page.waitForTimeout(ms); return get(() => hearsay.view.report()); };
const until = (f, ms = 30000, a) => page.waitForFunction(f, a, { timeout: ms, polling: 100 });

const perf = {};
await step('loads to the title', async () => { await page.goto(url); await until(() => window.hearsay?.now === 'title'); await page.waitForTimeout(1500); await shot('title'); });
await step('starts with the keyboard alone', async () => { await page.keyboard.press('Enter'); await page.waitForTimeout(300); await shot('intro'); await page.keyboard.press('Enter'); await until(() => hearsay.now === 'play'); });
await step('walks when W is held', async () => { const a = await get(() => hearsay.game.state.player.z); await page.keyboard.down('w'); await page.waitForTimeout(900); await page.keyboard.up('w'); assert.notEqual(await get(() => hearsay.game.state.player.z), a); });
await step('finds and talks to Odile', async () => {
  for (let i = 0; i < 6 && (await mode()) === 'play'; i++) { await page.keyboard.press('t'); await page.waitForTimeout(2500); const at = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'talk:odile')); if (at >= 0) await page.keyboard.press(String(at + 1)); await page.waitForTimeout(250); }
  assert.equal(await mode(), 'talk'); await page.waitForTimeout(400); await page.keyboard.press('1'); await page.waitForTimeout(300); await shot('talk'); await page.keyboard.press('Escape'); assert.equal(await mode(), 'play');
});
await step('opens every notebook page', async () => { for (const p of ['wire', 'jury', 'case', 'work', 'map']) { if ((await mode()) !== 'book') await page.keyboard.press('Tab'); await get((q) => { hearsay.book.page = q; hearsay.book.draw(); }, p); await page.waitForTimeout(350); await shot(`book-${p}`); const over = await get(() => document.querySelector('#page').scrollWidth - document.querySelector('#page').clientWidth); assert.ok(over < 2, `${p} is ${over}px too wide`); } await page.keyboard.press('Escape'); assert.equal(await mode(), 'play'); });
await step('takes a job from the notebook and finishes it', async () => {
  await page.keyboard.press('Tab'); await get(() => { hearsay.book.page = 'work'; hearsay.book.draw(); }); await page.locator('#page .card:not(.n)', { hasText: 'Deliver' }).first().click(); assert.equal(await mode(), 'play');
  await page.keyboard.press('t'); await until(() => hearsay.game.state.job?.stage === 'deliver' || !hearsay.auto, 240000); await page.waitForTimeout(300); if (await get(() => !hearsay.auto && !!hearsay.game.state.job)) await page.keyboard.press('t');
  await until(() => !hearsay.game.state.job, 240000); return `jobs ${await get(() => hearsay.game.state.stats.jobs)}, money ${await get(() => hearsay.game.state.money)}`;
});
await step('frame times on foot', async () => { await page.keyboard.down('w'); perf.walk = await frames(8000); await page.keyboard.up('w'); return JSON.stringify(perf.walk); });
await step('drives the van', async () => {
  await get(() => { const s = hearsay.game.state, v = hearsay.game.car('van'); Object.assign(s.player, { x: v.x, z: v.z - 2.4 }); }); await until(() => hearsay.hud.list.some((a) => a.id === 'car:van'), 15000);
  const i = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'car:van')); await page.keyboard.press(String(i + 1)); assert.equal(await get(() => hearsay.game.state.player.car), 'van');
  await page.keyboard.down('w'); await page.waitForTimeout(1200); perf.drive = await frames(6000); await page.keyboard.up('w'); await shot('drive'); return JSON.stringify(perf.drive);
});
await step('evening and night look right', async () => { await get(() => { const g = hearsay.game; g.state.player.car = null; g.state.player.x = 150; g.state.player.z = 171; g.state.t = 18.6 * 20; hearsay.input.yaw = 2.2; }); await page.waitForTimeout(1500); await shot('dusk'); await get(() => { hearsay.game.state.t = 22 * 20; }); await page.waitForTimeout(1500); perf.night = await frames(5000); await shot('night'); return JSON.stringify(perf.night); });
await step('the harbour by day', async () => { await get(() => { const g = hearsay.game; Object.assign(g.state.player, { car: null, x: 128, z: 246 }); g.state.t = 34 * 20; hearsay.input.yaw = 0.35; hearsay.input.pitch = 0.1; }); await page.waitForTimeout(1500); await shot('harbour'); await get(() => { hearsay.input.yaw = -0.9; }); await page.waitForTimeout(700); await shot('harbour2'); });
await step('Lantern Night: the town gathers and hears you', async () => {
  await get(() => { const g = hearsay.game; g.state.t = (24 + 17.4) * 20; g.state.player.hidden = true; if (!g.state.clues.length) g.state.clues.push('salvage'); while (g.hour() < 20.6) g.update(0.1, {}); g.drain(); Object.assign(g.state.player, { hidden: false, x: 88, z: 12 }); });
  const at = await get(() => { const { x, z } = hearsay.goal(); Object.assign(hearsay.game.state.player, { x, z: z - 0.4, a: 0 }); hearsay.input.yaw = 0; hearsay.input.pitch = 0.12; return { x, z }; }); await page.waitForTimeout(1500); await shot('lantern');
  const i = await get(() => hearsay.hud.list.findIndex((a) => a.id === 'speak:proof')); assert.ok(i >= 0, 'nothing to say'); await page.keyboard.press(String(i + 1)); await page.waitForTimeout(3000); await shot('speech');
  assert.equal(await get(() => hearsay.game.state.night.spoke), 'proof');
  for (const p of ['wire', 'jury', 'case', 'work', 'map', 'bell']) await get((q) => { hearsay.mode('book'); hearsay.book.page = q; hearsay.book.draw(); hearsay.mode('play'); }, p);   // every page has to open on this evening too return `${JSON.stringify(at)}`;
});
await step('wardens give chase to a fitting description', async () => {
  await get(() => { const s = hearsay.game.state, w = s.npcs.w3, p = s.player; Object.assign(w, { inside: false, x: p.x + 9, z: p.z, path: null }); s.minds.w3.beliefs.fx = { kind: 'theft', sev: 3, good: false, conf: 1, t: s.t, src: 'pell', hops: 1, who: null, coat: p.coat, paint: null }; });
  await until(() => hearsay.game.exposure().chased, 5000); await page.waitForTimeout(350); await shot('chase');
});
await step('saves, reloads and continues', async () => { await get(() => { hearsay.game.state.money = 321; delete hearsay.game.state.minds.w3.beliefs.fx; for (const w of ['w1', 'w2', 'w3', 'w4']) hearsay.game.state.npcs[w].chase = 0; hearsay.save(); }); await page.reload(); await until(() => window.hearsay?.now === 'title'); await page.getByRole('button', { name: 'Continue' }).click(); await until(() => hearsay.now === 'play'); assert.equal(await get(() => hearsay.game.state.money), 321); });
await step('continues a game saved at the wheel', async () => {
  await get(() => { const g = hearsay.game, v = g.car('van'); Object.assign(g.state.player, { x: v.x, z: v.z - 2.4, car: null }); g.act('car:van'); hearsay.save(); }); assert.equal(await get(() => hearsay.game.state.player.car), 'van');
  await page.reload(); await until(() => window.hearsay?.now === 'title'); await page.getByRole('button', { name: 'Continue' }).click(); await until(() => hearsay.now === 'play');
  const a = await get(() => [hearsay.game.state.t, hearsay.view.gl.info.render.frame]); await page.waitForTimeout(1500); const b = await get(() => [hearsay.game.state.t, hearsay.view.gl.info.render.frame]);
  assert.ok(b[1] - a[1] > 10, 'the picture froze'); assert.equal(await get(() => hearsay.game.state.player.car), 'van'); await get(() => hearsay.game.act('exit')); assert.equal(await get(() => hearsay.game.state.player.car), null);
});
await step('options: new key, big text, contrast, colours and slow town', async () => {
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Options' }).click(); await page.getByRole('button', { name: 'Keys' }).click();
  await page.getByRole('button', { name: /^Forward/ }).click(); await page.keyboard.press('i'); await shot('keys'); await page.getByRole('button', { name: 'Back', exact: true }).last().click();
  await page.getByLabel('High contrast').check(); await page.getByLabel('Colours for good and bad').selectOption('orange and blue'); await page.getByLabel('Text size').fill('1.5'); await page.getByLabel('Speed of the town').fill('0.5'); await shot('options');
  const over = await get(() => document.querySelector('#screen').scrollWidth - innerWidth); assert.ok(over < 2, `options are ${over}px too wide`);
  await page.getByRole('button', { name: 'Back', exact: true }).click(); await page.getByRole('button', { name: 'Back to town' }).click(); await until(() => hearsay.now === 'play');
  const a = await get(() => ({ z: hearsay.game.state.player.z, x: hearsay.game.state.player.x, t: hearsay.game.state.t, now: performance.now() })); await page.keyboard.down('i'); await page.waitForTimeout(2000); await page.keyboard.up('i');
  const b = await get(() => ({ z: hearsay.game.state.player.z, x: hearsay.game.state.player.x, t: hearsay.game.state.t, now: performance.now() })), pace = (b.t - a.t) / ((b.now - a.now) / 1000);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.5, 'the new key does not walk'); assert.ok(pace < 0.56, `the town ran at ${pace.toFixed(2)}`); await shot('contrast');
  await get(() => { Object.assign(hearsay.options, { keys: {}, speed: 1, text: 1, contrast: false, colours: 'red and green' }); hearsay.applyOptions(); }); return `town speed ${pace.toFixed(2)}`;
});
await step('reaches the hearing', async () => { await get(() => { hearsay.game.state.t = 84 * 20 - 1; }); await until(() => hearsay.now === 'end', 8000); await page.waitForTimeout(11000); await shot('hearing'); });
await step('no errors in the console', async () => assert.deepEqual(errors, []));
await browser.close(); server.close();
const out = { date: new Date().toISOString(), cpu: os.cpus()[0].model, memoryGB: +(os.totalmem() / 2 ** 30).toFixed(1), viewport: '1920x1080', perf, results };
await writeFile('test/browser-report.json', JSON.stringify(out, null, 1));
const bad = results.filter((r) => !r.ok).length; console.log(`${results.length - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
