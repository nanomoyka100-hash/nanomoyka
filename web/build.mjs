// Сборка фронтенда: node web/build.mjs  (нужны react, react-dom, react-icons и esbuild)
// Готовый результат лежит в public/, поэтому на Railway сборка не нужна.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const modules = process.env.NODE_MODULES || new URL('../node_modules/', import.meta.url).pathname;
const { build } = createRequire(path.join(modules, 'x.js'))('esbuild');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const out = path.join(root, 'public');
const dev = process.argv.includes('--dev');
fs.rmSync(path.join(out, 'assets'), { recursive: true, force: true });

const result = await build({
  entryPoints: [path.join(here, 'src/main.jsx')],
  outdir: path.join(out, 'assets'),
  entryNames: 'app', chunkNames: 'chunks/[name]-[hash]',
  bundle: true, splitting: true, format: 'esm', minify: !dev, sourcemap: false, target: ['es2020'], jsx: 'automatic',
  nodePaths: [modules],
  define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"' },
  legalComments: 'none', metafile: true, logLevel: 'info',
});
const size = Object.entries(result.metafile.outputs).map(([f, o]) => `${path.relative(out, f)} ${(o.bytes / 1024).toFixed(0)}KB`);
console.log(size.join('\n'));
