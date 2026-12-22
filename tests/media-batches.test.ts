import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { ProjectStore } from '../server/projects/store.ts';
import { createWorkflowProviderAdapter } from '../server/providers/store.ts';
import { WorkflowExecutor } from '../server/workflows/executor.ts';
import { MediaBatchRun, readMediaBatches, inspectSubmission } from '../server/workflows/media-batches.ts';
import { buildRetryIdempotencyKey, deriveOpenDesignUploadKeys } from '../server/providers/media-keys.ts';
import { createQuotaFixture } from './fixtures/opendesign-quota.ts';

async function fixture(t: TestContext, type: 'image' | 'video', count: number, enabled = true) {
  const { studio, state, createVideoNode } = await createQuotaFixture(t, { mediaBatches: enabled });
  const { project, canvas } = await studio.store.createProject({ name: 'media' });
  const node = createVideoNode('shot', 'Shot', 'test prompt', { batchCount: count });
  if (type === 'image') {
    node.type = 'image';
    node.data = { label: 'Shot', status: 'idle', nodeType: 'image', model: 'opendesign:nano-banana-3',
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
        await assert.rejects(reopen().runNode(...args, { guarded: true }), /outcome unknown/);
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

test('a rejected platform replacement rotates the key and atomically supersedes only after acceptance', async t => {
  const { studio, state, args, reopen, batches } = await fixture(t, 'video', 3);
  const [projectId, canvasId, nodeId] = args;
  await studio.store.addProjectCost(projectId, 0, {
    id: 'original', taskId: 'edit', accountHash: 'other', canvasId, nodeId, status: 'pending',
    compatible: { protocol: 'openai-videos', providerId: 'other' },
    take: { id: 'old', createdAt: '', mode: 'video-to-video', modelId: 'editing', prompt: '' },
  });
  const replace = () => reopen().runNode(...args, { confirmedVideoOrderId: 'original' });
  state.faultHandler = () => ({ status: 422, body: { code: 'invalid_request' } });
  await assert.rejects(replace());
  assert.equal((await studio.store.getProject(projectId)).videoOrders![0].supersededBy, undefined);
  state.faultHandler = undefined;
  await replace();
  const [batch] = await batches();
  assert.equal(batch.total, 1);
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0', batch.id + '-b0-r1']);
  const [original, replacement] = (await studio.store.getProject(projectId)).videoOrders!;
  assert.equal(original.supersededBy, replacement.id);
  assert.equal(replacement.taskId, batch.items[0].taskId);
  assert.equal(batch.items[0].status, 'succeeded');
});

test('an accepted video with a failed poll is recovered by task ID and reconciled with the batch', async t => {
  const { state, studio, run, args, reopen, batches } = await fixture(t, 'video', 3);
  state.pollFailure = { status: 401, body: { error: 'auth_expired' } };
  await assert.rejects(run());
  const [pending] = await batches();
  assert.equal(inspectSubmission(pending, 0, pending, Date.now() + 86_400_000), 'lookup');
  state.pollFailure = undefined;
  const recovery = reopen();
  const order = (await studio.store.getProject(args[0])).videoOrders![0];
  assert.equal(order.id, pending.items[0].orderId);
  assert.equal((await recovery.recoverVideoOrder(args[0], order.id)).status, 'saved');
  const [settled] = await batches();
  assert.deepEqual(settled.items.map(i => i.status), ['succeeded', 'unsubmitted', 'unsubmitted']);
  assert.equal(settled.items[0].outputs?.length, 1);
  assert.deepEqual(state.requests.map(r => r.key), [pending.items[0].key]);
});

test('a later unknown item stays visible after an earlier saved order and blocks a fresh POST', async t => {
  const { run, batches, state, args, reopen } = await fixture(t, 'video', 3);
  state.faultHandler = () => state.videoAttempts.length ? { status: 503, body: {} } : undefined;
  await assert.rejects(run());
  const [batch] = await batches();
  assert.deepEqual(batch.items.map(i => i.status), ['succeeded', 'unknown', 'unsubmitted']);
  assert.equal(batch.items[0].outputs?.length, 1);
  await assert.rejects(reopen().runNode(...args, { guarded: true }), /outcome unknown/);
  assert.deepEqual(state.requests.map(r => r.key), batch.items.slice(0, 2).map(i => i.key));
});

test('changed prompt, workspace or member cannot inherit an attempt from a rejected image', async t => {
  const { run, studio, state, args, batches } = await fixture(t, 'image', 1);
  state.imageFault = { status: 422, body: {} };
  await assert.rejects(run());
  await studio.store.updateNode(...args, { data: { prompt: 'edited' } });
  await assert.rejects(run());
  const [edited, previous] = await batches();
  assert.notEqual(edited.inputFingerprint, previous.inputFingerprint);
  assert.notEqual(edited.id, previous.id);
  state.workspace = 'other';
  await studio.providers.getAccountStatus(true);
  await assert.rejects(run());
  const [moved] = await batches();
  assert.notEqual(moved.workspaceId, edited.workspaceId);
  assert.notEqual(moved.id, edited.id);
  await state.switchAccount();
  await studio.providers.getAccountStatus(true);
  await assert.rejects(run());
  const [switched] = await batches();
  assert.notEqual(switched.accountHash, edited.accountHash);
  assert.notEqual(switched.id, edited.id);
  assert.deepEqual(state.requests.map(r => r.key), [previous, edited, moved, switched].map(b => b.id + '-b0-r0'));
});

for (const type of ['image', 'video'] as const) {
  test(type + ' failed commit immediately before POST leaves the item unsubmitted', async t => {
    const { run, args, project, batches, state } = await fixture(t, type, 1);
    const item = MediaBatchRun.prototype.item;
    t.mock.method(MediaBatchRun.prototype, 'item', function (this: MediaBatchRun, index: number, orderId?: string) {
      const hooks = item.call(this, index, orderId);
      return { ...hooks, prepare(scope: Parameters<typeof hooks.prepare>[0]) {
        const key = hooks.prepare(scope);
        const file = createHash('sha256').update(JSON.stringify(args.slice(1))).digest('hex');
        const db = new DatabaseSync(path.join(project.rootDir, '.opentv', 'batches', file));
        try {
          db.exec("CREATE TRIGGER fail BEFORE UPDATE ON batches BEGIN SELECT RAISE(ABORT, 'disk full'); END");
        } finally {
          db.close();
        }
        return key;
      } };
    });
    await assert.rejects(run(), /disk full/);
    assert.deepEqual(state.requests, []);
    const [batch] = await batches();
    assert.equal(batch.items[0].status, 'unsubmitted');
    assert.equal(batch.items[0].key, batch.id + '-b0-r0');
  });
}

test('workflow submissions use the same reservation and each actual platform key', async t => {
  const { studio, state, batches, args } = await fixture(t, 'image', 2);
  await studio.executor.runWorkflow(args[0], args[1], { all: true });
  const [batch] = await batches();
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0', batch.id + '-b1-r0']);
});
