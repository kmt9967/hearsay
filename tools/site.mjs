// Packs the finished game for the public site: only what a browser needs, no source maps, with a list of every file's checksum.
// Usage: node tools/build.mjs && node tools/site.mjs <folder>
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { join, relative } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('Say which folder to pack into.');
if (existsSync(out) && !existsSync(join(out, 'version.json')) && readdirSync(out).length)
  throw new Error(`${out} holds something else.`);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync('dist', out, { recursive: true, filter: (f) => !f.endsWith('.map') });
const edit = (f, change) => writeFileSync(join(out, f), change(readFileSync(join(out, f), 'utf8')));
for (const f of ['main.js', 'main.css']) edit(f, (t) => t.replace(/\n?(\/\/|\/\*)# sourceMappingURL=.*\s*$/, '\n'));
const sum = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
// The page asks for this build's own code, so nobody gets the new page with the old code from their browser's store.
const tag = sum(join(out, 'main.js')).slice(0, 8),
  style = sum(join(out, 'main.css')).slice(0, 8);
edit('index.html', (t) => {
  const n = t.replace('href="main.css"', `href="main.css?${style}"`).replace('src="main.js"', `src="main.js?${tag}"`);
  if (!n.includes(`main.js?${tag}`) || !n.includes(`main.css?${style}`))
    throw new Error('The page has changed; look at tools/site.mjs.');
  return n;
});
const all = (d) =>
  readdirSync(d, { withFileTypes: true })
    .flatMap((f) => (f.isDirectory() ? all(join(d, f.name)) : [join(d, f.name)]))
    .sort();
const files = Object.fromEntries(all(out).map((f) => [relative(out, f).replaceAll('\\', '/'), sum(f)])),
  bytes = all(out).reduce((n, f) => n + statSync(f).size, 0);
const build = execSync('git rev-parse --short HEAD').toString().trim(),
  dirty = execSync('git status --porcelain -- src public tools package.json').toString().trim();
if (dirty) throw new Error(`Commit first:\n${dirty}`);
writeFileSync(
  join(out, 'version.json'),
  JSON.stringify({ version: JSON.parse(readFileSync('package.json', 'utf8')).version, build, files }, null, 1) + '\n',
);
console.log(
  `${Object.keys(files).length} files, ${(bytes / 1048576).toFixed(1)} MB, largest ${(Math.max(...all(out).map((f) => statSync(f).size)) / 1048576).toFixed(1)} MB`,
);
