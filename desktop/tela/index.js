const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
$('url').value = q.get('url') || '';
if (q.get('falha')) { $('dica').textContent = 'Não consegui abrir o Bismuto. Confira a internet, ou se o servidor está ligado, e tente de novo.'; $('ok').textContent = 'Tentar de novo'; }
$('f').onsubmit = async (e) => {
  e.preventDefault();
  $('ok').disabled = true;
  $('erro').textContent = '';
  const r = await window.tela.open($('url').value.trim());
  if (r.error) { $('erro').textContent = r.error; $('ok').disabled = false; $('url').focus(); }
};
