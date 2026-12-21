import assert from 'node:assert/strict';
import { videoOrderInputsChanged } from '../shared/video-order-inputs.ts';
import { VideoPendingError } from '../server/providers/errors.ts';
import fs from 'node:fs';
import { evaluateCanvasNodeAvailability } from '../web/src/components/canvas/nodeModelAvailability.ts';
import { matchMedia } from '../server/providers/media-model.ts';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { generateOpenAIVideo } from '../server/providers/compatible-video.ts';
import { collectConsumedNodeMediaRefs, mediaHealthKey, NodeValidationError, validateCanvasNodeMediaHealth } from '../shared/node-validation.ts';
import { captureRunInputs, reviewRun } from '../server/workflows/run-review.ts';
import { reviewModel, reviewRow, videoChoices } from '../shared/run-review.ts';
import { clientProject, ProjectStore } from '../server/projects/store.ts';
import { createWorkflowProviderAdapter, ProviderService } from '../server/providers/store.ts';
import { WorkflowExecutor } from '../server/workflows/executor.ts';
import { compatibleCatalog, readCompatibleCatalog } from '../shared/compatible-capabilities.ts';
import { modelMatchesMediaMode } from '../shared/model-capabilities.ts';
import { makeValidPng, VALID_MP4_BUFFER as video, VALID_WAV_BUFFER as audio } from './fixtures/media.ts';

const providerId = 'edit-studio';
const templateUrl = 'https://files.tapnow.art/clip.mp4';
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
  const responses: { onPost?: () => void; pending?: boolean } = {};
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === baseUrl + '/models') return Response.json({ data: [
      { ...row, id: 'studio/video-to-video' },
      ...['toggle', 'always-on'].map(audio_control => ({ ...row, id: 'audio-' + audio_control, capabilities: { ...capabilities, audio_control } })),
      row, { ...row, id: 'studio/video-extend' }, { id: 'plain', type: 'video-to-video' }, { id: 'generate', type: 'video' },
      { id: 'no-styles', type: 'video', capabilities: { ...capabilities, edit_reference_images: false, reference_images: true } },
    ] });
    calls.push(url);
    if (url === templateUrl) return new Response(video);
    if (init.method !== 'POST' && responses.pending) return Response.json({ id: 'take/one', status: 'queued' });
    if (init.method === 'POST') {
      if (uncertain) throw new Error('timeout');
      assert.ok(init.body instanceof FormData);
      posts.push(init.body);
      responses.onPost?.();
      const id = posts.length === 1 ? 'take/one' : 'take/' + posts.length;
      return Response.json({ id, status: posts.length === 1 && init.body.has('reference_images') ? 'queued' : 'completed' });
    }
    return url.endsWith('/content') ? new Response(video) : Response.json({ id: 'take/one', status: 'completed' });
  });
  return { service, calls, posts, root, responses };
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

test('workflow rejects a conflicting raw edit mode before generating any paid upstream clip', async t => {
  const { service, calls, root } = await setup(t);
  const store = new ProjectStore(root);
  const executor = new WorkflowExecutor(store, createWorkflowProviderAdapter(service));
  for (const mode of ['image-to-video', 'extend']) {
    const { project, canvas } = await store.createProject({ name: mode });
    const ids = [project.id, canvas.id] as const;
    const { node: upstream } = await store.addNode(...ids, { type: 'video', data: {
      model: 'generate', providerId, mode: 'text-to-video', prompt: 'Ocean',
    } });
    const { node: edit } = await store.addNode(...ids, { type: 'video', data: {
      model: 'studio/video-to-video', providerId, mode, prompt: request.prompt,
    } });
    await store.connectNodes(...ids, { source: upstream.id, target: edit.id });
    await assert.rejects(executor.runWorkflow(...ids, { all: true, concurrency: 1 }), /Conflicting video edit mode/);
    assert.deepEqual(calls, []);
  }
});

