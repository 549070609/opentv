import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { MissingProviderCredentialsError, ModelUnavailableError, ProviderService, createWorkflowProviderAdapter } from '../server/providers/store.ts';
import { compatibleCatalog, compatibleMusicEndpoint, readCompatibleCatalog } from '../shared/compatible-capabilities.ts';
import { bindNewNodeModel } from '../server/projects/account-models.ts';
import { modelDefaults } from '../web/src/platform/models.ts';
import { makeValidWav, VALID_MP3_BUFFER } from './fixtures/media.ts';

const baseUrl = 'https://gateway.example/tenant/v1';
const providerId = 'soundtrack';
const music = { id: 'music_v1', task: 'music', protocol: 'elevenlabs-music' };
const request = { providerId, model: music.id, prompt: 'soft piano', mode: 'text-to-music' };
const mp3 = () => new Response(new Uint8Array(VALID_MP3_BUFFER), { headers: { 'Content-Type': 'audio/mpeg' } });

async function setup(t: TestContext, rows: unknown[] = [music], respond = async () => mp3()) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'opentv-music-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const service = new ProviderService(path.join(root, 'config.json'));
  await service.upsertProvider({ id: 'opendesign-account', enabled: false });
  await service.upsertProvider({ id: providerId, baseUrl: baseUrl + '/', apiKey: 'fixture' });
  const calls: { url: string; init: RequestInit }[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === baseUrl + '/models') return Response.json({ data: rows });
    calls.push({ url: String(url), init });
    return respond();
  });
  return { root, service, calls };
}

test('music endpoints preserve gateway prefixes and reject unsupported URLs and catalog claims', () => {
  assert.equal(compatibleMusicEndpoint('https://gateway.example/tenant/'), baseUrl + '/music');
  assert.equal(compatibleMusicEndpoint('https://gateway.example'), 'https://gateway.example/v1/music');
  for (const url of ['file:///test', baseUrl + '?q=1', baseUrl + '#id', 'https://user@gateway.example']) {
    assert.equal(compatibleMusicEndpoint(url), undefined);
  }
  const rows = readCompatibleCatalog([
    { ...music, capabilities: { audio_output: false } }, { ...music, id: 'music_v2', task: 'speech' },
    { ...music, id: 'music_v2_5', supported_modes: ['text_to_music'] }, { ...music, id: 'tts-1' },
  ]);
  const models = compatibleCatalog({ providerId, baseUrl }, rows);
  assert.deepEqual(models.filter(m => m.available !== false).map(m => m.id), ['music_v2_5']);
  assert.ok(compatibleCatalog({ providerId: 'volcengine-ark', baseUrl }, rows).every(m => m.available === false));
});

test('compatible BGM submits one ElevenLabs request in milliseconds and returns a validated MP3', async t => {
  const { service, calls } = await setup(t);
  let dispatched = 0;
  const result = await createWorkflowProviderAdapter(service).generateAudio({
    ...request, mode: undefined, audioTrackKind: 'bgm', durationSec: 12.345,
    beforeDispatch: async () => { assert.equal(calls.length, 0); dispatched++; },
  });
  assert.equal(dispatched, 1);
  assert.equal(calls.length, 1);
  const [{ url, init }] = calls;
  assert.equal(url, baseUrl + '/music');
  assert.equal(init.method, 'POST');
  assert.equal(init.redirect, 'error');
  const headers = new Headers(init.headers);
  assert.equal(headers.get('xi-api-key'), 'fixture');
  assert.equal(headers.get('authorization'), null);
  assert.equal(headers.get('content-type'), 'application/json');
  assert.deepEqual(JSON.parse(String(init.body)), { prompt: request.prompt, model_id: music.id, music_length_ms: 12345 });
  assert.equal(result.providerId, providerId);
  assert.equal(result.outputs[0].mimeType, 'audio/mpeg');
  assert.deepEqual(result.outputs[0].buffer, VALID_MP3_BUFFER);
});

test('compatible music preserves optional length and both duration boundaries', async t => {
  const ids = ['music_v1', 'music_v2', 'music_v2_5'];
  const { root, service, calls } = await setup(t, ids.map(id => ({ ...music, id })));
  const saveToPath = path.join(root, 'track.mp3');
  for (const [index, duration] of [undefined, 3, 600].entries()) {
    await service.generateAudio({ ...request, model: ids[index], duration, saveToPath });
    assert.deepEqual(JSON.parse(String(calls[index].init.body)), {
      prompt: request.prompt, model_id: ids[index], ...(duration && { music_length_ms: duration * 1000 }),
    });
  }
  assert.deepEqual(await readFile(saveToPath), VALID_MP3_BUFFER);
});

