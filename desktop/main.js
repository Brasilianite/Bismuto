/*
 * Bismuto no computador: uma janela pro endereço do seu Bismuto, que fica na bandeja e avisa de mensagem e chamada.
 * O app não guarda conta nem conversa por conta própria: tudo é do site, na sessão desta janela.
 * As atualizações vêm só das versões publicadas no GitHub, e só entram quando a pessoa aceita.
 */
const { app, BrowserWindow, Menu, Notification, Tray, WebContentsView, clipboard, desktopCapturer, dialog, ipcMain, nativeImage, safeStorage, screen, session, shell } = require('electron');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const { createNotices } = require('./aviso');
const { createHost, isOwn } = require('./servidor');
const { createBridge } = require('./ponte');
const { createPull } = require('./copia');
const { move } = require('./mudanca');
const meeting = require('./encontro');
const setup = require('./instalar');

const TELA = path.join(__dirname, 'tela', 'index.html');
const CFG = path.join(app.getPath('userData'), 'bismuto.json');
let cfg = {};
try { cfg = JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch { /* primeira vez */ }
const save = (c) => { Object.assign(cfg, c); fs.mkdirSync(path.dirname(CFG), { recursive: true }); fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2)); };

let pop = null; // a janelinha da chamada, que muda de cor com o tema
const popInk = () => (popDark ? '#F8F7F1' : '#242B3D');
let popDark = true;
const calls = new WeakSet(); // as janelinhas da chamada e da transmissão
const ICON = path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png');
let win = null;
let tray = null;
const tell = createNotices({ owner: () => win, icon: ICON, back: () => color('--panel', '#202635') });
let quitting = false;
let unread = 0;
/*
 * Onde a página abre. Um Bismuto que sabe provar quem é (cfg.id) abre pela ponte, num endereço que não muda; cfg.url é por onde
 * se chega nele agora. Um servidor antigo, sem id, abre direto no endereço dele.
 */
const bridge = createBridge({ down: () => hunt() });
const originOf = (url) => { try { return new URL(url).origin; } catch { return ''; } };
const home = () => (cfg.id ? bridge.origin(cfg.id) : originOf(cfg.url));
const isHome = (url) => { try { return !!home() && new URL(url).origin === home(); } catch { return false; } };
const fromHome = (e) => isHome(e.senderFrame?.url);
const fromTela = (e) => !!e.senderFrame?.url.startsWith('file:');
/** Só endereço de site vai pro navegador: nunca um arquivo ou outro programa. */
const outside = (url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); };

