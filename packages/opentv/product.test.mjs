import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { Window } from 'happy-dom';
import { assertContract, checkProduct, createFakeHost, formatReport } from '@opendesignai/contracts/testing';
import manifest from '@opendesignai/opentv/open-design.json' with { type: 'json' };

test('the built product mounts twice below the supplied basename and releases its resources', async (t) => {
  const basePath = '/studios/test-tv';
  const window = new Window({ url: `http://localhost${basePath}/projects` });
  t.after(() => window.happyDOM.close());
  for (const key of [
    'window', 'document', 'location', 'history', 'HTMLElement', 'Element', 'Node',
    'MutationObserver', 'ResizeObserver', 'Event', 'MessageEvent', 'MouseEvent',
    'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
  ]) globalThis[key] = window[key];
  let connections = 0;
  const streams = new Set();
  globalThis.EventSource = class extends window.EventTarget {
    constructor() {
      super();
      connections++;
      streams.add(this);
    }
    close() { streams.delete(this); }
  };
  globalThis.fetch = window.fetch = async () => Response.json([]);
  const report = await checkProduct({
    manifest,
    load: () => import('@opendesignai/opentv/App'),
    host: {
      basePath,
      state: {
        locale: 'en-US',
        storage: { local: new Map([['opentv.theme', 'dark']]), session: new Map() },
      },
    },
    settle: () => delay(100),
    async exercise({ element, host }) {
      const projects = element.querySelector('[data-testid="nav-projects"]');
      assert.equal(projects?.getAttribute('href'), basePath + '/projects');
      assert.equal(projects.getAttribute('aria-current'), 'page');
      assert.equal(streams.size, 1);
      assert.equal(host.state.storage.local.get('od.opentv.v1.theme'), 'dark');
      assert.match(projects.textContent, /Projects/i);
      host.emit('i18n@1', 'localeChanged', { locale: 'zh-CN' });
      element.dataset.theme = 'light';
      await delay(30);
      assert.equal(element.firstElementChild.dataset.theme, 'light');
      assert.match(projects.textContent, /项目/);
      element.querySelector('[data-testid="sidebar-user-btn"]').click();
      await delay(50);
      assert.ok(element.querySelector('[data-opentv-portals] .otv-od-positioner'));
      // Leave one cycle connected and the other waiting for the reconnect timer.
      streams.values().next().value.onerror();
    },
  });
  console.log(formatReport(report));
  assertContract(report);
  assert.equal(connections, 2);
  assert.equal(streams.size, 0);
  for (const id of ['mount.remount', 'unmount.releases-listeners', 'unmount.releases-timers']) {
    assert.equal(report.runtimeChecks.find((check) => check.id === id).status, 'pass', id);
  }

  const { mount } = await import('@opendesignai/opentv/App');
  const context = createFakeHost({ product: manifest.name, basePath }).context();
  const el = window.document.createElement('div');
  await assert.rejects(mount(el, { ...context, basePath: '' }), /base path/);
  const handle = await mount(el, context);
  await handle.unmount();
  await handle.unmount();
  assert.equal(el.childNodes.length, 0);
  assert.equal(streams.size, 0);
});
