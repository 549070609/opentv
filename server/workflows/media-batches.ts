import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ExecutionOptions } from './execution-guard.ts';
import type { AssetRef, CanvasDocument, CanvasNode, ProjectMetadata, VideoOrder } from '../../shared/types.ts';

type Scope = { accountHash: string; workspaceId?: string };
type Attempt = {
  key: string;
  attempt: number;
  status: 'unsubmitted' | 'unknown' | 'submitted' | 'succeeded' | 'failed';
  requestFingerprint?: string;
  endpoint?: string;
  firstSubmittedAt?: number;
  taskId?: string;
  orderId?: string;
};
type Item = Attempt & { index: number; previous: Attempt[]; outputs?: Pick<AssetRef, 'id' | 'relativePath'>[] };
type BatchInput = {
  jobId: string; kind: 'image' | 'video'; inputFingerprint: string; total: number;
  replacementOf?: string; operation?: string;
};
export type MediaBatch = BatchInput & Scope & {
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
  const provider = required ?? node.data.providerId;
  return !provider || provider === 'opendesign' || provider === 'opendesign-account' ||
    node.data.model?.startsWith('opendesign:') || Boolean(replacement);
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
    throw new MediaNodeBusyError(error);
  }
  return () => guard.close();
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

  claim(root: string, canvasId: string, nodes: CanvasNode[], options: ExecutionOptions) {
    for (const node of nodes) {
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
    this.held.get(id)?.release();
    this.held.delete(id);
  }

  close() {
    for (const id of this.held.keys()) this.release(id);
  }
}

function rows(db: DatabaseSync, limit?: number): MediaBatch[] {
  return db.prepare('SELECT body FROM batches ORDER BY rowid DESC LIMIT ?').all(limit ?? -1)
    .map(row => JSON.parse(String(row.body)) as MediaBatch);
}

export function readMediaBatches(project: ProjectMetadata, canvasId: string, nodeId: string) {
  const file = location(project.rootDir, canvasId, nodeId);
  if (!existsSync(file)) return [];
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const batches = rows(db);
    // A recovered receipt may have settled after the process that wrote the batch exited.
    for (const batch of batches) reconcile(batch, project.videoOrders);
    return batches;
  } finally {
    db.close();
  }
}

function reconcile(batch: MediaBatch, orders?: VideoOrder[]) {
  if (batch.kind !== 'video') return;
  for (const item of batch.items) {
    const order = orders?.find(o => o.id === item.orderId && o.nodeId === batch.nodeId && o.canvasId === batch.canvasId &&
      o.accountHash === batch.accountHash && o.workspaceId === batch.workspaceId && (!item.taskId || o.taskId === item.taskId));
    if (!order || item.status === 'unsubmitted') continue;
    item.taskId = order.taskId;
    item.status = order.status === 'pending' ? 'submitted' : order.status === 'failed' ? 'failed' : 'succeeded';
    if (order.take.outputAssets?.length && !item.outputs) item.outputs = refs(order.take.outputAssets);
  }
}

const refs = (assets: AssetRef[]) => assets.map(({ id, relativePath }) => ({ id, relativePath }));
const sameScope = (a: Scope, b: Scope) => a.accountHash === b.accountHash && a.workspaceId === b.workspaceId;

