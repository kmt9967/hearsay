// Fetches the photographs the town is made of (Poly Haven, CC0) and packs them for the game. Usage: node tools/textures.mjs
// Each surface becomes two pictures: colour, and detail (red and green: bumps, blue: roughness, alpha: height and shade).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

// name: [Poly Haven id, brightness to bring the average to (0: leave), how much colour to keep, bump strength, roughness shift]
const FROM = {
  brick: ['brick_wall_006', .21, .55, 1, 0],
  brickOld: ['brick_wall_001', .17, .55, 1, 0],
  plaster: ['white_plaster_02', .62, .45, 1, 0],
  stone: ['concrete_block_wall', .5, .35, .9, 0],
  concrete: ['brushed_concrete', .42, .3, .8, 0],
  asphalt: ['asphalt_02', .085, .35, 1, -.05],
  cobble: ['cobblestone_pavement', .2, .6, 1.2, -.05],
  paving: ['concrete_pavers_02', .36, .35, 1, 0],
  slate: ['roof_slates_03', .16, .5, 1, -.1],
  tile: ['clay_roof_tiles_03', .2, .6, 1, 0],
  planks: ['white_planks_clean', .5, .35, 1, -.05],
  metal: ['worn_corrugated_iron', .38, .6, 1, -.1],
  grass: ['leafy_grass', .16, 1, 1, 0],
  bark: ['bark_brown_02', .2, .7, 1.2, 0],
  paint: ['painted_plaster_wall', .72, .1, .35, -.42],
  iron: ['concrete_floor_worn_001', .62, .05, .45, -.3],
};
const SIZE = 1024,
  cache = '.cache/polyhaven',
  out = 'public/assets/surface',
  agent = { headers: { 'user-agent': 'asset-packer/1.0' } };
mkdirSync(cache, { recursive: true });
mkdirSync(out, { recursive: true });
async function get(id, map) {
  const f = `${cache}/${id}_${map}.jpg`;
  if (existsSync(f)) return readFileSync(f);
  const list = `${cache}/${id}.json`;
  if (!existsSync(list)) writeFileSync(list, await (await fetch(`https://api.polyhaven.com/files/${id}`, agent)).text());
  const d = JSON.parse(readFileSync(list, 'utf8')),
    pick = d[map]?.['1k']?.jpg ?? d[map]?.['1k']?.png;
  if (!pick) return null;
  const b = Buffer.from(await (await fetch(pick.url, agent)).arrayBuffer());
  if (b.length !== pick.size) throw new Error(`${id} ${map}: wrong size`);
  writeFileSync(f, b);
  return b;
}
const raw = async (b, ch) =>
  await sharp(b)
    .resize(SIZE, SIZE)
    .toColourspace(ch === 3 ? 'srgb' : 'b-w')
    .removeAlpha()
    .raw()
    .toBuffer();
const lin = Float32Array.from({ length: 256 }, (_, v) =>
    v / 255 <= .04045 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4,
  ),
  srgb = (v) => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const list = [];
