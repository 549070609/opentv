import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

export function nativeWindowTests(desktopFixture) {
  test('native window restores normal bounds and maximization across display changes and upgrades', async t => {
    const launch = opts => desktopFixture(t, 'win32', false, 'silent', {}, 'system', opts);
    const { window, home } = await launch({});
    assert.equal(window.options.width, 1440);
    window.bounds = { x: -1300, y: 30, width: 1200, height: 800 };
    window.maximize();
    window.close();
    const next = await launch({ previousHome: home, display: { x: -1500, y: 0, width: 1500, height: 950 } });
    for (const [key, value] of Object.entries(window.bounds)) assert.equal(next.window.options[key], value);
    assert.equal(next.window.isMaximized(), true);
    const smaller = await launch({ previousHome: home, display: { x: 0, y: 0, width: 1024, height: 720 } });
    assert.equal(smaller.window.options.x, 0);
    assert.equal(smaller.window.options.width, 1024);
    assert.equal(smaller.window.options.height, 720);
    await writeFile(path.join(home, 'appData', 'OpenTV', 'window-state.json'), '{');
    assert.equal((await launch({ previousHome: home })).window.options.width, 1440);
  });

  test('an approved Mac close clears application-wide Dock progress before destruction', async t => {
    const { window } = await desktopFixture(t, 'darwin', false, 'silent');
    window.setProgressBar(0.7);
    const closed = new Promise(resolve => window.once('closed', resolve));
    window.close();
    await closed;
    assert.equal(window.progress, -1);
  });

  test('a display reporting placeholder dimensions cannot collapse the window', async () => {
    const { restoreWindow } = await import('../src/windowState.ts');
    const { bounds } = restoreWindow('', { getPrimaryDisplay: () => ({ workArea: { width: 1, height: 1, x: 0, y: 0 } }) });
    assert.equal(bounds.width, 1440);
    assert.equal(bounds.height, 920);
  });

  test('native text menu leaves blank canvas alone and respects selection and edit flags', async t => {
    const { window, event: { sender } } = await desktopFixture(t, 'linux', false, 'silent');
    assert.equal(window.options.webPreferences.spellcheck, true);
    const show = props => sender.emit('context-menu', {}, { editFlags: { canCopy: true, canPaste: false }, ...props });
    show({});
    assert.equal(sender.popup, undefined);
    show({ selectionText: 'text' });
    assert.equal(sender.popup.length, 1);
    assert.equal(sender.popup[0].role, 'copy');
    show({ isEditable: true, misspelledWord: 'helo', dictionarySuggestions: ['hello'] });
    assert.equal(sender.popup.find(item => item.role === 'paste').enabled, false);
    sender.popup.find(item => item.label === 'hello').click();
    assert.equal(sender.replacement, 'hello');
  });

  test('native page zoom has keyboard commands separate from canvas shortcuts', async t => {
    const { menu, event: { sender } } = await desktopFixture(t, 'darwin', false, 'silent');
    assert.ok(sender.zoomLimits[1] >= 2);
    for (const role of ['zoomIn', 'zoomOut', 'resetZoom']) {
      assert.match(menu.flatMap(item => item.submenu ?? []).find(item => item.role === role).accelerator, /Alt/);
    }
  });

  test('the splash follows the native locale before the workspace loads', async t => {
    for (const [locale, text] of [['en-US', 'Starting…'], ['zh-CN', '正在启动…'], ['ja-JP', '起動中…'], ['ko-KR', '시작 중…']]) {
      const { splashes } = await desktopFixture(t, 'linux', false, 'silent', {}, locale);
      assert.ok(decodeURIComponent(splashes[0]).includes(text));
    }
  });

  test('a splash crash and interrupted navigation share a single fatal startup path', async t => {
    const splash = Promise.withResolvers();
    const f = await desktopFixture(t, 'linux', false, 'silent', {}, 'system', { splash });
    f.window.webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 1 });
    splash.reject(new Error('ERR_ABORTED'));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(f.navigations, []);
    assert.deepEqual(f.healthEvents.map(item => item.outcome), ['failure']);
    assert.deepEqual(f.actions, ['flush:1000', 'stop', 'quit']);
    assert.equal(f.dialogs.length, 1);
    assert.match(f.dialogs[0].detail, /Incident ID/);
  });
}
