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
console.log(`All non-map files: ${total} gzip bytes (od-app default: 102400)`);
console.table([...sizes].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([file, gzip]) => ({ file, gzip })));

if (manifestFile) {
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const files = new Set();
  function visit(key) {
    const chunk = manifest[key];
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
  let bytes = 0;
  for (const file of files) {
    if (!sizes.has(file)) throw new Error(`Missing entry asset: ${file}`);
    bytes += sizes.get(file);
  }
  console.log(`Entry + static imports and CSS: ${bytes} gzip bytes (${files.size} files)`);
}
