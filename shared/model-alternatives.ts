import { arkImageFeatures, compatibleImageSpec } from './ark-image.ts';
import { atlasUpscaler } from './atlas-upscaler.ts';
import { isArkProvider, requiresCompatibleKey } from './compatible-provider.ts';
import {
  canonicalizeAudioRequest, canonicalizeImageMode, canonicalizeVideoMode,
  findResolutionMatch, getAllowedAspectRatios, getAllowedDurations, getAllowedResolutions, isModelAvailable,
  openDesignModelSupportsRequest, speechVoicePatch, speechVoiceState,
} from './model-capabilities.ts';
import { validUpscaleSpec } from './model-presets.ts';
import type {
  CanvasNodeData, ModelCatalogWarning, ModelDescriptor, ModelModality, ProviderConfig,
} from './types.ts';

export interface AlternativeRequest {
  modality: ModelModality;
  data: Partial<CanvasNodeData>;
  /** Undefined when the caller cannot see upstream connections. */
  images?: number;
  /** Direct sources exclude optional consistency references, which cannot satisfy an edit-only model. */
  directImages?: number;
  videos?: number;
  audio?: number;
  firstFrame?: boolean;
  lastFrame?: boolean;
}

export interface AlternativeCatalog {
  models: readonly ModelDescriptor[];
  providers: readonly ProviderConfig[];
  signedIn: boolean;
  warnings?: readonly ModelCatalogWarning[];
  preferredModelId?: string;
  /** An incomplete snapshot or an unknown input set cannot establish that no model matches. */
  incomplete?: boolean;
}

export type ModelFailure =
  | { code: 'image_limit'; limit: number }
  | { code: 'unsupported_scale'; scale: number }
  | { code: 'unconfirmed' | 'missing_endpoint' | 'editing_unsupported' | 'missing_source'
      | 'disabled' | 'missing_key' | 'stale_catalog' | 'unsupported_spec' };

export interface ModelAlternative {
  id: string;
  providerId: string;
  displayName: string;
  providerName: string;
  billing: 'account' | 'provider';
  editModeRequired?: boolean;
}

export interface ModelAdvice {
  failure: ModelFailure;
  /** Absent for errors that cannot be solved by changing the model. */
  alternatives?: ModelAlternative[];
}

function requestedMode({ modality, data, images }: AlternativeRequest) {
  if (modality === 'image') {
    const mode = canonicalizeImageMode(data.mode);
    return images && mode !== 'upscale' ? 'image-to-image' : mode ?? 'text-to-image';
  }
  if (modality === 'video') return canonicalizeVideoMode(data.mode) ?? (images ? 'image-to-video' : 'text-to-video');
  if (modality === 'audio') return canonicalizeAudioRequest(data.mode, data.audioTrackKind) ?? 'text-to-speech';
}

export function catalogFailed(
  providerId: string, modality: ModelModality, warnings?: readonly ModelCatalogWarning[], model?: ModelDescriptor,
) {
  return warnings?.some(w => w.providerId === providerId && (!w.modality || w.modality === modality) &&
    w.code !== 'text_catalog_failed' && w.code !== 'missing_runtime_key' &&
    !(w.code === 'provider_catalog_failed' && model?.compatible?.source === 'manual'));
}

function configurationFailure(provider: ProviderConfig, signedIn: boolean): ModelFailure | undefined {
  if (!provider.enabled) return { code: 'disabled' };
  if (provider.kind === 'opendesign-account') return signedIn ? undefined : { code: 'disabled' };
  if (provider.kind === 'openai-compatible') {
    if (!provider.baseUrl?.trim()) return { code: 'missing_endpoint' };
    if (!requiresCompatibleKey(provider.id, provider.baseUrl) && !provider.credentialError) return;
  }
  if (provider.credentialError || !(provider.hasApiKey || provider.apiKey?.trim())) return { code: 'missing_key' };
}

function declaredMode(model: ModelDescriptor, mode: string) {
  const normalize = model.modality === 'image' ? canonicalizeImageMode :
    model.modality === 'video' ? canonicalizeVideoMode : canonicalizeAudioRequest;
  const modes = model.supportedModes?.length ? model.supportedModes : model.categories;
  if (modes.some(value => normalize(value) === mode)) return true;
  if (model.supportedModes?.length) return false;
  if (mode === 'image-to-image') return model.supportsReferenceImages === true ||
    model.categories.some(value => value.toLowerCase() === 'image-edit');
  if (mode === 'first-last-frame') return model.supportsFirstLastFrame === true;
  return mode === 'video-extend' && model.capabilities?.supportsOmniReferenceExtend === true &&
    model.categories.some(value => canonicalizeVideoMode(value) === 'video-to-video');
}

function imageLimit(model: ModelDescriptor, provider: ProviderConfig, mode: string) {
  if (mode === 'upscale') return 1;
  if (model.modality === 'image' && provider.kind === 'openai-compatible' && isArkProvider(provider.id, provider.baseUrl ?? '')) {
    return arkImageFeatures(model.id, model)?.capabilities.maxInputImages;
  }
  return model.capabilities?.maxInputImages;
}

