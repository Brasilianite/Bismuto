/*
 * Liga o Bismuto hospedado neste computador, sem terminal: roda o iniciar.js da pasta dele, que cuida do servidor e do
 * túnel. Usa o Node que já vem dentro do app. Se o app fechar, ou cair, o servidor desliga junto.
 * A pasta pode ser uma cópia do projeto ou uma criada pela instalação guiada (instalar.js), que só tem a configuração e
 * os dados: aí quem roda é o servidor que veio com o app.
 */
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

/** Uma cópia do projeto. */
function isCopy(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).name === 'bismuto' && fs.existsSync(path.join(dir, 'iniciar.js')); } catch { return false; }
}
const confOf = (dir) => {
  try { return JSON.parse(fs.readFileSync(process.env.BISMUTO_CONFIG || path.join(dir, 'bismuto.config.json'), 'utf8').replace(/^\uFEFF/, '')) || {}; } catch { return {}; } // vale o de sempre
};
const portOf = (dir) => Number(process.env.BISMUTO_PORT || confOf(dir).port) || 8790;
/** Uma pasta só com a configuração e os dados. */
const isOwn = (dir) => !!dir && fs.existsSync(path.join(dir, 'bismuto.config.json')) && !fs.existsSync(path.join(dir, 'package.json'));
/** A pasta é mesmo a do Bismuto? */
const isHouse = (dir) => isCopy(dir) || isOwn(dir);
/** Cria a pasta das cópias de segurança, do lado dos dados. O servidor é que copia. Quem escolheu outra, ou desligou, fica com o que escolheu. */
function addBackup(dir) {
  const c = confOf(dir);
  if (process.env.BISMUTO_BACKUP || c.backupDir || c.backupDir === false) return;
  fs.mkdirSync(path.join(path.dirname(path.resolve(dir, process.env.BISMUTO_DATA || c.dataDir || 'data')), 'backup'), { recursive: true });
}

/** answers(): o Bismuto daqui já responde? changed(): a situação mudou. program: o servidor que veio com o app. tunnel(): o cloudflared. */
function createHost({ log, answers, changed, program, tunnel }) {
  let kid = null;
  let state = 'desligado'; // desligado | ligando | ligado | desligando
  let site = ''; // endereço na internet, quando o túnel liga
  let invite = ''; // convite da primeira conta, se ninguém entrou ainda
  let tail = [];
  let starting = null;
  const set = (s) => { state = s; changed(); };
  const write = (chunk) => {
    const text = String(chunk);
    try { fs.appendFileSync(log, text); } catch { /* sem registro, mas ligado */ }
    tail = [...tail, ...text.split('\n').map((l) => l.trim()).filter(Boolean)].slice(-30);
    invite = /\/convite\/([\w-]+)/.exec(text)?.[1] || invite;
  };
  const prepare = (dir) => new Promise((ok, no) => {
    if (fs.existsSync(path.join(dir, 'node_modules', 'ws'))) return ok();
    const win = process.platform === 'win32';
    execFile(win ? 'npm.cmd' : 'npm', ['ci', '--omit=dev'], { cwd: dir, shell: win, windowsHide: true, timeout: 600000 }, (e, out, err) => {
      write(out + err);
      if (e) no(new Error('Não consegui preparar a pasta do Bismuto. Confira se o Node.js está instalado e se tem internet')); else ok();
    });
  });
  async function run(dir) {
    if (!isHouse(dir)) throw new Error('Não achei o Bismuto nessa pasta');
    if (!process.env.BISMUTO_CONFIG && !fs.existsSync(path.join(dir, 'bismuto.config.json'))) throw new Error('Falta o bismuto.config.json na pasta do Bismuto. O README mostra como preencher');
    if (await answers()) return false; // já estava ligado por fora do app
    fs.writeFileSync(log, '');
    tail = [];
    site = invite = '';
    const own = isOwn(dir);
    const from = own ? program : dir;
    await prepare(from);
    const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
    if (own) {
      env.BISMUTO_HOME = dir;
      if (confOf(dir).tunnel) await tunnel().then((exe) => { env.BISMUTO_CLOUDFLARED = exe; }, (e) => write(`[túnel] ${e.message}\n`)); // sem ele, liga só neste computador
    }
    const k = (kid = spawn(process.execPath, [path.join(from, 'iniciar.js')], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true }));
    k.stdout.on('data', write);
    k.stderr.on('data', write);
    k.on('message', (m) => { if (m && m.publicUrl) { site = String(m.publicUrl); changed(); } });
    k.on('error', (e) => write(e.message + '\n'));
    const gone = new Promise((ok) => { k.once('exit', () => ok(true)); k.once('error', () => ok(true)); });
    gone.then(() => { if (kid === k) { kid = null; site = ''; set('desligado'); } });
    for (let i = 0; i < 120; i++) {
      if (await Promise.race([gone, new Promise((ok) => setTimeout(ok, 500))])) throw new Error(tail.filter((l) => !/^O servidor (parou|caiu)/.test(l)).at(-1) || 'O Bismuto não ligou');
      if (await answers()) return true;
    }
    await stop();
    throw new Error('O Bismuto demorou demais pra ligar. Veja o registro no ícone perto do relógio');
  }
  /** Liga e espera responder. Devolve false se ele já estava ligado por fora do app. */
  function start(dir) {
    if (kid && !starting) return Promise.resolve(true);
    return (starting ||= (async () => {
      set('ligando');
      try { const mine = await run(dir); set(mine ? 'ligado' : 'desligado'); return mine; } catch (e) { set('desligado'); throw e; }
    })().finally(() => { starting = null; }));
  }
  function stop() {
    const k = kid;
    if (!k) return Promise.resolve();
    set('desligando');
    return new Promise((ok) => {
      k.once('exit', () => ok());
      try { k.send('parar'); } catch { /* já caiu */ }
      // uma cópia antiga do Bismuto não entende o pedido: encerra ela e o que ela ligou
      setTimeout(() => { if (k.exitCode === null) { if (process.platform === 'win32') execFile('taskkill', ['/pid', String(k.pid), '/T', '/F'], { windowsHide: true }, () => {}); else k.kill(); } }, 10000).unref();
    });
  }
  return { start, stop, isHouse, portOf, addBackup, get state() { return state; }, get site() { return site; }, get invite() { return invite; }, get running() { return !!kid; }, get starting() { return starting; } };
}
module.exports = { createHost, isOwn, isHouse, confOf };
