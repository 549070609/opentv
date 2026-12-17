import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stagingPercentage, type Rollout } from './channel.ts';

/** New stable releases reach this share of updater clients until someone expands the rollout. */
export const stableStartPercentage = 10;

// The prepare step decides the start rollout once. Upload, card and notify run
// as separate processes in the same job and read the decision from here.
const file = 'start-rollout.json';

/**
 * The rollout for a publication run. Explicit percentages win, including 100
 * for a full rollout. A new stable release that will move the channel
 * pointers starts at 10%. Test builds and backfills keep their behavior.
 */
export function startRollout(options: {
  requested: Rollout | undefined; channel: string; latestRelease: boolean; minVersion?: string; dir: string;
}): Rollout | undefined {
  const { requested, channel, latestRelease, minVersion, dir } = options;
  if (requested !== undefined || channel !== 'stable' || !latestRelease) return requested;
  if (minVersion) {
    throw new Error(`Stable releases start at ${stableStartPercentage}% by default, and min_version requires a full rollout. ` +
      'For an emergency forced upgrade pass staging_percentage=100 together with min_version.');
  }
  writeFileSync(join(dir, file), JSON.stringify(stableStartPercentage) + '\n');
  return stableStartPercentage;
}

export function loadStartRollout(dir: string) {
  const path = join(dir, file);
  return existsSync(path) ? stagingPercentage(String(JSON.parse(readFileSync(path, 'utf8')))) : undefined;
}
