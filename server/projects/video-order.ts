import { setTimeout as delay } from 'node:timers/promises';
import type { ProjectStore } from './store.ts';
import type { ProjectMetadata, VideoOrder } from '../../shared/types.ts';

// Recovery identity and guarded execution state stay on the server.
export function clientProject(project: ProjectMetadata) {
  if (!project.videoOrders) return project;
  return {
    ...project,
    videoOrders: project.videoOrders.map(({ id, jobId, taskId, workspaceId, canvasId, nodeId, status, waitTimedOut, actualCostUsd, inputKey, supersededBy, take, compatible }) => ({
      id, jobId, taskId, workspaceId, canvasId, nodeId, status, waitTimedOut, actualCostUsd, inputKey, supersededBy,
      take: { modelId: take?.modelId, ...(compatible?.protocol === 'openai-videos' && take?.mode === 'video-to-video' && { mode: take.mode }) },
      compatible: compatible && { providerId: compatible.providerId, protocol: compatible.protocol },
    })),
  };
}

// addProjectCost deduplicates task IDs and their settlement inside the project lock.
export async function saveVideoOrder(store: ProjectStore, projectId: string, order: VideoOrder, replaces?: string) {
  const save = () => store.addProjectCost(projectId, order.take.costUsd ?? 0, order, replaces);
  if (!store.mediaBatches || (order.compatible && order.compatible.protocol !== 'sync-lipsync')) return save();
  for (let attempt = 0; ; attempt++) {
    try {
      return await save();
    } catch (cause) {
      const code = (cause as NodeJS.ErrnoException)?.code;
      if (!code || !['EBUSY', 'ELOCKED', 'EPERM', 'EACCES', 'ENOSPC', 'EIO', 'EROFS', 'EMFILE'].includes(code)) throw cause;
      if (attempt >= 2) throw new Error('Could not save video receipt (task_id=' + order.taskId + '). Check the original order.', { cause });
      await delay(50 * (attempt + 1));
    }
  }
}
