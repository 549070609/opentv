import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { alternativeModelPatch } from '../web/src/components/canvas/nodeModeSelection.ts';
import { loadGraphModels } from '../server/projects/account-models.ts';
import { alternativeInputs } from '../shared/alternative-inputs.ts';
import { evaluateCanvasNodeAvailability } from '../web/src/components/canvas/nodeModelAvailability.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compatibleCatalog, readCompatibleCatalog } from '../shared/compatible-capabilities.ts';
import { compatibleModelAdvice, findModelAlternatives, type AlternativeRequest } from '../shared/model-alternatives.ts';
import { formatModelAdvice, modelAdviceCopy } from '../shared/model-advice-copy.ts';
import { findCuratedModel } from '../shared/model-presets.ts';
import type { CanvasDocument, CanvasNode, ModelDescriptor, ProviderConfig } from '../shared/types.ts';
import { createWorkflowProviderAdapter, ModelUnavailableError, ProviderService } from '../server/providers/store.ts';

const relay: ProviderConfig = { kind: 'openai-compatible', id: 'studio', name: 'Studio', enabled: true, baseUrl: 'https://studio.invalid' };
const ark: ProviderConfig = { ...relay, id: 'ark-west', name: 'West', hasApiKey: true };
const account: ProviderConfig = { kind: 'opendesign-account', id: 'opendesign-account', name: 'OpenDesign', enabled: true };
const atlas: ProviderConfig = { kind: 'atlascloud', id: 'atlascloud', name: 'Atlas', enabled: true, hasApiKey: true };
const providers = [relay, ark, account, atlas];
const [unknown, denied, unsupported, disabled] = compatibleCatalog({ providerId: relay.id, baseUrl: relay.baseUrl! },
  readCompatibleCatalog([
    { id: 'alias', modality: 'image' },
    { id: 'studio-image', capabilities: { edits: false } },
    { id: 'video-alias', modality: 'video' },
    { id: 'image-off', enabled: false },
  ]));
const [limited, edit] = compatibleCatalog({ providerId: ark.id, baseUrl: ark.baseUrl! },
  readCompatibleCatalog([{ id: 'doubao-seedream-4-5', capabilities: { max_input_images: 1 } }, { id: 'doubao-seedream-5-0-lite' }]));
const cloud: ModelDescriptor = {
  id: 'opendesign:edit', displayName: 'Photo', name: 'Photo', modality: 'image', providerKind: account.kind,
  providerId: account.id, categories: ['IMAGE-TO-IMAGE'], costTier: 'standard', capabilities: { maxInputImages: 4 },
};
const catalog = { providers, models: [cloud, limited, edit, denied], signedIn: true };
const request: AlternativeRequest = { modality: 'image', images: 1, data: { mode: 'image-to-image', resolution: '2K' } };

test('unconfirmed editing, explicit refusal, disabled models and missing endpoints are distinct', () => {
  assert.deepEqual(compatibleModelAdvice(unknown, relay, request, catalog), { failure: { code: 'unconfirmed' } });
  assert.deepEqual(compatibleModelAdvice(disabled, relay, request, catalog), { failure: { code: 'disabled' } });
  const video = compatibleModelAdvice(unsupported, relay, { modality: 'video', data: { mode: 'text-to-video' } }, catalog);
  assert.deepEqual(video, { failure: { code: 'missing_endpoint' }, alternatives: [] });
  const advice = compatibleModelAdvice(denied, relay, request, catalog)!;
  assert.equal(advice.failure.code, 'editing_unsupported');
  assert.equal(advice.alternatives?.[0].id, cloud.id);
  assert.match(formatModelAdvice(modelAdviceCopy['zh-CN'], advice, relay), /不支持参考图编辑。.*OpenDesign 的 Photo.*发送至 OpenDesign.*工作区计费/);
  assert.match(formatModelAdvice(modelAdviceCopy['en-US'], advice, relay), /Photo from OpenDesign.*assets go to OpenDesign.*billed/);
});

