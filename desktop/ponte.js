/*
 * A ponte: a página abre sempre em http://<id do Bismuto>.localhost:<porta>, e tudo vai pro endereço do momento. Login, chaves
 * das conversas e ajustes ficam presos ao endereço da página, então assim eles continuam quando o link do túnel muda.
 * Cada Bismuto tem o próprio endereço interno: a sessão de um nunca vai pra outro.
 */
const http = require('http');
const https = require('https');

/** down(): o endereço de agora não respondeu. */
function createBridge({ down = () => {} } = {}) {
  let port = 0;
  let id = '';
  let target = null; // URL de quem está recebendo
  const agents = { 'http:': new http.Agent({ keepAlive: true }), 'https:': new https.Agent({ keepAlive: true }) };
  const open = new Set(); // conexões do tempo real
  const origin = (x = id, p = port) => (x && p ? `http://${x}.localhost:${p}` : '');

  /** Os cabeçalhos do jeito que o servidor espera: como se a página estivesse aberta no endereço dele. */
  function headers(req) {
    const h = { ...req.headers, host: target.host };
    if (h.origin === origin()) h.origin = target.origin;
    if (h.referer?.startsWith(origin() + '/')) h.referer = target.origin + h.referer.slice(origin().length);
    for (const k of ['cf-connecting-ip', 'x-forwarded-for', 'x-forwarded-proto', 'forwarded', 'proxy-connection']) delete h[k];
    // o servidor muda o nome do cookie conforme o endereço: aqui dentro é sempre bz
    const s = /(?:^|;\s*)bz=([^;]*)/.exec(h.cookie || '');
    if (s) h.cookie = `bz=${s[1]}; __Host-bz=${s[1]}`; else delete h.cookie;
    return h;
  }
  const mine = (req) => !!target && req.headers.host === new URL(origin()).host;
  const ask = (req, fresh) => (target.protocol === 'https:' ? https : http).request({ protocol: target.protocol, hostname: target.hostname, port: target.port || undefined, method: req.method, path: req.url, headers: headers(req), agent: fresh || req.headers.upgrade ? false : agents[target.protocol] });
  const GONE = [502, 503, 504, 521, 522, 523, 524, 530]; // respostas da Cloudflare quando não tem ninguém do outro lado

  const server = http.createServer((req, res) => {
    if (!mine(req)) { res.writeHead(404); return res.end(); }
    if (req.url === '/__vazia') { res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }); return res.end('<!doctype html><title>Bismuto</title>'); }
    let left = false; // a página desistiu do pedido
    let up;
    const lost = () => { if (left) return; down(); if (res.headersSent) return res.destroy(); res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end('{"error":"Sem conexão com o Bismuto"}'); };
    const plain = req.method === 'GET' || req.method === 'HEAD';
    const send = (fresh) => {
      up = ask(req, fresh);
      // a conexão guardada pode ter sido fechada do outro lado bem na hora: tenta uma vez numa nova
      up.on('error', () => (plain && !fresh && up.reusedSocket && !res.headersSent && !left ? send(true) : lost()));
      up.setTimeout(10 * 60000, () => up.destroy(new Error('demorou')));
      up.on('response', answer);
      if (plain) up.end(); else req.pipe(up);
    };
    const answer = (r) => {
      if (GONE.includes(r.statusCode) && !/json/.test(r.headers['content-type'] || '')) { r.resume(); return lost(); }
      const h = { ...r.headers };
      for (const k of ['strict-transport-security', 'alt-svc', 'nel', 'report-to', 'connection', 'transfer-encoding', 'keep-alive']) delete h[k];
      if (h['set-cookie']) h['set-cookie'] = h['set-cookie'].filter((c) => /^(__Host-)?bz=/.test(c)).map((c) => c.replace(/^__Host-/, '').replace(/;\s*Secure/i, ''));
      res.writeHead(r.statusCode, h);
      r.pipe(res);
      r.on('error', () => res.destroy());
    };
    res.on('close', () => { if (!res.writableFinished) { left = true; up.destroy(); } });
    send(false);
  });
  server.requestTimeout = 0;
  server.on('upgrade', (req, sock, head) => {
    sock.on('error', () => {});
    if (!mine(req)) return sock.destroy();
    const up = ask(req);
    let left = false;
    up.on('error', () => { if (!left) down(); sock.destroy(); });
    up.on('response', (r) => { r.resume(); if (GONE.includes(r.statusCode)) down(); sock.end(`HTTP/1.1 ${r.statusCode} ${r.statusMessage}\r\nConnection: close\r\n\r\n`); });
    up.on('upgrade', (r, far, rest) => {
      const lines = Object.entries(r.headers).filter(([k]) => /^(upgrade|connection|sec-websocket-)/.test(k)).map(([k, v]) => `${k}: ${v}`);
      sock.write(`HTTP/1.1 101 Switching Protocols\r\n${lines.join('\r\n')}\r\n\r\n`);
      if (rest.length) sock.write(rest);
      if (head.length) far.write(head);
      far.setNoDelay(true); sock.setNoDelay(true);
      far.pipe(sock); sock.pipe(far);
      const end = () => { open.delete(end); far.destroy(); sock.destroy(); };
      open.add(end);
      for (const s of [far, sock]) { s.on('error', end); s.on('close', end); }
    });
    sock.on('close', () => { left = true; up.destroy(); });
    up.end();
  });

  const listen = (p) => new Promise((ok, no) => { server.once('error', no); server.listen(p, '127.0.0.1', () => { server.off('error', no); port = server.address().port; ok(port); }); });
  return {
    /** Abre na porta de sempre. Se outro programa pegou ela, abre noutra, e quem chamou leva os dados junto. */
    async start(p) { if (!port) { try { await listen(p || 0); } catch { await listen(0); } } return port; },
    set(x, url) {
      const next = new URL(url);
      const moved = !target || x !== id || next.origin !== target.origin;
      id = x;
      target = next;
      if (moved) for (const end of [...open]) end(); // a página liga de novo sozinha, já no endereço novo
      return origin();
    },
    origin,
    get port() { return port; },
    close() { for (const end of [...open]) end(); server.close(); server.closeAllConnections(); for (const a of Object.values(agents)) a.destroy(); },
  };
}
module.exports = { createBridge };
