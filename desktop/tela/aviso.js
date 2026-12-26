window.tela.notice().then(async (d) => {
  if (!d) return;
  document.title = d.title;
  document.getElementById('titulo').textContent = d.title;
  document.getElementById('texto').textContent = d.text;
  document.querySelector(`[data-i="${d.kind}"]`).removeAttribute('hidden');
  document.body.dataset.kind = d.kind;
  const box = document.getElementById('botoes');
  d.buttons.forEach((name, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    if (i) b.className = 'ghost';
    b.onclick = () => window.tela.answer(i);
    box.append(b);
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') window.tela.answer(d.cancel); });
  await document.fonts.ready;
  box.firstChild.focus();
  const main = document.querySelector('main');
  window.tela.ready(main.getBoundingClientRect().height);
  main.classList.add('toda'); // o Windows arredonda o tamanho da janela: a borda vai até onde ela for
});
