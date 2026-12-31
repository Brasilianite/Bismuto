/*
 * Servidores que ajudam dois aparelhos a se acharem pela internet. O STUN da Cloudflare é aberto. Em rede fechada
 * (4G de algumas operadoras, rede de empresa) só o TURN resolve: com a chave configurada, o servidor pede uma senha
 * temporária pra cada pessoa. Voz e vídeo passam cifrados por ele.
 */
const STUN = { urls: ['stun:stun.cloudflare.com:3478'] };
const TTL = 6 * 3600;

/** Pede a senha temporária pra Cloudflare. Serve também pra conferir uma chave antes de guardar. */
async function ask({ keyId, token }) {
  const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: TTL }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
  const j = await r.json();
  const list = [].concat(j.iceServers || []).map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => !/:53(\?|$)/.test(u)) })); // o navegador bloqueia a porta 53
  if (!list.some((s) => s.credential)) throw new Error('resposta sem senha');
  return list;
}

/** `fixed` vem do bismuto.config.json ou do .env e manda. Sem ele, vale a chave que quem administra colou na página. */
function createIce({ fixed, db }) {
  let had = null;
  const key = () => (fixed.keyId && fixed.token ? fixed : { keyId: db.setting('turnId', ''), token: db.setting('turnToken', '') });
  const on = () => { const k = key(); return !!(k.keyId && k.token); };
  const keep = (list) => { had = { until: Date.now() + (TTL / 2) * 1000, out: { iceServers: list, turn: true } }; return had.out; };
  const isFixed = () => !!(fixed.keyId && fixed.token);
  return {
    /** on: tem chave. fixed: ela está num arquivo do servidor, então não muda pela página. */
    get state() { return { on: on(), fixed: isFixed() }; },
    async list() {
      if (!on()) return { iceServers: [STUN], turn: false };
      if (had && had.until > Date.now()) return had.out;
      try { return keep(await ask(key())); } catch (e) {
        console.error('[chamada] TURN da Cloudflare:', e.message);
        return { iceServers: [STUN], turn: false };
      }
    },
    /** Guarda a chave, só depois de ela funcionar. Nula: desliga. */
    async save(k) {
      const no = (status, m) => Object.assign(new Error(m), { status, expose: true });
      if (isFixed()) throw no(400, 'A chave do TURN está no arquivo de configuração do servidor. Mude por lá');
      if (!k) { db.set('turnId', ''); db.set('turnToken', ''); had = null; return; }
      const next = { keyId: String(k.keyId || '').trim(), token: String(k.token || '').trim() };
      if (!/^[\w-]{16,64}$/.test(next.keyId) || !/^[\w.-]{32,256}$/.test(next.token)) throw no(400, 'Confira os dois códigos: algum está incompleto');
      let list;
      try { list = await ask(next); } catch (e) {
        throw [400, 401, 403, 404].includes(e.status) ? no(400, 'A Cloudflare não aceitou essa chave. Veja se os dois códigos são da mesma chave TURN') : no(503, 'Não consegui falar com a Cloudflare agora. Tente de novo daqui a pouco');
      }
      db.set('turnId', next.keyId); db.set('turnToken', next.token);
      keep(list);
    },
  };
}

module.exports = { createIce };
