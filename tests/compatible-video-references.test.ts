import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test, type TestContext } from 'node:test';
import { compatibleCatalog, readCompatibleCatalog } from '../shared/compatible-capabilities.ts';
import { reconcileEdgesForNodeMode } from '../shared/canvas-ports.ts';
import { collectConsumedNodeMediaRefs, validateCanvasNodeInputs } from '../shared/node-validation.ts';
import type { CanvasDocument, CanvasNode, ProviderConfig } from '../shared/types.ts';
import { videoOrderInputKey } from '../shared/video-order-inputs.ts';
import { referenceBase, referenceIssue, type VideoReferences } from '../shared/video-references.ts';
import { generateCompatibleVideo } from '../server/providers/compatible-video.ts';
import { prepareReferences, publicMedia, referenceReview } from '../server/providers/reference-inputs.ts';
import { lookupReferenceVideo } from '../server/providers/reference-video.ts';
import { resolveMediaBinaries } from '../server/media/ffmpeg.ts';
import { ProviderService, createWorkflowProviderAdapter } from '../server/providers/store.ts';
import { WorkflowExecutor } from '../server/workflows/executor.ts';
import { confirmRun, reviewRun } from '../server/workflows/run-review.ts';
import { ProjectStore } from '../server/projects/store.ts';
import { makeValidWav, VALID_MP4_BUFFER, VALID_PNG_BUFFER, VALID_WAV_BUFFER } from './fixtures/media.ts';

const mode = 'reference-to-video';
const channel = { providerId: 'studio', baseUrl: 'https://api.dev.runwayml.com/v1' };
const provider: ProviderConfig = { id: channel.providerId, kind: 'openai-compatible', name: 'Studio', enabled: true,
  baseUrl: channel.baseUrl, apiKey: 'offline' };
const model = 'seedance2';
const [descriptor] = compatibleCatalog(channel, readCompatibleCatalog([{ id: model }]));
const empty: VideoReferences = { videos: [], audio: [], links: [] };
const options = { ...channel, apiKey: 'offline', model, descriptor, mode, prompt: 'Ocean', duration: 5, resolution: '720p' };
const link = 'https://93.184.216.34/';
const links = [{ kind: 'video' as const, url: link + 'waves.mp4' }, { kind: 'audio' as const, url: link + 'sea.wav?sig=private' }];

async function files(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'otv-references-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const video = join(dir, 'video.mp4'), audio = join(dir, 'audio.wav');
  await writeFile(video, VALID_MP4_BUFFER);
  await writeFile(audio, VALID_WAV_BUFFER);
  return { dir, video, audio };
}

function serve(t: TestContext, statusCode = 200) {
  return t.mock.method(https, 'get', (url: URL, options: https.RequestOptions, done: (res: Readable) => void) => {
    assert.equal(options.headers, undefined);
    assert.equal(options.agent, false);
    const stream = Readable.from([url.pathname.endsWith('.wav') ? VALID_WAV_BUFFER : VALID_MP4_BUFFER]);
    done(Object.assign(stream, { statusCode, headers: {} }));
    return stream;
  });
}

test('reference senders require an exact channel and model, respecting narrower catalog limits and conflicts', () => {
  assert.equal(descriptor.compatible?.protocol, 'runway-reference');
  assert.deepEqual(descriptor.supportedModes, [mode]);
  const relay = { ...channel, baseUrl: 'https://relay.example/prefix/v1/' };
  assert.equal(referenceBase(relay.baseUrl, 'runway-reference'), 'https://relay.example/prefix/v1');
  assert.equal(referenceBase('https://relay.example/prefix/api/v1', 'openrouter-reference'), 'https://relay.example/prefix/api/v1');
  const customModels = [{ ...descriptor, compatible: { source: 'manual' as const, protocol: 'runway-reference' as const,
    declared: { protocol: 'runway-reference' as const, maxInputVideos: 10 } } }];
  const [plain] = compatibleCatalog(relay, readCompatibleCatalog([{ id: model, type: 'video' }]));
  assert.equal(plain.available, false);
  const resolve = (row: object, baseUrl = relay.baseUrl) => compatibleCatalog({ ...relay, baseUrl, customModels },
    readCompatibleCatalog([{ id: model, ...row }]))[0];
  const limited = resolve({ capabilities: { max_input_videos: 1, max_input_audio: 0 } });
  assert.equal(limited.capabilities?.maxInputVideos, 1);
  assert.equal(referenceIssue(limited, 1, { ...empty, links }), 'video_ref_unsupported');
  assert.equal(resolve({ available: false }).available, false);
  assert.equal(resolve({ protocol: 'openai-videos' }).available, false);
  assert.equal(resolve({ supported_modes: ['image-to-video'] }).available, false);
  for (const url of ['https://name@relay.example', 'http://relay.example', 'https://relay.example/v2',
    'https://relay.example/v1?', 'https://relay.example/v1#']) assert.equal(resolve({}, url).available, false);
});

