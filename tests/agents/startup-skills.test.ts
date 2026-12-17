import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import * as mcp from '../../server/mcp/hosts.ts';

async function fixture(t: TestContext) {
  const root = await mkdtemp(path.join(os.tmpdir(), '启动 skills '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const home = path.join(root, '.opentv');
  const env = { HOME: root, USERPROFILE: root, PATH: '', OPENTV_HOME: home };
  const repoRoot = path.join(root, 'app');
  const skills = path.join(root, '.agents', 'skills');
  const config = path.join(root, '.codex', 'config.toml');
  await mkdir(path.dirname(config), { recursive: true });
  await writeFile(config, '# keep\n');
  for (const name of ['opentv-director', 'custom']) {
    const dir = path.join(repoRoot, 'skills', name);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'SKILL.md'), 'bundled');
  }
  const options = { home, env, repoRoot, isExecutable: () => false, applicationsDirs: [] };
  const pending = async () => (await mcp.inspectMcpHostStatuses(options)).pendingSkillHosts;
  return { options, config, skills, pending };
}

test('desktop startup connects MCP without installing skills, including after sync and restart', async t => {
  const { options, skills, config, pending } = await fixture(t);
  const first = await mcp.bootstrapDetectedMcpHosts(options);
  assert.deepEqual(first.connectedHosts, ['codex']);
  assert.match(await readFile(config, 'utf8'), /mcp_servers.opentv/);
  assert.ok(!existsSync(skills));
  await mcp.syncInstalledMcpHosts(options);
  await mcp.bootstrapDetectedMcpHosts(options);
  assert.ok(!existsSync(skills));
  assert.deepEqual(await pending(), ['codex']);
  await mcp.setStartupSkillConsent(false, options);
  await mcp.bootstrapDetectedMcpHosts(options);
  await mcp.syncInstalledMcpHosts(options);
  assert.deepEqual(await pending(), []);
  assert.ok(!existsSync(skills));
  assert.match(await readFile(config, 'utf8'), /mcp_servers.opentv/);
});

test('consent installs shared skills once without rewriting MCP or unmanaged skills', async t => {
  const { options, skills, config, pending } = await fixture(t);
  const cursor = path.join(options.env.HOME, '.cursor', 'mcp.json');
  await mkdir(path.dirname(cursor));
  await writeFile(cursor, '{}');
  const custom = path.join(skills, 'custom', 'SKILL.md');
  await mkdir(path.dirname(custom), { recursive: true });
  await writeFile(custom, 'mine');
  await mcp.bootstrapDetectedMcpHosts(options);
  const before = await readFile(config);
  const skill = path.join(skills, 'opentv-director', 'SKILL.md');
  assert.ok(!existsSync(skill));
  assert.deepEqual(await pending(), ['codex', 'cursor']);
  await mcp.setStartupSkillConsent(true, options);
  assert.equal(await readFile(skill, 'utf8'), 'bundled');
  assert.equal(await readFile(custom, 'utf8'), 'mine');
  assert.deepEqual(await readFile(config), before);
  await mcp.bootstrapDetectedMcpHosts(options);
  assert.deepEqual(await pending(), []);
  assert.equal((await mcp.uninstallMcpHost({ ...options, host: 'cursor' })).keptSharedSkills, true);
  assert.ok(existsSync(skill));
});

test('upgrades preserve pre-consent installs and explicit MCP-only setups', async t => {
  const { options, skills, pending } = await fixture(t);
  await mcp.setupMcpHost({ ...options, host: 'codex', installSkills: true, appVersion: '0.1.2' });
  await mcp.setupMcpHost({ ...options, host: 'claude', installSkills: false, appVersion: '0.1.3' });
  await mcp.bootstrapDetectedMcpHosts(options);
  const sync = await mcp.syncInstalledMcpHosts({ ...options, appVersion: '0.1.4' });
  assert.ok(sync.updatedSkills.includes('opentv-director'));
  assert.ok(existsSync(path.join(skills, 'opentv-director', 'SKILL.md')));
  assert.ok(!existsSync(path.join(options.env.HOME, '.claude', 'skills')));
  assert.deepEqual(await pending(), []);
});

test('the first desktop config read sees pending skills even when the installer lock delays bootstrap', async t => {
  const { createServer } = await import('../fixtures/server.ts');
  const { withConfigLock } = await import('../../server/agent-models/engine/io.ts');
  const { options, skills } = await fixture(t);
  const root = options.env.HOME;
  t.mock.property(process, 'env', {
    ...options.env, OPENTV_DESKTOP_APP: '1', OPENTV_AUTO_CONNECT_MCP: '1',
    OPENTV_TELEMETRY: '0', AMR_HOME: path.join(root, '.amr'),
  });
  const server = await createServer({
    writeRuntimeState: true, enableWatcher: false, projectsDir: path.join(root, 'projects'),
    configPath: path.join(root, 'config.json'),
  });
  t.after(() => server.close());
  const config = await withConfigLock(root, async () => {
    await server.listen(0, '127.0.0.1');
    const response = server.app.request('/api/mcp/config');
    await new Promise(resolve => setTimeout(resolve, 3000));
    return { response };
  });
  const body = await (await config.response).json() as { pendingSkillHosts: string[] };
  assert.deepEqual(body.pendingSkillHosts, ['codex']);
  assert.ok(!existsSync(skills));
  const decide = (allow: unknown) => server.app.request('/api/mcp/startup-skills', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ allow }),
  });
  assert.equal((await decide('true')).status, 403);
  assert.ok(!existsSync(skills));
  assert.equal((await decide(false)).status, 200);
  assert.equal((await decide(true)).status, 200);
  assert.ok(!existsSync(skills));
});

