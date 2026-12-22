import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AssetRef, ProjectMetadata, VideoOrder } from '../../shared/types.ts';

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
    throw new Error('Media node busy. Check the current run before retrying.', { cause: error });
  }
  return () => guard.close();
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
    if (!order) continue;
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
  return { key: id + '-b' + index + '-r' + attempt, attempt, status: 'unsubmitted' };
}

function advance(batch: MediaBatch, index: number) {
  const { previous, index: slot, ...attempt } = batch.items[index];
  if (attempt.status !== 'failed') throw new Error('Check the original media order before retrying.');
  return batch.items[index] = { ...fresh(batch.id, index, attempt.attempt + 1), index: slot, previous: [...previous, attempt] };
}

export class MediaBatchRun {
  private batch?: MediaBatch;
  private readonly file: string;
  private readonly canvasId: string;
  private readonly nodeId: string;
  private readonly input: BatchInput;
  private readonly orders?: VideoOrder[];

  constructor(project: ProjectMetadata, canvasId: string, nodeId: string, input: BatchInput) {
    this.file = location(project.rootDir, canvasId, nodeId);
    this.canvasId = canvasId;
    this.nodeId = nodeId;
    this.input = input;
    this.orders = project.videoOrders;
  }

  // Only the resolved account provider (and confirmed Sync replacements) enter here.
  // No raw request, file contents, account name, caller key or credentials on disk.
  private start(scope: Scope) {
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
      const replacement = last && input.replacementOf && last.replacementOf === input.replacementOf;
      if (last) {
        reconcile(last, this.orders);
        if (last.items.some(i => i.status === 'unknown' || i.status === 'submitted') &&
            !last.items.some(i => i.orderId && i.orderId === input.replacementOf && i.taskId)) {
          throw new Error('Media submission outcome unknown. Check the original order before retrying.');
        }
        if (replacement && sameScope(last, scope) && last.inputFingerprint === input.inputFingerprint &&
            last.items[0].status === 'failed') {
          advance(last, 0);
          last.jobId = input.jobId;
          this.batch = last;
          return last;
        }
      }
      if (input.operation && db.prepare("SELECT 1 FROM batches WHERE json_extract(body, '$.operation') = ?").get(input.operation)) {
        throw new Error('Media operation already recorded. Check its orders before retrying.');
      }
      const id = randomUUID();
      const items = Array.from({ length: input.total }, (_, index) => ({ index, ...fresh(id, index), previous: [] }));
      this.batch = { ...input, ...scope, canvasId, nodeId, id, items };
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
        if (taskId) item.taskId = taskId;
        item.status = status;
        this.save();
      },
    };
  }

  saved(index: number, assets: AssetRef[]) {
    if (!this.batch) return;
    const item = this.batch.items[index];
    item.outputs = refs(assets);
    this.save();
  }
}

export type MediaBatchItem = ReturnType<MediaBatchRun['item']>;
