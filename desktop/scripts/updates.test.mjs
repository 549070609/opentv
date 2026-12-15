import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import { checkDesktopUpdate } from '../src/updates.ts';

async function simulate({ packaged = true, platform = 'linux', env = { APPIMAGE: '/tmp/OpenTV' },
  signed = true, accept = true, failure } = {}) {
  const calls = [];
  const updater = Object.assign(new EventEmitter(), {
    async checkForUpdates() {
      calls.push('check');
      if (failure === 'check') {
        this.emit('error', new Error('404'));
        throw new Error('404');
      }
      return {
        isUpdateAvailable: true,
        updateInfo: { version: '1.2.3' },
        downloadPromise: this.autoDownload && Promise.resolve().then(() => {
          calls.push('download');
          if (failure === 'download') throw new Error('offline');
          return ['installer'];
        }),
      };
    },
    quitAndInstall() { calls.push('restart'); },
  });
  await checkDesktopUpdate(packaged, async version => {
    calls.push(version);
    return accept;
  }, platform, env, async () => signed, async () => {
    calls.push('load');
    return updater;
  });
  if (calls.includes('check')) assert.equal(updater.autoInstallOnAppQuit, false);
  return calls;
}

test('skip dev, unsigned macOS, unpacked Linux and portable Windows', async () => {
  for (const options of [{ packaged: false }, { platform: 'darwin', signed: false },
    { env: {} }, { platform: 'win32', env: { PORTABLE_EXECUTABLE_FILE: 'app.exe' } }]) {
    assert.deepEqual(await simulate(options), []);
  }
});

test('wait for download and user consent before restarting', async () => {
  const ready = ['load', 'check', 'download', '1.2.3'];
  for (const platform of ['linux', 'darwin', 'win32']) {
    assert.deepEqual(await simulate({ platform }), [...ready, 'restart']);
    assert.deepEqual(await simulate({ platform, accept: false }), ready);
  }
});

test('private feed and failed downloads stay silent', async () => {
  assert.deepEqual(await simulate({ failure: 'check' }), ['load', 'check']);
  assert.deepEqual(await simulate({ failure: 'download' }), ['load', 'check', 'download']);
});
