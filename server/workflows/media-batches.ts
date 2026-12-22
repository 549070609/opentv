import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { readLedger, recordedOperation, saveLedger } from './media-ledger.ts';
import { applyNodeOverrides } from '../../shared/node-validation.ts';
import type { RunChoice } from '../../shared/run-review.ts';
import type { ExecutionOptions } from './execution-guard.ts';
import type { AssetRef, CanvasDocument, CanvasNode, ProjectMetadata, VideoOrder } from '../../shared/types.ts';

type Scope = { accountHash: string; workspaceId?: string };
type Frame = { asset_id: string; role: string };
type Attempt = {
  key: string;
  attempt: number;
  status: 'unsubmitted' | 'unknown' | 'submitted' | 'succeeded' | 'failed';
  requestFingerprint?: string;
  endpoint?: string;
  firstSubmittedAt?: number;
  taskId?: string;
  orderId?: string;
  syncProvider?: string;
  supersededBy?: string;
  uploads?: { images?: string[]; frames?: Frame[]; videos?: Frame[] };
};
type Item = Attempt & { index: number; previous: Attempt[]; outputs?: Pick<AssetRef, 'id' | 'relativePath'>[] };
type BatchInput = {
  jobId: string; kind: 'image' | 'video'; inputFingerprint: string; total: number;
  replacementOf?: string; operation?: string; model?: string;
};
export type MediaBatch = BatchInput & Scope & {
  revision?: number; warnedFor?: string; delivered?: boolean;
  id: string; canvasId: string; nodeId: string; items: Item[];
};
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

function location(root: string, canvasId: string, nodeId: string) {
  return path.join(root, '.opentv', 'batches', digest(JSON.stringify([canvasId, nodeId])));
}

export class MediaNodeBusyError extends Error {
  constructor(cause?: unknown) {
    super('Media node busy. Check the current run before retrying.', { cause });
  }
}

export function needsReservation(node: CanvasNode, required?: string, replacement?: string) {
  if (node.type !== 'image' && node.type !== 'video') return false;
  const provider = (required ?? node.data.providerId)?.trim();
  return !provider || provider === 'opendesign' || provider === 'opendesign-account' ||
    (!required && provider === 'atlascloud') || node.data.model?.trim().startsWith('opendesign:') || Boolean(replacement);
}

// A separate SQLite reservation holds the node through provider waits and local saves.
// It cannot time out under a suspended desktop, and the OS releases it on process exit.
// The ledger uses independent FULL-sync commits, never the reservation transaction.
export function reserveMediaNode(root: string, canvasId: string, nodeId: string) {
  const file = location(root, canvasId, nodeId);
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const guard = new DatabaseSync(file + '.guard');
  try {
    guard.exec('BEGIN IMMEDIATE');
  } catch (error) {
    guard.close();
    const code = Number((error as { errcode?: number }).errcode) & 255;
    if (code !== 5 && code !== 6) throw error;
    throw new MediaNodeBusyError(error);
  }
  return () => { if (guard.isOpen) guard.close(); };
}

export function checkMediaSnapshot(previous: CanvasNode, current?: CanvasNode) {
  if (!current || previous.data.lastJobId !== current.data.lastJobId ||
      (['running', 'queued'].includes(previous.data.status) && previous.data.status !== current.data.status)) {
    throw new MediaNodeBusyError();
  }
}

// Reserve before the workflow writes queued job IDs. Release children individually
// so cancelling one does not block a manual run for the lifetime of its siblings.
export class WorkflowReservations {
  private readonly held = new Map<string, { node: CanvasNode; release: () => void }>();

  claim(root: string, canvasId: string, nodes: CanvasNode[], options: ExecutionOptions & { reviewedOverrides?: ReadonlyMap<string, RunChoice> }) {
    for (const original of nodes) {
      const override = options.reviewedOverrides?.get(original.id);
      const node = applyNodeOverrides(original, { ...override });
      if (node.type !== 'video' && node.type !== 'image') continue;
      const required = options.requiredProviderIds?.[node.type] ?? options.requiredProviderId;
      if (needsReservation(node, required)) {
        this.held.set(node.id, { node, release: reserveMediaNode(root, canvasId, node.id) });
      }
    }
  }

  check(canvas: CanvasDocument) {
    const current = new Map(canvas.nodes.map(n => [n.id, n]));
    for (const { node } of this.held.values()) checkMediaSnapshot(node, current.get(node.id));
  }

  has(id: string) { return this.held.has(id); }

  release(id: string) {
    const entry = this.held.get(id);
    this.held.delete(id);
    entry?.release();
  }