test('edits get a longer POST timeout and fingerprint the original bytes without rereading files', async t => {
  const { service, posts } = await setup(t);
  const deadlines = t.mock.method(AbortSignal, 'timeout');
  const reads = t.mock.method(File.prototype, 'arrayBuffer');
  const edit = { ...request, idempotencyKey: 'large-source' };
  await service.generateVideo(edit);
  assert.equal(posts.length, 1);
  assert.equal(reads.mock.callCount(), 0);
  assert.ok(deadlines.mock.calls.some(call => call.arguments[0] === 300_000));
  const changed = Buffer.from(video);
  changed[15] ^= 1; // Change only the MP4 minor version, keeping all streams intact.
  await assert.rejects(service.generateVideo({ ...edit, video: changed }), /different request/);
  assert.equal(posts.length, 1);
});

test('a corrupt source MP4 is identified as an input failure before submission', async t => {
  const { service, calls } = await setup(t);
  const { model: descriptor } = await service.resolveModel(model, 'video', providerId);
  await assert.rejects(generateOpenAIVideo({ ...request, baseUrl, descriptor, video: video.subarray(0, 28) }), /source MP4/i);
  assert.deepEqual(calls, []);
});

test('consistency images do not occupy style slots, reorder direct inputs or block a plain edit', async t => {
  const { service, root, posts } = await setup(t);
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'Style' });
  const ids = [project.id, canvas.id] as const;
  const source = await store.saveAssetBuffer(project.id, { kind: 'video', buffer: video, filename: 'clip.mp4' });
  const [locked, ...direct] = await Promise.all([makeValidPng(9), ...styles].map((buffer, i) =>
    store.saveAssetBuffer(project.id, { kind: 'image', buffer, filename: i + '.png' })));
  const actor = { id: 'actor', name: 'Actor', kind: 'character' as const, description: '', visualPrompt: 'blue scarf' };
  await store.updateProject(project.id, { entities: [{ ...actor, refAssetPath: locked.relativePath }] });
  await store.updateCanvas(...ids, { consistencyLock: { locked: true, characterIds: ['actor'] } });
  const executor = new WorkflowExecutor(store, createWorkflowProviderAdapter(service));
  const run = async (id: string, images: typeof direct) => {
    const { node } = await store.addNode(...ids, { type: 'video', data: {
      model: id, providerId, mode: request.mode, prompt: request.prompt, inputAssets: [source, ...images],
    } });
    const current = await store.getCanvas(...ids);
    const { model: descriptor } = await service.resolveModel(id, 'video', providerId);
    const entities = (await store.getProject(project.id)).entities;
    const refs = collectConsumedNodeMediaRefs(current, node, { entities, model: descriptor });
    assert.equal(validateCanvasNodeMediaHealth(current, node, {
      models: [descriptor], entities,
      mediaHealth: { [mediaHealthKey('image', locked.relativePath)]: {
        kind: 'image', relativePath: locked.relativePath, reason: 'missing',
      } },
    }), null);
    assert.deepEqual(refs.filter(ref => ref.kind === 'image').map(ref => ref.relativePath), images.map(img => img.relativePath));
    await executor.runNode(...ids, node.id, { requiredProviderId: providerId });
  };
  await run('plain', []);
  assert.equal(posts[0].has('reference_images'), false);
  await run(model, direct);
  const files = posts[1].getAll('reference_images') as File[];
  assert.deepEqual(await Promise.all(files.map(async file => Buffer.from(await file.arrayBuffer()))), styles);
  await store.updateProject(project.id, { entities: [{ ...actor, refAssetPath: 'assets/images/missing.png' }] });
  await run('plain', []);
  assert.equal(posts[2].has('reference_images'), false);
});

test('generation-only specifications do not block workflow edits or enter the multipart request', async t => {
  const { service, root, posts } = await setup(t);
  const { model: descriptor } = await service.resolveModel(model, 'video', providerId);
  const custom = { ...descriptor, capabilities: { ...descriptor.capabilities, durations: [5], resolutions: ['720p'] } };
  await service.upsertProvider({ id: providerId, customModels: [custom] });
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'Source dimensions' });
  const source = await store.saveAssetBuffer(project.id, { kind: 'video', buffer: video, filename: 'clip.mp4' });
  const { node } = await store.addNode(project.id, canvas.id, { type: 'video', data: {
    providerId, model, mode: request.mode, prompt: request.prompt, inputAssets: [source], durationSec: 3.5, resolution: '1080p',
  } });
  const executor = new WorkflowExecutor(store, createWorkflowProviderAdapter(service));
  await executor.runNode(project.id, canvas.id, node.id, { requiredProviderId: providerId });
  assert.deepEqual(videoChoices(node.data, custom), []);
  assert.ok(videoChoices({ ...node.data, mode: 'text-to-video' }, custom).length);
  assert.deepEqual([...posts[0].keys()], ['model', 'prompt', 'video']);
});

