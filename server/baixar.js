/*
 * /baixar/windows e /baixar/android levam pro instalador da versão mais recente no GitHub. O nome do arquivo muda a cada
 * versão, então é preciso perguntar; a resposta fica guardada por 10 minutos.
 */
const REPO = 'https://github.com/Brasilianite/Bismuto';
const KEEP = 600000;
const KIND = { windows: /^Bismuto-Setup-[\d.]+\.exe$/, android: /^Bismuto-[\d.]+\.apk$/ };

function createDownloads({ repo = REPO, get = fetch } = {}) {
  let links = {};
  let at = 0;
  let busy = null;
  async function look() {
    try {
      const r = await get(`${repo.replace('https://github.com/', 'https://api.github.com/repos/')}/releases?per_page=10`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Bismuto' }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const files = (await r.json()).filter((x) => !x.draft && !x.prerelease).flatMap((x) => x.assets);
      const next = {};
      // da mais nova pra mais antiga: enquanto o GitHub ainda monta um dos dois, vale o da versão anterior
      for (const [k, name] of Object.entries(KIND)) { const f = files.find((x) => name.test(x.name) && x.browser_download_url.startsWith(repo + '/releases/download/')); if (f) next[k] = f.browser_download_url; }
      links = next;
    } catch { /* fica com o que já sabia */ }
    at = Date.now();
  }
  return {
    has: (kind) => Object.hasOwn(KIND, kind),
    /** Endereço do arquivo. Sem resposta do GitHub, a página da versão mais recente. */
    async link(kind) {
      if (Date.now() - at > KEEP) await (busy ||= look().finally(() => { busy = null; }));
      return links[kind] || repo + '/releases/latest';
    },
  };
}
module.exports = { createDownloads };
