import type { AppEvent, WorkflowJob } from '../shared/types.ts';
import type { RemakeJob } from '../shared/remake-types.ts';
import { eventBus } from './events.ts';
import { flushCompileCache } from 'node:module';
import type { ProjectStore } from './projects/store.ts';
import type { ProjectWatcher } from './projects/watcher.ts';
import { cleanAbandonedExports } from './workflows/http-jobs.ts';

export function startupMaintenance(store: ProjectStore, watcher: ProjectWatcher | undefined,
  tempRoot: string | undefined, recover: () => Promise<void>) {
  let pending: Promise<void> | undefined;
  let recovery: Promise<void> | undefined;
  const recoverOnce = () => recovery ??= recover().catch(() => console.warn('Agent configuration recovery pending'));
  async function watch() {
    await store.ensureRoot();
    if (!watcher) return;
    watcher.watchProjectsRoot(store);
    await watcher.syncProjects(store).catch(() => undefined);
  }
  return {
    recoverOnce,
    start() {
      return pending ??= Promise.allSettled([watch(), cleanAbandonedExports(tempRoot), recoverOnce()]).then(results => {
        const failed = results.find(result => result.status === 'rejected');
        if (failed) throw failed.reason;
      });
    },
    async drain() {
      await pending?.catch(() => {});
    },
  };
}

// Only activity metadata crosses the child IPC channel. Never forward the
// event payload, which can contain project content or provider errors.
export function desktopActivity(event: AppEvent) {
  if (event.type !== 'job:progress') return;
  const job = event.payload?.job as WorkflowJob | undefined;
  const remake = event.payload?.remakeJob as RemakeJob | undefined;
  if (job?.workflowJobId) return;
  const task = job ?? remake;
  if (!task) return;
  const progress = remake ? 100 * remake.completedUnits / Math.max(1, remake.totalUnits) : job?.progress ?? 0;
  return { type: 'opentv:activity', id: task.id, status: task.status, progress };
}

export function announceDesktopReady(url: string, shutdown: () => void) {
  if (!process.send) return;
  if (!process.connected) return shutdown();
  const unsubscribe = eventBus.subscribe(event => {
    const activity = desktopActivity(event);
    if (activity && process.connected) process.send?.(activity, error => { if (error) unsubscribe(); });
  });
  process.once('disconnect', unsubscribe);
  process.send({ type: 'opentv:ready', url }, error => { if (error) shutdown(); });
  setImmediate(() => flushCompileCache());
}