test('the edit sender accepts fractional source timing, while creation still requires whole seconds', async t => {
  const { service, posts } = await setup(t);
  await service.generateVideo({ ...request, duration: 3.5 });
  assert.equal(posts[0].has('seconds'), false);
  await assert.rejects(service.generateVideo({ ...request, video: undefined, model: 'generate', mode: 'text-to-video', duration: 3.5 }), /whole number/);
});

test('account and Atlas video edits retain locked character files in the request and run fingerprint', async t => {
  const { service, root } = await setup(t);
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'Character continuity' });
  const ids = [project.id, canvas.id] as const;
  const source = await store.saveAssetBuffer(project.id, { kind: 'video', buffer: video, filename: 'clip.mp4' });
  const locked = await store.saveAssetBuffer(project.id, { kind: 'image', buffer: styles[0], filename: 'actor.png' });
  const actor = { id: 'actor', name: 'Actor', kind: 'character' as const, description: '', visualPrompt: 'blue scarf', refAssetPath: locked.relativePath };
  await store.updateProject(project.id, { entities: [actor] });
  await store.updateCanvas(...ids, { consistencyLock: { locked: true, characterIds: ['actor'] } });
  const channels = [['opendesign-account', 'opendesign:happywan'], ['atlascloud', 'studio/video-to-video']] as const;
  const providers = channels.map(([id]) => ({ id, kind: id, name: id, enabled: true }));
  t.mock.method(service, 'resolveModel', async (id: string, modality: string, channel: string) => {
    const provider = providers.find(item => item.id === channel)!;
    return { provider, model: { id, modality, providerId: channel, providerKind: provider.kind } };
  });
  const executor = new WorkflowExecutor(store, {
    ...createWorkflowProviderAdapter(service),
    async generateVideo(input) {
      assert.equal(input.referenceImagePaths?.length, 1);
      assert.equal(input.referenceImagePaths[0], path.join(project.rootDir, locked.relativePath));
      return { model: input.model!, providerId: input.providerId, outputs: [{ buffer: video, mimeType: 'video/mp4' }] };
    },
  });
  for (const [channel, id] of channels) {
    const { node } = await store.addNode(...ids, { type: 'video', data: {
      providerId: channel, model: id, mode: request.mode, prompt: request.prompt, inputAssets: [source],
    } });
    const current = await store.getCanvas(...ids);
    const refs = collectConsumedNodeMediaRefs(current, node, { entities: [actor] });
    assert.deepEqual(refs.map(ref => ref.relativePath), [source.relativePath, locked.relativePath]);
    const { model: descriptor } = await service.resolveModel(id, 'video', channel);
    assert.equal(validateCanvasNodeMediaHealth(current, node, {
      models: [descriptor], entities: [actor],
      mediaHealth: { [mediaHealthKey('image', locked.relativePath)]: {
        kind: 'image', relativePath: locked.relativePath, reason: 'missing',
      } },
    })?.code, 'media_input_missing');
    const snapshot = await captureRunInputs(store, await store.getProject(project.id), current, node, undefined, undefined, descriptor);
    assert.equal(snapshot.files.length, 2);
    await executor.runNode(...ids, node.id);
  }
});

test('run review skips creation choices for inferred video edits but keeps explicit mode conflicts', async t => {
  const { service, root } = await setup(t);
  const id = 'studio/video-to-video';
  const { model: descriptor } = await service.resolveModel(id, 'video', providerId);
  const custom = { ...descriptor, capabilities: { ...descriptor.capabilities, durations: [5], resolutions: ['720p'] } };
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'Inferred edit' });
  const { node } = await store.addNode(project.id, canvas.id, { type: 'video', data: {
    providerId, model: id, prompt: request.prompt, durationSec: 3.5, resolution: '1080p',
  } });
  for (const mode of [undefined, '', 'image-to-video', 'extend']) {
    const data = { ...node.data, mode };
    const result = reviewRow(canvas, { ...node, data }, [custom], new Set([node.id]));
    assert.equal(result.state, mode ? 'blocked' : 'run');
    assert.equal(result.reason, mode ? 'spec' : undefined);
  }
});