test('invalid links describe the selected channel in canvas and server validation', () => {
  const baseUrl = 'https://openrouter.ai/api/v1';
  const [router] = compatibleCatalog({ ...channel, baseUrl }, readCompatibleCatalog([{ id: 'bytedance/seedance-2.0' }]));
  const bad = [{ kind: 'video' as const, url: 'http://media.example/invalid' }];
  const refs = { ...empty, links: bad };
  for (const model of [descriptor, router]) {
    const local = model === descriptor;
    const code = local ? 'video_ref_local' : 'video_ref_https';
    const node = { id: 'shot', type: 'video', data: { mode, model: model.id, providerId: channel.providerId,
      prompt: 'Waves', referenceLinks: bad } } as CanvasNode;
    const canvas = { nodes: [node], edges: [] } as unknown as CanvasDocument;
    const validate = (locale: 'zh-CN' | 'en-US' | 'ja-JP' | 'ko-KR') =>
      validateCanvasNodeInputs(canvas, node, { models: [model], locale });
    assert.equal(validate('en-US')?.code, code);
    assert.equal(validate('en-US')?.message, local
      ? 'Local clips are encoded and sent to this channel, up to 5 MB each. You can also use public HTTPS links.'
      : 'This channel requires accessible HTTPS links. Local media has not been uploaded.');
    assert.equal(validate('zh-CN')?.message, local
      ? '本地音视频会编码后发送给该渠道，每个最多 5 MB；也可以填写公网 HTTPS 链接。'
      : '该渠道需要可访问的 HTTPS 素材链接，本地文件尚未上传。');
    assert.match(validate('ja-JP')!.message, local ? /エンコード後/ : /アップロードされていません/);
    assert.match(validate('ko-KR')!.message, local ? /인코딩 후/ : /업로드되지 않았습니다/);
    assert.throws(() => referenceReview(model, local ? provider : { ...provider, baseUrl }, 0, refs),
      { code, message: validate('en-US')!.message });
  }
  assert.equal(referenceIssue(undefined, 0, refs), 'video_ref_unsupported');
});

test('local references preserve spatial order, duplicates, roles, planned inputs and order changes', () => {
  const target = { id: 'shot', type: 'video', data: { mode, providerId: channel.providerId, model, prompt: 'Waves' } } as CanvasNode;
  const sources = ['video', 'audio', 'video'].map((kind, i) => ({
    id: 'src' + i, type: kind, position: { x: 0, y: 300 - i * 100 },
    data: { outputAssets: [{ kind, id: 'asset' + i, relativePath: 'assets/' + i }] },
  })) as CanvasNode[];
  const edges = sources.map(source => ({ id: source.id, source: source.id, target: target.id, targetHandle: 'ref_' + source.type }));
  const canvas = { nodes: [...sources, target], edges } as CanvasDocument;
  const validate = () => validateCanvasNodeInputs(canvas, target, { models: [descriptor] });
  assert.equal(validate(), null);
  assert.deepEqual(collectConsumedNodeMediaRefs(canvas, target).map(r => r.relativePath), ['assets/2', 'assets/0', 'assets/1']);
  const key = () => videoOrderInputKey({ aspectRatio: '16:9' }, canvas, target);
  const original = key();
  sources[2].position.y = 500;
  assert.notEqual(key(), original);
  target.data.referenceLinks = links;
  assert.doesNotMatch(key(), /sig=private/);
  target.data.mode = 'lipsync';
  assert.deepEqual(reconcileEdgesForNodeMode(target, edges, new Map(sources.map(n => [n.id, n]))).edges, edges);
  assert.ok(validate());
  target.data.mode = mode;
  edges[0].targetHandle = 'video';
  assert.equal(validate()?.code, 'video_ref_role');
  edges[0].targetHandle = 'ref_video';
  sources[0].data.outputAssets = [];
  assert.ok(validate());
  assert.equal(validateCanvasNodeInputs(canvas, target, { models: [descriptor], plannedUpstreamNodeIds: new Set(['src0']) }), null);
});

