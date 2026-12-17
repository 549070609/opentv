import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { resolveIsolatedDesktopHome } from '../../server/config-path.ts';
import { readPersistedDesktopPreferences } from '../src/preferences.ts';
import { checkMacUser, detach, mediaEnv, profilePaths, readRuntime, tempDirectory, verifyInstalledWindow } from './lifecycle.mjs';

async function workspace(t) {
  const dir = await tempDirectory('desktop-lifecycle-');
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

for (const [apiEnv, channel, isolated] of [
  ['prod', 'stable', undefined],
  ['prod', 'none', undefined],
  ['prod', 'test', 'prod'],
  ['test', 'none', 'test'],
  ['test', 'test', 'test'],
]) {
  test(`installed ${apiEnv} API / ${channel} channel seeds the profile read at startup`, async t => {
    const home = await workspace(t);
    const { config, runtime } = profilePaths(home, apiEnv, channel);
    const root = join(home, '.opentv');
    const profile = isolated && join(root, 'desktop-candidate', isolated);
    assert.equal(runtime, join(profile ?? root, 'runtime.json'));
    assert.equal(config, join(profile ?? home, 'config.json'));
    await mkdir(dirname(config), { recursive: true });
    await writeFile(config, JSON.stringify({ settings: { locale: 'en-US', theme: 'light' } }));
    const build = apiEnv === 'test' ? { candidate: { home: profile } } : { testChannel: channel === 'test' };
    const prefs = readPersistedDesktopPreferences({
      candidateHome: resolveIsolatedDesktopHome(build, home),
      env: { OPENTV_CONFIG_PATH: join(home, 'config.json') },
    });
    assert.deepEqual(prefs, { locale: 'en-US', theme: 'light' });
  });
}

test('temporary installs under a symlink use the sidecar’s canonical paths', async t => {
  const dir = await workspace(t);
  const target = join(dir, 'private', 'var');
  const alias = join(dir, 'var');
  await mkdir(target, { recursive: true });
  await symlink(target, alias, 'junction');
  const install = await tempDirectory('安装 测试', alias);
  assert.equal(install, await realpath(install));
  assert.ok(install.startsWith(target));
});

test('media programs get the Windows system and temp directories but no PATH lookup', () => {
  const system = { SystemRoot: 'C:\\Windows', WINDIR: 'C:\\Windows', TEMP: 'C:\\临时 files', TMP: 'D:\\tmp' };
  const env = { ...system, Path: 'system tools', OTHER: 'irrelevant' };
  assert.deepEqual(mediaEnv('home', 'win32', env), { ...system, HOME: 'home', PATH: '' });
  assert.deepEqual(mediaEnv('home', 'linux', env), { HOME: 'home', PATH: '' });
});

test('detach retries a busy mount and forces only as a last resort, surfacing failure', async () => {
  for (const failures of [0, 1, 2, 3, 4]) {
    const calls = [];
    const attempt = detach('mount', (command, args) => {
      calls.push([command, ...args]);
      if (calls.length <= failures) throw Error('busy');
    }, async () => {});
    if (failures === 4) await assert.rejects(attempt, /busy/);
    else await attempt;
    assert.deepEqual(calls, [
      ...Array(Math.min(failures + 1, 3)).fill(['hdiutil', 'detach', 'mount']),
      ...(failures >= 3 ? [['hdiutil', 'detach', '-force', 'mount']] : []),
    ]);
  }
});

test('Mac upgrade rejects an existing profile, running app or failed process lookup', async t => {
  const dir = await workspace(t);
  checkMacUser(dir, () => ({ status: 1 }));
  for (const status of [0, 2]) assert.throws(() => checkMacUser(dir, () => ({ status })));
  await mkdir(join(dir, 'Library/Application Support/OpenTV'), { recursive: true });
  assert.throws(() => checkMacUser(dir, () => ({ status: 1 })), /Existing OpenTV/);
});

test('runtime waits for a complete record from the expected sidecar', async t => {
  const dir = await workspace(t);
  const origin = 'http://127.0.0.1:34567';
  const valid = { origin, managedBy: 'desktop-sidecar', pid: 1234 };
  await Promise.all(['', '{', JSON.stringify({ ...valid, origin: 'stale' })].map(async (initial, i) => {
    const file = join(dir, i + '.json');
    if (initial) await writeFile(file, initial);
    const reading = readRuntime(file, origin);
    await writeFile(file, JSON.stringify(valid));
    assert.deepEqual(await reading, valid);
  }));
});

test('installed Windows smoke checks the protocol with only a Chromium page', async () => {
  const calls = [];
  const page = {
    getByTestId(id) { return { waitFor: async () => calls.push(id) }; },
    evaluate: async () => ({ appVersion: '1.0.0', projectsDir: 'projects' }),
  };
  const options = { version: '1.0.0', projectsDir: 'projects', windows: action => calls.push(action) };
  await verifyInstalledWindow(page, options);
  assert.deepEqual(calls, ['home-view', 'VerifyProtocol']);
  await verifyInstalledWindow(page, { ...options, isPublic: true });
  assert.deepEqual(calls, ['home-view', 'VerifyProtocol', 'home-view']);
  await assert.rejects(verifyInstalledWindow(page, {
    ...options, windows() { throw new Error('Wrong update protocol command'); },
  }), /Wrong update protocol command/);
});

test('Windows driver handles empty hives, synchronous NSIS results and staged installers', async t => {
  const file = fileURLToPath(new URL('./windows.test.ps1', import.meta.url));
  const result = spawnSync('pwsh', ['-NoProfile', '-File', file, await workspace(t)], { encoding: 'utf8', timeout: 30_000 });
  if (process.platform !== 'win32' && result.error?.code === 'ENOENT') return t.skip('PowerShell 7 unavailable');
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('packaged RSS uses native units and fails on invalid or absent samples', async () => {
  const { rssKiB } = await import('./startup.mjs');
  assert.ok(rssKiB(process.pid) > 0);
  assert.equal(rssKiB(42, 'darwin', (exe, args) => {
    assert.equal(exe, 'ps');
    assert.deepEqual(args, ['-o', 'rss=', '-p', '42']);
    return '  8192\n';
  }), 8192);
  assert.equal(rssKiB(42, 'win32', (exe, args) => {
    assert.equal(exe, 'pwsh');
    assert.match(args.at(-1), /Get-Process -Id 42.*WorkingSet64/);
    return '8388608\r\n';
  }), 8192);
  for (const sample of ['', '0', 'NaN', '123 456', '-2']) {
    assert.throws(() => rssKiB(42, 'darwin', () => sample));
  }
  assert.throws(() => rssKiB('42; exit', 'win32', () => '1024'));
});

test('packaged memory budgets sum only renderers, distinguish canvas and detach on failure', async () => {
  const { sampleMemory } = await import('./startup.mjs');
  let detached = 0;
  const session = {
    send: async () => ({ processInfo: [{ type: 'browser', id: 1 }, { type: 'renderer', id: 2 }, { type: 'renderer', id: 3 }] }),
    detach: async () => { detached++; },
  };
  const page = { context: () => ({ browser: () => ({ newBrowserCDPSession: () => session }) }) };
  const app = { page, runtime: { pid: 4 } };
  const read = id => [0, 999, 200, 312, 251][id] * 1024;
  await sampleMemory(app, 'reopen-canvas', read);
  await assert.rejects(sampleMemory(app, 'create-home', read), /sidecarMiB/);
  await assert.rejects(sampleMemory(app, 'reopen-canvas', id => read(id) + 1), /rendererMiB/);
  assert.equal(detached, 3);
});

test('shuffle is opt-in and never consumes the public smoke filter as a seed', async () => {
  const { installedTests } = await import('../scripts/installed-tests.mjs');
  const filter = ['packaged.spec.mjs'];
  assert.equal(installedTests(filter, {}).includes('--shuffle'), false);
  assert.deepEqual(installedTests(filter, { OPENTV_E2E_SHUFFLE: 'true' }).slice(-2), [...filter, '--shuffle']);
});
