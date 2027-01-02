/*
 * Experimentar a versão que está nesta pasta, antes de commitar e sem encostar no servidor de verdade:
 *   npm run testar            abre http://localhost:8791, com gente de mentira pra entrar num clique
 *   npm run testar -- novo    começa do zero
 * Cada pessoa abre no endereço dela (ana.localhost, bia.localhost), então dá pra usar várias ao mesmo tempo, uma em cada
 * aba. Mexeu em web/, é só recarregar; mexeu em server/, ligue de novo. Os dados ficam em dist/teste, e nada sai daqui.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { createServer } = require('../server');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'dist', 'teste');
const DOOR = Number(process.env.PORTA) || 8791;
const PORT = DOOR + 1;
const PEOPLE = [['ana', 'Ana Prado', 'Administra e guarda a cópia'], ['bia', 'Bia Rocha', 'Com foto e momentos'], ['caio', 'Caio Lima', 'Sem foto'], ['davi', 'Davi Nunes', 'Sem foto']];
const base = `http://127.0.0.1:${PORT}`;

if (process.argv.includes('novo')) fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });

/** O login de teste só existe porque `emulator` está ligado aqui, com o servidor preso a esta máquina. */
function token(uid) {
  const now = Math.floor(Date.now() / 1000);
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'none' })}.${enc({ aud: 'demo', iss: 'https://securetoken.google.com/demo', sub: uid, email: uid + '@teste.local', iat: now, auth_time: now, exp: now + 3600 })}.`;
}
function client() {
  const c = { cookie: '' };
  c.api = async (method, p, body) => {
    const raw = Buffer.isBuffer(body);
    const r = await fetch(`${base}/api/${p}`, { method, headers: { Origin: base, Cookie: c.cookie, ...(body && !raw ? { 'Content-Type': 'application/json' } : {}) }, body: raw ? body : body && JSON.stringify(body) });
    if (r.headers.get('set-cookie')) c.cookie = r.headers.get('set-cookie').split(';')[0];
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    return j;
  };
  c.photo = async (file) => {
    const buf = fs.readFileSync(path.join(ROOT, 'web', 'images', file));
    const { id } = await c.api('POST', 'media', { type: file.endsWith('.jpg') ? 'image/jpeg' : 'image/png', size: buf.length, w: file.endsWith('.jpg') ? 1200 : 512, h: file.endsWith('.jpg') ? 630 : 512 });
    await c.api('PUT', `media/${id}?at=0`, buf);
    return id;
  };
  return c;
}
async function enter(handle) {
  const c = client();
  await c.api('POST', 'session', { idToken: token(handle) });
  return c;
}
async function fill(app) {
  const all = {};
  let invite = app.firstInvite();
  for (const [handle, name] of PEOPLE) {
    const c = (all[handle] = client());
    await c.api('POST', 'signup', { idToken: token(handle), handle, name, invite });
    invite = (await all.ana.api('POST', 'invites', { max: 20 })).code;
  }
  const { ana, bia, caio, davi } = all;
  for (const [a, c] of Object.entries(all)) for (const b of Object.keys(all)) if (a !== b && !(a === 'davi' && b === 'ana')) await c.api('POST', `users/${b}/follow`, { on: true });
  await ana.api('PUT', 'admin/users/ana', { backup: true });
  await bia.api('PUT', 'me', { photo: await bia.photo('icon-512.png') });
  await ana.api('POST', 'posts', { text: 'Essa é a versão de teste. Pode publicar, comentar e apagar à vontade, nada daqui vai pro Bismuto de verdade.' });
  const p = await bia.api('POST', 'posts', { text: 'Uma foto pra testar o feed', media: [await bia.photo('cartao.jpg')] });
  await caio.api('POST', 'posts', { text: 'Que legal!', parent: p.id });
  for (let i = 1; i <= 30; i++) await caio.api('POST', 'posts', { text: `Publicação ${i} do Caio, pra rolar o perfil`, ...(i % 10 === 0 ? { media: [await caio.photo('cartao.jpg')] } : {}) });
  await bia.api('POST', 'stories', { text: 'Me responde aqui embaixo', bg: 'bismuto-3' });
  await bia.api('POST', 'stories', { text: '', media: await bia.photo('cartao.jpg') });
  await ana.api('POST', 'stories', { text: 'Abre e vê chover', bg: 'bismuto-1' });
  for (const [who, of, kind] of [[caio, 'bia', 'amei'], [davi, 'bia', 'haha'], [ana, 'bia', 'amei'], [bia, 'ana', 'brilho'], [caio, 'ana', 'uau']]) {
    const s = (await who.api('GET', `users/${of}/stories`)).items[0];
    if (s) await who.api('POST', `stories/${s.id}/seen`, { kind });
  }
  for (const s of (await davi.api('GET', 'users/bia/stories')).items.slice(1)) await davi.api('POST', `stories/${s.id}/seen`, { kind: 'uau' });
}

const page = () => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Testar o Bismuto</title>
<style>@font-face{font-family:G;src:url(${base}/fonts/GlacialIndifference-Regular.woff2)}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#151925;color:#F5F7FD;font:17px/1.5 G,'Trebuchet MS',sans-serif}
main{width:min(520px,92vw);padding:28px 0}h1{margin:0 0 6px;font-weight:400;font-size:30px}p{color:#D1D7E7;margin:0 0 18px}a{display:flex;flex-direction:column;padding:14px 18px;margin-bottom:10px;border:1px solid #4C556B;border-radius:16px;background:#202635;color:inherit;text-decoration:none}a:hover{background:#292F40}small{color:#A1A9BD;font-size:15px}</style>
<main><h1>Testar o Bismuto</h1><p>Versão ${require('../package.json').version} com as mudanças ainda sem commit. Cada pessoa abre numa aba. Pra testar conversa e chamada, abra duas.</p>
${PEOPLE.map(([h, n, t]) => `<a href="http://${h}.localhost:${DOOR}/entrar" target="_blank"><b style="font-weight:400">${n}</b><small>${t}</small></a>`).join('')}</main></html>`;

(async () => {
  const app = createServer({ port: PORT, host: '127.0.0.1', url: '', file: '', dataDir: DIR, firebase: { apiKey: 'teste', authDomain: '', projectId: 'demo', appId: '' }, emulator: 'localhost:9099', turn: {}, backupDir: '', aloneMs: Number(process.env.SOZINHO) || undefined });
  await app.listen();
  const first = app.firstInvite();
  if (first) await fill(app);
  const door = http.createServer(async (req, res) => {
    const who = /^([a-z]+)\.localhost:/.exec(req.headers.host || '')?.[1];
    if (req.url === '/entrar' && PEOPLE.some(([h]) => h === who)) {
      try {
        const c = await enter(who);
        // o cookie vale pro endereço da pessoa em qualquer porta
        res.writeHead(302, { 'Set-Cookie': `${c.cookie}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`, Location: `http://${who}.localhost:${PORT}/` });
        return res.end();
      } catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não consegui entrar: ' + e.message); }
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(page());
  });
  door.listen(DOOR, '127.0.0.1', () => {
    console.log(`\nPronto pra testar: http://localhost:${DOOR}\nPra parar, aperte Ctrl + C.`);
    if (process.platform === 'win32' && !process.argv.includes('quieto')) spawn('cmd', ['/c', 'start', '', `http://localhost:${DOOR}`], { stdio: 'ignore', windowsHide: true });
  });
  const stop = async () => { door.close(); await app.close(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})().catch((e) => { console.error(e.code === 'EADDRINUSE' ? `A versão de teste já está ligada: http://localhost:${DOOR}` : e); process.exit(1); });
