import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkMacUser, detach, mediaEnv, readRuntime, tempDirectory, verifyInstalledWindow } from './lifecycle.mjs';

async function workspace(t) {
  const dir = await tempDirectory('desktop-lifecycle-');
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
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

test('installed upgrade uses Chromium for both launches and never needs a main-process debugger', async () => {
  const source = await readFile(new URL('./upgrade.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /_electron|app\.evaluate|firstWindow|--inspect/);
  assert.match(source, /app = await launchPackaged\([\s\S]*?feed\.args[\s\S]*?app = await launchPackaged\(options\)/);
});

test('normal quit allows the native updater to finish before CDP cleanup', async () => {
  const source = await readFile(new URL('./upgrade.mjs', import.meta.url), 'utf8');
  // Squirrel verification alone can take 120 seconds on quit. The generic
  // launcher's 20-second close deadline would kill a healthy installation.
  assert.match(source, /windowAction\('Close', before\.pid\)[\s\S]*waitForUpgradeExit\(child, 180_000\)[\s\S]*await app\.close\(\)/);
});

test('native exit rejects crashes and signals immediately, including an already dead child', async () => {
  const { waitForUpgradeExit } = await import('./upgrade-driver.mjs');
  const child = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null });
  const pending = waitForUpgradeExit(child, 500);
  child.emit('exit', 7, null);
  await assert.rejects(pending, /exit code 7/);
  child.signalCode = 'SIGTERM';
  await assert.rejects(waitForUpgradeExit(child, 500), /SIGTERM/);
  child.signalCode = null;
  await assert.rejects(waitForUpgradeExit(child, 5), /timed out/i);
  assert.equal(child.listenerCount('exit'), 0);
  child.exitCode = 0;
  await waitForUpgradeExit(child, 500);
});

for (const previous of ['0.1.0', '0.1.2', '0.1.3', '0.1.10']) {
  test(previous + ' stages via the renderer, chooses Later and uses the available restart UI', async () => {
    const { stageUpdate } = await import('./upgrade-driver.mjs');
    const actions = [];
    const page = {
      async evaluate(fn) {
        assert.match(String(fn), /window\.__OPENTV_DESKTOP__\.checkForUpdates/);
        actions.push('check');
      },
      getByTestId(id) {
        assert.equal(id, 'update-ready-restart');
        return { async click() { actions.push(id); } };
      },
    };
    const feed = {
      version: '0.1.4', offlineChecks: 1, stats: { manifests: 1, full: 1, ranges: 0 },
      setOffline(value) { assert.equal(value, false); actions.push('online'); },
    };
    const confirm = 'Restart to install OpenDesign TV 0.1.4?';
    const dialog = async (message, button) => actions.push([message, button]);
    const restart = await stageUpdate(page, previous, feed, dialog);
    assert.deepEqual(actions.splice(0), [
      'check', ['OpenDesign TV could not check for updates', 'OK'], 'online', 'check', [confirm, 'Later'],
    ]);
    await restart();
    assert.deepEqual(actions, ['0.1.0', '0.1.2'].includes(previous) ? ['check', [confirm, 'Restart now']] : ['update-ready-restart']);
    feed.offlineChecks = 0;
    await assert.rejects(stageUpdate(page, previous, feed, dialog), /offline/i);
    feed.offlineChecks = 1;
    feed.requireRanges = true;
    await assert.rejects(stageUpdate(page, previous, feed, dialog), /differential/);
    feed.stats.ranges = 1;
    await assert.rejects(stageUpdate(page, previous, feed, dialog), /differential/);
    feed.stats.ranges = 0;
    feed.stats.full = 0;
    await assert.rejects(stageUpdate(page, previous, feed, dialog), /payload transfer/);
  });
}

test('quit verifies the staged NSIS payload against the candidate, including paths with spaces', async t => {
  const { stagedInstaller } = await import('./upgrade-driver.mjs');
  const { digest } = await import('./feed.mjs');
  const root = await workspace(t);
  const local = join(root, '安装 测试');
  const pending = join(local, '@opentvdesktop-updater', 'pending');
  const name = 'OpenDesign-TV-0.1.4-win-x64-setup.exe';
  const path = join(pending, name);
  await mkdir(pending, { recursive: true });
  await mkdir(join(root, 'resources'));
  await writeFile(join(root, 'resources', 'app-update.yml'), "updaterCacheDirName: '@opentvdesktop-updater'");
  await writeFile(path, 'candidate');
  const sha512 = await digest(path, 'sha512', 'base64');
  const info = join(pending, 'update-info.json');
  await writeFile(info, JSON.stringify({ fileName: name, sha512 }));
  assert.equal(await stagedInstaller(root, local, { name, sha512 }), path);
  await writeFile(path, 'wrong');
  await assert.rejects(stagedInstaller(root, local, { name, sha512 }));
  await writeFile(info, JSON.stringify({ fileName: '../' + name, sha512 }));
  await assert.rejects(stagedInstaller(root, local, { name, sha512 }));
});

test('Windows upgrade dialogs cannot select a renderer Later button or stale UIA controls', async () => {
  const script = await readFile(new URL('./upgrade-dialog.ps1', import.meta.url), 'utf8');
  const owner = script.slice(script.indexOf('$owner ='), script.indexOf('$label ='));
  const action = script.slice(script.indexOf('$action ='), script.indexOf('while ('));
  assert.match(owner, /AndCondition[\s\S]*ProcessIdProperty, \$AppPid[\s\S]*ClassNameProperty, '#32770'/);
  assert.match(action, /AndCondition[\s\S]*NameProperty, \$Button[\s\S]*ControlTypeProperty, .*::Button/);
  assert.match(script, /FindAll\(\$scope::Children, \$owner\)[\s\S]*FindFirst\(\$scope::Descendants, \$action\)/);
  assert.match(script, /while \(!\$app\.HasExited\)[\s\S]*catch \[System.Windows.Automation.ElementNotAvailableException\]/);
  assert.match(script, /throw 'Upgrade process exited/);
});

test('only the pinned baseline gets a disposable Chromium data directory', async () => {
  const source = await readFile(new URL('./upgrade.mjs', import.meta.url), 'utf8');
  assert.match(source, /launchPackaged\(\{ \.\.\.options, args: \[[^\]]*'--user-data-dir=' \+ join\(work, 'chromium'\)[^\]]*\.\.\.feed.args/);
  assert.equal(source.match(/--user-data-dir/g)?.length, 1);
});
