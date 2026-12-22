import type { MediaLimit } from '../../shared/media-limit.ts';

// AMR reports `status: running, phase: needs_reconciliation` when it could not confirm
// the submission. The task may still finish later, but it is not live progress.
export const NEEDS_RECONCILIATION = 'needs_reconciliation';
export function isUnconfirmedVideoTask(task: Record<string, unknown> | null | undefined): boolean {
  return String(task?.phase ?? '').toLowerCase() === NEEDS_RECONCILIATION;
}

export function mediaLimitCode(body: string): MediaLimit {
  try {
    const data = JSON.parse(body);
    const code = data?.error?.code ?? data?.code ?? data?.error;
    if (code === 'video_concurrency_limit_exceeded' || code === 'tier_limit_exceeded') {
      return code;
    }
  } catch {
    // fail-open: a non-JSON 429 still carries the generic rate limit.
  }
  return 'rate_limited';
}

export function elapsedSeconds(elapsedMs: number): number {
  return Math.max(1, Math.round(elapsedMs / 1000));
}

export function resolveUpstreamPollProgress(
  task: Record<string, any>,
  elapsedMs: number,
  pollCount: number,
): { progress: number; message: string } | undefined {
  if (isUnconfirmedVideoTask(task)) return undefined; // Unconfirmed: no real progress, so no time-based estimate.
  const rawStatus = String(task.status ?? '').toLowerCase();
  const stageLabel =
    rawStatus === 'queued' || rawStatus === 'pending' || rawStatus === 'submitted'
      ? 'cloudQueue'
      : rawStatus === 'downloading' || rawStatus === 'uploading'
        ? 'cloudProcess'
        : 'cloudGenerate';

  const rawProg = task.progress ?? task.percent ?? task.percentage;
  let pct: number | undefined;
  if (typeof rawProg === 'number' && Number.isFinite(rawProg) && rawProg > 0) {
    pct = rawProg <= 1 ? Math.round(rawProg * 100) : Math.round(rawProg);
  }
  if (pct === undefined) {
    const elapsedSec = Math.max(0, elapsedMs / 1000);
    // Asymptotic curve: starts at 15%, rises steadily during multi-minute video jobs, caps at 88% until download.
    const timePct = 15 + Math.round(73 * (1 - Math.exp(-elapsedSec / 90)));
    pct = Math.min(88, Math.max(15 + Math.min(pollCount, 5), timePct));
  }
  pct = Math.max(12, Math.min(90, pct));
  return {
    progress: pct,
    message: `progress.${stageLabel}:${elapsedSeconds(elapsedMs)}`,
  };
}
