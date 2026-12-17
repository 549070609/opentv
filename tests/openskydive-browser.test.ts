import assert from 'node:assert/strict';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { build } from 'vite';
import { launchBrowser } from './helpers/browser.ts';

declare global {
  interface Window {
    stops: string[][];
    statusRequests: AbortSignal[];
    render(settings: boolean): void;
    setPlatform(platform: string): void;
    writeOpenSkydivePrefs(prefs: { hidden: boolean }): void;
    settingsPatches: { patch: { openSkydivePosition?: unknown }; migrated: boolean }[];
  }
}

const chrome = process.env.CHROME_PATH;
// How the fixture's /api/settings behaves for one launch.
interface Server { down?: boolean; delay?: number; patch?: 'ok' | 'down' | 'ignored' }

async function openCompanion(t: TestContext) {
  const result = await build({
    configFile: false, logLevel: 'error',
    resolve: { alias: { '@': path.resolve('web/src'), '@shared': path.resolve('shared') } },
    esbuild: { jsx: 'automatic' },
    build: {
      write: false, cssCodeSplit: false,
      rollupOptions: { input: 'tests/fixtures/openskydive.tsx', output: { entryFileNames: 'entry.js' } },
    },
  });
  assert.ok('output' in result);
  const files = new Map(result.output.map(asset => [
    '/' + asset.fileName, asset.type === 'chunk' ? asset.code : asset.source,
  ]));
  const browser = await launchBrowser(t, {
    executablePath: chrome, args: ['--no-sandbox', '--disable-gpu'],
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.setRequestInterception(true);
  page.on('request', request => {
    const name = new URL(request.url()).pathname;
    if (name === '/') return request.respond({
      contentType: 'text/html', body: '<main></main><script type="module" src="/entry.js"></script>',
    });
    const body = files.get(name);
    return body ? request.respond({ contentType: 'text/javascript', body }) : request.abort();
  });
  // Every port is a separate origin with its own localStorage, as for desktop test builds.
  async function launch(port = 80, profile: object = {}, server: Server = {}) {
    await page.evaluateOnNewDocument((profile, server) => {
      Object.assign(window, {
        __profile: profile, __settingsDown: server.down, __settingsDelay: server.delay ?? 0, __patch: server.patch ?? 'ok',
      });
    }, profile, server);
    await page.goto(`http://127.0.0.1:${port}/`);
    assert.deepEqual(errors, []);
    await page.waitForSelector('.otv-sk-mini-orb');
  }
  await launch();
  return { page, errors, launch };
}

test('OpenSkydive leaves idle sessions, editing shortcuts and background pages alone', {
  skip: !process.env.CHROME_PATH, timeout: 60_000,
}, async t => {
  const { page, errors } = await openCompanion(t);
  const doubleEscape = () => page.evaluate(() => {
    const handled = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    handled.preventDefault();
    window.dispatchEvent(handled);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', repeat: true }));
    const afterFirst = window.stops.length;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    return { afterFirst, stops: window.stops };
  });
  assert.deepEqual(await doubleEscape(), { afterFirst: 0, stops: [] });
  const altSpace = (tag = 'body', platform = 'MacIntel') => page.evaluate((tag, platform) => {
    window.setPlatform(platform);
    const target = tag === 'body' ? document.body : document.body.appendChild(document.createElement(tag));
    if (tag === 'div') target.contentEditable = 'true';
    target.focus();
    const event = new KeyboardEvent('keydown', { code: 'Space', altKey: true, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    if (target !== document.body) target.remove();
    return event.defaultPrevented;
  }, tag, platform);
  for (const tag of ['input', 'textarea', 'select', 'div']) assert.equal(await altSpace(tag), false, tag);
  assert.equal(await altSpace('body', 'Win32'), false);
  await page.evaluate(() => window.writeOpenSkydivePrefs({ hidden: true }));
  await page.waitForSelector('.otv-sk-mini-orb', { hidden: true });
  assert.equal(await altSpace(), false);
  assert.equal(await page.evaluate(() => window.statusRequests.length), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem('otv_freefall_model')), null);

  await page.evaluate(() => window.writeOpenSkydivePrefs({ hidden: false }));
  await page.waitForSelector('.otv-sk-mini-orb');
  assert.equal(await altSpace(), true);
  await page.waitForSelector('.otv-sk-circle-btn.is-stop');
  await page.waitForFunction(() => localStorage.getItem('otv_freefall_model') === 'fixture-model');
  assert.deepEqual(await doubleEscape(), { afterFirst: 0, stops: [['project', 'session']] });

  const visibility = (hidden: boolean) => page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    document.dispatchEvent(new Event('visibilitychange'));
    return window.statusRequests.map(signal => signal.aborted);
  }, hidden);
  assert.deepEqual(await visibility(true), [true]);
  assert.deepEqual(await visibility(false), [true, false]);
  await page.click('.otv-sk-circle-btn.is-open');
  await page.waitForFunction(() => window.statusRequests[1].aborted);
  assert.deepEqual(await visibility(true), [true, true]);
  await page.evaluate(() => window.render(true));
  assert.equal(await page.evaluate(() => window.statusRequests.length), 2);
  assert.deepEqual(await visibility(false), [true, true, false]);
  await page.evaluate(() => window.render(false));
  assert.deepEqual(await visibility(true), [true, true, true]);
  assert.deepEqual(await visibility(false), [true, true, true]);
  assert.deepEqual(errors, []);
});

test('double Escape still stops the Agent after the first press cancels a mic-off drive', {
  skip: !process.env.CHROME_PATH, timeout: 60_000,
}, async t => {
  const { page, errors } = await openCompanion(t);
  await page.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement('canvas');
      const stream = canvas.captureStream();
      canvas.getContext('2d')!.fillRect(0, 0, 10, 10);
      return stream;
    };
    const fetch = window.fetch;
    window.fetch = (input, init) => String(input).endsWith('/freefall-stream')
      ? Promise.resolve(Response.json({ type: 'cmd', cmd: { verb: 'click', risk: 'confirm', raw: 'test' } }))
      : fetch(input, init);
    document.querySelector<HTMLElement>('.otv-sk-mini-orb')!.click();
  });
  await page.waitForSelector('.otv-sk-pill-main');
  await page.click('.otv-sk-pill-main');
  await page.waitForSelector('.otv-sk-toggle');
  await page.click('.otv-sk-toggle');
  await page.waitForSelector('.otv-sk-sensor.is-screen');

  // Let React commit the idle state between presses without depending on CI scheduling.
  const escapeAt = (ms: number) => page.evaluate(ms => {
    const now = performance.now;
    performance.now = () => ms;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    performance.now = now;
    return window.stops;
  }, ms);
  const cancelDrive = async (ms: number) => {
    if (!(await page.$('.otv-vc-input'))) {
      await page.click('.otv-sk-pill-main');
      await page.waitForSelector('.otv-vc-input');
    }
    await page.type('.otv-vc-input', 'test');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.otv-ff-action-pill.is-warn');
    assert.equal(await page.$('.otv-sk-sensor.is-mic'), null);
    assert.deepEqual(await escapeAt(ms), []);
    await page.waitForFunction(() => !document.querySelector('.otv-ff-action-pill.is-warn') &&
      document.querySelector('.otv-sk-phase')?.textContent === 'OpenSkydive');
  };
  await cancelDrive(1000);
  assert.deepEqual(await escapeAt(1450), []);
  await cancelDrive(2000);
  assert.deepEqual(await escapeAt(2449), [['project', 'session']]);
  assert.deepEqual(await escapeAt(2500), [['project', 'session']]);
  assert.deepEqual(await escapeAt(2550), [['project', 'session']]);
  assert.deepEqual(errors, []);
});