test('no recommendations for missing sources, keys, disabled providers, or stale catalogs', () => {
  assert.deepEqual(compatibleModelAdvice(denied, relay, { ...request, images: 0 }, catalog), { failure: { code: 'missing_source' } });
  assert.deepEqual(compatibleModelAdvice(limited, { ...ark, hasApiKey: false }, request, catalog), { failure: { code: 'missing_key' } });
  assert.deepEqual(compatibleModelAdvice(limited, { ...ark, enabled: false }, request, catalog), { failure: { code: 'disabled' } });
  assert.deepEqual(compatibleModelAdvice(denied, relay, request, {
    ...catalog, warnings: [{ code: 'provider_catalog_failed', providerId: relay.id, message: 'timeout' }],
  }), { failure: { code: 'stale_catalog' } });
  const advice = compatibleModelAdvice(denied, relay, request, {
    ...catalog, signedIn: false, warnings: [{ code: 'provider_catalog_failed', providerId: ark.id, message: 'offline' }],
  })!;
  assert.deepEqual(advice.alternatives, []);
  assert.match(formatModelAdvice(modelAdviceCopy['zh-CN'], advice, relay), /没有可用的同能力模型/);
  assert.doesNotMatch(formatModelAdvice(modelAdviceCopy['en-US'], advice, relay), /Try |billed/);
});

test('input limits, same-channel priority, duplicate IDs and exact specifications', () => {
  const other = { ...ark, id: 'ark-east', name: 'East' };
  const sameId = { ...edit, id: limited.id, providerId: other.id };
  const advice = compatibleModelAdvice(limited, ark, { ...request, images: 2 }, {
    providers: [...providers, other], models: [cloud, sameId, sameId, limited, edit, { ...edit, available: false, id: 'off' }],
    signedIn: true, preferredModelId: sameId.id,
  })!;
  assert.deepEqual(advice.failure, { code: 'image_limit', limit: 1 });
  assert.deepEqual(advice.alternatives?.map(m => [m.providerId, m.id]), [[ark.id, edit.id], [other.id, limited.id], [account.id, cloud.id]]);
  assert.deepEqual(findModelAlternatives({ ...request, images: 3 }, {
    ...catalog, models: [limited, { ...edit, capabilities: { ...edit.capabilities, resolutions: ['4K'] } },
      { ...cloud, capabilities: { maxInputImages: 2 } }, { ...cloud, capabilities: {} }],
  }), []);
  assert.deepEqual(findModelAlternatives(request, { ...catalog, providers: [account, { ...ark, hasApiKey: false }], signedIn: false }), []);
});

test('upscale is not edit and strict scale matching never drops the original', () => {
  const upscaler = findCuratedModel('atlascloud/image-upscaler')!;
  const options = { ...catalog, models: [upscaler, cloud] };
  const upscale = { ...request, data: { mode: 'upscale', outscale: 3 } };
  const advice = compatibleModelAdvice(unknown, relay, upscale, options)!;
  assert.deepEqual(advice.failure, { code: 'unsupported_scale', scale: 3 });
  assert.deepEqual(advice.alternatives?.map(m => m.id), [upscaler.id]);
  assert.match(formatModelAdvice(modelAdviceCopy['en-US'], advice, relay), /3×.*assets go to Atlas.*billing/);
  assert.deepEqual(findModelAlternatives({ ...upscale, images: 2 }, options), []);
  assert.deepEqual(findModelAlternatives(request, options).map(m => m.id), [cloud.id]);
});

test('two slots are not a last frame, audio output is not an audio input, and a voice cannot move to a different enum', () => {
  const video: ModelDescriptor = { ...cloud, modality: 'video', categories: ['IMAGE-TO-VIDEO'], supportsAudioOutput: true };
  const frames = { ...video, supportedModes: ['first-last-frame'] };
  const req: AlternativeRequest = { modality: 'video', data: { mode: 'first-last-frame' }, images: 2, firstFrame: true, lastFrame: true };
  const candidates = { ...catalog, models: [video, frames] };
  assert.equal(findModelAlternatives(req, candidates).length, 1);
  assert.deepEqual(findModelAlternatives({ ...req, lastFrame: false }, candidates), []);
  assert.deepEqual(findModelAlternatives({ ...req, audio: 1 }, candidates), []);
  assert.deepEqual(findModelAlternatives({ modality: 'audio', data: { mode: 'text-to-speech', voiceId: 'chosen' } }, {
    ...catalog, models: [{ ...cloud, modality: 'audio', categories: ['TEXT-TO-SPEECH'], capabilities: { voices: ['other'] } }],
  }), []);
});

