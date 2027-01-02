/*
 * Criptografia do chat. Só algoritmos prontos do Node (nada inventado aqui além de como eles se juntam):
 *   Ed25519            assina pedidos, mensagens e sinais de chamada
 *   X25519 + HKDF      entrega a chave da conversa pra cada pessoa
 *   AES-256-GCM        cifra mensagens e anexos
 * O servidor usa só `verify`, `hash` e `requestText`; chave privada e chave de conversa nunca saem do app.
 */
const crypto = require('crypto');

const b64 = (b) => Buffer.from(b).toString('base64url');
const raw = (s) => Buffer.from(String(s), 'base64url');
const hash = (v) => crypto.createHash('sha256').update(v).digest('base64url');
const isKey = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);

const cache = new Map(); // montar o objeto da chave custa mais que usar
function pub(crv, x) {
  const id = crv + x;
  if (!cache.has(id)) {
    if (cache.size > 2000) cache.clear();
    cache.set(id, crypto.createPublicKey({ format: 'jwk', key: { kty: 'OKP', crv, x } }));
  }
  return cache.get(id);
}
function priv(crv, k) {
  const id = 'p' + crv + k.x;
  if (!cache.has(id)) cache.set(id, crypto.createPrivateKey({ format: 'jwk', key: { kty: 'OKP', crv, x: k.x, d: k.d } }));
  return cache.get(id);
}
function pair(type) {
  const { x, d } = crypto.generateKeyPairSync(type).privateKey.export({ format: 'jwk' });
  return { x, d };
}

/** Identidade de uma pessoa: { sign: {x, d}, box: {x, d} } (x = pública, d = privada). */
const newIdentity = () => ({ sign: pair('ed25519'), box: pair('x25519') });
const sign = (id, text) => b64(crypto.sign(null, Buffer.from(text), priv('Ed25519', id.sign)));
function verify(signPub, text, sig) {
  try { return isKey(signPub) && crypto.verify(null, Buffer.from(text), pub('Ed25519', signPub), raw(sig)); } catch { return false; }
}
/** Parte pública, com a chave de cifrar amarrada à de assinar. */
const card = (id) => ({ sign: id.sign.x, box: id.box.x, sig: sign(id, 'bz-box|' + id.box.x) });
const validCard = (c) => !!c && isKey(c.sign) && isKey(c.box) && verify(c.sign, 'bz-box|' + c.box, c.sig);

function gcm(key, plain, aad) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  return { iv: b64(iv), ct: b64(Buffer.concat([c.update(plain), c.final(), c.getAuthTag()])) };
}
function ungcm(key, { iv, ct }, aad) {
  const d = raw(ct);
  const c = crypto.createDecipheriv('aes-256-gcm', key, raw(iv), { authTagLength: 16 });
  c.setAAD(Buffer.from(aad));
  c.setAuthTag(d.subarray(-16));
  return Buffer.concat([c.update(d.subarray(0, -16)), c.final()]);
}

/** Cifra e assina um objeto. `ctx` prende o conteúdo ao lugar dele: não dá pra reaproveitar em outra conversa ou mensagem. */
function seal(id, key, ctx, obj) {
  const head = `bz|${ctx}|${id.sign.x}`;
  const box = gcm(key, JSON.stringify(obj), head);
  return { spk: id.sign.x, ...box, sig: sign(id, `${head}|${box.iv}|${box.ct}`) };
}
/** Abre ou lança erro. Quem chama ainda precisa conferir se `env.spk` é mesmo de quem diz ser. */
function open(key, ctx, env) {
  const head = `bz|${ctx}|${env.spk}`;
  if (!verify(env.spk, `${head}|${env.iv}|${env.ct}`, env.sig)) throw new Error('assinatura inválida');
  return JSON.parse(ungcm(key, env, head));
}

/** Embrulha um segredo pra uma pessoa. Só ela abre, e sabe que veio de quem assina. */
function wrap(id, toBox, ctx, secret) {
  const eph = pair('x25519');
  const dh = crypto.diffieHellman({ privateKey: priv('X25519', eph), publicKey: pub('X25519', toBox) });
  const key = Buffer.from(crypto.hkdfSync('sha256', dh, raw(eph.x), `bz-wrap|${ctx}|${toBox}`, 32));
  const box = gcm(key, secret, `${ctx}|${id.sign.x}`);
  const body = { to: toBox, eph: eph.x, spk: id.sign.x, ...box };
  return { ...body, sig: sign(id, wrapText(ctx, body)) };
}
const wrapText = (ctx, w) => ['bz-wrap', ctx, w.to, w.eph, w.spk, w.iv, w.ct].join('|');
function unwrap(id, ctx, w) {
  if (w.to !== id.box.x || !verify(w.spk, wrapText(ctx, w), w.sig)) throw new Error('chave inválida');
  const dh = crypto.diffieHellman({ privateKey: priv('X25519', id.box), publicKey: pub('X25519', w.eph) });
  const key = Buffer.from(crypto.hkdfSync('sha256', dh, raw(w.eph), `bz-wrap|${ctx}|${id.box.x}`, 32));
  return ungcm(key, w, `${ctx}|${w.spk}`);
}
/** Prova de que quem trocou a chave da conversa tinha a anterior. */
const proof = (oldKey, conv, e, newKey) => crypto.createHmac('sha256', oldKey).update(`bz-epoch|${conv}|${e}|${hash(newKey)}`).digest('base64url');