  close() {
    const failures = [];
    for (const id of this.held.keys()) {
      try { this.release(id); } catch (error) { failures.push(error); }
    }
    if (failures.length) throw new AggregateError(failures, 'Media reservation close failed.');
  }
}

export function readMediaBatches(project: ProjectMetadata, canvasId: string, nodeId: string) {
  const batches = readLedger(location(project.rootDir, canvasId, nodeId));
  for (const batch of batches) reconcile(batch, project.videoOrders);
  return batches;
}

function reconcile(batch: MediaBatch, orders?: VideoOrder[]) {
  if (batch.kind !== 'video') return;
  for (const item of batch.items) {
    const order = orders?.find(o => o.id === item.orderId && o.nodeId === batch.nodeId && o.canvasId === batch.canvasId &&
      o.accountHash === batch.accountHash && o.workspaceId === batch.workspaceId && (!item.taskId || o.taskId === item.taskId));
    if (!order || item.status === 'unsubmitted') continue;
    item.taskId = order.taskId;
    item.supersededBy = order.supersededBy;
    item.status = order.status === 'pending' ? 'submitted' : order.status === 'failed' ? 'failed' : 'succeeded';
    if (order.status === 'saved' && order.take.outputAssets?.length && !item.outputs) item.outputs = refs(order.take.outputAssets);
  }
}

const refs = (assets: AssetRef[]) => assets.map(({ id, relativePath }) => ({ id, relativePath }));
const sameScope = (a: Scope, b: Scope) => a.accountHash === b.accountHash && a.workspaceId === b.workspaceId;

// Classification only. Step one never sends an automatic recovery POST.
export function inspectSubmission(batch: MediaBatch, index: number, scope: Scope, now = Date.now()) {
  const item = batch.items[index];
  if (!item || !sameScope(batch, scope)) return 'blocked';
  if (item.status === 'failed' || item.status === 'unsubmitted' || item.outputs?.length) return item.status;
  if (item.taskId) return 'lookup';
  const elapsed = now - (item.firstSubmittedAt ?? NaN);
  return elapsed >= 0 && elapsed < 86_400_000 ? 'verify-request' : 'blocked';
}

function fresh(id: string, index: number, attempt = 0): Attempt {
  if (!/^[0-9a-f-]{36}$/.test(id) || !Number.isSafeInteger(attempt) || attempt < 0 || index < 0 || index > 3) {
    throw new Error('Invalid media batch key.');
  }
  return { key: id + '-b' + index + '-r' + attempt, attempt, status: 'unsubmitted' };
}

function advance(batch: MediaBatch, index: number) {
  const { previous, index: slot, ...attempt } = batch.items[index];
  if (attempt.status !== 'failed') throw new Error('Check the original media order before retrying.');
  const next = { ...fresh(batch.id, index, attempt.attempt + 1), index: slot, previous: [...previous, attempt] };
  batch.items[index] = next;
  return next;
}

function unknownOrder() {
  return new Error('Media submission outcome unknown. Check the original order before retrying. It may have been charged.');
}

// Remote success authorizes a download. Only a committed canvas take proves delivery.
// The final take may aggregate earlier outputs, each already owned by its own item.
function takeId(item: Item) {
  return 'take-' + (item.orderId ?? item.key);
}

function attached(batch: MediaBatch, item: Item, node: CanvasNode, id = takeId(item)) {
  const take = node.data.takeHistory?.find(t => t.id === id);
  const earlier = new Set(batch.items.slice(0, item.index).flatMap(i => i.outputs?.map(o => o.id) ?? []));
  return take?.outputAssets?.filter(asset => !earlier.has(asset.id));
}

function acknowledge(file: string, batch: MediaBatch) {
  // Leave the prior checkpoint intact on failure. The next click returns that take once.
  batch.delivered = true;
  try { saveLedger(file, batch); }
  catch { console.warn('Canvas saved. Media ledger reconciliation pending.'); }
}

