const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const lost = !!q.get('falha');
$('url').value = q.get('url') || '';
if (q.get('abrindo')) document.body.classList.add('abrindo');
if (lost) {
  document.body.classList.add('falha');
  $('titulo').textContent = 'Sem conexão';
  $('dica').textContent = 'Não consegui falar com o Bismuto. Continuo tentando, e ele abre sozinho quando voltar.';
  $('ok').textContent = 'Tentar de novo';
  $('campo').hidden = true;
  $('trocar').hidden = false;
  $('trocar').onclick = () => { $('campo').hidden = false; $('trocar').hidden = true; $('dica').textContent = 'Cole o endereço novo, ou o link do convite.'; $('ok').textContent = 'Entrar'; $('url').select(); };
  // para de tentar enquanto a pessoa escreve outro endereço
  setInterval(() => { if ($('campo').hidden && !$('ok').disabled) window.tela.retry(); }, 5000);
}
$('f').onsubmit = async (e) => {
  e.preventDefault();
  $('ok').disabled = true;
  $('erro').textContent = '';
  if ($('campo').hidden) { if (!(await window.tela.retry())) { $('erro').textContent = 'Ainda não deu. Confira se o Bismuto está ligado'; $('ok').disabled = false; } return; }
  const r = await window.tela.open($('url').value.trim());
  if (r.error) { $('erro').textContent = r.error; $('ok').disabled = false; $('url').focus(); }
};
// clicar na logo faz ela pular
$('logo').onclick = () => { const i = $('logo').querySelector('img'); i.classList.remove('pulo'); void i.offsetWidth; i.classList.add('pulo'); };
$('logo').addEventListener('animationend', (e) => { if (e.animationName === 'pulo') e.target.classList.remove('pulo'); });
