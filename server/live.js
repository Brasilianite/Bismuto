/*
 * Tempo real por WebSocket. (Os túneis rápidos da Cloudflare não passam Server-Sent Events.)
 * Cada aba é uma conexão. Quem ficou sem nenhuma por alguns segundos passa a aparecer offline.
 */
const { WebSocketServer } = require('ws');

const PING_MS = 30000; // a Cloudflare derruba conexão parada por 100 s
const GRACE_MS = 6000; // trocar de página ou piscar a internet não conta como sair

function createLive({ onChange = () => {} } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  const conns = new Map(); // pessoa -> Set(conexões)
  const leaving = new Map(); // pessoa -> timer
  let onMessage = () => {};
  let onClose = () => {};

  function accept(req, socket, head, { user, hash }) {
    if ((conns.get(user)?.size || 0) >= 20) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      const conn = { user, hash, alive: true, send: (ev) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(ev)); }, close: (code) => ws.close(code) };
      conn.chat = { send: (ev) => conn.send({ chat: ev }) };
      conn.kill = () => ws.terminate();
      conn.ping = () => ws.ping();
      const fresh = !conns.has(user) && !leaving.has(user);
      clearTimeout(leaving.get(user));
      leaving.delete(user);
      if (!conns.has(user)) conns.set(user, new Set());
      conns.get(user).add(conn);
      ws.on('pong', () => { conn.alive = true; });
      ws.on('message', (data) => {
        conn.alive = true;
        let m;
        try { m = JSON.parse(data); } catch { return; }
        if (m && m.t === 'ping') return conn.send({ t: 'pong' }); // a página confere se a conexão ainda está viva
        if (m && typeof m === 'object') onMessage(conn, m);
      });
      ws.on('error', () => {});
      ws.on('close', () => {
        onClose(conn);
        const all = conns.get(user);
        all?.delete(conn);
        if (!all || all.size) return;
        conns.delete(user);
        if (closed) return; // desligando: o banco já vai ter fechado quando o tempo acabar
        leaving.set(user, setTimeout(() => { leaving.delete(user); onChange(user, false); }, GRACE_MS));
      });
      conn.send({ t: 'oi' });
      if (fresh) onChange(user, true);
    });
  }
  let closed = false;
  const beat = setInterval(() => {
    for (const all of conns.values()) for (const c of all) {
      if (!c.alive) { c.kill(); continue; }
      c.alive = false;
      c.ping();
    }
  }, PING_MS);
  beat.unref();

  return {
    accept,
    set onMessage(fn) { onMessage = fn; },
    set onClose(fn) { onClose = fn; },
    online: (user) => conns.has(user) || leaving.has(user),
    send(user, ev) { for (const c of conns.get(user) || []) c.send(ev); },
    /** Roda pra cada pessoa conectada. */
    each(fn) { for (const user of [...conns.keys()]) fn(user); },
    /** Derruba as conexões de uma pessoa: todas, ou só as destas sessões. */
    drop(user, hashes) { for (const c of [...(conns.get(user) || [])]) if (!hashes || hashes.includes(c.hash)) c.close(4001); },
    close() {
      closed = true;
      clearInterval(beat);
      for (const t of leaving.values()) clearTimeout(t);
      for (const all of conns.values()) for (const c of all) c.kill();
      wss.close();
    },
  };
}

module.exports = { createLive };
