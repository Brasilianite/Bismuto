const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { boot } = require('./helpers');
const BzNotes = require('../web/js/notes.js');
const BzThemes = require('../web/js/themes.js');

const ROOT = path.join(__dirname, '..');
const version = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')).version;

test('a versão do app está nas novidades, e o servidor diz a mesma', () => {
  const list = BzNotes.versions(fs.readFileSync(path.join(ROOT, 'web', 'novidades.md'), 'utf8'));
  assert.equal(list[0].name, version('desktop/package.json'), 'a mais nova vem primeiro');
  assert.equal(version('package.json'), version('desktop/package.json'));
  for (const v of list) { assert.match(v.name, /^\d+\.\d+\.\d+$/); assert.match(v.date, /^\d\d\/\d\d\/\d{4}$/); assert.ok(v.body.length > 20, v.name); }
});

test('as notas não deixam passar HTML nem link estranho', () => {
  assert.equal(BzNotes.html('- **a** <img src=x>\n- `b`\n\noi'), '<ul><li><b>a</b> &lt;img src=x&gt;</li><li><code>b</code></li></ul><p>oi</p>');
  assert.ok(!BzNotes.html('[x](javascript:alert(1))').includes('<a'));
  assert.ok(BzNotes.html('[x](https://a.b/"onclick=1)').includes('href="https://a.b/&quot;onclick=1"'));
});

test('a data escolhida vale no lugar da do calendário', () => {
  const day = new Date(2026, 6, 10);
  assert.equal(BzThemes.season(day), null);
  assert.equal(BzThemes.season(day, 'natal').art, 'natal');
  assert.equal(BzThemes.season(new Date(2026, 11, 25), 'nenhuma'), null);
});

test('os controles do servidor só abrem no computador que hospeda, pra quem administra', async (t) => {
  const { app, join } = await boot(t);
  const ana = await join('ana', app.firstInvite());
  const { code } = await ana.api('POST', 'invites', {});
  const bia = await join('bia', code);
  const h = await ana.api('GET', 'admin/host');
  assert.equal(h.host, true);
  assert.ok(h.port && h.node && h.mem);
  await assert.rejects(bia.api('GET', 'admin/host'), (e) => e.status === 403);
  await assert.rejects(bia.api('POST', 'admin/host', { do: 'backup' }), (e) => e.status === 403);
  for (const head of [{ 'cf-connecting-ip': '1.2.3.4' }, { 'x-forwarded-for': '1.2.3.4' }]) {
    assert.deepEqual(await (await ana.call('GET', '/api/admin/host', undefined, head)).json(), { host: false });
    assert.equal((await ana.call('POST', '/api/admin/host', { do: 'backup' }, head)).status, 403);
  }
  assert.equal((await ana.api('POST', 'admin/host', { do: 'backup' })).host, true);
  await assert.rejects(ana.api('POST', 'admin/host', { do: 'restart' }), (e) => e.status === 400); // ninguém ligaria ele de novo
});

test('cada tema tem o seu mouse, com cores do próprio tema', () => {
  const css = fs.readFileSync(path.join(ROOT, 'web', 'css', 'base.css'), 'utf8');
  for (const t of BzThemes.LIST) {
    const own = css.split(`[data-theme="${t.id}"] {`)[1].split('}')[0].toLowerCase();
    for (const c of t.cur) assert.ok(own.includes(c.toLowerCase()), `${t.name}: ${c}`);
  }
  assert.equal(new Set(BzThemes.LIST.map((t) => t.cur.join())).size, BzThemes.LIST.length, 'nenhum repetido');
  const el = { dataset: {}, style: { setProperty() {}, removeProperty() {} }, toggleAttribute() {}, querySelectorAll: () => [], querySelector: () => null };
  BzThemes.apply('rubi', '', el);
  assert.equal(el.dataset.cur, BzThemes.get('rubi').cur.join(' '));
  BzThemes.mouseColor = '#3072c1';
  BzThemes.apply('rubi', '', el);
  assert.notEqual(el.dataset.cur, BzThemes.get('rubi').cur.join(' '), 'a cor escolhida ganha da do tema');
  BzThemes.mouseColor = '';
});
