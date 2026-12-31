/*
 * Versão nova do servidor, sempre do GitHub (repositório público). Nada é instalado sozinho: quem administra vê que
 * saiu versão e decide quando aplicar.
 */
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const REPO = 'https://github.com/Brasilianite/Bismuto';
const BRANCH = 'main';

/** app: o servidor veio dentro do app de computador e muda de versão junto com ele. */
function createUpdater({ root, app = false, repo = REPO, branch = BRANCH }) {
  const git = (...args) => new Promise((ok, no) => execFile('git', args, { cwd: root, timeout: 120000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (e, out, err) => (e ? no(new Error((err || e.message).trim().split('\n').pop())) : ok(out.trim()))));
  const npm = () => new Promise((ok, no) => execFile(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['ci', '--omit=dev'], { cwd: root, timeout: 600000, windowsHide: true, shell: process.platform === 'win32' }, (e, _o, err) => (e ? no(new Error('npm: ' + (err || e.message).trim().split('\n').pop())) : ok())));
  let last = null;
  let busy = null;

  async function look() {
    if (app) return { git: false, app: true, repo };
    if (!fs.existsSync(path.join(root, '.git'))) return { git: false, repo };
    await git('fetch', '--quiet', repo, `+refs/heads/${branch}:refs/bismuto/${branch}`);
    const range = `HEAD..refs/bismuto/${branch}`;
    const news = (await git('log', '--no-merges', '-n', '30', '--format=%s', range)).split('\n').filter(Boolean);
    return { git: true, repo, sha: await git('rev-parse', `refs/bismuto/${branch}`), at: Date.now(), version: await git('rev-parse', '--short', 'HEAD'), behind: Number(await git('rev-list', '--count', range)), news };
  }
  return {
    /** Olha o GitHub, no máximo de 10 em 10 minutos. */
    async status(force) {
      if (last && !force && Date.now() - last.at < 600000) return last;
      return (last = await look());
    },
    /** Traz a versão nova, ou até `sha`, se vier. Quem chama reinicia o servidor. */
    apply(sha) {
      return (busy ||= (async () => {
        const s = await look();
        if (s.app) throw new Error('Este servidor veio com o app e se atualiza junto com ele');
        if (!s.git) throw new Error('Esta cópia não veio do git. Baixe a versão nova no GitHub');
        if (!s.behind) return false;
        const lock = () => { try { return fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'); } catch { return ''; } };
        const before = lock();
        const from = await git('rev-parse', 'HEAD');
        try { await git('merge', '--ff-only', sha || `refs/bismuto/${branch}`); } catch (e) {
          throw new Error('Esta cópia tem mudanças próprias e não dá pra atualizar por cima. ' + e.message);
        }
        // sem as partes novas ela não ligaria: volta pra que estava funcionando
        if (lock() !== before) try { await npm(); } catch (e) { await git('reset', '--keep', from); await npm().catch(() => {}); throw e; }
        last = null;
        return true;
      })().finally(() => { busy = null; }));
    },
  };
}

module.exports = { createUpdater, REPO };