function show() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
// ---------- achar o Bismuto ----------
const local = () => `http://localhost:${cfg.porta || 8790}/`; // quando ele é hospedado neste mesmo computador
/** As configurações públicas do Bismuto em `base`, ou null se não tiver um lá. */
async function ask(base, ms = 12000) {
  try {
    const j = await (await fetch(base + 'api/config', { signal: AbortSignal.timeout(ms) })).json();
    return j && typeof j === 'object' && 'firebase' in j ? j : null;
  } catch { return null; }
}
const projectOf = (j) => j?.firebase?.projectId || '';
/** Quem está em `base`: { url, id, project }, ou null. Quem diz ter um id e não prova não é ninguém. */
async function who(base, ms) {
  const j = await ask(base, ms);
  if (!j) return null;
  if (j.id && !(await meeting.prove(base, j.id, ms))) return null;
  return { url: base, id: j.id || '', project: projectOf(j) };
}
let asked = { at: 0, n: 0 }; // o plano grátis do Firestore tem limite de leituras por dia: quem espera muito pergunta menos
async function atMeeting(now) {
  if (!cfg.ponto?.doc || cfg.ponto.id !== cfg.id) return null;
  if (!now && Date.now() - asked.at < (asked.n < 20 ? 15000 : 120000)) return null;
  asked = { at: Date.now(), n: asked.n + 1 };
  const m = await meeting.meet(cfg.ponto);
  if (!m || m.at < (cfg.ponto.at || 0)) return null; // mais velho que o último que eu vi: alguém repetiu um antigo
  const w = await who(m.url);
  if (w?.id !== cfg.id) return null;
  save({ ponto: { ...cfg.ponto, at: m.at } });
  return w;
}
/** O último Bismuto: no endereço guardado, neste computador ou no que estiver no ponto de encontro. */
async function find(now) {
  const near = cfg.url === local() ? null : who(local(), 2500);
  const far = await who(cfg.url);
  if (far && (!cfg.id || far.id === cfg.id)) return far;
  const n = await near;
  if (n && (cfg.id ? n.id === cfg.id : !cfg.project || n.project === cfg.project)) return n;
  return cfg.id ? atMeeting(now) : null;
}
let finding = null;
let found = { at: 0, w: null }; // o que a última procura achou: quem entra logo depois não procura tudo de novo
const locate = (now) => (finding ||= find(now).then((w) => { found = { at: Date.now(), w }; return w; }).finally(() => { finding = null; }));
/** Passa a usar o Bismuto `w` e devolve onde a página abre. Login e conversas vão junto quando esse lugar muda. */
let using = Promise.resolve();
const use = (w) => (using = using.catch(() => {}).then(() => enter(w)));
async function enter(w) {
  asked = { at: 0, n: 0 };
  if (!w.id) { save({ url: w.url, id: '', project: w.project }); return w.url; }
  const port = await bridge.start(cfg.ponte || 47810);
  const to = bridge.set(w.id, w.url);
  let from = cfg.dados?.[w.id] || '';
  if (!from && !cfg.id && cfg.url) {
    // vinha de um Bismuto sem id. No mesmo endereço, ou neste computador, é ele; noutro, só a pessoa sabe dizer
    const old = originOf(cfg.url);
    if (old === originOf(w.url) || (w.url === local() && cfg.project === w.project)) from = old;
    else if (cfg.project === w.project && await tell({ icon: 'pergunta', title: 'É o mesmo Bismuto de antes?', text: `O endereço mudou de\n${new URL(cfg.url).host}\npra\n${new URL(w.url).host}\n\nSe for, seu login e suas conversas vão junto. Só confirme se foi quem hospeda o seu Bismuto que te passou ele.`, buttons: ['É o mesmo', 'Não é'], cancel: 1 }) === 0) from = old;
  }
  if (from && from !== to) {
    try { await move(from, to); } catch (e) {
      console.error('[mudança]', e.message);
      if (!cfg.id && from === originOf(w.url)) { save({ url: w.url, project: w.project }); return w.url; } // ainda dá pra abrir como antes
      throw new Error('Não consegui levar seu login e suas conversas pro endereço novo. Feche o app e abra de novo');
    }
  }
  save({
    url: w.url, id: w.id, project: w.project, ponte: port, dados: { ...cfg.dados, [w.id]: to },
    ponto: cfg.ponto?.id === w.id ? cfg.ponto : undefined,
    entrada: cfg.entrada && from && cfg.entrada.em === from ? { ...cfg.entrada, em: to } : cfg.entrada,
  });
  return to + '/';
}
/** A ponte não achou ninguém do outro lado: procura o endereço novo sem tirar a pessoa da página. */
let hunted = 0;
async function hunt() {
  if (opening || finding || Date.now() - hunted < 3000) return;
  hunted = Date.now();
  const w = await locate();
  if (w && w.id && w.id === cfg.id && w.url !== cfg.url) await use(w).catch(() => {});
}
/** Depois de entrar, guarda o cartão do ponto de encontro. Logo que o servidor liga ele pode ainda não ter um. */
let carding = null;
async function getCard(tries = 0) {
  clearTimeout(carding);
  const id = cfg.id;
  if (!id) return;
  const c = await session.defaultSession.fetch(home() + '/api/ponto', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)).then((j) => meeting.card(j, id), () => null);
  if (cfg.id !== id) return;
  if (c) save({ ponto: { ...c, doc: c.doc || (cfg.ponto?.doc ?? ''), at: cfg.ponto?.at || 0 } });
  if (!c?.doc && tries < 20) carding = setTimeout(() => getCard(tries + 1), 60000);
}
// ---------- hospedar neste computador ----------
const LOG = path.join(app.getPath('userData'), 'servidor.log');
const PROGRAM = app.isPackaged ? path.join(process.resourcesPath, 'servidor') : path.join(__dirname, '..');
const tunnel = (onProgress) => setup.getTunnel({ dir: path.join(app.getPath('userData'), 'tunel'), onProgress });
const host = createHost({ log: LOG, answers: () => ask(local(), 2500), changed: () => { if (tray) drawTray(); }, program: PROGRAM, tunnel: () => tunnel() });
/** A pasta do Bismuto. Pergunta só na primeira vez, ou se ela sumiu. */
async function house(again = false) {
  if (!again && cfg.casa && host.isHouse(cfg.casa)) return true;
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Onde está a pasta do Bismuto?', buttonLabel: 'Usar esta pasta', defaultPath: cfg.casa, properties: ['openDirectory'] });
  if (canceled || !filePaths[0]) return false;
  if (!host.isHouse(filePaths[0])) throw new Error('Não achei o Bismuto nessa pasta. Escolha a que tem o arquivo iniciar.js ou o bismuto.config.json');
  settle(filePaths[0]);
  return true;
}
const settle = (dir) => { host.addBackup(dir); save({ casa: dir, porta: host.portOf(dir), ligar: cfg.ligar ?? true }); };
async function hostOn() {
  if (!(await house())) return false;
  save({ porta: host.portOf(cfg.casa) });
  await host.start(cfg.casa);
  return true;
}
/** Quem nunca hospedou passa pela explicação e pela instalação guiada. */
const GUIDE = path.join(__dirname, 'tela', 'hospedar.html');
const guide = () => { show(); win.loadFile(GUIDE).catch(() => {}); };
const hostAlone = () => hostOn().catch((e) => tell({ icon: 'erro', title: 'Não consegui ligar o Bismuto', text: e.message }));
/** Só sai depois de confirmar: desligar tira o Bismuto do ar pra todo mundo. */
async function leave() {
  if (host.running) {
    if (await tell({ icon: 'pergunta', title: 'Sair e desligar o Bismuto?', text: 'Ele está hospedado por este app. Se você sair, ele fica fora do ar pra todo mundo até você ligar de novo. Fechar só a janela não desliga nada.', buttons: ['Continuar ligado', 'Sair e desligar'], cancel: 0 }) !== 1) return;
  }
  quitting = true;
  app.quit();
}

