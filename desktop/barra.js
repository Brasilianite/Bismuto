/** Ponte da faixa de cima da janela: o que a pessoa fez nela, e como ela tem que estar. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('barra', {
  say: (what) => ipcRenderer.send('janela', String(what)),
  state: (cb) => ipcRenderer.on('estado', (_e, s) => cb(s)),
});
