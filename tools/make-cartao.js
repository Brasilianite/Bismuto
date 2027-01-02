// Gera web/images/cartao.jpg: o que aparece quando alguém manda o link do Bismuto. É a logo em cima do fundo de cristais da
// tela de entrar, no tamanho que os outros apps pedem (1200x630). Rodar com o Electron: npm run cartao
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const [W, H] = [1200, 630];
const read = (f) => fs.readFileSync(path.join(root, 'web', f), 'utf8');
const facets = /^function facets\([\s\S]*?^}/m.exec(read('js/ui.js'))[0]; // o mesmo desenho da tela de entrar
const logo = fs.readFileSync(path.join(root, 'web', 'images', 'logoBrasilianite.png')).toString('base64');
const html = `<!doctype html><html data-theme="bismuto" data-dark><style>${read('css/base.css')}${read('css/social.css')}
  html, body { margin: 0; overflow: hidden; scrollbar-gutter: auto; }
  .c { position: relative; width: ${W}px; height: ${H}px; background: var(--floresta); overflow: hidden; }
  .c .facets { position: absolute; inset: 0; width: 100%; height: 100%; opacity: .62; }
  .c::after { content: ''; position: absolute; inset: 0; background: radial-gradient(closest-side, rgb(21 25 37 / .72), rgb(21 25 37 / .28) 70%, rgb(21 25 37 / .12)); }
  .c img { position: absolute; z-index: 1; inset: 0; margin: auto; height: 610px; filter: drop-shadow(0 18px 30px rgb(0 0 0 / .45)); }
</style><div class="c" id="c"><img src="data:image/png;base64,${logo}" /></div><script>${facets}
document.getElementById('c').insertAdjacentHTML('afterbegin', facets('brasilianite', 14, 7));</script></html>`;

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: W, height: H, useContentSize: true, webPreferences: { offscreen: true } });
  const tmp = path.join(app.getPath('temp'), `bismuto-cartao-${process.pid}.html`);
  fs.writeFileSync(tmp, html);
  await w.loadFile(tmp);
  await w.webContents.executeJavaScript('Promise.all([...document.images].map((i) => i.decode()))');
  await new Promise((r) => setTimeout(r, 400));
  const pic = await w.webContents.capturePage();
  fs.rmSync(tmp);
  const out = path.join(root, 'web', 'images', 'cartao.jpg');
  fs.writeFileSync(out, pic.toJPEG(90));
  console.log('web/images/cartao.jpg', pic.getSize(), Math.round(fs.statSync(out).size / 1024) + ' KB');
  app.exit(0);
});
