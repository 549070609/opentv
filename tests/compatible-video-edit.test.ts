import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { ProjectStore } from '../server/projects/store.ts';
import { createWorkflowProviderAdapter, ProviderService } from '../server/providers/store.ts';
import { WorkflowExecutor } from '../server/workflows/executor.ts';
import { compatibleCatalog, readCompatibleCatalog } from '../shared/compatible-capabilities.ts';
import { modelMatchesMediaMode } from '../shared/model-capabilities.ts';
import { makeValidPng, VALID_MP4_BUFFER as video, VALID_WAV_BUFFER as audio } from './fixtures/media.ts';

const providerId = 'edit-studio';
const baseUrl = 'https://edit.example.invalid/v1';
const model = 'studio-v1';
const request = { providerId, model, mode: 'video-to-video', prompt: 'Make it snow', video };
const styles = [makeValidPng(1, 2, 3), makeValidPng(4, 5, 6)];
const capabilities = { supported_modes: ['video-to-video'], edit_reference_images: true, max_input_images: 2 };
const row = { id: model, type: 'video', capabilities };

async function setup(t: TestContext, uncertain = false) {
  const root = await mkdtemp(path.join(tmpdir(), 'opentv-video-edit-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const service = new ProviderService(path.join(root, 'config.json'));
  await service.upsertProvider({ id: 'opendesign-account', enabled: false });
  await service.upsertProvider({ id: providerId, kind: 'openai-compatible', baseUrl, apiKey: 'fixture' });
  const calls: string[] = [];
  const posts: FormData[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === baseUrl + '/models') return Response.json({ data: [
      row, { ...row, id: 'studio/video-extend' }, { id: 'plain', type: 'video-to-video' }, { id: 'generate', type: 'video' },
      { id: 'no-styles', type: 'video', capabilities: { ...capabilities, edit_reference_images: false, reference_images: true } },
    ] });
    calls.push(url);
    if (init.method === 'POST') {
      if (uncertain) throw new Error('timeout');
      assert.ok(init.body instanceof FormData);
      posts.push(init.body);
      return Response.json({ id: 'take/one', status: 'queued' });
    }
    return url.endsWith('/content') ? new Response(video) : Response.json({ id: 'take/one', status: 'completed' });
  });
  return { service, calls, posts, root };
}

test('edits require an explicit mode and a sender, never imply extension or frame generation', () => {
  const [edit, limitOnly, disabled, conflict, unknown, denied] = compatibleCatalog({ providerId, baseUrl }, readCompatibleCatalog([
    row, { id: 'limit', type: 'video', capabilities: { max_input_videos: 1 } },
    { ...row, id: 'disabled', capabilities: { ...capabilities, max_input_videos: 0 } },
    { ...row, id: 'conflict', protocol: 'ark-video' }, { ...row, id: 'unknown', protocol: 'other-video' },
    { ...row, id: 'denied', capabilities: { ...capabilities, video_edits: false } },
  ]));
  assert.deepEqual(edit.supportedModes, ['video-to-video']);
  assert.equal(edit.capabilities?.maxInputVideos, 1);
  assert.equal(modelMatchesMediaMode(edit, 'video', 'video-extend'), false);
  assert.equal(modelMatchesMediaMode(edit, 'video', 'first-last-frame'), false);
  assert.equal(modelMatchesMediaMode(edit, 'video', 'reference-to-video'), false);
  for (const other of [limitOnly, disabled, conflict, unknown, denied]) {
    assert.equal(modelMatchesMediaMode(other, 'video', 'video-to-video'), false);
  }
  const [manual] = compatibleCatalog({ providerId, baseUrl, customModels: [{
    ...edit, compatible: undefined, capabilities: { maxInputImages: 4 },
  }] }, readCompatibleCatalog([row]));
  assert.equal(manual.capabilities?.maxInputImages, 2);
  assert.deepEqual(manual.supportedModes, ['video-to-video']);
  for (const [url, id] of [['https://ark.cn-beijing.volces.com/api/v3', 'doubao-seedance-2-5-flash-261115'],
    ['https://api.agnes-ai.cn/v1', 'agnes-video-2.5']]) {
    const [native] = compatibleCatalog({ providerId, baseUrl: url }, readCompatibleCatalog([{ ...row, id }]));
    assert.equal(native.available, false);
  }
});

