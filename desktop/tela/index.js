const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const lost = !!q.get('falha');
let last = null; // { host, name, meet, here, seen, auto }: o último Bismuto em que a pessoa entrou. meet: ele avisa quando muda de endereço
let up = false; // ele voltou e está esperando a pessoa entrar
let typing = !lost; // escrevendo um endereço: para de procurar o último
$('url').value = q.get('url') || '';
if (q.get('abrindo')) document.body.classList.add('abrindo');
if (lost) document.body.classList.add('falha');

function when(ms) {
  const d = new Date(ms);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const ago = Math.round((day(new Date()) - day(d)) / 86400000);
  return `${ago === 0 ? 'Hoje' : ago === 1 ? 'Ontem' : d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}
/** O endereço de teste da Cloudflare muda quando o Bismuto liga de novo. Sem o ponto de encontro, esperar pode não adiantar. */
const stale = () => lost && !up && !!last && !last.meet && !last.here && /\.trycloudflare\.com$/.test(last.host);
function draw() {
  $('campo').hidden = !typing && !stale();
  $('url').required = typing;
  $('ultimo').hidden = !last;
  $('trocar').hidden = !last || stale();
  $('trocar').textContent = typing ? 'Voltar pro último' : 'Trocar o endereço';
  $('ok').textContent = typing || up || (stale() && $('url').value.trim()) ? 'Entrar' : 'Tentar de novo';
  if (last) {
    $('host').textContent = last.here ? 'Neste computador' : last.name ? 'Bismuto de ' + last.name : last.host;
    $('quando').textContent = last.seen ? when(last.seen) : '';
    $('auto').checked = last.auto;
    $('linha').hidden = !lost;
    $('ponto').className = typing ? 'parado' : up ? 'no-ar' : navigator.onLine || last.here ? '' : 'parado';
    $('estado').textContent = typing ? '' : up ? 'Está no ar' : navigator.onLine || last.here ? 'Fora do ar, procurando de novo' : 'Este computador está sem internet';
  }
  if (!lost) return;
  $('titulo').textContent = up ? 'O Bismuto voltou' : 'Sem conexão';
  $('dica').textContent = typing ? 'Cole o endereço novo, ou o link do convite.'
    : up ? 'Entre quando quiser.'
      : stale() ? 'Se ele foi ligado de novo, o endereço mudou. Peça o novo pra quem hospeda e cole aqui: seu login e suas conversas vão junto.'
        : last && last.meet ? `O Bismuto está desligado ou sem internet. ${last.auto ? 'Você entra sozinho' : 'Eu aviso'} quando ele voltar, mesmo que o endereço mude.`
          : last && last.auto ? 'Não consegui falar com o Bismuto. Continuo tentando, e você entra sozinho quando ele voltar.'
        : 'Não consegui falar com o Bismuto. Continuo tentando, e aviso quando ele voltar.';
}
async function look() {
  if (!lost || !last || typing || $('ok').disabled) return;
  const now = await window.tela.retry(false);
  if (typing || $('ok').disabled || (stale() && $('url').value.trim())) return; // mudou de ideia enquanto eu procurava
  if (now && last.auto) return void window.tela.retry(true);
  up = now;
  draw();
}
window.tela.last().then((l) => { last = l; if (stale()) $('url').value = ''; draw(); look(); });
if (lost) setInterval(look, 5000);
for (const ev of ['online', 'offline']) addEventListener(ev, () => { draw(); look(); });

$('auto').onchange = () => { last.auto = $('auto').checked; window.tela.auto(last.auto); draw(); look(); };
async function enter() {
  $('ok').disabled = true;
  $('erro').textContent = '';
  if (await window.tela.retry('agora')) return;
  up = false;
  $('ok').disabled = false;
  draw();
  $('erro').textContent = 'Ainda não deu. Confira se o Bismuto está ligado';
}
// ---------- o Bismuto hospedado neste computador ----------
let label = '';
window.tela.host().then((h) => { set = h.set; $('versao').textContent = 'Versão ' + h.version; $('ligar').textContent = label = h.set ? 'Ligar o Bismuto deste computador' : 'Hospedar neste computador'; });
let set = false; // já escolheu onde ele mora
$('ligar').onclick = async () => {
  if (!set) return void (location.href = 'hospedar.html');
  $('erro').textContent = '';
  $('ligar').disabled = $('ok').disabled = true;
  $('ligar').textContent = 'Ligando...';
  const r = await window.tela.hostOn();
  if (r.ok) return; // a página já vai trocar
  $('ligar').disabled = $('ok').disabled = false;
  $('ligar').textContent = label;
  $('erro').textContent = r.error || '';
};
$('atualizar').onclick = () => window.tela.update();
$('url').oninput = draw;
$('trocar').onclick = () => {
  $('erro').textContent = '';
  if (typing && !lost) return enter();
  typing = !typing;
  draw();
  if (typing) $('url').select(); else look();
};
$('f').onsubmit = async (e) => {
  e.preventDefault();
  if (!typing && !(stale() && $('url').value.trim())) return enter();
  $('ok').disabled = true;
  $('erro').textContent = '';
  const r = await window.tela.open($('url').value.trim());
  if (r.error) { $('erro').textContent = r.error; $('ok').disabled = false; $('url').focus(); }
};
// clicar na logo faz ela pular
$('logo').onclick = () => { const i = $('logo').querySelector('img'); i.classList.remove('pulo'); void i.offsetWidth; i.classList.add('pulo'); };
$('logo').addEventListener('animationend', (e) => { if (e.animationName === 'pulo') e.target.classList.remove('pulo'); });
