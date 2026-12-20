// Arranges one photographed twig into four sprays of leaves: public/assets/leaves.webp. Run after tools/textures.mjs.
import sharp from 'sharp';
const twig = await sharp('.cache/leaves.png').extract({ left: 560, top: 30, width: 312, height: 660 }).png().toBuffer(),
  S = 512,
  parts = [];
let s = 11;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
for (let c = 0; c < 4; c++)
  for (let k = 0; k < 13; k++) {
    const h = Math.round(150 + rnd() * 95),
      a = (k / 13) * 360 + rnd() * 24,
      t = await sharp(twig)
        .resize({ height: h })
        .modulate({ brightness: .75 + rnd() * .5, hue: Math.round(rnd() * 26 - 18), saturation: .9 })
        .rotate(a, { background: '#0000' })
        .png()
        .toBuffer(),
      m = await sharp(t).metadata();
    const r = h * .5,
      rad = (a * Math.PI) / 180,
      x = S / 2 + Math.sin(rad) * r - m.width / 2,
      y = S / 2 - Math.cos(rad) * r - m.height / 2,
      lim = (v, w) => Math.round(Math.max(2, Math.min(S - w - 2, v)));
    parts.push({ input: t, left: (c % 2) * S + lim(x, m.width), top: (c >> 1) * S + lim(y, m.height) });
  }
// Colour spreads out under the transparent parts, so no dark line shows round the leaves in the distance.
const img = sharp(
    await sharp({ create: { width: S * 2, height: S * 2, channels: 4, background: '#0000' } })
      .composite(parts)
      .png()
      .toBuffer(),
  ),
  { data } = await img.raw().toBuffer({ resolveWithObject: true });
let r = 0,
  g = 0,
  b = 0,
  n = 0;
for (let k = 0; k < data.length; k += 4)
  if (data[k + 3] > 200) {
    r += data[k];
    g += data[k + 1];
    b += data[k + 2];
    n++;
  }
for (let k = 0; k < data.length; k += 4) {
  const a = data[k + 3] / 255;
  data[k] = data[k] * a + (r / n) * (1 - a);
  data[k + 1] = data[k + 1] * a + (g / n) * (1 - a);
  data[k + 2] = data[k + 2] * a + (b / n) * (1 - a);
}
await sharp(data, { raw: { width: S * 2, height: S * 2, channels: 4 } })
  .resize(512, 512)
  .webp({ quality: 85, alphaQuality: 90, exact: true })
  .toFile('public/assets/leaves.webp');
console.log('sprays', ((n / data.length) * 400).toFixed(0) + '% covered');
