import type { CanvasDocument, ProjectMetadata } from './types.ts';
import { outstandingVideoOrder } from './video-order-inputs.ts';
import type { WorkflowFailure } from './workflow-scope.ts';

export function workflowRecovery(canvas: CanvasDocument, project: ProjectMetadata, failures: WorkflowFailure[]) {
  const nodes = new Map(canvas.nodes.map(node => [node.id, node]));
  const groups = new Map<WorkflowFailure['reason'], string[]>();
  const orders = new Map<string, string>();
  for (const { nodeId, lastJobId, reason } of failures) {
    const node = nodes.get(nodeId);
    if (!node) continue;
    const order = outstandingVideoOrder(project, canvas.id, nodeId);
    const replaced = node.data.lastJobId !== lastJobId;
    if (!order && replaced && node.data.status === 'completed') continue;
    // Skipped nodes may still display an old successful take, including its
    // paid receipt. Only a receipt for the failed attempt can resolve it.
    const receipt = reason === 'skipped' || !lastJobId ? undefined : project.videoOrders?.findLast(o =>
      o.canvasId === canvas.id && o.nodeId === nodeId &&
      (o.jobId ?? o.id) === lastJobId);
    if (!order && receipt?.status === 'saved') continue;
    const category = order ? 'order' : node.data.errorCode === 'input_image_rejected' ? 'policy'
      : reason === 'order' && receipt?.status === 'failed' ? 'provider' : reason;
    if (order) orders.set(nodeId, order.id);
    const ids = groups.get(category) ?? [];
    ids.push(nodeId);
    groups.set(category, ids);
  }
  return { groups, orders };
}
