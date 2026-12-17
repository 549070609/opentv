import { monitorEventLoopDelay } from 'node:perf_hooks';
import type { DesktopTracker } from './startup.ts';

type Role = 'main' | 'renderer' | 'sidecar';
type Reason = 'unresponsive' | 'event_loop_stall';
const windowMs = 300_000;

export function monitorStability(options: {
  tracker?: DesktopTracker;
  log: (role: Role, reason: Reason, durationMs: number) => void;
  report: (role: Role, reason: Reason) => void;
}, histogram: Pick<ReturnType<typeof monitorEventLoopDelay>, 'max' | 'reset' | 'enable' | 'disable'> = monitorEventLoopDelay({ resolution: 100 })) {
  const { tracker } = options;
  const last = new Map<Role, number>();
  let outages: number[] = [];
  let stopped = false;
  let resumed = -Infinity;
  function stall(role: Role, ms: number) {
    if (stopped || !Number.isFinite(ms) || ms <= 2000) return;
    const now = Date.now();
    if (now - resumed < 30_000) return;
    const duration = Math.min(60_000, Math.round(ms));
    const reason = role === 'renderer' ? 'unresponsive' : 'event_loop_stall';
    options.log(role, reason, duration);
    if (now - (last.get(role) ?? -Infinity) < windowMs) return;
    last.set(role, now);
    // The two transports recheck their own permissions independently.
    options.report(role, reason);
    if (tracker?.isActive()) tracker.capture('desktop_stall', {
      process_role: role, duration_ms: duration,
    }, { surface: 'desktop' });
  }

  histogram.enable();
  const timer = setInterval(() => {
    const duration = Math.round(histogram.max / 1e6);
    histogram.reset();
    stall('main', duration);
  }, 30_000);
  timer.unref?.();
  return {
    stall,
    resume() { resumed = Date.now(); histogram.reset(); },
    forget() { outages = []; },
    health(state: 'down' | 'recovered') {
      if (stopped || !tracker?.isActive()) {
        outages = [];
        return;
      }
      const now = Date.now();
      outages = outages.filter(at => now - at < windowMs);
      if (state === 'down') outages.push(now);
      if (!outages.length || outages.length > 5) {
        outages = outages.slice(-6);
        return;
      }
      tracker.capture('desktop_sidecar_health', {
        state, outages_5m: outages.length, flapping: outages.length >= 3,
      }, { surface: 'desktop' });
    },
    stop() {
      stopped = true;
      clearInterval(timer);
      histogram.disable();
    },
  };
}
