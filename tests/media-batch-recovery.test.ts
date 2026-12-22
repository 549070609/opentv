import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { ProjectStore } from '../server/projects/store.ts';
import { createWorkflowProviderAdapter } from '../server/providers/store.ts';
import { WorkflowExecutor } from '../server/workflows/executor.ts';
import { MediaBatchRun, needsReservation, readMediaBatches, reserveMediaNode, WorkflowReservations } from '../server/workflows/media-batches.ts';
import { createQuotaFixture } from './fixtures/opendesign-quota.ts';

async function fixture(t: TestContext, type: 'image' | 'video' = 'image', count = 1) {
  const { studio, state, createVideoNode } = await createQuotaFixture(t, { mediaBatches: true });
  const { project, canvas } = await studio.store.createProject({ name: 'recover' });
  const node = createVideoNode('shot', 'Shot', 'test prompt', { batchCount: count });
  if (type === 'image') {
    node.type = 'image';
    node.data = { label: 'Shot', status: 'idle', nodeType: 'image', model: 'opendesign:nano-banana-3',
      providerId: 'opendesign-account', prompt: 'test prompt', mode: 'text-to-image', batchCount: count };
  }
  await studio.store.updateCanvas(project.id, canvas.id, { nodes: [node] });
  const args = [project.id, canvas.id, node.id] as const;
  const file = path.join(project.rootDir, '.opentv', 'batches', createHash('sha256').update(JSON.stringify(args.slice(1))).digest('hex'));
  const reopen = () => new WorkflowExecutor(new ProjectStore(path.dirname(project.rootDir), {},
    { OPENTV_MEDIA_BATCHES: '1' }), createWorkflowProviderAdapter(studio.providers));
  const run = () => reopen().runNode(...args);
  const batches = async () => readMediaBatches(await studio.store.getProject(project.id), canvas.id, node.id);
  const sql = (command: string) => {
    const db = new DatabaseSync(file);
    try { db.exec(command); } finally { db.close(); }
  };
  return { state, node, studio, project, canvas, file, sql, args, batches, reopen, run };
}

for (const type of ['image', 'video'] as const) test(type + ' legacy AtlasCloud fallback reserves before resolving the account', async t => {
  const { studio, node, args, state, batches, run } = await fixture(t, type);
  const model = node.data.model!.replace('opendesign:', '');
  await studio.store.updateNode(...args, { data: { providerId: 'atlascloud', model } });
  await run();
  const [batch] = await batches();
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0']);
  assert.equal(needsReservation({ ...node, data: { ...node.data, providerId: 'atlascloud', model } }, 'atlascloud'), false);
  assert.ok(needsReservation({ ...node, data: { ...node.data, providerId: 'other', model: ' opendesign:' + model } }));
});

test('reviewed provider overrides are reserved before workflow status writes', async t => {
  const { project, canvas, node } = await fixture(t);
  const reservations = new WorkflowReservations();
  t.after(() => reservations.close());
  const options = { guarded: false, reviewedOverrides: new Map([[node.id, { providerId: 'opendesign-account', model: node.data.model }]]) };
  reservations.claim(project.rootDir, canvas.id, [{ ...node, data: { ...node.data, providerId: 'custom', model: 'other' } }], options);
  assert.ok(reservations.has(node.id));
});

test('a ledger created before its schema is readable', async t => {
  const { file, batches } = await fixture(t);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, '');
  assert.deepEqual(await batches(), []);
});

test('a damaged guard reports storage failure', async t => {
  const { file, run } = await fixture(t);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file + '.guard', 'invalid database'.repeat(100));
  await assert.rejects(run(), /not a database/);
});

test('guard cleanup is idempotent', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'media-guard-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const release = reserveMediaNode(root, 'c', 'n');
  release();
  release();
});

test('a close error still releases all sibling guards', () => {
  const group = new WorkflowReservations();
  const held = Reflect.get(group, 'held') as Map<string, { release: () => void }>;
  let released = false;
  held.set('a', { release() { throw new Error('close failed'); } });
  held.set('b', { release() { released = true; } });
  assert.throws(() => group.close(), /close failed/);
  assert.ok(released);
  assert.equal(held.size, 0);
});

