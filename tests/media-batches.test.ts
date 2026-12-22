import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { ProjectStore } from '../server/projects/store.ts';
import { createWorkflowProviderAdapter } from '../server/providers/store.ts';
import { WorkflowExecutor } from '../server/workflows/executor.ts';
import { readMediaBatches, inspectSubmission } from '../server/workflows/media-batches.ts';
import { buildRetryIdempotencyKey, deriveOpenDesignUploadKeys } from '../server/providers/media-keys.ts';
import { createQuotaFixture } from './fixtures/opendesign-quota.ts';

async function fixture(t: TestContext, type: 'image' | 'video', count: number, enabled = true) {
  const { studio, state, createVideoNode } = await createQuotaFixture(t, { mediaBatches: enabled });
  const { project, canvas } = await studio.store.createProject({ name: 'media' });
  const node = createVideoNode('shot', 'Shot', 'test prompt', { batchCount: count });
  if (type === 'image') {
    node.type = 'image';
    node.data = { label: 'Shot', nodeType: 'image', model: 'opendesign:nano-banana-3',
      providerId: 'opendesign-account', prompt: 'test prompt', mode: 'text-to-image', batchCount: count };
  }
  await studio.store.updateCanvas(project.id, canvas.id, { nodes: [node] });
  const args = [project.id, canvas.id, node.id] as const;
  const reopen = () => new WorkflowExecutor(new ProjectStore(path.dirname(project.rootDir), {},
    { OPENTV_MEDIA_BATCHES: enabled ? '1' : '0' }), createWorkflowProviderAdapter(studio.providers));
  const batches = async () => readMediaBatches(await studio.store.getProject(project.id), canvas.id, node.id);
  return { state, studio, project, args, batches, reopen, run: () => studio.executor.runNode(...args) };
}

for (const type of ['image', 'video'] as const) {
  test(type + ' records four separate orders, including exact request bytes and saved files', async t => {
    const { run, state, batches, project, studio } = await fixture(t, type, 4);
    await run();
    const [batch] = await batches();
    assert.equal(batch.total, 4);
    assert.equal(batch.workspaceId, 'ws_team');
    assert.match(batch.accountHash, /^[a-f0-9]{64}$/);
    assert.match(batch.inputFingerprint, /^[a-f0-9]{64}$/);
    assert.doesNotMatch(JSON.stringify(batch), /test prompt|creator@test/);
    assert.equal(state.requests.length, 4);
    const { videoOrders } = await studio.store.getProject(project.id);
    for (let i = 0; i < 4; ++i) {
      const item = batch.items[i];
      const request = state.requests[i];
      assert.equal(item.index, i);
      assert.equal(item.status, 'succeeded');
      assert.equal(item.key, batch.id + '-b' + i + '-r0');
      assert.equal(request.key, item.key);
      assert.equal(item.requestFingerprint, createHash('sha256').update(request.body).digest('hex'));
      assert.ok(item.firstSubmittedAt);
      assert.equal(item.outputs?.length, 1);
      assert.ok((await readFile(path.join(project.rootDir, item.outputs![0].relativePath))).length);
      if (type === 'video') {
        const order = videoOrders?.find(o => o.id === item.orderId);
        assert.equal(order?.status, 'saved');
        assert.equal(order?.taskId, item.taskId);
        assert.equal(order?.accountHash, batch.accountHash);
      } else assert.equal(item.taskId, 'img-' + (i + 1));
    }
  });

  test(type + ' disabled keeps caller keys and sends no ledger metadata', async t => {
    const { state, args, studio, batches } = await fixture(t, type, 2, false);
    await studio.executor.runNode(...args, { idempotencyKey: 'original' });
    assert.deepEqual(state.requests.map(r => r.key), ['original-b0', 'original-b1']);
    assert.deepEqual(await batches(), []);
    for (const r of state.requests) {
      assert.equal(r.method, 'POST');
      assert.equal(r.workspace, 'ws_team');
      assert.equal(r.contentType, 'application/json');
      assert.doesNotMatch(r.body, /batch|original/);
    }
  });

  test(type + ' unwritable batch directory prevents submission', async t => {
    const { project, state, run } = await fixture(t, type, 4);
    const dir = path.join(project.rootDir, '.opentv');
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'batches'), 'read only');
    await assert.rejects(run);
    assert.deepEqual(state.requests, []);
  });

  for (const code of ['request_state_unknown', 'idempotency_conflict', 'with-task']) {
    test(type + ' 409 ' + code + ' never creates a second order', async t => {
      const { state, run, args, reopen, batches } = await fixture(t, type, 1);
      const body = code === 'with-task' ? { code: 'request_state_unknown', task_id: 'vwt_existing' } : { code };
      state.faultHandler = () => ({ status: 409, body });
      state.imageFault = { status: 409, body };
      if (code === 'with-task') await run();
      else {
        await assert.rejects(run);
        await assert.rejects(reopen().runNode(...args), /outcome unknown/);
      }
      const [batch] = await batches();
      const [item] = batch.items;
      assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0']);
      if (code === 'with-task') {
        assert.equal(item.taskId, 'vwt_existing');
        assert.equal(item.status, 'succeeded');
      } else {
        assert.equal(item.status, 'unknown');
        assert.equal(inspectSubmission(batch, 0, batch, item.firstSubmittedAt! + 86_399_999), 'verify-request');
        assert.equal(inspectSubmission(batch, 0, batch, item.firstSubmittedAt! + 86_400_000), 'blocked');
        assert.equal(inspectSubmission(batch, 0, { ...batch, workspaceId: 'other' }), 'blocked');
        assert.equal(inspectSubmission(batch, 0, { ...batch, accountHash: 'other' }), 'blocked');
      }
    });
  }
}

