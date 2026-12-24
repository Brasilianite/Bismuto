/*
 * Monta o site de criar conta, pra hospedar no Cloudflare Pages.
 *   npm run conta            -> só monta, em dist/conta
 *   npm run conta -- publicar -> monta e publica (na primeira vez o navegador abre pra entrar na Cloudflare)
 * Ele só tem a tela de cadastro e fala só com o Firebase. Publicações, conversas e perfis continuam no computador de quem hospeda.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadConfig, ROOT } = require('../server/config');

const PROJECT = 'bismuto';
const out = path.join(ROOT, 'dist', 'conta');
let cfg;
try { cfg = loadConfig(); } catch (e) { console.error(e.message); process.exit(1); }
if (!cfg.firebase.apiKey || !cfg.firebase.authDomain) { console.error('Preencha o Firebase no bismuto.config.json primeiro, como explica o README.'); process.exit(1); }

const web = ['css/base.css', 'css/social.css', 'vendor/firebase.js', ...['themes', 'motion', 'logo-fun', 'profile', 'emojis', 'ui', 'sounds', 'snow', 'auth'].map((f) => `js/${f}.js`), ...fs.readdirSync(path.join(ROOT, 'web', 'fonts')).map((f) => 'fonts/' + f),
  ...fs.readdirSync(path.join(ROOT, 'web', 'images')).filter((f) => /^(logo|arte)-|^logo\.png$|\.ico$/.test(f)).map((f) => 'images/' + f)];
fs.rmSync(out, { recursive: true, force: true });
for (const f of web) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, 'web', f), path.join(out, f)); }
fs.copyFileSync(path.join(ROOT, 'conta', 'index.html'), path.join(out, 'index.html'));
const page = { site: true, ready: true, firebase: cfg.firebase, emulator: cfg.emulator, download: 'https://github.com/Brasilianite/Bismuto/releases/latest' };
fs.writeFileSync(path.join(out, 'conta.js'), `BzLogo.bind('[data-logo]');\nBzAuth.show(${JSON.stringify(page).replace(/</g, '\\u003c')});\n`);
const emu = cfg.emulator ? ` http://${cfg.emulator}` : '';
fs.writeFileSync(path.join(out, '_headers'), `/*
  Content-Security-Policy: default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; font-src 'self'; script-src 'self' https://apis.google.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://apis.google.com${emu}; frame-src https://${cfg.firebase.authDomain}${emu}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Cross-Origin-Opener-Policy: same-origin-allow-popups
`);
console.log('Site de criar conta pronto em dist/conta');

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