// Classification only. Step one never sends an automatic recovery POST.
export function inspectSubmission(batch: MediaBatch, index: number, scope: Scope, now = Date.now()) {
  const item = batch.items[index];
  if (!item || !sameScope(batch, scope)) return 'blocked';
  if (item.status === 'succeeded' || item.status === 'failed' || item.status === 'unsubmitted') return item.status;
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

export class MediaBatchRun {
  private batch?: MediaBatch;
  private readonly file: string;
  private readonly canvasId: string;
  private readonly nodeId: string;
  private readonly input: BatchInput;
  private readonly orders?: VideoOrder[];
  private readonly reserved: boolean;
  private readonly local = new Map<number, AssetRef[]>();

  constructor(project: ProjectMetadata, canvasId: string, nodeId: string, input: BatchInput, reserved: boolean) {
    this.reserved = reserved;
    this.file = location(project.rootDir, canvasId, nodeId);
    this.canvasId = canvasId;
    this.nodeId = nodeId;
    this.input = input;
    this.orders = project.videoOrders;
  }

  // Only the resolved account provider (and confirmed Sync replacements) enter here.
  // No raw request, file contents, account name, caller key or credentials on disk.
  private start(scope: Scope) {
    if (!this.reserved) throw new MediaNodeBusyError();
    if (!scope.accountHash || !this.input.inputFingerprint) throw new Error('Cannot verify media inputs or account.');
    if (this.batch) {
      if (!sameScope(this.batch, scope)) throw new Error('Media account or workspace changed.');
      return this.batch;
    }
    const db = new DatabaseSync(this.file);
    try {
      db.exec('PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS batches (id TEXT PRIMARY KEY, body TEXT NOT NULL)');
      const [last] = rows(db, 1);
      const { input, canvasId, nodeId } = this;
      if (last) {
        reconcile(last, this.orders);
        if (last.items.some(i => i.status === 'unknown' || (i.status === 'submitted' &&
            !(i.orderId && i.orderId === input.replacementOf && i.taskId)))) {
          throw new Error('Media submission outcome unknown. Check the original order before retrying.');
        }
        // Only an entirely unpaid batch can be restarted without changing the full-run count.
        if (sameScope(last, scope) && last.inputFingerprint === input.inputFingerprint && last.kind === input.kind &&
            last.total === input.total && last.replacementOf === input.replacementOf && last.operation === input.operation &&
            last.items.every(i => i.status === 'failed' || i.status === 'unsubmitted')) {
          for (const item of last.items) if (item.status === 'failed') advance(last, item.index);
          last.jobId = input.jobId;
          this.batch = last;
          return last;
        }
      }
      if (input.operation && db.prepare("SELECT 1 FROM batches WHERE json_extract(body, '$.operation') = ?").get(input.operation)) {
        throw new Error('Media operation already recorded. Check its orders before retrying.');
      }
      if (!Number.isInteger(input.total) || input.total < 1 || input.total > 4) throw new Error('Invalid media count.');
      const id = randomUUID();
      const items = Array.from({ length: input.total }, (_, index) => ({ index, ...fresh(id, index), previous: [] }));
      this.batch = { ...input, ...scope, canvasId, nodeId, id, items };
      // A continuity frame can be extracted locally before the first paid item.
      for (const [index, outputs] of this.local) {
        Object.assign(this.batch.items[index], { status: 'succeeded', outputs: refs(outputs) });
      }
      return this.batch;
    } finally {
      db.close();
    }
  }

  private save() {
    const batch = this.batch!;
    const db = new DatabaseSync(this.file);
    try {
      db.exec('PRAGMA synchronous=FULL');
      db.prepare('INSERT INTO batches VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET body=excluded.body')
        .run(batch.id, JSON.stringify(batch));
    } finally {
      db.close();
    }
  }

  item(index: number, orderId?: string) {
    return {
      prepare: (scope: Scope) => {
        const item = this.start(scope).items[index];
        if (item.status !== 'unsubmitted' || item.key !== fresh(this.batch!.id, index, item.attempt).key) {
          throw new Error('Invalid media submission.');
        }
        item.orderId = orderId;
        this.save();
        return item.key;
      },
      dispatch: (scope: Scope, endpoint: string, body: string, retry = false) => {
        const batch = this.start(scope);
        const item = retry ? advance(batch, index) : batch.items[index];
        const requestFingerprint = digest(body);
        if (item.status !== 'unsubmitted') throw new Error('Media order already submitted.');
        Object.assign(item, { endpoint, requestFingerprint, orderId, firstSubmittedAt: Date.now(), status: 'unknown' });
        this.save();
        return item.key;
      },
      receipt: (status: 'failed' | 'submitted' | 'succeeded', taskId?: string) => {
        const item = this.batch!.items[index];
        if (status === 'submitted' && (typeof taskId !== 'string' || !taskId.trim())) throw new Error('Missing media task ID.');
        if (item.status !== 'unknown' && item.status !== 'submitted') throw new Error('Media order already settled.');
        if (taskId) item.taskId = taskId;
        item.status = status;
        this.save();
      },
    };
  }

  saved(index: number, assets: AssetRef[]) {
    if (!this.batch) {
      this.local.set(index, assets);
      return;
    }
    const item = this.batch.items[index];
    item.outputs = refs(assets);
    this.save();
  }
}

export type MediaBatchItem = ReturnType<MediaBatchRun['item']>;
