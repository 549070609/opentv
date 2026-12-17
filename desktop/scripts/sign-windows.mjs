import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const defaultTsaUrls = 'http://time.certum.pl,http://timestamp.digicert.com,http://timestamp.sectigo.com';

function timestampUrls(value) {
  const urls = (value?.trim() || defaultTsaUrls).split(',').map(url => url.trim());
  for (const url of urls) {
    const parsed = URL.parse(url);
    if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new Error('WINDOWS_TIMESTAMP_URLS must contain comma-separated HTTP(S) URLs without credentials.');
    }
  }
  return urls;
}

export function windowsSigning(env, run = spawnSync, wait = delay) {
  const { CERTUM_EMAIL, CERTUM_OTP, SSIGN_SESSION, SSIGN_PATH, SIGNTOOL_PATH } = env;
  // Read credentials before loading electron-builder. Only ssign should inherit them.
  delete env.CERTUM_EMAIL;
  delete env.CERTUM_OTP;
  delete env.SSIGN_SESSION;
  if (env.RUNNER_ENVIRONMENT !== 'github-hosted' || env.RUNNER_OS !== 'Windows') {
    throw new Error('Certum signing requires an ephemeral GitHub-hosted Windows runner.');
  }
  if (!CERTUM_EMAIL?.trim() || !CERTUM_OTP?.trim() || env.CERTUM_TOKEN) {
    throw new Error('Set CERTUM_EMAIL and CERTUM_OTP in windows-signing. Do not set CERTUM_TOKEN.');
  }
  if (![SSIGN_PATH, SIGNTOOL_PATH, env.RUNNER_TEMP].every(path => path && isAbsolute(path)) ||
      !/^opentv-signing-[a-f0-9]{32}$/.test(SSIGN_SESSION)) {
    throw new Error('Missing Windows signing tools or private session directory.');
  }

  const urls = timestampUrls(env.WINDOWS_TIMESTAMP_URLS);
  const vendors = {};
  async function sign({ path, hash }) {
    if (hash !== 'sha256') throw new Error('Only SHA-256 Windows signing is supported.');
    // NSIS stages its optional elevation helper outside win-unpacked.
    const file = basename(path) === 'elevate.exe' ? 'resources/elevate.exe'
      : relative(resolve('release/win-unpacked'), path).split(sep).join('/');
    const vendor = !isAbsolute(file) && !file.startsWith('../') &&
      !/^(OpenTV\.exe|Uninstall OpenTV\.exe|resources\/app-server\/(media\/(ffmpeg|ffprobe)|connector\/vela)\.exe)$/i.test(file);
    if (vendor && run(SIGNTOOL_PATH, ['verify', '/pa', '/all', path], { stdio: 'ignore' }).status === 0) {
      console.log(`Preserving trusted vendor signature on ${file}`);
      vendors[file] = createHash('sha256').update(readFileSync(path)).digest('hex');
      return;
    }

    // Sign once. An empty timestamp URL disables ssign's built-in TSA so a
    // timestamp outage never replays a login or requests another cloud signature.
    const dir = mkdtempSync(join(dirname(path), '.sign-'));
    try {
      const signed = join(dir, 'signed' + extname(path));
      const stamped = join(dir, 'stamped' + extname(path));
      copyFileSync(path, signed);
      const result = run(SSIGN_PATH, ['--timestamp-url=', '--name', 'OpenDesign TV', signed], {
        env: { ...env, CERTUM_EMAIL, CERTUM_OTP, XDG_RUNTIME_DIR: join(env.RUNNER_TEMP, SSIGN_SESSION) },
        stdio: 'ignore', timeout: 180_000,
      });
      if (result.status !== 0) {
        throw new Error(`Certum login or signing failed for ${basename(path)} (ssign exit ${result.status}).`);
      }

      const options = { env, stdio: 'ignore', timeout: 60_000 };
      for (let attempt = 0; attempt < 4; attempt++) {
        if (attempt) await wait(1000 * 2 ** (attempt - 1));
        const url = urls[attempt % urls.length];
        copyFileSync(signed, stamped);
        if (run(SIGNTOOL_PATH, ['timestamp', '/tr', url, '/td', 'SHA256', stamped], options).status !== 0) continue;
        // /tw reports missing timestamps as warnings (exit 2). Require success.
        if (run(SIGNTOOL_PATH, ['verify', '/pa', '/all', '/tw', stamped], options).status !== 0) continue;
        renameSync(stamped, path);
        return;
      }
      throw new Error(`Timestamping or verification failed for ${basename(path)} after 4 attempts.`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return {
    vendors,
    config: {
      forceCodeSigning: true,
      win: {
        // electron-builder signs .exe by default, including extraResources and NSIS helpers.
        signExts: ['.dll', '.DLL', '.EXE'],
        signtoolOptions: { signingHashAlgorithms: ['sha256'], sign },
      },
    },
  };
}

if (import.meta.main) {
  const { config, vendors } = windowsSigning(process.env);
  const { build } = await import('electron-builder');
  await build({ win: ['nsis'], x64: true, publish: 'never', config });
  writeFileSync(join(process.env.RUNNER_TEMP, 'opentv-vendors.json'), JSON.stringify(vendors));
}
