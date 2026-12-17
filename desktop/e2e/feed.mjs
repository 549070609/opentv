import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream, existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { parse } from 'yaml';
import { artifactPrefixes } from '../../scripts/release/manifest.ts';
import { compareVersions } from '../../shared/desktop-version.ts';
import { compatFeedAssetName } from '../../scripts/release/channel.ts';

export async function digest(path, algorithm, encoding) {
  const hash = createHash(algorithm);
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest(encoding);
}

export async function serveUpdate(directory, previous, {
  platform = process.platform, arch = process.arch, oldDirectory, compat = false, stableOnly = false,
} = {}) {
  const windows = platform === 'win32';
  const manifest = windows ? 'latest.yml' : 'latest-mac.yml';
  const { version, files } = parse(await readFile(join(directory, manifest), 'utf8'));
  if (stableOnly) assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.ok(compareVersions(version, previous) > 0, 'Candidate must be newer than the installed release');
  const suffix = windows ? 'win-x64-setup.exe' : 'mac-' + arch + '.zip';
  const name = (prefix, v) => prefix + '-' + v + '-' + suffix;
  const prefix = artifactPrefixes().find(p => files.some(file =>
    file.url === name(p, version) || file.url === version + '/' + name(p, version)));
  assert.ok(prefix, 'Missing update file in ' + manifest);
  const local = name(prefix, version);
  const file = files.find(f => f.url === local || f.url === version + '/' + local);
  const served = compat || compareVersions(previous, '0.1.3') <= 0 ? compatFeedAssetName(local, version, prefix) : local;
  const url = version + '/' + served;
  const payload = join(directory, local);
  const { size } = await stat(payload);
  assert.equal(size, file.size);
  const sha512 = await digest(payload, 'sha512', 'base64');
  assert.equal(sha512, file.sha512);
  const routes = new Map([['/' + url, payload], ['/' + url + '.blockmap', payload + '.blockmap']]);
  assert.ok((await stat(payload + '.blockmap')).size);
  if (oldDirectory) {
    const oldMap = artifactPrefixes().map(p => join(oldDirectory, name(p, previous) + '.blockmap')).find(existsSync);
    // electron-updater substitutes the version in both the directory and filename.
    if (oldMap) routes.set('/' + url.replaceAll(version, previous) + '.blockmap', oldMap);
  }
  const body = JSON.stringify({ version, files: [{ url, size, sha512 }], path: url, sha512 });
  const stats = { manifests: 0, ranges: 0, full: 0, maps: 0 };
  let offline = false;
  const server = createServer(async (req, res) => {
    try {
      const path = req.url.split('?')[0];
      if (req.method !== 'GET') return res.writeHead(405).end();
      if (offline) return res.writeHead(503).end();
      if (path === '/' + manifest) {
        stats.manifests++;
        return res.writeHead(200, { 'Cache-Control': 'no-store' }).end(body);
      }
      const target = routes.get(path);
      if (!target) return res.writeHead(404).end();
      const length = (await stat(target)).size;
      const range = req.headers.range;
      let start = 0, end = length - 1;
      if (range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(range);
        if (!match || +match[1] >= length || (match[2] && +match[2] < +match[1])) return res.writeHead(416).end();
        start = +match[1];
        if (match[2]) end = Math.min(end, +match[2]);
        res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + length);
      }
      if (target !== payload) stats.maps++;
      else if (range) stats.ranges++;
      else stats.full++;
      res.writeHead(range ? 206 : 200, { 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes' });
      createReadStream(target, { start, end }).on('error', () => res.destroy()).pipe(res);
    } catch { res.destroy(); }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    version, stats, url: 'http://127.0.0.1:' + server.address().port + '/',
    setOffline(value) { offline = value; },
    close() { server.close(); server.closeAllConnections(); },
  };
}
