const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const path = require('path');
const { startDesktopServer } = require('./localServer.cjs');
const { createLocalProgressStore } = require('./localStore.cjs');
const { createMacGithubUpdater } = require('./macUpdater.cjs');

const APP_NAME = 'Learn to Code';
app.setName(APP_NAME);

let mainWindow = null;
let localServer = null;
let localOrigin = null;
let progressStore = null;
let macUpdater = null;

function getProgressStore() {
  if (!progressStore) {
    progressStore = createLocalProgressStore(app.getPath('userData'));
  }
  return progressStore;
}

async function closeLocalServerSafely() {
  if (localServer) {
    const srv = localServer;
    localServer = null;
    try {
      await srv.close();
    } catch {
      // ignore close errors during shutdown
    }
  }
}
let manualCheckInFlight = false;
let lastUpdateState = {
  status: 'idle',
  version: app.getVersion(),
  message: '',
};

/**
 * Resolves GitHub repository owner/repo for direct GitHub Releases updates.
 * Supports GITHUB_OWNER / GITHUB_REPO env vars or package.json "repository" field.
 */
function resolveGitHubRepo() {
  let owner = (process.env.GITHUB_OWNER || '').trim();
  let repo = (process.env.GITHUB_REPO || '').trim();

  if (!owner || !repo) {
    try {
      const pkgPath = path.join(__dirname, '..', 'package.json');
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const rawRepo =
        typeof pkg.repository === 'string'
          ? pkg.repository
          : pkg.repository && typeof pkg.repository.url === 'string'
            ? pkg.repository.url
            : '';
      const match = rawRepo.match(/github\.com[/:]([^/]+)\/([^/.]+)/i);
      if (match) {
        owner = owner || match[1];
        repo = repo || match[2];
      }
    } catch {
      // ignore missing/unparseable package metadata
    }
  }

  const isPlaceholder =
    !owner ||
    !repo ||
    owner === 'YOUR_GITHUB_USERNAME' ||
    repo === 'YOUR_REPO_NAME';

  return {
    owner,
    repo,
    configured: !isPlaceholder,
  };
}

function isSafeHttpsUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function broadcastUpdateStatus(next) {
  lastUpdateState = {
    ...lastUpdateState,
    ...next,
    currentVersion: app.getVersion(),
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop:update-status', lastUpdateState);
  }
}

function configureAutoUpdater() {
  if (process.platform === 'darwin') {
    macUpdater = createMacGithubUpdater({
      appName: APP_NAME,
      getMainWindow: () => mainWindow,
      getRepoConfig: resolveGitHubRepo,
      onStatusChange: broadcastUpdateStatus,
      beforeExit: closeLocalServerSafely,
    });
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  const repoInfo = resolveGitHubRepo();
  if (repoInfo.configured) {
    try {
      autoUpdater.setFeedURL({
        provider: 'github',
        owner: repoInfo.owner,
        repo: repoInfo.repo,
        releaseType: 'release',
      });
    } catch {
      // Packaged builds also read bundled app-update.yml from electron-builder
    }
  }

  autoUpdater.on('checking-for-update', () => {
    broadcastUpdateStatus({
      status: 'checking',
      message: 'Checking GitHub Releases for updates…',
    });
  });

  autoUpdater.on('update-available', async (info) => {
    const wasManual = manualCheckInFlight;
    manualCheckInFlight = false;
    const nextVersion = (info && info.version) || 'new version';

    broadcastUpdateStatus({
      status: 'available',
      version: nextVersion,
      releaseNotes: typeof info?.releaseNotes === 'string' ? info.releaseNotes : '',
      message: `Version ${nextVersion} is available on GitHub.`,
    });

    if (wasManual && mainWindow && !mainWindow.isDestroyed()) {
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Update Available',
        message: `${APP_NAME} v${nextVersion} is available`,
        detail: `You are currently on v${app.getVersion()}. Would you like to download and install this update directly from GitHub?`,
        buttons: ['Download Update', 'Later'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) {
        void triggerDownloadUpdate();
      }
    }
  });

  autoUpdater.on('update-not-available', async (info) => {
    const wasManual = manualCheckInFlight;
    manualCheckInFlight = false;
    const latest = (info && info.version) || app.getVersion();

    broadcastUpdateStatus({
      status: 'up-to-date',
      version: latest,
      message: `${APP_NAME} v${app.getVersion()} is up to date.`,
    });

    if (wasManual && mainWindow && !mainWindow.isDestroyed()) {
      await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'No Updates Available',
        message: `You’re up to date!`,
        detail: `${APP_NAME} v${app.getVersion()} is currently the latest release on GitHub.`,
        buttons: ['OK'],
      });
    }
  });

  autoUpdater.on('download-progress', (progress) => {
    const pct = Math.max(0, Math.min(100, Math.round(progress?.percent || 0)));
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(pct / 100);
    }
    broadcastUpdateStatus({
      status: 'downloading',
      percent: pct,
      bytesPerSecond: progress?.bytesPerSecond || 0,
      message: `Downloading update… ${pct}%`,
    });
  });

  autoUpdater.on('update-downloaded', async (info) => {
    const nextVersion = (info && info.version) || lastUpdateState.version || 'latest';
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(-1);
    }

    broadcastUpdateStatus({
      status: 'downloaded',
      version: nextVersion,
      percent: 100,
      message: `v${nextVersion} downloaded and ready to install.`,
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Update Ready to Install',
        message: `${APP_NAME} v${nextVersion} has been downloaded`,
        detail: 'Restart the app now to apply the update. Your lesson progress is saved automatically.',
        buttons: ['Restart & Install', 'Install on Next Quit'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) {
        autoUpdater.quitAndInstall();
      }
    }
  });

  autoUpdater.on('error', async (err) => {
    const wasManual = manualCheckInFlight;
    manualCheckInFlight = false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(-1);
    }
    const rawMsg = err instanceof Error ? err.message : 'Unable to reach GitHub Releases.';
    const friendlyMsg = rawMsg.includes('ENOENT') || rawMsg.includes('app-update.yml')
      ? 'Auto-updates work inside the packaged macOS .dmg build once published to GitHub Releases.'
      : rawMsg;

    broadcastUpdateStatus({
      status: 'error',
      message: friendlyMsg,
    });

    if (wasManual && mainWindow && !mainWindow.isDestroyed()) {
      const repoInfoNow = resolveGitHubRepo();
      const buttons = repoInfoNow.configured ? ['Open GitHub Releases', 'OK'] : ['OK'];
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'Update Check Failed',
        message: 'Could not check for updates from GitHub',
        detail: friendlyMsg,
        buttons,
        defaultId: buttons.length - 1,
      });
      if (repoInfoNow.configured && response === 0) {
        const url = `https://github.com/${repoInfoNow.owner}/${repoInfoNow.repo}/releases`;
        if (isSafeHttpsUrl(url)) {
          await shell.openExternal(url);
        }
      }
    }
  });
}