// Preflight is advisory. The executor repeats this read under the node reservation
// before either using an existing task or starting generation.
export function pendingMedia(project: ProjectMetadata, canvasId: string, node: CanvasNode) {
  const file = location(project.rootDir, canvasId, node.id);
  const [batch] = readLedger(file, true);
  if (!batch || batch.delivered) return;
  reconcile(batch, project.videoOrders);
  const item = batch.items.findLast(i => i.status !== 'unsubmitted');
  if (!item?.taskId || item.supersededBy || item.status === 'failed') return;
  if (batch.kind !== node.type) throw unknownOrder();
  let order: VideoOrder | undefined;
  if (batch.kind === 'video') {
    order = project.videoOrders?.find(o => o.id === item.orderId && o.taskId === item.taskId &&
      o.canvasId === canvasId && o.nodeId === node.id && sameScope(o, batch));
    if (!order) {
      const sync = item.endpoint === 'sync/generate';
      if (!item.orderId || (sync && !item.syncProvider)) throw unknownOrder();
      order = {
        id: item.orderId, taskId: item.taskId, accountHash: batch.accountHash, workspaceId: batch.workspaceId,
        jobId: batch.jobId, canvasId, nodeId: node.id, status: 'pending', completionDigest: batch.operation,
        compatible: sync ? { protocol: 'sync-lipsync', providerId: item.syncProvider! } : undefined,
        take: { id: takeId(item), createdAt: new Date(item.firstSubmittedAt!).toISOString(),
          providerId: item.syncProvider ?? 'opendesign-account', modelId: batch.model, prompt: '' },
      };
    }
  }
  const assets = attached(batch, item, node, order?.take.id);
  // Older image receipts used unrelated take IDs. Match their exact asset IDs.
  if (!assets?.length && item.outputs?.length && node.data.takeHistory?.some(t =>
    item.outputs!.every(o => t.outputAssets?.some(a => a.id === o.id)))) return;
  return {
    key: item.key, taskId: item.taskId, order, assets, replacementOf: batch.replacementOf,
    finish(current: CanvasNode) {
      const outputs = attached(batch, item, current, order?.take.id);
      if (!outputs?.length) throw new Error('Missing media take. Check the original order.');
      item.status = 'succeeded';
      item.outputs = refs(outputs);
      acknowledge(file, batch);
    },
  };
}

export class MediaBatchRun {
  private batch?: MediaBatch;
  private readonly file: string;
  private readonly canvasId: string;
  private readonly nodeId: string;
  private readonly input: BatchInput;
  private readonly last?: MediaBatch;
  readonly resumeIndex?: number;
  readonly priorImageInput?: string;
  private readonly reserved: boolean;
  private readonly local = new Map<number, AssetRef[]>();
  private staged?: { index: number; assets: AssetRef[] };

  constructor(project: ProjectMetadata, canvasId: string, nodeId: string, input: BatchInput, reserved: boolean, manual = false, recoveryKey?: string) {
    this.reserved = reserved;
    this.file = location(project.rootDir, canvasId, nodeId);
    this.canvasId = canvasId;
    this.nodeId = nodeId;
    this.input = input;
    if (!reserved) return;
    const [last] = readLedger(this.file, true);
    if (!last) return;
    reconcile(last, project.videoOrders);
    this.last = last;
    const pending = last.items.find(i => !i.supersededBy && (i.key === recoveryKey || i.status === 'unknown' || i.status === 'submitted' ||
      (i.status === 'succeeded' && i.taskId && !i.outputs?.length)));
    if (recoveryKey && pending?.key !== recoveryKey) throw unknownOrder();
    if (!pending) return;
    if (!manual || pending.endpoint === 'sync/generate') throw unknownOrder();
    if (pending.taskId) {
      if (last.kind !== 'image' || input.kind !== 'image') throw unknownOrder();
      this.resumeIndex = pending.index;
      pending.outputs = undefined;
      if (last.inputFingerprint !== input.inputFingerprint) this.priorImageInput = last.inputFingerprint;
    } else if (last.inputFingerprint === input.inputFingerprint && last.kind === input.kind &&
        last.total === input.total && last.replacementOf === input.replacementOf) {
      this.resumeIndex = pending.index;
    } else {
      const warning = digest(JSON.stringify([input.inputFingerprint, input.kind, input.total, input.replacementOf]));
      if (!input.inputFingerprint || last.warnedFor !== warning) {
        last.warnedFor = warning;
        saveLedger(this.file, last);
        throw new Error('The previous order may have been charged. Check it before running again to place a new order.');
      }
    }
  }

