/* A instalação guiada: a explicação, os passos do Firebase e a montagem. Quem confere e grava é o app (main.js, 'guia'). */
const $ = (id) => document.getElementById(id);
const STEPS = ['projeto', 'dados', 'login', 'banco'];
const wrong = (text = '') => { $('erro').textContent = text; if (text) $('erro').scrollIntoView({ block: 'nearest' }); };
function go(name) {
  wrong();
  for (const s of document.querySelectorAll('[data-p]')) s.hidden = s.dataset.p !== name;
  const n = STEPS.indexOf(name) + 1;
  $('conta').hidden = !n;
  $('conta').textContent = `Passo ${n} de ${STEPS.length}`;
  scrollTo(0, 0);
  const title = document.querySelector(`[data-p="${name}"] :is(h1, h2)`);
  title.tabIndex = -1;
  title.focus();
  if (name === 'instalar') install();
}
/** Pede ao app com os botões travados. Devolve null se deu erro. */
async function ask(what, data) {
  wrong();
  const all = [...document.querySelectorAll('button:not(:disabled)')];
  for (const b of all) b.disabled = true;
  const r = await window.tela.guide(what, data);
  for (const b of all) b.disabled = false;
  if (r.error) { wrong(r.error); return null; }
  return r;
}
async function install() {
  $('falhou').hidden = true;
  $('passo').textContent = 'Começando...';
  if (await ask('instalar')) return; // a página já vai trocar
  $('passo').textContent = 'Não terminei a instalação.';
  $('falhou').hidden = false;
}
window.tela.onStep((text) => { $('passo').textContent = text; });

window.tela.guide('estado').then((r) => {
  if (r.error) return wrong(r.error);
  $('dir').textContent = r.dir;
  $('onde').textContent = r.found;
  $('achei').hidden = !r.found;
});
$('quero').onclick = async () => { if ((await ask('certeza'))?.ok) go('projeto'); };
$('voltar').onclick = () => ask('voltar');
$('pasta').onclick = () => ask('pasta');
$('usar').onclick = () => ask('usar');
$('de-novo').onclick = install;
$('regras').onclick = async () => {
  if (!(await ask('regras'))) return;
  $('regras').textContent = 'Regras copiadas';
  setTimeout(() => { $('regras').textContent = 'Copiar as regras'; }, 2500);
};
for (const b of document.querySelectorAll('[data-abrir]')) b.onclick = () => ask('abrir', b.dataset.abrir);
for (const b of document.querySelectorAll('[data-ir]')) b.onclick = async () => {
  const what = b.dataset.conferir;
  if (what) {
    const name = b.textContent;
    b.textContent = 'Conferindo...';
    const r = await ask(what, what === 'dados' ? $('codigo').value : undefined);
    b.textContent = name;
    if (!r?.ok) return;
  }
  go(b.dataset.ir);
};
