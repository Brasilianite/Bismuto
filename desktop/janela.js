/** Ponte entre a janela e o app: o mínimo que cada página precisa. */
const { contextBridge, ipcRenderer, webFrame } = require('electron');

if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('tela', {
    open: (url) => ipcRenderer.invoke('endereco', String(url)),
    list: () => ipcRenderer.invoke('telas'),
    pick: (id, sound) => ipcRenderer.send('tela', id, !!sound),
    sound: () => ipcRenderer.invoke('telas-som'),
    retry: (enter) => ipcRenderer.invoke('tentar', enter === 'agora' ? enter : !!enter),
    host: () => ipcRenderer.invoke('casa'),
    hostOn: () => ipcRenderer.invoke('ligar'),
    guide: (what, data) => ipcRenderer.invoke('guia', String(what), data === undefined ? '' : String(data)),
    onStep: (fn) => ipcRenderer.on('guia-passo', (_e, text) => fn(String(text))),
    update: () => ipcRenderer.send('atualizar'),
    last: () => ipcRenderer.invoke('ultimo'),
    auto: (on) => ipcRenderer.send('sozinho', !!on),
    notice: () => ipcRenderer.invoke('aviso'),
    ready: (height) => ipcRenderer.send('aviso-pronto', Number(height)),
    answer: (n) => ipcRenderer.send('aviso-resposta', Number(n)),
  });
} else if (window.top === window) {
  contextBridge.exposeInMainWorld('bismuto', {
    popBar: true, // a janelinha da chamada já vem com os botões do Windows por cima da página
    version: ipcRenderer.sendSync('versao'),
    site: () => ipcRenderer.sendSync('site'), // o endereço de verdade: o da página é o da ponte
    entered: () => ipcRenderer.send('entrou'),
    update: () => ipcRenderer.send('atualizar'),
    host: () => ipcRenderer.invoke('casa-ver'),
    hostDo: (what) => ipcRenderer.invoke('casa-fazer', String(what)),
    copy: () => ipcRenderer.invoke('copia-ver'),
    copyDo: (what) => ipcRenderer.invoke('copia-fazer', String(what)),
    badge: (n) => ipcRenderer.send('contador', Number(n) || 0),
    show: () => ipcRenderer.send('mostrar'),
    login: () => ipcRenderer.invoke('entrada'),
    remember: (login) => ipcRenderer.send('lembrar', login ? { mail: String(login.mail), pass: String(login.pass) } : null),
  });
}

/*
 * A janela não tem barra do Windows: por cima da página fica a faixa do app (tela/barra.html), de arrastar e com os
 * botões. A página pinta o fundo e reserva o lugar com --bar. No Mac a faixa é a do sistema.
 */
if (window.top === window && /^(https?|file):$/.test(location.protocol)) {
  const MAC = process.platform === 'darwin';
  let root = null; // a página ainda não existe quando este arquivo roda
  let bar = null;
  let isFull = false;
  const full = (on) => { isFull = on; if (!root) return; root.style.setProperty('--bar', on ? '0px' : MAC ? 'env(titlebar-area-height, 36px)' : 36 / webFrame.getZoomFactor() + 'px'); bar.style.display = on ? 'none' : ''; };
  let was = '';
  /* As cores do tema da página, pra as janelas do app (avisos, escolher a tela, sem conexão) saírem iguais. */
  const COLORS = ['--bg', '--bg-2', '--panel', '--panel-2', '--line', '--line-2', '--text', '--text-2', '--muted', '--brand-text', '--lima', '--floresta', '--oliva'];
  const colors = () => { const css = getComputedStyle(root); return { light: root.hasAttribute('data-light'), ...Object.fromEntries(COLORS.map((k) => [k, css.getPropertyValue(k).trim()])) }; };
  const dress = () => {
    const c = ipcRenderer.sendSync('cores');
    if (!c) return;
    for (const k of COLORS) if (c[k]) root.style.setProperty(k, c[k]);
    root.toggleAttribute('data-light', !!c.light);
  };
  // janelinha aberta escurece o fundo, e aí os botões ficam claros
  const tint = () => {
    const dark = !root.hasAttribute('data-light') || !!document.querySelector('dialog[open]');
    // o site já se vestiu? então dá pra saber se a pessoa quer o mouse da marca
    const mouse = root.dataset.season === undefined ? null : !!root.style.getPropertyValue('--cur-arrow');
    const look = mouse === null ? null : { ...colors(), cur: root.dataset.cur || '' }; // cur: a cor que a pessoa escolheu pro mouse
    if (was !== (was = JSON.stringify([dark, mouse, look]))) ipcRenderer.send('barra', dark, mouse, look);
  };
  const cursors = () => {
    const m = ipcRenderer.sendSync('mouse');
    root.classList.toggle('sem-mouse', !m);
    if (m && m !== true) for (const [k, v] of Object.entries(m)) root.style.setProperty(k, v);
  };
  const start = () => {
    root = document.documentElement;
    if (location.protocol === 'file:') dress();
    if (/\/aviso\.html$/.test(location.pathname)) { cursors(); return; } // aviso não tem faixa
    bar = document.createElement('div');
    bar.className = 'bz-barra';
    bar.setAttribute('aria-hidden', 'true');
    Object.assign(bar.style, { position: 'fixed', top: 0, left: 0, right: 0, height: 'var(--bar)', zIndex: 60 });
    if (MAC) bar.style.setProperty('-webkit-app-region', 'drag');
    root.classList.add('janela');
    if (location.protocol === 'file:') cursors();
    full(isFull);
    document.body.append(bar);
    new MutationObserver(tint).observe(root, { subtree: true, attributes: true, attributeFilter: ['data-light', 'data-theme', 'data-season', 'data-cur', 'open'] });
    tint();
    window.addEventListener('resize', () => full(isFull)); // mudar o tamanho da letra não muda a faixa
  };
  document.addEventListener('DOMContentLoaded', start);
  ipcRenderer.on('cheia', (_e, on) => full(on));
}
