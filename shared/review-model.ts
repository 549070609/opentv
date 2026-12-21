import { compatibleVideoModel, matchMedia } from './media-model.ts';
import { findCuratedModel } from './model-presets.ts';
import type { CanvasNode, ModelDescriptor } from './types.ts';

export function reviewModel(node: CanvasNode, models: readonly ModelDescriptor[]) {
  const { providerId } = node.data;
  const id = node.data.model?.trim();
  const matches = (m: ModelDescriptor) => m.modality === node.type && (!providerId || providerId === m.providerId);
  if (node.type === 'video') {
    const video = compatibleVideoModel(models, id, providerId);
    if (!id || video?.compatible?.protocol === 'runway-video') return video;
    const prefix = id.includes('/') ? id.split('/')[0] : undefined;
    const channel = prefix && models.some(m => m.providerKind === 'openai-compatible' && m.providerId === prefix);
    // Match dispatch even when two channels advertise the same ID or alias.
    if (channel || models.some(m => matches(m) && m.providerKind === 'openai-compatible' &&
        (m.id === id || m.aliases?.some(alias => alias.toLowerCase() === id.toLowerCase())))) {
      return matchMedia(models, 'video', { model: id, providerId, prefix: channel ? prefix : undefined }).entry;
    }
  }
  if (!id) return;
  const preset = findCuratedModel(id);
  return models.find(m => matches(m) && (m.id === id || m.aliases?.includes(id))) ??
    (preset && matches(preset) ? preset : undefined);
}
