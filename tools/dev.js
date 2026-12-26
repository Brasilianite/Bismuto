/*
 * Pra mexer no Bismuto sem criar projeto no Firebase: liga o emulador de login do próprio Firebase e o servidor.
 *   npm run dev        ->  http://localhost:8790   (os dados ficam em data/dev)
 * O emulador aceita qualquer e-mail e senha, e o botão do Google mostra contas de mentira.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const PORT = 9099;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bismuto-dev-'));
fs.writeFileSync(path.join(dir, 'firebase.json'), JSON.stringify({ emulators: { auth: { host: '127.0.0.1', port: PORT }, ui: { enabled: false }, singleProjectMode: true } }));
const kids = [];
const run = (cmd, args, opts) => { const k = spawn(cmd, args, { stdio: 'inherit', ...opts }); kids.push(k); return k; };
const stop = (code = 0) => { for (const k of kids) k.kill(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(code); };
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

console.log('Ligando o emulador de login do Firebase (na primeira vez ele é baixado)...');
run('npx', ['--yes', 'firebase-tools@16', 'emulators:start', '--only', 'auth', '--project', 'demo-bismuto'], { cwd: dir, shell: process.platform === 'win32' }).on('exit', (c) => stop(c || 1));
(async () => {
  for (let i = 0; ; i++) {
    try { await fetch(`http://127.0.0.1:${PORT}/`); break; } catch { if (i > 180) { console.error('O emulador não ligou.'); stop(1); } await new Promise((r) => setTimeout(r, 1000)); }
  }
  run(process.execPath, ['--watch-path=server', 'server/index.js'], { cwd: root, env: { ...process.env, BISMUTO_CONFIG: path.join(dir, 'nenhum.json'), BISMUTO_DATA: 'data/dev', BISMUTO_BACKUP: 'off', BISMUTO_FIREBASE_API_KEY: 'demo', BISMUTO_FIREBASE_PROJECT_ID: 'demo-bismuto', BISMUTO_FIREBASE_AUTH_DOMAIN: 'demo-bismuto.firebaseapp.com', FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${PORT}` } });
})();
