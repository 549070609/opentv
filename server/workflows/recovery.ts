import { classifyTrackingError } from '../../shared/tracking-config.ts';
import type { CanvasNode, CanvasDocument, WorkflowJob, ProjectMetadata, VideoOrder } from '../../shared/types.ts';
import type { WorkflowFailure } from '../../shared/workflow-scope.ts';
import { OpenDesignMediaError, VideoSubmissionUnknownError } from '../providers/opendesign.ts';
import { reviewRow } from '../../shared/run-review.ts';
import { unchangedRejectedImage } from '../../shared/rejected-image.ts';
import { NodeValidationError } from '../../shared/node-validation.ts';
import { outstandingVideoOrder } from '../../shared/video-order-inputs.ts';
import type { ProjectStore } from '../projects/store.ts';
import type { ProviderGatewayLike } from './executor.ts';
import { VideoPendingError } from '../providers/errors.ts';

export function failureReason(error: unknown): WorkflowFailure['reason'] {
  if (error instanceof VideoPendingError || error instanceof VideoSubmissionUnknownError ||
      (error instanceof OpenDesignMediaError && error.status === 409)) return 'order';
  switch (classifyTrackingError(error)) {
    case 'insufficient_balance': return 'balance';
    case 'auth_expired': return 'login';
    case 'timeout': case 'network': return 'network';
    case 'input_policy_rejected': case 'output_policy_rejected': case 'content_policy': return 'policy';
    case 'validation': return 'input';
    default: return 'provider';
  }
}

// A check of a pending order does not own the take. Restore the original
// attempt ID so a later provider result can update the waiting node safely.
export function pendingOwner(error: unknown, original?: VideoOrder) {
  if (error instanceof VideoPendingError && original?.taskId === error.taskId) return original.jobId ?? original.id;
}

// The scheduler owns the attempt IDs. Queuing writes a new ID even for a
// sibling that never starts, while later levels retain their old output IDs.
export class WorkflowAttempts {
  queued = new Map<string, string>();
  completed = new Set<string>();
  failed = new Map<string, WorkflowFailure>();

  reject(node: CanvasNode, error: unknown, project: ProjectMetadata, canvasId: string) {
    const nodeId = node.id;
    const lastJobId = this.queued.get(nodeId);
    const original = outstandingVideoOrder(project, canvasId, nodeId);
    this.failed.set(nodeId, { nodeId, lastJobId: pendingOwner(error, original) ?? lastJobId ?? node.data.lastJobId,
      reason: lastJobId ? failureReason(error) : 'order' });
  }

  async result(levels: CanvasNode[][], store: ProjectStore, providers: ProviderGatewayLike,
    projectId: string, canvasId: string, simple: boolean) {
    if (!this.failed.size) return {};
    const workflowFailures = levels.flat().filter(n => !this.completed.has(n.id)).map(n =>
      this.failed.get(n.id) ?? { nodeId: n.id, reason: 'skipped' as const, lastJobId: this.queued.get(n.id) ?? n.data.lastJobId });
    if (simple && !workflowFailures.some(row => row.reason === 'order')) {
      try {
        const project = await store.getProject(projectId);
        const canvas = await store.getCanvas(projectId, canvasId);
        if (await simpleRetry(workflowFailures, project, canvas, providers)) return { workflowFailures, retryRevision: canvas.revision };
      } catch {
        // A failed metadata or model lookup must not mask the execution error.
        return { workflowFailures };
      }
    }
    return { workflowFailures };
  }
}

// Reuse requires a completed take. Exclude all such candidates without
// opening assets or running the confirmation flow to verify fingerprints.
async function simpleRetry(rows: WorkflowFailure[], project: ProjectMetadata, canvas: CanvasDocument, providers: ProviderGatewayLike) {
  if (project.tags?.includes('adaptation') || project.videoOrders?.some(o => o.canvasId === canvas.id &&
      !o.supersededBy && (o.waitTimedOut || o.status === 'pending' || o.status === 'succeeded'))) return false;
  const targets = new Set(rows.map(row => row.nodeId));
  const models = await providers.listModels?.({ refresh: true });
  if (!models) return false;
  return rows.every(({ nodeId, lastJobId, reason }) => {
    const node = canvas.nodes.find(n => n.id === nodeId);
    return node && node.data.lastJobId === lastJobId && reason !== 'order' &&
      !['completed', 'queued', 'running', 'waiting'].includes(node.data.status) &&
      !unchangedRejectedImage(canvas, node, project.entities) &&
      reviewRow(canvas, node, models, targets, project.aspectRatio).state === 'run';
  });
}

export function workflowEdges(canvas: CanvasDocument, direction: 'incoming' | 'outgoing') {
  const edges = new Map<string, string[]>();
  for (const { source, target } of canvas.edges) {
    const from = direction === 'incoming' ? target : source;
    const list = edges.get(from) ?? [];
    list.push(direction === 'incoming' ? source : target);
    edges.set(from, list);
  }
  return edges;
}

export async function checkRetry(job: WorkflowJob | undefined, ids: string[], project: ProjectMetadata,
  canvas: CanvasDocument, providers: ProviderGatewayLike, revision?: string) {
  const selected = new Set(ids);
  if (job?.kind === 'workflow' && job.finishedAt && job.projectId === project.id && job.canvasId === canvas.id &&
      revision && job.retryRevision === revision && canvas.revision === revision &&
      job.workflowFailures?.length === selected.size && job.workflowFailures.every(row => selected.has(row.nodeId)) &&
      await simpleRetry(job.workflowFailures, project, canvas, providers)) return;
  throw new NodeValidationError('The workflow changed or expired. Check the latest results before retrying.');
}
