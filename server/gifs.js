/*
 * Busca de GIFs no KLIPY, com a chave que quem administra colocou nos ajustes. O GIF abre direto do endereço deles,
 * que é o que o KLIPY exige (docs.klipy.com/integration-requirements).
 */
const API = 'https://api.klipy.com/api/v1/';
const MEDIA = /^https:\/\/static\d*\.klipy\.com\/[^\s<>"]+$/;
const isKey = (k) => /^[\w-]{8,200}$/.test(String(k || ''));
const size = (n) => Math.min(4096, Math.max(1, Math.round(Number(n)) || 0));

/** GIF que veio numa mensagem. Só do KLIPY: outro endereço poderia servir pra vigiar quem abre a conversa. */
function clean(g) {
  if (!g || !MEDIA.test(g.url) || g.url.length > 1000 || !(g.w > 0) || !(g.h > 0)) return null;
  return { url: g.url, w: size(g.w), h: size(g.h), title: String(g.title || '').slice(0, 200) };
}
const pick = (file, sizes) => {
  for (const s of sizes) for (const f of ['webp', 'gif']) if (file?.[s]?.[f]?.url) return file[s][f];
  return null;
};
function item(x) {
  const big = pick(x.file, ['md', 'hd', 'sm']);
  const small = pick(x.file, ['sm', 'xs', 'md']);
  const g = big && clean({ url: big.url, w: big.width, h: big.height, title: x.title });
  return g && small && MEDIA.test(small.url) ? { ...g, thumb: small.url, slug: String(x.slug || '') } : null;
}

async function call(key, path, opts) {
  if (!isKey(key)) throw new Error('A busca de GIFs ainda não foi ligada');
  let r;
  try { r = await fetch(API + encodeURIComponent(key) + path, { signal: AbortSignal.timeout(10000), ...opts }); } catch { throw new Error('Não consegui falar com o KLIPY. Confira a internet'); }
  if (r.status === 429) throw new Error('Muitas buscas de GIF na última hora. Tente de novo daqui a pouco');
  const j = await r.json().catch(() => ({}));
  if (r.ok && j.result) return j;
  throw new Error(/api key/i.test(JSON.stringify(j.errors || '')) ? 'O KLIPY não aceitou a chave' : `O KLIPY respondeu com erro (${r.status})`);
}

const cache = new Map(); // a chave de teste só deixa 100 buscas por hora
/** Sem `q`, os que estão em alta. */
async function search(key, q = '', page = 1) {
  q = String(q).trim().slice(0, 100);
  page = Math.min(50, Math.max(1, Number(page) || 1));
  const id = `${key}|${q.toLowerCase()}|${page}`;
  const had = cache.get(id);
  if (had && Date.now() - had.at < 30 * 60000) return had.out;
  const p = new URLSearchParams({ page, per_page: 24, locale: 'br', content_filter: 'high', format_filter: 'webp,gif', ...(q ? { q } : {}) });
  const { data } = await call(key, `/gifs/${q ? 'search' : 'trending'}?${p}`);
  const out = { items: (data?.data || []).map(item).filter(Boolean), next: !!data?.has_next };
  cache.set(id, { at: Date.now(), out });
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  return out;
}
/** Conta pro KLIPY que o GIF foi usado. Não vai nada sobre a pessoa. */
const shared = (key, slug, q) => call(key, '/gifs/share/' + encodeURIComponent(slug), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: String(q || '').slice(0, 100) }) }).then(() => true, () => false);

module.exports = { search, shared, clean, isKey };
