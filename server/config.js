/** Configuração: bismuto.config.json na pasta do projeto, o .env por cima e as variáveis de ambiente BISMUTO_* por cima dos dois. */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
/** Onde ficam a configuração e os dados. O app de computador traz o programa dentro dele e guarda isso numa pasta à parte. */
const homeOf = (env) => (env.BISMUTO_HOME ? path.resolve(env.BISMUTO_HOME) : ROOT);

/** O .env da pasta: uma linha NOME=valor pra cada. */
function dotenv() {
  let text = '';
  try { text = fs.readFileSync(path.join(homeOf(process.env), '.env'), 'utf8'); } catch { return {}; } // sem .env
  return Object.fromEntries([...text.matchAll(/^\uFEFF?[ \t]*([A-Z_]+)[ \t]*=[ \t]*(.*?)[ \t]*\r?$/gm)].map(([, k, v]) => [k, v.replace(/^(["'])(.*)\1$/, '$2')]).filter(([, v]) => v));
}

function loadConfig(env = { ...dotenv(), ...process.env }) {
  const base = homeOf(env);
  const file = path.resolve(env.BISMUTO_CONFIG || path.join(base, 'bismuto.config.json'));
  let c = {};
  if (fs.existsSync(file)) {
    try { c = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { throw new Error(`Tem um erro de digitação em ${path.basename(file)}: ${e.message}`); }
  }
  const s = (v) => String(v ?? '').trim();
  const fb = c.firebase || {};
  const dataDir = path.resolve(base, s(env.BISMUTO_DATA || c.dataDir) || 'data');
  const backup = env.BISMUTO_BACKUP || c.backupDir;
  return {
    file: fs.existsSync(file) ? file : '', // vai junto na cópia da conta de backup
    port: Number(env.BISMUTO_PORT || env.PORT || c.port) || 8790,
    host: s(env.BISMUTO_HOST || c.host) || '127.0.0.1',
    // endereço público (https://...). Vazio: aceita o endereço por onde o pedido chegou
    url: s(env.BISMUTO_URL || c.url).replace(/\/+$/, ''),
    dataDir,
    firebase: {
      apiKey: s(env.BISMUTO_FIREBASE_API_KEY || fb.apiKey), authDomain: s(env.BISMUTO_FIREBASE_AUTH_DOMAIN || fb.authDomain),
      projectId: s(env.BISMUTO_FIREBASE_PROJECT_ID || fb.projectId), appId: s(env.BISMUTO_FIREBASE_APP_ID || fb.appId),
    },
    // site de criar conta (npm run conta), aberto pelo app de computador
    signupUrl: /^https:\/\//.test(s(env.BISMUTO_SIGNUP_URL || c.signupUrl)) ? s(env.BISMUTO_SIGNUP_URL || c.signupUrl) : '',
    emulator: s(env.FIREBASE_AUTH_EMULATOR_HOST), // só pra desenvolver: aceita login sem assinatura
    turn: { keyId: s(env.BISMUTO_TURN_KEY_ID || c.turn?.keyId), token: s(env.BISMUTO_TURN_TOKEN || c.turn?.token) },
    // segunda cópia dos dados: na pasta backup, do lado da data, se não escolherem outra. false desliga
    backupDir: backup === false || backup === 'off' ? '' : path.resolve(base, s(backup) || path.join(path.dirname(dataDir), 'backup')),
    klipy: s(env.BISMUTO_KLIPY), // chave da busca de GIFs
    // túnel da Cloudflare, ligado por iniciar.js: 'off', 'quick' (endereço de teste) ou o token de um túnel com nome
    tunnel: { token: s(env.BISMUTO_TUNNEL_TOKEN || c.tunnel?.token), quick: s(env.BISMUTO_TUNNEL || (typeof c.tunnel === 'string' ? c.tunnel : '')) === 'quick' },
  };
}

module.exports = { loadConfig, ROOT };
