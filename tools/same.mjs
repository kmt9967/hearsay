// Is the published copy really made from this source? Compares two packed sites file by file, by checksum.
// Usage: node tools/build.mjs && node tools/site.mjs packed && node tools/same.mjs packed site
import { readFileSync } from 'node:fs';

const [a, b] = process.argv.slice(2).map((dir) => JSON.parse(readFileSync(`${dir}/version.json`, 'utf8')));
const names = new Set([...Object.keys(a.files), ...Object.keys(b.files)]);
const differ = [...names].filter((n) => a.files[n] !== b.files[n]);
console.log(`${names.size} files compared, ${differ.length} differ. Versions ${a.version} and ${b.version}.`);
if (differ.length || a.version !== b.version) {
  console.log(differ.slice(0, 20).join('\n'));
  process.exit(1);
}
