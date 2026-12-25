const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('reystreamDesktop', {
  isDesktop: true,
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('window:is-fullscreen'),
  getVersion: () => ipcRenderer.invoke('app:version'),
});
