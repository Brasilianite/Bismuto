/*
 * O que quebrou na tela de alguém ou aqui no servidor, pra quem administra ver sem depender de print. Guarda só o erro do
 * código e onde foi: nada do que a pessoa escreveu. O mesmo erro de novo só aumenta a conta.
 */
const crypto = require('crypto');

const MAX = 200;
const DAYS = 30;

function createErrors({ db, version, where = () => '' }) {
  /** Tira o que poderia ser conteúdo: texto entre aspas duplas, endereço, e-mail, arroba e código comprido. */
  const clean = (s, n) => String(s || '').replace(/"(?:[^"\\]|\\.)*"?/g, '"..."').replace(/\bhttps?:\/\/\S+/g, '(endereço)').replace(/\S*@\S+/g, '(conta)').replace(/[\w-]{24,}/g, '(código)').replace(/\s+/g, ' ').trim().slice(0, n);
  const device = (ua) => {
    const a = String(ua || '');
    const os = /Windows/.test(a) ? 'Windows' : /Android/.test(a) ? 'Android' : /iPhone|iPad/.test(a) ? 'iPhone ou iPad' : /Mac OS/.test(a) ? 'Mac' : /Linux/.test(a) ? 'Linux' : '';
    const b = /Electron|Bismuto/.test(a) ? 'app' : /Edg\//.test(a) ? 'Edge' : /OPR\//.test(a) ? 'Opera' : /Firefox\//.test(a) ? 'Firefox' : /Chrome\//.test(a) ? 'Chrome' : /Safari\//.test(a) ? 'Safari' : '';
    return [os, b].filter(Boolean).join(', ');
  };
  function put(kind, text, place, dev) {
    if (!text) return;
    const now = Date.now();
    const sig = crypto.createHash('sha256').update([kind, text.replace(/\d+/g, '0'), place].join('|')).digest('hex').slice(0, 32);
    db.run(`INSERT INTO errors (sig, kind, text, place, version, device, n, first, last) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT (sig) DO UPDATE SET n = n + 1, last = excluded.last, version = excluded.version, device = CASE WHEN excluded.device = '' THEN device ELSE excluded.device END`, sig, kind, text, place, version, dev, now, now);
    db.run('DELETE FROM errors WHERE last < ? OR id IN (SELECT id FROM errors ORDER BY last DESC LIMIT -1 OFFSET ?)', now - DAYS * 86400000, MAX);
  }
  return {
    /** Da tela: { text, stack }. O navegador diz a linha do pacote, e aqui ela vira a do arquivo de verdade. */
    screen(body, ua) {
      const spots = [...String(body.stack || '').slice(0, 6000).matchAll(/(\/(?:pacote|js|vendor)\/[\w.-]+\.js):(\d{1,7})/g)];
      const place = spots.map(([, url, line]) => (url.startsWith('/pacote/') ? where(url, Number(line)) : `${url}:${line}`)).find(Boolean) || (spots.length ? 'página aberta antes da atualização' : '');
      put('tela', clean(body.text, 300), place, device(ua));
    },
    /** Daqui: o pedido que quebrou e a linha do servidor. */
    server(e, at) {
      try {
        const line = /[\\/]((?:server|web)[\\/][\w.-]+\.js:\d+)/.exec(String((e && e.stack) || ''));
        put('servidor', clean(`${at ? at + ': ' : ''}${(e && e.message) || e}`, 300), line ? line[1].replace(/\\/g, '/') : '', '');
      } catch { /* registrar o erro não pode virar outro */ }
    },
    list: () => db.all('SELECT id, kind, text, place, version, device, n, first, last FROM errors ORDER BY last DESC LIMIT 50'),
    clear: () => db.run('DELETE FROM errors'),
  };
}

module.exports = { createErrors };
