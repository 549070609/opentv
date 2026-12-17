import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

export function testShutdownHealth(desktopFixture) {
  for (const platform of ['win32', 'darwin', 'linux']) {
    test(platform + ' closes both health records synchronously on system shutdown without will-quit', async t => {
      const sentry = await import('../src/sentry.ts');
      const reporter = {
        ...sentry,
        createReporter: options => sentry.createReporter({
          ...options, dsn: 'https://public@example.invalid/1', allowed: () => true,
          transport: async () => new Response(null, { status: 200 }),
        }),
      };
      const f = await desktopFixture(t, platform, false, 'silent', {}, 'system', { mocks: { './sentry.ts': reporter } });
      f.window.emit('ready-to-show');
      const read = file => JSON.parse(readFileSync(file, 'utf8'));
      const session = path.join(f.logs, 'sentry', 'stable', 'session.json');
      assert.equal(read(session).end, undefined);
      if (platform === 'win32') f.window.emit('session-end');
      else f.electron.powerMonitor.emit('shutdown');
      const marker = read(f.marker);
      assert.equal(marker.state, 'exited');
      assert.equal(marker.incidentId, f.electron.crashOptions.globalExtra['sentry[tags][incident_id]']);
      assert.ok(Number.isSafeInteger(marker.durationMs));
      assert.ok(Date.parse(read(session).end));
      assert.equal(read(path.join(f.logs, 'session-state.json')).active, false);
      const { createSessionHealth } = await import('../src/sessionHealth.ts');
      let recovery;
      const next = await desktopFixture(t, platform, false, 'silent', {}, 'system', {
        previousHome: f.home,
        mocks: { './sessionHealth.ts': { createSessionHealth: (...args) => {
          const health = createSessionHealth(...args);
          recovery = health.recovered;
          return health;
        } } },
      });
      await recovery;
      const ended = next.healthEvents.find(event => event.event === 'desktop_session_ended');
      assert.equal(ended?.status, 'exited');
      assert.equal(ended.incident_id, marker.incidentId);
      assert.equal(ended.session_duration_ms, marker.durationMs);
      assert.equal(ended.process_role, 'main');
    });
  }
}
