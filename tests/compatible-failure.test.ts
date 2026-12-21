import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadGraphModels } from '../server/projects/account-models.ts';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProviderService } from '../server/providers/store.ts';
import { compatibleCatalog, readCompatibleCatalog } from '../shared/compatible-capabilities.ts';
import { validateCanvasNodeInputs } from '../shared/node-validation.ts';
import type { CanvasNode, ModelDescriptor, ProviderConfig } from '../shared/types.ts';
import { evaluateCanvasNodeAvailability } from '../web/src/components/canvas/nodeModelAvailability.ts';

const relay: ProviderConfig = {
  kind: 'openai-compatible', id: 'studio', name: 'Studio', hasApiKey: true, baseUrl: 'https://studio.invalid/v1', enabled: true,
};
const [claimed, protocol, denied, known, limited, disabled, video] = compatibleCatalog({
  providerId: relay.id, baseUrl: relay.baseUrl!,
}, readCompatibleCatalog([
  { id: 'alias', modality: 'image', capabilities: { edits: true } },
  { id: 'studio-image', capabilities: { protocol: 'openai-images-edit' } },
  { id: 'off-image', capabilities: { edits: false } },
  { id: 'dall-e-3' },
  { id: 'gpt-image-2', capabilities: { max_input_images: 1 } },
  { id: 'disabled-image', enabled: false },
  { id: 'clip', modality: 'video', capabilities: { protocol: 'ark-video' } },
]));
const image = { id: 'ref', name: 'Lake', kind: 'image' as const, relativePath: 'lake.png', createdAt: '' };
const [manual] = compatibleCatalog({ providerId: relay.id, baseUrl: relay.baseUrl!, customModels: [{
  id: 'manual-image', name: 'Manual', displayName: 'Manual', providerId: relay.id, providerKind: relay.kind,
  modality: 'image', categories: ['TEXT-TO-IMAGE'], costTier: 'standard',
}] }, new Map());
type Params = Parameters<typeof evaluateCanvasNodeAvailability>[0];

function request(model: ModelDescriptor, mode = 'image-to-image', images = 1): Params {
  const node: CanvasNode = {
    id: 'target', type: model.modality, position: { x: 0, y: 0 },
    data: { label: 'Target', nodeType: model.modality, status: 'idle', providerId: model.providerId, model: model.id,
      mode, inputAssets: Array.from({ length: images }, (_, i) => ({ ...image, id: String(i), relativePath: i + '.png' })) },
  };
  return {
    node, canvas: { id: 'c', projectId: 'p', name: 'Canvas', nodes: [node], edges: [], createdAt: '', updatedAt: '' },
    models: [model], providers: [relay], accountStatus: null, modelsLoaded: true, modelsStatus: 'ready',
    modelWarnings: [], isZh: false,
  };
}

function blocked(params: Params, expected: object, en: RegExp, zh: RegExp) {
  for (const isZh of [false, true]) {
    const result = evaluateCanvasNodeAvailability({ ...params, isZh });
    assert.equal(result.ready, false);
    assert.deepEqual(result.failure, expected);
    assert.match(result.reason, isZh ? zh : en);
    assert.equal(result.suggestedModel, undefined);
  }
}

for (const model of [claimed, protocol]) {
  test('remote edit claims do not confirm the protocol for ' + model.id, () => {
    const params = request(model, 'text-to-image');
    blocked(params, { code: 'unconfirmed' }, /unconfirmed.*protocol/i, /尚未确认.*编辑协议/);
    for (const locale of ['zh-CN', 'en-US'] as const) {
      const issue = validateCanvasNodeInputs(params.canvas, params.node, { models: [model], locale });
      assert.equal(issue?.code, 'image_reference_model_conflict');
      assert.match(issue.message, locale === 'zh-CN' ? /尚未确认/ : /unconfirmed/i);
    }
  });
}

for (const model of [manual, known, video]) {
  test('missing endpoint for ' + model.id + ' from ' + model.compatible?.source, () => {
    blocked(request(model, model === video ? 'text-to-video' : 'edit'), { code: 'missing_endpoint' }, /endpoint/, /接口/);
  });
}

test('an explicit refusal differs from an unconfirmed alias', () => {
  blocked(request(denied), { code: 'editing_unsupported' }, /does not support.*editing/, /不支持参考图编辑/);
});

test('the effective reference limit is inclusive', () => {
  assert.equal(evaluateCanvasNodeAvailability(request(limited)).ready, true);
  blocked(request(limited, 'edit', 2), { code: 'image_limit', limit: 1 }, /at most 1 input image/, /最多.*1 张/);
});

for (const mode of ['image-to-image', 'upscale']) {
  test(mode + ' without a source stays available and reports input before scale', () => {
    const params = request(claimed, mode, 0);
    if (mode === 'upscale') params.node.data.outscale = 3;
    const result = evaluateCanvasNodeAvailability(params);
    assert.equal(result.ready, true);
    assert.equal(result.notice?.code, 'missing_source');
    assert.match(result.notice.message, /source image/);
    assert.match(validateCanvasNodeInputs(params.canvas, params.node)!.code, /missing_source/);
  });
}

test('upscaling with a source explains the requested scale', () => {
  const params = request(claimed, 'upscale');
  params.node.data.outscale = 3;
  blocked(params, { code: 'unsupported_scale', scale: 3 }, /3×/, /3 倍/);
});

