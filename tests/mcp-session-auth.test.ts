import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { lookup, parseConfig } from '../server/agent-models/engine/patch.ts';
import { setupMcpHost, SUPPORTED_MCP_HOSTS, syncInstalledMcpHosts, uninstallMcpHost } from '../server/mcp/hosts.ts';

test('sync rotates owned 0.1.2 and 0.1.3 HTTP hosts transactionally, leaving foreign entries and stdio alone', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'Studio 配置 '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { home: path.join(root, '.opentv'), projectsDir: path.join(root, 'projects'), env: { HOME: root, USERPROFILE: root } };
  const file = (host: string) => path.join(root, host + '.config');
  for (const host of SUPPORTED_MCP_HOSTS) {
    await setupMcpHost({ ...options, host, configFile: file(host), transport: 'http', appVersion: '0.1.3' });
  }
  const stateFile = path.join(options.home, 'install-state.json');
  const state = JSON.parse(await readFile(stateFile, 'utf8'));
  delete state.hosts.claude.entryHash;
  await writeFile(stateFile, JSON.stringify(state));
  const cursor = JSON.parse(await readFile(file('cursor'), 'utf8'));
  cursor.other = 'C:\\Program Files\\Studio';
  await writeFile(file('cursor'), JSON.stringify(cursor));
  const foreign = JSON.stringify({ mcpServers: { opentv: { url: 'https://other.invalid/mcp' } } });
  await writeFile(file('agy'), foreign);
  await setupMcpHost({ ...options, host: 'claude-desktop', transport: 'stdio', configFile: file('claude-desktop') });
  const stdio = await readFile(file('claude-desktop'), 'utf8');
  for (const port of [47891, 47892]) {
    const session = { endpoint: 'http://127.0.0.1:' + port + '/mcp', token: 'fixture-' + port };
    const sync = await syncInstalledMcpHosts({ ...options, session });
    for (const host of ['codex', 'claude', 'cursor', 'opencode', 'hermes']) {
      const format = host === 'codex' ? 'toml' : host === 'hermes' ? 'yaml' : 'json';
      const doc = parseConfig(format, await readFile(file(host), 'utf8'));
      const key = host === 'opencode' ? 'mcp' : format === 'json' ? 'mcpServers' : 'mcp_servers';
      const entry = lookup(doc, [key, 'opentv']);
      assert.equal(lookup(entry, ['url']), session.endpoint, host);
      assert.ok(lookup(entry, [host === 'codex' ? 'http_headers' : 'headers', 'Authorization']) === 'Bearer ' + session.token, host);
      if (process.platform !== 'win32') assert.equal((await stat(file(host))).mode & 0o777, 0o600);
      assert.ok(sync.updatedHosts.includes(host));
    }
    assert.equal(JSON.parse(await readFile(file('cursor'), 'utf8')).other, cursor.other);
    assert.equal(await readFile(file('agy'), 'utf8'), foreign);
    assert.equal(await readFile(file('claude-desktop'), 'utf8'), stdio);
    assert.ok(!(await readFile(stateFile, 'utf8')).includes(session.token));
  }
  await uninstallMcpHost({ ...options, host: 'cursor' });
  assert.deepEqual(JSON.parse(await readFile(file('cursor'), 'utf8')), { other: cursor.other, mcpServers: {} });
});