/** Código que duas pessoas comparam pra ter certeza de que ninguém trocou as chaves no meio: 6 grupos de 5 números. */
function fingerprint(c) {
  const h = crypto.createHash('sha512').update(`bz-id|${c.sign}|${c.box}`).digest();
  return Array.from({ length: 6 }, (_, i) => String(h.readUIntBE(i * 5, 5) % 100000).padStart(5, '0')).join(' ');
}

/** O que quem administra assina pra confirmar a chave nova de alguém. */
const vouchText = (dev, c) => `bz-vouch|${dev}|${c.sign}|${c.box}`;
const requestText = (method, url, time, nonce, body) => ['bz-req', method, url, time, nonce, body].join('\n');

// ---------- anexos ----------
// Em blocos, cada um autenticado: dá pra pular pro meio do vídeo sem baixar tudo. O último bloco é marcado,
// então um arquivo cortado não passa. A chave é única por arquivo, por isso o número do bloco serve de IV.
const CHUNK = 65536;
const TAG = 16;
const chunksOf = (size) => Math.max(1, Math.ceil(size / CHUNK));
const sealedSize = (size) => size + chunksOf(size) * TAG;
function chunkIv(i) {
  const iv = Buffer.alloc(12);
  iv.writeUInt32BE(i, 8);
  return iv;
}
const chunkAad = (i, last) => Buffer.from(`bz-file|${i}|${last ? 1 : 0}`);
/** Bytes de `src` (iterável) cifrados em blocos. `size` tem que ser o tamanho exato. */
async function* sealFile(key, src, size) {
  const n = chunksOf(size);
  let i = 0;
  let got = 0;
  let buf = Buffer.alloc(0);
  const enc = (part) => {
    const c = crypto.createCipheriv('aes-256-gcm', key, chunkIv(i));
    c.setAAD(chunkAad(i, i === n - 1));
    i++;
    return Buffer.concat([c.update(part), c.final(), c.getAuthTag()]);
  };
  for await (const part of src) {
    got += part.length;
    buf = buf.length ? Buffer.concat([buf, part]) : part;
    while (buf.length > CHUNK) {
      yield enc(buf.subarray(0, CHUNK));
      buf = buf.subarray(CHUNK);
    }
  }
  if (got !== size) throw new Error('O arquivo mudou enquanto era enviado');
  yield enc(buf);
}
/** Que pedaço cifrado baixar pra ter os bytes start..end (inclusive). */
function fileRange(size, start, end) {
  const first = Math.floor(start / CHUNK);
  const last = Math.floor(end / CHUNK);
  return { first, from: first * (CHUNK + TAG), to: Math.min(sealedSize(size), (last + 1) * (CHUNK + TAG)) - 1 };
}
/** Decifra o pedaço baixado e devolve só os bytes start..end. */
async function* openFile(key, src, size, start, end) {
  const n = chunksOf(size);
  let i = fileRange(size, start, end).first;
  let buf = Buffer.alloc(0);
  const dec = (part) => {
    const c = crypto.createDecipheriv('aes-256-gcm', key, chunkIv(i), { authTagLength: TAG });
    c.setAAD(chunkAad(i, i === n - 1));
    c.setAuthTag(part.subarray(-TAG));
    const plain = Buffer.concat([c.update(part.subarray(0, -TAG)), c.final()]);
    const at = i++ * CHUNK;
    return plain.subarray(Math.max(0, start - at), Math.max(0, end + 1 - at));
  };
  for await (const part of src) {
    buf = Buffer.concat([buf, part]);
    while (buf.length >= CHUNK + TAG) {
      yield dec(buf.subarray(0, CHUNK + TAG));
      buf = buf.subarray(CHUNK + TAG);
    }
  }
  if (buf.length) yield dec(buf);
  if (i !== Math.floor(end / CHUNK) + 1) throw new Error('O arquivo veio incompleto');
}

module.exports = { b64, raw, hash, isKey, newIdentity, sign, verify, card, validCard, seal, open, wrap, unwrap, proof, fingerprint, vouchText, requestText, sealedSize, sealFile, fileRange, openFile };
