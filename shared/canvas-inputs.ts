import { getOrderedIncomingEntries } from './media-refs.ts';
import type { AssetRef, CanvasDocument, CanvasNode, NodeType } from './types.ts';

export function upstreamTextParts(
  entries: readonly { source: CanvasNode }[],
  planned?: ReadonlySet<string>,
): string[] {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const { source } of entries) {
    if (source.type !== 'text' && source.type !== 'script' && source.type !== 'director') continue;
    if (seen.has(source.id)) continue;
    seen.add(source.id);
    const text = source.data.outputText?.trim() || source.data.prompt?.trim();
    if (text) parts.push(text);
    else if (planned?.has(source.id)) parts.push(`__planned_text__:${source.id}`);
  }
  return parts;
}

export function assetEntryKey(ref: AssetRef): string {
  return ref.relativePath?.trim() || '';
}

export function isFramePort(handle?: string | null): boolean {
  return handle === 'first_frame' || handle === 'last_frame';
}

export function connectedImageAssets(source: CanvasNode, targetType: NodeType, handle?: string): AssetRef[] | undefined {
  const { outputAssets, inputAssets, stage3d } = source.data;
  if (source.type === 'image') {
    if (outputAssets?.length) return outputAssets;
    const inputs = inputAssets ?? [];
    return targetType === 'video' && isFramePort(handle) ? inputs.filter(ref => ref.role !== 'reference') : inputs;
  }
  if (source.type !== 'stage3d' || (targetType !== 'video' && targetType !== 'image' && targetType !== 'editor')) return;
  if (outputAssets?.length) return outputAssets;
  if (targetType !== 'video') return;
  const cameras = stage3d?.cameras ?? [];
  const camera = cameras.find(pin => pin.id === stage3d?.activeCameraId) ?? cameras[0];
  if (camera?.lastCapturePath) {
    return [{ id: camera.id, kind: 'image', name: camera.label, relativePath: camera.lastCapturePath, createdAt: '' }];
  }
}

export function referenceRoleConflict(canvas: CanvasDocument | undefined, node: CanvasNode, mode: string, planned?: ReadonlySet<string>) {
  const reference = mode === 'reference-to-video';
  if (!reference && node.data.referenceLinks?.length) return true;
  if (node.data.inputAssets?.some(a => {
    if (a.role === 'ref_video' || a.role === 'ref_audio') return !reference || a.role !== 'ref_' + a.kind;
    return reference && (a.kind === 'video' || a.kind === 'audio') && a.role && a.role !== 'reference';
  })) return true;
  return getOrderedIncomingEntries(canvas, node.id).some(({ edge, source }) => {
    const handle = edge.targetHandle;
    if (!reference) return handle === 'ref_video' || handle === 'ref_audio';
    const kind = source.type === 'editor' ? 'video' : source.type;
    if (kind !== 'audio' && kind !== 'video') return isFramePort(handle);
    if (handle && handle !== 'in' && handle !== 'ref_' + kind) return true;
    if (planned?.has(source.id)) return false;
    const refs = source.data.outputAssets?.length ? source.data.outputAssets : source.data.inputAssets;
    return !refs?.some(ref => ref.kind === kind && assetEntryKey(ref));
  });
}
