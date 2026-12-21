import type { ProviderConfig, ModelDescriptor, ModelModality } from '../../shared/types.ts';
import { isArkVideoModel } from '../../shared/compatible-provider.ts';
import { currentGeneration } from '../generation-tracking.ts';
import { MissingProviderCredentialsError } from './errors.ts';
import { detectLocalVideoEngine } from './local-video.ts';
import { providerH3Model } from './local-video-models.ts';
import { localFailure } from './local-diagnostics.ts';

// Known incompatibilities are preflight failures. Marking a request as dispatched
// before these checks would leave the node waiting for a job that never existed.
export function checkProviderSupport(provider: ProviderConfig, modality: ModelModality, modelId = '') {
  const engine = provider.kind === 'local-video' ? detectLocalVideoEngine(provider) : undefined;
  const trace = currentGeneration();
  if (trace && engine) trace.localEngine = engine;
  const local = providerH3Model(provider, modelId);
  const unsupported = provider.kind === 'local-video'
    ? modality === 'audio' || modality === 'text' ||
      (modality === 'image' && (engine === 'h3c' || engine === 'h3-ncnn')) ||
      Boolean(local && local.modality !== modality)
    : provider.kind === 'openai-compatible' && modality === 'video'
      && !isArkVideoModel(provider.id, provider.baseUrl ?? '', modelId);
  if (unsupported) {
    const error = new MissingProviderCredentialsError(`Provider "${provider.id}" does not support ${modality} generation.`);
    if (engine) {
      trace?.resolved(modelId, provider.id, provider.kind);
      throw localFailure(error, 'unsupported');
    }
    throw error;
  }
  if (provider.kind === 'openai-compatible' && !provider.baseUrl) {
    throw new MissingProviderCredentialsError(`Provider "${provider.id}" is missing baseUrl.`);
  }
}

// Count the payload before reading any files or marking a job as dispatched.
// The frame inputs can also be present in the reference list.
export function checkCompatibleLimits(model: ModelDescriptor, input: {
  image?: string | Buffer; lastImage?: string | Buffer; referenceImages?: (string | Buffer)[]; video?: string | Buffer;
}) {
  const limits = model.compatible?.declared;
  if (model.providerKind !== 'openai-compatible' || !limits) return;
  const { image, lastImage, referenceImages = [], video } = input;
  const count = Number(!!image) + Number(!!lastImage) +
    referenceImages.filter(ref => ref !== image && ref !== lastImage).length;
  if (limits.maxInputImages !== undefined && count > limits.maxInputImages) {
    throw new Error(`${model.id} supports at most ${limits.maxInputImages} input images.`);
  }
  if (video && limits.maxInputVideos === 0) {
    throw new Error(`${model.id} does not support input videos.`);
  }
}

export function localFallback(provider: ProviderConfig, id: string, modality: ModelModality): ModelDescriptor {
  return {
    id, name: id, displayName: `${id} (Local · Free)`,
    providerId: provider.id, providerKind: 'local-video', modality,
    categories: ['local', 'free'], costTier: 'budget-10x', priceUsd: 0, priceLabel: 'Local · Free',
  };
}
