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
  const guards = new Map(); // pessoa -> Set(conexões do vigia do app de Android): só recebem avisos e não contam como estar ali
  let onMessage = () => {};
  let onClose = () => {};

  function watch(req, socket, head, { user, hash }) {
    const all = guards.get(user) || guards.set(user, new Set()).get(user);
    if (all.size >= 10) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      const conn = { hash, alive: true, send: (ev) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(ev)); }, close: (code) => ws.close(code), kill: () => ws.terminate(), ping: () => ws.ping() };
      all.add(conn);
      guards.set(user, all);
      for (const ev of ['pong', 'message']) ws.on(ev, () => { conn.alive = true; });
      ws.on('error', () => {});
      ws.on('close', () => { all.delete(conn); if (!all.size && guards.get(user) === all) guards.delete(user); });
      conn.send({ t: 'oi' });
    });
  }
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
        if (m && m.t === 'eyes') { conn.asleep = !m.on; return; } // no celular, a página escondida pode parar a qualquer hora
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
  let beats = 0;
  const beat = setInterval(() => {
    // cada pergunta acorda o celular: o vigia recebe menos, só o bastante pra Cloudflare não derrubar
    for (const all of [...conns.values(), ...(++beats % 3 ? [] : guards.values())]) for (const c of all) {
      if (!c.alive) { c.kill(); continue; }
      c.alive = false;
      c.ping();
    }
  }, PING_MS);
  beat.unref();

  return {
    accept, watch,
    guards(user, ev) { for (const c of guards.get(user) || []) c.send(ev); },
    /** A sessão está com o Bismuto aberto e funcionando: ela mesma mostra os avisos. */
    awake: (user, hash) => [...(conns.get(user) || [])].some((c) => c.hash === hash && !c.asleep),
    set onMessage(fn) { onMessage = fn; },
    set onClose(fn) { onClose = fn; },
    online: (user) => conns.has(user) || leaving.has(user),
    send(user, ev) { for (const c of conns.get(user) || []) c.send(ev); },
    /** Roda pra cada pessoa conectada. */
    each(fn) { for (const user of [...conns.keys()]) fn(user); },
    /** Derruba as conexões de uma pessoa: todas, ou só as destas sessões. */
    drop(user, hashes) { for (const c of [...(conns.get(user) || []), ...(guards.get(user) || [])]) if (!hashes || hashes.includes(c.hash)) c.close(4001); },
    close() {
      closed = true;
      clearInterval(beat);
      for (const t of leaving.values()) clearTimeout(t);
      for (const all of [...conns.values(), ...guards.values()]) for (const c of all) c.kill();
      wss.close();
    },
  };
}

module.exports = { createLive };
