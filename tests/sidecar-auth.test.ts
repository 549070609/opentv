import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { CliClient } from '../cli/client.ts';
import { DesktopSidecarManager } from '../desktop/src/sidecar.ts';

test('managed desktop asks the kernel for an ephemeral port', () => {
  assert.equal(new DesktopSidecarManager({ appRoot: '.', projectsDir: '.', packaged: true }).preferredPort, 0);
});

test('desktop binds separate REST and MCP credentials to each launch and supports the CLI', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'studio 本地 '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const env = {
    HOME: dir, USERPROFILE: dir, OPENTV_HOME: path.join(dir, '.opentv'), OPENTV_PROJECTS_DIR: path.join(dir, 'projects'),
    OPENTV_CONFIG_PATH: path.join(dir, 'config.json'), OPENTV_DESKTOP_APP: '1',
    OPENTV_TELEMETRY: '0', OPENTV_PRISM_ENV: 'off', OPENTV_AUTO_CONNECT_MCP: '0',
  };
  let previous: string | undefined;
  for (let i = 0; i < 2; i++) {
    const child = fork(new URL('./fixtures/desktop-sidecar.ts', import.meta.url), [], { env, timeout: 30000 });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    const [{ url }] = await once(child, 'message');
    const file = path.join(env.OPENTV_HOME, 'runtime.json');
    const runtime = JSON.parse(await readFile(file, 'utf8'));
    const request = (route: string, headers = {}, method = 'GET') => fetch(url + route, { headers, method });
    assert.equal((await request('/api/settings')).status, 401);
    assert.equal((await request('/api/opentv/settings')).status, 401);
    assert.equal((await request('/api/health', {}, 'POST')).status, 401);
    const health = await (await request('/api/health')).json();
    assert.deepEqual(Object.keys(health).sort(), ['ok', 'pid', 'version']);
    const { apiToken, mcpToken } = runtime;
    assert.ok(apiToken?.length >= 43 && mcpToken?.length >= 43 && apiToken !== mcpToken && apiToken !== previous);
    if (process.platform !== 'win32') {
      assert.equal((await stat(file)).mode & 0o777, 0o600);
      assert.equal((await stat(env.OPENTV_HOME)).mode & 0o777, 0o700);
    }
    assert.equal((await request('/api/settings', { 'X-OpenTV-Token': previous || mcpToken })).status, 401);
    assert.equal((await request('/api/settings', { 'X-OpenTV-Token': apiToken })).status, 200);
    for (const method of ['GET', 'DELETE', 'POST']) {
      assert.equal((await request('/mcp', { Authorization: 'Bearer ' + apiToken }, method)).status, 401);
      assert.equal((await request('/mcp', {}, method)).status, 401);
    }
    const cli = await CliClient.connect({ env });
    assert.equal(cli.mode, 'http');
    await cli.callTool('opentv_account_status');
    await cli.close();
    previous = apiToken;
    child.send('close');
    await once(child, 'exit');
  }
});

test('shell limits credentials to the live API origin and strips them on redirects', async () => {
  const { sidecarHeaders } = await import('../desktop/src/window-security.ts');
  const origin = 'http://127.0.0.1:42780';
  const headers = sidecarHeaders({}, origin + '/api/opentv/events', origin, 'fixture');
  assert.equal(headers['X-OpenTV-Token'], 'fixture');
  for (const url of [origin + '/mcp', origin + '/', 'http://127.0.0.1:42781/api/p', 'https://outside.invalid/api/p']) {
    assert.deepEqual(sidecarHeaders({ ...headers }, url, origin, 'fixture'), {});
  }
});
