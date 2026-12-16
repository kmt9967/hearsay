// Makes deck/Hearsay.pdf from deck.html, and page pictures for checking. Usage: node deck/make.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const NAME = { idle: 'Does nothing', worker: 'Only does jobs', detective: 'Finds proof', press: 'Proof, then the newspaper', speaker: 'Proof, then speaks at Lantern Night', both: 'Newspaper and Lantern Night' };
const rows = (await readFile('deck/bots.txt', 'utf8')).trim().split('\n').map((line) => {
  const c = JSON.parse(line.match(/\{.*?\}/)[0]), won = (c.justice ?? 0) + (c.cleared ?? 0) + (c.scapegoat ?? 0);
  return `<span>${NAME[line.split(' ')[0]]}</span><i style="--v:${won}"></i><b>${won}</b>`;
});
await writeFile('deck/page.html', (await readFile('deck/deck.html', 'utf8')).replace('<!--BARS-->', rows.join('')));

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(pathToFileURL('deck/page.html').href);
await page.evaluate(() => document.fonts.ready);
console.log('too large:', await page.evaluate(() => [...document.querySelectorAll('section')].map((s, i) => [i + 1, s.scrollHeight, s.scrollWidth]).filter((x) => x[1] > 1080 || x[2] > 1920)));
await page.pdf({ path: 'deck/Hearsay.pdf', width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true });
const slides = await page.$$('section');
for (let i = 0; i < slides.length; i++) await slides[i].screenshot({ path: `video/still/deck${i + 1}.jpg`, quality: 80, type: 'jpeg' });
await browser.close();
