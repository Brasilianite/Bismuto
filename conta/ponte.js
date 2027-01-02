/*
 * O endereço fixo do Bismuto (.pages.dev). Roda na Cloudflare e faz o que a ponte do app faz (desktop/ponte.js): acha no ponto
 * de encontro onde o servidor está agora, confere se é ele mesmo e leva tudo pra lá. Pro navegador o endereço nunca muda, então
 * o login e as chaves das conversas continuam quando o link do túnel troca.
 * tools/conta.js monta: CARD é o cartão do servidor e `pass` é a senha que só este site e o servidor sabem. Este arquivo não é público.
 */
import CARD from './cartao.js';

const te = new TextEncoder();
const raw = (s) => Uint8Array.from(atob(String(s || '').replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const b64 = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let pub = null;
async function signed(text, sig) {
  try {
    pub ||= await crypto.subtle.importKey('raw', raw(CARD.pub), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, pub, raw(sig), te.encode(text));
  } catch { return false; }
}
const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'manual' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };

/** O endereço que está no ponto de encontro, só se foi o servidor que escreveu. */
async function meet() {
  const d = await get(`${CARD.store || 'https://firestore.googleapis.com'}/v1/projects/${CARD.project}/databases/(default)/documents/pontos/${CARD.doc}`);
  const [box, sig] = String(d.fields?.v?.stringValue).split('.');
  if (!(await signed(`bismuto-ponto|${CARD.id}|${box}`, sig))) return null;
  const b = raw(box);
  const key = await crypto.subtle.importKey('raw', raw(CARD.key), 'AES-GCM', false, ['decrypt']);
  const { url } = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: te.encode(CARD.id) }, key, b.subarray(12))));
  return new URL(url).origin;
}
/** Quem responde lá é este Bismuto? Um link do túnel que caiu pode ir parar com outra pessoa. */
async function proved(base) {
  const c = b64(crypto.getRandomValues(new Uint8Array(24)));
  const p = await get(`${base}/api/prova?c=${c}`);
  return p.id === CARD.id && p.pub === CARD.pub && signed(`bismuto-prova|${new URL(base).host}|${c}`, p.sig);
}

const KEEP = 5 * 60000; // de quanto em quanto tempo confere de novo
const AGAIN = 8000; // fora do ar, o quanto esperar pra perguntar de novo: o plano grátis do Firestore tem limite por dia
let at = { base: '', ok: 0, tried: 0 };
let looking = null;
function find() {
  if (at.base && Date.now() - at.ok < KEEP) return at.base;
  if (!at.base && Date.now() - at.tried < AGAIN) return '';
  return (looking ||= (async () => {
    let base = '';
    try { const u = (at.base && (await proved(at.base).catch(() => false)) && at.base) || (await meet()); if (u && (u === at.base || (await proved(u)))) base = u; } catch { /* fora do ar */ }
    at = { base, ok: Date.now(), tried: Date.now() };
    looking = null;
    return base;
  })());
}

const GONE = [502, 503, 504, 521, 522, 523, 524, 530]; // a Cloudflare, sem ninguém do outro lado
const DROP = ['host', 'cf-connecting-ip', 'cf-ew-via', 'cdn-loop', 'x-forwarded-for', 'x-forwarded-proto', 'x-real-ip', 'forwarded', 'x-bismuto-via', 'x-bismuto-ip', 'x-bismuto-host'];
/** Leva o pedido. null: ninguém respondeu. */
async function pass(req, url, base) {
  const h = new Headers(req.headers);
  const ip = req.headers.get('cf-connecting-ip') || '';
  for (const k of DROP) h.delete(k);
  if (h.get('origin') === url.origin) h.set('origin', base);
  if (h.get('referer')?.startsWith(url.origin + '/')) h.set('referer', base + h.get('referer').slice(url.origin.length));
  h.set('x-bismuto-via', CARD.pass);
  h.set('x-bismuto-ip', ip);
  h.set('x-bismuto-host', url.host);
  let r;
  try { r = await fetch(base + url.pathname + url.search, { method: req.method, headers: h, body: ['GET', 'HEAD'].includes(req.method) ? undefined : req.body, duplex: 'half', redirect: 'manual' }); } catch { return null; }
  if (GONE.includes(r.status) && !/json/.test(r.headers.get('content-type') || '')) return null;
  return r;
}

const PAGE = { 'Content-Security-Policy': CARD.csp, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups' };
/** Um arquivo que está no próprio site: a página de criar conta e a de fora do ar. */
async function own(env, url, path, status = 0) {
  const r = await env.ASSETS.fetch(new URL(path, url.origin));
  const out = new Response(r.body, { status: status || r.status, headers: r.headers });
  for (const [k, v] of Object.entries(PAGE)) out.headers.set(k, v);
  if (status) out.headers.set('Cache-Control', 'no-store');
  return out;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.hostname !== CARD.host && url.hostname.endsWith('.' + CARD.host)) return Response.redirect(`https://${CARD.host}${url.pathname}${url.search}`, 302); // endereço de uma publicação só: o login ficaria perdido lá
    if (['/criar-conta', '/conta.js', '/images/cartao.jpg'].includes(url.pathname)) return own(env, url, url.pathname); // só existem aqui, e a foto do cartão aparece até com o servidor desligado
    // o endereço pode ter acabado de mudar: quem só está lendo tenta de novo no novo, sem ver erro
    for (let k = 0; k < (['GET', 'HEAD'].includes(req.method) ? 2 : 1); k++) {
      const base = await find();
      if (!base) break;
      const r = await pass(req, url, base);
      if (r) return r;
      if (at.base === base) at = { base: '', ok: 0, tried: 0 };
    }
    if (req.method === 'GET' && (req.headers.get('accept') || '').includes('text/html')) return own(env, url, '/fora', 503);
    if (req.method === 'GET' && !/^\/(api|ws|_)/.test(url.pathname)) return own(env, url, url.pathname);
    return Response.json({ error: 'Sem conexão com o Bismuto' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  },
};