let opening = null;
/** Abre o Bismuto, ou a tela de sem conexão, que fica tentando. Só uma tentativa por vez. */
const open = (quiet = false, now = false) => (opening ||= (async () => {
  if (!quiet) await win?.loadFile(TELA, { query: { abrindo: '1' } }).catch(() => {});
  if (host.starting && cfg.url === local()) await host.starting.catch(() => {}); // ligou junto com o app
  const w = found.w && Date.now() - found.at < 8000 ? found.w : await locate(now);
  found = { at: 0, w: null };
  const url = w && await use(w).catch((e) => { tell({ icon: 'erro', title: 'Não consegui entrar', text: e.message }); return ''; });
  if (!win) return false;
  if (url) win.loadURL(url).catch(() => {}); // a falha chega em did-fail-load
  else if (!quiet) win.loadFile(TELA, { query: { falha: '1', url: cfg.url } }).catch(() => {});
  return !!url;
})().finally(() => { opening = null; }));
const load = () => (cfg.url ? open() : win.loadFile(TELA).catch(() => {}));
const lost = () => { if (!opening) win?.loadFile(TELA, { query: { falha: '1', url: cfg.url } }).catch(() => {}); };

// ---------- cópia de segurança neste computador ----------
/** Pedido ao Bismuto com a sessão que está aberta na janela. Devolve a resposta pra ir gravando aos poucos. */
async function asMe(method, url, { headers = {}, body } = {}) {
  const at = new URL(home());
  const jar = await session.defaultSession.cookies.get({ url: at.origin });
  return new Promise((ok, no) => {
    const req = (at.protocol === 'https:' ? https : http).request({
      hostname: cfg.id ? '127.0.0.1' : at.hostname, port: at.port || undefined, method, path: url, // o endereço da ponte só existe dentro do app
      headers: { Host: at.host, Origin: at.origin, Cookie: jar.map((c) => `${c.name}=${c.value}`).join('; '), 'User-Agent': 'Bismuto/' + app.getVersion(), ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) },
    }, ok);
    req.setTimeout(120000, () => req.destroy(new Error('O servidor demorou demais')));
    req.on('error', no);
    req.end(body);
  });
}
const copyDir = () => cfg.copia?.dir || path.join(app.getPath('documents'), 'Cópia do Bismuto');
const pull = createPull({ ask: asMe, dir: copyDir, at: cfg.copia?.at || 0, changed: () => { if (pull.state.at !== (cfg.copia?.at || 0)) save({ copia: { ...cfg.copia, at: pull.state.at } }); } });
const copyCheck = () => { if (home()) pull.check().catch(() => {}); };
ipcMain.handle('copia-ver', (e) => (fromHome(e) ? { ...pull.state, dir: copyDir() } : null));
ipcMain.handle('copia-fazer', async (e, what) => {
  if (!fromHome(e)) return;
  if (what === 'agora') { await pull.check(); if (pull.state.on) pull.run(); } // não espera acabar: a tela vai perguntando
  if (what === 'abrir') { fs.mkdirSync(copyDir(), { recursive: true }); shell.openPath(copyDir()); }
  if (what === 'trocar' && !pull.state.busy) {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Onde guardar a cópia do Bismuto?', buttonLabel: 'Guardar aqui', defaultPath: copyDir(), properties: ['openDirectory', 'createDirectory'] });
    if (!canceled && filePaths[0]) { save({ copia: { dir: filePaths[0], at: 0 } }); pull.state.at = 0; copyCheck(); }
  }
});

// ---------- a faixa de cima ----------
/*
 * Fica por cima da página, transparente, e é do app: em barra do Windows o mouse é sempre o do sistema. Por isso arrastar,
 * encostar nas bordas e os botões são feitos aqui. No Mac continua a do sistema.
 * O Chromium só mostra um mouse próprio se o desenho couber inteiro na página. Por isso a faixa passa das bordas da janela
 * (EDGE, igual em barra.css) e, com o mouse nela, ganha folga embaixo. Sem ele encolhe, pra não tomar os cliques da página.
 */
