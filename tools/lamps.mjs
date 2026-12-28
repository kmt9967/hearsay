// Finds the dark stretches between the street lamps at the junctions and puts one lamp in each, clear of doors, drives, trees,
// kerbs with parked cars and everything else that stands there. Writes src/render/lamps-data.js; run tools/bake.mjs after it.
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';
await build({
  stdin: {
    contents:
      "export { BUILDINGS, DOORS, PARKED, PITCH, ROAD, BLOCK, NX, NZ, groundAt } from './src/core/city.js'; export { SOLIDS } from './src/core/solids.js'; export { LIST } from './src/core/homes.js'; export { LAMPS, STREET_TREES } from './src/render/town.js'; export { MIDDLE } from './src/render/lamps-data.js';",
    resolveDir: '.',
  },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  outfile: 'dist/.lamps.mjs',
  logLevel: 'error',
});
const T = await import(`file://${process.cwd().replace(/\\/g, '/')}/dist/.lamps.mjs`),
  { PITCH, ROAD, BLOCK, NX, NZ } = T,
  old = new Set(T.MIDDLE.map(String)),
  lamps = T.LAMPS.filter((l) => !old.has(String(l)));
const inside = (x, z) => T.BUILDINGS.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1),
  light = (x, z, all) =>
    all.reduce((sum, [lx, lz]) => {
      const d = Math.hypot(lx - x, lz - z);
      if (d > 22) return sum;
      for (let s = .6; s < d - .5; s += .5) if (inside(x + ((lx - x) / d) * s, z + ((lz - z) / d) * s)) return sum;
      return sum + Math.max(0, 1 - (d / 22) ** 4) / (1 + (d * d) / 16);
    }, 0);
const LOT = new Set((process.env.SKIP ?? '').split(' ')),
  doors = [...Object.values(T.DOORS), ...T.LIST.map((h) => h.door)],
  drives = T.BUILDINGS.filter((b) => b.drive).map((b) => b.drive);
const clear = (x, z) =>
  T.groundAt(x, z) > .07 &&
  !T.SOLIDS.some(
    (o) =>
      !(o.kind === 'lamp' && old.has(String([o.x, o.z]))) && Math.hypot(o.x - x, o.z - z) < 1.1 + (o.r ?? Math.max(o.w, o.d)),
  ) &&
  !doors.some((d) => Math.hypot(d.x - x, d.z - z) < 3.4) &&
  !T.STREET_TREES.some(([a, b]) => Math.hypot(a - x, b - z) < 4) &&
  !drives.some((d) => x > d.x0 - 1.2 && x < d.x1 + 1.2 && z > d.z0 - 5 && z < d.z1 + 5) &&
  !T.PARKED.some((c) => Math.hypot(c.x - x, c.z - z) < 3.4);
const out = [];
let none = 0,
  before = [],
  after = [];
for (let i = 0; i <= NX; i++)
  for (let j = 0; j <= NZ; j++)
    for (const east of [true, false]) {
      if (east ? i >= NX : j >= NZ) continue;
      const at = (u, o) => (east ? [i * PITCH + ROAD + u, j * PITCH + o] : [i * PITCH + o, j * PITCH + ROAD + u]),
        mid = [8, 12, 16, 20, 24].map((u) => at(u, 6)),
        dim = () => mid.reduce((s, [x, z]) => s + light(x, z, [...lamps, ...out]), 0) / 5;
      const was = dim();
      before.push(was);
      if (was > .14) {
        after.push(was);
        continue;
      }
      let best = null;
      for (const side of [0, 1]) {
        const b = east ? [i, side ? j : j - 1] : [side ? i : i - 1, j];
        if (LOT.has(String(b)) || b[0] < 0 || b[1] < 0 || b[0] >= NX || b[1] >= NZ) continue;
        for (let u = 9; u <= 23; u += .5) {
          const [x, z] = at(u, side ? ROAD + .35 : -.35),
            q = Math.abs(u - 16) + ((i + j) % 2 === side ? 0 : 2.5);
          if (clear(x, z) && (!best || q < best.q)) best = { q, x, z };
        }
      }
      if (best) out.push([+best.x.toFixed(2), +best.z.toFixed(2)]);
      else none++;
      after.push(dim());
    }
writeFileSync(
  'src/render/lamps-data.js',
  `// Street lamps between the junctions, made by tools/lamps.mjs: x, z.\nexport const MIDDLE = ${JSON.stringify(out)};\n`,
);
const dark = (l) => l.filter((v) => v < .1).length;
console.log({ sections: before.length, darkBefore: dark(before), darkAfter: dark(after), added: out.length, noRoom: none });
