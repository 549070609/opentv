import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { softwareRenderingMarker } from './diagnostics.ts';

export { default as graphicsText } from './i18n/graphics.json' with { type: 'json' };

export function graphicsRecovery(logs: string, confirm: () => Promise<boolean>, now = Date.now) {
  let crashes: number[] = [];
  let offered = false;
  return async () => {
    if (offered) return;
    const time = now();
    crashes = crashes.filter(at => time - at < 60_000);
    crashes.push(time);
    if (crashes.length < 3) return;
    offered = true;
    if (await confirm()) {
      await writeFile(path.join(logs, softwareRenderingMarker), '', { flag: 'wx', mode: 0o600 });
    }
  };
}