const BAR = 36;
const EDGE = 40;
const POP_BAR = 44; // a da janelinha da chamada, igual em web/css/chat.css
const MAC = process.platform === 'darwin';
let bar = null;
let dark = true;
let over = false; // o mouse está na faixa
/** O mouse das telas do app: false é o do sistema, true o da marca. Com uma cor escolhida no site, os desenhos já pintados. */
const drawn = { cur: '', set: true };
function mouseLook() {
  if (cfg.mouse === false) return false;
  const cur = /^#[0-9a-f]{6} #[0-9a-f]{6}$/i.test(cfg.cur || '') ? cfg.cur : '';
  if (cur !== drawn.cur) {
    const [top, low] = cur.split(' ');
    const art = (file, x, y, or) => `url("data:image/svg+xml,${encodeURIComponent(fs.readFileSync(path.join(__dirname, 'tela', file), 'utf8').replace('#F99BD1', top).replace('#36BABA', low))}") ${x} ${y}, ${or}`;
    drawn.cur = cur;
    drawn.set = !cur || { '--cur-arrow': art('seta.svg', 4, 3, 'default'), '--cur-hand': art('mao.svg', 12, 3, 'pointer'), '--cur-text': art('texto.svg', 16, 16, 'text') };
  }
  return drawn.set;
}
const paint = () => { if (win && bar) bar.webContents.send('estado', { dark, mouse: mouseLook(), max: win.isMaximized() }); };
const place = () => { if (win && bar) bar.setBounds({ x: -EDGE, y: -EDGE, width: win.contentView.getBounds().width + 2 * EDGE, height: EDGE + BAR + (over ? EDGE : 0) }); };
function addBar() {
  over = false;
  bar = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'barra.js'), partition: 'barra', contextIsolation: true, sandbox: true, nodeIntegration: false } });
  bar.setBackgroundColor('#00000000');
  win.contentView.addChildView(bar);
  place();
  bar.webContents.on('did-finish-load', paint);
  bar.webContents.loadFile(path.join(__dirname, 'tela', 'barra.html')).catch(() => {});
  win.contentView.on('bounds-changed', place);
  for (const ev of ['maximize', 'unmaximize']) win.on(ev, () => { place(); paint(); });
}
let grab = null; // arrastando: { at: onde pegou, box: a janela nessa hora, moved }
let loose = null; // o tamanho de antes de encostar numa borda
const moves = {
  entrar() { over = true; place(); },
  sair() { over = false; place(); },
  pegar() { grab = { at: screen.getCursorScreenPoint(), box: win.getBounds(), moved: false }; },
  mover() {
    if (!grab) return;
    const c = screen.getCursorScreenPoint();
    if (!grab.moved) {
      if (Math.hypot(c.x - grab.at.x, c.y - grab.at.y) < 5) return;
      grab.moved = true;
      const size = win.isMaximized() ? win.getNormalBounds() : loose;
      if (size) { // volta pro tamanho solto, com o mouse no mesmo ponto da faixa
        const x = Math.round(grab.at.x - ((grab.at.x - grab.box.x) / grab.box.width) * size.width);
        if (win.isMaximized()) win.unmaximize();
        grab.box = { x, y: grab.box.y, width: size.width, height: size.height };
      }
      loose = null;
    }
    // o tamanho vai junto: só com a posição a janela cresce sozinha em tela com escala
    win.setBounds({ ...grab.box, x: grab.box.x + c.x - grab.at.x, y: grab.box.y + c.y - grab.at.y });
  },
  soltar() {
    const g = grab;
    grab = null;
    win.webContents.focus();
    if (!g?.moved) return;
    const c = screen.getCursorScreenPoint();
    const { bounds: b, workArea: w } = screen.getDisplayNearestPoint(c);
    const left = c.x <= b.x + 1;
    if (c.y <= b.y + 1) win.maximize();
    else if (left || c.x >= b.x + b.width - 2) {
      const half = Math.round(w.width / 2);
      win.setBounds({ x: left ? w.x : w.x + half, y: w.y, width: left ? half : w.width - half, height: w.height });
      loose = { width: g.box.width, height: g.box.height };
    }
  },
  minimizar() { win.minimize(); },
  maximizar() { if (win.isMaximized()) win.unmaximize(); else win.maximize(); win.webContents.focus(); },
  fechar() { win.close(); },
};
ipcMain.on('janela', (e, what) => { if (win && bar && e.sender === bar.webContents && Object.hasOwn(moves, what)) moves[what](); });
ipcMain.on('mouse', (e) => { e.returnValue = mouseLook(); });
// As cores do último tema que a pessoa usou: { light, '--bg': '#151925', ... }. Vêm da página, então só entra cor.
const color = (k, or) => cfg.cores?.[k] || or;
function keepColors(c) {
  const next = { light: !!c.light };
  for (const [k, v] of Object.entries(c).slice(0, 30)) if (/^--[a-z0-9-]{1,20}$/.test(k) && /^#[0-9a-f]{6}$/i.test(v)) next[k] = v;
  if (!next['--bg'] || !next['--text'] || JSON.stringify(next) === JSON.stringify(cfg.cores)) return;
  save({ cores: next });
  win.setBackgroundColor(next['--bg']);
}
ipcMain.on('cores', (e) => { e.returnValue = (fromTela(e) && cfg.cores) || null; });
function createWindow() {
  const b = cfg.bounds || {};
  win = new BrowserWindow({
    width: b.width || 1280, height: b.height || 840, minWidth: 380, minHeight: 560, title: 'Bismuto', icon: ICON,
    titleBarStyle: 'hidden', titleBarOverlay: MAC,
    backgroundColor: color('--bg', '#151925'), autoHideMenuBar: true, show: !process.argv.includes('--escondido'),
    webPreferences: { preload: path.join(__dirname, 'janela.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  if (!MAC) addBar();
  if (cfg.max) win.maximize();
  win.on('close', (e) => {
    save({ max: win.isMaximized(), bounds: win.getNormalBounds() });
    if (quitting) return;
    e.preventDefault();
    win.hide();
    if (!cfg.told) { save({ told: true }); tray.displayBalloon?.({ title: 'O Bismuto continua aberto', content: 'Ele fica aqui na bandeja pra avisar de mensagens e chamadas.', icon: nativeImage.createFromPath(path.join(__dirname, 'icon.png')) }); }
  });
  win.on('closed', () => { win = bar = null; });
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    // janelinha da chamada ou da transmissão: por cima das outras, sem menu, com os botões do Windows dentro da faixa dela
    if (url === 'about:blank') return { action: 'allow', overrideBrowserWindowOptions: { alwaysOnTop: true, autoHideMenuBar: true, minWidth: 300, minHeight: 200, icon: ICON, backgroundColor: '#000000', titleBarStyle: 'hidden', titleBarOverlay: MAC || { color: '#00000000', symbolColor: popInk(), height: POP_BAR } } };
    outside(url);
    return { action: 'deny' };
  });
  wc.on('did-create-window', (w, { frameName }) => {
    calls.add(w.webContents);
    if (frameName === 'bzcall') { pop = w; w.on('closed', () => { if (pop === w) pop = null; }); }
    else if (!MAC) w.setTitleBarOverlay({ color: '#00000000', symbolColor: '#F8F7F1' }); // a transmissão é sempre preta
    w.removeMenu();
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e) => e.preventDefault());
  });
  wc.on('will-navigate', (e) => { if (!isHome(e.url) && !e.url.startsWith('file:')) { e.preventDefault(); outside(e.url); } });
  wc.on('did-fail-load', (_e, code, _d, url, main) => { if (main && code !== -3 && isHome(url)) lost(); });
  // a página de sem internet do próprio site responde 503: aqui quem cuida disso é o app
  wc.on('did-navigate', (_e, url, code) => {
    if (!isHome(url)) return;
    if (code === 503) lost();
    else if (code < 400) { told = false; save({ seen: Date.now() }); } // a tela de sem conexão conta quando foi a última vez
  });
  for (const [ev, on] of [['enter-full-screen', true], ['leave-full-screen', false]]) win.on(ev, () => { wc.send('cheia', on); bar?.setVisible(!on); });
  wc.on('context-menu', (_e, p) => {
    const items = [];
    if (p.isEditable) items.push({ role: 'cut', label: 'Recortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Colar' });
    else if (p.selectionText.trim()) items.push({ role: 'copy', label: 'Copiar' });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });
  load();
}

// ---------- bandeja e contador ----------
/** Bolinha lima com o contorno da marca, pro ícone da barra de tarefas. */
function dot() {
  const n = 32;
  const px = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - 15.5, y - 15.5);
    const a = Math.max(0, Math.min(1, 15.5 - d));
    const [r, g, b] = d > 12 ? [0x26, 0x35, 0x2B] : [0xA9, 0xD9, 0x43];
    px.set([b * a, g * a, r * a, 255 * a], (y * n + x) * 4); // o Electron espera a cor já multiplicada pela transparência
  }
  return nativeImage.createFromBitmap(px, { width: n, height: n });
}
function setBadge(n) {
  unread = Math.max(0, Math.min(9999, Number(n) || 0));
  tray?.setToolTip(unread ? `Bismuto, ${unread} sem ler` : 'Bismuto');
  if (process.platform === 'win32') win?.setOverlayIcon(unread ? dot() : null, unread ? `${unread} sem ler` : '');
  else app.setBadgeCount(unread);
}
const startsAlone = () => app.getLoginItemSettings({ args: ['--escondido'] }).openAtLogin;
function drawTray() {
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir o Bismuto', click: show },
    { label: 'Abrir junto com o computador', type: 'checkbox', checked: startsAlone(), click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked, args: ['--escondido'] }) },
    { label: 'Procurar atualização', click: () => look(true) },
    { label: 'Trocar o endereço', click: () => { show(); win.loadFile(TELA, { query: { url: cfg.url || '' } }); } },
    { type: 'separator' },
    ...(cfg.casa ? [
      { label: { desligado: 'Bismuto deste computador', ligando: 'Ligando o Bismuto...', ligado: 'Bismuto ligado por este app', desligando: 'Desligando o Bismuto...' }[host.state], enabled: false },
      host.running ? { label: 'Desligar', enabled: host.state === 'ligado', click: () => host.stop() } : { label: 'Ligar', enabled: host.state === 'desligado', click: hostAlone },
      { label: 'Copiar o endereço da internet', visible: /^https:/.test(host.site), click: () => clipboard.writeText(host.site) },
      { label: 'Ligar junto com o app', type: 'checkbox', checked: !!cfg.ligar, click: (i) => save({ ligar: i.checked }) },
      { label: 'Ver o registro', enabled: fs.existsSync(LOG), click: () => shell.openPath(LOG) },
      { label: 'Trocar a pasta', enabled: host.state === 'desligado', click: () => house(true).then(() => drawTray(), (e) => tell({ icon: 'erro', title: 'Essa pasta não serve', text: e.message })) },
    ] : [{ label: 'Hospedar neste computador', click: guide }]),
    { type: 'separator' },
    { label: 'Sair', click: leave },
  ]));
}

