import type { CanvasDocument, ProjectMetadata } from './types.ts';
import { outstandingVideoOrder } from './video-order-inputs.ts';
import { unchangedRejectedImage } from './rejected-image.ts';
import type { WorkflowFailure } from './workflow-scope.ts';

export function workflowRecovery(canvas: CanvasDocument, project: ProjectMetadata, failures: WorkflowFailure[]) {
  const nodes = new Map(canvas.nodes.map(node => [node.id, node]));
  const dependents = new Map<string, string[]>();
  const blocked = new Set<string>();
  const candidates: string[] = [];
  const groups = new Map<WorkflowFailure['reason'], string[]>();
  const orders = new Map<string, string>();
  for (const { nodeId, lastJobId, reason, sources, orderId } of failures) {
    for (const source of sources ?? []) {
      const children = dependents.get(source) ?? [];
      children.push(nodeId);
      dependents.set(source, children);
    }
    const node = nodes.get(nodeId);
    if (!node) {
      blocked.add(nodeId);
      continue;
    }
    const order = outstandingVideoOrder(project, canvas.id, nodeId);
    const replaced = node.data.lastJobId !== lastJobId;
    if (!order && replaced && node.data.status === 'completed') continue;
    // Skipped nodes may still display an old successful take, including its
    // paid receipt. Only a receipt for the failed attempt can resolve it.
    const receipt = reason === 'skipped' ? undefined : project.videoOrders?.findLast(o =>
      o.canvasId === canvas.id && o.nodeId === nodeId &&
      (orderId ? o.id === orderId : lastJobId && (o.jobId ?? o.id) === lastJobId));
    if (!order && receipt?.status === 'saved') continue;
    const pending = order || replaced ||
      ((node.data.status === 'waiting' || reason === 'order') && receipt?.status !== 'failed');
    const category = pending ? 'order' : node.data.errorCode === 'input_image_rejected' ? 'policy'
      : reason === 'order' ? 'provider' : reason;
    if (order) orders.set(nodeId, order.id);
    if (pending || node.data.status === 'queued' || node.data.status === 'running' ||
        unchangedRejectedImage(canvas, node, project.entities)) blocked.add(nodeId);
    const ids = groups.get(category) ?? [];
    ids.push(nodeId);
    groups.set(category, ids);
    candidates.push(nodeId);
  }
  // A partial retry can merge records from multiple runs in any order. Keep
  // walking even through an intermediate node with a newer/manual take.
  for (const source of blocked) {
    for (const child of dependents.get(source) ?? []) blocked.add(child);
  }
  return { groups, retry: candidates.filter(id => !blocked.has(id)), orders };
}
