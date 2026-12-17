import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { it } from 'node:test';
import { OpenTvTracker } from '../server/tracking.ts';

it('separates desktop diagnostics from analytics and preserves legacy opt-outs across settings writes', async t => {
  const { ProviderService } = await import('../server/providers/store.ts');
  const dir = await mkdtemp(path.join(os.tmpdir(), 'opentv-consent-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const configFilePath = path.join(dir, 'config.json');
  const settings = new ProviderService(configFilePath);
  const opts = { configFilePath, env: {}, environment: 'test' as const, forceAllowInTests: true };
  const tracker = new OpenTvTracker(opts);
  t.after(() => tracker.shutdown());
  for (const enabled of [true, false]) {
    await writeFile(configFilePath, JSON.stringify({ settings: { telemetryEnabled: enabled } }));
    assert.equal((await settings.getUserSettings()).diagnosticsEnabled, enabled);
    assert.equal(tracker.isDiagnosticsActive(), enabled);
    assert.equal((await settings.updateUserSettings({ theme: 'dark' })).diagnosticsEnabled, enabled);
  }
  await settings.updateUserSettings({ diagnosticsEnabled: true });
  assert.equal(tracker.isActive(), false);
  assert.equal(tracker.isDiagnosticsActive(), true);
  assert.equal(existsSync(path.join(dir, 'tracking-identity.json')), false);
  for (const env of [{ OPENTV_TELEMETRY: '0' }, { DO_NOT_TRACK: '1' }]) {
    assert.equal(new OpenTvTracker({ ...opts, env }).isDiagnosticsActive(), false);
  }
  await settings.updateUserSettings({ telemetryEnabled: false });
  assert.equal(tracker.isDiagnosticsActive(), false);
  await settings.updateUserSettings({ telemetryEnabled: true, diagnosticsEnabled: false });
  assert.equal(tracker.isActive(), true);
  assert.equal(tracker.isDiagnosticsActive(), false);
  for (const corrupt of ['{', '{"settings":{"diagnosticsEnabled":"yes"}}', '{"settings":[]}']) {
    await writeFile(configFilePath, corrupt);
    assert.equal(tracker.isDiagnosticsActive(), false);
    assert.equal((await settings.getUserSettings()).diagnosticsEnabled, false);
  }
});

it('a usage-only patch preserves the latest diagnostics choice from another window', async t => {
  const { ProviderService } = await import('../server/providers/store.ts');
  const dir = await mkdtemp(path.join(os.tmpdir(), 'opentv-windows-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const settings = new ProviderService(path.join(dir, 'config.json'));
  const usageOnly = { telemetryEnabled: false, usageOnly: true };
  assert.equal((await settings.updateUserSettings(usageOnly)).diagnosticsEnabled, true);
  await settings.updateUserSettings({ diagnosticsEnabled: false });
  assert.equal((await settings.updateUserSettings({ ...usageOnly, telemetryEnabled: true })).diagnosticsEnabled, false);
  assert.equal((await settings.updateUserSettings(usageOnly)).diagnosticsEnabled, false);
});