test('an external reader briefly holding a shared lock cannot lose a paid receipt', async t => {
  const { file, project, canvas, node } = await fixture(t);
  const release = reserveMediaNode(project.rootDir, canvas.id, node.id);
  t.after(release);
  const batch = new MediaBatchRun(project, canvas.id, node.id, { kind: 'image', total: 1, jobId: 'job', inputFingerprint: 'input' }, true);
  const item = batch.item(0);
  item.prepare({ accountHash: 'a' });
  item.dispatch({ accountHash: 'a' }, '/image', '{}');
  const reader = spawn(process.execPath, ['-e', `
    const db = new (require('node:sqlite').DatabaseSync)(process.argv[1]);
    db.exec('BEGIN; SELECT * FROM batches');
    console.log('ready');
    setTimeout(() => db.close(), 200);
  `, file], { signal: t.signal });
  const exited = once(reader, 'exit');
  await once(reader.stdout, 'data');
  try { item.receipt('submitted', 'paid'); } finally { await exited; }
  assert.equal(readMediaBatches(project, canvas.id, node.id)[0].items[0].taskId, 'paid');
});

test('a failed paid receipt write retains the task ID across restart and reports the failure', async t => {
  const { state, sql, run, batches } = await fixture(t);
  state.onImageSubmitted = () => sql("CREATE TRIGGER fail BEFORE UPDATE ON batches BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await assert.rejects(run(), /receipt.*img-1/i);
  assert.equal((await batches())[0].items[0].taskId, 'img-1');
  sql('DROP TRIGGER fail');
  await run();
  assert.equal(state.requests.length, 1);
  assert.equal((await batches())[0].items[0].outputs?.length, 1);
});

test('an accepted image is checked once on click after 401, waits, then saves without another POST', async t => {
  const { state, run, batches } = await fixture(t, 'image', 3);
  state.imagePollUnauthorized = true;
  await assert.rejects(run());
  state.imagePollUnauthorized = false;
  state.holdImageCompletion = Promise.resolve();
  await assert.rejects(run(), /still processing/i);
  state.holdImageCompletion = undefined;
  await run();
  const [batch] = await batches();
  assert.deepEqual(batch.items.map(i => i.status), ['succeeded', 'unsubmitted', 'unsubmitted']);
  assert.equal(batch.items[0].outputs?.length, 1);
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0']);
  assert.deepEqual(state.imageLookups, ['img-1', 'img-1', 'img-1']);
});

test('a failed image lookup must be terminal before a new attempt can be placed', async t => {
  const { state, run, batches } = await fixture(t);
  state.imagePollUnauthorized = true;
  await assert.rejects(run());
  state.imagePollUnauthorized = false;
  state.imageFailed = true;
  await assert.rejects(run(), /failed/i);
  assert.equal(state.requests.length, 1);
  state.imageFailed = false;
  await run();
  const [batch] = await batches();
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0', batch.id + '-b0-r1']);
});

for (const type of ['image', 'video'] as const) test(type + ' replays only the unresolved second item on click with its exact request', async t => {
  const { state, run, batches, reopen, args } = await fixture(t, type, 3);
  const fault = { status: 503, body: {} };
  state.onImageSubmitted = () => { state.imageFault = fault; };
  state.faultHandler = () => state.videoAttempts.length ? fault : undefined;
  await assert.rejects(run());
  const [before] = await batches();
  state.faultHandler = undefined;
  state.imageFault = undefined;
  await assert.rejects(reopen().runWorkflow(args[0], args[1], { all: true }), /outcome unknown/);
  assert.equal(state.requests.length, 2);
  await run();
  const [after] = await batches();
  assert.equal(after.id, before.id);
  assert.deepEqual(state.requests.map(r => r.key), [0, 1, 1].map(i => before.id + '-b' + i + '-r0'));
  assert.deepEqual(state.requests[1], state.requests[2]);
  assert.equal(before.items[1].firstSubmittedAt, after.items[1].firstSubmittedAt);
  assert.deepEqual(after.items.map(i => i.status), ['succeeded', 'succeeded', 'unsubmitted']);
});

test('an expired unknown submission needs changed inputs and a billing warning before a fresh click', async t => {
  const { state, studio, args, run, sql, batches } = await fixture(t);
  state.imageFault = { status: 503, body: {} };
  await assert.rejects(run());
  const [first] = await batches();
  sql("UPDATE batches SET body=json_set(body, '$.items[0].firstSubmittedAt', 1)");
  state.imageFault = undefined;
  await assert.rejects(run(), /check the original order/i);
  await studio.store.updateNode(...args, { data: { prompt: 'new input' } });
  await assert.rejects(run(), /may have been charged/i);
  assert.equal(state.requests.length, 1);
  await run();
  const [second] = await batches();
  assert.notEqual(second.id, first.id);
  assert.deepEqual(state.requests.map(r => r.key), [first, second].map(b => b.id + '-b0-r0'));
});

test('a superseded pending video cannot block an unrelated new platform batch', async t => {
  const { state, run, studio, project, batches } = await fixture(t, 'video');
  state.pollFailure = { status: 401, body: {} };
  await assert.rejects(run());
  const order = (await studio.store.getProject(project.id)).videoOrders![0];
  await studio.store.addProjectCost(project.id, 0, { ...order, supersededBy: 'other-channel' });
  state.pollFailure = undefined;
  state.videoQuota = 2;
  await run();
  const [second, first] = await batches();
  assert.deepEqual(state.requests.map(r => r.key), [first, second].map(b => b.id + '-b0-r0'));
});

test('video recovery registers synchronously and never deletes a later owner', async t => {
  const { studio, project, node, canvas, reopen } = await fixture(t, 'video');
  await studio.store.addProjectCost(project.id, 0, {
    id: 'receipt', status: 'pending', canvasId: canvas.id, nodeId: node.id, taskId: 'task', accountHash: 'account',
    take: { id: 'old', createdAt: '', modelId: 'test', prompt: '' },
  });
  const executor = reopen();
  const owners = Reflect.get(executor, 'activeNodeJobs') as Map<string, string>;
  let key = '';
  let observed: string | undefined;
  t.mock.method(owners, 'has', (k: string) => {
    key = k;
    queueMicrotask(() => { observed = owners.get(k); owners.set(k, 'new owner'); });
    return false;
  });
  await executor.recoverVideoOrder(project.id, 'receipt').catch((error: Error) => assert.ok(error.message));
  assert.equal(observed, 'receipt');
  assert.equal(owners.get(key), 'new owner');
});

test('cancelling after acceptance and editing the prompt recovers the paid image before a new order', async t => {
  const { state, studio, run, args, batches } = await fixture(t);
  const controller = new AbortController();
  const accepted = Promise.withResolvers<void>();
  const original = MediaBatchRun.prototype.item;
  t.mock.method(MediaBatchRun.prototype, 'item', function (this: MediaBatchRun, i: number) {
    const hooks = original.call(this, i);
    return { ...hooks, receipt(...values: Parameters<typeof hooks.receipt>) {
      hooks.receipt(...values);
      if (values[0] === 'submitted') accepted.resolve();
    } };
  });
  const first = studio.executor.runNode(...args, { signal: controller.signal });
  await accepted.promise;
  controller.abort();
  await assert.rejects(first);
  await studio.store.updateNode(...args, { data: { prompt: 'updated draft' } });
  const { node } = await run();
  assert.equal(node.data.prompt, 'updated draft');
  assert.equal(node.data.stale, true);
  assert.notEqual(node.data.takeHistory?.at(-1)?.prompt, 'updated draft');
  const [batch] = await batches();
  assert.equal(batch.items[0].outputs?.length, 1);
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0']);
});

test('a transient project receipt failure retries the local write without retrying the POST', async t => {
  const { studio, args, state, batches } = await fixture(t, 'video');
  const save = studio.store.addProjectCost.bind(studio.store);
  let writes = 0;
  t.mock.method(studio.store, 'addProjectCost', async (...params: Parameters<typeof save>) => {
    if (params[2]?.status === 'pending' && ++writes === 1) throw Object.assign(new Error('locked'), { code: 'EBUSY' });
    return save(...params);
  });
  await studio.executor.runNode(...args);
  const [batch] = await batches();
  assert.equal(writes, 2);
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0']);
});

test('a missing project receipt is restored from the ledger without another video submission', async t => {
  const { studio, project, args, run, state, batches } = await fixture(t, 'video');
  t.mock.method(studio.store, 'addProjectCost', async () => {
    throw Object.assign(new Error('read-only'), { code: 'EROFS' });
  });
  await assert.rejects(studio.executor.runNode(...args), /receipt.*task_id/i);
  t.mock.restoreAll();
  await run();
  const [batch] = await batches();
  const [order] = (await studio.store.getProject(project.id)).videoOrders!;
  assert.equal(batch.items[0].orderId, order.id);
  assert.equal(batch.items[0].taskId, order.taskId);
  assert.equal(order.status, 'saved');
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0']);
});

test('an image task is looked up beyond 24h without exposing its ID to a different workspace', async t => {
  const { state, sql, run, studio, batches } = await fixture(t);
  state.imagePollUnauthorized = true;
  await assert.rejects(run());
  sql("UPDATE batches SET body=json_set(body, '$.items[0].firstSubmittedAt', 1)");
  state.imagePollUnauthorized = false;
  state.workspace = 'different';
  await studio.providers.getAccountStatus(true);
  await assert.rejects(run());
  assert.deepEqual(state.imageLookups, ['img-1']);
  state.workspace = 'ws_team';
  await studio.providers.getAccountStatus(true);
  await run();
  const [batch] = await batches();
  assert.deepEqual(state.imageLookups, ['img-1', 'img-1']);
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0']);
});

test('a changed wire fingerprint prevents a same-key replay, including after a new login', async t => {
  const { state, run, studio, sql, batches } = await fixture(t);
  state.imageFault = { status: 503, body: {} };
  await assert.rejects(run());
  state.imageFault = undefined;
  sql("UPDATE batches SET body=json_set(body, '$.items[0].requestFingerprint', 'mismatch')");
  await assert.rejects(run(), /outcome unknown/);
  await state.switchAccount();
  await studio.providers.getAccountStatus(true);
  await assert.rejects(run(), /outcome unknown/);
  const [batch] = await batches();
  assert.deepEqual(state.requests.map(r => r.key), [batch.id + '-b0-r0']);
});

for (const type of ['image', 'video'] as const) {
  test(type + ' remote success without a take can expire and release the next explicit attempt', async t => {
    const { state, studio, args, run, batches } = await fixture(t, type);
    t.mock.method(studio.store, 'saveAssetBuffer', async () => { throw new Error('disk full'); });
    await assert.rejects(studio.executor.runNode(...args), /disk full/);
    t.mock.restoreAll();
    const [first] = await batches();
    assert.equal(first.items[0].status, 'succeeded');
    assert.equal(first.items[0].outputs, undefined);
    state.imageFailed = true;
    state.pollHandler = () => ({ status: 'expired' });
    await assert.rejects(run(), /failed/i);
    assert.deepEqual(state.requests.map(r => r.key), [first.id + '-b0-r0']);
    assert.equal((await batches())[0].items[0].status, 'failed');
    state.imageFailed = false;
    state.pollHandler = undefined;
    assert.equal((await run()).node.data.status, 'completed');
    assert.deepEqual(state.requests.map(r => r.key), [first.id + '-b0-r0', first.id + '-b0-r1']);
  });

  test(type + ' a failed final ledger commit keeps the completed take and reconciles on click', async t => {
    const { state, sql, run, batches } = await fixture(t, type);
    const fail = () => sql("CREATE TRIGGER fail BEFORE UPDATE ON batches WHEN json_extract(NEW.body,'$.items[0].outputs') IS NOT NULL BEGIN SELECT RAISE(ABORT,'full'); END");
    state.onImageSubmitted = fail;
    state.faultHandler = () => { fail(); return undefined; };
    const { node } = await run();
    assert.equal(node.data.status, 'completed');
    const [first] = await batches();
    assert.deepEqual(first.items[0].outputs?.map(o => o.id), node.data.outputAssets?.map(o => o.id));
    sql('DROP TRIGGER fail');
    state.onImageSubmitted = state.faultHandler = undefined;
    const recovered = (await run()).node;
    assert.deepEqual(state.requests.map(r => r.key), [first.id + '-b0-r0']);
    assert.deepEqual(recovered.data.takeHistory, JSON.parse(JSON.stringify(node.data.takeHistory)));
    assert.equal(recovered.data.status, 'completed');
    await run();
    assert.equal(state.requests.length, 2);
  });

  test(type + ' a paid task survives missing project receipts and a changed provider, model and count', async t => {
    const { state, studio, project, args, run, batches } = await fixture(t, type);
    t.mock.method(studio.store, 'addProjectCost', async () => { throw Object.assign(new Error('read-only'), { code: 'EROFS' }); });
    state.imagePollUnauthorized = true;
    await assert.rejects(studio.executor.runNode(...args));
    t.mock.restoreAll();
    const [first] = await batches();
    assert.ok(first.items[0].taskId);
    assert.equal((await studio.store.getProject(project.id)).videoOrders?.length ?? 0, 0);
    await studio.store.updateNode(...args, { data: { prompt: 'new draft', batchCount: 4, providerId: 'custom', model: 'unavailable' } });
    state.imagePollUnauthorized = false;
    const { node } = await run();
    assert.equal(node.data.status, 'completed');
    assert.equal(node.data.prompt, 'new draft');
    assert.notEqual(node.data.takeHistory?.at(-1)?.prompt, 'new draft');
    assert.equal(node.data.outputAssets?.length, 1);
    assert.deepEqual(state.requests.map(r => r.key), [first.id + '-b0-r0']);
    assert.equal((await batches())[0].items[0].outputs?.[0].id, node.data.outputAssets?.[0].id);
    if (type === 'video') {
      const [order] = (await studio.store.getProject(project.id)).videoOrders!;
      assert.equal(order.taskId, first.items[0].taskId);
      assert.equal(order.id, first.items[0].orderId);
      assert.equal(order.status, 'saved');
    }
  });
}

test('an edited video with a lost project receipt stays on the paid task across two clicks', async t => {
  const { state, studio, args, run, batches } = await fixture(t, 'video');
  t.mock.method(studio.store, 'addProjectCost', async () => { throw Object.assign(new Error('read-only'), { code: 'EROFS' }); });
  await assert.rejects(studio.executor.runNode(...args), /receipt.*task_id/i);
  t.mock.restoreAll();
  const [batch] = await batches();
  const { taskId, key } = batch.items[0];
  await studio.store.updateNode(...args, { data: { prompt: 'changed', batchCount: 3 } });
  const lookups: string[] = [];
  state.pollHandler = id => {
    lookups.push(id);
    return { status: lookups.length === 1 ? 'running' : 'succeeded' };
  };
  await assert.rejects(run(), /processing/);
  assert.deepEqual(state.requests.map(r => r.key), [key]);
  const { node } = await run();
  assert.deepEqual(lookups, [taskId, taskId]);
  assert.deepEqual(state.requests.map(r => r.key), [key]);
  assert.equal(node.data.takeHistory?.length, 1);
  assert.equal(node.data.batchCount, 3);
  assert.equal(node.data.prompt, 'changed');
});

test('a legacy output receipt without a matching image take still requires a lookup', async t => {
  const { studio, args, sql, state, run, batches } = await fixture(t);
  const { node } = await run();
  const [first] = await batches();
  sql("UPDATE batches SET body=json_remove(body, '$.delivered')");
  await studio.store.updateNode(...args, { data: { takeHistory: [], outputAssets: [], status: 'error' } });
  const recovered = (await run()).node;
  assert.deepEqual(state.requests.map(r => r.key), [first.items[0].key]);
  assert.deepEqual(state.imageLookups, ['img-1', 'img-1']);
  assert.equal(recovered.data.takeHistory?.length, 1);
  assert.notEqual(recovered.data.outputAssets?.[0].id, node.data.outputAssets?.[0].id);
});

test('a platform VideoOrder without a batch still takes priority over an invalid edited model', async t => {
  const { studio, args, file, state, run, batches } = await fixture(t, 'video');
  state.pollFailure = { status: 401, body: {} };
  await assert.rejects(run());
  const [batch] = await batches();
  await rm(file);
  state.pollFailure = undefined;
  await studio.store.updateNode(...args, { data: { prompt: 'draft', providerId: 'custom', model: 'unavailable' } });
  const { node } = await run();
  assert.equal(node.data.status, 'completed');
  assert.equal(node.data.outputAssets?.length, 1);
  assert.deepEqual(state.requests.map(r => r.key), [batch.items[0].key]);
  assert.deepEqual(await batches(), []);
});