test('a dragged OpenSkydive orb keeps its place when the app relaunches on another port', {
  skip: !chrome, timeout: 60_000,
}, async t => {
  const { page, errors, launch } = await openCompanion(t);
  // The fixture ships no stylesheet; mirror the layout rules the drag math relies on.
  const style = () => page.addStyleTag({ content: `
    .otv-vc-root { position: fixed; bottom: 16px; right: 16px; display: flex; flex-direction: column; align-items: flex-end; }
    .otv-vc-root.is-custom-pos { bottom: auto; right: auto; align-items: center; transform: translateX(-50%); }
    .otv-sk-mini-orb { display: inline-flex; width: 48px; height: 48px; }` });
  const position = () => page.$eval('.otv-vc-root', el => {
    const { left, top } = (el as HTMLElement).style;
    return left && top ? { x: parseFloat(left), y: parseFloat(top) } : null;
  });
  const patches = () => page.evaluate(() => window.settingsPatches);
  // A short settings delay lets the test stylesheet apply before the restore, like the real chunk CSS.
  const relaunch = async (port: number, profile: object, server: Server = {}) => {
    await launch(port, profile, { delay: 150, ...server });
    await style();
    // The mount reads /api/settings once; let it settle.
    await new Promise(resolve => setTimeout(resolve, 450));
  };
  // Let the PATCH response land (and clear the retry marker) before navigating away.
  const saved = async (count: number) => {
    await page.waitForFunction(count => window.settingsPatches.length === count, {}, count);
    await new Promise(resolve => setTimeout(resolve, 200));
  };
  const placed = () => page.waitForFunction(() => (document.querySelector('.otv-vc-root') as HTMLElement).style.left !== '');
  await page.setViewport({ width: 1280, height: 800 });
  await relaunch(80, {});
  assert.equal(await position(), null);

  // Dragging saves to the profile settings, not only to this origin's storage.
  const box = (await (await page.$('.otv-sk-mini-orb'))!.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 200, box.y - 300, { steps: 6 });
  await placed();
  await page.mouse.up();
  await saved(1);
  const [{ patch, migrated }] = await patches();
  const dragged = patch.openSkydivePosition as { x: number; y: number };
  assert.equal(migrated, false);
  assert.deepEqual(dragged, await position());

  // Relaunch on another port: this origin has no storage, the profile restores the spot.
  await relaunch(4173, { openSkydivePosition: dragged });
  await placed();
  assert.deepEqual(await position(), dragged);
  assert.deepEqual(await patches(), []);

  // A spot saved in a larger window stays reachable after relaunching in a smaller one.
  await page.setViewport({ width: 800, height: 600 });
  await relaunch(4174, { openSkydivePosition: { x: 1200, y: 900 } });
  await placed();
  const width = await page.$eval('.otv-vc-root', el => (el as HTMLElement).offsetWidth);
  assert.deepEqual(await position(), { x: 800 - width / 2 - 12, y: 538 });
  await page.setViewport({ width: 1280, height: 800 });

  // Double-click snaps back and records the reset.
  await page.click('.otv-sk-mini-orb', { count: 2 });
  await saved(1);
  assert.deepEqual(await patches(), [{ patch: { openSkydivePosition: null }, migrated: false }]);
  assert.equal(await position(), null);

  // Back on the first origin, its stale cache must not undo that reset.
  await relaunch(80, { openSkydivePosition: null });
  await page.waitForFunction(() => (document.querySelector('.otv-vc-root') as HTMLElement).style.left === '');
  assert.deepEqual(await patches(), []);

  // Upgrading from 0.1.2/0.1.3 (no profile value yet): the cached spot is backfilled once.
  await relaunch(80, {});
  await page.waitForFunction(() => window.settingsPatches.length === 1);
  assert.deepEqual(await patches(), [{ patch: { openSkydivePosition: dragged }, migrated: true }]);
  assert.deepEqual(await position(), dragged);

  // A settings response that arrives mid-drag never yanks the orb or replaces the drop.
  await launch(4175, { openSkydivePosition: { x: 900, y: 300 } }, { delay: 700 });
  await style();
  const start = (await (await page.$('.otv-sk-mini-orb'))!.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x - 300, start.y - 200, { steps: 6 });
  await placed();
  await new Promise(resolve => setTimeout(resolve, 900));
  const midDrag = await position();
  assert.notDeepEqual(midDrag, { x: 900, y: 300 });
  await page.mouse.up();
  await saved(1);
  assert.deepEqual(await patches(), [{ patch: { openSkydivePosition: midDrag }, migrated: false }]);
  assert.deepEqual(await position(), midDrag);

  // Pressing the orb, before any drag threshold, also wins over a slow response.
  await launch(4176, { openSkydivePosition: { x: 900, y: 300 } }, { delay: 700 });
  await style();
  const held = (await (await page.$('.otv-sk-mini-orb'))!.boundingBox())!;
  await page.mouse.move(held.x + held.width / 2, held.y + held.height / 2);
  await page.mouse.down();
  await new Promise(resolve => setTimeout(resolve, 900));
  assert.equal(await position(), null);
  await page.mouse.up();
  assert.deepEqual(await patches(), []);

  // A first backfill in a smaller window is clamped into view before it is saved.
  await relaunch(4177, {});
  const corner = (await (await page.$('.otv-sk-mini-orb'))!.boundingBox())!;
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(1180, 700, { steps: 6 });
  await placed();
  await page.mouse.up();
  await saved(1);
  const wide = await position();
  await page.setViewport({ width: 800, height: 600 });
  await relaunch(4177, {});
  await page.waitForFunction(() => window.settingsPatches.length === 1);
  const narrow = await page.$eval('.otv-vc-root', el => (el as HTMLElement).offsetWidth);
  const clamped = { x: 800 - narrow / 2 - 12, y: 538 };
  assert.ok(wide!.x > clamped.x && wide!.y > clamped.y);
  assert.deepEqual(await patches(), [{ patch: { openSkydivePosition: clamped }, migrated: true }]);
  assert.deepEqual(await position(), clamped);
  await page.setViewport({ width: 1280, height: 800 });

  // A drag the server did not confirm is retried on the next launch of this origin.
  await relaunch(4178, { openSkydivePosition: { x: 300, y: 200 } }, { patch: 'down' });
  const before = (await (await page.$('.otv-sk-mini-orb'))!.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + 260, before.y + 180, { steps: 6 });
  await page.waitForFunction(() => (document.querySelector('.otv-vc-root') as HTMLElement).style.left !== '300px');
  await page.mouse.up();
  await page.waitForFunction(() => window.settingsPatches.length === 1);
  const unsaved = (await patches())[0].patch.openSkydivePosition;
  await relaunch(4178, { openSkydivePosition: { x: 300, y: 200 } });
  await saved(1);
  assert.deepEqual(await patches(), [{ patch: { openSkydivePosition: unsaved }, migrated: false }]);
  assert.deepEqual(await position(), unsaved);
  await relaunch(4178, { openSkydivePosition: unsaved });
  assert.deepEqual(await patches(), []);

  // A 200 that did not store the move (unreadable config) keeps it for a retry.
  const drag = async (dx: number, dy: number) => {
    const from = (await (await page.$('.otv-sk-mini-orb'))!.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
    await new Promise(resolve => setTimeout(resolve, 100));
    await page.mouse.up();
    await saved(1);
    return (await patches())[0].patch.openSkydivePosition;
  };
  await relaunch(4179, { openSkydivePosition: { x: 300, y: 200 } }, { patch: 'ignored' });
  const ignored = await drag(200, 150);
  await relaunch(4179, { openSkydivePosition: { x: 300, y: 200 } });
  await saved(1);
  assert.deepEqual(await patches(), [{ patch: { openSkydivePosition: ignored }, migrated: false }]);

  // An unconfirmed move never undoes a newer one made on another port.
  await relaunch(4180, { openSkydivePosition: { x: 300, y: 200 } }, { patch: 'down' });
  await drag(220, 120);
  await relaunch(4180, { openSkydivePosition: { x: 640, y: 320 } });
  await placed();
  assert.deepEqual(await position(), { x: 640, y: 320 });
  assert.deepEqual(await patches(), []);
  await relaunch(4180, { openSkydivePosition: { x: 300, y: 200 } });
  assert.deepEqual(await patches(), []);

  // Unreadable settings never trigger a backfill.
  await relaunch(80, {}, { down: true });
  assert.deepEqual(await patches(), []);
  assert.deepEqual(await position(), dragged);
  assert.deepEqual(errors, []);
});
