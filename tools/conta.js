/*
 * Monta o endereço fixo do Bismuto, pra hospedar no Cloudflare Pages.
 *   npm run conta            -> só monta, em dist/conta
 *   npm run conta -- publicar -> monta e publica (na primeira vez o navegador abre pra entrar na Cloudflare)
 * O site leva quem abre pro servidor, onde quer que o túnel esteja (conta/ponte.js). Nada fica guardado nele: publicações,
 * conversas e perfis continuam no computador de quem hospeda. Com o servidor desligado, sobra a tela de criar conta.
 * Precisa da pasta data do servidor, porque é dela que sai a chave do ponto de encontro. Sem ela, vai só a tela de criar conta.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { loadConfig, ROOT } = require('../server/config');
const { sitePass } = require('../server/ponto');

const PROJECT = 'bismuto';
const out = path.join(ROOT, 'dist', 'conta');
let cfg;
try { cfg = loadConfig(); } catch (e) { console.error(e.message); process.exit(1); }
if (!cfg.firebase.apiKey || !cfg.firebase.authDomain) { console.error('Preencha o Firebase no bismuto.config.json primeiro, como explica o README.'); process.exit(1); }

const web = ['css/base.css', 'css/social.css', 'vendor/firebase.js', ...['themes', 'motion', 'logo-fun', 'profile', 'emojis', 'ui', 'sounds', 'snow', 'auth'].map((f) => `js/${f}.js`), ...fs.readdirSync(path.join(ROOT, 'web', 'fonts')).map((f) => 'fonts/' + f),
  ...fs.readdirSync(path.join(ROOT, 'web', 'images')).filter((f) => /^(logo|arte)-|^logo\.png$|^cartao\.jpg$|\.ico$/.test(f)).map((f) => 'images/' + f)];
fs.rmSync(out, { recursive: true, force: true });
for (const f of web) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, 'web', f), path.join(out, f)); }
/** A identidade do servidor, só lendo. null se ele ainda não ligou com o ponto de encontro. */
function identity() {
  const f = path.join(cfg.dataDir, 'bismuto.db');
  if (!fs.existsSync(f)) return null;
  const db = new DatabaseSync(f, { readOnly: true });
  try { const me = JSON.parse(db.prepare("SELECT v FROM settings WHERE k = 'ponto'").get()?.v || 'null'); return me?.doc ? me : null; } catch { return null; } finally { db.close(); }
}
const me = identity();
let signup = fs.readFileSync(path.join(ROOT, 'conta', 'criar-conta.html'), 'utf8');
if (/^https:/.test(cfg.signupUrl)) signup = signup.replace('property="og:image" content="/', () => `property="og:image" content="${new URL(cfg.signupUrl).origin}/`); // o cartão do link pede o endereço inteiro
fs.writeFileSync(path.join(out, me ? 'criar-conta.html' : 'index.html'), signup);
const page = { site: true, ready: true, firebase: cfg.firebase, emulator: cfg.emulator, download: 'https://github.com/Brasilianite/Bismuto/releases/latest' };
fs.writeFileSync(path.join(out, 'conta.js'), `BzLogo.bind('[data-logo]');\nBzAuth.show(${JSON.stringify(page).replace(/</g, '\\u003c')});\n`);
const emu = cfg.emulator ? ` http://${cfg.emulator}` : '';
const csp = `default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; font-src 'self'; script-src 'self' https://apis.google.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://apis.google.com${emu}; frame-src https://${cfg.firebase.authDomain}${emu}`;
fs.writeFileSync(path.join(out, '_headers'), `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Cross-Origin-Opener-Policy: same-origin-allow-popups
`);
if (me) {
  for (const f of ['fora.html', 'fora.css', 'fora.js']) fs.copyFileSync(path.join(ROOT, 'conta', f), path.join(out, f));
  const card = { id: crypto.createHash('sha256').update(Buffer.from(me.pub, 'base64url')).digest('hex').slice(0, 32), pub: me.pub, key: me.key, doc: me.doc, project: cfg.firebase.projectId, pass: sitePass(me), host: /\.pages\.dev$/.test(cfg.signupUrl) ? new URL(cfg.signupUrl).host : `${PROJECT}.pages.dev`, csp };
  // a pasta _worker.js é o programa do site: a Cloudflare roda e não deixa ninguém baixar
  fs.mkdirSync(path.join(out, '_worker.js'));
  fs.copyFileSync(path.join(ROOT, 'conta', 'ponte.js'), path.join(out, '_worker.js', 'index.js'));
  fs.writeFileSync(path.join(out, '_worker.js', 'cartao.js'), `export default ${JSON.stringify(card)};\n`);
}
console.log(me ? 'Endereço fixo pronto em dist/conta' : 'Não achei a identidade do servidor na pasta de dados, então montei só o site de criar conta, em dist/conta');

if (process.argv.includes('publicar')) {
  const cf = (stdio, ...args) => spawnSync('npx', ['--yes', 'wrangler@4', ...args], { cwd: ROOT, stdio, encoding: 'utf8', shell: process.platform === 'win32', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
  const run = (...args) => cf('inherit', ...args).status;
  const projects = () => { try { return JSON.parse(cf(['ignore', 'pipe', 'ignore'], 'pages', 'project', 'list', '--json').stdout).map((p) => p['Project Name']); } catch { return null; } };
  let list = projects();
  if (!list) { run('login'); list = projects(); }
  if (!list) { console.error('Não consegui entrar na Cloudflare. Tente de novo.'); process.exit(1); }
  // --force: sem ele a Cloudflare cria um Worker no lugar de um projeto do Pages
  if (!list.includes(PROJECT) && run('pages', 'project', 'create', PROJECT, '--production-branch', 'main', '--force')) { console.error('Não consegui criar o projeto. Veja a mensagem acima.'); process.exit(1); }
  if (run('pages', 'deploy', 'dist/conta', '--project-name', PROJECT, '--branch', 'main', '--commit-dirty=true')) { console.error('A publicação não terminou. Veja a mensagem acima.'); process.exit(1); }
  console.log('\nPublicado. Agora:\n  1. No Firebase, em Authentication, Configurações, Domínios autorizados, adicione o endereço .pages.dev do projeto.\n  2. No bismuto.config.json, coloque esse endereço em "signupUrl" e ligue o Bismuto de novo.');
}