test('local MP4 edits validate the original file with an upload-sized deadline and stream identical bytes', async t => {
  const { root, service, posts } = await setup(t);
  const { model: descriptor } = await service.resolveModel(model, 'video', providerId);
  const file = path.join(root, 'source clip.mp4');
  await writeFile(file, video);
  const spawn = t.mock.method(childProcess, 'spawn');
  syncBuiltinESMExports();
  t.after(() => { spawn.mock.restore(); syncBuiltinESMExports(); });
  const timers = t.mock.method(AbortSignal, 'timeout');
  const edit = { ...request, video: file, idempotencyKey: 'from-disk', baseUrl, descriptor };
  const tasks = new Map();
  await generateOpenAIVideo(edit, tasks);
  assert.ok(spawn.mock.calls.some(call => {
    const args = call.arguments[1] as string[];
    return args.includes('-abort_on') && args.includes(file);
  }));
  assert.equal(timers.mock.calls.filter(call => call.arguments[0] === 300_000).length, 2);
  assert.deepEqual(Buffer.from(await (posts[0].get('video') as File).arrayBuffer()), video);
  await generateOpenAIVideo({ ...edit, video }, tasks);
  assert.equal(posts.length, 1);
  await writeFile(file, video.subarray(0, 28));
  await assert.rejects(generateOpenAIVideo(edit), /source MP4/i);
  assert.equal(posts.length, 1);
});

test('locked edits resolve only at provider boundaries and always preserve the pinned channel', async t => {
  const { service, root, posts } = await setup(t);
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'Pinned edit' });
  const ids = [project.id, canvas.id] as const;
  const source = await store.saveAssetBuffer(project.id, { kind: 'video', buffer: video, filename: 'clip.mp4' });
  const locked = await store.saveAssetBuffer(project.id, { kind: 'image', buffer: styles[0], filename: 'locked.png' });
  await store.updateProject(project.id, { entities: [{
    id: 'actor', name: 'Actor', kind: 'character', description: '', visualPrompt: 'silver', refAssetPath: locked.relativePath,
  }] });
  await store.updateCanvas(...ids, { consistencyLock: { locked: true, characterIds: ['actor'] } });
  const { node } = await store.addNode(...ids, { type: 'video', data: {
    model: 'plain', providerId: 'atlascloud', mode: request.mode, prompt: request.prompt, inputAssets: [source],
  } });
  const adapter = createWorkflowProviderAdapter(service);
  const resolve = t.mock.method(service, 'resolveModel');
  const executor = new WorkflowExecutor(store, {
    ...adapter,
    async generateVideo(input) {
      assert.deepEqual(input.referenceImagePaths, [path.join(project.rootDir, locked.relativePath)]);
      return adapter.generateVideo(input);
    },
  });
  await executor.runNode(...ids, node.id, { requiredProviderId: providerId });
  assert.equal(resolve.mock.callCount(), 2);
  for (const { arguments: args } of resolve.mock.calls) {
    assert.equal(args[2], providerId);
    assert.ok(typeof args[4] === 'object' && args[4]?.requireProvider);
  }
  assert.equal(posts[0].has('reference_images'), false);
  assert.match(String(posts[0].get('prompt')), /silver/);
});

for (const control of ['always-on', 'toggle']) {
  test(control + ' audio models edit without creation controls in dispatch or multipart', async t => {
    const { service, posts } = await setup(t);
    const seen: unknown[] = [];
    await service.generateVideo({
      ...request, model: 'audio-' + control, duration: 3.5, resolution: 'invalid', generateAudio: true,
      beforeDispatch: async (_, spec) => { seen.push(spec); },
    });
    assert.deepEqual(seen, [undefined]);
    assert.deepEqual([...posts[0].keys()], ['model', 'prompt', 'video']);
  });
}

