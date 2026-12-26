const $ = (id) => document.getElementById(id);
let chosen = '';
const pick = (id) => window.tela.pick(id, !$('som').hidden && $('som').firstElementChild.checked);
window.tela.sound().then((ok) => { $('som').hidden = !ok; });
window.tela.list().then((list) => {
  for (const s of list) {
    const b = document.createElement('button');
    const pic = Object.assign(new Image(), { src: s.pic, alt: '' });
    const name = Object.assign(document.createElement('span'), { textContent: s.name });
    b.append(pic, name);
    b.onclick = () => { chosen = s.id; for (const x of $('lista').children) x.classList.toggle('on', x === b); $('sim').disabled = false; };
    b.ondblclick = () => pick(s.id);
    $('lista').append(b);
  }
});
$('sim').onclick = () => pick(chosen);
$('nao').onclick = () => window.tela.pick('');
addEventListener('keydown', (e) => { if (e.key === 'Escape') window.tela.pick(''); });
