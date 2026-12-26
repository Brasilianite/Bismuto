/*
 * O lado do app no ponto de encontro (server/ponto.js): confere se quem responde é mesmo o Bismuto de antes e acha o endereço
 * novo quando o antigo some. O id de um Bismuto sai da chave pública dele, então ninguém responde por um id que não é seu.
 */
const crypto = require('crypto');

const PRE = Buffer.from('302a300506032b6570032100', 'hex'); // cabeçalho SPKI de uma chave Ed25519
const raw = (s) => Buffer.from(String(s || ''), 'base64url');
const idOf = (pub) => crypto.createHash('sha256').update(raw(pub)).digest('hex').slice(0, 32);
const isId = (id) => /^[0-9a-f]{32}$/.test(id || '');
function signed(pub, text, sig) {
  try { return raw(pub).length === 32 && crypto.verify(null, Buffer.from(text), crypto.createPublicKey({ key: Buffer.concat([PRE, raw(pub)]), type: 'spki', format: 'der' }), raw(sig)); } catch { return false; }
}
const get = async (url, ms) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), redirect: 'error' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };

/** Quem responde em `base` prova que é o Bismuto `id`? A assinatura leva o endereço: repassada por outro site, não vale. */
async function prove(base, id, ms = 8000) {
  if (!isId(id)) return false;
  const c = crypto.randomBytes(24).toString('base64url');
  try {
    const p = await get(`${base}api/prova?c=${c}`, ms);
    return p.id === id && idOf(p.pub) === id && signed(p.pub, `bismuto-prova|${new URL(base).host}|${c}`, p.sig);
  } catch { return false; }
}
/** O cartão que o servidor entrega a quem tem conta, conferido. null se não for do Bismuto `id`. */
function card(c, id) {
  if (!c || c.id !== id || idOf(c.pub) !== id || raw(c.key).length !== 32) return null;
  return { id, pub: c.pub, key: c.key, doc: /^[\w-]{1,128}$/.test(c.doc || '') ? c.doc : '', project: /^[a-z0-9-]{1,64}$/.test(c.project || '') ? c.project : '', by: String(c.by || '').slice(0, 60) };
}
/** Abre o que está no ponto de encontro: { url, at }, ou null se não foi este Bismuto que escreveu. */
function unseal(me, text) {
  const [box, sig] = String(text).split('.');
  if (!signed(me.pub, `bismuto-ponto|${me.id}|${box}`, sig)) return null;
  try {
    const b = raw(box);
    const d = crypto.createDecipheriv('aes-256-gcm', raw(me.key), b.subarray(0, 12));
    d.setAAD(Buffer.from(me.id));
    d.setAuthTag(b.subarray(-16));
    const { url, at } = JSON.parse(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8'));
    const u = new URL(url);
    return u.protocol === 'https:' && Number.isSafeInteger(at) ? { url: u.origin + '/', at } : null;
  } catch { return null; }
}
/** O endereço que está no ponto de encontro agora. */
async function meet(me, ms = 10000) {
  if (!me?.doc || !me.project) return null;
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  try {
    const d = await get(`${host ? 'http://' + host : 'https://firestore.googleapis.com'}/v1/projects/${me.project}/databases/(default)/documents/pontos/${me.doc}`, ms);
    return unseal(me, d.fields?.v?.stringValue);
  } catch { return null; }
}
module.exports = { prove, card, unseal, meet };
