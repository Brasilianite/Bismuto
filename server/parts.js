/*
 * Envio em pedaços. A Cloudflare recusa pedido maior que 100 MB no plano gratuito, então quem envia manda pedaços de
 * até 8 MB, em ordem, e continua de onde parou se a internet cair no meio.
 */
const fs = require('fs');

const PART = 8 * 1024 * 1024;
const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });

/** Junta ao arquivo o pedaço que começa em `at`. `f` guarda { size, got }. Devolve até onde o arquivo já está. */
async function appendPart(req, f, file, at) {
  f.got ||= 0;
  if (at !== f.got) return f.got; // repetido ou fora de ordem: quem envia se acerta pelo número devolvido
  if (f.busy) throw fail(409, 'Um pedaço deste envio ainda está chegando');
  f.busy = true;
  const chunks = [];
  let n = 0;
  try {
    // só grava o pedaço inteiro: conexão que cai no meio não deixa sobra
    for await (const c of req) {
      n += c.length;
      if (n > PART || at + n > f.size) throw fail(413, 'Pedaço grande demais');
      chunks.push(c);
    }
    if (!n) throw fail(400, 'Pedaço vazio');
    await fs.promises.appendFile(file, Buffer.concat(chunks));
    f.got = at + n;
  } finally {
    f.busy = false;
  }
  return f.got;
}

module.exports = { appendPart, PART };