// ---------- atualização, só pelo GitHub e só com o sim da pessoa ----------
let updating = false;
async function look(asked = false) {
  if (updating) return;
  if (!app.isPackaged) { if (asked) tell({ title: 'Cópia de desenvolvimento', text: `Esta é a ${app.getVersion()}, aberta do código. Ela não se atualiza sozinha.` }); return; }
  updating = true;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.logger = null;
    const r = await autoUpdater.checkForUpdates();
    if (!r || !r.isUpdateAvailable) { if (asked) tell({ title: 'Você está na versão mais nova', text: `Bismuto ${app.getVersion()}. Quando sair outra, eu aviso aqui.` }); return; }
    const v = r.updateInfo.version;
    if (!asked && cfg.later === v) return; // já disse depois pra esta versão
    const response = await tell({ icon: 'novo', title: `Saiu o Bismuto ${v}`, text: `Você está na ${app.getVersion()}. Quer atualizar agora? O app fecha e abre de novo.${host.running ? ' O Bismuto hospedado aqui fica fora do ar nesse meio tempo e volta junto.' : ''}`, buttons: ['Atualizar agora', 'Depois', 'Ver o que mudou'], cancel: 1 });
    if (response === 2) outside(`https://github.com/Brasilianite/Bismuto/releases/tag/v${encodeURIComponent(v)}`);
    if (response !== 0) return save({ later: v });
    await autoUpdater.downloadUpdate();
    quitting = true;
    if (host.running) { save({ religar: true }); await host.stop(); } // o instalador fecharia ele no meio
    autoUpdater.quitAndInstall(true, true);
  } catch (e) {
    if (asked) tell({ icon: 'erro', title: 'Não consegui procurar a atualização', text: `Confira a internet e tente de novo.\n\n${e.message.split('\n')[0].slice(0, 200)}` });
  } finally { updating = false; }
}

