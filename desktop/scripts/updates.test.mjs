import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DesktopSidecarManager } from '../src/sidecar.ts';
import { checkDesktopUpdate } from '../src/updates.ts';

async function simulate({ packaged = true, platform = 'linux', env = { APPIMAGE: '/tmp/OpenTV' },
  signed = true, choice = 'open', accept = true, failure, version = '1.2.3', userData }) {
  const calls = [];
  const updater = Object.assign(new EventEmitter(), {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    async downloadUpdate() {
      calls.push('download');
      if (failure === 'download') throw new Error('offline');
      return ['installer'];
    },
    async checkForUpdates() {
      calls.push('check');
      if (failure === 'check') {
        this.emit('error', new Error('404'));
        throw new Error('404');
      }
      return {
        isUpdateAvailable: true,
        updateInfo: { version, releaseUrl: 'https://example.invalid/download' },
        downloadPromise: this.autoDownload ? this.downloadUpdate() : null,
      };
    },
    quitAndInstall() { calls.push('install'); },
  });
  await checkDesktopUpdate({
    packaged, platform, env, userData,
    signed: async () => signed,
    load: async () => { calls.push('load'); return updater; },
    promptRelease: async v => { calls.push('prompt ' + v); return choice; },
    openExternal: async url => { calls.push(url); },
    confirmRestart: async () => { calls.push('confirm'); return accept; },
    prepareRestart: async () => {
      calls.push('shutdown');
      await new Promise(resolve => setImmediate(resolve));
      if (failure === 'stop') throw new Error('sidecar not stopped');
      calls.push('stopped');
    },
  });
  if (calls.includes('check')) {
    assert.equal(updater.autoDownload, platform === 'darwin');
    assert.equal(updater.autoInstallOnAppQuit, false);
  }
  return calls;
}

test('skip dev, unsigned macOS, unpacked Linux and portable Windows', async () => {
  for (const options of [{ packaged: false }, { platform: 'darwin', signed: false },
    { env: {} }, { platform: 'win32', env: { PORTABLE_EXECUTABLE_FILE: 'app.exe' } }]) {
    assert.deepEqual(await simulate(options), []);
  }
});

for (const platform of ['linux', 'win32']) {
  test(`${platform} only prompts, never downloads or installs, and remembers a skipped version`, async t => {
    const userData = await mkdtemp(path.join(os.tmpdir(), 'opentv-updates-'));
    t.after(() => rm(userData, { recursive: true, force: true }));
    const options = { platform, userData };
    const checked = ['load', 'check'];
    const prompt = [...checked, 'prompt 1.2.3'];
    assert.deepEqual(await simulate(options), [...prompt, 'https://github.com/nexu-io/opentv/releases']);
    assert.deepEqual(await simulate({ ...options, choice: 'later' }), prompt);
    assert.deepEqual(await simulate({ ...options, choice: 'skip' }), prompt);
    assert.deepEqual(await simulate(options), checked);
    assert.deepEqual(await simulate({ ...options, choice: 'later', version: '1.2.4' }),
      [...checked, 'prompt 1.2.4']);
  });
}

test('signed Mac waits for download, consent and sidecar shutdown before install', async () => {
  const options = { platform: 'darwin' };
  const ready = ['load', 'check', 'download', 'confirm'];
  assert.deepEqual(await simulate(options), [...ready, 'shutdown', 'stopped', 'install']);
  assert.deepEqual(await simulate({ ...options, accept: false }), ready);
  assert.deepEqual(await simulate({ ...options, failure: 'stop' }), [...ready, 'shutdown']);
});

test('private feed and failed downloads stay silent', async () => {
  for (const platform of ['linux', 'win32', 'darwin']) {
    assert.deepEqual(await simulate({ platform, failure: 'check' }), ['load', 'check']);
  }
  assert.deepEqual(await simulate({ platform: 'darwin', failure: 'download' }), ['load', 'check', 'download']);
});

test('a broken shutdown channel falls back to SIGTERM without waiting for SIGKILL', async () => {
  for (const asyncError of [false, true]) {
    const signals = [];
    const manager = new DesktopSidecarManager({ appRoot: '/', projectsDir: '/' });
    manager.child = Object.assign(new EventEmitter(), {
      connected: true, exitCode: null,
      send(_message, callback) {
        if (asyncError) queueMicrotask(() => callback(new Error('channel closed')));
        else throw new Error('channel closed');
      },
      kill(signal) {
        signals.push(signal);
        queueMicrotask(() => this.emit('exit'));
      },
    });
    await manager.stop(100);
    assert.deepEqual(signals, ['SIGTERM']);
  }
});
