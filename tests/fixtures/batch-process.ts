import { appendFileSync } from 'node:fs';
import { once } from 'node:events';
import path from 'node:path';
import { ProjectStore } from '../../server/projects/store.ts';
import { WorkflowExecutor } from '../../server/workflows/executor.ts';
import { MediaBatchRun, MediaNodeBusyError, type MediaBatchItem } from '../../server/workflows/media-batches.ts';
import type { VideoReceipt } from '../../server/providers/media-recovery.ts';
import { makeValidPng, VALID_MP4_BUFFER } from './media.ts';

const [root, projectId, canvasId, nodeId, phase, slot] = process.argv.slice(2);
const store = new ProjectStore(root, {}, { OPENTV_MEDIA_BATCHES: '1' });
const scope = { accountHash: 'member', workspaceId: 'team' };
const unexpected = async (): Promise<never> => { throw new Error('Unexpected provider'); };
let sequence = 0;

function crash(checkpoint: string, index: number) {
  if (phase === checkpoint && index === Number(slot)) process.exit(42);
}

const saved = MediaBatchRun.prototype.saved;
MediaBatchRun.prototype.saved = function (index, assets) {
  saved.call(this, index, assets);
  crash('saved', index);
};

async function generate({ batchItem, onReceipt }: {
  batchItem?: MediaBatchItem; onReceipt?: (receipt: VideoReceipt) => Promise<void>;
}) {
  const index = sequence++;
  batchItem!.prepare(scope);
  crash('before', index);
  const key = batchItem!.dispatch(scope, 'generate', JSON.stringify({ index }));
  appendFileSync(path.join(root, 'posts'), key + '\n');
  crash('posted', index);
  if (phase === 'hold' && !index) {
    const release = once(process, 'message');
    process.send!('submitted');
    await release;
  }
  const taskId = 'task-' + index;
  batchItem!.receipt('submitted', taskId);
  const event = { taskId, ...scope, modelId: 'fixture' };
  await onReceipt?.({ ...event, status: 'pending' });
  await onReceipt?.({ ...event, status: 'succeeded' });
  batchItem!.receipt('succeeded');
  crash('saving', index);
  const output = onReceipt ? { buffer: VALID_MP4_BUFFER, mimeType: 'video/mp4' }
    : { buffer: makeValidPng(index), mimeType: 'image/png' };
  return { model: 'fixture', outputs: [output] };
}

const executor = new WorkflowExecutor(store, {
  generateImage: generate, generateVideo: generate, generateText: unexpected, generateAudio: unexpected,
});
try {
  await executor.runNode(projectId, canvasId, nodeId);
} catch (error) {
  if (phase !== 'contender' || !(error instanceof MediaNodeBusyError)) throw error;
  process.exitCode = 43;
}
