import assert from 'node:assert/strict';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { searchDirs } from '../server/toolchain.ts';
import { startDesktopTools } from '../server/desktop-tools.ts';

const desktop = { OPENTV_DESKTOP_APP: '1', OPENTV_PARENT_PID: '123' };

test('Windows binds before startup and refreshes the two registry paths on lookup only in the sidecar', () => {
  const home = 'C:\\Users\\a b';
  const env = { ...desktop, USERPROFILE: home, PATH: 'C:\\Existing;C:\\Tools', HTTPS_PROXY: 'http://proxy' };
  let registry = 'c:\\tools;C:\\Machine;"C:\\新 工具";relative;\\\\remote\\share;C:\\%missing%';
  let bound = false;
  startDesktopTools(env, 'win32', () => {
    bound = true;
    return () => registry;
  });
  assert.ok(bound);
  const dirs = () => searchDirs(env, 'win32', home);
  assert.deepEqual(dirs().slice(0, 4), ['C:\\Existing', 'C:\\Tools', 'C:\\Machine', 'C:\\新 工具']);
  assert.equal(env.PATH, 'C:\\Existing;C:\\Tools;C:\\Machine;C:\\新 工具');
  registry = 'C:\\Machine;C:\\New CLI';
  assert.ok(dirs().includes('C:\\New CLI'));
  assert.equal(env.PATH, 'C:\\Existing;C:\\Tools;C:\\Machine;C:\\New CLI');
  assert.equal(env.HTTPS_PROXY, 'http://proxy');
  const external = { PATH: 'C:\\MCP' };
  startDesktopTools(external, 'win32', assert.fail);
  assert.ok(!searchDirs(external, 'win32', home).includes('C:\\New CLI'));
});

test('Windows restrictive jobs keep the inherited environment and empty PATH stays disabled', () => {
  const env = { ...desktop, PATH: 'C:\\Tools' };
  startDesktopTools(env, 'win32', () => { throw new Error('access denied'); });
  assert.equal(env.PATH, 'C:\\Tools');
  const isolated = { ...desktop, PATH: '' };
  startDesktopTools(isolated, 'win32', () => assert.fail);
  searchDirs(isolated, 'win32');
  assert.equal(isolated.PATH, '');
});

test('login shell asynchronously adds only absolute PATH entries, ignoring banners and unrelated exports', {
  skip: process.platform === 'win32',
}, async t => {
  const home = await mkdtemp(path.join(tmpdir(), '工具 path '));
  t.after(() => rm(home, { recursive: true, force: true }));
  const shell = path.join(home, 'zsh');
  await writeFile(shell, `#!/bin/sh
[ "$1" = -ilc ] || exit 1
echo 'PATH=/spoof'
export PATH="$HOME/bin:/usr/bin:/usr/bin:relative:."
export HTTPS_PROXY=changed
export NODE_OPTIONS=changed
eval "$2"
echo logout
`);
  await chmod(shell, 0o755);
  const env = { ...desktop, PATH: '/usr/bin', SHELL: shell, HOME: home, HTTPS_PROXY: 'http://proxy' };
  const pending = startDesktopTools(env, 'darwin', assert.fail);
  assert.equal(env.PATH, '/usr/bin');
  await pending;
  assert.deepEqual(env, { ...desktop, PATH: '/usr/bin:' + home + '/bin', SHELL: shell, HOME: home, HTTPS_PROXY: 'http://proxy' });
});

test('login probe skips disabled or untrusted shells and keeps static paths on timeout', async () => {
  for (const shell of ['bash', '/bin/other', '/bin/zsh']) {
    const env = { ...desktop, SHELL: shell, PATH: shell === '/bin/zsh' ? '' : '/bin' };
    await startDesktopTools(env, 'linux', assert.fail, assert.fail);
  }
  const env = { ...desktop, SHELL: '/bin/bash', PATH: '/bin', HOME: '/home/user' };
  const calls: unknown[] = [];
  await startDesktopTools(env, 'linux', assert.fail, async (command, args, opts) => {
    calls.push(command, args[0], opts.timeout, opts.killSignal, opts.cwd, opts.env?.OPENTV_PARENT_PID);
    throw new Error('timed out');
  });
  assert.deepEqual(calls, ['/bin/bash', '-ilc', 4000, 'SIGKILL', env.HOME, undefined]);
  assert.equal(env.PATH, '/bin');
});
