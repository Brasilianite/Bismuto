/*
 * Instalação guiada: monta um Bismuto novo neste computador, sem baixar o projeto nem mexer em arquivo. O servidor já vem
 * dentro do app; aqui ficam as conferências do Firebase, a pasta com a configuração e os dados, e o programa do túnel.
 */
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { execFile } = require('child_process');
const { isOwn, confOf } = require('./servidor');

// ---------- Firebase ----------
const CONSOLE = 'https://console.firebase.google.com/';
/** A página do Firebase de cada passo. Sem projeto ainda, o Firebase pergunta qual é. */
function page(what, project = '_') {
  const at = `${CONSOLE}project/${encodeURIComponent(project)}/`;
  return { projeto: CONSOLE, web: at + 'settings/general', login: at + 'authentication/providers', banco: at + 'firestore' }[what] || '';
}
/** Acha os dados no que a pessoa colou: o código inteiro que o Firebase mostra, ou só o pedaço do firebaseConfig. */
function parse(text) {
  const get = (k, ok) => { const v = new RegExp(`\\b${k}["']?\\s*:\\s*["']([^"'\\s]+)["']`).exec(String(text).slice(0, 20000))?.[1] || ''; return ok.test(v) ? v : ''; };
  const f = { apiKey: get('apiKey', /^[\w-]{20,100}$/), authDomain: get('authDomain', /^[\w.-]{4,200}$/), projectId: get('projectId', /^[a-z0-9-]{4,64}$/), appId: get('appId', /^[\w:.-]{8,200}$/) };
  const gone = Object.keys(f).filter((k) => !f[k]);
  if (gone.length === 4) throw new Error('Não achei os dados do Firebase nesse texto. Copie o código que começa com "const firebaseConfig"');
  if (gone.length) throw new Error(`Faltou ${gone.join(' e ')}. Copie o código inteiro`);
  return f;
}
async function ask(url, opts) {
  let r;
  try { r = await fetch(url, { signal: AbortSignal.timeout(15000), ...opts }); } catch { throw new Error('Não consegui falar com o Firebase. Confira a internet e tente de novo'); }
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, code: String(j.error?.message || ''), details: j.error?.details || [] };
}
const ID = 'https://identitytoolkit.googleapis.com/v1/';
const NO_LOGIN = 'O login ainda não está ligado. No Firebase, abra Authentication, clique em Vamos começar e ative E-mail/senha';
/** A chave existe? O login pode ainda não estar ligado: isso é do passo seguinte. */
async function checkKey(f) {
  const r = await ask(`${ID}projects?key=${encodeURIComponent(f.apiKey)}`);
  if (r.ok || /^CONFIGURATION_NOT_FOUND/.test(r.code)) return;
  if (/API key/i.test(r.code)) throw new Error('O Firebase não reconheceu essa apiKey. Copie o código de novo');
  if (r.status !== 403) throw new Error(`O Firebase respondeu com um erro (${r.code.slice(0, 120) || r.status}). Tente de novo`);
}
/** Tenta entrar com uma conta que não existe: a resposta diz se o login por e-mail está ligado, e nada é criado. */
async function checkLogin(f) {
  if (!f) throw new Error('Faltam os dados do Firebase. Volte e cole de novo');
  const r = await ask(`${ID}accounts:signInWithPassword?key=${encodeURIComponent(f.apiKey)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'conferir@bismuto.invalid', password: crypto.randomBytes(12).toString('hex'), returnSecureToken: true }) });
  if (r.ok || /^(INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND|INVALID_PASSWORD|TOO_MANY_ATTEMPTS)/.test(r.code)) return;
  if (/^CONFIGURATION_NOT_FOUND/.test(r.code)) throw new Error(NO_LOGIN);
  if (/^(OPERATION_NOT_ALLOWED|PASSWORD_LOGIN_DISABLED)/.test(r.code)) throw new Error('Falta ativar E-mail/senha na aba Método de login. Depois de salvar pode levar um minutinho');
  throw new Error(`O Firebase respondeu com um erro (${r.code.slice(0, 120) || r.status}). Tente de novo`);
}
/** Com as regras do Bismuto dá pra perguntar por um documento que não existe. Sem banco ou com outras regras, não. */
async function checkStore(f) {
  if (!f) throw new Error('Faltam os dados do Firebase. Volte e cole de novo');
  const r = await ask(`https://firestore.googleapis.com/v1/projects/${f.projectId}/databases/(default)/documents/pontos/conferir`);
  if (r.ok || (r.status === 404 && /^Document /.test(r.code))) return;
  if (r.status === 404 || (r.status === 403 && r.details.length)) throw new Error('Ainda não achei o banco. Crie o Firestore Database com o nome (default) e espere ele terminar');
  if (r.status === 403) throw new Error('O banco existe, mas faltam as regras. Cole as do Bismuto na aba Regras e clique em Publicar. Pode levar um minutinho');
  throw new Error(`O Firebase respondeu com um erro (${r.code.slice(0, 120) || r.status}). Tente de novo`);
}

// ---------- a pasta ----------
const names = (home) => Array.from({ length: 20 }, (_, i) => path.join(home, i ? `Bismuto ${i + 1}` : 'Bismuto'));
/** Um Bismuto que já foi instalado aqui, com dados dentro. '' se não tem. */
const findOwn = (home) => names(home).find((d) => isOwn(d) && fs.existsSync(path.join(d, 'data', 'bismuto.db'))) || '';
/** Uma pasta livre. Nunca uma que já tem alguma coisa. */
function newDir(home) {
  const free = names(home).find((d) => { try { return !fs.readdirSync(d).length; } catch (e) { return e.code === 'ENOENT'; } });
  if (!free) throw new Error('Não achei um lugar livre pra pasta do Bismuto');
  return free;
}
const isFree = (port) => new Promise((ok) => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); });
async function freePort(from = 8790) {
  for (let p = from; p < from + 50; p++) if (await isFree(p)) return p;
  throw new Error('Não achei uma porta livre neste computador');
}
/** Grava a configuração. O que já estava nela continua, menos os dados do Firebase. */
async function write(dir, firebase) {
  const had = confOf(dir);
  const c = { ...had, port: had.port || await freePort(), firebase, tunnel: had.tunnel ?? 'quick' };
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'bismuto.config.json');
  fs.writeFileSync(file + '.tmp', JSON.stringify(c, null, 2) + '\n');
  fs.renameSync(file + '.tmp', file);
}

