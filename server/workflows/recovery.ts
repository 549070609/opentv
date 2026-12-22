import { classifyTrackingError } from '../../shared/tracking-config.ts';
import type { CanvasNode, CanvasDocument, WorkflowJob, ProjectMetadata, VideoOrder } from '../../shared/types.ts';
import type { WorkflowFailure } from '../../shared/workflow-scope.ts';
import { OpenDesignMediaError, VideoSubmissionUnknownError } from '../providers/opendesign.ts';
import { workflowRecovery } from '../../shared/workflow-recovery.ts';
import { NodeValidationError } from '../../shared/node-validation.ts';
import { outstandingVideoOrder } from '../../shared/video-order-inputs.ts';
import { settledIdleStatus } from './node-status.ts';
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

  settleChild(job: WorkflowJob, nodeId: string, cancelled: string): WorkflowJob {
    const failed = this.failed.has(nodeId);
    return {
      ...job, status: failed ? 'error' : 'cancelled', progress: 100,
      queueAhead: undefined, queueReason: undefined, videoDispatch: undefined,
      message: failed ? undefined : cancelled, finishedAt: new Date().toISOString(),
    };
  }

  cleanup(nodeId: string, expectedJobId: string) {
    const failure = this.failed.get(nodeId);
    return {
      status: failure ? () => 'error' as const : settledIdleStatus,
      extra: { errorMessage: undefined, errorCode: undefined },
      expectedJobId,
    };
  }
}

export function workflowFailures(levels: CanvasNode[][], incoming: Map<string, string[]>,
  active: Set<string>, completed: Set<string>, failed: Map<string, WorkflowFailure>, previous?: WorkflowFailure[],
  queued = new Map<string, string>()) {
  if (!failed.size && !previous) return undefined;
  const prior = new Map(previous?.map(row => [row.nodeId, row]));
  const unfinished = new Map<string, WorkflowFailure>();
  for (const level of levels) for (const node of level) {
    const nodeId = node.id;
    const failure = failed.get(nodeId) ?? prior.get(nodeId);
    prior.delete(nodeId);
    if (!active.has(nodeId) || completed.has(nodeId)) continue;
    unfinished.set(nodeId, {
      ...failure, nodeId, reason: failure?.reason ?? 'skipped',
      lastJobId: failed.get(nodeId)?.lastJobId ?? queued.get(nodeId) ?? node.data.lastJobId,
    });
  }
  // Keep pending branches outside this selection. Their joins can depend on
  // both newly failed and previously blocked nodes.
  for (const row of prior.values()) {
    if (!completed.has(row.nodeId)) unfinished.set(row.nodeId, { ...row });
  }
  for (const row of unfinished.values()) {
    const sources = incoming.get(row.nodeId) ?? row.sources;
    if (sources) row.sources = sources.filter(id => unfinished.has(id));
  }
  return unfinished.size ? [...unfinished.values()] : undefined;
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

// Re-evaluate the exact selection against authoritative receipts, including
// changes made while the user was reviewing models or confirming the run.
export function checkRetry(job: WorkflowJob | undefined, ids: string[], project: ProjectMetadata, canvas: CanvasDocument) {
  if (job?.kind === 'workflow' && job.finishedAt && job.projectId === project.id &&
      job.canvasId === canvas.id && job.workflowFailures) {
    const allowed = new Set(workflowRecovery(canvas, project, job.workflowFailures).retry);
    const selected = new Set(ids);
    const complete = job.workflowFailures.every(row => !selected.has(row.nodeId) ||
      !row.sources?.some(id => allowed.has(id) && !selected.has(id)));
    if (complete && ids.every(id => allowed.has(id))) return job.workflowFailures;
  }
  throw new NodeValidationError('The workflow changed or expired. Check the latest results before retrying.');
}