for (const selection of ['default', 'prefix', 'alias']) {
  test('run review resolves compatible video ' + selection + ' within its provider', async t => {
    const { service, root } = await setup(t);
    const { model: descriptor } = await service.resolveModel(model, 'video', providerId);
    await service.upsertProvider({ id: providerId, defaultVideoModel: model, customModels: [{
      ...descriptor, aliases: ['SnowCut'], capabilities: { ...descriptor.capabilities, durations: [5], resolutions: ['720p'] },
    }] });
    const models = await service.listModels({ providerId, modality: 'video' });
    const store = new ProjectStore(root);
    const { project, canvas } = await store.createProject({ name: selection });
    const selected = selection === 'default' ? undefined : selection === 'prefix' ? providerId + '/' + model : 'sNoWcUt';
    const { node } = await store.addNode(project.id, canvas.id, { type: 'video', data: {
      providerId, model: selected, mode: request.mode, prompt: request.prompt, durationSec: 3.5,
    } });
    const data = { ...node.data, model: selected };
    const found = reviewModel({ ...node, data }, models);
    assert.equal(found?.id, model);
    assert.equal(found?.providerId, providerId);
    assert.equal((await service.resolveModel(selected, 'video', providerId)).model.id, found.id);
    assert.equal(reviewModel({ ...node, data: { ...data, providerId: 'elsewhere' } }, models), undefined);
    assert.equal(reviewRow(canvas, { ...node, data }, models, new Set([node.id])).state, 'run');
  });
}

test('preflight and dispatch reject a resolved edit model conflicting with a saved mode', async t => {
  const { service, root, calls } = await setup(t);
  const id = 'studio/video-to-video';
  const { model: descriptor } = await service.resolveModel(id, 'video', providerId);
  await service.upsertProvider({ id: providerId, defaultVideoModel: id, customModels: [{
    ...descriptor, aliases: ['SnowCut'], supportedModes: ['video-to-video', 'text-to-video'],
  }] });
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'Conflicting aliases' });
  const adapter = createWorkflowProviderAdapter(service);
  for (const selected of ['Snowcut', undefined]) {
    const { node } = await store.addNode(project.id, canvas.id, { type: 'video', data: {
      providerId, model: selected, mode: 'text-to-video', prompt: 'Snow',
    } });
    await assert.rejects(adapter.validateMediaBindings([node]), /Conflicting video edit mode/);
    await assert.rejects(service.generateVideo({ ...request, model: selected, mode: 'text-to-video', video: undefined }),
      /Conflicting video edit mode/);
    assert.deepEqual(calls, []);
  }
});

test('a missing pinned channel never triggers an unpinned lookup during input collection', async t => {
  const { service, root, calls } = await setup(t);
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'Unavailable channel' });
  const ids = [project.id, canvas.id] as const;
  const source = await store.saveAssetBuffer(project.id, { kind: 'video', buffer: video, filename: 'clip.mp4' });
  await store.updateCanvas(...ids, { consistencyLock: { locked: true, characterIds: ['actor'] } });
  const { node } = await store.addNode(...ids, { type: 'video', data: {
    providerId, model, mode: request.mode, prompt: request.prompt, inputAssets: [source],
  } });
  const resolve = t.mock.method(service, 'resolveModel');
  const executor = new WorkflowExecutor(store, createWorkflowProviderAdapter(service));
  await assert.rejects(executor.runNode(...ids, node.id, { requiredProviderId: 'removed' }), /Required provider/);
  assert.equal(resolve.mock.callCount(), 1);
  const args = resolve.mock.calls[0].arguments;
  assert.equal(args[2], 'removed');
  assert.ok(typeof args[4] === 'object' && args[4]?.requireProvider);
  assert.deepEqual(calls, []);
});

async function inferredEdit(t: TestContext, selected?: string) {
  const fixture = await setup(t);
  const { root, service } = fixture;
  const id = 'studio/video-to-video';
  const { model: descriptor } = await service.resolveModel(id, 'video', providerId);
  await service.upsertProvider({ id: providerId, defaultVideoModel: id, customModels: [{
    ...descriptor, compatible: undefined, aliases: ['SnowCut'],
    capabilities: { ...descriptor.capabilities, durations: [5], resolutions: ['1080p'], defaultResolution: '1080p' },
  }] });
  const models = await service.listModels({ providerId, modality: 'video' });
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'Inferred compatible edit' });
  const ids = [project.id, canvas.id] as const;
  const source = await store.saveAssetBuffer(project.id, { kind: 'video', buffer: video, filename: 'clip.mp4' });
  const node = { id: 'edit', type: 'video' as const, position: { x: 0, y: 0 }, data: {
    nodeType: 'video' as const, status: 'idle' as const, label: 'Edit', title: 'Edit', providerId,
    model: selected, prompt: request.prompt, inputAssets: [source], durationSec: 3.5, resolution: '720p',
  } };
  await store.updateCanvas(...ids, { nodes: [node] });
  return { ...fixture, store, ids, source, node, models, id, canvas: await store.getCanvas(...ids) };
}

