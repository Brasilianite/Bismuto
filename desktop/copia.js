/*
 * A cópia de segurança neste computador. Quando a conta aberta no app é a de backup (quem administra é que marca), os dados do
 * servidor vêm pra cá sozinhos, de tempos em tempos. Os nomes são os mesmos da cópia que o servidor faz (server/copies.js):
 *   bismuto-AAAA-MM-DD.db, chat-AAAA-MM-DD.json, mensagens-AAAA-MM-DD.jsonl, config-AAAA-MM-DD.json -> os 14 últimos dias
 *   media e chat-files -> fotos, vídeos e anexos, só o que ainda não está aqui
 * Pra voltar com ela: npm run restaurar (README, "Guardar uma cópia").
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');

const KEEP = 14;
const EVERY = 6 * 3600000;
const AT_ONCE = 4;
const MARGIN = 1024 ** 3; // não enche o disco: sobra pelo menos 1 GB
const SNAP = /^(bismuto\.db|chat\.json|mensagens\.jsonl|config\.json)$/;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const dayOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const sizeOf = (f) => fs.promises.stat(f).then((s) => s.size, () => -1);

/**
 * ask(method, caminho, { headers, body }) -> resposta do http do Node, com a sessão da conta
 * dir() -> a pasta escolhida; at -> quando foi a última; changed() -> a situação mudou
 */
function createPull({ ask, dir, at = 0, changed = () => {} }) {
  const state = { on: false, busy: false, at, error: '', done: 0, total: 0, files: 0 };
  let running = null;
  const set = (x) => { Object.assign(state, x); changed(); };

  async function json(method, url, body) {
    const r = await ask(method, url, body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const parts = [];
    for await (const c of r) parts.push(c);
    let j = null;
    try { j = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { /* fora do ar */ }
    if (r.statusCode !== 200 || !j) throw Object.assign(new Error(j?.error || 'O servidor não respondeu'), { status: r.statusCode });
    return j;
  }
  /** Baixa por um arquivo temporário e continua de onde parou. Só troca de nome quando está inteiro. */
  async function get(url, to, size, sha) {
    const part = to + '.part';
    for (let tries = 0; ; tries++) {
      let have = Math.max(0, await sizeOf(part));
      if (have > size) { await fs.promises.rm(part, { force: true }); have = 0; }
      try {
        if (have < size || !size) {
          const r = await ask('GET', url, { headers: have ? { Range: `bytes=${have}-` } : {} });
          if (r.statusCode === 404) { r.resume(); await fs.promises.rm(part, { force: true }); return false; } // apagaram enquanto copiava
          if (r.statusCode !== (have ? 206 : 200)) { r.resume(); throw Object.assign(new Error('O servidor respondeu ' + r.statusCode), { wait: r.statusCode === 429 }); }
          await pipeline(r, fs.createWriteStream(part, { flags: have ? 'a' : 'w' }));
        }
        if ((await sizeOf(part)) !== size) throw new Error('O arquivo veio cortado');
        if (sha) {
          const h = crypto.createHash('sha256');
          await pipeline(fs.createReadStream(part), h);
          if (h.digest('hex') !== sha) { await fs.promises.rm(part, { force: true }); throw new Error('O arquivo veio estragado'); }
        }
        await fs.promises.rename(part, to);
        return true;
      } catch (e) {
        if (['ENOSPC', 'EACCES', 'EPERM', 'EROFS'].includes(e.code) || tries >= 4) throw e;
        await sleep(e.wait ? 20000 : 1000 * 2 ** tries);
      }
    }
  }
  async function pull() {
    const dest = dir();
    await fs.promises.mkdir(dest, { recursive: true });
    const m = await json('GET', '/api/backup');
    // o que o servidor manda vira nome de arquivo aqui: só passa nome simples
    const jobs = [];
    for (const kind of ['media', 'chat-files']) {
      await fs.promises.mkdir(path.join(dest, kind), { recursive: true });
      for (const [name, size] of Array.isArray(m[kind]) ? m[kind] : []) {
        if (!/^[\w-]{1,64}(\.p)?$/.test(name) || !Number.isSafeInteger(size) || size < 0) continue;
        const to = path.join(dest, kind, name);
        if ((await sizeOf(to)) !== size) jobs.push({ url: `/api/backup/${kind}/${name}`, to, size });
      }
    }
    const snap = (Array.isArray(m.files) ? m.files : []).filter((f) => SNAP.test(f.name) && Number.isSafeInteger(f.size));
    if (!snap.some((f) => f.name === 'bismuto.db') || !/^[0-9a-f]{16}$/.test(m.id)) throw new Error('A cópia veio sem o banco de dados');
    const total = [...jobs, ...snap].reduce((t, f) => t + f.size, 0);
    const disk = await fs.promises.statfs(dest);
    if (disk.bavail * disk.bsize - total < MARGIN) throw Object.assign(new Error('disco cheio'), { code: 'ENOSPC' });
    set({ done: 0, total });
    const day = dayOf(Date.now());
    for (const f of snap) {
      const [name, ext] = f.name.split('.');
      await get(`/api/backup/retrato/${m.id}/${f.name}`, path.join(dest, `${name}-${day}.${ext}`), f.size, f.sha);
      set({ done: state.done + f.size });
      const re = new RegExp(`^${name}-\\d{4}-\\d\\d-\\d\\d\\.${ext}$`);
      for (const old of (await fs.promises.readdir(dest)).filter((x) => re.test(x)).sort().reverse().slice(KEEP)) await fs.promises.rm(path.join(dest, old), { force: true });
    }
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let j; (j = jobs.shift());) { await get(j.url, j.to, j.size); set({ done: state.done + j.size }); }
    }));
    const files = (m.media?.length || 0) + (m['chat-files']?.length || 0);
    await json('POST', '/api/backup', { files }).catch(() => {}); // só pra aparecer em Administração
    return files;
  }
  /** Copia agora. Nunca lança: o erro fica em `state`. */
  function run() {
    return (running ||= (async () => {
      set({ busy: true, done: 0, total: 0 });
      try { const files = await pull(); set({ at: Date.now(), error: '', files }); } catch (e) {
        set({ error: { ENOSPC: 'Falta espaço neste computador', EACCES: 'Sem permissão pra gravar nessa pasta', EPERM: 'Sem permissão pra gravar nessa pasta', ECONNREFUSED: 'Sem conexão com o Bismuto' }[e.code] || e.message });
      }
      set({ busy: false });
    })().finally(() => { running = null; }));
  }
  /** Esta conta é a de backup? Se for e já passou da hora, copia. */
  async function check() {
    let me;
    try { me = await json('GET', '/api/me'); } catch (e) { if (e.status === 401 || e.status === 403) set({ on: false }); return; } // sem conexão: fica como estava
    set({ on: !!me.backup });
    if (state.on && Date.now() - state.at > (state.error ? 30 * 60000 : EVERY)) await run();
  }
  return { state, run, check };
}
module.exports = { createPull };
