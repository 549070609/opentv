import { agnesVideoFeatures, isManualCompatibleModel } from './compatible-provider.ts';
import type { ModelDescriptor, ProviderConfig } from './types.ts';

// This comparison only scopes model overrides. Credentials stay bound to the full URL.
export function sameCompatibleGateway(previous = '', next = ''): boolean {
  const a = URL.parse(previous);
  const b = URL.parse(next);
  return !!a && !!b && ['https:', 'http:'].includes(a.protocol) &&
    a.protocol === b.protocol && a.hostname === b.hostname &&
    !a.username && !a.password && !b.username && !b.password && a.search === b.search && a.hash === b.hash;
}

export function runwayFrameCapabilities() {
  return {
    maxInputImages: 2, aspectRatios: ['16:9', '9:16'], resolutions: ['720p', '1080p'],
    durations: [4, 6, 8], defaultDuration: 4, defaultResolution: '720p',
  };
}

export function unsupportedRunwayRatio(model?: ModelDescriptor, ratio?: string) {
  return model?.compatible?.protocol === 'runway-video' && ratio !== undefined &&
    !model.capabilities?.aspectRatios?.includes(ratio);
}

export function stripProviderPrefix(id: string, prefix: string, modality: string) {
  if (!id.startsWith(prefix + '/')) return id;
  const suffix = id.slice(prefix.length + 1);
  return modality === 'video' ? suffix.trim() : suffix;
}

export function compatibleVideoResolution(model?: ModelDescriptor, provider?: ProviderConfig, modelId?: string) {
  if (model) return model.providerKind === 'openai-compatible' ? model.capabilities?.defaultResolution : undefined;
  // Pinned videos can run before discovery, or while this provider's catalog is down.
  if (provider?.kind !== 'openai-compatible' || !provider.baseUrl) return;
  const raw = modelId?.trim() || provider.defaultVideoModel?.trim();
  if (!raw) return;
  const literal = provider.customModels?.findLast(m => isManualCompatibleModel(m) && m.id === raw);
  const id = literal ? raw : stripProviderPrefix(raw, provider.id, 'video');
  const manual = literal ?? provider.customModels?.find(m => m.id === id || m.aliases?.some(a => a.toLowerCase() === id.toLowerCase()));
  return agnesVideoFeatures(provider.baseUrl, manual?.id ?? id)?.capabilities.defaultResolution ??
    (manual && isManualCompatibleModel(manual) ? manual.capabilities?.defaultResolution : undefined);
}
