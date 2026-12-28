// Works out the light that never changes and saves it as a picture seen from above: public/assets/light.png.
// red: how much sky a spot on the ground sees. green: how much lamp light reaches it. blue and alpha: where that light comes from.
// Usage: node tools/bake.mjs   (run it again after changing the buildings or the lamps)
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import sharp from 'sharp';

await build({
  stdin: {
    contents:
      "export { BUILDINGS, SHORE, WIDTH } from './src/core/city.js'; export { LAMPS } from './src/render/town.js'; export { BAKED } from './src/render/materials.js';",
    resolveDir: '.',
  },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  outfile: 'dist/.bake.mjs',
  logLevel: 'error',
});
const { BUILDINGS, LAMPS, BAKED } = await import(`file://${process.cwd().replace(/\\/g, '/')}/dist/.bake.mjs`);
const W = Math.round(BAKED.w / .488),
  H = Math.round((W * BAKED.d) / BAKED.w),
  px = BAKED.w / W,
  out = Buffer.alloc(W * H * 4),
  cells = new Map(),
  S = 12;
for (const b of BUILDINGS)
  for (let x = Math.floor(b.x0 / S); x <= Math.floor(b.x1 / S); x++)
    for (let z = Math.floor(b.z0 / S); z <= Math.floor(b.z1 / S); z++) {
      const k = x * 1000 + z;
      (cells.get(k) ?? cells.set(k, []).get(k)).push(b);
    }
const roof = (x, z) => {
  for (const b of cells.get(Math.floor(x / S) * 1000 + Math.floor(z / S)) ?? [])
    if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return b.h + 1.5;
  return 0;
};
const DIRS = 20,
  t0 = Date.now();
for (let j = 0; j < H; j++)
  for (let i = 0; i < W; i++) {
    const x = BAKED.x + (i + .5) * px,
      z = BAKED.z + (j + .5) * px,
      o = (j * W + i) * 4;
    let sky = 0;
    for (let k = 0; k < DIRS; k++) {
      const a = ((k + .5) / DIRS) * 6.2832,
        dx = Math.sin(a),
        dz = Math.cos(a);
      let rise = 0;
      for (let d = .5; d < 34; d += d < 6 ? .7 : 2) {
        const h = roof(x + dx * d, z + dz * d);
        if (h / d > rise) rise = h / d;
      }
      sky += 1 / (1 + rise * rise);
    } // cosine-weighted share of sky above the roofline
    let sum = 0,
      vx = 0,
      vz = 0;
    for (const [lx, lz] of LAMPS) {
      const dx = lx - x,
        dz = lz - z,
        d = Math.hypot(dx, dz);
      if (d > 22) continue;
      let clear = true;
      for (let s = .6; s < d - .5; s += .5)
        if (roof(x + (dx / d) * s, z + (dz / d) * s)) {
          clear = false;
          break;
        }
      if (!clear) continue;
      const e = (1 / (1 + (d * d) / 16)) * Math.max(0, 1 - (d / 22) ** 4);
      sum += e;
      vx += (dx / 22) * e;
      vz += (dz / 22) * e;
    }
    /* at the edge it fades to open sky and no lamps, as the last row is what everything beyond the town gets */
    const edge = Math.min(1, (Math.min(i, W - 1 - i, j, H - 1 - j) * px) / 5);
    sum *= edge;
    const inside = roof(x, z) > 0;
    out[o] = inside ? 110 : Math.round(255 - (195 - (195 * sky) / DIRS) * edge);
    out[o + 1] = Math.round(255 * Math.sqrt(Math.min(1, sum)));
    out[o + 2] = Math.round(128 + 127 * (sum ? vx / sum : 0));
    out[o + 3] = Math.round(128 + 127 * (sum ? vz / sum : 0));
  }
// Spots inside houses take the light of the nearest spot outside, so a wall never picks up the dark of its own inside.
const done = new Uint8Array(W * H);
for (let p = 0; p < W * H; p++) done[p] = roof(BAKED.x + ((p % W) + .5) * px, BAKED.z + (Math.floor(p / W) + .5) * px) ? 0 : 1;
for (let r = 0; r < 4; r++) {
  const was = done.slice();
  for (let p = 0; p < W * H; p++)
    if (!was[p])
      for (const n of [p - 1, p + 1, p - W, p + W])
        if (was[n]) {
          out.copy(out, p * 4, n * 4, n * 4 + 4);
          done[p] = 1;
          break;
        }
}
// The picture must not be premultiplied or it would lose colour where alpha is low: a plain PNG for the tests, and a lossless WebP that keeps hidden colour for the game.
await sharp(out, { raw: { width: W, height: H, channels: 4 } })
  .webp({ lossless: true, exact: true, effort: 6 })
  .toFile('public/assets/light.webp');
writeFileSync(
  'public/assets/light.png',
  await sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toBuffer(),
);
console.log(`${W}x${H}, ${px.toFixed(2)} m a step, ${LAMPS.length} lamps, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
