import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell, type BrowserWindowConstructorOptions } from 'electron';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DesktopAppInfo, DesktopMenuAction, DesktopPlatform } from './preload.ts';
import { DesktopSidecarManager } from './sidecar.ts';

const __filename = fileURLToPath(import.meta.url);
const srcDir = path.dirname(__filename);

function normalizePlatform(raw: NodeJS.Platform = process.platform): DesktopPlatform {
  if (raw === 'darwin' || raw === 'win32') return raw;
  return 'linux';
}

const platform = normalizePlatform(process.platform);

app.setName('OpenTV');

function resolveAppRoot(): string {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const packagedRoot = resourcesPath ? path.join(resourcesPath, 'app-server') : '';
  if (packagedRoot && existsSync(path.join(packagedRoot, 'server', 'index.ts'))) {
    return packagedRoot;
  }
  return path.resolve(srcDir, '..', '..');
}

function resolveProjectsDir(): string {
  return process.env.OPENTV_PROJECTS_DIR?.trim() || path.join(os.homedir(), 'OpenTVProjects');
}

function isAllowedExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return ['https:', 'http:', 'mailto:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) {
  app.quit();
  process.exit(0);
}

const appRoot = resolveAppRoot();
const projectsDir = resolveProjectsDir();
const sidecar = new DesktopSidecarManager({ appRoot, projectsDir });

let mainWindow: BrowserWindow | null = null;
let currentTheme: 'light' | 'dark' = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
let shuttingDown = false;

function buildWindowOptions(preloadPath: string): BrowserWindowConstructorOptions {
  const backgroundColor = currentTheme === 'light' ? '#f7f8fa' : '#0f1014';
  const base: BrowserWindowConstructorOptions = {
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 620,
    show: false,
    title: 'OpenTV',
    backgroundColor,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  };

  if (platform === 'darwin') {
    return {
      ...base,
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 16, y: 14 },
    };
  }

  if (platform === 'win32') {
    return {
      ...base,
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color: backgroundColor,
        symbolColor: currentTheme === 'light' ? '#171a21' : '#eef1f6',
        height: 44,
      },
    };
  }

  return base;
}

function dispatchMenuAction(action: DesktopMenuAction): void {
  if (action === 'reload-app' && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.reload();
    return;
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    mainWindow.webContents.send('opentv:menu-action', action);
  }
}

function registerIpc(): void {
  ipcMain.handle('opentv:select-folder', async () => {
    const parent = BrowserWindow.getFocusedWindow() ?? mainWindow;
    const options = {
      title: '连接本地文件夹 / Connect Local OpenTV Folder',
      defaultPath: projectsDir,
      properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'>,
    };
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0] ?? null;
  });

  ipcMain.handle('opentv:get-app-info', (): DesktopAppInfo => ({
    isDesktop: true,
    platform,
    arch: process.arch,
    appVersion: app.getVersion(),
    electronVersion: process.versions.electron ?? '',
    chromeVersion: process.versions.chrome ?? '',
    nodeVersion: process.versions.node ?? '',
    isPackaged: app.isPackaged,
    projectsDir,
  }));

  ipcMain.handle('opentv:set-theme', (_event, theme: 'light' | 'dark') => {
    currentTheme = theme === 'light' ? 'light' : 'dark';
    nativeTheme.themeSource = currentTheme;
    if (platform === 'win32' && mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.setTitleBarOverlay({
          color: currentTheme === 'light' ? '#f7f8fa' : '#0f1014',
          symbolColor: currentTheme === 'light' ? '#171a21' : '#eef1f6',
          height: 44,
        });
      } catch {
        // Ignore on unsupported Electron platforms.
      }
    }
  });

  ipcMain.handle('opentv:open-external', async (_event, url: string) => {
    if (!isAllowedExternalUrl(url)) {
      return { ok: false, error: 'Unsupported external URL protocol' };
    }
    await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle('opentv:open-path', async (_event, targetPath: string) => {
    const err = await shell.openPath(targetPath);
    if (err) return { ok: false, error: err };
    return { ok: true };
  });

  ipcMain.handle('opentv:window-minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('opentv:window-toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });

  ipcMain.handle('opentv:window-close', () => {
    mainWindow?.close();
  });
}

function installMenu(): void {
  const template: Array<Record<string, unknown>> = [
    ...(platform === 'darwin'
      ? [{
          label: 'OpenTV',
          submenu: [
            { role: 'about' },
            { type: 'separator' },
            { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => dispatchMenuAction('open-settings') },
            { type: 'separator' },
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            { type: 'separator' },
            { role: 'quit' },
          ],
        }]
      : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Project', accelerator: 'CmdOrCtrl+N', click: () => dispatchMenuAction('new-project') },
        { label: 'Connect Local Folder…', accelerator: 'CmdOrCtrl+O', click: () => dispatchMenuAction('link-folder') },
        { type: 'separator' },
        ...(platform === 'darwin' ? [{ role: 'close' }] : [{ role: 'quit' }]),
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => dispatchMenuAction('reload-app') },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function openMainWindow(): Promise<void> {
  const preloadPath = path.join(srcDir, 'preload.ts');
  const started = await sidecar.start();

  const win = new BrowserWindow(buildWindowOptions(preloadPath));
  mainWindow = win;

  win.once('ready-to-show', () => {
    win.show();
    if (platform === 'darwin' && typeof win.setWindowButtonPosition === 'function') {
      try {
        win.setWindowButtonPosition({ x: 16, y: 14 });
      } catch {
        // Ignore on unsupported Electron states.
      }
    }
  });

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  await win.loadURL(started.appUrl);
}

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (!mainWindow && app.isReady()) {
    void openMainWindow();
  } else if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

app.on('before-quit', event => {
  if (shuttingDown) return;
  event.preventDefault();
  shuttingDown = true;
  void sidecar
    .stop()
    .catch(() => {})
    .finally(() => {
      app.quit();
    });
});

void app.whenReady().then(async () => {
  registerIpc();
  installMenu();
  await openMainWindow();
});