function matchesRequest(model: ModelDescriptor, provider: ProviderConfig, request: AlternativeRequest) {
  const { modality, data, images = 0, videos = 0, audio = 0 } = request;
  const mode = requestedMode(request);
  if (!mode || !declaredMode(model, mode) || data.mode?.trim().toLowerCase() === 'inpaint') return false;
  if (modality === 'image' && images && request.directImages === 0 && !declaredMode(model, 'text-to-image')) return false;
  if (model.providerKind === 'opendesign-account' &&
      !openDesignModelSupportsRequest(model, modality, { mode, audioTrackKind: data.audioTrackKind })) return false;
  if (model.providerKind === 'openai-compatible' &&
      (!model.compatible || model.compatible.protocol === 'unsupported' || !model.supportedModes?.length)) return false;
  if (modality === 'audio') {
    if (images || videos || audio) return false;
    const text = (mode === 'text-to-speech' && data.dialogueText?.trim()) || data.prompt?.trim() || '';
    if (model.capabilities?.maxTextLength && Array.from(text).length > model.capabilities.maxTextLength) return false;
    if (model.compatible?.protocol === 'elevenlabs-sfx') {
      const duration = data.durationSec;
      if (!provider.hasApiKey && !provider.apiKey?.trim()) return false;
      if (data.voiceId?.trim() || data.speakerVoice?.trim() || (data.audioTrackKind && data.audioTrackKind !== 'sfx')) return false;
      if (duration !== undefined && (!(duration >= 0.5 && duration <= 30) ||
          (model.capabilities?.durations?.length && !model.capabilities.durations.includes(duration)))) return false;
    }
    if (mode !== 'text-to-speech') return true;
    const binding = { model: model.id, providerId: model.providerId };
    const patch = speechVoicePatch(data, binding, model);
    const voice = speechVoiceState(model, { ...data, ...binding, ...patch });
    return !voice.blocked && !voice.pendingVerification;
  }
  if (modality !== 'image' && modality !== 'video') return false;
  if (atlasUpscaler(model)) {
    return mode === 'upscale' && !audio && (modality === 'image' ? images === 1 && !videos : videos === 1 && !images) &&
      validUpscaleSpec(model, data.resolution, data.outscale);
  }
  const limit = imageLimit(model, provider, mode);
  if (images > (limit ?? (mode === 'first-last-frame' ? 2 : 1))) return false;
  if (videos > (model.capabilities?.maxInputVideos ?? 1)) return false;
  if (mode === 'upscale' && data.outscale !== undefined && !model.capabilities?.outscales?.includes(data.outscale)) return false;
  if (modality === 'image') {
    if (audio || videos || (mode !== 'text-to-image' && !images)) return false;
    if (mode === 'image-to-image' && (model.supportsReferenceImages === false || model.capabilities?.supportsImageEdits === false)) return false;
    if (model.compatible?.protocol === 'images' && !isArkProvider(provider.id, provider.baseUrl ?? '') &&
        (data.resolution || (data.aspectRatio && data.aspectRatio !== 'auto')) &&
        !model.capabilities?.strictImageSize) return false;
    if (provider.kind === 'openai-compatible' &&
        compatibleImageSpec(provider.id, provider.baseUrl ?? '', model, data, images).error) return false;
  } else {
    if (data.generateAudio && !model.supportsAudioOutput) return false;
    if (data.durationSec && !getAllowedDurations(model).includes(data.durationSec)) return false;
    if (mode === 'lipsync') return provider.kind === 'atlascloud' && videos === 1 && audio === 1 && !images;
    if (mode === 'first-last-frame' && model.supportsFirstLastFrame === false) return false;
    if (mode === 'reference-to-video' && model.supportsReferenceImages === false) return false;
    if (mode === 'image-to-video' && model.capabilities?.supportsFirstFrame === false) return false;
    if (audio || videos !== Number(['video-extend', 'video-to-video', 'upscale'].includes(mode))) return false;
    if (mode === 'first-last-frame' && !(request.firstFrame && request.lastFrame && images === 2)) return false;
    if (mode === 'image-to-video' && (!request.firstFrame || images !== 1)) return false;
    if (mode === 'reference-to-video' && !images) return false;
    if (images && !['first-last-frame', 'image-to-video', 'reference-to-video'].includes(mode)) return false;
  }
  return (!data.aspectRatio || data.aspectRatio === 'auto' || getAllowedAspectRatios(modality, model, mode).includes(data.aspectRatio)) &&
    (!data.resolution || Boolean(findResolutionMatch(getAllowedResolutions(modality, model, data.aspectRatio, mode), data.resolution)));
}

