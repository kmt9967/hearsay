// Bundles the game into dist/. With --serve it also watches and serves on http://localhost:5178.
import { cpSync, mkdirSync, rmSync, statSync, readdirSync } from 'node:fs';
import { context } from 'esbuild';
import { refresh } from './solids.mjs';

const serve = process.argv.includes('--serve');
if (refresh()) console.log('src/core/solids-data.js brought up to date');
if (!serve) rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('public', 'dist', { recursive: true, filter: (f) => !f.endsWith('light.png') }); // the game reads the smaller light.webp, pixel for pixel the same
cpSync('src/index.html', 'dist/index.html');
const ctx = await context({
  entryPoints: [
    { in: 'src/main.js', out: 'main' },
    { in: 'src/style.css', out: 'main' },
  ],
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: !serve,
  sourcemap: true,
  loader: { '.woff2': 'file', '.woff': 'empty' },
  assetNames: 'fonts/[name]',
  legalComments: 'linked',
  logLevel: 'info',
});
if (serve) {
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: 'dist', port: 5178 });
  console.log(`http://localhost:${port}`);
} else {
  await ctx.rebuild();
  await ctx.dispose();
  const size = (d) =>
    readdirSync(d, { withFileTypes: true }).reduce(
      (n, f) => n + (f.name.endsWith('.map') ? 0 : f.isDirectory() ? size(`${d}/${f.name}`) : statSync(`${d}/${f.name}`).size),
      0,
    );
  console.log(`dist is ${(size('dist') / 1024).toFixed(0)} KB without source maps`);
}