async function triggerCheckForUpdates({ manual = false } = {}) {
  if (macUpdater) {
    return macUpdater.checkForUpdates({ manual });
  }

  const repoInfo = resolveGitHubRepo();
  if (!app.isPackaged) {
    const msg =
      'Running in local development mode. Package the macOS .dmg and publish a GitHub Release to test live updates.';
    broadcastUpdateStatus({ status: 'dev-mode', message: msg });
    if (manual && mainWindow && !mainWindow.isDestroyed()) {
      await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Check for Updates',
        message: 'Development Preview Mode',
        detail: msg,
        buttons: ['OK'],
      });
    }
    return { started: false, reason: msg };
  }

  if (!repoInfo.configured && !fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'))) {
    const msg =
      'GitHub repository is not configured yet. Set repository in package.json (or GITHUB_OWNER/GITHUB_REPO) before building the .dmg.';
    broadcastUpdateStatus({ status: 'error', message: msg });
    if (manual && mainWindow && !mainWindow.isDestroyed()) {
      await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Configure GitHub Updates',
        message: 'GitHub Releases repository not set',
        detail: msg,
        buttons: ['OK'],
      });
    }
    return { started: false, reason: msg };
  }

  manualCheckInFlight = manual;
  try {
    await autoUpdater.checkForUpdates();
    return { started: true };
  } catch (err) {
    manualCheckInFlight = false;
    const message = err instanceof Error ? err.message : 'Update check failed.';
    broadcastUpdateStatus({ status: 'error', message });
    return { started: false, reason: message };
  }
}

