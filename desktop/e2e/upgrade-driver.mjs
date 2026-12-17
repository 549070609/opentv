import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { digest } from './feed.mjs';
import { json } from './lifecycle.mjs';
import { run, windowTool } from './window.mjs';

export async function chooseDialog(pid, executable, message, button) {
  const args = [String(pid), executable, message, button];
  if (process.platform === 'win32') {
    const script = fileURLToPath(new URL('./upgrade-dialog.ps1', import.meta.url));
    return run('pwsh', ['-NoProfile', '-File', script, ...args], 180_000);
  }
  return run(await windowTool(), [String(pid), executable, 'Dialog', message, button], 180_000);
}

export async function stageUpdate(page, previous, feed, dialog) {
  const confirm = 'Restart to install OpenDesign TV ' + feed.version + '?';
  async function check(message, button, restarting = false) {
    await Promise.all([
      page.evaluate(restart => {
        const pending = window.__OPENTV_DESKTOP__.checkForUpdates();
        if (!restart) return pending;
      }, restarting),
      dialog(message, button),
    ]);
  }

  // An automatic check may already be in flight. Keep the feed offline
  // through the first manual check and require both HTTP and UI evidence.
  await check('OpenDesign TV could not check for updates', 'OK');
  assert.ok(feed.offlineChecks, 'Expected an offline request to the local feed');
  feed.setOffline(false);
  await check(confirm, 'Later');
  assert.ok(feed.stats.manifests && (feed.stats.ranges || feed.stats.full), 'Expected a real payload transfer');

  if (feed.requireRanges) {
    assert.ok(feed.stats.ranges > 0 && feed.stats.full === 0, 'Expected differential download without full fallback');
  }

  // 0.1.2 predates the in-app notice. Rechecking opens its restart dialog.
  return previous === '0.1.2' || previous === '0.1.1'
    ? () => check(confirm, 'Restart now', true)
    : () => page.getByTestId('update-ready-restart').click({ timeout: 30_000 });
}

// Read the same pending file electron-updater uses, without a main-process handle.
export async function stagedInstaller(root, local, { name, sha512 }) {
  const config = parse(await readFile(join(root, 'resources', 'app-update.yml'), 'utf8'));
  const pending = join(local, config.updaterCacheDirName, 'pending');
  const info = await json(join(pending, 'update-info.json'));
  assert.equal(info.fileName, name);
  assert.equal(info.sha512, sha512);
  const path = join(pending, name);
  assert.equal(await digest(path, 'sha512', 'base64'), sha512);
  return path;
}
