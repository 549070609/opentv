import type { ProjectMetadata } from '../../shared/types.ts';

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
