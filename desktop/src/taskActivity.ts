import type { ChildProcess } from 'node:child_process';
import type { BrowserWindow, Notification, powerSaveBlocker } from 'electron';
import type { NativeLocale } from './i18n.ts';
import notices from './task-notices.json' with { type: 'json' };

// This subscription belongs to one sidecar, independently of renderer reloads,
// project switches or closing the last macOS window.
export function watchTasks(
  child: ChildProcess, power: typeof powerSaveBlocker, Notice: typeof Notification,
  window: () => BrowserWindow | null, focus: () => void, locale: () => NativeLocale,
) {
  let blocker: number | undefined;
  const active = new Map<string, { progress: number; expiry: NodeJS.Timeout }>();
  const notifications = new Set<Notification>();

  function update() {
    const win = window();
    if (!active.size) {
      if (blocker !== undefined) power.stop(blocker);
      blocker = undefined;
      if (win && !win.isDestroyed()) win.setProgressBar(-1);
      return;
    }
    blocker ??= power.start('prevent-app-suspension');
    let total = 0;
    for (const task of active.values()) total += task.progress;
    // Electron uses values above 1 for indeterminate progress.
    if (win && !win.isDestroyed()) win.setProgressBar(total / (100 * active.size) || 2);
  }

  function notify(outcome: 'completed' | 'error') {
    if (window()?.isFocused() || !Notice.isSupported()) return;
    try {
      const notice = new Notice({ title: 'OpenDesign TV', body: notices[locale()][outcome], silent: true });
      notifications.add(notice);
      const release = () => { notifications.delete(notice); };
      notice.once('click', () => { release(); focus(); });
      notice.once('close', release);
      notice.once('failed', release);
      notice.show();
    } catch {
      console.warn('Desktop task notification unavailable');
    }
  }

  function receive(message: unknown) {
    if (!message || typeof message !== 'object' || !('type' in message) || message.type !== 'opentv:activity') return;
    const { id, status, progress } = message as Record<string, unknown>;
    if (typeof id !== 'string' || typeof progress !== 'number' || !Number.isFinite(progress)) return;
    const previous = active.get(id);
    clearTimeout(previous?.expiry);
    if (status === 'running' || status === 'queued' || status === 'pausing' || status === 'cancelling') {
      // Refresh on progress. A missing terminal event cannot block sleep forever.
      const expiry = setTimeout(() => {
        active.delete(id);
        update();
      }, 2 * 60 * 60 * 1000);
      active.set(id, { progress: Math.max(0, Math.min(100, progress)), expiry });
      update();
    } else if (active.delete(id)) {
      update();
      if (status === 'completed' || status === 'error') notify(status);
    }
  }
  function stop() {
    child.off('message', receive);
    child.off('exit', stop);
    child.off('disconnect', stop);
    for (const task of active.values()) clearTimeout(task.expiry);
    active.clear();
    update();
  }
  child.on('message', receive);
  child.once('exit', stop);
  child.once('disconnect', stop);
}