// ---------- o programa do túnel ----------
/* Versão fixa, com a impressão digital publicada pela Cloudflare no GitHub: arquivo diferente deste nunca roda. */
const TUNNEL = {
  version: '2026.12.2',
  sha256: '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264',
  url: 'https://github.com/cloudflare/cloudflared/releases/download/2026.12.2/cloudflared-windows-amd64.exe',
};
const installed = () => new Promise((ok) => {
  const win = process.platform === 'win32';
  execFile(win ? 'where.exe' : 'which', ['cloudflared'], { windowsHide: true }, (e, out) => ok(e ? '' : String(out).split(/\r?\n/).map((l) => l.trim()).find((l) => !win || /\.exe$/i.test(l)) || ''));
});
async function download(to, { url, sha256 }, onProgress) {
  const tmp = `${to}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const stop = new AbortController();
  let timer;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), 30000); }; // parado por 30 s: desiste
  let file;
  try {
    alive();
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const size = Number(r.headers.get('content-length')) || 0;
    const hash = crypto.createHash('sha256');
    file = await fs.promises.open(tmp, 'w');
    let n = 0;
    let said = -1;
    for await (const part of r.body) {
      alive();
      hash.update(part);
      await file.writeFile(part);
      n += part.length;
      const now = size ? Math.floor((n / size) * 100) : 0;
      if (now !== said) onProgress(Math.min(1, (said = now) / 100));
    }
    await file.close();
    file = null;
    if (hash.digest('hex') !== sha256) throw Object.assign(new Error('O programa do túnel chegou diferente do original, então não usei. Tente de novo'), { bad: true });
    await fs.promises.rename(tmp, to);
  } catch (e) {
    throw e.bad ? e : new Error('Não consegui baixar o programa do túnel. Confira a internet e tente de novo');
  } finally {
    clearTimeout(timer);
    await file?.close().catch(() => {});
    await fs.promises.rm(tmp, { force: true }).catch(() => {});
  }
}
let getting = null;
/** O caminho do cloudflared: o que a pessoa já tem, ou o do app, baixado uma vez. */
function getTunnel({ dir, onProgress = () => {}, find = installed, from = TUNNEL }) {
  return (getting ||= (async () => {
    const has = await find();
    if (has) return has;
    if (process.platform !== 'win32' && from === TUNNEL) throw new Error('Falta o cloudflared, o programa do túnel. Instale ele e tente de novo');
    fs.mkdirSync(dir, { recursive: true });
    const name = `cloudflared-${from.version}.exe`;
    const to = path.join(dir, name);
    const old = fs.readdirSync(dir).filter((f) => /^cloudflared-[\d.]+\.exe$/.test(f) && f !== name).sort();
    if (!fs.existsSync(to)) {
      try { await download(to, from, onProgress); } catch (e) {
        if (old.length) return path.join(dir, old.at(-1)); // sem a nova, a de antes ainda serve
        throw e;
      }
    }
    for (const f of old) fs.rmSync(path.join(dir, f), { force: true });
    return to;
  })().finally(() => { getting = null; }));
}

module.exports = { page, parse, checkKey, checkLogin, checkStore, findOwn, newDir, freePort, write, getTunnel };
