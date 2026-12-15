import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

interface Updater {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  on(event: 'error', listener: (error: Error) => void): unknown;
  checkForUpdates(): Promise<{
    isUpdateAvailable: boolean;
    downloadPromise?: Promise<string[]> | null;
    updateInfo: { version: string };
  } | null>;
  quitAndInstall(): void;
}

async function hasDeveloperId(): Promise<boolean> {
  // Squirrel.Mac needs a real signature. Ad-hoc arm64 signatures do not count.
  const bundle = path.resolve(process.execPath, '../../..');
  const requirement = 'anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists';
  try {
    await promisify(execFile)('/usr/bin/codesign', [
      '--verify', '--strict', '-R=' + requirement, bundle,
    ], { timeout: 15000 });
    return true;
  } catch {
    return false;
  }
}

export async function checkDesktopUpdate(
  packaged: boolean,
  confirmRestart: (version: string) => Promise<boolean>,
  platform = process.platform,
  env = process.env,
  signed = hasDeveloperId,
  load: () => Promise<Updater> = async () => (await import('electron-updater')).default.autoUpdater,
): Promise<void> {
  if (!packaged) return;
  try {
    if (platform === 'darwin') {
      if (!(await signed())) return;
    } else if (platform === 'linux') {
      if (!env.APPIMAGE) return;
    } else if (platform !== 'win32' || env.PORTABLE_EXECUTABLE_FILE) {
      return;
    }

    const updater = await load();
    // Provider failures can arrive as events, rejections or both.
    updater.on('error', () => {});
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = false;
    const result = await updater.checkForUpdates();
    if (!result?.isUpdateAvailable || !result.downloadPromise) return;
    await result.downloadPromise;
    if (await confirmRestart(result.updateInfo.version)) updater.quitAndInstall();
  } catch {
    // A private repository, missing manifest or offline host must not block work.
  }
}
