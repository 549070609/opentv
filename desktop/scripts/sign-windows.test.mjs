import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { Arch, Packager, WinPackager } from 'electron-builder';
import { getAppUpdatePublishConfiguration } from 'app-builder-lib/out/publish/PublishManager.js';
import { serializeToYaml } from 'builder-util';
import { verifyWindowsPublisher } from './verify-windows-publisher.mjs';
import { windowsSigning } from './sign-windows.mjs';

function settings() {
  return {
    CERTUM_EMAIL: 'mock-account', CERTUM_OTP: 'mock-credential',
    SSIGN_PATH: resolve('mock-ssign'), SIGNTOOL_PATH: resolve('mock-verifier'),
    RUNNER_ENVIRONMENT: 'github-hosted', RUNNER_OS: 'Windows', RUNNER_TEMP: tmpdir(),
    SSIGN_SESSION: 'opentv-signing-' + 'a'.repeat(32),
  };
}

function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), '签名 test '));
  const cwd = process.cwd();
  t.after(() => { process.chdir(cwd); rmSync(dir, { recursive: true, force: true }); });
  process.chdir(dir);
}

test('signed packaging requires credentials, a dedicated cache and both tools', () => {
  for (const key of Object.keys(settings())) {
    assert.throws(() => windowsSigning({ ...settings(), [key]: '' }), /windows-signing|signing tools|GitHub-hosted/);
  }
  assert.throws(() => windowsSigning({ ...settings(), CERTUM_TOKEN: 'conflict' }), /CERTUM_TOKEN/);
  assert.throws(() => windowsSigning({ ...settings(), RUNNER_ENVIRONMENT: 'self-hosted' }), /GitHub-hosted/);
  assert.throws(() => windowsSigning({ ...settings(), SSIGN_SESSION: '../release' }), /private session/);
});

test('the signed config extends the desktop config and passes credentials only to ssign', async t => {
  const env = settings();
  const session = join(env.RUNNER_TEMP, env.SSIGN_SESSION);
  const calls = [];
  const { config } = windowsSigning(env, (tool, args, options) => {
    calls.push({ tool, args, options });
    return { status: 0 };
  });
  assert.ok(!env.CERTUM_EMAIL && !env.CERTUM_OTP && !env.SSIGN_SESSION && !env.XDG_RUNTIME_DIR);
  const packager = new Packager({ projectDir: resolve(import.meta.dirname, '..'), config });
  await packager.validateConfig();
  assert.equal(packager.config.afterPack, 'scripts/smoke-sidecar.cjs');
  assert.equal(packager.config.forceCodeSigning, true);
  assert.ok(packager.config.win.signExts.includes('.dll'));
  const win = new WinPackager(packager);
  const update = await getAppUpdatePublishConfiguration(win, null, Arch.x64, false);
  assert.deepEqual(update.publisherName, ['上海智启心源人工智能科技有限公司']);
  verifyWindowsPublisher(serializeToYaml(update), win.appInfo.companyName);
  const { sign, signingHashAlgorithms } = packager.config.win.signtoolOptions;
  assert.deepEqual(signingHashAlgorithms, ['sha256']);
  const files = ['win-unpacked/OpenTV.exe', 'win-unpacked/resources/app-server/media/ffmpeg.exe',
    'win-unpacked/resources/app-server/media/ffprobe.exe', 'win-unpacked/resources/app-server/connector/vela.exe',
    'OpenTV-setup.__uninstaller.exe', 'OpenTV-setup.exe'];
  workspace(t);
  for (const file of files) {
    const path = resolve('release', file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, 'original');
    await sign({ path, hash: 'sha256' });
    const [{ tool, args, options }, timestamp, verify] = calls.slice(-3);
    assert.equal(tool, env.SSIGN_PATH);
    assert.notEqual(args.at(-1), path);
    assert.deepEqual(args, ['--timestamp-url=', '--name', win.appInfo.productName, args.at(-1)]);
    const copy = timestamp.args.at(-1);
    assert.notEqual(copy, path);
    assert.notEqual(copy, args.at(-1));
    assert.deepEqual(timestamp.args, ['timestamp', '/tr', 'http://time.certum.pl', '/td', 'SHA256', copy]);
    assert.deepEqual(verify.args, ['verify', '/pa', '/all', '/tw', copy]);
    for (const call of [timestamp, verify]) {
      assert.equal(call.tool, env.SIGNTOOL_PATH);
      assert.ok(!call.options.env.CERTUM_EMAIL && !call.options.env.CERTUM_OTP);
      assert.equal(call.options.stdio, 'ignore');
    }
    assert.ok(options.env.CERTUM_EMAIL && options.env.CERTUM_OTP);
    assert.equal(options.env.XDG_RUNTIME_DIR, session);
    assert.equal(options.stdio, 'ignore');
  }
  assert.equal(calls.length, 3 * files.length);
});

