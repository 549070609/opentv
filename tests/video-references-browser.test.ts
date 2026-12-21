import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { VALID_MP4_BUFFER, VALID_WAV_BUFFER } from './fixtures/media.ts';
import { getTranslations } from '../web/src/i18n/index.ts';
import { browserTestConfig, resolveChromeBinary } from './helpers/browser.ts';
import { createTv104Fixture } from './helpers/opendesign-workspace-fixture.ts';

const channels = [
  { name: 'Runway', model: 'seedance2', host: 'api.dev.runwayml.com', baseUrl: 'https://api.dev.runwayml.com/v1' },
  { name: 'OpenRouter', model: 'bytedance/seedance-2.0', host: 'openrouter.ai', baseUrl: 'https://openrouter.ai/api/v1' },
];

for (const { name, model, host, baseUrl } of channels) test(name + ' explains reference transfers in the editor and review', async t => {
  const executablePath = resolveChromeBinary();
  if (!executablePath || !existsSync('web/dist/index.html')) return t.skip('Requires build and Chrome');
  const { runtime, studio, url } = await createTv104Fixture(t);
  const providerId = 'studio-' + name.toLowerCase();
  const original = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname !== host) return original(input, init);
    assert.equal(init?.method, 'GET');
    assert.ok(url.pathname.endsWith('/models'));
    return Response.json({ data: url.pathname.endsWith('/videos/models') ? [{ id: model }] : [] });
  });
  await studio.providers.upsertProvider({
    id: providerId, kind: 'openai-compatible', name: 'Studio ' + name, enabled: true,
    baseUrl, apiKey: 'offline',
    customModels: [{ id: model, providerId, providerKind: 'openai-compatible', name: model, displayName: model,
      modality: 'video', categories: [], costTier: 'standard' }],
  });
  const browser = await runtime.launchBrowser({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const screenshots = browserTestConfig.screenshots;
  if (screenshots) await mkdir(screenshots, { recursive: true });
  for (const locale of ['zh-CN', 'en-US', 'ja-JP', 'ko-KR'] as const) {
    const copy = getTranslations(locale).videoReferences;
    const local = name === 'Runway';
    await studio.providers.updateUserSettings({ locale });
    const { project, canvas } = await studio.store.createProject({ name: 'Waves', aspectRatio: '16:9' });
    const inputAssets = local ? [
      await studio.store.saveAssetBuffer(project.id, { filename: 'foam.mp4', buffer: VALID_MP4_BUFFER, kind: 'video', role: 'ref_video' }),
      await studio.store.saveAssetBuffer(project.id, { filename: 'wind.wav', buffer: VALID_WAV_BUFFER, kind: 'audio', role: 'ref_audio' }),
    ] : [];
    await studio.store.addNode(project.id, canvas.id, {
      id: 'shot', type: 'video', position: { x: 240, y: 160 },
      data: { label: 'Waves', model, providerId, inputAssets, mode: 'reference-to-video', prompt: 'Waves rolling onto the beach', resolution: '720p', durationSec: 5 },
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
    const editor = await page.$eval(panel, el => el.textContent ?? '');
    assert.ok(editor.includes(local ? copy.local : copy.remote), locale + ': ' + editor);
    assert.ok(!editor.includes(local ? copy.remote : copy.local));
    for (const kind of ['video', 'audio']) {
      await page.locator('[data-testid="add-ref-' + kind + '"]').click();
      const fields = await page.$$(panel + ' input');
      await fields.at(-1)!.type('https://media.example/' + (kind === 'video' ? 'waves.mp4' : 'sea.wav'));
    }
    const capture = async (name: string) => {
      if (screenshots) await page.screenshot({ path: path.join(screenshots, `${providerId}-${locale}-${name}.png`) });
    };
    await capture('links');
    await page.locator('[data-testid="reference-done"]').click();
    await page.waitForSelector(panel, { hidden: true });
    await capture('after');
    await page.locator('[data-testid="dock-run-btn"]').click();
    await page.waitForSelector('[data-testid="run-review"]');
    const summary = await page.$eval('[data-testid="run-review"]', el => el.textContent ?? '');
    assert.ok(summary.includes('Studio ' + name + ' · ' + host));
    assert.ok(summary.includes(copy.summary(0, local ? 2 : 1, local ? 2 : 1)));
    assert.ok(summary.includes(copy.confirm));
    assert.equal(summary.includes(copy.local), local);
    if (local) assert.doesNotMatch(editor + summary, /不会上传|尚未上传|not (?:been )?uploaded|アップロードされません|업로드되지 않/i);
    assert.doesNotMatch(summary, /media.example/);
    await capture('review');
    await page.close();
  }
});
