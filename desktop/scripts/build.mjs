import { build } from 'esbuild';
import { access, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
await access('../web/dist/index.html');
for (const dir of ['dist', '.stage']) {
  await rm(dir, { recursive: true, force: true });
}

const common = { platform: 'node', target: 'node22', bundle: true };
for (const [name, format, ext] of [['main', 'esm', 'mjs'], ['preload', 'cjs', 'cjs']]) {
  await build({
    ...common,
    entryPoints: [`src/${name}.ts`],
    outfile: `dist/${name}.${ext}`,
    format,
    external: ['electron', 'electron-updater'],
  });
}

// Both entry points live one directory below app-server. Bundle dependencies
// outside the asar so Electron's Node runtime needs no install at first run.
await build({
  ...common,
  entryPoints: ['../server/index.ts', '../mcp/index.ts'],
  outbase: '..',
  outdir: '.stage',
  outExtension: { '.js': '.mjs' },
  format: 'esm',
  splitting: true,
  chunkNames: 'chunks/[name]-[hash]',
  // CommonJS dependencies can still require Node built-ins.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
