import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createServer } from './fixtures/server.ts';
import { launchBrowser, resolveChromeBinary } from './helpers/browser.ts';

test('the desktop skill prompt waits for an explicit decision and closes safely on Escape', async t => {
  const executablePath = resolveChromeBinary();
  if (!executablePath || !existsSync('web/dist/index.html')) return t.skip('Requires Chrome and built web assets');
  const root = await mkdtemp(path.join(os.tmpdir(), 'startup-skills-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const server = await createServer({
    projectsDir: path.join(root, 'projects'), configPath: path.join(root, 'config.json'),
    templatesPath: path.join(root, 'templates.json'), enableWatcher: false,
  });
  t.after(() => server.close());
  const { url } = await server.listen(0, '127.0.0.1');
  const browser = await launchBrowser(t, { executablePath, args: ['--no-sandbox', '--disable-gpu'] });
  const decisions: unknown[] = [];
  let pending = true;
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (request.url() === url + '/api/mcp/config') {
      return request.respond({ contentType: 'application/json', body: JSON.stringify({
        clients: [], pendingSkillHosts: pending ? ['codex', 'cursor'] : [],
      }) });
    }
    if (request.url() === url + '/api/mcp/startup-skills') {
      decisions.push(JSON.parse(request.postData()!));
      return request.respond({ contentType: 'application/json', body: '{"ok":true}' });
    }
    return request.continue();
  });
  const prompt = '[data-testid="startup-skills"]';
  for (const allow of [false, true]) {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(prompt, { timeout: 10_000 });
    assert.equal(decisions.length, allow ? 1 : 0);
    if (allow) await page.click('[data-testid="startup-skills-confirm"]');
    else await page.keyboard.press('Escape');
    await page.waitForSelector(prompt, { hidden: true });
    assert.deepEqual(decisions.at(-1), { allow });
  }
  assert.deepEqual(decisions, [{ allow: false }, { allow: true }]);

  pending = false;
  await page.evaluateOnNewDocument(() => {
    Object.assign(window, { __OPENTV_DESKTOP__: { platform: 'linux', getAppInfo: async () => ({ isPackaged: true }) } });
  });
  await page.goto(url + '/settings/general', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="settings-modal"]');
  assert.match(await page.$eval('[data-testid="settings-modal"]', el => el.textContent ?? ''), /opentv install-shim/);
});
