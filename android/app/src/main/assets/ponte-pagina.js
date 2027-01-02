/* O que a página do Bismuto enxerga do app de celular. Entra antes dela, só no endereço da ponte. */
(() => {
  if (window.top !== window) return;
  let n = 0;
  const wait = new Map();
  bzApp.onmessage = (e) => { const d = JSON.parse(e.data); const ok = wait.get(d.n); wait.delete(d.n); if (ok) ok(d.r); };
  const tell = (what, x, more) => bzApp.postMessage(JSON.stringify({ do: what, x, ...more }));
  const ask = (what, x, more) => new Promise((ok) => { wait.set(++n, ok); tell(what, x, { ...more, n }); });
  if (location.hostname === 'inicio.localhost') { window.tela = { tell, ask }; return; }

  let site = '';
  ask('site').then((u) => { site = u; });
  let guard = false;
  ask('vigia').then((v) => { guard = !!v; });
  let carding = null;
  async function card(tries = 0) {
    clearTimeout(carding);
    const c = await fetch('/api/ponto').then((r) => (r.ok ? r.json() : null), () => null);
    if (c) tell('ponto', c);
    if (!(c && c.doc) && tries < 20) carding = setTimeout(() => card(tries + 1), 60000);
  }
  const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  const PART = 768 * 1024;
  window.bismuto = {
    version: '$VERSAO',
    mobile: true,
    site: () => site,
    entered: () => card(),
    update: () => tell('atualizar'),
    change: () => tell('trocar'),
    badge() {},
    show() {},
    login: () => ask('entrada'),
    remember: (login) => tell('lembrar', login ? { mail: String(login.mail), pass: String(login.pass) } : null),
    notify: (x) => tell('aviso', x),
    /** O vigia avisa com o app fechado (GuardService). */
    guard: () => guard,
    guardSet: async (on) => (guard = !!(await ask('vigia', !!on))),
    calling: (on) => tell('chamada', !!on),
    /** Guarda um arquivo onde a pessoa escolher. false se ela desistiu. */
    async save(blob, name) {
      if (!(await ask('guardar', { name, type: blob.type }))) return false;
      for (let at = 0; ; at += PART) {
        const end = at + PART >= blob.size;
        if (!(await ask('pedaco', blob.size ? await b64(blob.slice(at, at + PART)) : '', { fim: end }))) throw new Error('Não consegui guardar o arquivo');
        if (end) return true;
      }
    },
  };
  // as barras do Android ficam da cor do tema
  let was = '';
  const paint = () => {
    const css = getComputedStyle(document.documentElement);
    const c = css.getPropertyValue('--bg').trim();
    const light = document.documentElement.hasAttribute('data-light');
    if (c && was !== (was = c + light)) tell('cores', c, { claro: light });
  };
  document.addEventListener('DOMContentLoaded', () => { new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-light', 'data-theme', 'data-season', 'style'] }); paint(); });
})();
