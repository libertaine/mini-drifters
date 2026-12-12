'use strict';

const { contextBridge, ipcRenderer } = require('electron');

if (process.isMainFrame
  && /^app:\/\/(mini-drifters|mini-drifters-ctrl-r2)\/index\.html$/.test(location.href)) {
  contextBridge.exposeInMainWorld('miniDriftersStandalone', {
    requestExit: () => ipcRenderer.invoke('mini-drifters:request-exit'),
  });
}