// ---------- escolher o que mostrar na chamada ----------
let picking = null;
/** `audio`: a página também quer o som. No Windows dá pra mandar o do computador inteiro; a página é que tira o do próprio Bismuto. */
async function pickScreen(cb, audio) {
  if (picking) picking.done(null);
  const list = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 } });
  const w = new BrowserWindow({ parent: win || undefined, modal: true, width: 760, height: 560, resizable: false, minimizable: false, title: 'Compartilhar a tela', frame: false, icon: ICON, backgroundColor: color('--bg', '#151925'), autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'janela.js'), contextIsolation: true, sandbox: true } });
  const canHear = !!audio && process.platform === 'win32';
  let over = false;
  const done = (id, sound) => {
    if (over) return;
    over = true;
    picking = null;
    const s = list.find((x) => x.id === id);
    try { cb(s ? { video: s, ...(sound && canHear ? { audio: 'loopback' } : {}) } : null); } catch { /* sem escolha: a página recebe a recusa */ }
    if (!w.isDestroyed()) w.close();
  };
  picking = { id: w.webContents.id, done, sound: canHear, list: list.filter((s) => !s.thumbnail.isEmpty() && s.name !== 'Compartilhar a tela').map((s) => ({ id: s.id, name: s.name, screen: s.id.startsWith('screen:'), pic: s.thumbnail.toDataURL() })) };
  w.on('closed', () => done(null));
  w.loadFile(path.join(__dirname, 'tela', 'escolher.html'));
}
const picker = (e) => picking && e.sender.id === picking.id;
ipcMain.handle('telas', (e) => (picker(e) ? picking.list : []));
ipcMain.handle('telas-som', (e) => picker(e) && picking.sound);
ipcMain.on('tela', (e, id, sound) => { if (picker(e)) picking.done(id, sound === true); });

// ---------- conversa com a página ----------
ipcMain.on('versao', (e) => { e.returnValue = app.getVersion(); });
ipcMain.on('site', (e) => { e.returnValue = fromHome(e) ? originOf(cfg.url) : ''; });
ipcMain.on('entrou', (e) => { if (fromHome(e)) { getCard(); setTimeout(copyCheck, 30000); } });
ipcMain.on('contador', (e, n) => { if (fromHome(e)) setBadge(n); });
ipcMain.on('mostrar', (e) => { if (fromHome(e)) show(); });
/*
 * E-mail e senha de quem pediu pra lembrar, cifrados pelo próprio Windows: só abrem nesta conta do computador.
 * Ficam presos ao endereço em que foram usados. O do túnel de teste muda, então num endereço novo a pessoa decide:
 * sem perguntar, qualquer site que imitasse o Bismuto levaria a senha.
 */
