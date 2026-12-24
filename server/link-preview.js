/*
 * Prévia dos links das publicações. Quem busca é o servidor, então só abre endereço público: sem isso, um link publicado
 * faria o servidor acessar a rede interna de quem hospeda. Nas conversas não há busca nenhuma, porque são cifradas.
 *
 *   preview(url) -> null | { type: 'x', id } | { type: 'card', url, site, title, text, image, embed, video }
 *   fetchImage(url) -> null | { type, buf }
 */
const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');
const zlib = require('zlib');
const { sniff } = require('./media');

const MAX = 768 * 1024; // o que interessa fica no começo da página
const MAX_IMAGE = 4 * 1024 * 1024;
const UA = 'Mozilla/5.0 (compatible; LinkPreview/1.0)';

const blocked = new net.BlockList();
for (const [ip, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) blocked.addSubnet(ip, n, 'ipv4');
/** De IPv6 só passa o que é endereço público (2000::/3), menos os que carregam um IPv4 dentro. */
const open6 = new net.BlockList();
open6.addSubnet('2000::', 3, 'ipv6');
const tunnel6 = new net.BlockList();
tunnel6.addSubnet('2001::', 32, 'ipv6');
tunnel6.addSubnet('2002::', 16, 'ipv6');
function isPublic(ip) {
  const v = net.isIP(ip);
  if (v === 4) return !blocked.check(ip, 'ipv4');
  return v === 6 && open6.check(ip, 'ipv6') && !tunnel6.check(ip, 'ipv6');
}
/** Confere o IP que vai ser usado de verdade, já resolvido. */
function lookup(host, opts, cb) {
  dns.lookup(host, { ...opts, all: true }, (err, list) => {
    if (err) return cb(err);
    if (!list.length || !list.every((a) => isPublic(a.address))) return cb(new Error('Endereço da rede interna'));
    if (opts.all) cb(null, list);
    else cb(null, list[0].address, list[0].family);
  });
}
function publicUrl(s, base) {
  try {
    const u = new URL(s, base);
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || (net.isIP(host) ? !isPublic(host) : !host.includes('.'))) return null;
    return u;
  } catch { return null; }
}
/** Foto e vídeo vão direto pra tela: só https e endereço público. */
const asset = (s, base) => { const u = s ? publicUrl(s, base) : null; return u && u.protocol === 'https:' ? u.href : ''; };

/** { url, type, body } seguindo até 5 redirecionamentos. Com `picture`, devolve os bytes da foto em `buf`. */
function get(u, hops = 5, picture = false) {
  return new Promise((resolve, reject) => {
    const req = (u.protocol === 'https:' ? https : http).get(u, { lookup, signal: AbortSignal.timeout(9000), headers: { 'User-Agent': UA, Accept: 'text/html,application/json;q=0.9,*/*;q=0.5', 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.6', 'Accept-Encoding': 'gzip, deflate, br' } }, (res) => {
      const code = res.statusCode;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.destroy();
        const next = publicUrl(res.headers.location, u);
        return next && hops ? get(next, hops - 1, picture).then(resolve, reject) : reject(new Error('Redirecionamento inválido'));
      }
      const type = String(res.headers['content-type'] || '').toLowerCase();
      if (code !== 200) { res.destroy(); return reject(new Error('HTTP ' + code)); }
      if (picture ? !/^image\/(jpeg|png|webp|gif)/.test(type) : !/html|json/.test(type)) { res.destroy(); return resolve({ url: u, type, body: '' }); }
      const unzip = { gzip: zlib.createGunzip, br: zlib.createBrotliDecompress, deflate: zlib.createInflate }[res.headers['content-encoding']];
      const out = unzip ? res.pipe(unzip()) : res;
      const parts = [];
      let size = 0;
      const done = () => {
        const buf = Buffer.concat(parts);
        if (picture) return resolve({ url: u, type, buf });
        const cs = (/charset=["']?([\w-]+)/.exec(type) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.toString('latin1', 0, 2048)) || [])[1];
        let dec;
        try { dec = new TextDecoder(cs || 'utf-8'); } catch { dec = new TextDecoder(); }
        resolve({ url: u, type, body: dec.decode(buf) });
      };
      out.on('data', (d) => { parts.push(d); size += d.length; if (size > (picture ? MAX_IMAGE : MAX)) { if (picture) reject(new Error('Foto grande demais')); else done(); res.destroy(); } });
      out.on('end', done);
      out.on('error', reject);
      res.on('error', reject);
    });
    req.on('error', reject);
  });
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, h, d, n) => {
  if (n) return NAMED[n.toLowerCase()] ?? all;
  const c = h ? parseInt(h, 16) : Number(d);
  return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '';
});
const clean = (s, max) => decode(String(s || '')).replace(/\s+/g, ' ').trim().slice(0, max);

/** O que a página diz de si mesma (Open Graph e parecidos). */
function parse(html, url) {
  const meta = {};
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    const at = {};
    for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) at[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4];
    const key = String(at.property || at.name || '').toLowerCase();
    if (key && at.content && !meta[key]) meta[key] = at.content;
  }
  const title = clean(meta['og:title'] || meta['twitter:title'] || (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1], 200);
  if (!title) return null;
  const film = decode(meta['og:video:secure_url'] || meta['og:video:url'] || meta['og:video'] || '');
  const plays = /^video\/(mp4|webm)/i.test(meta['og:video:type'] || '') || /\.(mp4|webm)(\?|$)/i.test(film);
  return {
    type: 'card', url: url.href, title,
    site: clean(meta['og:site_name'], 60) || url.hostname.replace(/^www\./, ''),
    text: clean(meta['og:description'] || meta['twitter:description'] || meta.description, 280),
    image: asset(decode(meta['og:image:secure_url'] || meta['og:image'] || meta['twitter:image'] || ''), url),
    embed: '', video: plays ? asset(film, url) : '',
  };
}

