const { contextBridge, ipcRenderer } = require('electron');

// Small, safe bridge: lets the page list displays, place the output window, and keep the screen awake.
contextBridge.exposeInMainWorld('resonanceDisplays', {
  list: () => ipcRenderer.invoke('displays:list'),
  prepare: (id, fullscreen) => ipcRenderer.invoke('displays:prepare', id, fullscreen),
  awake: (on) => ipcRenderer.invoke('power:block', !!on),
  onChange: (cb) => ipcRenderer.on('displays:changed', () => cb())
});
