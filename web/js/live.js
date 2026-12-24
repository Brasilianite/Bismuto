/* Tempo real: um WebSocket por aba. Cai e volta sozinho; quem usa escuta bz.on('live') e bz.on('up'). */
const BzLive = (() => {
  let ws = null;
  let up = false;
  let wanted = false;
  let tries = 0;
  let timer = null;
  function open() {
    clearTimeout(timer);
    if (!wanted || ws) return;
    const s = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
    s.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'oi') {
        const again = tries > 0 || api.was;
        tries = 0;
        up = api.was = true;
        if (bz.client && bz.client.over) bz.client.listen();
        return bz.emit('up', again);
      }
      if (m.chat) return void (bz.client && bz.client.onEvent(m.chat).catch((x) => console.warn('[conversas]', x.message)));
      bz.emit('live', m);
    };
    s.onclose = (e) => {
      if (ws !== s) return;
      ws = null;
      if (up && bz.client) bz.client.lost();
      up = false;
      bz.emit('down');
      // 4001: esta sessão foi encerrada em outro aparelho. Quem confirma é a próxima chamada à API
      if (e.code === 4001 && S.me) BzApp.check().catch(() => {});
      if (wanted) timer = setTimeout(open, Math.min(20000, 800 * 2 ** tries++) * (0.8 + Math.random() * 0.4));
    };
  }
  // voltou a internet ou a aba: tenta na hora
  const now = () => { if (wanted && !ws) { tries = Math.min(tries, 1); open(); } };
  window.addEventListener('online', now);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') now(); });
  const api = {
    was: false,
    get up() { return up; },
    start() { wanted = true; open(); },
    stop() { wanted = false; clearTimeout(timer); api.was = false; const s = ws; ws = null; up = false; if (s) s.close(); },
    send(m) { if (up && ws.readyState === 1) ws.send(JSON.stringify(m)); },
  };
  return api;
})();
