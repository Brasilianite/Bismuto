const test = require('node:test');
const assert = require('node:assert');
const BzLinks = require('../web/js/links.js');

const hrefs = (t, code) => BzLinks.split(t, code).filter((p) => p.href).map((p) => p.href);

test('endereço vira link com ou sem https', () => {
  for (const [t, ...want] of [
    ['brasilianite.pages.dev', 'https://brasilianite.pages.dev'],
    ['entra em site.com.br/a?b=1, blz?', 'https://site.com.br/a?b=1'],
    ['Site:bismuto.app. Abre (www.a.zz) e http://b.c/d_(e)', 'https://bismuto.app', 'https://www.a.zz', 'http://b.c/d_(e)'],
    ['Https://X.com/fulano_ e youtu.be/abc', 'Https://X.com/fulano_', 'https://youtu.be/abc'],
    ['_veja site.com/a e bbc.co.uk', 'https://site.com/a', 'https://bbc.co.uk'],
  ]) assert.deepEqual(hrefs(t), want, t);
});

test('o que não é endereço continua texto', () => {
  for (const t of ['oi@gmail.com', 'ana.silva@site.com.br', '@ana.dev', '#festa.com', 'falei.Depois vejo', 'nota.pdf', 'blz.me liga', '3.5', 'kkk...', 'site.comida', 'www.', 'https://']) assert.deepEqual(hrefs(t), [], t);
  assert.deepEqual(hrefs('`site.com` e a.com', true), ['https://a.com']);
});

test('juntar os pedaços devolve o texto inteiro', () => {
  for (const t of ['', 'oi', 'a.com, b.com!', '(https://a.com/b).', 'oi@a.com `x` www.b.com']) assert.equal(BzLinks.split(t, true).map((p) => p.text).join(''), t);
});
