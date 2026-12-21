import { arkImageFeatures, compatibleImageSpec } from './ark-image.ts';
import copy from './compatible-failure.json' with { type: 'json' };
import { isArkProvider, requiresCompatibleKey } from './compatible-provider.ts';
import { canonicalizeAudioRequest, canonicalizeImageMode, canonicalizeVideoMode } from './model-capabilities.ts';
import type { CanvasNodeData, ModelCatalogWarning, ModelDescriptor, ModelModality, ProviderConfig } from './types.ts';

export type CompatibleFailure =
  | { code: 'image_limit'; limit: number }
  | { code: 'unsupported_scale'; scale: number }
  | { code: 'unconfirmed' | 'missing_endpoint' | 'editing_unsupported' | 'missing_source'
      | 'disabled' | 'missing_key' | 'stale_catalog' | 'unsupported_spec' };

export const compatibleFailureCopy = { ...copy, 'ja-JP': copy['en-US'], 'ko-KR': copy['en-US'] };

export function compatibleFailureMessage(failure: CompatibleFailure, messages: typeof copy['en-US'], name = '') {
  if (failure.code === 'image_limit') return failure.limit === 1 ? messages.single_image
    : messages.image_limit.replace('{limit}', String(failure.limit));
  if (failure.code === 'unsupported_scale') return messages.unsupported_scale.replace('{scale}', String(failure.scale));
  return messages[failure.code].replace('{name}', () => name);
}

// Only the resolved protocol is authoritative. An unknown alias can claim edits
// in /models without having a sender configured for it.
export function editFailure(model: ModelDescriptor): CompatibleFailure {
  const info = model.compatible;
  const declared = info?.declared;
  if (declared?.supportsImageEdits === false || declared?.supportsReferenceImages === false ||
      declared?.maxInputImages === 0 || info?.protocol === 'ark-images') return { code: 'editing_unsupported' };
  if (info?.source === 'manual' || info?.source === 'known' || info?.protocol.startsWith('openai-images-edit')) {
    return { code: 'missing_endpoint' };
  }
  return { code: 'unconfirmed' };
}

export function compatibleFailure(input: {
  provider: ProviderConfig;
  model?: ModelDescriptor;
  modality: ModelModality;
  data: Partial<CanvasNodeData>;
  images?: number;
  warnings: readonly ModelCatalogWarning[];
  catalogError?: boolean;
}): CompatibleFailure | undefined {
  const { provider, model, modality, data, images, warnings } = input;
  const { id, baseUrl = '' } = provider;
  const info = model?.compatible;
  if (!provider.enabled) return { code: 'disabled' };
  if (!baseUrl.trim()) return { code: 'missing_endpoint' };
  const needsKey = requiresCompatibleKey(id, baseUrl) || modality === 'video' || info?.protocol === 'elevenlabs-sfx';
  if (provider.credentialError || (needsKey && !provider.hasApiKey && !provider.apiKey?.trim())) return { code: 'missing_key' };
  if (info?.source !== 'manual' && (input.catalogError || warnings.some(w => w.providerId === id &&
      (!w.modality || w.modality === modality) && (w.code === 'provider_catalog_failed' || w.code === 'media_catalog_failed')))) {
    return { code: 'stale_catalog' };
  }
  if (!model) return;
  if (info?.declared.available === false) return { code: 'disabled' };
  const mode = canonicalizeImageMode(data.mode);
  if (modality === 'image' && images === 0 && (mode === 'image-to-image' || mode === 'upscale')) {
    return { code: 'missing_source' };
  }
  if (info?.protocol === 'unsupported') return { code: 'missing_endpoint' };
  if (modality === 'image' && mode !== 'upscale' && (images || mode === 'image-to-image') &&
      info && !model.supportedModes?.includes('image-to-image')) return editFailure(model);
  if (info && !model.supportedModes?.length) return { code: 'missing_endpoint' };
  if (model.available === false) return { code: 'disabled' };

  if (modality !== 'image') {
    // Do not guess a video mode from an incomplete graph.
    const requested = modality === 'video' ? canonicalizeVideoMode(data.mode)
      : canonicalizeAudioRequest(data.mode, data.audioTrackKind);
    if (info && requested && !model.supportedModes?.includes(requested)) return { code: 'missing_endpoint' };
    const limit = info?.declared.maxInputImages;
    if (requested === 'reference-to-video' && images && limit && images > limit) return { code: 'image_limit', limit };
    return;
  }
  if (mode === 'upscale' && data.outscale !== undefined && !model.capabilities?.outscales?.includes(data.outscale)) {
    return { code: 'unsupported_scale', scale: data.outscale };
  }
  const { error } = compatibleImageSpec(id, baseUrl, model, data, images);
  if (!error) return;
  const ark = isArkProvider(id, baseUrl);
  const limit = mode === 'upscale' ? 1 : ark ? arkImageFeatures(model.id, model)?.capabilities.maxInputImages
    : Math.min(16, model.capabilities?.maxInputImages ?? 16);
  if (images && limit && images > limit) return { code: 'image_limit', limit };
  if (!ark && mode !== 'upscale' && (images || mode === 'image-to-image')) return editFailure(model);
  if (mode === 'upscale' && !ark) return { code: 'missing_endpoint' };
  const required = mode === 'upscale' ? mode : images || mode === 'image-to-image' ? 'image-to-image' : 'text-to-image';
  if (info && !model.supportedModes?.includes(required)) return { code: 'missing_endpoint' };
  return { code: 'unsupported_spec' };
}
