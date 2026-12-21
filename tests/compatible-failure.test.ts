import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadGraphModels } from '../server/projects/account-models.ts';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lockedProvider } from '../server/providers/desktop-secrets.ts';
import { ProviderService } from '../server/providers/store.ts';
import { compatibleCatalog, readCompatibleCatalog } from '../shared/compatible-capabilities.ts';
import { validateCanvasNodeInputs } from '../shared/node-validation.ts';
import type { CanvasNode, ModelDescriptor, ProviderConfig } from '../shared/types.ts';
import { needsProviderSetupForNode, needsProviderSetupForWorkflow } from '../web/src/utils/providerReadiness.ts';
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

const signedOut = { signedIn: false, mode: 'byok' as const, connectorInstalled: false, checkedAt: '' };
const ark = { ...relay, id: 'volcengine-ark', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3' };
const [seedream] = compatibleCatalog({ providerId: ark.id, baseUrl: ark.baseUrl },
  readCompatibleCatalog([{ id: 'doubao-seedream-5-0-pro-260915' }]));
const [clip, effect, editOnly] = compatibleCatalog({ providerId: relay.id, baseUrl: relay.baseUrl! }, readCompatibleCatalog([
  { id: 'studio-clip', modality: 'video' },
  { id: 'eleven_text_to_sound_v2' },
  { id: 'edit-only-alias', modality: 'image', capabilities: { supported_modes: ['image-to-image'] } },
]));

async function projectIssue(params: Params) {
  const entry = params.models[0];
  const service = {
    listProviders: async () => params.providers,
    listModelsWithWarnings: async () => ({ models: params.models, warnings: params.modelWarnings }),
    mediaCatalog: async () => () => ({ entry, model: entry.id, providerId: entry.providerId }),
  } as unknown as ProviderService;
  const routing = await loadGraphModels(service, [{ ...params.node.data, type: params.node.type }], { allowFallbackOnly: true });
  assert.ok(routing);
  return routing.report([params.node], params.canvas).blockedNodes?.[0];
}

for (const [entry, mode, reason] of [
  [clip, 'text-to-video', 'Compatible videos require an API key.'],
  [effect, 'text-to-sfx', 'Sound effects require an API key.'],
] as const) {
  const stale = { ...entry, available: false, disabledReason: reason };
  test(mode + ' keeps signed-out setup reachable and classifies the missing key as BYOK', () => {
    const params = request(stale, mode, 0);
    params.providers = [{ ...relay, hasApiKey: false }];
    const setup = evaluateCanvasNodeAvailability({ ...params, accountStatus: signedOut });
    assert.equal(setup.ready, true);
    assert.equal(setup.notice?.code, 'missing_key');
    const blocked = evaluateCanvasNodeAvailability({ ...params, accountStatus: { ...signedOut, signedIn: true } });
    assert.equal(blocked.ready, false);
    assert.equal(blocked.kind, 'byok_model_unavailable');
    assert.equal(blocked.failure?.code, 'missing_key');
  });

  test(mode + ' recovers after key setup while the old catalog row is still present', () => {
    const params = request(stale, mode, 0);
    assert.equal(evaluateCanvasNodeAvailability(params).ready, true);
    assert.equal(stale.available, false);
    params.node.data.mode = entry === clip ? 'video-extend' : 'text-to-speech';
    blocked(params, { code: 'missing_endpoint' }, /endpoint/, /接口/);
  });
}

test('a credential read error keeps setup reachable even when the relay normally accepts keyless images', () => {
  const params = request(limited);
  params.providers = [lockedProvider({ ...relay, hasApiKey: false }, 'API_KEY_UNREADABLE')];
  const setup = evaluateCanvasNodeAvailability({ ...params, accountStatus: signedOut });
  assert.equal(setup.ready, true);
  assert.equal(setup.notice?.code, 'missing_key');
  const pending = evaluateCanvasNodeAvailability(params);
  assert.equal(pending.ready, false);
  assert.equal(pending.kind, 'byok_model_unavailable');
});

test('restored keys do not bypass image count and size checks on stale entries', () => {
  const stale = { ...limited, providerId: 'openai', available: false, disabledReason: 'OpenAI API key is missing.' };
  const params = request(stale, 'edit', 2);
  params.providers = [{ ...relay, id: 'openai' }];
  blocked(params, { code: 'image_limit', limit: 1 }, /at most 1 input image/, /最多.*1 张/);
  params.node.data.inputAssets?.pop();
  assert.equal(evaluateCanvasNodeAvailability(params).ready, true);
  const invalid = request({ ...seedream, available: false, disabledReason: 'Ark API key is missing.' });
  invalid.providers = [ark];
  invalid.node.data.resolution = '4K';
  blocked(invalid, { code: 'unsupported_spec' }, /resolution/, /分辨率/);
});

test('Seedream uses resolution for upscaling unless explicit scales are declared', async () => {
  const params = request(seedream, 'upscale');
  params.providers = [ark];
  Object.assign(params.node.data, { outscale: 2, resolution: '2K' });
  assert.equal(evaluateCanvasNodeAvailability(params).ready, true);
  assert.equal(await projectIssue(params), undefined);
  const restricted = { ...seedream, capabilities: { ...seedream.capabilities, outscales: [4] } };
  blocked({ ...params, models: [restricted] }, { code: 'unsupported_scale', scale: 2 }, /2×/, /2 倍/);
});

for (const [provider, id] of [
  [ark, 'doubao-seedance-2-5-flash-261115'],
  [{ ...relay, id: 'agnes', baseUrl: 'https://api.agnes-ai.cn/v1' }, 'agnes-video-2.5-flash'],
] as const) {
  test('a pinned native video remains usable during failed discovery on ' + provider.id, () => {
    const params = request({ ...clip, id, providerId: provider.id }, 'text-to-video', 0);
    params.models = [];
    params.providers = [provider];
    params.modelWarnings = [{ providerId: provider.id, code: 'provider_catalog_failed', message: 'offline' }];
    assert.equal(evaluateCanvasNodeAvailability(params).ready, true);
    const keyless = { ...params, providers: [{ ...provider, hasApiKey: false }], accountStatus: { ...signedOut, signedIn: true } };
    blocked(keyless, { code: 'missing_key' }, /API key/, /API Key/);
    params.node.data.model = 'unknown-clip';
    blocked(params, { code: 'stale_catalog' }, /catalog/, /目录/);
  });
}

for (const [entry, code] of [
  [editOnly, 'missing_endpoint'],
  [{ ...limited, compatible: { ...limited.compatible!, protocol: 'unsupported' } }, 'missing_endpoint'],
  [{ ...limited, available: false, disabledReason: 'Disabled by policy.' }, 'disabled'],
] as const) {
  test('an unwired model still reports ' + code + ' for ' + (entry.disabledReason ?? entry.id), async () => {
    for (const mode of ['image-to-image', 'upscale']) {
      const params = request(entry, mode, 0);
      assert.equal((await projectIssue(params))?.failure?.code, code);
      const result = evaluateCanvasNodeAvailability(params);
      assert.equal(result.ready, false);
      assert.equal(result.failure?.code, code);
    }
  });
}

test('the project report uses the provider ID when the display name is blank', async () => {
  const params = request(limited);
  params.providers = [{ ...relay, enabled: false, name: '' }];
  assert.match((await projectIssue(params))!.reason, /studio.*studio/);
});

test('the signed-out Run action opens setup for a pinned keyless effect or unreadable credential', () => {
  const audio = request(effect, 'text-to-sfx', 0);
  const other = { ...relay, id: 'other' };
  const keyless = { ...relay, hasApiKey: false };
  assert.equal(needsProviderSetupForNode(audio.node, signedOut, [keyless, other], true, audio.models), true);
  assert.equal(needsProviderSetupForNode(audio.node, signedOut, [relay], true, audio.models), false);
  const photo = request(limited);
  const unreadable = lockedProvider({ ...relay, hasApiKey: false }, 'API_KEY_UNREADABLE');
  assert.equal(needsProviderSetupForNode(photo.node, signedOut, [unreadable, other], true, photo.models), true);
  assert.equal(needsProviderSetupForNode(photo.node, signedOut, [keyless], true, photo.models), false);
});

test('the video setup gate uses the restored key without overriding an explicit disable', () => {
  const params = request(clip, 'text-to-video', 0);
  const stale = { ...clip, available: false, disabledReason: 'Compatible videos require an API key.' };
  assert.equal(needsProviderSetupForNode(params.node, signedOut, [relay], true, [stale]), false);
  const disabled = { ...stale, compatible: { ...clip.compatible!, declared: { available: false } } };
  assert.equal(needsProviderSetupForNode(params.node, signedOut, [relay], true, [disabled]), true);
});

test('locked desktop credentials take precedence over the disabled flag in project reports and on the canvas', async () => {
  for (const error of ['KEYCHAIN_UNAVAILABLE', 'API_KEY_UNREADABLE'] as const) {
    const params = request(limited);
    const locked = lockedProvider({ ...relay, hasApiKey: false }, error);
    assert.equal(locked.enabled, false);
    params.providers = [locked, { ...relay, id: 'other' }];
    assert.equal((await projectIssue(params))?.failure?.code, 'missing_key');
    const result = evaluateCanvasNodeAvailability({ ...params, accountStatus: signedOut });
    assert.equal(result.ready, true);
    assert.equal(result.notice?.code, 'missing_key');
    assert.equal(needsProviderSetupForNode(params.node, signedOut, params.providers, true, params.models), true);
  }
});

test('unconfigured cloud presets need a key even when initially disabled', async () => {
  for (const id of ['openai', 'openrouter', 'new-api', 'gemini', 'deepseek', 'volcengine-ark']) {
    const provider = { ...relay, id, enabled: false, hasApiKey: false };
    const params = request({ ...limited, providerId: id });
    params.providers = [provider];
    blocked(params, { code: 'missing_key' }, /API key/, /API Key/);
    assert.equal((await projectIssue(params))?.failure?.code, 'missing_key', id);
    blocked({ ...params, providers: [{ ...provider, hasApiKey: true }] }, { code: 'disabled' }, /disabled/, /停用/);
    blocked({ ...params, providers: [{ ...provider, baseUrl: '' }] }, { code: 'missing_endpoint' }, /endpoint/, /接口/);
  }
});

const [speech] = compatibleCatalog({ providerId: relay.id, baseUrl: relay.baseUrl! }, readCompatibleCatalog([{ id: 'tts-1' }]));
for (const [entry, mode] of [[limited, 'text-to-image'], [speech, 'text-to-speech']] as const) {
  test('another ready channel cannot cover a pinned keyless ' + entry.modality + ' preset', () => {
    for (const id of ['openai', 'openrouter', 'new-api', 'gemini', 'deepseek', 'agnes']) {
      const baseUrl = id === 'agnes' ? 'https://api.agnes-ai.cn/v1' : relay.baseUrl;
      const params = request({ ...entry, providerId: id }, mode, 0);
      const pinned = { ...relay, id, baseUrl, hasApiKey: false };
      for (const enabled of [true, false]) {
        const providers = [relay, { ...pinned, enabled }];
        const result = evaluateCanvasNodeAvailability({ ...params, providers, accountStatus: signedOut });
        assert.equal(result.ready, true);
        assert.equal(result.notice?.code, 'missing_key');
        assert.equal(needsProviderSetupForNode(params.node, signedOut, providers, true, params.models), true, id);
        assert.equal(needsProviderSetupForWorkflow([params.node], undefined, signedOut, providers, true, params.models), true, id);
      }
      assert.equal(needsProviderSetupForNode(params.node, signedOut, [{ ...pinned, hasApiKey: true }], true, params.models), false);
    }
  });
}

test('a provider-prefixed sound effect or alias still requires its own key', () => {
  const params = request({ ...effect, aliases: ['foley'] }, 'text-to-sfx', 0);
  const providers = [{ ...relay, hasApiKey: false }, { ...relay, id: 'other' }];
  for (const id of ['  studio/eleven_text_to_sound_v2  ', 'studio/FOLEY']) {
    params.node.data.model = id;
    const result = evaluateCanvasNodeAvailability({ ...params, providers, accountStatus: signedOut });
    assert.equal(result.ready, true);
    assert.equal(result.notice?.code, 'missing_key');
    assert.equal(needsProviderSetupForNode(params.node, signedOut, providers, true, params.models), true);
    assert.equal(needsProviderSetupForWorkflow([params.node], undefined, signedOut, providers, true, params.models), true);
  }
  params.node.data.model = 'other/foley';
  assert.equal(needsProviderSetupForNode(params.node, signedOut, providers, true, params.models), false);
});

for (const [provider, id] of [
  [ark, 'doubao-seedance-2-5-flash-261115'],
  [{ ...relay, id: 'agnes', baseUrl: 'https://api.agnes-ai.cn/v1' }, 'agnes-video-2.5-flash'],
] as const) {
  const [entry] = compatibleCatalog({ providerId: provider.id, baseUrl: provider.baseUrl }, readCompatibleCatalog([{ id }]));
  const warning = { providerId: provider.id, code: 'provider_catalog_failed' as const, message: 'offline' };

  test(provider.id + ' checks cached native rows during a catalog outage, including project reports', async () => {
    const params = request(entry, 'text-to-video', 0);
    params.providers = [provider];
    params.modelWarnings = [warning];
    assert.equal(evaluateCanvasNodeAvailability(params).ready, true);
    assert.equal(await projectIssue(params), undefined);
    assert.equal(evaluateCanvasNodeAvailability({ ...params, modelWarnings: [], modelsStatus: 'error' }).ready, true);
    blocked({ ...params, models: [{ ...entry, available: false }] }, { code: 'disabled' }, /disabled/, /停用/);
    params.node.data.mode = 'video-extend';
    blocked(params, { code: 'missing_endpoint' }, /endpoint/, /接口/);
  });

  test(provider.id + ' handles matching prefixes with or without a cached native video row', () => {
    const params = request(entry, 'text-to-video', 0);
    params.providers = [provider];
    params.modelWarnings = [warning];
    params.node.data.model = '  ' + provider.id + '/' + id + '  ';
    assert.equal(evaluateCanvasNodeAvailability({ ...params, models: [] }).ready, true);
    assert.equal(evaluateCanvasNodeAvailability(params).ready, true);
    blocked({ ...params, models: [{ ...entry, available: false }] }, { code: 'disabled' }, /disabled/, /停用/);
    params.node.data.model = 'other/' + id;
    blocked(params, { code: 'stale_catalog' }, /catalog/, /目录/);
  });
}

test('cached native video aliases still enforce reference limits during failed discovery', () => {
  const [entry] = compatibleCatalog({ providerId: ark.id, baseUrl: ark.baseUrl }, readCompatibleCatalog([
    { id: 'doubao-seedance-2-5-flash-261115', capabilities: { max_input_images: 1 } },
  ]));
  const params = request({ ...entry, aliases: ['native-clip'] }, 'reference-to-video', 2);
  params.node.data.model = 'native-clip';
  params.providers = [ark];
  params.modelsStatus = 'error';
  blocked(params, { code: 'image_limit', limit: 1 }, /at most 1 input image/, /最多.*1 张/);
  params.node.data.inputAssets?.pop();
  assert.equal(evaluateCanvasNodeAvailability(params).ready, true);
  params.node.data.providerId = undefined;
  blocked(params, { code: 'stale_catalog' }, /catalog/, /目录/);
});