test('disabled providers and disabled models are identified separately from endpoint support', () => {
  blocked(request(disabled), { code: 'disabled' }, /disabled/, /停用/);
  blocked({ ...request(claimed), providers: [{ ...relay, enabled: false }] }, { code: 'disabled' }, /disabled/, /停用/);
});

test('missing required key takes precedence over endpoint errors', () => {
  const provider = { ...relay, id: 'openai', name: 'OpenAI', hasApiKey: false };
  blocked({ ...request({ ...claimed, providerId: provider.id }), providers: [provider] },
    { code: 'missing_key' }, /OpenAI API key/, /OpenAI API Key/);
});

test('stale warnings are scoped to provider and modality and discovery is optional for manual models', () => {
  const warning = { providerId: relay.id, code: 'provider_catalog_failed' as const, message: 'private details' };
  const params = request(limited);
  blocked({ ...params, modelWarnings: [warning] }, { code: 'stale_catalog' }, /catalog.*refresh/i, /目录.*刷新/);
  blocked({ ...params, modelsStatus: 'error' }, { code: 'stale_catalog' }, /catalog.*refresh/i, /目录.*刷新/);
  assert.equal(evaluateCanvasNodeAvailability({ ...params, modelWarnings: [
    { ...warning, providerId: 'other' }, { ...warning, modality: 'video' },
  ] }).ready, true);
  assert.equal(evaluateCanvasNodeAvailability({ ...request(manual, 'text-to-image', 0), modelWarnings: [warning] }).ready, true);
});

test('project reports use bilingual reasons without treating unwired sources as unavailable', async () => {
  const params = request(protocol);
  const service = {
    listProviders: async () => [relay],
    mediaCatalog: async () => () => ({ entry: protocol, model: protocol.id, providerId: relay.id }),
  } as unknown as ProviderService;
  const routing = await loadGraphModels(service, [{ ...params.node.data, type: 'image' }]);
  assert.ok(routing);
  const report = () => routing.report([params.node], params.canvas).blockedNodes?.[0];
  assert.equal(report()?.failure?.code, 'unconfirmed');
  assert.match(report()!.reason, /unconfirmed.*尚未确认/);
  Object.assign(params.node.data, { mode: 'upscale', outscale: 2, inputAssets: [] });
  assert.equal(report(), undefined);
});

test('video references honor the declared limit and video keys on otherwise keyless relays', () => {
  const [clip] = compatibleCatalog({ providerId: relay.id, baseUrl: relay.baseUrl! }, readCompatibleCatalog([
    { id: 'clip', modality: 'video', capabilities: { reference_images: true, max_reference_images: 1 } },
  ]));
  const params = request(clip, 'reference-to-video', 2);
  blocked({ ...params, providers: [{ ...relay, hasApiKey: false }] }, { code: 'missing_key' }, /API key/, /API Key/);
  blocked(params, { code: 'image_limit', limit: 1 }, /at most 1 input image/, /最多.*1 张/);
});

test('the resolved edit protocol is authoritative even when a remote row restricts modes', () => {
  const [entry] = compatibleCatalog({ providerId: relay.id, baseUrl: relay.baseUrl! }, readCompatibleCatalog([
    { id: 'gpt-image-2', modality: 'image', capabilities: { supported_modes: ['text-to-image'] } },
  ]));
  assert.equal(entry.compatible?.protocol, 'openai-images-edit');
  blocked(request(entry), { code: 'missing_endpoint' }, /endpoint/, /接口/);
});

test('a failed pinned catalog is reported without retrying or exposing the gateway error', async t => {
  const root = await mkdtemp(join(tmpdir(), 'opentv-catalog-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const service = new ProviderService(join(root, 'config.json'));
  await service.upsertProvider({ id: 'opendesign-account', enabled: false });
  await service.upsertProvider({ id: relay.id, baseUrl: relay.baseUrl, apiKey: 'fixture' });
  const calls = t.mock.method(globalThis, 'fetch', async () => { throw Error('private details'); });
  const params = request(protocol);
  const routing = await loadGraphModels(service, [{ ...params.node.data, type: 'image' }]);
  const issue = routing?.report([params.node], params.canvas).blockedNodes?.[0];
  assert.equal(issue?.failure?.code, 'stale_catalog');
  assert.doesNotMatch(issue!.reason, /private details/);
  assert.equal(calls.mock.callCount(), 1);
});

test('a stale keyless catalog row explains the key without blocking signed-out provider setup', () => {
  const provider = { ...relay, id: 'openai', name: 'OpenAI', hasApiKey: false };
  const params = request({ ...limited, providerId: provider.id, available: false, disabledReason: 'OpenAI API key is missing.' });
  params.providers = [provider];
  params.accountStatus = { signedIn: false, mode: 'byok', connectorInstalled: false, checkedAt: '' };
  const result = evaluateCanvasNodeAvailability(params);
  assert.equal(result.ready, true);
  assert.equal(result.notice?.code, 'missing_key');
  assert.match(result.notice.message, /OpenAI API key/);
  const restored = evaluateCanvasNodeAvailability({ ...params, providers: [{ ...provider, hasApiKey: true }] });
  assert.equal(restored.ready, true);
  assert.equal(restored.notice, undefined);
});