/** Sites com player próprio pra pôr dentro de outra página. */
function provider(u) {
  const host = u.hostname.replace(/^(www|m|mobile|music)\./, '');
  const p = u.pathname;
  let m;
  if (/^(x|twitter)\.com$/.test(host) && (m = /^\/\w+\/status(?:es)?\/(\d{1,20})/.exec(p))) return { x: m[1] };
  if (host === 'youtu.be') m = /^\/([\w-]{11})(?:\/|$)/.exec(p);
  else if (host === 'youtube.com') m = p === '/watch' ? /^([\w-]{11})$/.exec(u.searchParams.get('v') || '') : /^\/(?:shorts|live|embed)\/([\w-]{11})/.exec(p);
  if (m) {
    const t = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(u.searchParams.get('t') || u.searchParams.get('start') || '') || [];
    const start = (Number(t[1]) || 0) * 3600 + (Number(t[2]) || 0) * 60 + (Number(t[3]) || 0);
    return { site: 'YouTube', tall: p.startsWith('/shorts/'), oembed: 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + m[1]), embed: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1${start ? '&start=' + start : ''}` };
  }
  if (host === 'vimeo.com' && (m = /^\/(\d+)$/.exec(p))) return { site: 'Vimeo', oembed: 'https://vimeo.com/api/oembed.json?url=' + encodeURIComponent('https://vimeo.com/' + m[1]), embed: `https://player.vimeo.com/video/${m[1]}?autoplay=1&dnt=1` };
  if (host === 'tiktok.com' && (m = /^\/@[\w.-]+\/video\/(\d+)/.exec(p))) return { site: 'TikTok', tall: true, oembed: 'https://www.tiktok.com/oembed?url=' + encodeURIComponent(`https://www.tiktok.com${m[0]}`), embed: `https://www.tiktok.com/player/v1/${m[1]}?autoplay=1` };
  return null;
}

async function load(u) {
  let p = provider(u);
  let page = null;
  if (!p) {
    page = await get(u);
    p = provider(page.url); // link encurtado
  }
  if (p && p.x) return { type: 'x', id: p.x };
  if (p) {
    const d = JSON.parse((await get(new URL(p.oembed))).body);
    return { type: 'card', url: u.href, site: p.site, title: clean(d.title, 200) || p.site, text: clean(d.author_name, 80), image: asset(d.thumbnail_url), embed: p.embed, video: '', tall: !!p.tall };
  }
  const name = decodeURIComponent(page.url.pathname.split('/').pop() || '') || page.url.hostname;
  const file = { type: 'card', url: u.href, site: page.url.hostname, title: name.slice(0, 200), text: '', image: '', embed: '', video: '' };
  if (/^video\/(mp4|webm)/.test(page.type)) return asset(page.url.href) ? { ...file, video: page.url.href } : null;
  if (/^image\/(png|jpeg|gif|webp|avif)/.test(page.type)) return asset(page.url.href) ? { ...file, image: page.url.href } : null;
  const card = /html/.test(page.type) ? parse(page.body, page.url) : null;
  return card && { ...card, url: u.href };
}

const cache = new Map(); // link -> { at, job }
function preview(link) {
  const u = publicUrl(link);
  if (!u) return Promise.resolve(null);
  const had = cache.get(u.href);
  if (had && Date.now() - had.at < (had.failed ? 5 : 360) * 60000) return had.job;
  const slot = { at: Date.now(), failed: false };
  slot.job = load(u).catch(() => { slot.failed = true; return null; });
  cache.delete(u.href);
  cache.set(u.href, slot);
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  return slot.job;
}

async function fetchImage(link) {
  const u = publicUrl(link);
  const r = u && await get(u, 5, true);
  const type = r && r.buf ? sniff(r.buf) : null;
  return type && type.startsWith('image/') ? { type, buf: r.buf } : null;
}

module.exports = { preview, fetchImage, parse, provider, isPublic, publicUrl };