const refused = new Set(); // endereços em que a pessoa não quis, até fechar o app
ipcMain.handle('entrada', async (e) => {
  if (!fromHome(e) || !cfg.entrada || !safeStorage.isEncryptionAvailable()) return null;
  const at = home();
  let login;
  try { login = JSON.parse(safeStorage.decryptString(Buffer.from(cfg.entrada.dados, 'base64'))); } catch { save({ entrada: undefined }); return null; } // de outro computador
  if (cfg.entrada.em !== at) {
    if (refused.has(at)) return null;
    const yes = await tell({ icon: 'pergunta', title: 'Usar suas credenciais aqui?', text: `Você guardou a entrada de ${login.mail} em outro endereço, e este é novo:\n${new URL(cfg.url).host}\n\nSó use se foi quem hospeda o seu Bismuto que te passou ele.`, buttons: ['Usar aqui', 'Agora não'] }) === 0;
    if (!yes || home() !== at || !fromHome(e)) { refused.add(at); return null; }
    save({ entrada: { ...cfg.entrada, em: at } });
  }
  return login;
});
ipcMain.on('lembrar', (e, login) => {
  if (!fromHome(e)) return;
  if (!login || typeof login.mail !== 'string' || typeof login.pass !== 'string' || !safeStorage.isEncryptionAvailable()) return save({ entrada: undefined });
  save({ entrada: { em: home(), dados: safeStorage.encryptString(JSON.stringify({ mail: login.mail, pass: login.pass })).toString('base64') } });
});
ipcMain.on('atualizar', (e) => { if (fromHome(e) || fromTela(e)) look(true); });
/** A página diz se o fundo é escuro e, quando é o site, se a pessoa quer o mouse da marca e as cores do tema. */
ipcMain.on('barra', (e, isDark, mouse, look) => {
  if (!win || e.sender !== win.webContents) return;
  dark = !!isDark;
  if (fromHome(e) && popDark !== dark) { popDark = dark; if (pop && !MAC) pop.setTitleBarOverlay({ color: '#00000000', symbolColor: popInk() }); }
  if (typeof mouse === 'boolean' && fromHome(e) && mouse !== (cfg.mouse !== false)) save({ mouse });
  if (look && typeof look === 'object' && fromHome(e)) { if (typeof look.cur === 'string' && look.cur.length < 20 && look.cur !== (cfg.cur || '')) save({ cur: look.cur }); keepColors(look); }
  paint();
});
/** O último Bismuto em que a pessoa entrou, pra tela de sem conexão. */
ipcMain.handle('ultimo', (e) => (fromTela(e) && cfg.url ? { host: new URL(cfg.url).host, name: cfg.ponto?.by || '', meet: !!cfg.ponto?.doc, here: cfg.url === local(), seen: cfg.seen || 0, auto: cfg.auto !== false } : null));
ipcMain.handle('casa', (e) => (fromTela(e) ? { set: !!cfg.casa, version: app.getVersion() } : null));
/** Liga o Bismuto daqui e entra nele. Quem hospeda usa o endereço deste computador, que não muda. */
ipcMain.handle('ligar', async (e) => {
  if (!fromTela(e)) return { error: 'Não permitido' };
  try {
    return await enterHost();
  } catch (x) { return { error: x.message }; }
});
async function enterHost() {
  if (!(await hostOn())) return {}; // desistiu de escolher a pasta
  const w = await who(local());
  if (!w) throw new Error('O Bismuto ligou, mas não respondeu. Tente de novo');
  const url = await use(w);
  win?.loadURL(url + (host.invite ? 'convite/' + host.invite : '')).catch(() => {});
  return { ok: true };
}
/*
 * A instalação guiada (tela/hospedar.html). A tela só pede: o que vale é conferido aqui, e nada é gravado antes do fim.
 */
let fire = null; // os dados do Firebase que a pessoa colou, já conferidos
const guideDo = {
  estado: () => ({ found: setup.findOwn(app.getPath('home')), dir: setup.newDir(app.getPath('home')) }),
  certeza: async () => ({ ok: await tell({ icon: 'pergunta', title: 'Tem certeza que quer hospedar?', text: 'Você passa a cuidar deste Bismuto: ele só fica no ar com este computador e o app ligados, e tudo o que publicarem fica guardado aqui.\n\nSe você só quer entrar no Bismuto de alguém, não precisa disso.', buttons: ['Quero hospedar', 'Agora não'] }) === 0 }),
  abrir: (what) => { const u = setup.page(what, fire?.projectId); if (u) outside(u); return {}; },
  dados: async (text) => { fire = null; const f = setup.parse(text); await setup.checkKey(f); fire = f; return { ok: true, project: f.projectId }; },
  login: async () => { await setup.checkLogin(fire); return { ok: true }; },
  regras: () => { clipboard.writeText(fs.readFileSync(path.join(PROGRAM, 'firestore.rules'), 'utf8')); return { ok: true }; },
  ponto: async () => { await setup.checkStore(fire); return { ok: true }; },
  pasta: async () => ((await house(true)) ? enterHost() : {}),
  usar: () => { const dir = setup.findOwn(app.getPath('home')); if (!dir) throw new Error('Não achei mais essa pasta'); settle(dir); return enterHost(); },
  voltar: () => { load(); return {}; },
  async instalar() {
    if (!fire) throw new Error('Faltam os dados do Firebase. Volte e cole de novo');
    const say = (text) => { if (win?.webContents.getURL().startsWith('file:')) win.webContents.send('guia-passo', text); };
    say('Preparando o túnel...');
    await tunnel((n) => say(`Baixando o túnel da Cloudflare, ${Math.floor(n * 100)}%`));
    // se a última tentativa parou no meio, continua na mesma pasta
    const dir = cfg.casa && isOwn(cfg.casa) ? cfg.casa : setup.newDir(app.getPath('home'));
    say('Criando a pasta do seu Bismuto...');
    await setup.write(dir, fire);
    settle(dir);
    say('Ligando o seu Bismuto...');
    return enterHost();
  },
};
let guiding = false; // um passo por vez: dois cliques não instalam duas vezes
ipcMain.handle('guia', async (e, what, data) => {
  if (!fromTela(e) || !Object.hasOwn(guideDo, what)) return { error: 'Não permitido' };
  if (guiding) return {};
  guiding = true;
  try { return await guideDo[what](data); } catch (x) { return { error: x.message }; } finally { guiding = false; }
});
/*
 * Os ajustes de desenvolvedor de quem hospeda por aqui. A página só fala com o servidor deste computador se foi ele que a
 * entregou: aberta de outro Bismuto, ela não vê nem mexe em nada.
 */
