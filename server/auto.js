/*
 * Atualização sozinha, só se quem administra ligar. De madrugada, no relógio deste servidor, com ninguém em chamada e
 * só a versão que passou nos testes do GitHub. Antes de trocar, faz uma cópia dos dados.
 */
const FROM = 3;
const TO = 6; // até as 5h59
const EVERY = 10 * 60000;

/** Os testes daquela versão, no GitHub: 'ok', 'esperando' ou 'falhou'. */
async function checks(repo, sha) {
  const r = await fetch(`${repo.replace('https://github.com/', 'https://api.github.com/repos/')}/commits/${sha}/check-runs`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Bismuto' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('O GitHub não respondeu');
  const run = (await r.json()).check_runs.find((x) => x.name === 'testes');
  return !run || run.status !== 'completed' ? 'esperando' : run.conclusion === 'success' ? 'ok' : 'falhou';
}

/** `can`: alguém liga este servidor de novo depois que ele sai. Sem isso ele só desligaria. */
function createAuto({ db, updater, can, busy, backup, restart, test = checks, now = () => new Date() }) {
  let going = false;
  const on = () => can && db.setting('auto', '0') === '1';
  const last = () => { try { return JSON.parse(db.setting('autoLast', '')); } catch { return null; } };
  const note = (ok, text) => db.set('autoLast', JSON.stringify({ at: now().getTime(), ok, text }));
  async function tick() {
    const h = now().getHours();
    if (going || !on() || h < FROM || h >= TO || busy()) return false;
    const day = now().toDateString();
    if (db.setting('autoFail', '') === day) return false; // deu errado hoje: só amanhã
    going = true;
    try {
      const s = await updater.status(true);
      if (!s.git || !s.behind) return false;
      const t = await test(s.repo, s.sha);
      if (t === 'esperando') return false;
      if (t === 'falhou') throw new Error('A versão nova não passou nos testes, então fiquei na atual');
      await backup();
      if (busy() || !on()) return false; // alguém ligou enquanto a cópia era feita
      if (!(await updater.apply(s.sha))) return false;
      note(true, 'Atualizado sozinho');
      restart();
      return true;
    } catch (e) {
      console.error('[atualização]', e.message);
      db.set('autoFail', day);
      note(false, e.message);
      return false;
    } finally { going = false; }
  }
  const timer = setInterval(tick, EVERY);
  timer.unref();
  return { tick, close: () => clearInterval(timer), get state() { return { can, on: on(), last: last() }; }, set(v) { db.set('auto', v ? '1' : '0'); } };
}

module.exports = { createAuto };
