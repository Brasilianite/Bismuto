/*
 * Service worker. Faz quatro coisas:
 *   1. abre os arquivos das conversas (/_chat/f/<id>), que ficam cifrados no servidor. A chave vem da página, por mensagem;
 *   2. mostra uma página com a logo quando não tem internet, e volta sozinha;
 *   3. mostra os avisos que chegam com o Bismuto fechado (server/push.js);
 *   4. leva pro lugar certo quem toca num aviso.
 * Só a logo e a letra dessa página ficam guardadas: a versão do Bismuto é sempre a do servidor.
 */
const CHUNK = 65536;
const TAG = 16;
const SPAN = 64; // blocos por resposta: 4 MB. O navegador pede o resto quando precisar
const keys = new Map();

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(Promise.all([keep('/_off/logo', '/images/logo.png'), keep('/_off/letra', '/fonts/GlacialIndifference-Regular.woff2')])); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
function box(i, last) {
  const iv = new Uint8Array(12);
  new DataView(iv.buffer).setUint32(8, i);
  return { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(`bz-file|${i}|${last ? 1 : 0}`) };
}
async function keyOf(id, clientId) {
  if (keys.has(id)) return keys.get(id);
  const all = await self.clients.matchAll({ type: 'window' });
  all.sort((a, b) => (b.id === clientId) - (a.id === clientId));
  for (const c of all) {
    const f = await new Promise((ok) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => ok(e.data);
      setTimeout(() => ok(null), 3000);
      c.postMessage({ t: 'key', id }, [ch.port2]);
    });
    if (!f) continue;
    const out = { ...f, crypto: await crypto.subtle.importKey('raw', bytes(f.key), 'AES-GCM', false, ['decrypt']) };
    keys.set(id, out);
    if (keys.size > 300) keys.delete(keys.keys().next().value);
    return out;
  }
  return null;
}
/** Os blocos de `a` até `b` (sem contar o `b`), abertos. */
async function blocks(id, f, a, b) {
  const n = Math.max(1, Math.ceil(f.size / CHUNK));
  const end = Math.min(b * (CHUNK + TAG), f.size + n * TAG) - 1;
  const r = await fetch('/api/chat/files/' + id, { headers: { Range: `bytes=${a * (CHUNK + TAG)}-${end}` } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const data = new Uint8Array(await r.arrayBuffer());
  return Promise.all(Array.from({ length: b - a }, (_, i) => crypto.subtle.decrypt(box(a + i, a + i === n - 1), f.crypto, data.subarray(i * (CHUNK + TAG), (i + 1) * (CHUNK + TAG)))));
}
// só o que não vira página: um arquivo mandado na conversa nunca roda aqui dentro
const safe = (t) => (/^(image\/(jpeg|png|webp|gif|avif|bmp)|video\/[\w.+-]+|audio\/[\w.+-]+)$/.test(t || '') ? t : 'application/octet-stream');
async function file(e, url) {
  const id = url.pathname.slice('/_chat/f/'.length);
  if (!/^[\w-]{1,64}$/.test(id)) return new Response('', { status: 404 });
  try {
    const f = await keyOf(id, e.clientId);
    if (!f) return new Response('', { status: 404 });
    const n = Math.max(1, Math.ceil(f.size / CHUNK));
    const headers = { 'Content-Type': safe(f.type), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; sandbox", 'X-Content-Type-Options': 'nosniff', 'X-Bismuto': '1' };
    const r = /^bytes=(\d+)-(\d*)$/.exec(e.request.headers.get('range') || '');
    if (r && f.size) {
      const start = Number(r[1]);
      if (start >= f.size) return new Response('', { status: 416, headers: { 'Content-Range': `bytes */${f.size}` } });
      const a = Math.floor(start / CHUNK);
      const last = Math.min(r[2] ? Number(r[2]) : Infinity, f.size - 1, (a + SPAN) * CHUNK - 1);
      const body = new Blob(await blocks(id, f, a, Math.floor(last / CHUNK) + 1)).slice(start - a * CHUNK, last + 1 - a * CHUNK);
      return new Response(body, { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${last}/${f.size}`, 'Content-Length': String(last - start + 1) } });
    }
    let at = 0;
    const stream = new ReadableStream({
      async pull(c) {
        const to = Math.min(n, at + SPAN);
        for (const b of await blocks(id, f, at, to)) c.enqueue(new Uint8Array(b));
        at = to;
        if (at >= n) c.close();
      },
    });
    return new Response(stream, { headers: { ...headers, 'Content-Length': String(f.size) } });
  } catch { return new Response('', { status: 502 }); }
}
/** A logo e a letra da página de sem internet ficam guardadas aqui, porque na hora não dá pra buscar. */
const SHELF = 'bz-off';
async function keep(as, from) {
  try { const r = await fetch(from, { cache: 'no-cache' }); if (r.ok) await (await caches.open(SHELF)).put(as, r); } catch { /* fica pra próxima */ }
}
importScripts('/js/themes.js'); // o mouse da marca
const OFF = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sem internet | Bismuto</title>
<style>@font-face{font-family:'Glacial Indifference';src:url(/_off/letra)}
html{cursor:${BzThemes.cursors.arrow}}html .logo,a{cursor:${BzThemes.cursors.hand}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#151925;color:#F5F7FD;font:18px/1.5 'Glacial Indifference','Trebuchet MS',sans-serif;text-align:center}main{padding:24px;max-width:26em}h1{font-weight:400;font-size:36px;margin:22px 0 8px}p{margin:0;color:#C3C9D8}a{display:inline-block;margin-top:22px;padding:12px 26px;border-radius:99px;background:#F99BD1;color:#242B3D;font-weight:700;text-decoration:none}
.logo { margin: 0 auto; }
.logo { position: relative; width: 132px; height: 132px; display: grid; place-items: center; cursor: pointer; }
.logo img { position: relative; width: 116px; height: 116px; margin: 0; object-fit: contain; animation: boia 3.2s ease-in-out infinite; }
.logo img.pulo { animation: pulo .95s, volta .95s; }
.logo i { position: absolute; inset: 14px; border: 2px solid #89E7E6; border-radius: 50%; opacity: 0; animation: sinal 3.2s ease-out infinite; }
.logo i:nth-child(2) { animation-delay: .5s; }
.logo i:nth-child(3) { animation-delay: 1s; }
@keyframes boia { 0%, 100% { transform: translateY(4px) rotate(-3deg); } 50% { transform: translateY(-9px) rotate(3deg); } }
@keyframes sinal { 0% { transform: scale(.55); opacity: 0; } 25% { opacity: .55; } 80%, 100% { transform: scale(1.75); opacity: 0; } }
@keyframes pulo { 0% { transform: translateY(0) scale(1, 1); animation-timing-function: ease-out; } 16% { transform: translateY(0) scale(1.12, .84); animation-timing-function: cubic-bezier(.2, .7, .4, 1); } 46% { transform: translateY(-46px) scale(.97, 1.05); animation-timing-function: cubic-bezier(.6, 0, .8, .4); } 76% { transform: translateY(0) scale(1.1, .88); animation-timing-function: ease-out; } 100% { transform: translateY(0) scale(1, 1); } }
/* o giro fica separado do pulo: junto, o navegador ia até 180 e voltava */
@keyframes volta { 0%, 14% { rotate: 0deg; animation-timing-function: cubic-bezier(.35, .1, .65, .9); } 76%, 100% { rotate: 360deg; } }
@media (prefers-reduced-motion: reduce) { .logo img, .logo i { animation: none; } }</style>
<main><div class="logo" id="l"><i></i><i></i><i></i><img src="/_off/logo" alt=""></div><h1>Sem conexão</h1><p>Não consegui falar com o Bismuto. Continuo tentando, e a página volta sozinha.</p><a href="">Tentar de novo</a></main>
<script>const l=document.getElementById('l'),i=l.querySelector('img');l.onclick=()=>{i.classList.remove('pulo');void i.offsetWidth;i.classList.add('pulo')};i.onanimationend=()=>i.classList.remove('pulo');
setInterval(()=>fetch('/api/config',{cache:'no-store'}).then((r)=>{if(r.ok)location.reload()}).catch(()=>{}),5000)</script></html>`;
self.addEventListener('message', (e) => { if (e.data && e.data.t === 'logo' && /^\/images\/logo[\w-]*\.png$/.test(e.data.src)) e.waitUntil(keep('/_off/logo', e.data.src)); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  if (url.pathname.startsWith('/_off/')) return e.respondWith(caches.match(url.pathname).then((r) => r || new Response('', { status: 404 })));
  if (url.pathname.startsWith('/_chat/f/')) return e.respondWith(file(e, url));
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => new Response(OFF, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
// todo aviso que chega tem que aparecer: o navegador desliga quem recebe e não mostra
self.addEventListener('push', (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* sem conteúdo */ }
  e.waitUntil(self.registration.showNotification(n.title || 'Bismuto', { body: n.body || 'Tem novidade pra você', tag: n.tag || 'bismuto', renotify: true, requireInteraction: !!n.ringing, icon: '/images/icon-192.png', badge: '/images/icon-192.png', data: { path: n.path || '/' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const path = (e.notification.data && e.notification.data.path) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    if (!all.length) return self.clients.openWindow(path);
    all[0].postMessage({ t: 'go', path });
    return all[0].focus();
  }));
});