const fromOwn = (e) => fromHome(e) && !!cfg.casa && [local(), host.site].some((u) => u && originOf(u) === originOf(cfg.url));
ipcMain.handle('casa-ver', (e) => (fromOwn(e) ? { state: host.state, dir: cfg.casa, auto: !!cfg.ligar } : null));
ipcMain.handle('casa-fazer', (e, what) => {
  if (!fromOwn(e)) return;
  if (what === 'pasta') shell.openPath(cfg.casa);
  if (what === 'registro' && fs.existsSync(LOG)) shell.openPath(LOG);
  if (what === 'ligar-junto' || what === 'nao-ligar') { save({ ligar: what === 'ligar-junto' }); drawTray(); }
});
ipcMain.on('sozinho', (e, on) => { if (fromTela(e)) save({ auto: !!on }); });
let told = false; // já avisei que ele voltou
/** Procura o Bismuto. Com `enter`, já abre; sem, só diz se ele voltou, e avisa quem está em outra janela. */
ipcMain.handle('tentar', async (e, enter) => {
  if (!fromTela(e) || !cfg.url) return false;
  if (enter) return open(true, enter === 'agora');
  const up = !!(await locate());
  if (up && !told && cfg.auto === false && win && !win.isFocused() && Notification.isSupported()) {
    const n = new Notification({ title: 'O Bismuto voltou', body: 'Toque pra abrir e entrar', icon: path.join(__dirname, 'icon.png') });
    n.on('click', show);
    n.show();
  }
  told = up;
  return up;
});
ipcMain.handle('endereco', async (e, text) => {
  if (!fromTela(e)) return { error: 'Não permitido' };
  let url;
  try { url = new URL(/^https?:\/\//i.test(text) ? text : (/^(localhost|127\.0\.0\.1)([:/]|$)/i.test(text) ? 'http://' : 'https://') + text); } catch { return { error: 'Confira o endereço' }; }
  if (url.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) url.protocol = 'https:';
  const here = url.origin === new URL(local()).origin;
  const [w, near] = await Promise.all([who(url.origin + '/'), here ? null : who(local(), 2500)]);
  if (!w) return { error: 'Não achei um Bismuto nesse endereço. Se ele foi ligado de novo, o endereço mudou: peça o novo' };
  // o mesmo Bismuto hospedado aqui: o endereço local não muda nunca
  const same = near && near.id === w.id && near.project === w.project;
  let to;
  try { to = await use(same ? near : w); } catch (x) { return { error: x.message }; }
  win.loadURL(to + (/^\/convite\/[\w-]+$/.test(url.pathname) ? url.pathname.slice(1) : '')).catch(() => {});
  return {};
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.setAppUserModelId('br.brasilianite.bismuto');
  app.on('second-instance', show);
  app.on('activate', show);
  app.on('before-quit', (e) => { quitting = true; if (host.running) { e.preventDefault(); host.stop().then(() => app.quit()); } });
  app.on('window-all-closed', () => {}); // continua na bandeja
  app.whenReady().then(() => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []), { role: 'editMenu', label: 'Editar' },
      { label: 'Ver', submenu: [{ role: 'reload', label: 'Recarregar' }, { role: 'resetZoom', label: 'Tamanho normal' }, { role: 'zoomIn', label: 'Aumentar' }, { role: 'zoomOut', label: 'Diminuir' }, { role: 'togglefullscreen', label: 'Tela cheia' }, { role: 'toggleDevTools', label: 'Ferramentas' }] },
    ]));
    const ok = ['media', 'notifications', 'fullscreen', 'clipboard-sanitized-write', 'clipboard-read', 'display-capture', 'speaker-selection', 'persistent-storage', 'window-management'];
    session.defaultSession.setPermissionRequestHandler((wc, what, cb, d) => cb(ok.includes(what) && (isHome(d.requestingUrl) || (what === 'fullscreen' && calls.has(wc)))));
    session.defaultSession.setPermissionCheckHandler((_wc, what, origin) => isHome(origin) && ok.includes(what));
    session.defaultSession.setDisplayMediaRequestHandler((r, cb) => { if (r.frame && isHome(r.frame.url)) pickScreen(cb, r.audioRequested).catch(() => cb(null)); else cb(null); }, { useSystemPicker: true });
    tray = new Tray(process.platform === 'win32' ? ICON : nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 }));
    tray.on('click', show);
    if (cfg.casa && (cfg.ligar || cfg.religar)) { save({ religar: false }); hostAlone(); }
    drawTray();
    setBadge(0);
    createWindow();
    setTimeout(() => look(), 8000);
    setInterval(() => look(), 6 * 3600000);
    setInterval(copyCheck, 30 * 60000);
  });
}
