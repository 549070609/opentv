import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { desktopVersion, releaseVersion } from '../desktop/src/desktopTracking.ts';
import { createSessionHealth } from '../desktop/src/sessionHealth.ts';
import { createUpdateTracking } from '../desktop/src/updateTracking.ts';
import { OpenTvTrackingClient } from '../server/tracking.ts';
import { startMockCollector } from './helpers/tracking-collector.ts';

test('official candidate versions survive desktop launch and recovery without relaxing update targets', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'opentv-version-'));
  const collector = await startMockCollector();
  const tracker = new OpenTvTrackingClient({
    configDir: dir, endpoint: collector.url, environment: 'test', forceAllowInTests: true, env: {},
  });
  t.after(async () => {
    await tracker.shutdown();
    await collector.close();
    await rm(dir, { recursive: true, force: true });
  });
  const version = 'v0.1.4-test.23';
  assert.equal(releaseVersion(version), undefined);
  for (const bad of ['0.1.4-test.private', '0.1.4-test.1+private', '0.1.4-test.1234567890']) {
    assert.equal(desktopVersion(bad), undefined);
  }
  const session = createSessionHealth(tracker, dir, version, 'candidate');
  session.windowRevealed();
  session.loaded();
  session.end();
  createSessionHealth(tracker, dir, '0.1.4-test.24', 'candidate').end();
  createUpdateTracking(dir, dir, version, tracker).report({
    type: 'check_finished', trigger: 'manual', metadata_only: false, target: version, outcome: 'current',
  });
  await tracker.flush();
  assert.deepEqual(collector.events.map(e => e.event), [
    'desktop_launch_finished', 'desktop_session_ended', 'desktop_update_check_finished',
  ]);
  for (const event of collector.events) assert.equal(event.properties?.current_version, '0.1.4-test.23');
  assert.equal(collector.events[2].properties?.target_version, 'unknown');
});
