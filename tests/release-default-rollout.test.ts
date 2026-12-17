import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { parse } from 'yaml';
import { loadStartRollout, stableStartPercentage, startRollout } from '../scripts/release/default-rollout.ts';
import { inspectRelease } from '../scripts/release/manifest.ts';

function temp(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'opentv-default-rollout-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('new stable publications start at 10% unless a percentage is given', t => {
  assert.equal(stableStartPercentage, 10);
  const dir = temp(t);
  const start = (requested: Parameters<typeof startRollout>[0]['requested'], channel = 'stable', latestRelease = true, minVersion?: string) =>
    startRollout({ requested, channel, latestRelease, minVersion, dir });
  assert.equal(start(undefined), 10);
  assert.equal(loadStartRollout(dir), 10);
  // Explicit choices, including an explicit full rollout, are kept as before.
  for (const requested of [100, 20, { mac: 10, windows: 0 }, { mac: 100, windows: 100 }]) {
    const other = temp(t);
    assert.deepEqual(startRollout({ requested, channel: 'stable', latestRelease: true, dir: other }), requested);
    assert.equal(loadStartRollout(other), undefined);
  }
  // Test builds and backfills of older releases are unaffected.
  for (const [channel, latestRelease] of [['test', true], ['stable', false]] as const) {
    const other = temp(t);
    assert.equal(startRollout({ requested: undefined, channel, latestRelease, dir: other }), undefined);
    assert.equal(loadStartRollout(other), undefined);
  }
});

test('an emergency min_version needs an explicit full rollout instead of the 10% default', t => {
  const dir = temp(t);
  assert.throws(() => startRollout({ requested: undefined, channel: 'stable', latestRelease: true, minVersion: '0.1.3', dir }),
    /staging_percentage=100.*min_version/);
  assert.equal(loadStartRollout(dir), undefined);
  assert.equal(startRollout({ requested: 100, channel: 'stable', latestRelease: true, minVersion: '0.1.3', dir }), 100);
});

function runSync(t: TestContext, step: string, env: Record<string, string>, start?: number) {
  const root = temp(t);
  const dir = join(root, 'opentv-release');
  mkdirSync(dir);
  const snapshot = readFileSync(new URL('./fixtures/release-v0.1.1.json', import.meta.url), 'utf8');
  writeFileSync(join(dir, 'latest.json'), JSON.stringify(inspectRelease(JSON.parse(snapshot))));
  writeFileSync(join(dir, 'github.json'), snapshot);
  if (start !== undefined) writeFileSync(join(dir, 'start-rollout.json'), JSON.stringify(start));
  return spawnSync(process.execPath, ['scripts/release/sync.ts', step], {
    encoding: 'utf8', env: { RUNNER_TEMP: root, ...env },
  });
}

test('later sync steps use the start rollout chosen by the prepare step', t => {
  // The stored 10% makes this run staged, so min_version is rejected in every later step.
  const staged = runSync(t, 'card', { MIN_VERSION: '0.1.0' }, 10);
  assert.notEqual(staged.status, 0);
  assert.match(staged.stderr, /min_version only at full rollout/);
  assert.equal(runSync(t, 'card', { MIN_VERSION: '0.1.0' }).status, 0, 'no stored start keeps the full rollout');
});

test('the first stable publication at 10% still sends the Feishu card', t => {
  const notify = { DRY_RUN: 'false', SYNCED: 'true', POINTERS_UPDATED: 'true', FULL: 'false', NOTIFY_ENABLED: 'true', WEBHOOK: 'https://example.org/hook' };
  // Delivery is attempted (and the test webhook rejected) instead of being skipped for the staged run.
  const staged = runSync(t, 'notify', notify, 10);
  assert.notEqual(staged.status, 0);
  assert.match(staged.stderr, /Invalid Feishu webhook/);
  // Backfills that leave the channel pointers unchanged stay silent.
  const backfill = runSync(t, 'notify', { ...notify, POINTERS_UPDATED: 'false' });
  assert.equal(backfill.status, 0, backfill.stderr);
  assert.match(backfill.stdout, /Feishu delivery skipped/);

  const workflow = parse(readFileSync(new URL('../.github/workflows/release-sync.yml', import.meta.url), 'utf8'));
  const step = workflow.jobs.sync.steps.find((s: { name?: string }) => s.name === 'Notify Feishu if configured');
  assert.match(step.if, /steps\.upload\.outputs\.pointers_updated == 'true'/);
  assert.doesNotMatch(step.if, /outputs\.full/);
  assert.equal(step.env.POINTERS_UPDATED, '${{ steps.upload.outputs.pointers_updated }}');
});

test('workflow inputs and the runbook describe the 10% stable default and the full-rollout override', () => {
  for (const name of ['desktop-release.yml', 'release-sync.yml']) {
    const workflow = parse(readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8'));
    const inputs = (workflow.on.workflow_dispatch ?? workflow.on.workflow_call).inputs;
    assert.match(inputs.staging_percentage.description, /stable.*10%.*100 for full/i, name);
  }
  const runbook = readFileSync(new URL('../docs/releasing-desktop.md', import.meta.url), 'utf8');
  assert.match(runbook, /默认从 10% 开始/);
  assert.match(runbook, /staging_percentage=100.*min_version/);
  assert.doesNotMatch(runbook, /当前正式发布流程未传比例时会全量同步/);
});
