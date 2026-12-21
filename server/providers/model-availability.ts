import { compatibleImageSpec } from '../../shared/ark-image.ts';
import { requiresCompatibleKey } from '../../shared/compatible-provider.ts';
import type { CanvasNodeData, ModelCatalogWarning, ModelDescriptor, ProviderConfig } from '../../shared/types.ts';
import { compatibleModelAdvice, type ModelAdvice } from '../../shared/model-alternatives.ts';
import { bilingualModelAdvice } from '../../shared/model-advice-copy.ts';

export class ModelUnavailableError extends Error {
  readonly modelId: string;
  readonly alternatives: string[];
  readonly advice?: ModelAdvice;
  constructor(modelId: string, message: string, alternatives: string[] = [], advice?: ModelAdvice) {
    super(message);
    this.name = 'ModelUnavailableError';
    this.modelId = modelId;
    this.alternatives = alternatives;
    this.advice = advice;
  }
}

export function assertCompatibleImage(
  model: ModelDescriptor, provider: ProviderConfig, params: Partial<CanvasNodeData>, images: number | undefined,
  providers: ProviderConfig[], snapshot?: { models: ModelDescriptor[]; warnings: ModelCatalogWarning[] }, directImages = images,
) {
  const spec = compatibleImageSpec(provider.id, provider.baseUrl ?? '', model, params, images);
  const advice = compatibleModelAdvice(model, provider, {
    modality: 'image', data: params, images, directImages,
  }, {
    models: snapshot?.models ?? [], providers, warnings: snapshot?.warnings, incomplete: !snapshot,
    signedIn: Boolean(snapshot?.models.some(m => m.providerKind === 'opendesign-account')),
  });
  if (advice) {
    const detail = advice.failure.code === 'unsupported_spec' ? spec.error : undefined;
    const message = bilingualModelAdvice(advice, provider);
    throw new ModelUnavailableError(model.id, detail ? [detail, message].join(' ') : message,
      advice.alternatives?.map(m => m.id), advice);
  }
  if (spec.error) throw new ModelUnavailableError(model.id, spec.error);
  return spec.edit;
}

export function providerNeedsApiKey(provider: ProviderConfig): boolean {
  if (provider.kind === 'atlascloud' || provider.kind === 'fal' || provider.kind === 'wavespeed') {
    return !provider.apiKey?.trim();
  }
  if (provider.kind === 'openai-compatible' && requiresCompatibleKey(provider.id, provider.baseUrl)) {
    return !provider.apiKey?.trim();
  }
  return false;
}

export function isByokProviderReady(provider: ProviderConfig): boolean {
  if (!provider.enabled || provider.kind === 'opendesign-account') return false;
  if (provider.kind === 'local-video') return Boolean(provider.baseUrl?.trim());
  if (provider.kind === 'openai-compatible') {
    return Boolean(provider.baseUrl?.trim()) && !providerNeedsApiKey(provider);
  }
  return !providerNeedsApiKey(provider);
}