test('workflow preflight uses a loaded catalog and never dispatches or discovers alternatives', async () => {
  const service = {
    listProviders: async () => providers,
    listModels: () => assert.fail('unexpected discovery'), recoverVideo: () => assert.fail('unexpected dispatch'),
    resolveModel: async () => ({ model: denied, provider: relay }),
    alternativeCatalog: () => ({ models: [cloud], warnings: [] }),
  } as unknown as ProviderService;
  const adapter = createWorkflowProviderAdapter(service);
  await assert.rejects(adapter.validateMediaBindings([{
    id: 'node', type: 'image', position: { x: 0, y: 0 },
    data: { label: 'Image', nodeType: 'image', status: 'idle', model: denied.id, providerId: relay.id, mode: 'image-to-image' },
  }], undefined, new Map([['node', { imagePaths: ['__planned_image__:source'] }]])), error => {
    assert.ok(error instanceof ModelUnavailableError);
    assert.equal(error.advice?.failure.code, 'editing_unsupported');
    assert.deepEqual(error.alternatives, [cloud.id]);
    assert.match(error.message, /参考图编辑.*Photo from OpenDesign/);
    return true;
  });
});

test('compatible advice counts planned and locked images and reports destination and billing in both languages', () => {
  const provider: ProviderConfig = { id: 'ark-local', name: 'Ark', baseUrl: 'https://ark.invalid',
    kind: 'openai-compatible', enabled: true, hasApiKey: true };
  const model: ModelDescriptor = {
    ...cloud, id: 'doubao-seedream-4-5', providerId: provider.id, providerKind: provider.kind,
    supportedModes: ['image-to-image'], supportsReferenceImages: true, capabilities: { maxInputImages: 1 },
  };
  const other = { ...cloud, categories: ['IMAGE-TO-IMAGE'], supportedModes: ['image-to-image'],
    supportsReferenceImages: true, capabilities: { maxInputImages: 2 } };
  const node: CanvasNode = { id: 'target', type: 'image', position: { x: 0, y: 0 }, data: {
    label: 'Edit', status: 'idle', nodeType: 'image', providerId: provider.id, model: model.id, mode: 'image-to-image',
  } };
  const source = { ...node, id: 'source' };
  const canvas = { nodes: [source, node], edges: [{ id: 'e', source: source.id, target: node.id }],
    consistencyLock: { locked: true, characterIds: ['actor'] } } as CanvasDocument;
  const params: Parameters<typeof evaluateCanvasNodeAvailability>[0] = {
    node, canvas, plannedNodeIds: new Set(['source']), entities: [{ id: 'actor', name: 'Actor', kind: 'character', description: '', visualPrompt: '', refAssetPath: 'actor.png' }],
    models: [model, other], providers: [provider, account], accountStatus: { signedIn: true, mode: 'opendesign', connectorInstalled: true, checkedAt: '' },
    modelsLoaded: true, modelsStatus: 'ready', modelWarnings: [], isZh: true,
  };
  for (const isZh of [true, false]) {
    const result = evaluateCanvasNodeAvailability({ ...params, isZh });
    assert.equal(result.ready, false);
    assert.deepEqual(result.advice?.failure, { code: 'image_limit', limit: 1 });
    assert.equal(result.advice?.alternatives?.[0].id, other.id);
    assert.match(result.reason, isZh ? /最多支持 1 张.*发送至 OpenDesign.*工作区计费/ : /at most 1.*assets go to OpenDesign.*billed/);
  }
  const actor = params.entities![0];
  const local = { ...node, data: { ...node.data, inputAssets: [
    { id: 'a', kind: 'image' as const, name: 'Actor', relativePath: 'actor.png', createdAt: '' },
  ] } };
  const detached = { ...canvas, edges: [] };
  assert.equal(alternativeInputs(local, detached, undefined, [actor]).images, 1);
  const locked = { ...actor, refAssetPath: 'other.png' };
  const framed = { ...local, type: 'video' as const, data: { ...local.data, mode: 'image-to-video' } };
  assert.equal(alternativeInputs(framed, detached, undefined, [locked]).images, 1);
  framed.data.mode = 'reference-to-video';
  assert.equal(alternativeInputs(framed, detached, undefined, [locked]).images, 2);
  const planned = { ...actor, refAssetPath: undefined, refNodeId: source.id };
  assert.equal(alternativeInputs(local, detached, params.plannedNodeIds, [planned]).images, 2);
  // P2 infers the unrendered source from the edge even without a separate run plan.
  const inferred = evaluateCanvasNodeAvailability({ ...params, plannedNodeIds: undefined });
  assert.equal(inferred.ready, false);
  assert.deepEqual(inferred.advice?.failure, { code: 'image_limit', limit: 1 });
});

