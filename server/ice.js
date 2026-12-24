/*
 * Servidores que ajudam dois aparelhos a se acharem pela internet. O STUN da Cloudflare é aberto. Em rede fechada
 * (4G de algumas operadoras, rede de empresa) só o TURN resolve: com a chave configurada, o servidor pede uma senha
 * temporária pra cada pessoa. Voz e vídeo passam cifrados por ele.
 */
const STUN = { urls: ['stun:stun.cloudflare.com:3478'] };
const TTL = 6 * 3600;

function createIce({ keyId, token }) {
  let had = null;
  return async function ice() {
    if (!keyId || !token) return { iceServers: [STUN], turn: false };
    if (had && had.until > Date.now()) return had.out;
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: TTL }), signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const list = [].concat(j.iceServers).map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => !/:53(\?|$)/.test(u)) })); // o navegador bloqueia a porta 53
      had = { until: Date.now() + (TTL / 2) * 1000, out: { iceServers: list, turn: true } };
      return had.out;
    } catch (e) {
      console.error('[chamada] TURN da Cloudflare:', e.message);
      return { iceServers: [STUN], turn: false };
    }
  };
}

module.exports = { createIce };
