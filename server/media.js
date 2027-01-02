/*
 * Fotos e vídeos das publicações, dos momentos e dos perfis: <dados>/media/<id>.
 * O tipo é conferido pelo conteúdo, não pelo que o navegador diz, e nada aqui roda como página.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');
const { appendPart } = require('./parts');

const MB = 1024 * 1024;
const SMALL = 400 * 1024; // a versão pequena, que o feed mostra
const LIMIT = { image: 15 * MB, video: 200 * MB };
const MIN_FREE = 1024 * MB; // nunca deixa a máquina do servidor com menos de 1 GB livre
const LOOSE_MS = 24 * 3600000; // enviada e nunca usada
const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });

/** Tipo de verdade, pelos primeiros bytes. */
function sniff(b) {
  const at = (i, s) => b.toString('latin1', i, i + s.length) === s;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (at(0, '\x89PNG\r\n')) return 'image/png';
  if (at(0, 'GIF8')) return 'image/gif';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
  if (at(4, 'ftyp')) return /^(avif|avis|heic|heix|mif1)$/.test(b.toString('latin1', 8, 12)) ? null : 'video/mp4';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video/webm';
  return null;
}

function createMedia({ dir, db }) {
  fs.mkdirSync(dir, { recursive: true });
  const isId = (v) => /^[0-9a-f]{32}$/.test(String(v || ''));
  const file = (id) => path.join(dir, id);
  const coming = new Map(); // id -> { by, size, got, at, w, h, kind }

  function remove(ids) {
    for (const id of ids) {
      if (!isId(id)) continue;
      db.run('DELETE FROM media WHERE id = ?', id);
      fs.rmSync(file(id), { force: true });
      fs.rmSync(file(id) + '.p', { force: true });
    }
  }
  /** O que foi enviado e não virou nada, e arquivo sem dono. */
  function sweep() {
    const old = Date.now() - LOOSE_MS;
    remove(db.all('SELECT id FROM media WHERE used = 0 AND at < ?', old).map((m) => m.id));
    for (const [id, f] of coming) if (f.at < old) { coming.delete(id); fs.rmSync(file(id), { force: true }); }
    for (const name of fs.readdirSync(dir)) {
      const id = name.replace(/\.p$/, '');
      if (isId(id) && !coming.has(id) && !db.get('SELECT 1 FROM media WHERE id = ?', id)) fs.rmSync(path.join(dir, name), { force: true });
    }
  }
  sweep();
  setInterval(sweep, 3600000).unref();

  function put(by, type, buf, w = 0, h = 0) {
    const id = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(file(id), buf);
    db.run('INSERT INTO media (id, by, at, type, size, w, h) VALUES (?, ?, ?, ?, ?, ?, ?)', id, by, Date.now(), type, buf.length, w, h);
    return id;
  }
  const px = (v) => (Number.isInteger(v) && v > 0 && v < 20000 ? v : 0);
  return {
    sweep,
    remove,
    put,
    async reserve(by, { size, type, w, h }) {
      const kind = /^image\//.test(type) ? 'image' : /^video\//.test(type) ? 'video' : null;
      if (!kind) throw fail(415, 'Só dá pra enviar foto e vídeo');
      if (!Number.isInteger(size) || size <= 0) throw fail(400, 'O arquivo está vazio');
      if (size > LIMIT[kind]) throw fail(413, kind === 'image' ? 'Foto grande demais (máximo 15 MB)' : 'Vídeo grande demais (máximo 200 MB)');
      if ([...coming.values()].filter((f) => f.by === by).length >= 20) throw fail(429, 'Muitos envios ao mesmo tempo');
      const disk = await fs.promises.statfs(dir);
      if (disk.bavail * disk.bsize - size < MIN_FREE) throw fail(507, 'Pouco espaço em disco no servidor');
      const id = crypto.randomBytes(16).toString('hex');
      fs.writeFileSync(file(id), '');
      coming.set(id, { by, size, got: 0, at: Date.now(), w: px(w), h: px(h), kind });
      return { id };
    },
    async receive(req, by, id, at) {
      const f = coming.get(id);
      if (!f || f.by !== by) throw fail(404, 'Este envio não existe mais');
      f.at = Date.now();
      const got = await appendPart(req, f, file(id), at);
      if (got < f.size) return { at: got };
      if (!coming.delete(id)) return { at: got };
      const fd = await fs.promises.open(file(id));
      const head = Buffer.alloc(16);
      await fd.read(head, 0, 16, 0);
      await fd.close();
      const type = sniff(head);
      if (!type || !type.startsWith(f.kind + '/')) {
        fs.rmSync(file(id), { force: true });
        throw fail(415, 'Este formato não é aceito. Use JPG, PNG, WebP, GIF, MP4 ou WebM');
      }
      db.run('INSERT INTO media (id, by, at, type, size, w, h) VALUES (?, ?, ?, ?, ?, ?, ?)', id, by, Date.now(), type, f.size, f.w, f.h);
      return { at: got, id, type, w: f.w, h: f.h };
    },
    /** A versão pequena de uma foto que acabou de subir. Quem diminui é o aparelho: aqui não tem como abrir imagem. */
    async receiveSmall(req, by, id) {
      const m = isId(id) && db.get('SELECT type FROM media WHERE id = ? AND by = ? AND used = 0', id, by);
      if (!m || !m.type.startsWith('image/')) throw fail(404, 'Este envio não existe mais');
      const all = [];
      let n = 0;
      for await (const c of req) { n += c.length; if (n > SMALL) throw fail(413, 'Foto pequena grande demais'); all.push(c); }
      const buf = Buffer.concat(all);
      if (!/^image\/(webp|jpeg|png)$/.test(sniff(buf.subarray(0, 16)) || '')) throw fail(415, 'Este formato não é aceito');
      await fs.promises.writeFile(file(id) + '.p', buf);
      db.run('UPDATE media SET small = ? WHERE id = ?', n, id);
      return { id };
    },
    /** Prende a uma publicação ou perfil. Cada arquivo só serve pra uma coisa, então apagar é simples. */
    use(by, ids, kind) {
      const seen = new Set();
      return ids.map((id) => {
        const m = isId(id) && !seen.has(id) && db.get('SELECT id, type, w, h, small FROM media WHERE id = ? AND by = ? AND used = 0', id, by);
        if (!m || (kind && !m.type.startsWith(kind + '/'))) throw fail(400, 'O arquivo não está mais no servidor, envie de novo');
        seen.add(id);
        db.run('UPDATE media SET used = 1 WHERE id = ?', id);
        return { id: m.id, type: m.type, w: m.w, h: m.h, ...(m.small ? { p: 1 } : {}) };
      });
    },
    /** `small`: /media/<id>?p, a versão pequena. */
    async send(req, res, id, small) {
      const m = isId(id) && db.get('SELECT type, size, small FROM media WHERE id = ?', id);
      if (!m) throw fail(404, 'Arquivo não encontrado');
      if (small && m.small) {
        const buf = await fs.promises.readFile(file(id) + '.p').catch(() => null);
        if (buf) {
          res.writeHead(200, { 'Content-Type': sniff(buf.subarray(0, 16)) || 'application/octet-stream', 'Content-Length': buf.length, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'private, max-age=31536000, immutable' });
          return res.end(req.method === 'HEAD' ? undefined : buf);
        }
      }
      const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      let start = 0;
      let end = m.size - 1;
      if (r && r[1]) { start = Number(r[1]); if (r[2]) end = Math.min(end, Number(r[2])); } else if (r && r[2]) start = Math.max(0, m.size - Number(r[2]));
      const headers = { 'Content-Type': m.type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=31536000, immutable' };
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${m.size}` }); return res.end(); }
      if (r) headers['Content-Range'] = `bytes ${start}-${end}/${m.size}`;
      const src = fs.createReadStream(file(id), { start, end });
      await new Promise((ok, no) => { src.once('open', ok); src.once('error', () => no(fail(404, 'Arquivo não encontrado'))); });
      res.writeHead(r ? 206 : 200, { ...headers, 'Content-Length': end - start + 1 });
      if (req.method === 'HEAD') { src.destroy(); return res.end(); }
      return pipeline(src, res).catch(() => {}); // fechou no meio
    },
  };
}

module.exports = { createMedia, sniff };
