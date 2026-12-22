import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { MediaBatch } from './media-batches.ts';

function ledger<T>(file: string, readOnly: boolean, operation: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(file, { readOnly });
  try {
    db.exec('PRAGMA busy_timeout=1500');
    if (!readOnly) db.exec('PRAGMA synchronous=FULL');
    return operation(db);
  } finally {
    db.close();
  }
}

function backup(file: string, batch: MediaBatch) {
  if (!/^[0-9a-f-]{36}$/.test(batch.id)) throw new Error('Invalid media batch ID.');
  return file + '.' + batch.id + '.receipt';
}

export function readLedger(file: string, latest = false): MediaBatch[] {
  if (!existsSync(file)) return [];
  return ledger(file, true, db => {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='batches'").get()) return [];
    return db.prepare('SELECT body FROM batches ORDER BY rowid DESC LIMIT ?').all(latest ? 1 : -1).map(row => {
      const batch = JSON.parse(String(row.body)) as MediaBatch;
      const recovery = backup(file, batch);
      if (!existsSync(recovery)) return batch;
      const saved = JSON.parse(readFileSync(recovery, 'utf8')) as MediaBatch;
      if (saved.id !== batch.id || saved.canvasId !== batch.canvasId || saved.nodeId !== batch.nodeId ||
          saved.accountHash !== batch.accountHash || saved.workspaceId !== batch.workspaceId) {
        throw new Error('Media receipt does not match its batch.');
      }
      return (saved.revision ?? 0) > (batch.revision ?? 0) ? saved : batch;
    });
  });
}

export function recordedOperation(file: string, operation: string) {
  return existsSync(file) && ledger(file, true, db =>
    db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='batches'").get() &&
    db.prepare("SELECT 1 FROM batches WHERE json_extract(body, '$.operation') = ?").get(operation));
}

export function saveLedger(file: string, batch: MediaBatch, receipt?: { taskId?: string }) {
  batch.revision = (batch.revision ?? 0) + 1;
  const body = JSON.stringify(batch);
  for (let attempt = 0; ; attempt++) {
    try {
      ledger(file, false, db => {
        db.exec('CREATE TABLE IF NOT EXISTS batches (id TEXT PRIMARY KEY, body TEXT NOT NULL)');
        db.prepare('INSERT INTO batches VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET body=excluded.body').run(batch.id, body);
      });
      return;
    } catch (cause) {
      if (!receipt) throw cause;
      if (attempt < 2) continue;
      // A full database or a persistent reader must not erase the only accepted task ID.
      const target = backup(file, batch);
      const temp = target + '.' + randomUUID();
      const ref = receipt.taskId ? ' (task_id=' + receipt.taskId + ')' : '';
      try {
        writeFileSync(temp, body, { flag: 'wx', flush: true, mode: 0o600 });
        renameSync(temp, target);
      } catch (failure) {
        throw new Error('Could not save media receipt or backup' + ref + '. Check the original order.', {
          cause: new AggregateError([cause, failure]),
        });
      } finally {
        rmSync(temp, { force: true });
      }
      throw new Error('Could not commit media receipt' + ref + '. Backup saved. Check the original order.', { cause });
    }
  }
}