test('two windows share one live reservation and a normal subsequent run still requests all items', async t => {
  const { state, run, args, reopen, batches } = await fixture(t, 'image', 2);
  const accepted = Promise.withResolvers<void>();
  state.onImageSubmitted = accepted.resolve;
  const first = run();
  await accepted.promise;
  const second = reopen();
  await assert.rejects(second.runNode(...args), /busy/);
  await assert.rejects(second.runWorkflow(args[0], args[1], { all: true }), /busy/);
  await first;
  await run();
  const [later, earlier] = await batches();
  assert.notEqual(later.id, earlier.id);
  assert.deepEqual(state.requests.map(r => r.key), [earlier, later].flatMap(b => b.items.map(i => i.key)));
});

test('confirmed video queue refusal advances only that item and preserves upload key derivation', async t => {
  const { state, run, batches, studio, args } = await fixture(t, 'video', 1);
  const node = (await studio.store.getCanvas(args[0], args[1])).nodes[0];
  await studio.store.addNode(args[0], args[1], { ...node, id: 'other', data: { ...node.data, prompt: 'other' } });
  const accepted = Promise.withResolvers<void>();
  state.onVideoAccepted = () => accepted.resolve();
  const sibling = studio.executor.runNode(args[0], args[1], 'other');
  await accepted.promise;
  await Promise.all([sibling, run()]);
  const [batch] = await batches();
  const [item] = batch.items;
  assert.equal(item.previous[0].status, 'failed');
  assert.deepEqual(state.requests.slice(1).map(r => r.key), [batch.id + '-b0-r0', batch.id + '-b0-r1']);
  assert.equal(item.key, state.requests[2].key);
  assert.equal(buildRetryIdempotencyKey(item.key, 0), item.key);
  const keys = deriveOpenDesignUploadKeys(item.key, 'first-frame');
  assert.deepEqual(keys, { initKey: item.key + '-first-frame-init', commitKey: item.key + '-first-frame-commit' });
  assert.ok(Math.max(keys.initKey.length, keys.commitKey.length, buildRetryIdempotencyKey(item.key, 999).length) <= 128);
});
