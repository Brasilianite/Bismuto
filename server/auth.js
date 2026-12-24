/*
 * Login. Quem confere e-mail, senha e conta Google é o Firebase; aqui só chega o ID token dele, que é conferido com as
 * chaves públicas do Google (sem conta de serviço nem dependência). Depois disso vale uma sessão nossa, em cookie que
 * a página não consegue ler.
 */
const crypto = require('crypto');

const CERTS = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DAY = 86400000;
const SESSION_MS = 60 * DAY;
const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });
const sha = (v) => crypto.createHash('sha256').update(v).digest('base64url');

let certs = { until: 0, list: {} };
let loading = null;
async function loadCerts() {
  const r = await fetch(CERTS, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const age = Number((/max-age=(\d+)/.exec(r.headers.get('cache-control') || '') || [])[1]) || 3600;
  certs = { until: Date.now() + age * 1000, list: await r.json() };
}
async function certFor(kid) {
  if (certs.until < Date.now() || !Object.hasOwn(certs.list, kid)) {
    try { await (loading ||= loadCerts().finally(() => { loading = null; })); } catch (e) {
      console.error('[login] chaves do Google:', e.message);
      throw fail(503, 'O servidor não conseguiu falar com o Google pra conferir o login. Tente de novo');
    }
  }
  return Object.hasOwn(certs.list, kid) ? certs.list[kid] : null;
}

/** Confere o ID token do Firebase e devolve o que ele diz: { uid, email, verified, name, photo, at }. */
async function verifyToken(token, projectId, { emulator = false, getCert = certFor } = {}) {
  const bad = () => fail(401, 'Login inválido ou vencido. Entre de novo', 'token');
  const parts = String(token || '').split('.');
  if (parts.length !== 3 || token.length > 8192 || !projectId) throw bad();
  let head;
  let p;
  try {
    [head, p] = parts.slice(0, 2).map((x) => JSON.parse(Buffer.from(x, 'base64url').toString('utf8')));
  } catch { throw bad(); }
  if (!head || !p) throw bad();
  if (!emulator) {
    if (head.alg !== 'RS256' || typeof head.kid !== 'string') throw bad();
    const cert = await getCert(head.kid);
    if (!cert || !crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), cert, Buffer.from(parts[2], 'base64url'))) throw bad();
  } else if (head.alg !== 'none') throw bad();
  const now = Date.now() / 1000;
  const skew = 60;
  if (p.aud !== projectId || p.iss !== 'https://securetoken.google.com/' + projectId || typeof p.sub !== 'string' || !p.sub || p.sub.length > 128) throw bad();
  if (!(p.exp > now - skew) || !(p.iat <= now + skew) || !(p.auth_time <= now + skew)) throw bad();
  return { uid: p.sub, email: String(p.email || ''), verified: !!p.email_verified, name: String(p.name || ''), photo: String(p.picture || ''), at: p.auth_time * 1000 };
}

function createSessions(db) {
  db.run('DELETE FROM sessions WHERE seen < ?', Date.now() - SESSION_MS);
  const label = (ua) => {
    const app = /Bismuto\//.test(ua) ? 'App do Bismuto' : /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
    const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
    return os ? `${app} no ${os}` : app;
  };
  return {
    maxAge: SESSION_MS / 1000,
    create(user, ua) {
      const token = crypto.randomBytes(32).toString('base64url');
      const now = Date.now();
      db.run('INSERT INTO sessions (hash, user, created, seen, agent) VALUES (?, ?, ?, ?, ?)', sha(token), user, now, now, label(String(ua || '')));
      return token;
    },
    /** { user, hash } da sessão, ou null. */
    find(token) {
      if (!/^[A-Za-z0-9_-]{43}$/.test(token || '')) return null;
      const s = db.get('SELECT hash, user, seen FROM sessions WHERE hash = ?', sha(token));
      const now = Date.now();
      if (!s || s.seen < now - SESSION_MS) return null;
      if (now - s.seen > 3600000) db.run('UPDATE sessions SET seen = ? WHERE hash = ?', now, s.hash);
      return s;
    },
    list: (user, hash) => db.all('SELECT hash, created, seen, agent FROM sessions WHERE user = ? ORDER BY seen DESC', user).map((s) => ({ id: s.hash.slice(0, 16), created: s.created, seen: s.seen, agent: s.agent, here: s.hash === hash })),
    drop: (hash) => db.run('DELETE FROM sessions WHERE hash = ?', hash),
    /** Encerra uma (pelo começo do id) ou todas menos a atual. Devolve quais foram. */
    end(user, id, keep) {
      const gone = db.all('SELECT hash FROM sessions WHERE user = ?', user).map((s) => s.hash).filter((h) => (id ? h.startsWith(id) && id.length === 16 : h !== keep));
      for (const h of gone) db.run('DELETE FROM sessions WHERE hash = ?', h);
      return gone;
    },
  };
}

/**
 * Login do app de computador. O Google não deixa entrar por dentro de um app, então o app mostra um código, a pessoa
 * digita o código no navegador onde já está logada, e o app, que guarda um segredo, busca a sessão dele.
 */
function createDevices() {
  const wait = new Map(); // código -> { secret, at, user }
  const TTL = 10 * 60000;
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const clean = () => { for (const [c, d] of wait) if (Date.now() - d.at > TTL) wait.delete(c); };
  return {
    start() {
      clean();
      if (wait.size > 500) throw fail(429, 'Muita gente entrando agora. Tente daqui a pouco');
      const code = Array.from({ length: 8 }, () => ABC[crypto.randomInt(ABC.length)]).join('');
      const secret = crypto.randomBytes(32).toString('base64url');
      wait.set(code, { secret: sha(secret), at: Date.now(), user: null });
      return { code, secret };
    },
    approve(code, user) {
      clean();
      const d = wait.get(String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
      if (!d || d.user) throw fail(404, 'Código errado ou vencido. Confira o que aparece no app');
      d.user = user;
    },
    /** null enquanto ninguém confirmou. Só entrega uma vez. */
    take(secret) {
      clean();
      const h = sha(String(secret || ''));
      for (const [code, d] of wait) if (d.secret === h) {
        if (!d.user) return null;
        wait.delete(code);
        return d.user;
      }
      throw fail(410, 'O código venceu. Peça outro', 'expired');
    },
  };
}

module.exports = { verifyToken, createSessions, createDevices };