/** Only consider the snapshot supplied by the caller. Never probe a route or change the node. */
export function findModelAlternatives(request: AlternativeRequest, catalog: AlternativeCatalog): ModelAlternative[] {
  const { data, modality } = request;
  const choices = new Map<string, ModelAlternative>();
  for (const model of catalog.models) {
    if (model.modality !== modality || !isModelAvailable(model) ||
        (model.id === data.model && model.providerId === data.providerId)) continue;
    const provider = catalog.providers.find(p => p.id === model.providerId && p.kind === model.providerKind);
    if (!provider || !['atlascloud', 'opendesign-account', 'openai-compatible'].includes(provider.kind) ||
        configurationFailure(provider, catalog.signedIn) || catalogFailed(provider.id, modality, catalog.warnings, model) ||
        !matchesRequest(model, provider, request)) continue;
    choices.set(JSON.stringify([provider.id, model.id]), {
      id: model.id, providerId: provider.id, providerName: provider.name || provider.id, displayName: model.displayName || model.id,
      billing: provider.kind === 'opendesign-account' ? 'account' : 'provider',
      ...(modality === 'image' && request.directImages !== 0 && requestedMode(request) === 'image-to-image' &&
        canonicalizeImageMode(data.mode) !== 'image-to-image' && !declaredMode(model, 'text-to-image')
        ? { editModeRequired: true } : {}),
    });
  }
  const rank = (item: ModelAlternative) => Number(item.providerId !== data.providerId) * 2 + Number(item.id !== catalog.preferredModelId);
  return [...choices.values()].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
}

function compatibleFailure(model: ModelDescriptor, provider: ProviderConfig, request: AlternativeRequest): ModelFailure | undefined {
  const { data, images, modality } = request;
  const mode = requestedMode(request);
  const declared = model.compatible?.declared;
  if (declared?.available === false) return { code: 'disabled' };
  if (model.compatible?.protocol === 'unsupported' || (model.compatible && !model.supportedModes?.length)) {
    return { code: 'missing_endpoint' };
  }
  if (model.compatible?.protocol === 'elevenlabs-sfx' && !provider.hasApiKey && !provider.apiKey?.trim()) return { code: 'missing_key' };
  if (!isModelAvailable(model)) return { code: 'disabled' };
  if (!mode) return;
  if (mode === 'upscale' && data.outscale !== undefined && !model.capabilities?.outscales?.includes(data.outscale)) {
    return { code: 'unsupported_scale', scale: data.outscale };
  }
  const limit = imageLimit(model, provider, mode);
  if (images && limit && images > limit) return { code: 'image_limit', limit };
  if (modality === 'image') {
    const ark = isArkProvider(provider.id, provider.baseUrl ?? '');
    const { error } = compatibleImageSpec(provider.id, provider.baseUrl ?? '', model, data, images);
    // Only explain a pre-existing sender error. Missing input alone does not disable a model.
    if (error && images === 0 && mode !== 'text-to-image') return { code: 'missing_source' };
    if (mode === 'image-to-image' && (declared?.supportsImageEdits === false || declared?.supportsReferenceImages === false ||
        declared?.maxInputImages === 0 || (ark && limit === 0))) return { code: 'editing_unsupported' };
    if (model.compatible && !declaredMode(model, mode) && mode !== 'image-to-image') return { code: 'missing_endpoint' };
    if (!error && (!model.compatible || declaredMode(model, mode))) return;
    if (mode === 'image-to-image' && !ark) {
      return { code: declared?.supportsImageEdits || declared?.protocol?.startsWith('openai-images-edit') ||
        model.compatible?.protocol.startsWith('openai-images-edit') || model.compatible?.source === 'known'
        ? 'missing_endpoint' : 'unconfirmed' };
    }
    if ((mode === 'upscale' && !ark) || (ark && !declaredMode(model, mode) && model.compatible)) return { code: 'missing_endpoint' };
    return { code: 'unsupported_spec' };
  }
  if (model.compatible && !declaredMode(model, mode)) return { code: 'missing_endpoint' };
}

export function compatibleModelAdvice(
  model: ModelDescriptor, provider: ProviderConfig, request: AlternativeRequest, catalog: AlternativeCatalog,
): ModelAdvice | undefined {
  if (request.modality === 'audio' && !request.data.mode?.trim() && !request.data.audioTrackKind &&
      model.compatible?.protocol === 'elevenlabs-sfx') {
    request = { ...request, data: { ...request.data, mode: 'text-to-sfx' } };
  }
  const failure = configurationFailure(provider, catalog.signedIn) ??
    (catalogFailed(provider.id, request.modality, catalog.warnings, model)
      ? { code: 'stale_catalog' } as const : compatibleFailure(model, provider, request));
  if (!failure) return;
  if (!['editing_unsupported', 'missing_endpoint', 'image_limit', 'unsupported_scale', 'unsupported_spec'].includes(failure.code) ||
      catalog.incomplete || (request.modality === 'image' && request.images === undefined) || !provider.baseUrl?.trim()) return { failure };
  const data = { ...request.data, model: model.id, providerId: provider.id };
  return { failure, alternatives: findModelAlternatives({ ...request, data }, catalog) };
}
