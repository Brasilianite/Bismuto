/*
 * Volta com uma cópia de segurança, a deste computador ou a que o servidor faz:
 *   npm run restaurar -- "D:/Cópia do Bismuto"              a cópia mais nova
 *   npm run restaurar -- "D:/Cópia do Bismuto" 2027-01-02   a de um dia
 * Com o servidor desligado. Os dados que já estiverem aqui não são apagados: a pasta muda de nome.
 */
const fs = require('fs');
const net = require('net');
const path = require('path');
const { loadConfig, ROOT } = require('../server/config');

/** Monta a pasta de dados em `to` com a cópia de `from`. Devolve o que fez. */
function restore(from, to, day = '') {
  const days = fs.readdirSync(from).map((f) => /^bismuto-(\d{4}-\d\d-\d\d)\.db$/.exec(f)?.[1]).filter(Boolean).sort();
  if (!days.length) throw new Error('Não achei nenhuma cópia nessa pasta. Ela tem arquivos com nome bismuto-AAAA-MM-DD.db');
  const pick = day || days[days.length - 1];
  if (!days.includes(pick)) throw new Error(`Não tem cópia desse dia. Tem destes: ${days.join(', ')}`);
  const fresh = `${to}.montando`;
  fs.rmSync(fresh, { recursive: true, force: true });
  fs.mkdirSync(path.join(fresh, 'chat'), { recursive: true });
  fs.copyFileSync(path.join(from, `bismuto-${pick}.db`), path.join(fresh, 'bismuto.db'));
  const files = [[`chat-${pick}.json`, 'chat/state.json'], [`mensagens-${pick}.jsonl`, 'chat/log.jsonl']];
  for (const [a, b] of files) if (fs.existsSync(path.join(from, a))) fs.copyFileSync(path.join(from, a), path.join(fresh, b));
  for (const [a, b] of [['media', 'media'], ['chat-files', 'chat/files']]) {
    fs.mkdirSync(path.join(fresh, b), { recursive: true });
    if (fs.existsSync(path.join(from, a))) fs.cpSync(path.join(from, a), path.join(fresh, b), { recursive: true, filter: (f) => !/\.(part|tmp)$/.test(f) });
  }
  // só troca no fim, com tudo no lugar
  let old = '';
  if (fs.existsSync(to) && fs.readdirSync(to).length) { old = `${to}-antes-${Date.now()}`; fs.renameSync(to, old); } else fs.rmSync(to, { recursive: true, force: true });
  fs.renameSync(fresh, to);
  return { day: pick, old };
}
const busy = (port) => new Promise((ok) => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); ok(true); }); s.once('error', () => ok(false)); });

async function main([from, day]) {
  if (!from) throw new Error('Diga onde está a cópia: npm run restaurar -- "D:/Cópia do Bismuto"');
  from = path.resolve(from);
  if (await busy(loadConfig().port)) throw new Error('O Bismuto está ligado. Desligue ele antes');
  const cfg = path.join(process.env.BISMUTO_HOME || ROOT, 'bismuto.config.json');
  const mine = fs.readdirSync(from).filter((f) => /^config-\d{4}-\d\d-\d\d\.json$/.test(f)).sort().pop();
  const bring = !fs.existsSync(cfg) && mine;
  if (bring) fs.copyFileSync(path.join(from, mine), cfg);
  const to = loadConfig().dataDir;
  const r = restore(from, to, day);
  console.log(`Pronto, com a cópia de ${r.day.split('-').reverse().join('/')}, em ${to}.`);
  if (bring) console.log('A configuração também veio da cópia. Se alguma pasta escrita nela for do outro aparelho, corrija no bismuto.config.json.');
  if (r.old) console.log(`O que estava aqui antes ficou em ${r.old}.`);
  console.log('Agora é só ligar: npm start');
}
module.exports = { restore };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