test('Runway checks real local media, totals and binding before posting once, with independent audio references', async t => {
  const { dir, video, audio } = await files(t);
  const second = join(dir, 'long.wav');
  await writeFile(second, makeValidWav(8));
  const refs = { videos: [video], audio: [audio, second], links: [] };
  const review = referenceReview(descriptor, provider, 1, refs);
  const tasks = new Map();
  let dispatches = 0;
  const payloads: Record<string, any>[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, channel.baseUrl + '/text_to_video');
    assert.equal(init.redirect, 'error');
    assert.equal(new Headers(init.headers).get('X-Runway-Version'), '2024-11-06');
    payloads.push(JSON.parse(String(init.body)));
    return new Response('private', { status: 503 });
  });
  const request = { ...options, referenceImages: [VALID_PNG_BUFFER], referenceReview: review, references: refs,
    idempotencyKey: 'local', beforeDispatch: async () => { dispatches++; } };
  for (const patch of [{ referenceReview: undefined }, { apiKey: 'different' }, { image: video }, { audio }, { mode: 'lipsync' },
    { references: { ...refs, videos: [audio] } }, { references: { ...refs, videos: [join(dir, 'missing')] } },
    { references: { ...refs, audio: [second, second] } }, { references: { ...refs, videos: [video, video, video, video] } }]) {
    await assert.rejects(generateCompatibleVideo({ ...request, ...patch }, tasks));
  }
  assert.equal(dispatches, 0);
  assert.equal(payloads.length, 0);
  await assert.rejects(generateCompatibleVideo(request, tasks), /503/);
  await assert.rejects(generateCompatibleVideo(request, tasks), /outcome unknown/);
  assert.equal(dispatches, 1);
  assert.equal(payloads.length, 1);
  const body = payloads[0];
  assert.equal(body.references[0].uri, 'data:image/png;base64,' + VALID_PNG_BUFFER.toString('base64'));
  assert.equal(body.referenceVideos[0].type, 'video');
  assert.equal(body.referenceAudio.length, 2);
  assert.equal(body.referenceAudio[0].uri, 'data:audio/wav;base64,' + VALID_WAV_BUFFER.toString('base64'));
  assert.equal(body.audio, false);
  assert.equal(body.generate_audio, undefined);
  assert.equal(body.ratio, '1280:720');
  assert.equal(body.promptText, 'Ocean');
  assert.equal((await prepareReferences([], { ...empty, audio: [audio] }))[0].type, 'audio');
  await writeFile(audio, Buffer.alloc(3_750_001));
  await assert.rejects(prepareReferences([], { ...empty, audio: [audio] }));
});

test('OpenRouter sends ordered HTTPS links only, records acceptance before rejecting a foreign polling host', async t => {
  const get = serve(t);
  const baseUrl = 'https://openrouter.ai/api/v1';
  const model = 'bytedance/seedance-2.0';
  const [descriptor] = compatibleCatalog({ ...channel, baseUrl }, readCompatibleCatalog([{ id: model }]));
  const references = { ...empty, links };
  const referenceReviewData = referenceReview(descriptor, { ...provider, baseUrl }, 0, references);
  const statuses: string[] = [];
  const fetch = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, baseUrl + '/videos');
    assert.equal(init.redirect, 'error');
    const body = JSON.parse(String(init.body));
    assert.equal(body.task, 'generate');
    assert.deepEqual(body.input_references, links.map(({ kind, url }) => ({ type: kind + '_url', [kind + '_url']: { url } })));
    return Response.json({ id: 'task-1', polling_url: 'https://other.example/api/v1/videos/task-1' }, { status: 202 });
  });
  const request = { ...options, model, baseUrl, descriptor, references, referenceReview: referenceReviewData };
  assert.equal(referenceIssue(descriptor, 1, { ...empty, audio: ['a.wav'] }), 'video_ref_https');
  await assert.rejects(generateCompatibleVideo({ ...request, onReceipt: async receipt => { statuses.push(receipt.status); } }, new Map()), /region/);
  assert.deepEqual(statuses, ['pending']);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(get.mock.callCount(), 2);
});

test('public input and output reads reject private addresses, redirects and oversized responses', async t => {
  const get = serve(t, 302);
  const signal = new AbortController().signal;
  for (const url of ['https://localhost/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://10.1.1.1/x', 'http://93.184.216.34/x']) {
    await assert.rejects(publicMedia(url, 500, signal));
  }
  assert.equal(get.mock.callCount(), 0);
  await assert.rejects(publicMedia(link, 500, signal));
  assert.equal(get.mock.callCount(), 1);
  get.mock.restore();
  serve(t);
  await assert.rejects(publicMedia(link, 1, signal));
});

