/** Configuração: bismuto.config.json na pasta do projeto, e as variáveis de ambiente BISMUTO_* por cima. */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function loadConfig(env = process.env) {
  const file = path.resolve(env.BISMUTO_CONFIG || path.join(ROOT, 'bismuto.config.json'));
  let c = {};
  if (fs.existsSync(file)) {
    try { c = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { throw new Error(`Tem um erro de digitação em ${path.basename(file)}: ${e.message}`); }
  }
  const s = (v) => String(v ?? '').trim();
  const fb = c.firebase || {};
  return {
    port: Number(env.BISMUTO_PORT || env.PORT || c.port) || 8790,
    host: s(env.BISMUTO_HOST || c.host) || '127.0.0.1',
    // endereço público (https://...). Vazio: aceita o endereço por onde o pedido chegou
    url: s(env.BISMUTO_URL || c.url).replace(/\/+$/, ''),
    dataDir: path.resolve(ROOT, s(env.BISMUTO_DATA || c.dataDir) || 'data'),
    firebase: {
      apiKey: s(env.BISMUTO_FIREBASE_API_KEY || fb.apiKey), authDomain: s(env.BISMUTO_FIREBASE_AUTH_DOMAIN || fb.authDomain),
      projectId: s(env.BISMUTO_FIREBASE_PROJECT_ID || fb.projectId), appId: s(env.BISMUTO_FIREBASE_APP_ID || fb.appId),
    },
    // site de criar conta (npm run conta), aberto pelo app de computador
    signupUrl: /^https:\/\//.test(s(env.BISMUTO_SIGNUP_URL || c.signupUrl)) ? s(env.BISMUTO_SIGNUP_URL || c.signupUrl) : '',
    emulator: s(env.FIREBASE_AUTH_EMULATOR_HOST), // só pra desenvolver: aceita login sem assinatura
    turn: { keyId: s(env.BISMUTO_TURN_KEY_ID || c.turn?.keyId), token: s(env.BISMUTO_TURN_TOKEN || c.turn?.token) },
    backupDir: s(env.BISMUTO_BACKUP || c.backupDir),
    // túnel da Cloudflare, ligado por iniciar.js: 'off', 'quick' (endereço de teste) ou o token de um túnel com nome
    tunnel: { token: s(env.BISMUTO_TUNNEL_TOKEN || c.tunnel?.token), quick: s(env.BISMUTO_TUNNEL || (typeof c.tunnel === 'string' ? c.tunnel : '')) === 'quick' },
  };
}

module.exports = { loadConfig, ROOT };
