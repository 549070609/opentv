import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { BRAND } from '../../shared/brand.ts';
import { digest, serveUpdate } from './feed.mjs';

for (const [platform, manifest, suffix] of [
  ['win32', 'latest.yml', 'win-x64-setup.exe'],
  ['darwin', 'latest-mac.yml', 'mac-arm64.zip'],
]) {
  test(platform + ' fixture validates the candidate and only serves declared files on loopback', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'desktop-feed-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const name = BRAND.artifactPrefix + '-0.2.10-' + suffix;
    const path = join(dir, name);
    await writeFile(path, '0123456789');
    await writeFile(path + '.blockmap', 'map');
    const metadata = { version: '0.2.10', files: [{ url: name, sha512: await digest(path, 'sha512', 'base64'), size: 10 }] };
    await writeFile(join(dir, manifest), JSON.stringify(metadata));
    const options = { platform, arch: 'arm64' };
    for (const previous of ['0.2.10', '0.3.0', 'bad']) await assert.rejects(serveUpdate(dir, previous, options));
    const feed = await serveUpdate(dir, '0.2.9', options);
    t.after(() => feed.close());
    assert.equal(new URL(feed.url).hostname, '127.0.0.1');
    feed.setOffline(true);
    assert.equal((await fetch(feed.url + manifest)).status, 503);
    feed.setOffline(false);
    const info = await (await fetch(feed.url + manifest + '?noCache=1')).json();
    assert.equal(info.files[0].url, '0.2.10/' + name);
    const payload = feed.url + info.files[0].url;
    assert.equal(await (await fetch(payload + '.blockmap')).text(), 'map');
    assert.equal(await (await fetch(payload)).text(), '0123456789');
    const range = await fetch(payload, { headers: { Range: 'bytes=2-4' } });
    assert.equal(range.status, 206);
    assert.equal(range.headers.get('content-range'), 'bytes 2-4/10');
    assert.equal(await range.text(), '234');
    assert.equal((await fetch(payload, { headers: { Range: 'bytes=20-' } })).status, 416);
    assert.equal((await fetch(feed.url + name)).status, 404);
    assert.equal((await fetch(payload, { method: 'POST' })).status, 405);
    assert.deepEqual(feed.stats, { manifests: 1, ranges: 1, full: 1, maps: 1 });
    await writeFile(path, '9876543210');
    await assert.rejects(serveUpdate(dir, '0.2.9', options));
    metadata.files[0].url = 'https://example.invalid/' + name;
    await writeFile(join(dir, manifest), JSON.stringify(metadata));
    await assert.rejects(serveUpdate(dir, '0.2.9', options), /Missing update file/);
  });
}

for (const [previous, version, compat, oldPrefix, served] of [
  ['0.1.1', '0.1.4', false, 'OpenDesign-TV', 'OpenDesign-TV'],
  ['0.1.2', '0.1.4', false, 'OpenDesign-TV', 'OpenDesign-TV'],
  ['0.1.3', '0.1.4', false, 'OpenDesign-TV', 'OpenDesign-TV'],
  ['0.1.3-test.3', '0.1.4-test.1', false, 'OpenDesign-TV', 'OpenDesign-TV'],
  ['0.1.4', '0.1.5', true, 'OpenTV', 'OpenDesign-TV'],
  ['0.1.5', '0.2.0', false, 'OpenTV', 'OpenTV'],
]) {
  test(`upgrade from ${previous} to ${version} serves the requested payload and both blockmap generations`, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'desktop-feed-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const name = `OpenTV-${version}-mac-arm64.zip`;
    const path = join(dir, name);
    await writeFile(path, 'payload');
    await writeFile(path + '.blockmap', 'new');
    await writeFile(join(dir, `${oldPrefix}-${previous}-mac-arm64.zip.blockmap`), 'old');
    const files = [{ url: name, size: 7, sha512: await digest(path, 'sha512', 'base64') }];
    await writeFile(join(dir, 'latest-mac.yml'), JSON.stringify({ version, files }));
    const options = { platform: 'darwin', arch: 'arm64', oldDirectory: dir, compat };
    if (version.includes('-')) await assert.rejects(serveUpdate(dir, previous, { ...options, stableOnly: true }));
    const feed = await serveUpdate(dir, previous, options);
    t.after(() => feed.close());
    const info = await (await fetch(feed.url + 'latest-mac.yml')).json();
    assert.equal(info.path, `${version}/${served}-${version}-mac-arm64.zip`);
    assert.equal(info.files[0].url, info.path);
    const url = feed.url + info.path;
    assert.equal(await (await fetch(url)).text(), 'payload');
    assert.equal(await (await fetch(url + '.blockmap')).text(), 'new');
    assert.equal(await (await fetch(url.replaceAll(version, previous) + '.blockmap')).text(), 'old');
  });
}

test('a new artifact prefix supports both the candidate and baseline blockmap', async t => {
  const previous = BRAND.artifactPrefix;
  t.after(() => { BRAND.artifactPrefix = previous; });
  BRAND.artifactPrefix = 'Example-Studio';
  const dir = await mkdtemp(join(tmpdir(), 'desktop-feed-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const name = 'Example-Studio-0.1.5-mac-arm64.zip';
  const path = join(dir, name);
  await writeFile(path, 'payload');
  await writeFile(path + '.blockmap', 'new');
  await writeFile(join(dir, 'Example-Studio-0.1.4-mac-arm64.zip.blockmap'), 'old');
  const files = [{ url: name, size: 7, sha512: await digest(path, 'sha512', 'base64') }];
  await writeFile(join(dir, 'latest-mac.yml'), JSON.stringify({ version: '0.1.5', files }));
  const feed = await serveUpdate(dir, '0.1.4', { platform: 'darwin', arch: 'arm64', oldDirectory: dir, compat: true });
  t.after(() => feed.close());
  const info = await (await fetch(feed.url + 'latest-mac.yml')).json();
  assert.equal(info.path, '0.1.5/OpenDesign-TV-0.1.5-mac-arm64.zip');
  assert.equal(await (await fetch(feed.url + info.path.replaceAll('0.1.5', '0.1.4') + '.blockmap')).text(), 'old');
});
