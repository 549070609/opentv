import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { VideoPendingError } from '../server/providers/errors.ts';
import { VALID_PNG_BUFFER } from './fixtures/media.ts';
import { OpenDesignMediaError } from '../server/providers/opendesign.ts';
import { reviewRun } from '../server/workflows/run-review.ts';
import { createServer } from '../server/index.ts';
import { browserTestConfig } from './helpers/browser.ts';
import { manageOpenDesignFixture } from './opendesign-fixture.ts';

for (const scenario of ['timeout', 'review', 'schedule', 'cancel', 'simple'] as const)
test('workflow recovery ' + scenario, async t => {
  const locale = scenario === 'cancel' ? 'zh-CN' : 'en-US';
  const { executablePath, screenshots } = browserTestConfig;
  if (!executablePath || !existsSync('web/dist/index.html')) return t.skip('Requires build and Chrome');
  const home = await mkdtemp(path.join(os.tmpdir(), 'workflow-retry-'));
  const fixture = manageOpenDesignFixture(t, home);
  fixture.setEnvironment({ HOME: home, PATH: browserTestConfig.path, OPENTV_TELEMETRY: '0' });
  const studio = await createServer({
    projectsDir: path.join(home, 'projects'), configPath: path.join(home, 'config.json'),
    templatesPath: path.join(home, 'templates.json'), enableWatcher: false, tracking: { spmA: null },
  });
  fixture.trackStudio(studio);
  await studio.providers.updateUserSettings({ locale });
  const { store } = studio;
  const schedule = scenario === 'schedule';
  const { project, canvas } = await store.createProject({ name: 'Night train', ...(schedule && {
    tags: ['adaptation'], adaptationMeta: { sourceAnalysisId: 'film', runId: 'cut', sourceTitle: 'Night train' },
  }) });
  const ids = [project.id, canvas.id] as const;
  const targets = ['platform', 'window', 'departure'];
  for (const [i, id] of targets.entries()) {
    await store.addNode(...ids, { id, type: 'image', position: { x: 50 + i * 410, y: 150 },
      data: { label: id, prompt: id, ...(scenario === 'review' && i === 1 && { providerId: 'runway_upscale' }),
        ...(scenario === 'review' && i === 2 && { model: 'mock' }) } });
  }
  if (scenario !== 'review') await store.updateCanvas(...ids, { edges: [{ id: 'next', source: 'platform', target: 'departure' }] });
  if (schedule) {
    const scriptShots = [1, 2].map(index => ({ id: String(index), index, scene: 'station', title: 'Night',
      visualPrompt: 'Rail', durationSec: 5, videoNodeId: 'adapt-shot-' + index + '-vid' }));
    await store.addNode(...ids, { id: 'adapt-script', type: 'text', data: { scriptShots } });
    await store.addNode(...ids, { id: 'adapt-editor', type: 'editor', data: { adaptProduction: {
      autoFilmReview: true, directVideo: true, imageModel: '', videoModel: '', audioModel: '', audioSyncMode: 'native', burnSubtitles: false,
    } } });
    for (const { videoNodeId: id } of scriptShots) {
      targets.push(id);
      await store.addNode(...ids, { id, type: 'video', data: { prompt: 'Rail', model: 'opendesign:video', mode: 'text-to-video' } });
    }
  }
  const { executor } = studio;
  let calls = 0;
  const fail = async () => { calls++; throw new Error('Network timeout'); };
  executor['providers'] = {
    listModels: async () => [], generateText: fail, generateImage: fail, generateAudio: fail, reviewVideo: fail,
    generateVideo: async input => {
      if (scenario === 'cancel' || schedule) {
        await input.onReceipt!({ taskId: 'task', modelId: 'video', status: 'pending', accountHash: 'fixture' });
        if (schedule) throw new VideoPendingError('task', false);
        assert.ok(executor.cancelJob(executor.listJobs().find(j => j.nodeId === 'video')!.id));
      }
      return fail();
    },
    recoverVideo: async () => undefined,
  };
  if (scenario === 'timeout' || scenario === 'cancel') {
    const nodeId = 'video';
    targets.push(nodeId);
    await store.addNode(...ids, { id: nodeId, type: 'video', position: { x: 50, y: 600 },
      data: { label: 'Final shot', mode: 'text-to-video', prompt: 'Rail' } });
    if (scenario === 'timeout') await store.addProjectCost(project.id, 0, { id: 'order', jobId: 'old', taskId: 'task', canvasId: canvas.id,
      nodeId, accountHash: 'fixture', status: 'pending', waitTimedOut: true,
      take: { id: 'take', createdAt: 'now', prompt: 'Rail', mode: 'text-to-video' } });
  }
  if (scenario === 'review') {
    executor['providers'].generateImage = async () => ({ model: 'mock', outputs: [{ buffer: VALID_PNG_BUFFER, mimeType: 'image/png' }] });
    await executor.runNode(...ids, 'departure');
    executor['providers'].generateImage = async () => { calls++; throw new OpenDesignMediaError('image', 401, 'expired'); };
  }
  const { url } = await studio.listen(0, '127.0.0.1');
  const browser = await fixture.launchBrowser({ executablePath, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(url + '/projects/' + project.id + '/canvas/' + canvas.id);
  await page.waitForSelector('.react-flow__node');
  const run = executor.runWorkflow(...ids, { nodeIds: targets, stopOnError: false, concurrency: 1,
    ...(scenario === 'review' && { upscales: new Map([['window', {
      channel: 'mock', host: 'local', scale: 2, width: 64, height: 64, binding: '', order: '',
    }]]) }),
  });
  if (scenario === 'timeout') await assert.rejects(run, { name: 'VideoPendingError' });
  else if (schedule) await assert.rejects(run, Error);
  else if (scenario === 'review') await assert.rejects(run, OpenDesignMediaError);
  else await run;
  const job = executor.listJobs().find(j => j.kind === 'workflow')!;
  await page.waitForSelector('.otv-recovery');
  if (scenario === 'timeout') {
    executor['providers'].recoverVideo = async (_order, update) => { await update('failed'); return undefined; };
    await executor.recoverVideoOrder(project.id, 'order');
    await page.waitForFunction(() => !document.querySelector('.otv-recovery')?.textContent?.includes('Check original order ·'));
    assert.ok((await store.getProject(project.id)).videoOrders?.some(o => o.status === 'failed' && o.waitTimedOut));
  }
  if (scenario === 'review') {
    const plan = await reviewRun(store, ...ids, { nodeIds: ['departure'] }, (await store.getCanvas(...ids)).revision!,
      [], () => true, studio.providers);
    assert.equal(plan.rows[0].state, 'reuse');
  }
  if (scenario === 'cancel') {
    assert.equal(job.workflowFailures?.find(row => row.nodeId === 'video')?.reason, 'order');
    await page.waitForFunction(() => document.querySelector('.otv-recovery')?.textContent?.includes('Final shot'));
  }
  if (schedule) {
    assert.equal(job.workflowFailures?.find(row => row.nodeId === 'adapt-shot-1-vid')?.reason, 'order');
    assert.equal(job.workflowFailures?.find(row => row.nodeId === 'adapt-shot-2-vid')?.reason, 'skipped');
  }
  const retry = /Retry failed|只重跑/;
  const banner = () => page.$eval('.otv-recovery', el => el.textContent ?? '');
  if (scenario === 'simple') {
    await page.waitForFunction(() => document.querySelector('.otv-recovery')?.textContent?.includes('Retry failed'));
    assert.match(await banner(), /only \(3\)/);
    await page.click('.otv-recovery-list button');
    await page.waitForSelector('.react-flow__node.selected[data-id="platform"]');
    await store.addNode(...ids, { id: 'extra', type: 'text' });
    await page.reload();
    await page.waitForSelector('.otv-recovery');
  }
  assert.doesNotMatch(await banner(), retry);
  calls = 0;
  const response = await fetch(url + '/api/projects/' + project.id + '/canvases/' + canvas.id + '/run?wait=1', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nodeIds: schedule ? ['window'] : targets, retryOf: job.id, expectedRevision: (await store.getCanvas(...ids)).revision }),
  });
  assert.equal(response.status, 400, await response.text());
  assert.equal(calls, 0);
  if (screenshots) await page.screenshot({ path: path.join(screenshots, scenario + '-' + locale + '.png') });
});