test('BGM without a model preserves credential errors for unready compatible channels', async t => {
  const { service, calls } = await setup(t);
  for (const [channel, reason] of [
    [{ id: 'disabled', enabled: false, baseUrl }, /missing or disabled/],
    [{ id: 'new-api', enabled: true, baseUrl, apiKey: '' }, /API key is missing/],
    [{ id: 'no-endpoint', enabled: true, baseUrl: '' }, /missing a base URL/],
  ] as const) {
    await service.upsertProvider({ ...channel, defaultAudioModel: music.id });
    const bgm = { providerId: channel.id, prompt: request.prompt, audioTrackKind: 'bgm' as const };
    await assert.rejects(service.generateAudio(bgm), error =>
      error instanceof MissingProviderCredentialsError && reason.test(error.message));
  }
  assert.deepEqual(calls, []);
});

test('BGM preserves the specific reason when a music model is unavailable', async t => {
  const { service, calls } = await setup(t, [
    music, { ...music, id: 'music_v2', available: false }, { ...music, id: 'music_v2_5', task: 'speech' },
  ]);
  await service.upsertProvider({ id: providerId, apiKey: '', defaultAudioModel: music.id });
  for (const [model, reason] of [
    [undefined, 'Music generation requires an API key.'],
    ['music_v2', 'Disabled by the provider or model configuration.'],
    ['music_v2_5', 'This channel does not support music generation with this model.'],
  ] as const) {
    await assert.rejects(service.generateAudio({ ...request, model }), error =>
      error instanceof ModelUnavailableError && error.modelId === (model ?? music.id) && error.message.includes(reason));
  }
  assert.deepEqual(calls, []);
});

test('invalid music inputs, missing keys and cancellation fail before submission', async t => {
  const { service, calls } = await setup(t);
  let dispatched = 0;
  const beforeDispatch = async () => { dispatched++; };
  for (const patch of [
    ...[0, -1, NaN, Infinity, 2.9999, 600.0001].map(duration => ({ duration })),
    { prompt: '  ' }, { voice: 'alloy' }, { audioTrackKind: 'sfx' as const }, { mode: 'text-to-speech' },
    { mode: 'audio-to-music' }, { signal: AbortSignal.abort() },
  ]) {
    await assert.rejects(service.generateAudio({ ...request, ...patch, beforeDispatch }));
  }
  assert.equal(dispatched, 0);
  const controller = new AbortController();
  await assert.rejects(service.generateAudio({
    ...request, signal: controller.signal, beforeDispatch: async () => controller.abort(),
  }), { name: 'AbortError' });
  await service.upsertProvider({ id: providerId, apiKey: '' });
  assert.equal((await service.listModels({ providerId })).find(m => m.id === music.id)?.available, false);
  await assert.rejects(service.generateAudio({ ...request, beforeDispatch }), /Music generation requires an API key\./);
  assert.equal(dispatched, 0);
  assert.equal(calls.length, 0);
});

test('TTS, hints, conflicting or disabled declarations cannot authorize a music POST', async t => {
  const { service, calls } = await setup(t, [
    { id: 'tts-1' }, { id: music.id, task: 'music' }, { ...music, id: 'music_v2', available: false },
    { ...music, id: 'music_v2_5', supported_modes: ['text-to-speech'] }, { ...music, id: 'music_unknown' },
  ]);
  let dispatched = 0;
  for (const model of ['tts-1', music.id, 'music_v2', 'music_v2_5', 'music_unknown']) {
    await assert.rejects(service.generateAudio({ ...request, model, beforeDispatch: async () => { dispatched++; } }));
  }
  assert.equal(dispatched, 0);
  assert.equal(calls.length, 0);
});

test('compatible music rejects errors, non-MP3 or truncated bodies and never retries unknown submissions', async t => {
  const replies = [
    () => Response.json({ error: 'sensitive' }, { status: 403 }),
    () => new Response(null, { status: 202 }),
    () => Response.json({ success: true }),
    () => new Response(new Uint8Array(VALID_MP3_BUFFER), {
      headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(33 * 1024 * 1024) },
    }),
    ...[Buffer.alloc(0), Buffer.from('{"error":"sensitive"}'), Buffer.from('ID3'), makeValidWav()].map(buffer =>
      () => new Response(new Uint8Array(buffer), { headers: { 'Content-Type': 'audio/mpeg' } })),
    () => { throw new DOMException('timeout', 'TimeoutError'); },
  ];
  const { root, service, calls } = await setup(t, [music], async () => replies.shift()!());
  const saveToPath = path.join(root, 'failed.mp3');
  const count = replies.length;
  for (let i = 1; i <= count; i++) {
    await assert.rejects(service.generateAudio({ ...request, saveToPath }), error => {
      assert.ok(error instanceof Error);
      assert.doesNotMatch(error.message, /sensitive/);
      return true;
    });
    assert.equal(calls.length, i);
    assert.equal(calls[i - 1].url, baseUrl + '/music');
  }
  await assert.rejects(readFile(saveToPath), { code: 'ENOENT' });
});