test('trusted vendor files are preserved, unsigned DLLs are signed and failures are sanitized', async t => {
  workspace(t);
  const env = settings();
  const calls = [];
  const { config, vendors } = windowsSigning(env, (tool, args) => {
    calls.push(tool);
    if (tool === env.SIGNTOOL_PATH) return { status: args.at(-1).endsWith('dxil.dll') ? 0 : 1 };
    writeFileSync(args.at(-1), 'partial');
    return { status: 1, stderr: 'private response' };
  });
  const { sign } = config.win.signtoolOptions;
  const path = resolve('release/win-unpacked/dxil.dll');
  mkdirSync(resolve('release/win-unpacked'), { recursive: true });
  writeFileSync(path, 'vendor');
  await sign({ path, hash: 'sha256' });
  assert.equal(vendors['dxil.dll'], createHash('sha256').update('vendor').digest('hex'));
  assert.deepEqual(calls, [env.SIGNTOOL_PATH]);
  const dll = resolve('release/win-unpacked/ffmpeg.dll');
  writeFileSync(dll, 'unsigned');
  await assert.rejects(async () => sign({ path: dll, hash: 'sha256' }),
    e => e.message.includes('ssign exit 1') && !e.message.includes('private response'));
  assert.deepEqual(calls, [env.SIGNTOOL_PATH, env.SIGNTOOL_PATH, env.SSIGN_PATH]);
  assert.equal(readFileSync(dll, 'utf8'), 'unsigned');
});

test('installer verification rejects missing, empty, different or extra update publishers', () => {
  const signer = '上海智启心源人工智能科技有限公司';
  for (const publisherName of [undefined, null, '', [], [''], ['Other'], [signer, 'Other']]) {
    assert.throws(() => verifyWindowsPublisher(serializeToYaml({ publisherName }), signer), /publisherName/);
  }
  assert.throws(() => verifyWindowsPublisher(serializeToYaml({ publisherName: [''] }), ''), /signer name/);
});

for (const exhausted of [false, true]) {
  test(`timestamp retries use clean signed copies and ${exhausted ? 'keep the original on exhaustion' : 'publish only verified bytes'}`, async t => {
    workspace(t);
    const path = resolve('安装 包.exe');
    writeFileSync(path, 'original');
    const env = { ...settings(), HTTPS_PROXY: 'http://proxy.invalid:1234' };
    const delays = [], urls = [];
    let signatures = 0;
    const { config } = windowsSigning(env, (tool, args, options) => {
      const target = args.at(-1);
      assert.equal(readFileSync(path, 'utf8'), 'original');
      assert.equal(options.env.HTTPS_PROXY, env.HTTPS_PROXY);
      if (tool === env.SSIGN_PATH) {
        signatures++;
        writeFileSync(target, 'signed');
      } else if (args[0] === 'timestamp') {
        assert.equal(readFileSync(target, 'utf8'), 'signed');
        urls.push(args[2]);
        writeFileSync(target, 'stamped');
        if (urls.length === 1) return { status: null, stderr: 'private timeout' };
        if (urls.length === 2) return { status: 1, stderr: 'private failure' };
      } else if (urls.length === 3 || exhausted) {
        return { status: 2, stderr: 'private warning' };
      }
      return { status: 0 };
    }, ms => delays.push(ms));
    const result = config.win.signtoolOptions.sign({ path, hash: 'sha256' });
    if (exhausted) await assert.rejects(result, { message: 'Timestamping or verification failed for 安装 包.exe after 4 attempts.' });
    else await result;
    assert.equal(signatures, 1);
    assert.deepEqual(delays, [1000, 2000, 4000]);
    assert.deepEqual(urls, ['http://time.certum.pl', 'http://timestamp.digicert.com', 'http://timestamp.sectigo.com', 'http://time.certum.pl']);
    assert.equal(readFileSync(path, 'utf8'), exhausted ? 'original' : 'stamped');
    assert.deepEqual(readdirSync('.'), ['安装 包.exe']);
  });
}

test('custom TSA endpoints support enterprise paths and cannot silently disable timestamps', async t => {
  workspace(t);
  for (const value of ['file:///tmp', 'http://user:pass@tsa.invalid', 'https://ok.invalid,broken', ',']) {
    assert.throws(() => windowsSigning({ ...settings(), WINDOWS_TIMESTAMP_URLS: value }), /WINDOWS_TIMESTAMP_URLS/);
  }
  const urls = [];
  const env = { ...settings(), WINDOWS_TIMESTAMP_URLS: 'https://tsa.invalid/rfc3161, http://backup.invalid:8080' };
  const { config } = windowsSigning(env, (_, args) => {
    if (args[0] === 'timestamp' && urls.push(args[2]) === 1) return { status: 1 };
    return { status: 0 };
  }, () => {});
  const path = resolve('installer.exe');
  writeFileSync(path, 'original');
  await config.win.signtoolOptions.sign({ path, hash: 'sha256' });
  assert.deepEqual(urls, ['https://tsa.invalid/rfc3161', 'http://backup.invalid:8080']);
});
