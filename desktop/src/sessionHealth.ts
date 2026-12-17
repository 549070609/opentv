import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { OpenTvTracker } from '../../server/tracking.ts';
import { classifyTrackingError } from '../../shared/tracking-config.ts';
import { desktopVersion } from './desktopTracking.ts';

type Channel = 'stable' | 'candidate';
const stages = ['electron', 'sidecar', 'window'] as const;
type Stage = typeof stages[number];
type State = Stage | 'running' | 'exited' | 'crashed';
type LaunchTiming = { electron_ready_ms?: number; sidecar_ready_ms?: number; window_revealed_ms?: number };
type Session = {
  sessionId: string;
  startedAt: number;
  current_version: string;
  release_channel: Channel;
  arch: string;
  state: State;
  startup_type?: 'cold' | 'warm';
  pendingLaunch?: LaunchTiming & { duration_ms: number };
};

// Only inspect file metadata for an unclean exit. Never read or send a dump.
// Crashpad uses reports on Windows and pending/completed on Unix.
function hasDump(dir: string, start: number, end: number): boolean {
  for (const name of ['', 'reports', 'pending', 'completed']) {
    const folder = path.join(dir, name);
    try {
      for (const file of readdirSync(folder, { withFileTypes: true })) {
        if (!file.isFile() || !file.name.endsWith('.dmp')) continue;
        try {
          const time = statSync(path.join(folder, file.name)).mtimeMs;
          if (time >= start && time < end) return true;
        } catch { /* Crashpad may have removed the file. */ }
      }
    } catch { /* This platform may not have a dump directory. */ }
  }
  return false;
}