test('workflow posts the actual source MP4 and ordered styles once, then uses the normal job route', async t => {
  const { service, calls, posts, root } = await setup(t);
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'Snow' });
  const source = await store.saveAssetBuffer(project.id, { kind: 'video', category: 'video', buffer: video, filename: 'private.mp4' });
  const images = await Promise.all(styles.map((buffer, i) => store.saveAssetBuffer(project.id, {
    kind: 'image', category: 'image', buffer, filename: 'style-' + i + '.png',
  })));
  const executor = new WorkflowExecutor(store, createWorkflowProviderAdapter(service));
  const run = async (inputAssets: typeof source[], selected = model) => {
    const { node } = await store.addNode(project.id, canvas.id, { type: 'video', data: {
      model: selected, providerId, prompt: request.prompt, mode: request.mode, inputAssets,
    } });
    await executor.runNode(project.id, canvas.id, node.id, { requiredProviderId: providerId });
  };
  await assert.rejects(run([source, { ...source, id: 'other' }]), /one source video/);
  await assert.rejects(run([source, { ...source, kind: 'audio', relativePath: 'assets/missing.wav' }]), /audio track/);
  await assert.rejects(run([source, ...images], 'studio/video-extend'), /Conflicting video edit mode/);
  await run([source, ...images]);
  assert.deepEqual(calls, ['/videos/edits', '/videos/take%2Fone', '/videos/take%2Fone/content'].map(route => baseUrl + route));
  const [form] = posts;
  assert.deepEqual([...form.keys()], ['model', 'prompt', 'video', 'reference_images', 'reference_images']);
  assert.equal(form.get('model'), model);
  assert.equal(form.get('prompt'), request.prompt);
  const file = form.get('video') as File;
  assert.equal(file.name, 'source.mp4');
  assert.equal(file.type, 'video/mp4');
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), video);
  for (const [index, style] of form.getAll('reference_images').entries()) {
    assert.deepEqual(Buffer.from(await (style as File).arrayBuffer()), styles[index]);
  }
});

test('plain edits use only model, prompt and video, and a replay never posts again', async t => {
  const { service, posts } = await setup(t);
  const edit = { ...request, model: 'plain', generateAudio: true, idempotencyKey: 'one' };
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await service.generateVideo(edit)).predictionId, 'take/one');
  }
  assert.equal(posts.length, 1);
  assert.deepEqual([...posts[0].keys()], ['model', 'prompt', 'video']);
});

test('unsupported combinations, bad inputs and conflicting modes never dispatch', async t => {
  const { service, calls } = await setup(t);
  for (const patch of [
    { video: undefined }, { video: Buffer.from('broken') }, { video: 'https://example.invalid/source.mp4' },
    { model: 'generate' }, { mode: 'video-extend' }, { nodeMode: 'extend' }, { mode: 'text-to-video' },
    { image: styles[0] }, { lastImage: styles[0] }, { audio },
    { model: 'no-styles', referenceImages: styles }, { referenceImages: [...styles, styles[0]] },
    { referenceImages: [Buffer.from('broken')] }, { extraParams: { omni_reference_task_type: 'extend' } },
  ]) await assert.rejects(service.generateVideo({ ...request, ...patch }));
  assert.deepEqual(calls, []);
});

test('uncertain edit acceptance never falls back or creates a second job', async t => {
  const { service, calls } = await setup(t, true);
  const edit = { ...request, idempotencyKey: 'unknown', referenceImages: styles };
  await assert.rejects(service.generateVideo(edit), /timeout/);
  await assert.rejects(service.generateVideo(edit), /outcome unknown/);
  assert.deepEqual(calls, [baseUrl + '/videos/edits']);
});
