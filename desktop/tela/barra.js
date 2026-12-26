const pega = document.getElementById('pega');
const max = document.getElementById('max');
window.barra.state((s) => {
  const c = document.documentElement.classList;
  c.toggle('escuro', s.dark);
  c.toggle('sem-mouse', !s.mouse);
  for (const k of ['--cur-arrow', '--cur-hand', '--cur-text']) if (s.mouse && s.mouse[k]) document.documentElement.style.setProperty(k, s.mouse[k]); else document.documentElement.style.removeProperty(k);
  c.toggle('cheia', s.max);
  max.setAttribute('aria-label', s.max ? 'Restaurar' : 'Maximizar');
});
// com o mouse aqui a faixa ganha folga embaixo; passou da faixa, devolve o lugar pra página
let over = false;
const hover = (on) => { if (on !== over) window.barra.say((over = on) ? 'entrar' : 'sair'); };
window.addEventListener('pointermove', (e) => { if (!e.buttons) hover(e.clientY < pega.getBoundingClientRect().bottom); });
document.documentElement.addEventListener('pointerleave', (e) => { if (!e.buttons) hover(false); });
for (const b of document.querySelectorAll('[data-do]')) b.onclick = () => window.barra.say(b.dataset.do);
pega.onpointerdown = (e) => { if (e.button) return; pega.setPointerCapture(e.pointerId); window.barra.say('pegar'); };
pega.onpointermove = (e) => { if (pega.hasPointerCapture(e.pointerId)) window.barra.say('mover'); };
pega.onlostpointercapture = () => window.barra.say('soltar');
pega.ondblclick = () => window.barra.say('maximizar');
