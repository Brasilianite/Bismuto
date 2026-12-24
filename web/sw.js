/*
 * Service worker. Faz três coisas:
 *   1. abre os arquivos das conversas (/_chat/f/<id>), que ficam cifrados no servidor. A chave vem da página, por mensagem;
 *   2. mostra uma página simples quando não tem internet;
 *   3. leva pro lugar certo quem toca num aviso.
 * Nada fica guardado em cache: a versão da página é sempre a do servidor.
 */
const CHUNK = 65536;
const TAG = 16;
const SPAN = 64; // blocos por resposta: 4 MB. O navegador pede o resto quando precisar
const keys = new Map();

self.addEventListener('install', () => self.skipWaiting());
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
const OFF = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sem internet | Bismuto</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#26352B;color:#F8F7F1;font:18px/1.5 'Glacial Indifference','Trebuchet MS',sans-serif;text-align:center}div{padding:24px;max-width:26em}h1{font-weight:400;font-size:34px;margin:0 0 8px}a{display:inline-block;margin-top:18px;padding:12px 26px;border-radius:99px;background:#A9D943;color:#26352B;font-weight:700;text-decoration:none}</style>
<div><h1>Sem conexão</h1>Não consegui falar com o Bismuto. Confira a internet e tente de novo.<br><a href="">Tentar de novo</a></div></html>`;
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  if (url.pathname.startsWith('/_chat/f/')) return e.respondWith(file(e, url));
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => new Response(OFF, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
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