for (const selected of [undefined, 'sNoWcUt']) {
  test('review infers edit mode from the resolved ' + (selected ?? 'default') + ' model', async t => {
    const { canvas, node, models, id } = await inferredEdit(t, selected);
    for (const mode of [undefined, '', 'image-to-video']) {
      const target = { ...node, data: { ...node.data, mode } };
      assert.equal(reviewModel(target, models)?.id, id);
      const row = reviewRow(canvas, target, models, new Set([node.id]));
      assert.equal(row.state, mode ? 'blocked' : 'run');
    }
  });

  test('workflow keeps the source for an inferred ' + (selected ?? 'default') + ' edit', async t => {
    const { service, store, ids, node, source, posts, id } = await inferredEdit(t, selected);
    const executor = new WorkflowExecutor(store, createWorkflowProviderAdapter(service));
    if (selected) {
      const image = await store.saveAssetBuffer(ids[0], { kind: 'image', buffer: styles[0], filename: 'style.png' });
      await store.updateCanvas(...ids, { nodes: [{ ...node, data: { ...node.data, mode: '', inputAssets: [source, image] } }] });
      await executor.runWorkflow(...ids, { all: true, concurrency: 1, requiredProviderId: providerId });
    } else {
      await executor.runNode(...ids, node.id, { requiredProviderId: providerId });
    }
    assert.equal(posts.length, 1);
    assert.equal(posts[0].get('model'), id);
    assert.deepEqual(Buffer.from(await (posts[0].get('video') as File).arrayBuffer()), video);
    assert.equal(posts[0].has('reference_images'), Boolean(selected));
    assert.equal(posts[0].has('seconds') || posts[0].has('size'), false);
  });
}

test('inferred edits check source health', async t => {
  const { canvas, source, node, models } = await inferredEdit(t, 'snowcut');
  const health = validateCanvasNodeMediaHealth(canvas, node, {
    models, mediaHealth: { [mediaHealthKey('video', source.relativePath)]: {
      kind: 'video', relativePath: source.relativePath, reason: 'missing',
    } },
  });
  assert.equal(health?.code, 'media_input_missing');
});

test('run confirmation includes source bytes when the provider selects the edit model', async t => {
  const { canvas, source, models, store, ids } = await inferredEdit(t);
  const review = () => reviewRun(store, ...ids, { all: true }, canvas.revision!, models, () => true);
  const before = await review();
  const changed = Buffer.from(video);
  changed[15] ^= 1;
  await writeFile(path.join((await store.getProject(ids[0])).rootDir, source.relativePath), changed);
  assert.notEqual((await review()).signature, before.signature);
});

test('review and dispatch agree on unpinned duplicate IDs and aliases with a keyless candidate', async t => {
  const { node, models, id } = await inferredEdit(t);
  const active = models.find(m => m.id === id)!;
  const unavailable = { ...active, providerId: 'keyless', available: false };
  for (const model of [id, 'snowCUT']) {
    const entries = [unavailable, active];
    const target = { ...node, data: { ...node.data, model, providerId: undefined } };
    const route = matchMedia(entries, 'video', { model });
    assert.equal(route.entry, active);
    assert.equal(reviewModel(target, entries), route.entry);
    assert.equal(reviewModel({ ...target, data: { ...target.data, providerId: 'keyless' } }, entries), unavailable);
    assert.equal(reviewModel(target, [active, { ...active, providerId: 'other' }]), undefined);
  }
});

test('edits never request a creation spec confirmation for a nonstandard default resolution', async t => {
  const { service, node, models, id } = await inferredEdit(t);
  const providers = await service.listProviders();
  for (const model of [id, undefined, 'SnowCut']) {
    for (const mode of [undefined, 'video-to-video']) {
      const availability = evaluateCanvasNodeAvailability({
        node: { ...node, data: { ...node.data, model, mode, durationSec: 5, resolution: undefined } },
        models, providers, accountStatus: null, modelsLoaded: true, modelWarnings: [], forExecution: true, isZh: false,
      });
      assert.ok(availability.ready);
      assert.equal(availability.videoSpec, undefined);
    }
  }
});

