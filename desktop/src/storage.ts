import { randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { lstat, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { directorySafe, managedNames, managedTemplateCache, reserveH3 } from '../../server/storage-maintenance.ts';
import { API_ENV } from '../../shared/api-environment.ts';
import { storageGroups, type StorageGroup, type StorageRow } from '../../shared/storage.ts';
import { archivedLogFiles, sidecarRotations } from './logger.ts';

interface Paths {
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

function managed(group: StorageGroup, relative: string, index: number) {
  switch (group) {
    case 'projects': return false;
    case 'models': return managedNames.models.test(relative);
    case 'templates':
    case 'vision': return managedNames[group].test(relative);
    case 'logs': return index === 0
      ? archivedLogFiles.includes(relative)
      : /^local-h3\.log(?:\.1)?$/.test(relative);
    case 'crashes': return /^(?:(?:reports|completed|pending)\/)?[a-f0-9-]{36}\.dmp$/i.test(relative);
  }
}

interface Entry {
  file: string;
  ino: number;
  dev: number;
  size: number;
  mtimeMs: number;
}

async function inspect(paths: Paths, group: StorageGroup, writable: boolean) {
  const roots = storageLayout(paths).roots[group];
  const models = group === 'models' ? await import('./storage-inspect.ts').catch(cause => {
    throw new Error('Cannot load storage inspection for models', { cause });
  }) : undefined;
  // Match automatic retention. A custom cache may belong to other tools.
  if (group === 'templates' && paths.cache !== managedTemplateCache(paths.home, API_ENV)) writable = false;
  const row: StorageRow = { group, bytes: 0, reclaimable: 0, partial: false, available: false };
  const files: Entry[] = [];
  let folder: string | undefined;
  for (const [index, root] of roots.entries()) {
    try {
      if (group !== 'projects' && !await directorySafe(root, paths)) {
        row.partial = true;
        continue;
      }
      if (!(await lstat(root)).isDirectory()) {
        row.partial = true;
        continue;
      }
      const sky = index === 1 ? models?.openSkydive : undefined;
      const before = row.bytes;
      const stack = [root];
      let marker: Entry | undefined;
      const candidates: Entry[] = [];
      while (stack.length) {
        const dir = stack.pop()!;
        let entries;
        try {
          if (!(await lstat(dir)).isDirectory()) throw new Error('Storage changed');
          entries = await readdir(dir, { withFileTypes: true });
        } catch (error) {
          if (!sky) throw error;
          row.partial = true;
          continue;
        }
        if (group !== 'projects' && entries.some(entry => entry.name === 'project.json')) {
          row.partial = true;
          continue;
        }
        for (const entry of entries) {
          const file = path.join(dir, entry.name);
          if (sky) {
            const name = path.relative(root, file).split(path.sep).join('/');
            if (!sky.files.has(name) && !sky.directories.has(name)) continue;
            if (!(entry.isDirectory() ? sky.directories.has(name) : entry.isFile() && sky.files.has(name))) {
              row.partial = true;
              continue;
            }
          }
          if (entry.isDirectory()) {
            stack.push(file);
            continue;
          }
          if (!entry.isFile()) {
            if (entry.isSymbolicLink()) row.partial = true;
            continue;
          }
          const stat = await lstat(file).catch(error => {
            if (!sky) throw error;
            row.partial = true;
          });
          if (!stat?.isFile()) continue;
          row.bytes += stat.size;
          if (!writable || group === 'projects' || stat.nlink !== 1) continue;
          const relative = path.relative(root, file).split(path.sep).join('/');
          const { ino, dev, size, mtimeMs } = stat;
          const item = { file, ino, dev, size, mtimeMs };
          if (group === 'models' && !sky && relative === '.fl2va-complete') marker = item;
          else if (sky || managed(group, relative, index)) candidates.push(item);
        }
      }
      if (models && !sky && candidates.length && !models.completeH3(paths.home, root, row.partial, Boolean(marker))) {
        candidates.length = 0;
      }
      if (candidates.length) {
        if (marker) candidates.push(marker); // Leave the marker for retries after partial failure.
        for (const entry of candidates) {
          files.push(entry);
          row.reclaimable += entry.size;
        }
      }
      if ((!sky || row.bytes > before) && (!folder || before === 0)) folder = root;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') row.partial = true;
    }
  }
  row.available = Boolean(folder);
  return { row, files, folder };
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
        const rotates = (entry: Entry) => group === 'logs' && sidecarRotations.includes(path.basename(entry.file));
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