  // Only the resolved account provider (and confirmed Sync replacements) enter here.
  // No raw request, file contents, account name, caller key or credentials on disk.
  private start(scope: Scope) {
    if (!this.reserved) throw new MediaNodeBusyError();
    if (!scope.accountHash || (!this.input.inputFingerprint && this.resumeIndex === undefined)) throw new Error('Cannot verify media inputs or account.');
    if (this.batch) {
      if (!sameScope(this.batch, scope)) throw new Error('Media account or workspace changed.');
      return this.batch;
    }
    const { last, input, canvasId, nodeId } = this;
    if (last && this.resumeIndex !== undefined) {
      const item = last.items[this.resumeIndex];
      if (!sameScope(last, scope) || (!item.taskId && inspectSubmission(last, item.index, scope) !== 'verify-request')) throw unknownOrder();
      this.batch = last;
      return last;
    }
    if (last && sameScope(last, scope) && last.inputFingerprint === input.inputFingerprint && last.kind === input.kind &&
        last.total === input.total && last.replacementOf === input.replacementOf && last.operation === input.operation &&
        last.items.every(i => i.status === 'failed' || i.status === 'unsubmitted')) {
      for (const item of last.items) if (item.status === 'failed') advance(last, item.index);
      last.jobId = input.jobId;
      this.batch = last;
      return last;
    }
    if (input.operation && recordedOperation(this.file, input.operation)) {
      throw new Error('Media operation already recorded. Check its orders before retrying.');
    }
    if (!Number.isInteger(input.total) || input.total < 1 || input.total > 4) throw new Error('Invalid media count.');
    const id = randomUUID();
    const items = Array.from({ length: input.total }, (_, index) => ({ index, ...fresh(id, index), previous: [] }));
    this.batch = { ...input, ...scope, canvasId, nodeId, id, items };
    for (const [index, outputs] of this.local) {
      Object.assign(this.batch.items[index], { status: 'succeeded', outputs: refs(outputs) });
    }
    return this.batch;
  }

  item(index: number, orderId?: string) {
    const resume = this.resumeIndex === index ? this.last?.items[index] : undefined;
    return {
      resume, model: resume && this.last?.model,
      prepare: (scope: Scope, syncProvider?: string) => {
        const item = this.start(scope).items[index];
        if ((!resume && item.status !== 'unsubmitted') || item.key !== fresh(this.batch!.id, index, item.attempt).key) {
          throw new Error('Invalid media submission.');
        }
        if (resume?.taskId && !orderId) return item.key;
        item.orderId = orderId;
        item.syncProvider = syncProvider;
        saveLedger(this.file, this.batch!, item.taskId ? item : undefined);
        return item.key;
      },
      dispatch: (scope: Scope, endpoint: string, body: string, retry = false, uploads?: Attempt['uploads']) => {
        const batch = this.start(scope);
        const requestFingerprint = digest(body);
        if (resume) {
          if (retry || resume.taskId || resume.endpoint !== endpoint || resume.requestFingerprint !== requestFingerprint ||
              inspectSubmission(batch, index, scope) !== 'verify-request') throw unknownOrder();
          return resume.key;
        }
        const item = retry ? advance(batch, index) : batch.items[index];
        if (item.status !== 'unsubmitted') throw new Error('Media order already submitted.');
        Object.assign(item, { endpoint, requestFingerprint, uploads, orderId, firstSubmittedAt: Date.now(), status: 'unknown' });
        saveLedger(this.file, batch);
        return item.key;
      },
      receipt: (status: 'failed' | 'submitted' | 'succeeded', taskId?: string) => {
        const item = this.batch!.items[index];
        if (status === 'submitted' && (typeof taskId !== 'string' || !taskId.trim())) throw new Error('Missing media task ID.');
        if (resume && status === 'failed' && !item.taskId) throw unknownOrder();
        if (item.status === 'succeeded' && status === 'succeeded') return;
        if (item.status !== 'unknown' && item.status !== 'submitted' &&
            !(item.status === 'succeeded' && !item.outputs?.length && status === 'failed')) throw new Error('Media order already settled.');
        if (taskId) item.taskId = taskId;
        item.status = status;
        saveLedger(this.file, this.batch!, item);
      },
    };
  }

  stage(index: number, assets: AssetRef[]) {
    this.staged = { index, assets };
  }

  get takeId() {
    return this.batch && this.staged ? takeId(this.batch.items[this.staged.index]) : undefined;
  }

  committed(canvas: CanvasDocument, final = false) {
    if (!this.staged) return;
    const { index, assets } = this.staged;
    this.staged = undefined;
    if (this.batch) {
      const node = canvas.nodes.find(n => n.id === this.nodeId);
      const actual = node && attached(this.batch, this.batch.items[index], node);
      if (!actual?.length || !assets.every(a => actual.some(ref => ref.id === a.id))) {
        throw new Error('Missing media take. Check the original order.');
      }
    }
    try { this.saved(index, assets); }
    catch (error) {
      if (!final) throw error;
      console.warn('Canvas saved. Media ledger reconciliation pending.');
    }
  }

  finish() {
    if (this.batch) acknowledge(this.file, this.batch);
  }

  saved(index: number, assets: AssetRef[]) {
    if (!this.batch) {
      this.local.set(index, assets);
      return;
    }
    const item = this.batch.items[index];
    item.status = 'succeeded';
    item.outputs = refs(assets);
    saveLedger(this.file, this.batch, item);
  }
}

export type MediaBatchItem = ReturnType<MediaBatchRun['item']>;
