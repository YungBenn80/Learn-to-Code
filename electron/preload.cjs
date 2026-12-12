const { contextBridge, ipcRenderer } = require('electron');

/**
 * Strict, minimal IPC bridge exposed to the renderer process.
 * Never exposes raw ipcRenderer or Node APIs.
 */
contextBridge.exposeInMainWorld('desktopUpdater', {
  isDesktop: true,
  platform: process.platform,
  getAppVersion: () => ipcRenderer.invoke('desktop:get-version'),
  getRepoConfig: () => ipcRenderer.invoke('desktop:get-repo-config'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-updates'),
  downloadUpdate: () => ipcRenderer.invoke('desktop:download-update'),
  installUpdate: () => ipcRenderer.invoke('desktop:install-update'),
  openReleasesPage: () => ipcRenderer.invoke('desktop:open-releases-page'),
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('desktop:update-status', listener);
    return () => ipcRenderer.removeListener('desktop:update-status', listener);
  },
  onOpenSettings: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = () => callback();
    ipcRenderer.on('desktop:open-settings', listener);
    return () => ipcRenderer.removeListener('desktop:open-settings', listener);
  },
});

contextBridge.exposeInMainWorld('desktopStorage', {
  isDiskBacked: true,
  readAllSync: () => ipcRenderer.sendSync('desktop:storage-read-all'),
  setItemSync: (key, value) => ipcRenderer.sendSync('desktop:storage-set', { key, value }),
  removeItemSync: (key) => ipcRenderer.sendSync('desktop:storage-remove', key),
  flushSync: (snapshot) => ipcRenderer.sendSync('desktop:storage-flush', snapshot),
  replaceAllSync: (snapshot) => ipcRenderer.sendSync('desktop:storage-replace', snapshot),
  getStorageInfo: () => ipcRenderer.invoke('desktop:storage-info'),
  revealInFinder: () => ipcRenderer.invoke('desktop:storage-reveal'),
});