const only = process.argv[2]?.split(',');
for (const [name, [id, mean, keep, bump, shift]] of Object.entries(FROM)) {
  if (only && !only.includes(name)) continue;
  const c = await raw(await get(id, 'Diffuse'), 3),
    n = await raw(await get(id, 'nor_gl'), 3),
    r = await raw(await get(id, 'Rough'), 1),
    a = await get(id, 'AO').then((b) => b && raw(b, 1)),
    h = await raw(await get(id, 'Displacement'), 1),
    px = SIZE * SIZE;
  let sum = 0;
  for (let k = 0; k < px; k++) sum += lin[c[k * 3]] * .2126 + lin[c[k * 3 + 1]] * .7152 + lin[c[k * 3 + 2]] * .0722;
  const gain = mean ? mean / (sum / px) : 1;
  let lo = 255,
    hi = 0;
  for (let k = 0; k < px; k++) {
    lo = Math.min(lo, h[k]);
    hi = Math.max(hi, h[k]);
  }
  const C = Buffer.alloc(px * 3),
    D = Buffer.alloc(px * 4),
    flat = mean > .45 ? .55 : 1; // pale paints lose some of their own spots, so tints stay clean
  for (let k = 0; k < px; k++) {
    const p = [0, 1, 2].map((i) => lin[c[k * 3 + i]]),
      l = p[0] * .2126 + p[1] * .7152 + p[2] * .0722,
      m = (l * gain - mean) * flat + mean,
      ao = a ? .55 + (.45 * a[k]) / 255 : 1;
    for (let i = 0; i < 3; i++)
      C[k * 3 + i] = Math.max(
        0,
        Math.min(255, Math.round(srgb(Math.max(0, Math.min(1, (m + (p[i] - l) * gain * keep * flat) * ao))))),
      );
    D[k * 4] = Math.round(127.5 + (n[k * 3] - 127.5) * bump);
    D[k * 4 + 1] = Math.round(127.5 + (n[k * 3 + 1] - 127.5) * bump);
    D[k * 4 + 2] = Math.max(10, Math.min(255, Math.round(r[k] + shift * 255)));
    D[k * 4 + 3] = Math.round(((h[k] - lo) / Math.max(1, hi - lo)) * 255);
  }
  await sharp(C, { raw: { width: SIZE, height: SIZE, channels: 3 } })
    .webp({ quality: 82, effort: 6, smartSubsample: true })
    .toFile(`${out}/${name}_colour.webp`);
  await sharp(D, { raw: { width: SIZE, height: SIZE, channels: 4 } })
    .webp({ quality: 80, alphaQuality: 70, effort: 6, smartSubsample: true })
    .toFile(`${out}/${name}_detail.webp`);
  list.push(
    `| \`surface/${name}_*.webp\` | [${id}](https://polyhaven.com/a/${id}), Poly Haven | CC0 1.0 | levelled, desaturated and packed by \`tools/textures.mjs\` |`,
  );
  console.log(name, id, 'gain', gain.toFixed(2));
}
// Water: ripples that tile, summed from waves and turned into bumps.
{
  const N = 512,
    H = new Float32Array(N * N);
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let w = 0; w < 46; w++) {
    const f = 2 + Math.floor(rnd() ** 1.6 * 22),
      a = rnd() * 6.283,
      kx = Math.round(Math.cos(a) * f),
      kz = Math.round(Math.sin(a) * f),
      ph = rnd() * 6.283,
      amp = 1 / (Math.hypot(kx, kz) + 1.5);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) H[y * N + x] += (1 - Math.abs(Math.sin(((kx * x + kz * y) / N) * Math.PI + ph / 2))) * amp;
  }
  const D = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)],
        dy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
      D[(y * N + x) * 3] = Math.max(0, Math.min(255, 128 + dx * 420));
      D[(y * N + x) * 3 + 1] = Math.max(0, Math.min(255, 128 + dy * 420));
      D[(y * N + x) * 3 + 2] = 255;
    }
  await sharp(D, { raw: { width: N, height: N, channels: 3 } })
    .webp({ quality: 88 })
    .toFile(`${out}/water.webp`);
}
// Leaves: the twigs of a Poly Haven tree, with their outline as alpha.
{
  const c = await get('tree_small_02', 'leaves_diff'),
    a = await get('tree_small_02', 'leaves_alpha'),
    n = 1024,
    rgb = await sharp(c).resize(n, n).removeAlpha().raw().toBuffer(),
    al = await sharp(a).resize(n, n).toColourspace('b-w').removeAlpha().raw().toBuffer(),
    o = Buffer.alloc(n * n * 4);
  for (let k = 0; k < n * n; k++) {
    o[k * 4] = rgb[k * 3];
    o[k * 4 + 1] = rgb[k * 3 + 1];
    o[k * 4 + 2] = rgb[k * 3 + 2];
    o[k * 4 + 3] = al[k];
  }
  await sharp(o, { raw: { width: n, height: n, channels: 4 } })
    .png()
    .toFile('.cache/leaves.png');
  list.push(
    '| `leaves.webp` | leaf textures of [tree_small_02](https://polyhaven.com/a/tree_small_02), Poly Haven | CC0 1.0 | arranged into twigs by `tools/textures.mjs` |',
  );
}
writeFileSync('.cache/surfaces.md', list.join('\n'));
