import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderTestInstaller } from '../scripts/release/r2.ts';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { parse } from 'yaml';

const read = (path: string) => readFileSync(path, 'utf8');
const workflows = '.github/workflows/';

const ephemeralPackage = /\b(?:npx(?:[ \t]+[^\s;&|]+)*?[ \t]+(?:--yes|-y)\b|npm(?:[ \t]+(?:--prefix(?:=|[ \t]+)|-C[ \t]+)(?:"[^"\r\n]+"|'[^'\r\n]+'|[^\s;&|]+))?[ \t]+exec\b)/;

test('workflow guard rejects ad hoc packages and allows locked local tools', () => {
  for (const command of ['npx --yes cli', 'run && npx -y cli', 'npm exec -- cli', 'npm --prefix desktop exec cli']) {
    assert.match(command, ephemeralPackage);
  }
  assert.doesNotMatch('npx --no-install odui-lint', ephemeralPackage);
});

test('package guards respect shell command boundaries and npm directory flags', () => {
  for (const separator of ['\n', ';', '&&', '||', '|']) {
    assert.doesNotMatch('npx --no-install odui-lint ' + separator + ' apt-get install -y curl', ephemeralPackage);
  }
  for (const prefix of ['--prefix=desktop', '--prefix "Open TV"', "-C 'Open TV'", '-C desktop']) {
    assert.match('npm ' + prefix + ' exec cli', ephemeralPackage);
  }
});

test('workflows use ephemeral checkout credentials and skip dependency lifecycle scripts', () => {
  for (const file of readdirSync(workflows).filter(name => name.endsWith('.yml'))) {
    const workflow = parse(read(workflows + file));
    for (const job of Object.values<{ steps?: { uses?: string; run?: string; with?: Record<string, unknown> }[] }>(workflow.jobs)) {
      for (const step of job.steps ?? []) {
        if (step.uses?.startsWith('actions/checkout@')) {
          assert.equal(step.with?.['persist-credentials'], false, file);
          assert.equal(step.with?.token, undefined, file);
        }
        assert.doesNotMatch(step.run?.replace(/\\\r?\n/g, ' ') ?? '', ephemeralPackage, file);
        for (const line of step.run?.split('\n') ?? []) {
          if (/^\s*npm (?:--prefix \S+ )?(?:ci|install)\b/.test(line)) assert.match(line, /--ignore-scripts\b/, file);
        }
      }
    }
  }
});

test('Sentry symbols use the verified Linux CLI on main for both release channels', t => {
  const { steps } = parse(read(workflows + 'desktop-release.yml')).jobs.release;
  const upload = steps.find((step: { name?: string }) => step.name === 'Upload desktop sourcemaps to Sentry');
  function enabled(prerelease: boolean, dry_run = false, main = 'true', ref = 'refs/heads/main', dsn = 'configured') {
    return runInNewContext(upload.if, { inputs: { prerelease, dry_run }, github: { ref },
      vars: { OPENTV_SENTRY_DSN: dsn }, steps: { prepare: { outputs: { main_candidate: main } } } });
  }
  assert.equal(enabled(false), true);
  assert.equal(enabled(true), true);
  assert.equal(enabled(true, true), false);
  assert.equal(enabled(true, false, 'false'), false);
  assert.equal(enabled(true, false, 'true', 'refs/heads/other'), false);
  assert.equal(enabled(false, false, 'true', 'refs/heads/main', ''), false);
  assert.match(upload.run, /https:\/\/github\.com\/getsentry\/sentry-cli\/releases\/download\/2\.58\.6\/sentry-cli-Linux-x86_64/);
  assert.match(upload.run, /36b689311b399d9332950d84f4299aee682d2d290a770a77372b30a74f7e7add/);
  assert.match(upload.run, /curl .*--connect-timeout 15 --max-time 120\b/);
  const unconfigured = spawnSync('bash', ['-e', '-c', 'curl() { exit 1; }\n' + upload.run], {
    encoding: 'utf8', env: {},
  });
  assert.equal(unconfigured.status, 0);
  assert.match(unconfigured.stdout, /::warning::Desktop symbol upload is not configured/);
  const dir = mkdtempSync(join(tmpdir(), 'desktop symbols-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const symbols = join(dir, 'candidates', 'desktop-symbols-Windows-x64');
  mkdirSync(symbols, { recursive: true });
  writeFileSync(join(symbols, 'main.mjs.map'), '{}');
  const stub = `curl() { printf '#!/bin/bash\\necho executed "$@"\\n' > "$RUNNER_TEMP/sentry-cli"; }`;
  for (const verified of [false, true]) {
    const script = [stub, verified ? 'sha256sum() { cat >/dev/null; }' : '', upload.run].join('\n');
    const result = spawnSync('bash', ['-eo', 'pipefail', '-c', script], {
      encoding: 'utf8', env: { RUNNER_TEMP: dir, RELEASE_TAG: 'v0.1.4-test.2',
        SENTRY_AUTH_TOKEN: 'fixture', SENTRY_ORG: 'fixture', SENTRY_PROJECT: 'fixture' },
    });
    if (verified) {
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /executed sourcemaps upload --release opendesign-tv-desktop@0\.1\.4-test\.2/);
      assert.ok(result.stdout.includes(symbols));
    } else {
      assert.notEqual(result.status, 0);
      assert.doesNotMatch(result.stdout, /executed/);
    }
  }
});

test('template staging and publication use the same Node 24 runtime', () => {
  for (const file of ['deploy-templates-dev.yml', 'publish-template-catalog.yml']) {
    const { jobs } = parse(read(workflows + file));
    const job = jobs.stage ?? jobs['publish-bundles'];
    const setup = job.steps.find((step: { uses?: string }) => step.uses?.startsWith('actions/setup-node@'));
    assert.equal(String(setup.with['node-version']), '24', file);
  }
});

test('weekly Dependabot checks cover all npm projects with grouped updates and a cooldown', () => {
  const { updates } = parse(read('.github/dependabot.yml'));
  const npm = updates.find((update: Record<string, string>) => update['package-ecosystem'] === 'npm');
  assert.deepEqual(npm.directories.sort(), ['/', '/desktop', '/integrations/dsh', '/packages/opentv']);
  assert.equal(npm.schedule.interval, 'weekly');
  assert.ok(npm['open-pull-requests-limit'] > 0);
  assert.ok(npm.cooldown['default-days'] >= 5);
  assert.ok(npm.groups['electron-stack']);
});

test('macOS installer pins both identities before removing quarantine', () => {
  const script = read('scripts/release/install-test-mac.sh');
  assert.ok(script.indexOf('case "$BUNDLE_ID"') > script.indexOf('CFBundleIdentifier'));
  assert.ok(script.indexOf('DEV_ID_REQUIREMENT=') > script.indexOf('case "$BUNDLE_ID"'));
  assert.match(script, /certificate leaf\[subject\.OU\] = "[^"]+"/);
  const check = script.indexOf('codesign --verify --deep --strict -R="$DEV_ID_REQUIREMENT"');
  assert.ok(check > 0 && check < script.indexOf('xattr -dr'));
});

test('release preflight rejects self-hosted substitutes before checkout or signing', () => {
  const { jobs } = parse(read(workflows + 'desktop-candidate.yml'));
  const guard = jobs.release_package.steps[0];
  assert.equal(guard.id, 'attest_runner');
  assert.equal(guard.if, "needs.validate.outputs.attest == 'true'");
  assert.equal(guard.shell, 'bash');
  assert.equal(guard['continue-on-error'], undefined);
  const blacksmith = 'blacksmith-6vcpu-macos-15';
  const mac = { runner: 'macos-15', host: blacksmith, arch: 'arm64' };
  const runner = { environment: 'self-hosted', name: blacksmith + '-example', os: 'macOS', arch: 'ARM64' };
  function check(matrix: object, override: Partial<typeof runner> = {}) {
    const approved = runInNewContext(guard.env.APPROVED.slice(3, -2), {
      matrix, runner: { ...runner, ...override },
      startsWith: (value: string, prefix: string) => value.startsWith(prefix),
    });
    return spawnSync('bash', ['-eo', 'pipefail', '-c', guard.run], {
      env: { ...process.env, APPROVED: String(approved) },
    }).status;
  }
  for (const host of ['macos-15', 'macos-26', 'macos-15-intel', 'windows-2025', 'ubuntu-24.04']) {
    const matrix = ['macos-15', 'macos-26'].includes(host)
      ? { ...mac, host, runner: host } : { runner: host, arch: 'x64' };
    assert.equal(check(matrix, { environment: 'github-hosted' }), 0, host);
    assert.equal(check(matrix), 1, host);
    assert.equal(check(matrix, { environment: '' }), 1, host);
  }
  assert.equal(check(mac), 0);
  assert.equal(check(mac, { name: 'unrelated-runner' }), 1);
  assert.equal(check(mac, { os: 'Linux' }), 1);
  assert.equal(check(mac, { arch: 'X64' }), 1);
  assert.equal(check({ ...mac, arch: 'x64' }), 1);
  assert.equal(check({ ...mac, host: blacksmith + '-other' }), 1);
  assert.equal(check({ ...mac, host: 'opentv-macos-arm64' }), 1);
});

test('only trusted release packaging has OIDC and attests the verified files before upload', () => {
  const { jobs } = parse(read(workflows + 'desktop-candidate.yml'));
  const trusted = jobs.release_package;
  assert.equal(trusted.permissions['id-token'], 'write');
  assert.equal(trusted.permissions.attestations, 'write');
  assert.equal(jobs.package.permissions?.['id-token'], undefined);
  assert.match(trusted.if, /needs.validate.outputs.attest == 'true'/);
  const steps = trusted.steps;
  const signing = steps.find((step: { name?: string }) => step.name === 'Check Windows signing configuration');
  assert.equal(signing.if, "runner.os == 'Windows'");
  assert.match(signing.run, /RUNNER_ENVIRONMENT -ne 'github-hosted'/);
  const indexes = steps.flatMap((step: { uses?: string }, i: number) => step.uses?.startsWith('actions/attest@') ? [i] : []);
  assert.equal(indexes.length, 2);
  const index = (name: string) => steps.findIndex((step: { name?: string }) => step.name === name);
  assert.ok(index('Verify candidate files and update metadata') < indexes[0]);
  assert.ok(indexes[1] < index('Upload candidates and update metadata'));
  for (const i of indexes) {
    assert.match(steps[i].uses, /^actions\/attest@[0-9a-f]{40}$/);
    assert.equal(steps[i].if, "needs.validate.outputs.attest == 'true' && steps.attest_runner.outcome == 'success'");
    for (const ext of ['.dmg', '.zip', '-setup.exe', '.AppImage']) assert.ok(steps[i].with['subject-path'].includes(ext));
  }
  assert.match(steps[indexes[0]].with['subject-path'], /\.cdx\.json/);
  assert.ok(steps[indexes[1]].with['sbom-path']);
});

test('release verification pins both the signing workflow and source ref for all three checks', () => {
  const guide = read('docs/releasing-desktop.md');
  assert.ok(!guide.includes('--deny-self-hosted-runners'));
  assert.match(guide, /^repo=nexu-io\/opentv$/m);
  const commands = guide.split('\n').filter(line => line.startsWith('gh attestation verify '));
  assert.equal(commands.length, 3);
  for (const command of commands) {
    assert.ok(command.includes('--signer-workflow "$repo/.github/workflows/desktop-candidate.yml"'));
    assert.ok(command.includes('--source-ref refs/heads/main'));
  }
  assert.ok(commands.some(command => command.includes('--predicate-type https://cyclonedx.org/bom')));
});

test('CycloneDX inventory includes both npm locks and all verified media source digests', async () => {
  const { desktopSbom } = await import('../scripts/release/sbom.ts');
  const lines = Array.from(read('desktop/scripts/media.sh').matchAll(/^fetch (\S+) ([\da-f]{64}) /gm),
    ([, file, digest]) => `${digest}  ${file}  https://example.invalid/${file}`);
  const bom = desktopSbom('.', lines.join('\n'), 'linux-x64');
  assert.equal(bom.bomFormat, 'CycloneDX');
  // actions/attest needs all three fields to recognize a CycloneDX predicate.
  assert.ok(bom.specVersion);
  assert.match(bom.serialNumber, /^urn:uuid:[0-9a-f-]{36}$/);
  assert.equal(bom.metadata.component.version, JSON.parse(read('desktop/package.json')).version);
  const refs = new Set(bom.components.map(c => c['bom-ref']));
  assert.equal(refs.size, bom.components.length);
  for (const name of ['electron', 'hono', 'ffmpeg', 'openh264', 'zlib']) {
    const pkg = bom.components.find(c => c.name === name);
    assert.ok(pkg?.version && pkg.hashes[0]?.content);
  }
  assert.doesNotMatch(JSON.stringify(bom), /https?:\/\//);
  const changed = lines.join('\n').replace(/^[\da-f]{64}/, '0'.repeat(64));
  assert.throws(() => desktopSbom('.', changed, 'linux-x64'), /differs from build pin/);
  assert.throws(() => desktopSbom('.', lines.slice(1).join('\n'), 'linux-x64'), /Missing media/);
  assert.throws(() => desktopSbom('.', lines.concat(lines).join('\n'), 'linux-x64'), /Unexpected media/);
});

test('SBOM generation rejects a stale desktop lockfile before attestation', async t => {
  const { desktopSbom } = await import('../scripts/release/sbom.ts');
  const dir = mkdtempSync(join(tmpdir(), 'opentv-sbom-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'desktop'));
  writeFileSync(join(dir, 'desktop/package.json'), JSON.stringify({ version: '1.2.3' }));
  for (const [top, root] of [['1.2.2', '1.2.3'], ['1.2.3', '1.2.2']]) {
    writeFileSync(join(dir, 'desktop/package-lock.json'), JSON.stringify({
      version: top, packages: { '': { version: root } },
    }));
    assert.throws(() => desktopSbom(dir, '', 'darwin-arm64'), /Desktop version mismatch/);
  }
});

test('rendered installer validates the bundle and signature before removing quarantine, even with URL overrides', {
  skip: process.platform === 'win32',
}, t => {
  for (const id of [undefined, '', 'ABCDE', 'ABCDE"1234']) assert.throws(() => renderTestInstaller(id), /APPLE_TEAM_ID/);
  const dir = mkdtempSync(join(tmpdir(), 'opentv-installer-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = renderTestInstaller('ABCD123456');
  const mocks = `
    uname() { echo Darwin; }
    curl() { echo "$*"; }
    osascript() { printf '0.1.3\\tOpenDesign-TV-0.1.3-mac-arm64.zip\\thttps://qa.example.invalid/test.zip\\t%064d\\n' 0; }
    shasum() { printf '%064d  archive\\n' 0; }
    ditto() { mkdir -p "$3/OpenDesign TV.app"; }
    plutil() { [[ "$2" == CFBundleIdentifier ]] && echo "$PLIST_ID"; }
    codesign() { echo "$*"; return "$SIGNATURE_STATUS"; }
    xattr() { echo "$*"; }
  `;
  function install(id: string, signatureStatus = 0) {
    return spawnSync('bash', ['-s', '--', '--latest-url', 'https://qa.example.invalid/latest.json',
      '--mirror', '--arch', 'arm64', '--install-dir', dir, '--no-launch'], {
      input: mocks + script, encoding: 'utf8',
      env: {
        PATH: process.env.PATH, TMPDIR: dir, APPLE_TEAM_ID: 'ZZZZ999999',
        OPENTV_TEST_MIRROR_URL: 'https://mirror.example.invalid/test/',
        PLIST_ID: id, SIGNATURE_STATUS: String(signatureStatus),
      },
    });
  }
  for (const id of ['', 'io.opentv.desktop.other', 'io.opentv.desktop" or true']) {
    const result = install(id);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Unexpected application identifier/);
    assert.doesNotMatch(result.stdout, /--verify|com\.apple\.quarantine/);
  }
  for (const id of ['io.opentv.desktop.candidate', 'io.opentv.desktop']) {
    const rejected = install(id, 42);
    assert.equal(rejected.status, 42, rejected.stderr);
    assert.ok(rejected.stdout.includes('https://mirror.example.invalid/test/0.1.3/OpenDesign-TV-0.1.3-mac-arm64.zip'));
    assert.doesNotMatch(rejected.stdout, /ZZZZ999999|com\.apple\.quarantine/);
    assert.deepEqual(readdirSync(dir), []);
  }
  for (const [id, name] of [
    ['io.opentv.desktop.candidate', 'OpenDesign TV Candidate.app'], ['io.opentv.desktop', 'OpenDesign TV.app'],
  ]) {
    const result = install(id);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.includes('--verify --deep --strict -R=identifier "' + id + '" and anchor apple generic'));
    assert.match(result.stdout, /certificate leaf\[subject\.OU\] = "ABCD123456"/);
    assert.ok(result.stdout.indexOf('com.apple.quarantine') > result.stdout.indexOf('--verify'));
    assert.ok(readdirSync(dir).includes(name));
  }
});
