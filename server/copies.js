/*
 * Cópia dos dados em outra pasta (outro disco ou a rede), pra não perder tudo se esta máquina quebrar.
 *   <pasta>/bismuto-AAAA-MM-DD.db, chat-AAAA-MM-DD.json e mensagens-AAAA-MM-DD.jsonl  -> as 14 últimas, a de hoje é refeita
 *   <pasta>/media e <pasta>/chat-files                                                -> fotos, vídeos e anexos, só o que é novo
 * As mensagens temporárias e os anexos delas ficam de fora: aqui nada venceria.
 * Os anexos e as mensagens já são cifrados de ponta a ponta. O resto não é: guarde a pasta em lugar seguro.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KEEP = 14;

function createCopies({ dataDir, db, onChange = () => {} }) {
  let dir = '';
  let running = null;
  let again = false;
  const state = { dir: '', at: null, error: null };

  /** Copia por um arquivo temporário: queda no meio não deixa um pela metade com o nome certo. */
  async function put(from, to) {
    const tmp = `${to}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      await fs.promises.copyFile(from, tmp);
      await fs.promises.rename(tmp, to);
    } finally {
      await fs.promises.rm(tmp, { force: true });
    }
  }
  const statOf = (f) => fs.promises.stat(f).catch((e) => { if (e.code === 'ENOENT') return null; throw e; });

  async function dated(dest, from, name, ext, text) {
    if (!(await statOf(from))) return;
    if (ext === 'json') JSON.parse(await fs.promises.readFile(from, 'utf8')); // estragado não entra no lugar do bom
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const to = path.join(dest, `${name}-${day}.${ext}`);
    if (text === undefined) await put(from, to);
    else {
      const tmp = `${to}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      try { await fs.promises.writeFile(tmp, text); await fs.promises.rename(tmp, to); } finally { await fs.promises.rm(tmp, { force: true }); }
    }
    const re = new RegExp(`^${name}-\\d{4}-\\d\\d-\\d\\d\\.${ext}$`);
    const old = (await fs.promises.readdir(dest)).filter((f) => re.test(f)).sort().reverse().slice(KEEP);
    for (const f of old) await fs.promises.rm(path.join(dest, f), { force: true });
  }
  /** Os nomes nunca são reaproveitados, então o que já está lá com o mesmo tamanho está pronto. */
  async function mirror(from, to, skip = new Set()) {
    const list = await fs.promises.readdir(from, { withFileTypes: true }).catch(() => []);
    await fs.promises.mkdir(to, { recursive: true });
    for (const e of list) {
      if (!e.isFile() || /\.(part|tmp)$/.test(e.name) || skip.has(e.name)) continue;
      const [a, b] = await Promise.all([statOf(path.join(from, e.name)), statOf(path.join(to, e.name))]);
      if (a && (!b || a.size !== b.size)) await put(path.join(from, e.name), path.join(to, e.name)).catch((x) => { if (x.code !== 'ENOENT') throw x; }); // apagado no meio
    }
  }
  async function copy(dest) {
    const inside = path.relative(path.resolve(dataDir), path.resolve(dest));
    if (!path.isAbsolute(dest)) throw new Error('Escreva o caminho completo da pasta');
    if (!inside || (!inside.startsWith('..') && !path.isAbsolute(inside))) throw new Error('Escolha uma pasta fora dos dados do servidor');
    await fs.promises.mkdir(dest, { recursive: true });
    // o SQLite faz a própria cópia, inteira mesmo com gente usando
    const snap = path.join(dataDir, 'copia.tmp');
    await fs.promises.rm(snap, { force: true });
    db.run('VACUUM INTO ?', snap);
    try { await dated(dest, snap, 'bismuto', 'db'); } finally { await fs.promises.rm(snap, { force: true }); }
    await dated(dest, path.join(dataDir, 'chat', 'state.json'), 'chat', 'json');
    const log = path.join(dataDir, 'chat', 'log.jsonl');
    const temp = new Set();
    const text = (await fs.promises.readFile(log, 'utf8').catch((e) => { if (e.code === 'ENOENT') return ''; throw e; })).split('\n').filter((l) => {
      if (!l.includes('"exp":')) return true;
      try { for (const f of JSON.parse(l).files) temp.add(f); } catch {} // linha cortada
      return false;
    }).join('\n');
    await dated(dest, log, 'mensagens', 'jsonl', text);
    await mirror(path.join(dataDir, 'media'), path.join(dest, 'media'));
    await mirror(path.join(dataDir, 'chat', 'files'), path.join(dest, 'chat-files'), temp);
  }

  /** Copia agora. Se já estiver copiando, repete ao acabar. Nunca lança: o erro fica em `state`. */
  function run() {
    if (!dir) return Promise.resolve();
    if (running) { again = true; return running; }
    return (running = (async () => {
      do {
        again = false;
        const dest = dir;
        if (!dest) break;
        let error = null;
        try { await copy(dest); } catch (e) {
          error = { ENOENT: 'A pasta não foi encontrada', EACCES: 'Sem permissão pra gravar nessa pasta', EPERM: 'Sem permissão pra gravar nessa pasta', ENOSPC: 'Sem espaço nessa pasta' }[e.code] || e.message;
          console.error('[servidor] cópia em outra pasta:', e.message);
        }
        if (dest !== dir) { again = !!dir; continue; } // trocaram a pasta no meio
        state.error = error;
        if (!error) state.at = new Date().toISOString();
        onChange();
      } while (again);
    })().finally(() => { running = null; }));
  }
  function setDir(d) {
    d = String(d || '').trim();
    if (d === dir) return running || Promise.resolve();
    dir = d;
    Object.assign(state, { dir, at: null, error: null });
    return run();
  }
  return { state, run, setDir };
}

module.exports = { createCopies };
