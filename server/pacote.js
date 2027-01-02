/*
 * A página do Bismuto usa uns 30 arquivos de script e estilo. Pelo túnel, perguntar por cada um levava segundos, mesmo sem
 * nada novo. Aqui eles viram dois, com o resumo do conteúdo no nome: o aparelho guarda pra sempre, e só baixa quando uma
 * versão muda algum. Os arquivos separados continuam respondendo no endereço deles.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { promisify } = require('util');

const KINDS = {
  js: { type: 'text/javascript; charset=utf-8', line: /^[ \t]*<script src="(\/(?:js|vendor)\/[\w.-]+\.js)"><\/script>\r?\n/gm, tag: (u) => `  <script src="${u}"></script>\n`, glue: '\n;\n' },
  css: { type: 'text/css; charset=utf-8', line: /^[ \t]*<link rel="stylesheet" href="(\/css\/[\w.-]+\.css)" \/>\r?\n/gm, tag: (u) => `  <link rel="stylesheet" href="${u}" />\n`, glue: '\n' },
};
const br = promisify(zlib.brotliCompress);
const gz = promisify(zlib.gzip);

function createBundle(web) {
  const index = path.join(web, 'index.html');
  let now = null; // { stamp, html, js, css }
  const stampOf = (files) => files.map((f) => { const s = fs.statSync(f); return s.mtimeMs + '/' + s.size; }).join(' ');

  function build() {
    let html = fs.readFileSync(index, 'utf8');
    const out = { files: [index] };
    for (const [kind, k] of Object.entries(KINDS)) {
      const names = [...html.matchAll(k.line)].map((m) => m[1]);
      let at = 1;
      const parts = names.map((name) => {
        const file = path.join(web, name);
        out.files.push(file);
        const text = fs.readFileSync(file, 'utf8');
        const part = { name, line: at, text };
        at += text.split('\n').length - 1 + k.glue.split('\n').length - 1;
        return part;
      });
      const body = Buffer.from(parts.map((p) => p.text).join(k.glue));
      const url = `/pacote/${crypto.createHash('sha256').update(body).digest('hex').slice(0, 20)}.${kind}`;
      let first = true;
      html = html.replace(k.line, () => { if (!first) return ''; first = false; return k.tag(url); });
      const made = (out[kind] = { url, type: k.type, lines: parts.map(({ name, line }) => ({ name, line })), raw: body, zip: {} });
      // aperta sem parar o servidor; enquanto não fica pronto, vai sem
      gz(body, { level: 9 }).then((b) => { made.zip.gzip = b; }, () => {});
      br(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } }).then((b) => { made.zip.br = b; }, () => {});
    }
    out.html = html;
    out.stamp = stampOf(out.files);
    return out;
  }
  /** O de agora. Mexer num arquivo (desenvolvendo, ou numa atualização) refaz. */
  function fresh() {
    try { if (now && stampOf(now.files) === now.stamp) return now; } catch { /* um arquivo sumiu: refaz */ }
    return (now = build());
  }

  return {
    get html() { return fresh().html; },
    /** Responde /pacote/<resumo>.js ou .css. Um resumo que não é o de agora é de uma página antiga: recebe o atual, sem guardar. */
    send(req, res, url, headers) {
      const kind = /^\/pacote\/[0-9a-f]{20}\.(js|css)$/.exec(url)?.[1];
      if (!kind) return false;
      const f = fresh()[kind];
      const ok = String(req.headers['accept-encoding'] || '').split(',').map((x) => x.trim()).filter((x) => !/;\s*q=0(\.0*)?$/.test(x)).map((x) => x.split(';')[0]);
      const how = ['br', 'gzip'].find((x) => ok.includes(x) && f.zip[x]);
      const body = how ? f.zip[how] : f.raw;
      res.writeHead(200, { ...headers, 'Content-Type': f.type, 'Content-Length': body.length, Vary: 'Accept-Encoding', 'Cache-Control': url === f.url ? 'public, max-age=31536000, immutable' : 'no-store', ...(how ? { 'Content-Encoding': how } : {}) });
      res.end(req.method === 'HEAD' ? undefined : body);
      return true;
    },
    /** De qual arquivo e linha é a linha `line` do pacote, pro registro de erros. */
    where(url, line) {
      const f = now && [now.js, now.css].find((x) => x.url === url);
      const part = f && f.lines.findLast((x) => x.line <= line);
      return part ? `${part.name}:${line - part.line + 1}` : '';
    },
  };
}
module.exports = { createBundle };
