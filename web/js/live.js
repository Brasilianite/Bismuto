/* Tempo real: um WebSocket por aba. Cai e volta sozinho; quem usa escuta bz.on('live') e bz.on('up'). */
const BzLive = (() => {
  let ws = null;
  let up = false;
  let wanted = false;
  let tries = 0;
  let timer = null;
  let heard = 0; // quando chegou a última coisa do servidor
  function open() {
    clearTimeout(timer);
    if (!wanted || ws) return;
    const s = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
    heard = Date.now();
    s.onmessage = (e) => {
      heard = Date.now();
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'pong') return;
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
      ws = s.onmessage = null;
      if (up && bz.client) bz.client.lost();
      up = false;
      bz.emit('down');
      // 4001: esta sessão foi encerrada em outro aparelho. Quem confirma é a próxima chamada à API
      if (e.code === 4001 && S.me) BzApp.check().catch(() => {});
      if (wanted) timer = setTimeout(open, Math.min(20000, 800 * 2 ** tries++) * (0.8 + Math.random() * 0.4));
    };
  }
  // Quando a rede ou o túnel cai, a conexão pode morrer sem o navegador saber, e nada mais chega. Por isso a página pergunta:
  // sem resposta, larga essa conexão e abre outra.
  const ANSWER_MS = 8000;
  let asking = null;
  function probe() {
    const s = ws;
    if (!wanted || !s || asking) return;
    const at = Date.now();
    if (up && s.readyState === 1) s.send('{"t":"ping"}');
    asking = setTimeout(() => {
      asking = null;
      if (ws !== s || heard >= at) return;
      s.onclose({ code: 0 }); // o aviso de fechamento de uma conexão morta pode demorar
      s.close();
    }, ANSWER_MS);
  }
  setInterval(probe, 15000);
  // voltou a internet ou a aba: tenta na hora
  const now = () => { if (wanted && !ws) { tries = Math.min(tries, 1); open(); } else probe(); };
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
