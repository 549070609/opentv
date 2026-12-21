import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import type { Page } from 'puppeteer-core';
import { getAccountStatus } from '../../server/providers/opendesign.ts';

type LoginBrowser = (t: TestContext) => Promise<{ page: Page; url: string; home: string } | undefined>;

export function registerLoginTests(loginBrowser: LoginBrowser) {
  test('OPEND-7633: rapid clicks across standalone sign-in buttons share the request and the wait', async t => {
    const fixture = await loginBrowser(t);
    if (!fixture) return;
    const { page, url } = fixture;
    const release = Promise.withResolvers<void>();
    let requests = 0;
    await page.setRequestInterception(true);
    page.on('request', async request => {
      if (request.url().endsWith('/api/account/login')) {
        requests++;
        await release.promise;
      }
      await request.continue();
    });
    await page.goto(url);
    const button = '[data-testid="sidebar-quick-signin-btn"]';
    const busy = ':disabled[aria-busy="true"]';
    await page.waitForSelector(button);
    try {
      await page.$eval(button, el => {
        (el as HTMLButtonElement).click();
        (el as HTMLButtonElement).click();
      });
      await page.waitForSelector('[data-testid="login-notice"][data-state="starting"]');
      assert.ok(await page.$(button + busy));
    } finally {
      release.resolve();
    }
    await page.waitForSelector('[data-testid="login-manual"]');
    await page.click(button);
    await page.click('[data-testid="sidebar-user-btn"]');
    await page.waitForSelector('[data-testid="sidebar-menu-signin-btn"]');
    assert.ok(await page.$('[data-testid="sidebar-menu-signin-btn"]' + busy));
    assert.ok(await page.$(button + busy));
    assert.equal(requests, 1);
    await page.keyboard.press('Escape');
    await page.click('[data-testid="login-cancel"]');
    await page.waitForSelector(button + ':enabled');
  });

  test('OPEND-7633: copying the validated link keeps the original browser authorization active', async t => {
    const fixture = await loginBrowser(t);
    if (!fixture) return;
    const { page, url } = fixture;
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
        if (document.documentElement.dataset.copied) throw new Error('Clipboard unavailable');
        document.documentElement.dataset.copied = text;
      } } });
    });
    await page.goto(url);
    const started = page.waitForResponse(r => r.url().endsWith('/api/account/login'));
    await page.locator('[data-testid="sidebar-quick-signin-btn"]').click();
    const { account } = await (await started).json();
    await page.waitForSelector('[data-testid="login-manual"]');
    const copy = '[data-testid="login-copy"]';
    assert.ok(await page.$(copy));
    await page.click(copy);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.copied), account.authUrl);
    await page.click(copy);
    await page.waitForSelector('[data-testid="login-notice"] [role="alert"]');
    const reopened = await page.$eval('[data-testid="login-manual"]', el => {
      const link = el as HTMLAnchorElement;
      link.addEventListener('click', event => event.preventDefault(), { once: true });
      link.click();
      return { href: link.href, target: link.target, rel: link.rel, label: link.textContent };
    });
    assert.equal(reopened.href, account.authUrl);
    assert.equal(reopened.target, '_blank');
    assert.equal(reopened.rel, 'noopener noreferrer');
    assert.match(reopened.label ?? '', /重新打开浏览器|Reopen browser/);
    assert.equal((await getAccountStatus(true)).loginId, account.loginId);
    await page.click('[data-testid="login-cancel"]');
    await page.waitForSelector('[data-state="cancelled"]');
    assert.equal(await page.$(copy), null);
  });

  test('OPEND-7633: device authorization creation failure explains retry and clears on the next attempt', async t => {
    const fixture = await loginBrowser(t);
    if (!fixture) return;
    const { page, url, home } = fixture;
    const bin = path.join(home, 'vela');
    const original = await readFile(bin);
    const frame = JSON.stringify({ schema_version: 1, auth_attempt_id: '$OPEN_DESIGN_AMR_AUTH_ATTEMPT_ID',
      stage: 'device_auth_create_result', result: 'failed', error_kind: 'network_error' });
    await writeFile(bin, `#!/bin/sh
[ "$1" = login ] || exit 1
printf 'OPEN_DESIGN_AMR_AUTH_STAGE\\t%s\\n' "${frame.replaceAll('"', '\\"')}"
exit 1
`);
    await page.goto(url);
    await page.locator('[data-testid="sidebar-quick-signin-btn"]').click();
    await page.waitForSelector('[data-testid="login-retry"]');
    assert.match(await page.$eval('[data-testid="login-notice"] [role="status"]', el => el.textContent ?? ''),
      /authorization link.*try again|授权链接.*重试/i);
    assert.equal((await getAccountStatus(true)).loginCreateFailed, true);
    await writeFile(bin, original);
    await page.click('[data-testid="login-retry"]');
    await page.waitForSelector('[data-testid="login-manual"]');
    assert.equal((await getAccountStatus(true)).loginCreateFailed, undefined);
    await page.click('[data-testid="login-cancel"]');
  });
}