test('opening a source that disappeared after stat never reveals its path', async t => {
  const { root, service, calls } = await setup(t);
  const file = path.join(root, 'private clip.mp4');
  await writeFile(file, video);
  const { model: descriptor } = await service.resolveModel(model, 'video', providerId);
  const open = t.mock.method(fs, 'openAsBlob', async () => {
    throw new Error('ENOENT: no such file or directory, stat ' + file);
  });
  syncBuiltinESMExports();
  t.after(() => { open.mock.restore(); syncBuiltinESMExports(); });
  await assert.rejects(generateOpenAIVideo({ ...request, baseUrl, descriptor, video: file }),
    { message: 'Cannot read source video.' });
  assert.equal(open.mock.callCount(), 1);
  assert.deepEqual(calls, []);
});

test('a source header read error does not expose the file path', async t => {
  const { root, service, calls } = await setup(t);
  const file = path.join(root, 'private clip.mp4');
  await writeFile(file, video);
  const { model: descriptor } = await service.resolveModel(model, 'video', providerId);
  const read = t.mock.method(Blob.prototype, 'arrayBuffer', async () => { throw new Error('Cannot read ' + file); });
  await assert.rejects(generateOpenAIVideo({ ...request, baseUrl, descriptor, video: file }),
    { message: 'Cannot read source video.' });
  assert.equal(read.mock.callCount(), 1);
  assert.deepEqual(calls, []);
});

for (const phase of ['review', 'execution']) {
  test(phase + ' localizes an inferred edit template video without modifying the graph', async t => {
    const { store, ids, node, service, source, models, posts, calls } = await inferredEdit(t, phase === 'review' ? 'SnowCut' : undefined);
    const ref = { ...source, url: templateUrl, relativePath: 'remote/clip.mp4' };
    const upstream = { ...node, id: 'template', data: { ...node.data, inputAssets: [], outputAssets: [ref] } };
    const edit = { ...node, data: { ...node.data, inputAssets: [] } };
    await store.updateCanvas(...ids, { nodes: [upstream, edit], edges: [{ id: 'source', source: upstream.id, target: edit.id }] });
    const canvas = await store.getCanvas(...ids);
    if (phase === 'review') {
      const snapshot = await captureRunInputs(store, await store.getProject(ids[0]), canvas, edit, undefined, undefined, reviewModel(edit, models));
      assert.equal(snapshot.files.length, 1);
    } else {
      await new WorkflowExecutor(store, createWorkflowProviderAdapter(service)).runNode(...ids, node.id);
      assert.deepEqual(Buffer.from(await (posts[0].get('video') as File).arrayBuffer()), video);
    }
    assert.equal(calls.filter(url => url === templateUrl).length, 1);
    assert.equal((await store.getCanvas(...ids)).nodes[0].data.outputAssets?.[0].relativePath, ref.relativePath);
  });
}

async function pendingEdit(t: TestContext, explicit = false) {
  const fixture = await inferredEdit(t, explicit ? model : 'SnowCut');
  const { store, ids, node, service, responses } = fixture;
  if (explicit) {
    await store.updateCanvas(...ids, { nodes: [{ ...node, data: { ...node.data, mode: 'video-to-video' } }] });
  }
  const executor = new WorkflowExecutor(store, createWorkflowProviderAdapter(service));
  const controller = new AbortController();
  responses.onPost = () => controller.abort();
  await assert.rejects(executor.runNode(...ids, node.id, { signal: controller.signal }));
  responses.onPost = undefined;
  responses.pending = true;
  const project = await store.getProject(ids[0]);
  const order = project.videoOrders![0];
  assert.equal(order.status, 'pending');
  await store.addProjectCost(ids[0], 0, { ...order, waitTimedOut: true });
  return { ...fixture, executor, project, order };
}