async function triggerDownloadUpdate() {
  if (macUpdater) {
    return macUpdater.downloadUpdate();
  }

  try {
    broadcastUpdateStatus({
      status: 'downloading',
      percent: 0,
      message: 'Starting update download from GitHub…',
    });
    await autoUpdater.downloadUpdate();
    return { started: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Download failed.';
    broadcastUpdateStatus({ status: 'error', message });
    return { started: false, reason: message };
  }
}

/**
 * Builds the native macOS top-left menu bar with "Check for Updates…"
 * right under the "Learn to Code" application menu.
 */
function buildApplicationMenu() {
  const isMac = process.platform === 'darwin';
  const repoInfo = resolveGitHubRepo();

  const template = [
    ...(isMac
      ? [
          {
            label: APP_NAME,
            submenu: [
              { role: 'about', label: `About ${APP_NAME}` },
              { type: 'separator' },
              {
                label: 'Check for Updates…',
                click: () => {
                  void triggerCheckForUpdates({ manual: true });
                },
              },
              { type: 'separator' },
              {
                label: 'Settings…',
                accelerator: 'Cmd+,',
                click: () => {
                  if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('desktop:open-settings');
                  }
                },
              },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide', label: `Hide ${APP_NAME}` },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit', label: `Quit ${APP_NAME}` },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [isMac ? { role: 'close' } : { role: 'quit' }],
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
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(isMac
          ? [{ type: 'separator' }, { role: 'front' }]
          : [{ role: 'close' }]),
      ],
    },
    {
      role: 'help',
      submenu: [
        {
          label: 'Check for Updates…',
          click: () => {
            void triggerCheckForUpdates({ manual: true });
          },
        },
        ...(repoInfo.configured
          ? [
              {
                label: 'View GitHub Releases',
                click: () => {
                  const url = `https://github.com/${repoInfo.owner}/${repoInfo.repo}/releases`;
                  if (isSafeHttpsUrl(url)) {
                    void shell.openExternal(url);
                  }
                },
              },
            ]
          : []),
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

async function createMainWindow() {
  let targetUrl = process.env.ELECTRON_DEV_URL;

  if (!targetUrl) {
    const distDir = path.join(__dirname, '..', 'dist');
    localServer = await startDesktopServer({ distDir });
    targetUrl = localServer.url;
  }

  localOrigin = new URL(targetUrl).origin;

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: APP_NAME,
    backgroundColor: '#0f172a',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  // Restrict external links safely to https: URLs opened in the system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpsUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      const parsed = new URL(url);
      if (parsed.origin === localOrigin) return;
      event.preventDefault();
      if (parsed.protocol === 'https:') {
        void shell.openExternal(url);
      }
    } catch {
      event.preventDefault();
    }
  });

  await mainWindow.loadURL(targetUrl);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Register narrow IPC handlers for Settings modal & update banner
ipcMain.handle('desktop:get-version', () => app.getVersion());
ipcMain.handle('desktop:get-repo-config', () => resolveGitHubRepo());
ipcMain.handle('desktop:check-for-updates', () => triggerCheckForUpdates({ manual: true }));
ipcMain.handle('desktop:download-update', () => triggerDownloadUpdate());
ipcMain.handle('desktop:install-update', async () => {
  if (macUpdater) {
    return macUpdater.installUpdate({ relaunch: true });
  }
  autoUpdater.quitAndInstall();
});
ipcMain.handle('desktop:open-releases-page', async () => {
  const repoInfo = resolveGitHubRepo();
  if (!repoInfo.configured) return;
  const url = `https://github.com/${repoInfo.owner}/${repoInfo.repo}/releases`;
  if (isSafeHttpsUrl(url)) {
    await shell.openExternal(url);
  }
});

// Local-first atomic disk persistence IPC handlers (stored in macOS Application Support)
ipcMain.on('desktop:storage-read-all', (event) => {
  try {
    event.returnValue = getProgressStore().readAll();
  } catch {
    event.returnValue = {};
  }
});

ipcMain.on('desktop:storage-set', (event, { key, value } = {}) => {
  try {
    event.returnValue = getProgressStore().setKey(key, value);
  } catch {
    event.returnValue = false;
  }
});

ipcMain.on('desktop:storage-remove', (event, key) => {
  try {
    event.returnValue = getProgressStore().removeKey(key);
  } catch {
    event.returnValue = false;
  }
});

ipcMain.on('desktop:storage-flush', (event, snapshot) => {
  try {
    event.returnValue = getProgressStore().mergeAndFlush(snapshot);
  } catch {
    event.returnValue = false;
  }
});

ipcMain.on('desktop:storage-replace', (event, snapshot) => {
  try {
    event.returnValue = getProgressStore().replaceAll(snapshot);
  } catch {
    event.returnValue = false;
  }
});

ipcMain.handle('desktop:storage-info', () => {
  const store = getProgressStore();
  return {
    filePath: store.storeFile,
    dirPath: store.storeDir,
  };
});

ipcMain.handle('desktop:storage-reveal', async () => {
  const store = getProgressStore();
  if (fs.existsSync(store.storeFile)) {
    shell.showItemInFolder(store.storeFile);
  } else {
    fs.mkdirSync(store.storeDir, { recursive: true });
    await shell.openPath(store.storeDir);
  }
});

app.whenReady().then(async () => {
  buildApplicationMenu();
  configureAutoUpdater();
  await createMainWindow();

  // Quiet background check on launch for packaged macOS builds
  if (app.isPackaged) {
    setTimeout(() => {
      void triggerCheckForUpdates({ manual: false });
    }, 10000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', async () => {
  await closeLocalServerSafely();
});

app.on('will-quit', () => {
  if (macUpdater) {
    macUpdater.applyPendingOnQuit();
  }
});