test('unavailable P1 entries cannot bypass key, provider or catalog checks through generic suggestions', () => {
  const entry = { ...unsupported, providerId: ark.id };
  const node: CanvasNode = { id: 'target', type: 'video', position: { x: 0, y: 0 }, data: {
    label: 'Video', status: 'idle', nodeType: 'video', providerId: ark.id, model: entry.id, mode: 'text-to-video',
  } };
  const video = { ...cloud, modality: 'video' as const, categories: ['TEXT-TO-VIDEO'] };
  const params: Parameters<typeof evaluateCanvasNodeAvailability>[0] = {
    node, models: [entry, video], providers: [ark, account],
    accountStatus: { signedIn: true, mode: 'opendesign', connectorInstalled: true, checkedAt: '' },
    modelsLoaded: true, modelsStatus: 'ready', modelWarnings: [], isZh: false,
  };
  for (const [code, patch] of [
    ['disabled', { providers: [{ ...ark, enabled: false }, account] }],
    ['missing_key', { providers: [{ ...ark, hasApiKey: false }, account] }],
    ['stale_catalog', { modelsStatus: 'error' }],
    ['missing_endpoint', { modelsStatus: 'loading' }],
  ] as const) {
    const result = evaluateCanvasNodeAvailability({ ...params, ...patch });
    assert.equal(result.ready, false);
    assert.equal(result.suggestedModel, undefined);
    assert.deepEqual(result.advice, { failure: { code } });
    assert.doesNotMatch(result.reason, /No available model|Try /);
  }
});

test('a cold cache, inherited unverified voices and invalid default durations never produce false matches', () => {
  assert.deepEqual(compatibleModelAdvice(denied, relay, request, { ...catalog, incomplete: true }), {
    failure: { code: 'editing_unsupported' },
  });
  const speech: ModelDescriptor = {
    ...unknown, modality: 'audio', supportedModes: ['text-to-speech'], categories: ['TEXT-TO-SPEECH'],
    compatible: { source: 'catalog', protocol: 'speech', declared: {} }, capabilities: {},
  };
  const voice: AlternativeRequest = { modality: 'audio', data: {
    model: 'previous', providerId: ark.id, mode: 'text-to-speech', voiceId: 'custom', voiceSource: 'selected',
  } };
  assert.deepEqual(findModelAlternatives(voice, { ...catalog, models: [speech] }), []);
  assert.equal(findModelAlternatives(voice, { ...catalog, models: [{ ...speech, capabilities: { voices: ['custom'] } }] }).length, 1);
  const video: ModelDescriptor = { ...cloud, modality: 'video', categories: ['TEXT-TO-VIDEO'], capabilities: {} };
  assert.deepEqual(findModelAlternatives({ modality: 'video', data: { mode: 'text-to-video', durationSec: 15 } },
    { ...catalog, models: [video] }), []);
});