test('manual music declarations honor model limits and never override a speech-only gateway', async t => {
  const { service, calls } = await setup(t, [
    { id: music.id }, { id: 'music_v2', task: 'speech' },
  ]);
  const customModels = [music.id, 'music_v2'].map(id => ({
    id, name: id, displayName: id, providerId, providerKind: 'openai-compatible' as const,
    modality: 'audio' as const, categories: ['TEXT-TO-MUSIC'], costTier: 'standard' as const,
    supportedModes: ['text-to-music'], capabilities: { durations: [9], maxTextLength: 10 },
    compatible: { source: 'manual', protocol: 'elevenlabs-music', declared: {
      protocol: 'elevenlabs-music', audioTask: 'music',
    } } as const,
  }));
  await service.upsertProvider({ id: providerId, customModels });
  const catalog = await service.listModels({ providerId });
  const first = catalog.find(model => model.id === music.id)!;
  const second = catalog.find(model => model.id === 'music_v2')!;
  assert.equal(first.compatible?.protocol, 'elevenlabs-music');
  assert.deepEqual(first.supportedModes, ['text-to-music']);
  assert.equal(second.available, false);
  await assert.rejects(service.generateAudio({ ...request, model: second.id }));
  await assert.rejects(service.generateAudio({ ...request, prompt: 'a long passage' }));
  await assert.rejects(service.generateAudio({ ...request, duration: 4 }));
  assert.equal(calls.length, 0);
  await service.generateAudio({ ...request, duration: 9 });
  assert.equal(calls.length, 1);
});

test('enabling music keeps existing implicit speech defaults and honors explicit music choices', async t => {
  const { service } = await setup(t, [music, { id: 'tts-1' }]);
  const catalog = await service.listModels({ providerId });
  assert.equal(modelDefaults(catalog, {}).audio, providerId + ':tts-1');
  assert.equal(modelDefaults(catalog, { audio: music.id }).audio, providerId + ':' + music.id);
});

test('incompatible BGM defaults fail during binding and preflight, including after an SFX node', async t => {
  const effect = 'eleven_text_to_sound_v3';
  const { service, calls } = await setup(t, [music, { id: 'tts-1' }, { id: effect }, { id: 'music_v2' }]);
  const adapter = createWorkflowProviderAdapter(service);
  const bgm = { providerId, audioTrackKind: 'bgm' as const };
  const node = { id: 'bgm', type: 'audio', position: { x: 0, y: 0 }, data: { ...bgm, nodeType: 'audio', status: 'idle', label: 'BGM' } } as const;
  for (const defaultAudioModel of ['tts-1', effect, 'music_v2', 'missing', '']) {
    await service.upsertProvider({ id: providerId, defaultAudioModel });
    await assert.rejects(service.resolveModel(undefined, 'audio', providerId, undefined, bgm), /music/i);
    await assert.rejects(service.resolveNodeModelBinding({ ...bgm, nodeType: 'audio' }), /music/i);
    const patch = { ...bgm };
    await assert.rejects(bindNewNodeModel(service, 'audio', patch, {}), /music/i);
    assert.deepEqual(patch, bgm);
    await assert.rejects(adapter.validateMediaBindings([node]), /music/i);
    const sfx = { ...node, id: 'sfx', data: { ...node.data, audioTrackKind: 'sfx' as const } };
    await assert.rejects(adapter.validateMediaBindings([sfx, node]), /music/i);
  }
  await service.upsertProvider({ id: providerId, defaultAudioModel: music.id });
  await adapter.validateMediaBindings([node]);
  await assert.rejects(adapter.validateMediaBindings([{ ...node, data: { ...node.data, model: effect } }]), /music/i);
  assert.deepEqual(calls, []);
});

test('a pinned BGM default must resolve to a declared music model on that channel', async t => {
  const { service, calls } = await setup(t, [music, { id: 'tts-1' }, { id: 'music_v2' }]);
  const bgm = { requiredProviderId: providerId, audioTrackKind: 'bgm' as const, prompt: request.prompt };
  for (const defaultAudioModel of ['tts-1', 'music_v2', 'missing']) {
    await service.upsertProvider({ id: providerId, defaultAudioModel });
    await assert.rejects(service.generateAudio(bgm));
  }
  assert.equal(calls.length, 0);
  await service.upsertProvider({ id: providerId, defaultAudioModel: music.id });
  const graphMedia = await service.mediaCatalog([{ providerId, model: '' }]);
  const binding = await service.resolveNodeModelBinding({ providerId, nodeType: 'audio', audioTrackKind: 'bgm', graphMedia });
  assert.deepEqual(binding, { providerId, model: music.id });
  const result = await service.generateAudio(bgm);
  assert.equal(result.modelId, music.id);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, baseUrl + '/music');
});
