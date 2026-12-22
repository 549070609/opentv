import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { ProjectStore } from '../server/projects/store.ts';
import { readMediaBatches, reserveMediaNode } from '../server/workflows/media-batches.ts';
import { WorkflowExecutor } from '../server/workflows/executor.ts';

async function setup(t: TestContext, type: 'image' | 'video', batchCount = 4) {
  const root = await mkdtemp(path.join(tmpdir(), 'batch-process-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ProjectStore(root);
  const { project, canvas } = await store.createProject({ name: 'run' });
  const { node } = await store.addNode(project.id, canvas.id, { type, data: { model: 'fixture', prompt: 'run', batchCount } });
  const log = path.join(root, 'posts');
  await writeFile(log, '');
  const child = (phase: string, index = 0) => fork(new URL('./fixtures/batch-process.ts', import.meta.url),
    [root, project.id, canvas.id, node.id, phase, String(index)],
    { execArgv: ['--experimental-strip-types'], signal: t.signal });
  const reopen = async () => {
    const reader = new ProjectStore(root, {}, { OPENTV_MEDIA_BATCHES: '1' });
    const unexpected = async (): Promise<never> => { throw new Error('Unexpected recovery submission'); };
    const executor = new WorkflowExecutor(reader, {
      generateImage: unexpected, generateVideo: unexpected, generateText: unexpected, generateAudio: unexpected,
    });
    await executor.reconcileCanvasExecutionState(await reader.getCanvas(project.id, canvas.id));
    const current = await reader.getProject(project.id);
    const release = reserveMediaNode(current.rootDir, canvas.id, node.id);
    release();
    const [batch] = readMediaBatches(current, canvas.id, node.id);
    const posts = (await readFile(log, 'utf8')).split('\n').filter(Boolean);
    const result = (await reader.getCanvas(project.id, canvas.id)).nodes.find(n => n.id === node.id)!;
    return { batch, posts, current, result };
  };
  return { child, reopen };
}

for (const type of ['image', 'video'] as const) {
  for (const phase of ['before', 'posted', 'saving', 'saved']) {
    for (let index = 0; index < 4; index++) {
      test(type + ' exits at ' + phase + ' on item ' + index, async t => {
        const { child, reopen } = await setup(t, type);
        assert.deepEqual(await once(child(phase, index), 'exit'), [42, null]);
        const { batch, posts, current } = await reopen();
        assert.equal(batch.total, 4);
        assert.deepEqual(posts, Array.from({ length: index + Number(phase !== 'before') }, (_, i) => batch.id + '-b' + i + '-r0'));
        for (const item of batch.items) {
          const submitted = item.index < posts.length;
          const known = submitted && !(phase === 'posted' && item.index === index);
          assert.equal(item.status, !submitted ? 'unsubmitted' : known ? 'succeeded' : 'unknown');
          assert.equal(item.taskId, known ? 'task-' + item.index : undefined);
          assert.equal(item.key, batch.id + '-b' + item.index + '-r0');
          assert.equal(Boolean(item.requestFingerprint), submitted);
          assert.equal(Boolean(item.outputs?.length), item.index < index || (phase === 'saved' && item.index === index));
          if (type === 'video' && known) assert.equal(current.videoOrders?.find(o => o.id === item.orderId)?.taskId, item.taskId);
        }
      });
    }
  }

  for (const phase of ['posted', 'accepted', 'saving', 'file', 'canvas', 'saved']) {
    test(type + ' restart after ' + phase + ' delivers exactly one paid take and releases the node', async t => {
      const { child, reopen } = await setup(t, type, 1);
      assert.deepEqual(await once(child(phase), 'exit'), [42, null]);
      const initial = await reopen();
      const key = initial.batch.items[0].key;
      assert.deepEqual(initial.posts, [key]);
      const attached = phase === 'canvas' || phase === 'saved';
      assert.equal(Boolean(initial.result.data.takeHistory?.length), attached);
      assert.equal(Boolean(initial.batch.items[0].outputs?.length), phase === 'saved');
      assert.deepEqual(await once(child('resume'), 'exit'), [0, null]);
      const { batch, posts, current, result } = await reopen();
      // A lost POST response permits only a user-initiated replay with the very same key.
      assert.deepEqual(posts, phase === 'posted' ? [key, key] : [key]);
      assert.equal(new Set(posts).size, 1);
      assert.equal(batch.id, initial.batch.id);
      assert.equal(batch.items[0].taskId, 'task-0');
      assert.equal(batch.items[0].status, 'succeeded');
      assert.equal(result.data.status, 'completed');
      assert.equal(result.data.takeHistory?.length, 1);
      const asset = result.data.outputAssets![0];
      assert.equal(batch.items[0].outputs?.[0].id, asset.id);
      if (attached) assert.equal(asset.id, initial.result.data.outputAssets?.[0].id);
      assert.ok((await readFile(path.join(current.rootDir, asset.relativePath))).length);
      if (type === 'video') assert.equal(current.videoOrders?.[0]?.status, 'saved');
      assert.deepEqual(await once(child('fresh'), 'exit'), [0, null]);
      const fresh = await reopen();
      assert.notEqual(fresh.batch.id, batch.id);
      assert.deepEqual(fresh.posts, [...posts, fresh.batch.items[0].key]);
      assert.equal(fresh.result.data.takeHistory?.length, 2);
    });
  }

  test(type + ' two independent processes cannot dispatch the same node', { timeout: 30_000 }, async t => {
    const { child, reopen } = await setup(t, type);
    const owner = child('hold');
    const finished = once(owner, 'exit');
    await once(owner, 'message');
    try {
      assert.deepEqual(await once(child('contender'), 'exit'), [43, null]);
    } finally {
      owner.send('finish');
    }
    assert.deepEqual(await finished, [0, null]);
    const { batch, posts } = await reopen();
    assert.deepEqual(posts, batch.items.map(i => i.key));
    assert.equal(posts.length, 4);
  });
}
