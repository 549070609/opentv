import { randomInt, randomUUID } from 'node:crypto';
import type { ChildProcess } from 'node:child_process';
import { lstatSync, readdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';

export function incidentId() {
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const group = () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('');
  return group() + '-' + group();
}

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

export function dumps(dir: string, errors: string[] = [], depth = 2) {
  const list: Array<{ file: string; size: number; time: number }> = [];
  try {
    if (!lstatSync(dir).isDirectory()) throw new Error();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory() && depth) list.push(...dumps(file, errors, depth - 1));
      if (!entry.isFile() || !entry.name.endsWith('.dmp')) continue;
      try {
        const stat = lstatSync(file);
        if (stat.isFile()) list.push({ file, size: stat.size, time: stat.mtimeMs });
      } catch { errors.push('dump_unreadable'); }
    }
  } catch { errors.push('crashpad_unavailable'); }
  return list.sort((a, b) => b.time - a.time).slice(0, 30);
}

export function gpuSnapshot(features: object, basic: unknown) {
  const devices = (basic as { gpuDevice?: unknown[] })?.gpuDevice;
  return {
    features: Object.fromEntries(Object.entries(features).filter(([key, value]) =>
      /^[a-z_0-9]{1,48}$/.test(key) && typeof value === 'string' && /^[a-z_]{1,48}$/.test(value))),
    devices: Array.isArray(devices) ? devices.slice(0, 8).map(device => {
      const d = device as Record<string, unknown>;
      return { active: d?.active === true, vendorId: Number(d?.vendorId), deviceId: Number(d?.deviceId),
        driverVersion: typeof d?.driverVersion === 'string' && /^[\d.]{1,40}$/.test(d.driverVersion) ? d.driverVersion : undefined };
    }) : [],
  };
}

export const softwareRenderingMarker = 'software-rendering-once';

export function consumeSoftwareRendering(logs: string) {
  // Only apply the one-shot choice if it can be consumed before app.ready.
  try {
    unlinkSync(path.join(logs, softwareRenderingMarker));
    return true;
  } catch { return false; }
}

export async function createDesktopArchive(options: import('./diagnostic-archive.ts').ArchiveOptions) {
  const archive = await import('./diagnostic-archive.ts');
  return archive.createDesktopArchive(options);
}
