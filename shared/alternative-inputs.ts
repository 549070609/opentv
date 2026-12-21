import { compatibleImageCount } from './compatible-image-inputs.ts';
import { canonicalizeVideoMode } from './model-capabilities.ts';
import { lockedImageEntries } from './media-refs.ts';
import { canvasMediaInputs, getOrderedIncomingEntries, resolveFirstLastFrameEntries } from './node-validation.ts';
import type { CanvasDocument, CanvasNode, StoryEntity } from './types.ts';

export type AlternativeGraph = Pick<CanvasDocument, 'nodes' | 'edges' | 'consistencyLock'>;

export function alternativeInputs(
  node: CanvasNode, canvas?: AlternativeGraph, planned?: ReadonlySet<string>, entities?: readonly StoryEntity[],
  includeOptionalLocks = false,
) {
  const media = canvasMediaInputs(node, getOrderedIncomingEntries(canvas, node.id), planned);
  const { firstFrame, lastFrame } = resolveFirstLastFrameEntries(media.imageEntries);
  const common = { videos: media.directVideoCount, audio: media.directAudioCount };
  if (node.type === 'image') {
    const directImages = compatibleImageCount(node, canvas, planned);
    const images = canvas?.consistencyLock?.locked && (directImages || includeOptionalLocks)
      ? compatibleImageCount(node, canvas, planned, entities) : directImages;
    return { ...common, images, directImages };
  }
  let images = media.imageEntries.length;
  if (node.type === 'video' && images && canonicalizeVideoMode(node.data.mode) === 'reference-to-video') {
    const paths = new Set(media.imageEntries.map(entry => entry.key));
    for (const entry of lockedImageEntries(canvas, node, entities, planned, true)) paths.add(entry.key);
    images = paths.size;
  }
  return { ...common, images, firstFrame: Boolean(firstFrame), lastFrame: Boolean(lastFrame) };
}
