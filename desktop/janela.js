/** Ponte entre a janela e o app: o mínimo que cada página precisa. */
const { contextBridge, ipcRenderer } = require('electron');

if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('tela', {
    open: (url) => ipcRenderer.invoke('endereco', String(url)),
    list: () => ipcRenderer.invoke('telas'),
    pick: (id) => ipcRenderer.send('tela', id),
    retry: (enter) => ipcRenderer.invoke('tentar', !!enter),
    host: () => ipcRenderer.invoke('casa'),
    hostOn: () => ipcRenderer.invoke('ligar'),
    update: () => ipcRenderer.send('atualizar'),
    last: () => ipcRenderer.invoke('ultimo'),
    auto: (on) => ipcRenderer.send('sozinho', !!on),
  });
} else if (window.top === window) {
  contextBridge.exposeInMainWorld('bismuto', {
    version: ipcRenderer.sendSync('versao'),
    update: () => ipcRenderer.send('atualizar'),
    badge: (n) => ipcRenderer.send('contador', Number(n) || 0),
    show: () => ipcRenderer.send('mostrar'),
  });
}

/*
 * A janela não tem barra do Windows: a faixa de cima é da página, serve pra arrastar, e os botões de fechar e minimizar
 * ficam por cima dela. A página reserva o lugar com --bar.
 */
if (window.top === window && /^(https?|file):$/.test(location.protocol)) {
  let root = null; // a página ainda não existe quando este arquivo roda
  let bar = null;
  let isFull = false;
  const full = (on) => { isFull = on; if (!root) return; root.style.setProperty('--bar', on ? '0px' : 'env(titlebar-area-height, 36px)'); bar.style.display = on ? 'none' : ''; };
  let was = null;
  // janelinha aberta escurece o fundo, e aí os botões ficam claros
  const tint = () => { const dark = !root.hasAttribute('data-light') || !!document.querySelector('dialog[open]'); if (dark !== was) ipcRenderer.send('barra', was = dark); };
  const start = () => {
    root = document.documentElement;
    bar = document.createElement('div');
    bar.className = 'bz-barra';
    bar.setAttribute('aria-hidden', 'true');
    Object.assign(bar.style, { position: 'fixed', top: 0, left: 0, right: 0, height: 'var(--bar)', zIndex: 60 });
    bar.style.setProperty('-webkit-app-region', 'drag');
    root.classList.add('janela');
    full(isFull);
    document.body.append(bar);
    new MutationObserver(tint).observe(root, { subtree: true, attributes: true, attributeFilter: ['data-light', 'open'] });
    tint();
  };
  document.addEventListener('DOMContentLoaded', start);
  ipcRenderer.on('cheia', (_e, on) => full(on));
}
