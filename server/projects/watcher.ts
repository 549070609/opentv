import { existsSync, watch, type FSWatcher } from 'node:fs';
import path from 'node:path';
import type { ProjectMetadata } from '../../shared/types.ts';
import { emitEvent } from '../events.ts';
import type { ProjectStore } from './store.ts';

interface WatchedProject {
  projectId: string;
  rootDir: string;
  watcher: FSWatcher;
}

export class ProjectWatcher {
  private watchers: Map<string, WatchedProject> = new Map();
  private debounceTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();
  private suppressedUntil: Map<string, number> = new Map();
  private debounceMs: number;

  constructor(debounceMs = 250) {
    this.debounceMs = debounceMs;
  }

  markInternalWrite(projectId: string, windowMs = 600): void {
    this.suppressedUntil.set(projectId, Date.now() + windowMs);
  }

  async syncProjects(store: ProjectStore): Promise<void> {
    const projects = await store.listProjects();
    const activeIds = new Set(projects.map((p) => p.id));

    for (const [id] of this.watchers) {
      if (!activeIds.has(id)) {
        this.unwatchProject(id);
      }
    }
    for (const project of projects) {
      this.watchProject(project);
    }
  }

  watchProject(project: ProjectMetadata): void {
    const existing = this.watchers.get(project.id);
    if (existing && existing.rootDir === project.rootDir) {
      return;
    }
    if (existing) {
      this.unwatchProject(project.id);
    }
    if (!existsSync(project.rootDir)) {
      return;
    }

    try {
      const watcher = watch(
        project.rootDir,
        { recursive: true },
        (_eventType, filename) => {
          this.handleFsEvent(project.id, filename ? String(filename) : '');
        },
      );
      watcher.on('error', () => {
        this.unwatchProject(project.id);
      });
      this.watchers.set(project.id, {
        projectId: project.id,
        rootDir: project.rootDir,
        watcher,
      });
    } catch {
      // Ignore recursive watch unsupported errors on exotic filesystems
    }
  }

  unwatchProject(projectId: string): void {
    const watched = this.watchers.get(projectId);
    if (watched) {
      try {
        watched.watcher.close();
      } catch {
        // Ignore close errors
      }
      this.watchers.delete(projectId);
    }
  }

  closeAll(): void {
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
    for (const id of [...this.watchers.keys()]) {
      this.unwatchProject(id);
    }
  }

  private handleFsEvent(projectId: string, filename: string): void {
    const normalized = filename.split(path.sep).join('/');
    if (
      !normalized ||
      normalized.includes('.tmp-') ||
      normalized.endsWith('.DS_Store') ||
      normalized === 'assets-index.json'
    ) {
      return;
    }

    const suppressDeadline = this.suppressedUntil.get(projectId) ?? 0;
    if (Date.now() < suppressDeadline) {
      return;
    }

    let kind: 'canvas' | 'assets' | 'project' = 'project';
    let canvasId: string | undefined;

    if (normalized.startsWith('canvases/') && normalized.endsWith('.canvas.json')) {
      kind = 'canvas';
      canvasId = path.basename(normalized, '.canvas.json');
    } else if (normalized.startsWith('assets/')) {
      kind = 'assets';
    } else if (normalized !== 'project.json') {
      return;
    }

    const key = `${projectId}:${kind}:${canvasId ?? ''}`;
    const prev = this.debounceTimers.get(key);
    if (prev) {
      clearTimeout(prev);
    }

    const timer = setTimeout(() => {
      this.debounceTimers.delete(key);
      if (kind === 'canvas') {
        emitEvent({
          type: 'canvas:updated',
          projectId,
          canvasId,
          payload: { source: 'fs-watch', file: normalized },
        });
      } else if (kind === 'assets') {
        emitEvent({
          type: 'assets:updated',
          projectId,
          payload: { source: 'fs-watch', file: normalized },
        });
      } else {
        emitEvent({
          type: 'project:updated',
          projectId,
          payload: { source: 'fs-watch', file: normalized },
        });
      }
    }, this.debounceMs);

    this.debounceTimers.set(key, timer);
  }
}
