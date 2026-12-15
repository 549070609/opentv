// node scripts/product-size.mjs <dist> [path to Vite's --manifest output]
// Pass an external manifest for diagnostics without adding it to the shipment.
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const [, , dir = 'packages/opentv/dist', manifestFile] = process.argv;
const sizes = new Map();
for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || extname(entry.name) === '.map') continue;
  const file = join(entry.parentPath, entry.name);
  sizes.set(relative(dir, file).split(sep).join('/'), gzipSync(readFileSync(file)).length);
}
const total = [...sizes.values()].reduce((sum, bytes) => sum + bytes, 0);
console.log(`All non-map files: ${total} gzip bytes (current od-app calculation)`);
console.table([...sizes].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([file, gzip]) => ({ file, gzip })));

if (manifestFile) {
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const files = new Set();
  function visit(key) {
    const chunk = manifest[key];
    if (!chunk) throw new Error(`Unknown Vite manifest key: ${key}`);
    if (files.has(chunk.file)) return;
    files.add(chunk.file);
    for (const css of chunk.css ?? []) files.add(css);
    for (const dependency of chunk.imports ?? []) visit(dependency);
  }
  for (const [key, chunk] of Object.entries(manifest)) {
    // Library mode with cssCodeSplit=false lists a separate style.css asset.
    if (chunk.isEntry || key === 'style.css') visit(key);
  }
  if (!files.size) throw new Error('No entry in Vite manifest');
  // check-first-load.ts uses level 9, while od-app currently uses the zlib default.
  const assets = [];
  for (const file of files) {
    if (!sizes.has(file)) throw new Error(`Missing entry asset: ${file}`);
    const contents = readFileSync(join(dir, file));
    assets.push({ file, raw: contents.length, gzip: gzipSync(contents, { level: 9 }).length });
  }
  const raw = assets.reduce((sum, asset) => sum + asset.raw, 0);
  const gzip = assets.reduce((sum, asset) => sum + asset.gzip, 0);
  console.log(`Entry + static imports and CSS: ${raw} raw / ${gzip} gzip bytes (${files.size} files)`);
  console.table(assets.sort((a, b) => b.gzip - a.gzip).slice(0, 12));

  // Guard the actual graph. A separate output file can still be eagerly imported.
  if (Object.keys(manifest).some(key => /@powerformer\/tracert\/|\/tracert-client\.ts$/.test(key))) {
    throw new Error('Mounted product must not ship the standalone tracking SDK');
  }
  for (const name of ['SettingsCenter', 'ProjectSwitcher']) {
    const chunk = Object.values(manifest).find(asset => asset.name === name);
    if (!chunk || files.has(chunk.file)) throw new Error(`Expected lazy ${name} chunk`);
  }
}