test('switching an inferred source is visible to client and server while the original order remains pending', async t => {
  const { store, ids, node, executor, project, posts } = await pendingEdit(t);
  const replacement = await store.saveAssetBuffer(ids[0], { kind: 'video', buffer: video, filename: 'new.mp4' });
  const changed = { ...node, data: { ...node.data, inputAssets: [replacement] } };
  await store.updateCanvas(...ids, { nodes: [changed] });
  const canvas = await store.getCanvas(...ids);
  const receipt = clientProject(project).videoOrders![0];
  assert.equal(videoOrderInputsChanged(receipt, project, canvas, node), false);
  assert.equal(videoOrderInputsChanged(receipt, project, canvas, changed), true);
  await assert.rejects(executor.runNode(...ids, node.id), e => e instanceof VideoPendingError && e.inputsChanged);
  assert.equal(posts.length, 1);
});

test('a failed timed-out edit can use a replacement source without confirming a duplicate order', async t => {
  const { store, ids, node, executor, order, posts, responses } = await pendingEdit(t);
  await store.addProjectCost(ids[0], 0, { ...order, status: 'failed', waitTimedOut: true });
  const replacement = await store.saveAssetBuffer(ids[0], { kind: 'video', buffer: video, filename: 'new.mp4' });
  await store.updateCanvas(...ids, { nodes: [{ ...node, data: { ...node.data, inputAssets: [replacement] } }] });
  responses.pending = false;
  await executor.runNode(...ids, node.id);
  assert.equal(posts.length, 2);
});

test('adding a lock image does not switch an explicit compatible edit order', async t => {
  const { store, ids, order } = await pendingEdit(t, true);
  await store.updateProject(ids[0], { entities: [{
    id: 'actor', kind: 'character', name: 'Actor', description: '', visualPrompt: 'silver', refAssetPath: 'assets/actor.png',
  }] });
  await store.updateCanvas(...ids, { consistencyLock: { locked: true, characterIds: ['actor'] } });
  const canvas = await store.getCanvas(...ids);
  assert.equal(videoOrderInputsChanged(order, await store.getProject(ids[0]), canvas, canvas.nodes[0]), false);
});

test('an inferred edit without a source reports the missing video instead of a synthetic mode conflict', async t => {
  const { store, ids, node, service, posts } = await inferredEdit(t, 'SnowCut');
  await store.updateCanvas(...ids, { nodes: [{ ...node, data: { ...node.data, inputAssets: [] } }] });
  await assert.rejects(new WorkflowExecutor(store, createWorkflowProviderAdapter(service)).runNode(...ids, node.id),
    e => e instanceof NodeValidationError && e.code === 'video_v2v_missing_video');
  assert.equal(posts.length, 0);
});

test('an inferred edit with a missing source fails as media validation before submission', async t => {
  const { store, ids, node, service, source, posts } = await inferredEdit(t);
  await rm(path.join((await store.getProject(ids[0])).rootDir, source.relativePath));
  await assert.rejects(new WorkflowExecutor(store, createWorkflowProviderAdapter(service)).runNode(...ids, node.id),
    e => e instanceof NodeValidationError && e.code === 'media_input_missing');
  assert.equal(posts.length, 0);
});

test('a switched draft with a corrupt source still checks the original order first', async t => {
  const { store, ids, node, executor, project, source, posts, order } = await pendingEdit(t);
  await writeFile(path.join(project.rootDir, source.relativePath), 'invalid');
  await store.updateCanvas(...ids, { nodes: [{ ...node, data: { ...node.data, durationSec: 8 } }] });
  await assert.rejects(executor.runNode(...ids, node.id), e => e instanceof VideoPendingError && e.inputsChanged);
  await assert.rejects(executor.runNode(...ids, node.id, { confirmedVideoOrderId: order.id }),
    e => e instanceof NodeValidationError && e.code === 'media_input_corrupt');
  assert.equal(posts.length, 1);
});

for (const denial of [{ video_edits: false }, { protocol: 'ark-video' }, { edit_reference_images: false }]) {
  test('duplicate catalog rows respect ' + JSON.stringify(denial), () => {
    const duplicate = { id: model, type: 'video', capabilities: denial };
    const [entry] = compatibleCatalog({ providerId, baseUrl }, readCompatibleCatalog([row, duplicate]));
    if ('edit_reference_images' in denial) {
      assert.ok(entry.supportedModes?.includes('video-to-video'));
      assert.equal(entry.compatible?.declared.supportsVideoEditImages, false);
      assert.ok(!entry.supportsReferenceImages);
    } else {
      assert.ok(!entry.supportedModes?.includes('video-to-video'));
    }
  });
}
