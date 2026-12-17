import { randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { lstat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { directorySafe, reserveH3 } from '../../server/storage-maintenance.ts';
import { storageGroups, type StorageGroup } from '../../shared/storage.ts';
import { sidecarRotations } from './logger.ts';

export interface Paths {
  home: string;
  profile: string;
  projects: string;
  logs: string;
  temp: string;
  cache: string;
  runtime: string;
}

export function storageLayout(paths: Paths) {
  const data = path.join(paths.home, '.opentv');
  return {
    formatVersion: 1,
    profile: paths.profile,
    runtime: paths.runtime,
    roots: {
      projects: [paths.projects],
      models: [path.join(data, 'local-h3', 'models', 'MiniMax-H3'), path.join(data, 'openskydive')],
      templates: [path.join(paths.cache, 'template-bundles')],
      vision: [path.join(paths.temp, 'opentv-vision-face-cluster-v1')],
      logs: [paths.logs, path.join(data, 'logs')],
      crashes: [path.join(paths.profile, 'Crashpad')],
    },
  };
}

// The manifest records the installed layout. Never use paths from disk as
// cleanup authority. A newer or corrupt manifest makes this version read-only.
function ensureLayout(paths: Paths, startup = false): boolean {
  const file = path.join(paths.profile, 'layout.json');
  try {
    const info = lstatSync(file, { throwIfNoEntry: false });
    const layout = storageLayout(paths);
    if (info) {
      if (!info.isFile()) return false;
      const manifest = JSON.parse(readFileSync(file, 'utf8'));
      if (manifest.formatVersion !== 1) return false;
      if (!startup || JSON.stringify(manifest) === JSON.stringify(layout)) return true;
    }
    // Stage even the first write so a disk-full error leaves no broken manifest.
    const tmp = file + '.' + randomUUID();
    try {
      writeFileSync(tmp, JSON.stringify(layout, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      renameSync(tmp, file);
    } finally {
      rmSync(tmp, { force: true });
    }
    return true;
  } catch {
    return false;
  }
}

// Keep layout creation synchronous. Scans run only on storage IPC requests.
// A failed chunk load rejects the request so the renderer shows its retry UI.
async function inspect(paths: Paths, group: StorageGroup, writable: boolean) {
  const scanner = await import('./storage-inspect.ts').catch(cause => {
    throw new Error('Cannot load storage inspection', { cause });
  });
  return scanner.inspect(paths, storageLayout(paths).roots[group], group, writable);
}

export function createInventory(paths: Paths) {
  ensureLayout(paths, true);
  return {
    async scan() {
      const writable = ensureLayout(paths);
      return Promise.all(storageGroups.map(async group => (await inspect(paths, group, writable)).row));
    },
    async folder(group: StorageGroup) {
      return (await inspect(paths, group, false)).folder;
    },
    async clean(group: StorageGroup, confirm: (bytes: number) => Promise<boolean>) {
      if (group === 'projects' || !ensureLayout(paths)) throw new Error('Read-only storage');
      const { row, files } = await inspect(paths, group, true);
      if (!row.reclaimable || !await confirm(row.reclaimable)) return;
      const release = group === 'logs' || group === 'models'
        ? await reserveH3(group === 'logs' ? 'logs' : 'clean', paths.home) : undefined;
      try {
        if (!ensureLayout(paths)) throw new Error('Read-only storage');
        // Check the same files again after the native prompt. Never recursively
        // remove a directory or touch files created while waiting for consent.
        const verified = await inspect(paths, group, true);
        const current = new Map(verified.files.map(entry => [entry.file, entry]));
        const rotates = (entry: typeof files[number]) => group === 'logs' && sidecarRotations.includes(path.basename(entry.file));
        const confirmed = files.filter(entry => {
          const next = current.get(entry.file);
          // A sidecar rollover can replace both archives during the prompt.
          if (next && rotates(entry) && next.ino !== entry.ino) return false;
          if (!next || next.ino !== entry.ino || next.dev !== entry.dev ||
              next.size !== entry.size || next.mtimeMs !== entry.mtimeMs) throw new Error('Storage changed');
          return true;
        });
        for (const entry of confirmed) {
          if (!await directorySafe(path.dirname(entry.file), paths)) throw new Error('Unsafe directory');
          // Do not yield to DesktopLogger between checking and unlinking a rotation.
          const rotation = rotates(entry);
          const stat = rotation ? lstatSync(entry.file) : await lstat(entry.file);
          if (rotation && stat.ino !== entry.ino) continue;
          if (!stat.isFile() || stat.nlink !== 1 || stat.dev !== entry.dev || stat.ino !== entry.ino ||
              stat.size !== entry.size || stat.mtimeMs !== entry.mtimeMs) throw new Error('Storage changed');
          if (rotation) unlinkSync(entry.file);
          else await unlink(entry.file);
        }
      } finally {
        await release?.();
      }
    },
  };
}
