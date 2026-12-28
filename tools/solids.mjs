// Gathers everything in town you cannot walk through, besides the houses: node tools/solids.mjs [--check].
// It builds every block in full, as the game draws it, and keeps the outline of each prop the drawing code marks with m.hold().
// Out: src/core/solids-data.js, so the rules (and the bots and tests, which have no screen) know the same obstacles you see.
// --check only says whether that file is still up to date, and fails if not.
import { readFileSync, writeFileSync } from 'node:fs';
import { cell, GARDEN_TREES, STREET_TREES } from '../src/render/town.js';
import { Mesh, Panes } from '../src/render/mesh.js';
import { NX, NZ, SHORE } from '../src/core/city.js';
import { country, northWall } from '../src/render/country.js';
import { FOREST, landAt } from '../src/core/land.js';
import { RAFT } from '../src/core/bay.js';

export function gather() {
  const out = [];
  for (let j = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++) {
      const m = new Mesh();
      m.solids = out;
      cell(m, new Panes(), i, j, false);
    }
  for (const [x, z, s] of [...GARDEN_TREES, ...STREET_TREES]) out.push({ kind: 'tree', x, z, r: .2 * s, top: 3 });
  {
    const m = new Mesh();
    m.solids = out;
    country(m, new Panes(), false);
    northWall(m);
  } // the hills: road posts, bridge, farms, lookout, the wall with its gaps
  for (const [x, z, s] of FOREST) out.push({ kind: 'tree', x, z, r: .28 * s, top: landAt(x, z) + 3 });
  const cx = 168,
    cz = SHORE - 4.6; // the quay crane stands on four legs; you walk between them
  for (const a of [-1.6, 1.6])
    for (const b of [-1.6, 1.6]) out.push({ kind: 'crane', x: cx + a, z: cz + b, a: 0, w: .32, d: .26, top: 1.9 });
  out.push({ kind: 'raft', x: RAFT.x, z: RAFT.z, a: 0, w: RAFT.w, d: RAFT.d, top: RAFT.top }); // the bathing raft; last, so that nothing else changes its number
  const n = (v) => Math.round(v * 100) / 100;
  return out.map((o) =>
    o.r !== undefined ? [o.kind, n(o.x), n(o.z), n(o.r), n(o.top)] : [o.kind, n(o.x), n(o.z), n(o.top), n(o.a), n(o.w), n(o.d)],
  );
}

const FILE = new URL('../src/core/solids-data.js', import.meta.url);
const text = (list) =>
  `// Made by tools/solids.mjs from the town's drawing code. Do not edit; run npm run build.\n// [kind, x, z, radius, top] for round things, [kind, x, z, top, turn, half width, half depth] for the rest.\nexport const SOLID_DATA = [\n${list.map((o) => JSON.stringify(o)).join(',\n')},\n];\n`;
/** Brings src/core/solids-data.js up to date. Returns true when it had to change it. */
export function refresh() {
  const want = text(gather());
  let have = '';
  try {
    have = readFileSync(FILE, 'utf8');
  } catch {
    /* first time */
  }
  if (have !== want) writeFileSync(FILE, want);
  return have !== want;
}
if (process.argv[1]?.endsWith('solids.mjs')) {
  if (process.argv.includes('--check')) {
    const want = text(gather());
    let have = '';
    try {
      have = readFileSync(FILE, 'utf8');
    } catch {
      /* none */
    }
    if (have !== want) {
      console.error('src/core/solids-data.js is out of date: run node tools/solids.mjs');
      process.exit(1);
    }
    console.log('solids up to date');
  } else console.log(refresh() ? 'solids written' : 'solids already up to date');
}