test('compatible effects require a key, supported duration and no carried speech input', () => {
  const [effect] = compatibleCatalog({ providerId: relay.id, baseUrl: relay.baseUrl! },
    readCompatibleCatalog([{ id: 'foley', protocol: 'elevenlabs-sfx' }]));
  const req: AlternativeRequest = { modality: 'audio', data: { mode: 'text-to-sfx', prompt: 'Rain', durationSec: 2 } };
  const options = { ...catalog, models: [effect], providers: [{ ...relay, hasApiKey: true }] };
  assert.equal(findModelAlternatives(req, options).length, 1);
  const implicit = { modality: 'audio' as const, data: { model: effect.id, providerId: relay.id } };
  assert.equal(compatibleModelAdvice(effect, options.providers[0], implicit, options), undefined);
  assert.deepEqual(compatibleModelAdvice({ ...effect, available: false, disabledReason: 'Sound effects require an API key.' },
    relay, implicit, options), { failure: { code: 'missing_key' } });
  assert.deepEqual(findModelAlternatives(req, { ...options, providers: [relay] }), []);
  for (const patch of [{ durationSec: 40 }, { voiceId: 'carry' }]) {
    assert.deepEqual(findModelAlternatives({ ...req, data: { ...req.data, ...patch } }, options), []);
  }
});

test('manual models survive failed discovery while catalog-only rows remain stale', () => {
  const manual = { ...unknown, compatible: { ...unknown.compatible!, source: 'manual' as const } };
  const failed = { ...catalog, warnings: [{ code: 'provider_catalog_failed' as const, providerId: relay.id, message: '404' }] };
  const text: AlternativeRequest = { modality: 'image', images: 0, data: { mode: 'text-to-image' } };
  assert.equal(compatibleModelAdvice(manual, relay, text, failed), undefined);
  assert.equal(compatibleModelAdvice(unknown, relay, text, failed)?.failure.code, 'stale_catalog');
  assert.deepEqual(compatibleModelAdvice(denied, relay, { ...request, images: undefined }, catalog), {
    failure: { code: 'editing_unsupported' },
  });
});

test('an implicit image edit is runnable after switching to an edit-only account model', () => {
  const node: CanvasNode = { id: 'edit', type: 'image', position: { x: 0, y: 0 }, data: {
    label: 'Lake', nodeType: 'image', status: 'idle', model: denied.id, providerId: relay.id, mode: 'text-to-image',
    prompt: 'Sunset', inputAssets: [{ id: 'lake', kind: 'image', relativePath: 'lake.png', name: 'Lake', createdAt: '' }],
  } };
  const params: Parameters<typeof evaluateCanvasNodeAvailability>[0] = {
    node, providers: [relay, account], models: [denied, cloud], modelsLoaded: true, modelsStatus: 'ready',
    accountStatus: { signedIn: true, mode: 'opendesign', connectorInstalled: true, checkedAt: '' }, modelWarnings: [], isZh: false,
  };
  const result = evaluateCanvasNodeAvailability(params);
  assert.equal(result.ready, false);
  const patch = alternativeModelPatch(result.advice!.alternatives![0], node.data);
  assert.deepEqual(patch, { model: cloud.id, providerId: cloud.providerId, mode: 'image-to-image' });
  assert.equal(evaluateCanvasNodeAvailability({ ...params, node: { ...node, data: { ...node.data, ...patch } } }).ready, true);
});

test('graph reports count unrun upstream images for edits and upscaling', async () => {
  const service = {
    listProviders: async () => [ark],
    mediaCatalog: async () => () => ({ model: edit.id, providerId: ark.id, entry: edit }),
  } as unknown as ProviderService;
  const source: CanvasNode = { id: 'source', type: 'image', position: { x: 0, y: 0 }, data: {
    nodeType: 'image', label: 'Source', status: 'idle', model: edit.id, providerId: ark.id, prompt: 'Lake', mode: 'text-to-image',
  } };
  const graph = await loadGraphModels(service, [source.data]);
  for (const mode of ['image-to-image', 'upscale']) {
    const target = { ...source, id: 'edit', data: { ...source.data, mode } };
    const nodes = [source, target];
    assert.deepEqual(graph?.report(nodes, { nodes, edges: [{ id: 'link', source: source.id, target: target.id }] }), {});
  }
});

