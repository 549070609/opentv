import type { DesktopTracker } from './startup.ts';
import type { Metric } from './memory-sample.ts';

export function startMemorySampler(
  tracker: DesktopTracker, metrics: () => Metric[], sidecar: () => Promise<number | undefined>,
  load = () => import('./memory-sample.ts'),
) {
  let stopped = false;
  let interval: ReturnType<typeof setInterval> | undefined;
  const active = () => !stopped && tracker.isActive();
  async function sample() {
    try {
      if (!active()) return;
      const { sampleMemory } = await load();
      if (active()) await sampleMemory(tracker, metrics, sidecar, active);
    } catch { /* A missing chunk or disappearing process skips only this tick. */ }
  }
  const first = setTimeout(() => {
    void sample();
    interval = setInterval(sample, 60_000);
    interval.unref?.();
  }, 30_000);
  first.unref?.();
  return () => {
    stopped = true;
    clearTimeout(first);
    clearInterval(interval);
  };
}