export function createSessionHealth(
  tracker: Pick<OpenTvTracker, 'capture' | 'isActive' | 'flush'>,
  userData: string, version: string, channel: Channel,
  elapsed = () => Math.round(process.uptime() * 1000), warm = false,
) {
  const marker = path.join(userData, 'desktop-session.json');
  const start = Date.now() - elapsed();
  const current: Session = {
    sessionId: randomUUID(), startedAt: start, current_version: desktopVersion(version) ?? 'unknown',
    release_channel: channel, arch: process.arch, state: 'electron', startup_type: warm ? 'warm' : 'cold',
  };
  let active = tracker.isActive();

  function forget() {
    active = false;
    try { unlinkSync(marker); } catch { /* No record to remove. */ }
  }

  function persist(state: State) {
    current.state = state;
    if (!active) return;
    if (!tracker.isActive()) return forget();
    const tmp = marker + '.' + current.sessionId + '.tmp';
    try {
      writeFileSync(tmp, JSON.stringify(current), { mode: 0o600, flag: 'wx' });
      renameSync(tmp, marker);
    } catch {
      try { unlinkSync(tmp); } catch { /* Best effort. */ }
      // Avoid re-reporting stale state when a write fails.
      try { unlinkSync(marker); } catch { /* Read-only profile. */ }
    }
  }

  function capture(
    session: Session, event: 'desktop_launch_finished' | 'desktop_session_ended',
    facts: Record<string, unknown>, launchType: 'cold' | 'warm' = 'cold',
  ) {
    if (!active) return;
    if (!tracker.isActive()) return forget();
    tracker.capture(event, {
      current_version: session.current_version, release_channel: channel, arch: session.arch,
      platform: process.platform,
      ...(event === 'desktop_launch_finished' && {
        launch_type: launchType,
        ...((session.startup_type === 'warm' || session.startup_type === 'cold') && { startup_type: session.startup_type }),
      }),
      ...facts,
    }, { surface: 'desktop', sessionId: session.sessionId });
  }

  function consumePrevious() {
    if (!active) return forget();
    try {
      const raw = readFileSync(marker, 'utf8');
      unlinkSync(marker);
      const previous: Session = JSON.parse(raw);
      const previousVersion = desktopVersion(previous.current_version);
      if (previous.release_channel !== channel || !previousVersion ||
          !['x64', 'arm64', 'ia32', 'arm'].includes(previous.arch) ||
          !Number.isSafeInteger(previous.startedAt) || previous.startedAt <= 0 ||
          typeof previous.sessionId !== 'string' ||
          !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(previous.sessionId)) return;
      previous.current_version = previousVersion;
      const stage = stages.find(value => value === previous.state);
      if (stage) {
        // The main process disappeared before the launch promise settled.
        capture(previous, 'desktop_launch_finished', {
          outcome: 'failure', failure_stage: stage, error_category: 'interrupted',
        });
      } else if (['running', 'exited', 'crashed'].includes(previous.state)) {
        // A main-process exit can interrupt the short wait for the first frame.
        // Read only bounded numeric offsets from the untrusted local marker.
        const pending = previous.pendingLaunch;
        if (previous.state === 'running' && pending && Number.isSafeInteger(pending.duration_ms) && pending.duration_ms >= 0) {
          const offsets: LaunchTiming = {};
          for (const key of ['electron_ready_ms', 'sidecar_ready_ms', 'window_revealed_ms'] as const) {
            const ms = pending[key];
            if (typeof ms === 'number' && Number.isSafeInteger(ms) && ms >= 0 && ms <= pending.duration_ms) offsets[key] = ms;
          }
          capture(previous, 'desktop_launch_finished', { outcome: 'success', duration_ms: pending.duration_ms, ...offsets });
        }
        const crashpad = path.join(userData, 'Crashpad');
        const uploadDir = channel === 'stable' ? 'upload-stable' : 'upload-candidate-prod';
        const crashed = previous.state === 'crashed' ||
          (previous.state === 'running' && [crashpad, path.join(crashpad, uploadDir)]
            .some(dir => hasDump(dir, previous.startedAt, start)));
        capture(previous, 'desktop_session_ended', {
          status: crashed ? 'crashed' : previous.state === 'exited' ? 'exited' : 'abnormal',
        });
      }
    } catch { /* First launch, invalid or unavailable record. */ }
  }

  consumePrevious();
  persist('electron');
  const timing: LaunchTiming = {};
  let loaded = false;
  let finished = false;
  let waiting = false;
  let interactive: number | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  function reportSuccess() {
    const pending = current.pendingLaunch;
    if (!pending) return;
    clearTimeout(timeout);
    delete current.pendingLaunch;
    persist('running');
    capture(current, 'desktop_launch_finished', {
      outcome: 'success', ...pending,
      ...(interactive !== undefined && { home_interactive_ms: interactive }),
    });
  }

  function frameSettled(ms?: number) {
    waiting = false;
    interactive = ms;
    reportSuccess();
  }

  function ready() {
    // ready-to-show may precede loadURL resolution (including an error page).
    if (finished || !loaded || timing.window_revealed_ms === undefined) return;
    finished = true;
    current.pendingLaunch = { duration_ms: elapsed(), ...timing };
    if (!waiting) return reportSuccess();
    persist('running');
    timeout = setTimeout(reportSuccess, 10_000);
  }

  // Closing the last window on macOS can leave a running app alive.
  function cancelLaunch() {
    reportSuccess();
    if (finished) return;
    finished = true;
    forget();
  }

  function fail(error: unknown) {
    if (finished) return;
    finished = true;
    capture(current, 'desktop_launch_finished', {
      outcome: 'failure', failure_stage: current.state, error_category: classifyTrackingError(error),
      duration_ms: elapsed(), ...timing,
    });
    forget();
  }

  return {
    warmLaunch() {
      if (current.state !== 'running' && current.state !== 'crashed') return;
      // A backgrounded window may still be waiting for its first visible frame.
      reportSuccess();
      capture(current, 'desktop_launch_finished', { outcome: 'success' }, 'warm');
    },
    electronReady() {
      if (finished || current.state !== 'electron') return;
      timing.electron_ready_ms = elapsed();
      persist('sidecar');
    },
    sidecarReady() {
      if (finished || current.state !== 'sidecar') return;
      timing.sidecar_ready_ms = elapsed();
      persist('window');
    },
    windowRevealed() {
      if (finished) return;
      timing.window_revealed_ms ??= elapsed();
      ready();
    },
    loaded(observe?: () => Promise<number | undefined>) {
      if (finished || loaded) return;
      loaded = true;
      if (observe) {
        waiting = true;
        // A missing observer chunk must not prevent launch delivery.
        void observe().then(frameSettled, () => frameSettled());
      }
      ready();
    },
    rendererGone(reason: string) {
      if (reason !== 'crashed' && reason !== 'oom') return;
      if (!finished) return new Error('Renderer crashed');
      reportSuccess();
      if (current.state === 'running') persist('crashed');
    },
    cancelLaunch,
    // Candidates and early quits can have launch events without an updater.
    flushLaunch() {
      if (finished && active && tracker.isActive()) return tracker.flush(1000);
    },
    end() {
      reportSuccess();
      if (!finished) return cancelLaunch();
      if (current.state === 'running' || current.state === 'crashed') {
        persist(current.state === 'crashed' ? 'crashed' : 'exited');
      }
    },
    async failed(error: unknown) {
      fail(error);
      if (tracker.isActive()) await tracker.flush(1000);
    },
  };
}
