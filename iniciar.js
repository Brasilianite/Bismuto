/*
 * Liga o Bismuto e o túnel da Cloudflare, e deixa os dois de pé.
 *   node iniciar.js
 * O servidor só escuta nesta máquina; quem leva pra internet é o cloudflared, sem abrir porta no roteador.
 * O app de computador também liga por aqui: ele recebe o endereço do túnel e, quando fecha ou pede, tudo desliga junto.
 * Depois de uma atualização pelo GitHub o servidor sai com o código 75 e volta já na versão nova.
 */
const { spawn } = require('child_process');
const path = require('path');
const { loadConfig } = require('./server/config');

const RESTART = 75;
let cfg;
try { cfg = loadConfig(); } catch (e) { console.error(e.message); process.exit(1); }
let leaving = false;
let server = null;
let tunnel = null;
let fails = 0;
let publicUrl = '';
/** O servidor precisa do endereço do túnel pra montar os convites. */
const tell = () => { if (process.connected && publicUrl.startsWith('https://')) process.send({ publicUrl }, () => {}); if (server?.connected && publicUrl.startsWith('https://')) server.send({ publicUrl }, () => {}); };

function startServer() {
  const at = Date.now();
  server = spawn(process.execPath, [path.join(__dirname, 'server', 'index.js')], { cwd: __dirname, stdio: ['inherit', 'inherit', 'inherit', 'ipc'] });
  tell();
  server.on('exit', (code) => {
    server = null;
    if (leaving) return;
    if (code === RESTART) { console.log('Atualizado. Ligando de novo.'); fails = 0; return startServer(); }
    if (Date.now() - at > 60000) fails = 0;
    if (++fails > 5 || Date.now() - at < 1500) { console.error('O servidor parou. Veja a mensagem acima.'); return stop(1); }
    console.log(`O servidor caiu (código ${code}). Tentando de novo em ${fails * 2} s.`);
    setTimeout(startServer, fails * 2000);
  });
}

let wait = 2000;
function startTunnel() {
  const args = ['tunnel', '--no-autoupdate'];
  if (cfg.tunnel.token) args.push('run'); else args.push('--url', `http://127.0.0.1:${cfg.port}`);
  // o token vai por variável de ambiente: na linha de comando qualquer programa da máquina leria
  const env = { ...process.env, ...(cfg.tunnel.token ? { TUNNEL_TOKEN: cfg.tunnel.token } : {}) };
  const at = Date.now();
  tunnel = spawn(process.env.BISMUTO_CLOUDFLARED || 'cloudflared', args, { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const read = (chunk) => {
    const text = String(chunk);
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(text);
    if (m && m[0] !== publicUrl && !/api\.trycloudflare/.test(m[0])) {
      publicUrl = m[0];
      tell();
      console.log(`\nBismuto na internet: ${publicUrl}\nEste endereço é de teste e muda toda vez que o túnel liga. Pra entrar com o Google por ele, coloque ${publicUrl.slice(8)} nos domínios autorizados do Firebase.\n`);
    }
    if (cfg.tunnel.token && /Registered tunnel connection/.test(text) && !publicUrl) { publicUrl = cfg.url || 'o endereço do seu túnel'; console.log(`Túnel da Cloudflare ligado: ${publicUrl}`); }
    for (const l of text.split('\n')) if (/\b(ERR|FTL)\b/.test(l)) console.error('[túnel]', l.replace(/^\S+\s+/, '').trim());
  };
  tunnel.stdout.on('data', read);
  tunnel.stderr.on('data', read);
  tunnel.on('error', (e) => {
    tunnel = null;
    if (e.code === 'ENOENT') console.error('\nFalta o cloudflared, o programa do túnel. Instale com:\n  winget install --id Cloudflare.cloudflared\nou veja o jeito do seu sistema em https://developers.cloudflare.com/tunnel/downloads/\nEnquanto isso o Bismuto funciona só nesta máquina.\n');
    else console.error('[túnel]', e.message);
  });
  tunnel.on('exit', (code) => {
    if (!tunnel || leaving) return;
    tunnel = null;
    if (Date.now() - at > 60000) wait = 2000;
    console.error(`[túnel] caiu (código ${code}). Ligando de novo em ${wait / 1000} s.`);
    setTimeout(startTunnel, wait);
    wait = Math.min(60000, wait * 2);
  });
}

function stop(code = 0) {
  if (leaving) return;
  leaving = true;
  if (tunnel) tunnel.kill();
  if (!server) process.exit(code);
  server.once('exit', () => process.exit(code));
  // no Windows o kill derruba na hora: pedindo, o servidor guarda tudo antes de sair
  if (server.connected) server.send({ stop: true }, () => {}); else server.kill('SIGTERM');
  setTimeout(() => { server?.kill(); process.exit(code); }, 8000).unref();
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP']) process.on(sig, () => stop());
if (process.send) { process.on('message', (m) => { if (m === 'parar') stop(); }); process.on('disconnect', () => stop()); }

startServer();
if (cfg.tunnel.token || cfg.tunnel.quick) startTunnel();
