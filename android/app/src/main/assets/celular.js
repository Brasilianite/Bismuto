/* A tela de entrada do celular: o endereço na primeira vez e a espera quando o Bismuto sai do ar. */
const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const lost = !!q.get('falha');
let typing = !lost;
let last = null;
let busy = false;
if (q.get('abrindo')) document.body.classList.add('abrindo');
if (lost) document.body.classList.add('falha');

function draw() {
  $('campo').hidden = !typing;
  $('ultimo').hidden = !last || typing;
  $('trocar').hidden = !last;
  $('trocar').textContent = typing ? 'Voltar pro último' : 'Trocar o endereço';
  $('ok').textContent = typing ? 'Entrar' : 'Tentar de novo';
  if (!last) return;
  $('host').textContent = last.name ? 'Bismuto de ' + last.name : last.host;
  $('ponto').className = navigator.onLine ? '' : 'parado';
  $('estado').textContent = navigator.onLine ? 'Fora do ar, procurando de novo' : 'Este celular está sem internet';
  if (typing) return;
  $('titulo').textContent = 'Sem conexão';
  $('dica').textContent = last.meet ? 'O Bismuto está desligado ou sem internet. Você entra sozinho quando ele voltar, mesmo que o endereço mude.' : 'Não consegui falar com o Bismuto. Se ele foi ligado de novo, o endereço mudou: peça o novo pra quem hospeda.';
}
async function look(now) {
  if (busy || typing || !last || !navigator.onLine || document.hidden) return false;
  busy = true;
  const ok = await tela.ask('tentar', !!now);
  busy = false;
  return ok;
}
tela.ask('ultimo').then((l) => { last = l; draw(); look(); });
setInterval(look, 5000);
for (const ev of ['online', 'offline']) addEventListener(ev, () => { draw(); look(); });
document.addEventListener('visibilitychange', () => look());
$('atualizar').onclick = () => tela.tell('atualizar');
$('trocar').onclick = async () => {
  $('erro').textContent = '';
  if (typing && !lost) { typing = false; $('ok').disabled = true; if (!(await look(true))) location.search = '?falha=1'; return; }
  typing = !typing;
  draw();
  if (typing) $('url').focus(); else look();
};
$('f').onsubmit = async (e) => {
  e.preventDefault();
  $('erro').textContent = '';
  $('ok').disabled = true;
  const say = (t) => { $('erro').textContent = t; $('ok').disabled = false; };
  if (!typing) return (await look(true)) ? undefined : say('Ainda não deu. Confira se o Bismuto está ligado');
  const text = $('url').value.trim();
  if (!text) return say('Escreva o endereço');
  const r = await tela.ask('endereco', text);
  if (r) say(r);
};
$('logo').onclick = () => { const i = $('logo').querySelector('img'); i.classList.remove('pulo'); void i.offsetWidth; i.classList.add('pulo'); };
$('logo').addEventListener('animationend', (e) => { if (e.animationName === 'pulo') e.target.classList.remove('pulo'); });
