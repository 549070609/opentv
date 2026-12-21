import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { browserTestConfig, resolveChromeBinary } from './helpers/browser.ts';
import { createTv104Fixture } from './helpers/opendesign-workspace-fixture.ts';

test('video and audio reference links are editable in both locales', async t => {
  const executablePath = resolveChromeBinary();
  if (!executablePath || !existsSync('web/dist/index.html')) return t.skip('Requires build and Chrome');
  const { runtime, studio, url } = await createTv104Fixture(t);
  const model = 'seedance2';
  const providerId = 'studio-runway';
  await studio.providers.upsertProvider({
    id: providerId, kind: 'openai-compatible', name: 'Studio Runway', enabled: true,
    baseUrl: 'https://api.dev.runwayml.com/v1', apiKey: 'offline',
    customModels: [{ id: model, providerId, providerKind: 'openai-compatible', name: model, displayName: model,
      modality: 'video', categories: [], costTier: 'standard' }],
  });
  const browser = await runtime.launchBrowser({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const screenshots = browserTestConfig.screenshots;
  if (screenshots) await mkdir(screenshots, { recursive: true });
  for (const locale of ['zh-CN', 'en-US'] as const) {
    await studio.providers.updateUserSettings({ locale });
    const { project, canvas } = await studio.store.createProject({ name: 'Waves', aspectRatio: '16:9' });
    await studio.store.addNode(project.id, canvas.id, {
      id: 'shot', type: 'video', position: { x: 240, y: 160 },
      data: { model, providerId, mode: 'reference-to-video', prompt: 'Waves rolling onto the beach', resolution: '720p', durationSec: 5 },
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 960 });
    await page.goto(`${url}/projects/${project.id}/canvas/${canvas.id}`);
    const node = '.react-flow__node[data-id="shot"]';
    await page.waitForSelector(node);
    await page.$eval(node, el => (el as HTMLElement).click());
    await page.waitForSelector('[data-testid="dock-params-btn"]');
    const panel = '[data-testid="reference-links"]';
    await page.locator('[data-testid="reference-trigger"]').click();
    await page.waitForSelector(panel);
    for (const kind of ['video', 'audio']) {
      await page.locator('[data-testid="add-ref-' + kind + '"]').click();
      const fields = await page.$$(panel + ' input');
      await fields.at(-1)!.type('https://media.example/' + (kind === 'video' ? 'waves.mp4' : 'sea.wav'));
    }
    const capture = async (name: string) => {
      if (screenshots) await page.screenshot({ path: path.join(screenshots, `${locale}-${name}.png`) });
    };
    await capture('links');
    await page.locator('[data-testid="reference-done"]').click();
    await page.waitForSelector(panel, { hidden: true });
    await capture('after');
    await page.locator('[data-testid="dock-run-btn"]').click();
    await page.waitForSelector('[data-testid="run-review"]');
    const summary = await page.$eval('[data-testid="run-review"]', el => el.textContent);
    assert.match(summary ?? '', /Studio Runway · api.dev.runwayml.com/);
    assert.doesNotMatch(summary ?? '', /media.example/);
    await capture('review');
    await page.close();
  }
});
