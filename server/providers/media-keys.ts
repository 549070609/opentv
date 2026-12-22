import { createHash } from 'node:crypto';

export function deriveOpenDesignUploadKeys(
  taskKey: string,
  slot: string,
): { initKey: string; commitKey: string } {
  const prefix = `${taskKey.trim()}-${slot}`;
  return {
    initKey: `${prefix}-init`,
    commitKey: `${prefix}-commit`,
  };
}

export function buildRetryIdempotencyKey(baseKey: string, attempt: number): string {
  if (attempt <= 0) return baseKey;
  const suffix = `:q${attempt}`;
  if (baseKey.length + suffix.length <= 128) return `${baseKey}${suffix}`;
  const digest = createHash('sha256').update(baseKey).digest('hex').slice(0, 16);
  const maxPrefix = Math.max(1, 128 - suffix.length - digest.length - 1);
  return `${baseKey.slice(0, maxPrefix)}-${digest}${suffix}`;
}
