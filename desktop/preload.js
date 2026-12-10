// Gives the game page a small, safe bridge for desktop-only features (display mode, quitting).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isFullScreen: () => ipcRenderer.sendSync('display:get'),
  setFullScreen: on => ipcRenderer.send('display:set', !!on),
  onFullScreen: callback => ipcRenderer.on('display:changed', (_event, on) => callback(!!on)),
  quit: () => ipcRenderer.send('app:quit')
});
