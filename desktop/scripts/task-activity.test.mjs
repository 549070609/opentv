import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import * as startup from '../../server/desktop-startup.ts';

test('sidecar activity strips job content, filters children and understands remake progress', () => {
  const job = { id: 'one', status: 'running', progress: 20, message: 'private', kind: 'export' };
  const activity = payload => startup.desktopActivity({ type: 'job:progress', payload });
  assert.deepEqual(activity({ job }), { type: 'opentv:activity', id: 'one', status: 'running', progress: 20 });
  assert.equal(activity({ job: { ...job, workflowJobId: 'workflow' } }), undefined);
  assert.deepEqual(activity({ remakeJob: { ...job, completedUnits: 1, totalUnits: 4 } }),
    { type: 'opentv:activity', id: 'one', status: 'running', progress: 25 });
});

test('attachment preparation and context compaction do not announce a finished user task', () => {
  for (const kind of ['asset-upload', 'asset-copy', 'agent-compact']) {
    for (const status of ['running', 'completed', 'error']) {
      const job = { id: 'part', kind, status, progress: 100 };
      assert.equal(startup.desktopActivity({ type: 'job:progress', payload: { job } }), undefined);
    }
  }
});

async function fixture(t, show) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { watchTasks } = await import('../src/taskActivity.ts');
  const child = new EventEmitter();
  const actions = [];
  const win = {
    isFocused: () => false, isDestroyed: () => false,
    setProgressBar: value => actions.push(value),
  };
  const notice = class extends EventEmitter {
    static isSupported() { return true; }
    constructor({ body }) { super(); this.body = body; }
    show() { if (show) return show(this); actions.push(this.body); this.emit('click'); }
  };
  const power = {
    start: mode => { actions.push(mode); return 0; },
    stop: id => actions.push('stop-' + id),
  };
  const send = (id, status, progress = 0) => child.emit('message', { type: 'opentv:activity', id, status, progress });
  const refresh = watchTasks(child, power, notice, () => win, () => actions.push('focus'), () => 'en-US');
  return { actions, win, child, send, refresh };
}

test('parallel jobs share one blocker, report progress, notify in background and ignore duplicates', async t => {
  const { actions, send } = await fixture(t);
  send('one', 'running', 20);
  send('two', 'running', 40);
  send('one', 'completed');
  send('one', 'completed');
  send('two', 'cancelled');
  assert.deepEqual(actions, ['prevent-app-suspension', 0.2, 0.3, 0.4, 'Task completed', 'focus', 'stop-0', -1]);
});

test('foreground, waiting, expired and disconnected tasks release without stale notifications', async t => {
  const { actions, child, send, win } = await fixture(t);
  win.isFocused = () => true;
  send('one', 'running');
  send('one', 'completed');
  send('two', 'running');
  send('two', 'waiting');
  send('three', 'running');
  t.mock.timers.tick(2 * 60 * 60 * 1000);
  assert.equal(actions.at(-1), -1);
  send('four', 'running');
  child.emit('disconnect');
  send('four', 'completed');
  assert.deepEqual(actions, Array(4).fill(['prevent-app-suspension', 2, 'stop-0', -1]).flat());
});

test('notifications release native listeners after a missing close or synchronous failure', async t => {
  const notices = [];
  const { send } = await fixture(t, notice => {
    notices.push(notice);
    if (notices.length === 2) throw new Error('notifications disabled');
  });
  for (const id of ['missing', 'failed']) {
    send(id, 'running');
    send(id, 'completed');
  }
  assert.equal(notices[1].listenerCount('click'), 0);
  assert.equal(notices[0].listenerCount('click'), 1);
  t.mock.timers.tick(5 * 60 * 1000);
  assert.equal(notices[0].listenerCount('click'), 0);
});

test('a replacement window receives retained progress without starting another blocker', async t => {
  const { actions, win, send, refresh, child } = await fixture(t);
  win.isDestroyed = () => true;
  send('one', 'running', 70);
  win.isDestroyed = () => false;
  refresh();
  child.emit('disconnect');
  refresh();
  assert.deepEqual(actions, ['prevent-app-suspension', 0.7, 'stop-0', -1]);
});

test('reopening after a windowless task finishes resets the Dock', async t => {
  const { actions, win, send, refresh } = await fixture(t);
  send('one', 'running', 70);
  win.isDestroyed = () => true;
  send('one', 'cancelled');
  win.isDestroyed = () => false;
  refresh();
  assert.deepEqual(actions, ['prevent-app-suspension', 0.7, 'stop-0', -1]);
});
