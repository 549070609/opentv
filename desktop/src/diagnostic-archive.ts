import { BRAND } from '../../shared/brand.ts';
import { randomUUID } from 'node:crypto';
import type { ChildProcess } from 'node:child_process';
import type { NativeLocale } from './i18n.ts';
import exportText from './i18n/diagnostic-export.json' with { type: 'json' };
import { lstatSync } from 'node:fs';
import { open, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dumps, type gpuSnapshot } from './diagnostics.ts';
import { logFiles, maxBytes, redactDesktopText } from './logger.ts';

export function sidecarArchive(child: ChildProcess | null, client?: unknown): Promise<Buffer | undefined> {
  if (!child?.connected) return Promise.resolve(undefined);
  return new Promise(resolve => {
    const id = randomUUID();
    const timer = setTimeout(done, 3500);
    function done(data?: Buffer) {
      clearTimeout(timer);
      child!.off('message', receive);
      child!.off('exit', exited);
      resolve(data);
    }
    function exited() { done(); }
    function receive(value: unknown) {
      const reply = value as { type?: string; id?: string; data?: string };
      if (reply?.type !== 'archive' || reply.id !== id) return;
      done(typeof reply.data === 'string' && reply.data.length < 3_000_000 ? Buffer.from(reply.data, 'base64') : undefined);
    }
    child.on('message', receive);
    child.once('exit', exited);
    try { child.send({ type: 'diagnostics', id, client }, error => { if (error) done(); }); }
    catch { done(); }
  });
}

async function tail(file: string, limit: number) {
  if (!lstatSync(file).isFile()) throw new Error();
  const handle = await open(file, 'r');
  try {
    const { size } = await handle.stat();
    const data = Buffer.alloc(Math.min(size, limit));
    const { bytesRead } = await handle.read(data, 0, data.length, size - data.length);
    return data.subarray(0, bytesRead);
  } finally { await handle.close(); }
}

const serverFiles = ['health', 'settings', 'providers-redacted', 'agents', 'account-redacted', 'jobs', 'recent-events', 'client'];

export interface ArchiveOptions {
  shipIt?: string;
  logs: string; crashDumps: string; includeMemory: boolean; incidentId: string; channel: string;
  version: string; gpu?: ReturnType<typeof gpuSnapshot>; marker?: object; sidecar?: Buffer;
}

export async function createDesktopArchive(options: ArchiveOptions) {
  // ZIP support is only needed after the user chooses an export destination.
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const errors: string[] = [];
  if (options.sidecar) {
    try {
      const server = await JSZip.loadAsync(options.sidecar);
      for (const name of serverFiles) {
        const file = server.file(name + '.json');
        if (file) zip.file(file.name, await file.async('nodebuffer'));
      }
    } catch { errors.push('sidecar_archive_invalid'); }
  } else errors.push('sidecar_unavailable');
  for (const name of logFiles) {
    try {
      const data = await tail(path.join(options.logs, name), maxBytes);
      zip.file('logs/' + name, redactDesktopText(data.toString('utf8')));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') errors.push(name + '_unreadable');
    }
  }
  if (options.shipIt) {
    try {
      const data = await tail(options.shipIt, 64 * 1024);
      const { shipItSignals } = await import('./macInstall.ts');
      const signals = shipItSignals(data.toString('utf8'));
      if (signals.length) zip.file('logs/ShipIt_stderr.log', signals.slice(-256).join('\n'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') errors.push('shipit_unreadable');
    }
  }
  const crashes = dumps(options.crashDumps, errors);
  let remaining = 32 * 1024 * 1024;
  const inventory = [];
  for (const [index, dump] of crashes.entries()) {
    const name = 'crashes/' + (index + 1) + '.dmp';
    let included = false;
    if (options.includeMemory && dump.size <= remaining) {
      try {
        const data = await tail(dump.file, dump.size);
        if (data.toString('ascii', 0, 4) !== 'MDMP') throw new Error();
        zip.file(name, data, { compression: 'STORE' });
        remaining -= data.length;
        included = true;
      } catch { errors.push(name + '_unreadable'); }
    }
    inventory.push({ name, size: dump.size, timestamp: new Date(dump.time).toISOString(), included });
  }
  if (options.marker) zip.file('crash-marker.json', JSON.stringify(options.marker));
  zip.file('desktop-runtime.json', JSON.stringify({
    version: options.version, channel: options.channel, platform: process.platform, arch: process.arch,
    electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
    gpu: options.gpu, dumps: inventory, memory: process.memoryUsage(),
  }, null, 2));
  zip.file('manifest.json', JSON.stringify({
    incidentId: options.incidentId, generatedAt: new Date().toISOString(), errors,
    includesMemory: inventory.some(dump => dump.included),
  }, null, 2));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function saveDiagnostics(
  options: Omit<ArchiveOptions, 'includeMemory' | 'sidecar'>,
  ui: {
    locale: NativeLocale; cancel: string;
    destroyed: () => boolean;
    confirm: (options: {
      type: 'info'; message: string; detail: string; buttons: string[]; defaultId: number; cancelId: number;
    }) => Promise<{ response: number }>;
    save: (options: {
      defaultPath: string; filters: { name: string; extensions: string[] }[];
    }) => Promise<{ canceled: boolean; filePath?: string }>;
    archive: () => Promise<Buffer | undefined>;
  },
) {
  if (ui.destroyed()) return;
  let includeMemory = false;
  if (dumps(options.crashDumps).length) {
    const t = exportText[ui.locale];
    const choice = await ui.confirm({
      type: 'info', message: t.includeDumps, detail: t.dumpWarning,
      buttons: [t.redactedOnly, t.withDumps, ui.cancel], defaultId: 0, cancelId: 2,
    });
    if (ui.destroyed() || choice.response === 2) return;
    includeMemory = choice.response === 1;
  }
  const result = await ui.save({
    defaultPath: BRAND.artifactPrefix + '-' + options.incidentId + (includeMemory ? '-private' : '') + '.zip',
    filters: [{ name: 'ZIP', extensions: ['zip'] }],
  });
  if (result.canceled || !result.filePath) return;
  // fail-open: keep the local ZIP usable offline. Its manifest records sidecar_unavailable.
  const sidecar = await ui.archive().catch(() => undefined);
  const data = await createDesktopArchive({ ...options, includeMemory, sidecar });
  await writeFile(result.filePath, data, { mode: 0o600 });
}
