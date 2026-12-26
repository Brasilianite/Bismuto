/*
 * Avisos e perguntas do app com a cara do Bismuto, no lugar da caixa do Windows.
 *   tell({ icon, title, text, buttons, cancel }) -> o número do botão escolhido
 * icon: 'certo' | 'novo' | 'pergunta' | 'erro'. O primeiro botão é o principal; fechar a janela vale `cancel`.
 */
const { BrowserWindow, ipcMain } = require('electron');
const path = require('path');

/** owner(): a janela do app, pra o aviso abrir no meio dela. back(): a cor de fundo, do tema da pessoa. */
function createNotices({ owner, icon, back }) {
  const open = new Map(); // webContents.id -> { w, data, done }
  function tell({ icon: kind = 'certo', title, text = '', buttons = ['Pronto'], cancel = buttons.length - 1 }) {
    for (const o of open.values()) if (o.data.title === title) { o.w.focus(); return o.answer; } // o mesmo aviso duas vezes: mostra o que já está aberto
    const parent = owner();
    const on = parent && parent.isVisible() && !parent.isMinimized() ? parent : undefined;
    const w = new BrowserWindow({
      parent: on, modal: !!on, width: 440, height: 340, useContentSize: true, show: false, frame: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
      title, icon, backgroundColor: back(),
      webPreferences: { preload: path.join(__dirname, 'janela.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    const id = w.webContents.id;
    const answer = new Promise((ok) => {
      let said = cancel;
      open.set(id, { w, data: { kind, title, text, buttons, cancel }, done: (n) => { if (buttons[n] !== undefined) said = n; if (!w.isDestroyed()) w.close(); } });
      w.on('closed', () => { open.delete(id); if (on && !on.isDestroyed()) on.focus(); ok(said); });
    });
    open.get(id).answer = answer;
    w.loadFile(path.join(__dirname, 'tela', 'aviso.html')).catch(() => {});
    return answer;
  }
  ipcMain.handle('aviso', (e) => open.get(e.sender.id)?.data || null);
  /** A página diz a altura que precisa, e só então a janela aparece. */
  ipcMain.on('aviso-pronto', (e, height) => {
    const o = open.get(e.sender.id);
    if (!o || o.w.isDestroyed()) return;
    o.w.setContentSize(440, Math.max(160, Math.min(640, Math.ceil(Number(height)) || 340)));
    const p = o.w.getParentWindow();
    if (p) { // o Windows abre janela filha no meio da tela, não no meio da janela
      const [a, b] = [p.getBounds(), o.w.getBounds()];
      o.w.setPosition(Math.round(a.x + (a.width - b.width) / 2), Math.round(a.y + (a.height - b.height) / 2));
    } else o.w.center();
    o.w.show();
  });
  ipcMain.on('aviso-resposta', (e, n) => open.get(e.sender.id)?.done(Number(n)));
  return tell;
}
module.exports = { createNotices };
