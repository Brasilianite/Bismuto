/*
 * O que a conta de backup baixa. Ela é uma conta comum que quem administra marcou: no app de computador com ela aberta, os
 * dados do servidor são copiados pra lá sozinhos (desktop/copia.js), e assim sobrevivem se este aparelho quebrar ou sumir.
 *   banco, conversas (sem as temporárias) e configuração -> um retrato de agora, guardado em <dados>/espelho/<id>
 *   fotos, vídeos e anexos                               -> a lista com os tamanhos; quem copia busca só o que falta
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');

const SNAP = ['bismuto.db', 'chat.json', 'mensagens.jsonl', 'config.json'];
const OLD_MS = 12 * 3600000;
const FRESH_MS = 10 * 60000; // dois pedidos seguidos recebem o mesmo retrato
const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });

/** As linhas do registro de conversas sem as mensagens temporárias, e os anexos delas: numa cópia nada venceria. */
async function lasting(log) {
  const skip = new Set();
  const text = (await fs.promises.readFile(log, 'utf8').catch((e) => { if (e.code === 'ENOENT') return ''; throw e; })).split('\n').filter((l) => {
    if (!l.includes('"exp":')) return true;
    try { for (const f of JSON.parse(l).files) skip.add(f); } catch {} // linha cortada
    return false;
  }).join('\n');
  return { text, skip };
}
async function digest(file) {
  const h = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(file), h);
  return h.digest('hex');
}

function createMirror({ dataDir, db, config = '', version = '' }) {
  const base = path.join(dataDir, 'espelho');
  fs.rmSync(base, { recursive: true, force: true }); // sobra de antes de reiniciar
  const PLACES = { media: path.join(dataDir, 'media'), 'chat-files': path.join(dataDir, 'chat', 'files') };
  let last = null; // { at, list }
  let busy = null;

  async function listOf(dir, skip = new Set()) {
    const out = [];
    for (const name of await fs.promises.readdir(dir).catch(() => [])) {
      if (!/^[\w-]{1,64}(\.p)?$/.test(name) || skip.has(name)) continue;
      const s = await fs.promises.stat(path.join(dir, name)).catch(() => null); // apagado no meio
      if (s?.isFile()) out.push([name, s.size]);
    }
    return out;
  }
  async function make() {
    const id = crypto.randomBytes(8).toString('hex');
    const dir = path.join(base, id);
    await fs.promises.mkdir(dir, { recursive: true });
    for (const old of await fs.promises.readdir(base)) {
      const s = old !== id && await fs.promises.stat(path.join(base, old)).catch(() => null);
      if (s && Date.now() - s.mtimeMs > OLD_MS) await fs.promises.rm(path.join(base, old), { recursive: true, force: true });
    }
    db.run('VACUUM INTO ?', path.join(dir, 'bismuto.db')); // o SQLite faz a própria cópia, inteira mesmo com gente usando
    await fs.promises.copyFile(path.join(dataDir, 'chat', 'state.json'), path.join(dir, 'chat.json')).catch((e) => { if (e.code !== 'ENOENT') throw e; });
    const { text, skip } = await lasting(path.join(dataDir, 'chat', 'log.jsonl'));
    await fs.promises.writeFile(path.join(dir, 'mensagens.jsonl'), text);
    if (config) await fs.promises.copyFile(config, path.join(dir, 'config.json')).catch(() => {}); // ligado só por variáveis de ambiente
    const files = [];
    for (const name of SNAP) {
      const s = await fs.promises.stat(path.join(dir, name)).catch(() => null);
      if (s) files.push({ name, size: s.size, sha: await digest(path.join(dir, name)) });
    }
    return { id, at: Date.now(), version, files, media: await listOf(PLACES.media), 'chat-files': await listOf(PLACES['chat-files'], skip) };
  }
  return {
    /** O retrato e a lista do resto. */
    async list() {
      if (last && Date.now() - last.at < FRESH_MS) return last;
      return (last = await (busy ||= make().finally(() => { busy = null; })));
    },
    async send(req, res, kind, a, b) {
      const file = kind === 'retrato' && /^[0-9a-f]{16}$/.test(a || '') && SNAP.includes(b) ? path.join(base, a, b)
        : Object.hasOwn(PLACES, kind) && /^[\w-]{1,64}(\.p)?$/.test(a || '') ? path.join(PLACES[kind], a) : '';
      const s = file && await fs.promises.stat(file).catch(() => null);
      if (!s?.isFile()) throw fail(404, 'Arquivo não encontrado');
      const from = Number(/^bytes=(\d+)-$/.exec(req.headers.range || '')?.[1]) || 0; // continua de onde a internet caiu
      if (from > s.size) throw fail(416, 'O arquivo é menor que isso');
      res.writeHead(from ? 206 : 200, { 'Content-Type': 'application/octet-stream', 'Content-Length': s.size - from, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(from ? { 'Content-Range': `bytes ${from}-${s.size - 1}/${s.size}` } : {}) });
      if (from === s.size) return res.end();
      return pipeline(fs.createReadStream(file, { start: from }), res).catch(() => {}); // desistiram no meio
    },
    clear: () => fs.rmSync(base, { recursive: true, force: true }),
  };
}
module.exports = { createMirror, lasting };
