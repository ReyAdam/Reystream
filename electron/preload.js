const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('reystreamDesktop', {
  isDesktop: true,
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('window:is-fullscreen'),
  getVersion: () => ipcRenderer.invoke('app:version'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadAndInstallUpdate: () => ipcRenderer.invoke('update:download-install'),
  cancelUpdateDownload: () => ipcRenderer.invoke('update:cancel'),
  openReleasePage: url => ipcRenderer.invoke('update:open-release', url),
  onUpdateAvailable: cb => {
    if (typeof cb !== 'function') return () => { };
    const listener = (_event, info) => cb(info);
    ipcRenderer.on('update:available', listener);
    return () => ipcRenderer.removeListener('update:available', listener);
  },
  onUpdateProgress: cb => {
    if (typeof cb !== 'function') return () => { };
    const listener = (_event, progress) => cb(progress);
    ipcRenderer.on('update:progress', listener);
    return () => ipcRenderer.removeListener('update:progress', listener);
  },
});
