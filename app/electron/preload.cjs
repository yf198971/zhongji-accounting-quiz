const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getVersion: () => ipcRenderer.invoke('app:version'),
  saveJson: (name, content) => ipcRenderer.invoke('dialog:save-json', name, content),
  openJson: () => ipcRenderer.invoke('dialog:open-json'),
  pickPaths: (mode) => ipcRenderer.invoke('dialog:pick-paths', mode),
  readFileB64: (path) => ipcRenderer.invoke('file:read-b64', path),
})