test('speech length limits use the dialogue sent to the candidate', () => {
  const speech: ModelDescriptor = { ...cloud, modality: 'audio', categories: ['TEXT-TO-SPEECH'],
    capabilities: { voices: ['custom'], maxTextLength: 4 } };
  const data = { mode: 'text-to-speech', prompt: 'ok', dialogueText: 'longer', voiceId: 'custom' };
  const options = { ...catalog, models: [speech] };
  assert.deepEqual(findModelAlternatives({ modality: 'audio', data }, options), []);
  assert.equal(findModelAlternatives({ modality: 'audio', data: { ...data, dialogueText: 'ok' } }, options).length, 1);
});

test('lock-only references never convert text generation to an edit requiring a source', async () => {
  const node: CanvasNode = { id: 'text', type: 'image', position: { x: 0, y: 0 }, data: {
    nodeType: 'image', label: 'Lake', status: 'idle', model: limited.id, providerId: ark.id, prompt: 'Lake', mode: 'text-to-image',
  } };
  const canvas = { nodes: [node], edges: [], consistencyLock: { locked: true, characterIds: ['a', 'b'] } };
  const inputs = alternativeInputs(node, canvas, undefined, ['a', 'b'].map(id => ({
    id, name: id, kind: 'character' as const, description: '', visualPrompt: '', refAssetPath: id + '.png',
  })), true);
  const dual = { ...cloud, id: 'opendesign:dual', categories: ['TEXT-TO-IMAGE', 'IMAGE-TO-IMAGE'] };
  const advice = compatibleModelAdvice(limited, ark, { modality: 'image', data: node.data, ...inputs },
    { ...catalog, models: [cloud, dual] });
  assert.equal(advice?.failure.code, 'image_limit');
  assert.deepEqual(advice?.alternatives?.map(item => item.id), [dual.id]);
  const patch = alternativeModelPatch(advice!.alternatives![0], node.data);
  assert.equal({ ...node.data, ...patch }.mode, 'text-to-image');
  const adapter = createWorkflowProviderAdapter({
    listModels: () => assert.fail('unexpected discovery'),
    recoverVideo: () => assert.fail('unexpected dispatch'),
    listProviders: async () => providers,
    resolveModel: async () => ({ model: limited, provider: ark }),
    alternativeCatalog: () => ({ models: [cloud, dual], warnings: [] }),
  } as unknown as ProviderService);
  await assert.rejects(adapter.validateMediaBindings([node], undefined, new Map([[node.id, {
    imagePaths: [], consistencyImagePaths: ['a.png', 'b.png'],
  }]])), error => {
    assert.ok(error instanceof ModelUnavailableError);
    assert.equal(error.advice?.failure.code, 'image_limit');
    assert.deepEqual(error.alternatives, [dual.id]);
    assert.equal(error.advice?.alternatives?.[0].editModeRequired, undefined);
    return true;
  });
});

test('alternative snapshots expire when the failed provider retry becomes due or recovers', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'opentv-snapshot-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const service = new ProviderService(join(dir, 'config.json'));
  await service.upsertProvider({ id: 'opendesign-account', enabled: false });
  await service.upsertProvider({ id: 'atlascloud', enabled: false });
  const baseUrl = 'https://recovery.invalid/v1';
  const providerId = 'recovery';
  await service.upsertProvider({ id: providerId, baseUrl, apiKey: 'fixture' });
  let recovered = false;
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    assert.equal(url, baseUrl + '/models');
    calls++;
    return recovered ? Response.json({ data: [{ id: 'gpt-image-2' }] }) : new Response(null, { status: 503 });
  });
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await service.listModelsWithWarnings({ refresh: true });
  assert.ok(service.alternativeCatalog()?.warnings.some(w => w.providerId === providerId));
  t.mock.timers.tick(4999);
  assert.ok(service.alternativeCatalog());
  t.mock.timers.tick(1);
  assert.equal(service.alternativeCatalog(), undefined);
  assert.equal(calls, 1);
  await service.listModelsWithWarnings();
  assert.ok(service.alternativeCatalog());
  recovered = true;
  await service.listModelsWithWarnings({ providerId, refresh: true, retry: 'manual' });
  assert.equal(service.alternativeCatalog(), undefined);
  assert.equal(calls, 3);
  assert.equal((await service.listModelsWithWarnings()).models.some(m => m.id === 'gpt-image-2'), true);
  assert.equal(service.alternativeCatalog()?.warnings.some(w => w.providerId === providerId), false);
});
