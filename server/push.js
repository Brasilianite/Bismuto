/*
 * Avisos com o Bismuto fechado. Chegam por dois caminhos:
 *   no navegador e no iPhone   pelo Web Push do próprio navegador (Google, Mozilla, Apple ou Microsoft), cifrado daqui até o aparelho
 *   no app de Android          pela conexão que o vigia do app deixa aberta (live.guards), sem passar por ninguém
 * O conteúdo das conversas não vai: o servidor não consegue ler. O aviso diz quem mandou e onde.
 */
const crypto = require('crypto');

const HOSTS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com|([\w-]+\.)*push\.apple\.com)$/;
const MAX = 20; // aparelhos por pessoa
const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });
const b64 = (b) => Buffer.from(b).toString('base64url');
const hkdf = (key, salt, info, n) => Buffer.from(crypto.hkdfSync('sha256', key, salt, info, n));

/** Cifra pro aparelho (RFC 8291, aes128gcm). O serviço de avisos no caminho só vê o tamanho. */
function seal(text, p256dh, auth) {
  const ecdh = crypto.createECDH('prime256v1');
  const mine = ecdh.generateKeys();
  const ikm = hkdf(ecdh.computeSecret(p256dh), auth, Buffer.concat([Buffer.from('WebPush: info\0'), p256dh, mine]), 32);
  const salt = crypto.randomBytes(16);
  const c = crypto.createCipheriv('aes-128-gcm', hkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hkdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
  const body = Buffer.concat([c.update(text), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21);
  salt.copy(head);
  head.writeUInt32BE(4096, 16);
  head[20] = mine.length;
  return Buffer.concat([head, mine, body]);
}

/** user(id) -> a linha da pessoa, ou null; site() -> o endereço do Bismuto; local: aceita um serviço de avisos nesta máquina, pros testes */
function createPush({ db, live, user, site, local = false }) {
  let jwk;
  try { jwk = JSON.parse(db.setting('vapid')); } catch { /* primeira vez */ }
  if (!jwk) db.set('vapid', JSON.stringify((jwk = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }))));
  const priv = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
  const key = b64(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]));

  const tokens = new Map(); // serviço -> { until, t }
  /** Diz pro serviço de avisos quem está mandando. Vai o endereço do site, nunca o e-mail de ninguém. */
  function token(aud) {
    const had = tokens.get(aud);
    if (had && had.until > Date.now()) return had.t;
    const url = site();
    const text = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: /^https:/.test(url) ? url : 'https://github.com/Brasilianite/Bismuto' }))}`;
    const t = `${text}.${b64(crypto.sign('sha256', Buffer.from(text), { key: priv, dsaEncoding: 'ieee-p1363' }))}`;
    tokens.set(aud, { until: Date.now() + 6 * 3600000, t });
    return t;
  }
  async function post(sub, note, again = true) {
    let wait = 0;
    try {
      const r = await fetch(sub.endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `vapid t=${token(new URL(sub.endpoint).origin)}, k=${key}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
          TTL: String(note.ringing ? 40 : 86400), Urgency: note.ringing || note.chat ? 'high' : 'normal',
          Topic: crypto.createHash('sha256').update(note.tag).digest('base64url').slice(0, 32), // sem internet, só o último de cada conversa espera
        },
        body: seal(JSON.stringify(note), Buffer.from(sub.p256dh, 'base64url'), Buffer.from(sub.auth, 'base64url')),
      });
      await r.arrayBuffer().catch(() => {});
      if ([403, 404, 410].includes(r.status)) db.run('DELETE FROM pushes WHERE endpoint = ?', sub.endpoint); // desligaram lá no aparelho
      else if (r.status === 429 || r.status >= 500) wait = 15000;
      else if (!r.ok) console.error('[avisos] o serviço respondeu', r.status);
    } catch (e) { wait = 15000; if (!again) console.error('[avisos]', e.message); }
    if (wait && again && !note.ringing) setTimeout(() => { if (!closed) post(sub, note, false); }, wait).unref();
  }
  let closed = false;
  return {
    key,
    /** Liga os avisos neste aparelho, presos à sessão: sair da conta desliga. */
    add(me, hash, sub) {
      let url;
      try { url = new URL(sub.endpoint); } catch { throw fail(400, 'Aviso inválido'); }
      const keys = sub.keys || {};
      const size = (v) => (typeof v === 'string' && /^[\w-]+=*$/.test(v) ? Buffer.from(v, 'base64url').length : 0);
      if (!(url.protocol === 'https:' && !url.port && HOSTS.test(url.hostname)) && !(local && url.hostname === '127.0.0.1')) throw fail(400, 'Este navegador usa um serviço de avisos que o Bismuto não conhece');
      if (url.href.length > 1000 || size(keys.p256dh) !== 65 || size(keys.auth) !== 16) throw fail(400, 'Aviso inválido');
      db.run('INSERT INTO pushes (endpoint, user, hash, p256dh, auth, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (endpoint) DO UPDATE SET user = ?2, hash = ?3, p256dh = ?4, auth = ?5, at = ?6', url.href, me, hash, keys.p256dh, keys.auth, Date.now());
      db.run('DELETE FROM pushes WHERE user = ?1 AND endpoint NOT IN (SELECT endpoint FROM pushes WHERE user = ?1 ORDER BY at DESC LIMIT ?2)', me, MAX);
    },
    remove: (me, endpoint) => db.run('DELETE FROM pushes WHERE user = ? AND endpoint = ?', me, String(endpoint || '')),
    /** note: { title, body, tag, path, ringing?, chat? }. Quem está com o Bismuto na tela daquele aparelho já vê por lá. */
    send(to, note) {
      const u = user(to);
      if (!u || u.banned || u.presence === 'dnd') return;
      live.guards(to, { t: 'push', ...note });
      for (const s of db.all('SELECT * FROM pushes WHERE user = ?', to)) if (!live.awake(to, s.hash)) post(s, note);
    },
    close() { closed = true; },
  };
}
module.exports = { createPush, seal };
