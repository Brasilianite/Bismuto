/*
 * Ponto de encontro: o endereço de teste do túnel muda toda vez, então o servidor deixa o atual no Firestore do projeto, e o
 * app de quem já entrou acha ele de novo. O que vai pra lá é cifrado: só abre com a chave que o servidor entrega a quem tem
 * conta. Cada Bismuto tem um par de chaves Ed25519; o id dele sai da pública, e com a assinatura ninguém se passa por ele.
 * O Firestore só deixa escrever no documento quem é dono dele (firestore.rules), então o servidor cria pra si uma conta no
 * Firebase, que não é conta de ninguém no Bismuto.
 */
const crypto = require('crypto');

const PRE = Buffer.from('302a300506032b6570032100', 'hex'); // cabeçalho SPKI de uma chave Ed25519
const b64 = (b) => Buffer.from(b).toString('base64url');

/** A senha do site do Pages (conta/ponte.js), que sai da chave privada: só quem tem os dados do servidor consegue montar. */
const sitePass = (me) => crypto.createHmac('sha256', Buffer.from(me.priv, 'base64url')).update('bismuto-site').digest('base64url');

function createMeeting({ db, firebase, authEmulator = '', storeEmulator = process.env.FIRESTORE_EMULATOR_HOST || '', wait = 15000 }) {
  const read = () => { try { return JSON.parse(db.setting('ponto')); } catch { return null; } };
  let me = read();
  if (!me) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    me = { priv: b64(privateKey.export({ type: 'pkcs8', format: 'der' })), pub: b64(publicKey.export({ type: 'spki', format: 'der' }).subarray(PRE.length)), key: b64(crypto.randomBytes(32)) };
    db.set('ponto', JSON.stringify(me));
  }
  const keep = (x) => { Object.assign(me, x); db.set('ponto', JSON.stringify(me)); };
  const priv = crypto.createPrivateKey({ key: Buffer.from(me.priv, 'base64url'), type: 'pkcs8', format: 'der' });
  const id = crypto.createHash('sha256').update(Buffer.from(me.pub, 'base64url')).digest('hex').slice(0, 32);
  const sign = (text) => b64(crypto.sign(null, Buffer.from(text), priv));

  // ---------- Firebase ----------
  const on = !!(firebase.projectId && firebase.apiKey) && (!authEmulator || !!storeEmulator);
  const google = (host, real) => (host ? `http://${host}/${real}` : `https://${real}`);
  async function post(url, body, opts = {}) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000), ...opts });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error?.message || 'HTTP ' + r.status), { status: r.status });
    return j;
  }
  let token = { until: 0, id: '' };
  async function login() {
    if (token.until > Date.now()) return token.id;
    const at = (what) => `${google(authEmulator, 'identitytoolkit.googleapis.com')}/v1/accounts:${what}?key=${encodeURIComponent(firebase.apiKey)}`;
    let r;
    if (!me.mail) {
      const [mail, pass] = [`ponto-${id}@bismuto.invalid`, b64(crypto.randomBytes(24))];
      r = await post(at('signUp'), { email: mail, password: pass, returnSecureToken: true });
      keep({ mail, pass, doc: r.localId });
    } else r = await post(at('signInWithPassword'), { email: me.mail, password: me.pass, returnSecureToken: true });
    token = { id: r.idToken, until: Date.now() + (Number(r.expiresIn) || 3600) * 1000 - 120000 };
    return token.id;
  }
  function seal(url) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', Buffer.from(me.key, 'base64url'), iv);
    c.setAAD(Buffer.from(id));
    const box = b64(Buffer.concat([iv, c.update(JSON.stringify({ url, at: Date.now() }), 'utf8'), c.final(), c.getAuthTag()]));
    return `${box}.${sign(`bismuto-ponto|${id}|${box}`)}`;
  }
  async function write(url) {
    const t = await login();
    const doc = `${storeEmulator ? 'http://' + storeEmulator : 'https://firestore.googleapis.com'}/v1/projects/${encodeURIComponent(firebase.projectId)}/databases/(default)/documents/pontos/${me.doc}`;
    await post(doc, { fields: { v: { stringValue: seal(url) } } }, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t } });
  }

  let want = '';
  let done = '';
  let timer = null;
  let busy = false;
  let closed = false;
  let fails = 0;
  let error = '';
  async function push() {
    clearTimeout(timer);
    if (busy || closed || want === done) return;
    busy = true;
    const url = want;
    try {
      await write(url);
      done = url;
      fails = 0;
      if (error) console.log('[ponto] O endereço novo já está no ponto de encontro.');
      error = '';
    } catch (e) {
      if (e.status === 401 || e.status === 403) token.until = 0;
      if (!error) console.error(`[ponto] Não consegui guardar o endereço no ponto de encontro (${e.message.slice(0, 160)}). Ele está ligado no Firebase? Veja o README. Continuo tentando.`);
      error = e.message;
      fails++;
    }
    busy = false;
    if (!closed && want !== done) (timer = setTimeout(push, fails ? Math.min(wait * 2 ** (fails - 1), 30 * 60000) : 0)).unref();
  }
  return {
    id,
    /** Prova de que este servidor é o dono do id. Assina também o endereço por onde o pedido veio: repassada por outro, não serve. */
    prove: (host, challenge) => ({ id, pub: me.pub, sig: sign(`bismuto-prova|${host}|${challenge}`) }),
    /** O que o app de quem tem conta guarda pra achar este Bismuto depois. */
    card: () => ({ id, pub: me.pub, key: me.key, doc: (on && me.doc) || '', project: firebase.projectId }),
    publish(url) { if (!on || !url) return; want = url; fails = 0; push(); },
    pass: sitePass(me),
    get state() { return !on ? 'desligado' : error ? 'erro' : done ? 'ligado' : 'esperando'; },
    close() { closed = true; clearTimeout(timer); },
  };
}
module.exports = { createMeeting, sitePass };
