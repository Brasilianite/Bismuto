/** Ponte entre a janela e o app: o mínimo que cada página precisa. */
const { contextBridge, ipcRenderer } = require('electron');

if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('tela', {
    open: (url) => ipcRenderer.invoke('endereco', String(url)),
    list: () => ipcRenderer.invoke('telas'),
    pick: (id) => ipcRenderer.send('tela', id),
  });
} else if (window.top === window) {
  contextBridge.exposeInMainWorld('bismuto', {
    version: ipcRenderer.sendSync('versao'),
    update: () => ipcRenderer.send('atualizar'),
    badge: (n) => ipcRenderer.send('contador', Number(n) || 0),
    show: () => ipcRenderer.send('mostrar'),
  });
}
