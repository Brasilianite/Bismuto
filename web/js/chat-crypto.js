/*
 * Criptografia das conversas, no navegador. É o par de server/chat-crypto.js (test/chat-crypto.test.js confere os dois):
 *   Ed25519            assina pedidos, mensagens e sinais de chamada
 *   X25519 + HKDF      entrega a chave da conversa pra cada pessoa
 *   AES-256-GCM        cifra mensagens e anexos
 * Os algoritmos vêm da biblioteca noble (web/vendor/noble.js), porque nem todo celular tem Ed25519 no navegador. Os
 * anexos usam o AES do próprio navegador, que é bem mais rápido. Chave nenhuma sai daqui sem estar cifrada.
 */
const BzCrypto = (() => {
  const N = Noble;
  const utf = new TextEncoder();
  const bytes = (v) => (typeof v === 'string' ? utf.encode(v) : v);
  function b64(b) {
    let s = '';
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function raw(s) {
    const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i++) out[i] = t.charCodeAt(i);
    return out;
  }
  const random = (n) => crypto.getRandomValues(new Uint8Array(n));
  const hex = (n) => [...random(n)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const hash = (v) => b64(N.sha256(bytes(v)));
  const isKey = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);
  function pair(curve) {
    const d = random(32);
    return { x: b64(curve.getPublicKey(d)), d: b64(d) };
  }

  /** Identidade de uma pessoa: { sign: {x, d}, box: {x, d} } (x = pública, d = privada). */
  const newIdentity = () => ({ sign: pair(N.ed25519), box: pair(N.x25519) });
  const sign = (id, text) => b64(N.ed25519.sign(bytes(text), raw(id.sign.d)));
  function verify(signPub, text, sig) {
    // zip215: false segue a mesma regra do servidor (RFC 8032)
    try { return isKey(signPub) && N.ed25519.verify(raw(sig), bytes(text), raw(signPub), { zip215: false }); } catch { return false; }
  }
  /** Parte pública, com a chave de cifrar amarrada à de assinar. */
  const card = (id) => ({ sign: id.sign.x, box: id.box.x, sig: sign(id, 'bz-box|' + id.box.x) });
  const checked = new Map(); // conferir assinatura custa: a mesma chave não é conferida de novo
  function validCard(c) {
    if (!c || !isKey(c.sign) || !isKey(c.box)) return false;
    const k = `${c.sign}|${c.box}|${c.sig}`;
    if (!checked.has(k)) checked.set(k, verify(c.sign, 'bz-box|' + c.box, c.sig));
    return checked.get(k);
  }

  function gcm(key, plain, aad) {
    const iv = random(12);
    return { iv: b64(iv), ct: b64(N.gcm(key, iv, bytes(aad)).encrypt(bytes(plain))) };
  }
  const ungcm = (key, { iv, ct }, aad) => N.gcm(key, raw(iv), bytes(aad)).decrypt(raw(ct));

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
    return JSON.parse(new TextDecoder().decode(ungcm(key, env, head)));
  }

  const wrapKey = (dh, eph, ctx, to) => N.hkdf(N.sha256, dh, raw(eph), utf.encode(`bz-wrap|${ctx}|${to}`), 32);
  const wrapText = (ctx, w) => ['bz-wrap', ctx, w.to, w.eph, w.spk, w.iv, w.ct].join('|');
  /** Embrulha um segredo pra uma pessoa. Só ela abre, e sabe que veio de quem assina. */
  function wrap(id, toBox, ctx, secret) {
    const eph = pair(N.x25519);
    const box = gcm(wrapKey(N.x25519.getSharedSecret(raw(eph.d), raw(toBox)), eph.x, ctx, toBox), secret, `${ctx}|${id.sign.x}`);
    const body = { to: toBox, eph: eph.x, spk: id.sign.x, ...box };
    return { ...body, sig: sign(id, wrapText(ctx, body)) };
  }
  function unwrap(id, ctx, w) {
    if (w.to !== id.box.x || !verify(w.spk, wrapText(ctx, w), w.sig)) throw new Error('chave inválida');
    return ungcm(wrapKey(N.x25519.getSharedSecret(raw(id.box.d), raw(w.eph)), w.eph, ctx, id.box.x), w, `${ctx}|${w.spk}`);
  }
  /** Prova de que quem trocou a chave da conversa tinha a anterior. */
  const proof = (oldKey, conv, e, newKey) => b64(N.hmac(N.sha256, oldKey, utf.encode(`bz-epoch|${conv}|${e}|${hash(newKey)}`)));

  /** Código que duas pessoas comparam pra ter certeza de que ninguém trocou as chaves no meio: 6 grupos de 5 números. */
  function fingerprint(c) {
    const h = N.sha512(utf.encode(`bz-id|${c.sign}|${c.box}`));
    return Array.from({ length: 6 }, (_, i) => String(h.subarray(i * 5, i * 5 + 5).reduce((t, x) => t * 256 + x, 0) % 100000).padStart(5, '0')).join(' ');
  }
  /** O que quem administra assina pra confirmar a chave nova de alguém. */
  const vouchText = (dev, c) => `bz-vouch|${dev}|${c.sign}|${c.box}`;
  const requestText = (method, url, time, nonce, body) => ['bz-req', method, url, time, nonce, body].join('\n');

  // ---------- cofre: as chaves da pessoa, cifradas com a senha das conversas ----------
  const ITER = 600000;
  async function vaultKey(password, salt, iter = ITER) {
    const pass = utf.encode(password.normalize('NFKC'));
    if (!crypto.subtle) return N.pbkdf2Async(N.sha256, pass, salt, { c: iter, dkLen: 32 });
    const k = await crypto.subtle.importKey('raw', pass, 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, 256));
  }
  const closeVault = (key, salt, iter, obj) => ({ salt: b64(salt), iter, ...gcm(key, JSON.stringify(obj), `bz-vault|${b64(salt)}|${iter}`) });
  const openVault = (key, v) => JSON.parse(new TextDecoder().decode(ungcm(key, v, `bz-vault|${v.salt}|${v.iter}`)));

  // ---------- anexos ----------
  // Em blocos, cada um autenticado: dá pra pular pro meio do vídeo sem baixar tudo. O último bloco é marcado,
  // então um arquivo cortado não passa. A chave é única por arquivo, por isso o número do bloco serve de IV.
  // Quem abre é o service worker (web/sw.js).
  const CHUNK = 65536;
  const TAG = 16;
  const sealedSize = (size) => size + Math.max(1, Math.ceil(size / CHUNK)) * TAG;
  function chunkBox(i, last) {
    const iv = new Uint8Array(12);
    new DataView(iv.buffer).setUint32(8, i);
    return { iv, aad: utf.encode(`bz-file|${i}|${last ? 1 : 0}`) };
  }
  const PART = 64; // blocos por pedido: 4 MB
  /** Pedaços cifrados de um Blob, a partir do bloco `from`: { at, data }. */
  async function* sealBlob(key, blob) {
    const n = Math.max(1, Math.ceil(blob.size / CHUNK));
    const k = crypto.subtle && await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
    for (let i = 0; i < n; i += PART) {
      const some = [];
      const plain = new Uint8Array(await blob.slice(i * CHUNK, (i + PART) * CHUNK).arrayBuffer());
      for (let j = i; j < Math.min(n, i + PART); j++) {
        const { iv, aad } = chunkBox(j, j === n - 1);
        const part = plain.subarray((j - i) * CHUNK, (j - i + 1) * CHUNK);
        some.push(k ? new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, k, part)) : N.gcm(key, iv, aad).encrypt(part));
      }
      yield { at: i * (CHUNK + TAG), data: new Blob(some) };
    }
  }

  return { b64, raw, random, hex, hash, isKey, newIdentity, sign, verify, card, validCard, seal, open, wrap, unwrap, proof, fingerprint, vouchText, requestText, ITER, vaultKey, closeVault, openVault, sealedSize, sealBlob };
})();