test('a confirmed Runway workflow binds the key, saves the ordered receipt and recovers using GET only', async t => {
  const { dir } = await files(t);
  const store = new ProjectStore(dir);
  const service = new ProviderService(join(dir, 'config.json'));
  await service.upsertProvider({ id: 'opendesign-account', enabled: false });
  await service.upsertProvider({ ...provider, customModels: [{ ...descriptor, compatible: undefined }] });
  const { project, canvas } = await store.createProject({ name: 'References' });
  const asset = await store.saveAssetBuffer(project.id, { filename: 'clip.mp4', kind: 'video', buffer: VALID_MP4_BUFFER, role: 'reference' });
  const { node } = await store.addNode(project.id, canvas.id, { type: 'video', data: {
    model, mode, providerId: channel.providerId, prompt: 'Waves', inputAssets: [asset],
  } });
  const ids = [project.id, canvas.id] as const;
  const current = await store.getCanvas(...ids);
  const models = await service.listModels({ providerId: channel.providerId });
  const review = await reviewRun(store, ...ids, { nodeIds: [node.id] }, current.revision!, models, () => true, service);
  const checked = confirmRun(review, { signature: review.signature, selections: {} }, current, models, project);
  const executor = new WorkflowExecutor(store, createWorkflowProviderAdapter(service));
  const abort = new AbortController();
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(url);
    if (init.method === 'POST') {
      abort.abort();
      return Response.json({ id: 'job-1' });
    }
    return Response.json({ id: 'job-1', status: 'SUCCEEDED', output: [link + 'result.mp4'] });
  });
  const run = () => executor.runNode(...ids, node.id, { referenceReviews: checked.referenceReviews, signal: abort.signal });
  await assert.rejects(executor.runNode(...ids, node.id), /Review/);
  await service.upsertProvider({ id: provider.id, apiKey: 'changed' });
  await assert.rejects(run(), /Review/);
  assert.equal(calls.length, 0);
  await service.upsertProvider({ id: provider.id, apiKey: provider.apiKey });
  await assert.rejects(run());
  const order = (await store.getProject(project.id)).videoOrders?.[0];
  assert.ok(order);
  assert.equal(order.compatible?.protocol, 'runway-reference');
  assert.match(order.inputKey!, /video/);
  serve(t);
  const recover = () => service.recoverVideo(order, async () => {});
  assert.deepEqual(await recover(), VALID_MP4_BUFFER);
  await service.upsertProvider({ id: provider.id, apiKey: 'changed' });
  await assert.rejects(recover(), { name: 'VideoRecoveryAccessError' });
  assert.deepEqual(calls, [channel.baseUrl + '/text_to_video', channel.baseUrl + '/tasks/job-1']);
});

test('OpenRouter recovery checks the task before using its same-origin content path', async t => {
  const { ffmpeg } = await resolveMediaBinaries();
  const baseUrl = 'https://relay.example/team/api/v1';
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(url);
    assert.notEqual(init.method, 'POST');
    assert.ok(['manual', 'error'].includes(init.redirect!));
    return url.endsWith('/content') ? new Response(VALID_MP4_BUFFER) : Response.json({ id: 'job', status: calls.length === 1 ? 'pending' : 'completed' });
  });
  const opts = { baseUrl, apiKey: 'offline', model: 'bytedance/seedance-2.0', once: true, signal: new AbortController().signal, update: async () => {} };
  await assert.rejects(lookupReferenceVideo(opts, 'openrouter-reference', '../job', ffmpeg!));
  assert.equal(await lookupReferenceVideo(opts, 'openrouter-reference', 'job', ffmpeg!), undefined);
  assert.deepEqual(await lookupReferenceVideo(opts, 'openrouter-reference', 'job', ffmpeg!), VALID_MP4_BUFFER);
  assert.deepEqual(calls, [baseUrl + '/videos/job', baseUrl + '/videos/job', baseUrl + '/videos/job/content']);
});

test('a relay preserves the configured prefix and cannot replay an ambiguous 404', async t => {
  const baseUrl = 'https://relay.example/studio/v1/';
  const customModels = [{ ...descriptor, compatible: { source: 'manual' as const, protocol: 'runway-reference' as const,
    declared: { protocol: 'runway-reference' as const } } }];
  const [relay] = compatibleCatalog({ ...channel, baseUrl, customModels }, readCompatibleCatalog([{ id: model }]));
  const referenceReviewData = referenceReview(relay, { ...provider, baseUrl }, 1, empty);
  const request = { ...options, baseUrl, descriptor: relay, referenceImages: [VALID_PNG_BUFFER],
    references: empty, referenceReview: referenceReviewData, idempotencyKey: 'reviewed' };
  const tasks = new Map();
  const post = t.mock.method(globalThis, 'fetch', async (url: string) => {
    assert.equal(url, baseUrl + 'text_to_video');
    return new Response(null, { status: 404 });
  });
  await assert.rejects(generateCompatibleVideo(request, tasks), /404/);
  await assert.rejects(generateCompatibleVideo(request, tasks), /outcome unknown/);
  assert.equal(post.mock.callCount(), 1);
});