test('standalone opt-in auto-connect still installs skills without waiting for a desktop dialog', async t => {
  const { options, skills, pending } = await fixture(t);
  const env = { ...options.env, OPENTV_AUTO_CONNECT_MCP: '1' };
  assert.equal(mcp.shouldAutoConnectMcpOnStartup(env), true);
  await mcp.bootstrapDetectedMcpHosts({ ...options, env });
  assert.ok(existsSync(path.join(skills, 'opentv-director', 'SKILL.md')));
  assert.deepEqual(await pending(), []);
});

test('cleanup removes old managed skills when another auto-connected host declined installation', async t => {
  const { cleanupLocalIntegrations } = await import('../../server/mcp/cleanup.ts');
  const { options, skills } = await fixture(t);
  await mcp.setupMcpHost({ ...options, host: 'codex', installSkills: true, appVersion: '0.1.3' });
  const cursor = path.join(options.env.HOME, '.cursor', 'mcp.json');
  await mkdir(path.dirname(cursor));
  await writeFile(cursor, '{}');
  await mcp.bootstrapDetectedMcpHosts(options);
  await mcp.setStartupSkillConsent(false, options);
  const skill = path.join(skills, 'opentv-director', 'SKILL.md');
  assert.ok(existsSync(skill));
  assert.deepEqual(await cleanupLocalIntegrations(options.env), { ok: true, failedHosts: [] });
  assert.ok(!existsSync(skill));
});

test('disconnecting one host preserves skills installed separately for an MCP-only sibling', async t => {
  const { options, skills } = await fixture(t);
  await mcp.setupMcpHost({ ...options, host: 'codex', installSkills: true });
  await mcp.setupMcpHost({ ...options, host: 'cursor', installSkills: false });
  await mcp.installBundledSkillsToDirectory({ ...options, host: 'cursor' });
  const result = await mcp.uninstallMcpHost({ ...options, host: 'codex' });
  assert.equal(result.keptSharedSkills, true);
  assert.ok(existsSync(path.join(skills, 'opentv-director', 'SKILL.md')));
});

test('individual disconnect retains cleanup responsibility without enabling sync for a declined sibling', async t => {
  const { cleanupLocalIntegrations } = await import('../../server/mcp/cleanup.ts');
  const { options, skills } = await fixture(t);
  await mcp.setupMcpHost({ ...options, host: 'codex', installSkills: true, appVersion: '0.1.3' });
  const cursor = path.join(options.env.HOME, '.cursor', 'mcp.json');
  await mkdir(path.dirname(cursor));
  await writeFile(cursor, '{}');
  await mcp.bootstrapDetectedMcpHosts(options);
  await mcp.setStartupSkillConsent(false, options);
  const skill = path.join(skills, 'opentv-director', 'SKILL.md');
  await mcp.uninstallMcpHost({ ...options, host: 'codex' });
  assert.ok(existsSync(skill));
  const sync = await mcp.syncInstalledMcpHosts({ ...options, appVersion: '0.1.4' });
  assert.deepEqual(sync.updatedSkills, []);
  assert.deepEqual(await cleanupLocalIntegrations(options.env), { ok: true, failedHosts: [] });
  assert.ok(!existsSync(skill));
});

test('a later custom skill install preserves cleanup of the previously shared directory', async t => {
  const { options, skills } = await fixture(t);
  const custom = path.join(options.env.HOME, '自定义 skills');
  await mcp.setupMcpHost({ ...options, host: 'codex', installSkills: true });
  await mcp.setupMcpHost({ ...options, host: 'cursor', installSkills: false });
  await mcp.uninstallMcpHost({ ...options, host: 'codex' });
  await mcp.setupMcpHost({ ...options, host: 'cursor', installSkills: true, skillsDirectory: custom });
  const skill = (dir: string) => path.join(dir, 'opentv-director', 'SKILL.md');
  assert.ok(existsSync(skill(skills)) && existsSync(skill(custom)));
  await mcp.uninstallMcpHost({ ...options, host: 'cursor' });
  assert.ok(!existsSync(skill(custom)));
  assert.ok(!existsSync(skill(skills)));
});

test('promoting a legacy prepared host preserves cleanup after skipping startup installation', async t => {
  const { cleanupLocalIntegrations } = await import('../../server/mcp/cleanup.ts');
  const { options, skills } = await fixture(t);
  await mcp.setupMcpHost({ ...options, host: 'codex', appVersion: '0.1.3', launcherOnly: true, installSkills: true });
  assert.deepEqual((await mcp.bootstrapDetectedMcpHosts(options)).connectedHosts, ['codex']);
  await mcp.setStartupSkillConsent(false, options);
  const skill = path.join(skills, 'opentv-director', 'SKILL.md');
  assert.ok(existsSync(skill));
  assert.deepEqual((await mcp.syncInstalledMcpHosts(options)).updatedSkills, []);
  assert.deepEqual(await cleanupLocalIntegrations(options.env), { ok: true, failedHosts: [] });
  assert.ok(!existsSync(skill));
});

test('a pending host removed or replaced outside the installer is excluded even after the prompt opens', async t => {
  const { options, config, skills, pending } = await fixture(t);
  await mcp.bootstrapDetectedMcpHosts(options);
  const original = await readFile(config);
  assert.deepEqual(await pending(), ['codex']);
  await writeFile(config, '# removed\n');
  assert.deepEqual(await pending(), []);
  await writeFile(config, original);
  assert.deepEqual(await pending(), ['codex']);
  await writeFile(config, '[mcp_servers.opentv]\ncommand = "another-server"\n');
  await mcp.setStartupSkillConsent(true, options);
  assert.ok(!existsSync(skills));
  assert.deepEqual(await pending(), []);
  await writeFile(config, original);
  assert.deepEqual(await pending(), ['codex']);
});
