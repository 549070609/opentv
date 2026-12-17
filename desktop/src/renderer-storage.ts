import { WebContentsView, type Session } from 'electron';
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_OPENTV_PORT } from '../../shared/ports.ts';

// Chromium keys localStorage by port. The profile remembers only the last
// port, never the draft text. A sandboxed, preload-free data document can
// access that origin's storage without contacting whoever now owns its port.
export async function migrateRendererStorage(session: Session, url: string, warmProfile: boolean) {
  const profile = session.storagePath;
  if (!profile) return;
  const target = new URL(url);
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || !target.port) return;
  const marker = path.join(profile, 'renderer-port');
  const old = await readFile(marker, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  if (old === target.port) return;
  const previous = /^\d{1,5}$/.test(old) && Number(old) <= 65535 ? old : String(DEFAULT_OPENTV_PORT);
  const save = async () => {
    await writeFile(marker + '.tmp', target.port, { mode: 0o600 });
    await rename(marker + '.tmp', marker);
  };
  // First launch has no legacy storage. Avoid starting another renderer on the cold path.
  if ((!old && !warmProfile) || previous === target.port) return save();

  const origin = 'http://127.0.0.1:' + previous;
  const { webContents: page } = new WebContentsView({ webPreferences: { session, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
  async function blank(base: string) {
    await page.loadURL('data:text/html,<html></html>', { baseURLForDataURL: base + '/' });
    if (await page.executeJavaScript('origin') !== base) throw new Error('Unexpected storage origin');
  }
  try {
    await blank(origin);
    const entries = await page.executeJavaScript('Object.entries(localStorage)');
    if (entries.length) {
      await blank(target.origin);
      await page.executeJavaScript(`for (const [k, v] of ${JSON.stringify(entries)}) localStorage.setItem(k, v)`);
      page.session.flushStorageData();
    }
    await save();
    if (entries.length) await page.session.clearStorageData({ origin, storages: ['localstorage'] });
  } finally {
    page.close();
  }
}
